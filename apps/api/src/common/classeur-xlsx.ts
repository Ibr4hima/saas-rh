import { deflateRawSync } from 'node:zlib';

/* ────────────────────────────────────────────────────────────────
   Écrire un classeur .xlsx, sans bibliothèque (ADR-0386).

   La lecture (xlsx.ts) a écarté `exceljs` ; l'écriture suit le même
   parti : ce dont un export a besoin, en quelques centaines de lignes,
   plutôt que des dizaines de paquets. Une feuille est un tableau : une
   ligne d'en-tête, figée et filtrable, puis des lignes de textes, de
   notes, d'entiers et de pour cent, aux styles d'une palette fixe. Ni
   formule, ni image, ni cellule fusionnée.

   Le fichier est une archive zip de parties XML (Office Open XML,
   ECMA-376) : le classeur, ses feuilles, leurs chaînes partagées et les
   styles. L'ordre des éléments de chaque partie est celui du schéma :
   Excel refuse un fichier qui s'en écarte, là où d'autres tableurs
   passent outre.
   ──────────────────────────────────────────────────────────────── */

/** Comment une colonne écrit ses nombres. */
export type FormatDeColonne = 'texte' | 'note' | 'pourCent' | 'entier';

export interface ColonneDuClasseur {
  titre: string;
  /**
   * La largeur la plus grande, en caractères (l'unité d'Excel) : la colonne
   * se règle sur son texte le plus long, et le replie au-delà.
   */
  largeur: number;
  /** `texte` par défaut ; une note s'écrit au centième, un pour cent au dixième. */
  format?: FormatDeColonne;
}

/**
 * Une cellule : un texte, un nombre, ou rien. Un texte `discret` s'écrit
 * en gris et en italique : « Aucun objectif » dans une colonne de notes.
 */
export type CelluleDuClasseur = string | number | null | { texte: string; discret: true };

export interface FeuilleDuClasseur {
  /** Le nom de l'onglet : 31 caractères au plus, sans `[ ] : * ? / \`. */
  nom: string;
  colonnes: readonly ColonneDuClasseur[];
  lignes: readonly (readonly CelluleDuClasseur[])[];
  /** Les premières colonnes, qui restent à l'écran quand la feuille défile vers la droite. */
  colonnesFigees?: number;
}

export interface Classeur {
  titre: string;
  auteur: string;
  feuilles: readonly FeuilleDuClasseur[];
}

/* ───────────────────────── la palette */

const BLEU = 'FF004F91';
const BANDE = 'FFF3F6FA';
const FILET = 'FFD5DCE5';
const ENCRE = 'FF1F2937';
const GRIS = 'FF6B7280';

/** Un style de cellule : sa police, son fond, son format de nombre, son alignement. */
interface Style {
  police: 'corps' | 'entete' | 'discret';
  fond: 'aucun' | 'bleu' | 'bande';
  format: FormatDeColonne;
  centre: boolean;
}

const POLICES = { corps: 0, entete: 1, discret: 2 } as const;
const FONDS = { aucun: 0, bleu: 2, bande: 3 } as const;
/** Les formats de nombres : 0 général, 2 « 0.00 », 1 « 0 », 164 « 0.0% » (le seul à déclarer). */
const FORMATS = { texte: 0, note: 2, entier: 1, pourCent: 164 } as const;

/** Les styles d'un classeur, numérotés dans l'ordre de leur premier emploi ; 0 reste celui d'Excel. */
class Styles {
  private readonly index = new Map<string, number>();
  private readonly liste: Style[] = [];

  numero(s: Style): number {
    const cle = `${s.police}/${s.fond}/${s.format}/${s.centre}`;
    let n = this.index.get(cle);
    if (n === undefined) {
      this.liste.push(s);
      n = this.liste.length;
      this.index.set(cle, n);
    }
    return n;
  }

