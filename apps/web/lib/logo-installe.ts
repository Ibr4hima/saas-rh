import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Les logos que le site sait servir, dans l'ordre où il les préfère. */
const LOGOS = [
  { nom: 'logo-apix.svg', type: 'image/svg+xml' },
  { nom: 'logo-apix.png', type: 'image/png' },
] as const;

/** Le premier logo déposé dans `public/`, avec la date de son fichier ; null sans fichier. */
function premierLogo(): { nom: string; type: string; mtimeMs: number } | null {
  for (const logo of LOGOS) {
    try {
      const { mtimeMs } = statSync(join(process.cwd(), 'public', logo.nom));
      return { ...logo, mtimeMs: Math.round(mtimeMs) };
    } catch {
      // Pas ce format : le suivant.
    }
  }
  return null;
}

/**
 * Le logo déposé dans `public/`, tel que le site le sert : le SVG d'abord,
 * puis le PNG ; null sans fichier. Lu au serveur à chaque rendu : la page
 * arrive avec la bonne adresse, le navigateur n'essaie rien qui échoue. Un
 * logo remplacé s'affiche sans redémarrer, et sa date entre dans l'adresse
 * pour que l'ancien ne reste pas en cache.
 */
export function logoInstalle(): string | null {
  const logo = premierLogo();
  return logo ? `/${logo.nom}?v=${logo.mtimeMs}` : null;
}

/**
 * L'icône de l'onglet (ADR-0433) : le logo installé dans un carré, sans
 * fond, servi par `/icone-carree.svg` ; null sans logo, et le navigateur
 * garde son icône. L'écran d'accueil d'un téléphone veut une image : le PNG
 * installé, s'il n'y a que lui.
 */
export function iconeInstallee(): { url: string; apple: string | null } | null {
  const logo = premierLogo();
  if (!logo) return null;
  return {
    url: `/icone-carree.svg?v=${logo.mtimeMs}`,
    apple: logo.type === 'image/png' ? `/${logo.nom}?v=${logo.mtimeMs}` : null,
  };
}

/** Le côté de l'icône : le navigateur la réduit, nette, à la taille de l'onglet. */
const COTE = 256;

/** Un attribut de la balise racine, sa valeur entre guillemets ; pas `stroke-width` pour `width`. */
const attribut = (nom: string) => new RegExp(`\\s${nom}\\s*=\\s*("[^"]*"|'[^']*')`, 'i');
const valeur = (balise: string, nom: string) =>
  attribut(nom).exec(balise)?.[1]?.slice(1, -1).trim();

/**
 * Le cadre du dessin, `[x, y, largeur, hauteur]` : son `viewBox`, ou à
 * défaut sa largeur et sa hauteur en pixels ; null sinon.
 */
function cadreDu(racine: string): [number, number, number, number] | null {
  const vb = valeur(racine, 'viewBox');
  if (vb !== undefined) {
    const [x, y, l, h, ...reste] = vb.split(/[\s,]+/).map(Number);
    return x !== undefined &&
      y !== undefined &&
      l !== undefined &&
      h !== undefined &&
      reste.length === 0 &&
      [x, y, l, h].every(Number.isFinite) &&
      l > 0 &&
      h > 0
      ? [x, y, l, h]
      : null;
  }
  const enPixels = (nom: string) => {
    const v = valeur(racine, nom);
    return v && /^(\d+\.?\d*|\.\d+)(px)?$/i.test(v) ? parseFloat(v) : NaN;
  };
  const l = enPixels('width');
  const h = enPixels('height');
  return l > 0 && h > 0 ? [0, 0, l, h] : null;
}

/**
 * Le logo SVG dans un carré : sa balise racine reçoit un cadre carré, centré
 * sur le sien, et une taille carrée. Le reste du fichier ne change pas, son
 * dessin non plus : l'icône reste un SVG, à ses proportions. Null si le
 * cadre du logo ne se lit pas.
 */
function svgCarre(texte: string): string | null {
  const m = /<svg\b[^>]*>/i.exec(texte);
  if (!m) return null;
  const racine = m[0];
  const cadre = cadreDu(racine);
  if (!cadre) return null;
  const [x, y, l, h] = cadre;
  const cote = Math.max(l, h);
  const carre = [x - (cote - l) / 2, y - (cote - h) / 2, cote, cote]
    .map((v) => Number(v.toFixed(4)))
    .join(' ');
  const nouvelle = racine
    .replace(/\s(?:width|height|viewBox|preserveAspectRatio|x|y)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(
      /^<svg\b/i,
      `<svg width="${COTE}" height="${COTE}" viewBox="${carre}" preserveAspectRatio="xMidYMid meet"`,
    );
  return texte.slice(0, m.index) + nouvelle + texte.slice(m.index + racine.length);
}

/** Un logo qui ne se recadre pas (le PNG, un SVG sans cadre lisible), posé tel quel dans un carré. */
function dansUnCarre(type: string, contenu: Buffer): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${COTE}" height="${COTE}" viewBox="0 0 ${COTE} ${COTE}">` +
    `<image href="data:${type};base64,${contenu.toString('base64')}" width="${COTE}" height="${COTE}" preserveAspectRatio="xMidYMid meet"/>` +
    '</svg>'
  );
}

let derniere: { cle: string; icone: Uint8Array<ArrayBuffer> } | null = null;

/**
 * L'icône carrée, prête à servir : le logo à ses proportions, centré dans
 * un carré transparent, comme l'icône de l'autre plateforme de l'APIX.
 * Chrome étire toute icône à la forme d'un carré : le logo, plus large que
 * haut, s'y écrasait. Lue une fois par version du logo. Le fichier est lu
 * octet pour octet (latin1) : son encodage, quel qu'il soit, ne change pas.
 */
export function iconeCarree(): Uint8Array<ArrayBuffer> | null {
  const logo = premierLogo();
  if (!logo) return null;
  const cle = `${logo.nom}:${logo.mtimeMs}`;
  if (derniere?.cle === cle) return derniere.icone;
  let contenu: Buffer;
  try {
    contenu = readFileSync(join(process.cwd(), 'public', logo.nom));
  } catch {
    return null;
  }
  const svg =
    (logo.type === 'image/svg+xml' ? svgCarre(contenu.toString('latin1')) : null) ??
    dansUnCarre(logo.type, contenu);
  derniere = { cle, icone: new Uint8Array(Buffer.from(svg, 'latin1')) };
  return derniere.icone;
}
