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
 * L'icône de l'onglet (ADR-0415) : le logo installé, posé sur un carré blanc
 * (`/icone.svg`), lisible sur une barre d'onglets claire comme sombre ; null
 * sans logo, et le navigateur garde son icône. La date du logo entre dans
 * l'adresse, comme pour le logo.
 */
export function iconeInstallee(): string | null {
  const logo = premierLogo();
  return logo ? `/icone.svg?v=${logo.mtimeMs}` : null;
}

/** Le logo installé, en données, pour l'icône de l'onglet ; null sans fichier. */
export function contenuDuLogo(): { type: string; base64: string } | null {
  const logo = premierLogo();
  if (!logo) return null;
  try {
    const octets = readFileSync(join(process.cwd(), 'public', logo.nom));
    return { type: logo.type, base64: octets.toString('base64') };
  } catch {
    return null;
  }
}