  xml(): string {
    const police = (gras: boolean, italique: boolean, couleur: string) =>
      `<font>${gras ? '<b/>' : ''}${italique ? '<i/>' : ''}<sz val="11"/><color rgb="${couleur}"/><name val="Calibri"/><family val="2"/></font>`;
    const fond = (couleur: string) =>
      `<fill><patternFill patternType="solid"><fgColor rgb="${couleur}"/><bgColor indexed="64"/></patternFill></fill>`;
    const xf = (s: Style) => {
      const horizontal = s.centre ? 'center' : 'left';
      const vertical = s.police === 'entete' ? 'center' : 'top';
      const nombre = FORMATS[s.format];
      return (
        `<xf numFmtId="${nombre}" fontId="${POLICES[s.police]}" fillId="${FONDS[s.fond]}" borderId="1" xfId="0"` +
        ` applyNumberFormat="${nombre ? 1 : 0}" applyFont="1" applyFill="${s.fond === 'aucun' ? 0 : 1}"` +
        ` applyBorder="1" applyAlignment="1"><alignment horizontal="${horizontal}" vertical="${vertical}" wrapText="1"/></xf>`
      );
    };
    return (
      XML +
      `<styleSheet xmlns="${NS_MAIN}">` +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>' +
      `<fonts count="3">${police(false, false, ENCRE)}${police(true, false, 'FFFFFFFF')}${police(false, true, GRIS)}</fonts>` +
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      `${fond(BLEU)}${fond(BANDE)}</fills>` +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
      `<border><left style="thin"><color rgb="${FILET}"/></left><right style="thin"><color rgb="${FILET}"/></right>` +
      `<top style="thin"><color rgb="${FILET}"/></top><bottom style="thin"><color rgb="${FILET}"/></bottom><diagonal/></border></borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.liste.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `${this.liste.map(xf).join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="0"/><tableStyles count="0"/>' +
      '</styleSheet>'
    );
  }
}

/* ───────────────────────── les chaînes partagées */

class Chaines {
  private readonly index = new Map<string, number>();
  private readonly liste: string[] = [];
  emplois = 0;

  numero(brut: string): number {
    const texte = coupeALaCellule(brut);
    this.emplois += 1;
    let n = this.index.get(texte);
    if (n === undefined) {
      n = this.liste.length;
      this.liste.push(texte);
      this.index.set(texte, n);
    }
    return n;
  }

  xml(): string {
    return (
      XML +
      `<sst xmlns="${NS_MAIN}" count="${this.emplois}" uniqueCount="${this.liste.length}">` +
      this.liste.map((t) => `<si><t xml:space="preserve">${echappe(t)}</t></si>`).join('') +
      '</sst>'
    );
  }
}

/* ───────────────────────── les parties XML */

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TYPE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/**
 * La plus longue cellule qu'Excel lit : au-delà, il déclare le classeur
 * endommagé. La liste des bénéficiaires d'une formation demandée par toute
 * une organisation la dépassait (ADR-0393). Le texte se coupe, sans couper un
 * emoji en deux.
 */
export const MAX_CARACTERES_PAR_CELLULE = 32_767;

function coupeALaCellule(texte: string): string {
  if (texte.length <= MAX_CARACTERES_PAR_CELLULE) return texte;
  let fin = MAX_CARACTERES_PAR_CELLULE - 1;
  const c = texte.charCodeAt(fin - 1);
  if (c >= 0xd800 && c <= 0xdbff) fin -= 1;
  return `${texte.slice(0, fin)}…`;
}

/** Le texte tel que le XML l'accepte : échappé, sans caractère de contrôle. */
function echappe(t: string): string {
  return t
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** La lettre d'une colonne : 0 → A, 25 → Z, 26 → AA. */
export function lettreDeColonne(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Le nom d'un onglet, tel qu'une référence le cite : entre apostrophes, doublées dedans. */
const citeLaFeuille = (nom: string) => `'${nom.replace(/'/g, "''")}'`;

/**
 * La largeur d'un texte en Calibri 11, comptée en chiffres : l'unité des
 * colonnes d'Excel. À peu près, d'après les chasses de la police : une
 * capitale un peu plus qu'un chiffre, une minuscule un peu moins, une
 * espace ou un « i » la moitié.
 */
function largeurDuTexte(texte: string): number {
  let l = 0;
  for (const c of texte) {
    if (c === ' ' || c === '\u00a0') l += 0.45;
    else if (/[iljIf.,:;'’!|]/.test(c)) l += 0.5;
    else if (/[rtJ()\-]/.test(c)) l += 0.65;
    else if (/[mwMW@]/.test(c)) l += 1.6;
    else if (/[0-9]/.test(c)) l += 1;
    else if (c !== c.toLocaleLowerCase('fr')) l += 1.15;
    else l += 0.95;
  }
  return l;
}

/** Ce qu'une cellule affiche : son texte, ou son nombre à la précision de sa colonne. */
function texteAffiche(v: CelluleDuClasseur, format: FormatDeColonne): string {
  if (v === null) return '';
  if (typeof v === 'number') {
    if (format === 'note') return v.toFixed(2);
    if (format === 'pourCent') return `${(v * 100).toFixed(1)}%`;
    return String(v);
  }
  return typeof v === 'string' ? v : v.texte;
}

/** Les mots d'un titre : l'espace insécable ne les sépare pas, comme dans Excel. */
const ENTRE_LES_MOTS = /[ \t\n]+/;
/** L'en-tête, en gras, est un peu plus large que le corps. */
const GRAS = 1.06;
/**
 * Le blanc autour du texte d'une cellule : assez pour qu'aucun tableur ne
 * replie à tort une ligne qui tient (LibreOffice le fait à un pixel près).
 */
const MARGE = 3;
/** Le bouton du filtre, à droite de chaque titre, et le blanc du titre. */
const BOUTON_DU_FILTRE = 2.5;
const MARGE_DU_TITRE = 1.5;

/**
 * La largeur d'une colonne : celle de son texte le plus long, ligne par
 * ligne, sans dépasser la sienne ; jamais moins que le plus long mot de son
 * titre, à côté du bouton du filtre, pour qu'aucun mot ne se coupe.
 */
function largeurDeColonne(c: ColonneDuClasseur, valeurs: readonly CelluleDuClasseur[]): number {
  const format = c.format ?? 'texte';
  const motLePlusLong = Math.max(
    ...c.titre.split(ENTRE_LES_MOTS).map((mot) => largeurDuTexte(mot) * GRAS),
  );
  const plancher = Math.ceil(motLePlusLong + MARGE_DU_TITRE + BOUTON_DU_FILTRE);
  let texte = 0;
  for (const v of valeurs) {
    for (const ligne of texteAffiche(v, format).split('\n')) {
      texte = Math.max(texte, largeurDuTexte(ligne));
    }
  }
  return Math.max(plancher, Math.min(c.largeur, Math.ceil(texte + MARGE)));
}

/**
 * Combien de lignes un titre prend dans sa colonne, mots repliés, à côté
 * du bouton du filtre : la ligne d'en-tête a sa hauteur, un peu plus que
 * juste. Le corps n'en a pas : Excel et LibreOffice la règlent eux-mêmes.
 */
function lignesDuTitre(titre: string, largeur: number): number {
  const place = largeur - MARGE_DU_TITRE - BOUTON_DU_FILTRE;
  const espace = largeurDuTexte(' ') * GRAS;
  let lignes = 1;
  let courante = 0;
  for (const mot of titre.split(ENTRE_LES_MOTS).filter(Boolean)) {
    const l = largeurDuTexte(mot) * GRAS;
    if (courante === 0) courante = l;
    else if (courante + espace + l <= place) courante += espace + l;
    else {
      lignes += 1;
      courante = l;
    }
  }
  return lignes;
}

const HAUTEUR_D_UNE_LIGNE = 15;

function feuilleXml(
  f: FeuilleDuClasseur,
  styles: Styles,
  chaines: Chaines,
  premiere: boolean,
): string {
  const nbColonnes = f.colonnes.length;
  const derniere = lettreDeColonne(Math.max(0, nbColonnes - 1));
  const nbLignes = f.lignes.length + 1;
  const figees = Math.min(f.colonnesFigees ?? 0, nbColonnes);
  const formatDe = (c: ColonneDuClasseur): FormatDeColonne => c.format ?? 'texte';
  const largeurs = f.colonnes.map((c, k) =>
    largeurDeColonne(
      c,
      f.lignes.map((l) => l[k] ?? null),
    ),
  );

  const rangs: string[] = [];
  // L'en-tête : blanc sur le bleu, en gras.
  const enTete = f.colonnes.map((c, k) => {
    const s = styles.numero({
      police: 'entete',
      fond: 'bleu',
      format: 'texte',
      centre: formatDe(c) !== 'texte',
    });
    return `<c r="${lettreDeColonne(k)}1" s="${s}" t="s"><v>${chaines.numero(c.titre)}</v></c>`;
  });
  const lignesDeLEnTete = Math.max(
    ...f.colonnes.map((c, k) => lignesDuTitre(c.titre, largeurs[k]!)),
  );
  rangs.push(
    `<row r="1" ht="${Math.max(2, lignesDeLEnTete) * HAUTEUR_D_UNE_LIGNE + 4}" customHeight="1">${enTete.join('')}</row>`,
  );

  f.lignes.forEach((ligne, i) => {
    const r = i + 2;
    const fond = i % 2 === 1 ? 'bande' : 'aucun';
    const cellules = f.colonnes.map((c, k) => {
      const ref = `${lettreDeColonne(k)}${r}`;
      const v = ligne[k] ?? null;
      const format = formatDe(c);
      const centre = format !== 'texte';
      if (v === null || v === '') {
        return `<c r="${ref}" s="${styles.numero({ police: 'corps', fond, format, centre })}"/>`;
      }
      if (typeof v === 'number') {
        const s = styles.numero({ police: 'corps', fond, format, centre });
        return Number.isFinite(v)
          ? `<c r="${ref}" s="${s}"><v>${v}</v></c>`
          : `<c r="${ref}" s="${s}"/>`;
      }
      const texte = typeof v === 'string' ? v : v.texte;
      const discret = typeof v !== 'string';
      const s = styles.numero({
        police: discret ? 'discret' : 'corps',
        fond,
        format: 'texte',
        centre,
      });
      return `<c r="${ref}" s="${s}" t="s"><v>${chaines.numero(texte)}</v></c>`;
    });
    // Sans hauteur écrite, Excel et LibreOffice règlent la ligne sur son
    // texte replié : une hauteur estimée ne ferait que le couper.
    rangs.push(`<row r="${r}">${cellules.join('')}</row>`);
  });

  const coin = `${lettreDeColonne(figees)}2`;
  const volet =
    figees > 0
      ? `<pane xSplit="${figees}" ySplit="1" topLeftCell="${coin}" activePane="bottomRight" state="frozen"/>` +
        `<selection pane="topRight"/><selection pane="bottomLeft"/>` +
        `<selection pane="bottomRight" activeCell="${coin}" sqref="${coin}"/>`
      : `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
        `<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>`;
  const colonnes = largeurs
    .map((l, k) => `<col min="${k + 1}" max="${k + 1}" width="${l}" customWidth="1"/>`)
    .join('');

  return (
    XML +
    `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:${derniere}${nbLignes}"/>` +
    `<sheetViews><sheetView${premiere ? ' tabSelected="1"' : ''} zoomScaleNormal="100" workbookViewId="0">${volet}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="${HAUTEUR_D_UNE_LIGNE}"/>` +
    `<cols>${colonnes}</cols>` +
    `<sheetData>${rangs.join('')}</sheetData>` +
    `<autoFilter ref="A1:${derniere}${nbLignes}"/>` +
    '<pageMargins left="0.4" right="0.4" top="0.55" bottom="0.55" header="0.3" footer="0.3"/>' +
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
    '<headerFooter><oddFooter>&amp;C&amp;9Page &amp;P sur &amp;N</oddFooter></headerFooter>' +
    '</worksheet>'
  );
}

function classeurXml(c: Classeur): string {
  const feuilles = c.feuilles
    .map((f, i) => `<sheet name="${echappe(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  // Le filtre et l'en-tête répété à l'impression : les noms qu'Excel attend.
  const noms = c.feuilles
    .flatMap((f, i) => {
      const derniere = lettreDeColonne(Math.max(0, f.colonnes.length - 1));
      const feuille = citeLaFeuille(f.nom);
      return [
        `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${echappe(
          `${feuille}!$A$1:$${derniere}$${f.lignes.length + 1}`,
        )}</definedName>`,
        `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${echappe(`${feuille}!$1:$1`)}</definedName>`,
      ];
    })
    .join('');
  return (
    XML +
    `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    '<workbookPr/>' +
    '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews>' +
    `<sheets>${feuilles}</sheets>` +
    `<definedNames>${noms}</definedNames>` +
    '<calcPr calcId="191029"/>' +
    '</workbook>'
  );
}

function liensDuClasseur(n: number): string {
  const feuilles = Array.from(
    { length: n },
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="${TYPE_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  ).join('');
  return (
    XML +
    `<Relationships xmlns="${NS_PKG_REL}">${feuilles}` +
    `<Relationship Id="rId${n + 1}" Type="${TYPE_REL}/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${n + 2}" Type="${TYPE_REL}/sharedStrings" Target="sharedStrings.xml"/>` +
    '</Relationships>'
  );
}

const LIENS_DU_PAQUET =
  XML +
  `<Relationships xmlns="${NS_PKG_REL}">` +
  `<Relationship Id="rId1" Type="${TYPE_REL}/officeDocument" Target="xl/workbook.xml"/>` +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  '</Relationships>';

function typesDuContenu(n: number): string {
  const feuilles = Array.from(
    { length: n },
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  return (
    XML +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    feuilles +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '</Types>'
  );
}

function proprietes(c: Classeur, quand: Date): string {
  const date = quand.toISOString().replace(/\.\d{3}Z$/, 'Z');
  return (
    XML +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"' +
    ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"' +
    ' xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${echappe(c.titre)}</dc:title><dc:creator>${echappe(c.auteur)}</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${date}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${date}</dcterms:modified>` +
    '</cp:coreProperties>'
  );
}

/* ───────────────────────── l'archive */

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const octet of buf) c = TABLE_CRC[(c ^ octet) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** L'heure et le jour d'une entrée, à la façon de MS-DOS : à deux secondes près, depuis 1980. */
function dateDos(d: Date): { heure: number; jour: number } {
  const annee = Math.max(1980, d.getUTCFullYear());
  return {
    heure: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    jour: ((annee - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

/** Une archive zip, ses entrées déflatées, dans l'ordre donné. */
function archive(entrees: readonly { nom: string; contenu: Buffer }[], quand: Date): Buffer {
  const { heure, jour } = dateDos(quand);
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let decalage = 0;
  for (const e of entrees) {
    const nom = Buffer.from(e.nom, 'utf8');
    const compresse = deflateRawSync(e.contenu, { level: 9 });
    const crc = crc32(e.contenu);
    const locale = Buffer.alloc(30);
    locale.writeUInt32LE(0x04034b50, 0);
    locale.writeUInt16LE(20, 4);
    locale.writeUInt16LE(0x0800, 6);
    locale.writeUInt16LE(8, 8);
    locale.writeUInt16LE(heure, 10);
    locale.writeUInt16LE(jour, 12);
    locale.writeUInt32LE(crc, 14);
    locale.writeUInt32LE(compresse.length, 18);
    locale.writeUInt32LE(e.contenu.length, 22);
    locale.writeUInt16LE(nom.length, 26);
    locale.writeUInt16LE(0, 28);
    const centrale = Buffer.alloc(46);
    centrale.writeUInt32LE(0x02014b50, 0);
    centrale.writeUInt16LE(20, 4);
    centrale.writeUInt16LE(20, 6);
    centrale.writeUInt16LE(0x0800, 8);
    centrale.writeUInt16LE(8, 10);
    centrale.writeUInt16LE(heure, 12);
    centrale.writeUInt16LE(jour, 14);
    centrale.writeUInt32LE(crc, 16);
    centrale.writeUInt32LE(compresse.length, 20);
    centrale.writeUInt32LE(e.contenu.length, 24);
    centrale.writeUInt16LE(nom.length, 28);
    centrale.writeUInt32LE(decalage, 42);
    locales.push(locale, nom, compresse);
    centrales.push(centrale, nom);
    decalage += locale.length + nom.length + compresse.length;
  }
  const repertoire = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entrees.length, 8);
  fin.writeUInt16LE(entrees.length, 10);
  fin.writeUInt32LE(repertoire.length, 12);
  fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locales, repertoire, fin]);
}

/* ───────────────────────── le classeur */

const NOM_INTERDIT = /[[\]:*?/\\]/;

/** Le classeur, prêt à servir : `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. */
export function classeurXlsx(c: Classeur, quand: Date = new Date()): Buffer {
  if (c.feuilles.length === 0) throw new Error('Un classeur a au moins une feuille');
  for (const f of c.feuilles) {
    if (f.nom.length === 0 || f.nom.length > 31 || NOM_INTERDIT.test(f.nom)) {
      throw new Error(`Nom de feuille impossible : ${f.nom}`);
    }
  }
  const styles = new Styles();
  const chaines = new Chaines();
  const feuilles = c.feuilles.map((f, i) => feuilleXml(f, styles, chaines, i === 0));
  const texte = (s: string) => Buffer.from(s, 'utf8');
  return archive(
    [
      { nom: '[Content_Types].xml', contenu: texte(typesDuContenu(feuilles.length)) },
      { nom: '_rels/.rels', contenu: texte(LIENS_DU_PAQUET) },
      { nom: 'docProps/core.xml', contenu: texte(proprietes(c, quand)) },
      { nom: 'xl/workbook.xml', contenu: texte(classeurXml(c)) },
      { nom: 'xl/_rels/workbook.xml.rels', contenu: texte(liensDuClasseur(feuilles.length)) },
      ...feuilles.map((xml, i) => ({
        nom: `xl/worksheets/sheet${i + 1}.xml`,
        contenu: texte(xml),
      })),
      { nom: 'xl/styles.xml', contenu: texte(styles.xml()) },
      { nom: 'xl/sharedStrings.xml', contenu: texte(chaines.xml()) },
    ],
    quand,
  );
}

export const TYPE_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
