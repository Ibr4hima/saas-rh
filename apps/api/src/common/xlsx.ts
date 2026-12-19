import { inflateRawSync } from 'node:zlib';
import { texteSain } from './texte-sain';

/* ————————————————————————————————————————————————————————————————
   Lire un classeur .xlsx, et rien de plus.

   Pourquoi pas une bibliothèque : `exceljs` — la référence de
   l'écosystème — plante sur le premier fichier réel qu'on lui a donné.
   Le classeur du RH déclare sa feuille de commentaires par un chemin
   ABSOLU (« /xl/comments/comment1.xml ») là où la bibliothèque indexe des
   chemins relatifs : `reconcile` déréférence `undefined` et la lecture
   s'arrête. Le fichier est pourtant valide, et Excel comme LibreOffice
   l'ouvrent. Un import RH reçoit des classeurs de toutes provenances —
   Excel, LibreOffice, un script Python côté DSI : une lecture qui tombe
   sur une relation mal devinée n'est pas une base acceptable, et
   soixante-quatorze paquets transitifs (dont six dépréciés) pour lire un
   tableau de dix lignes ne se justifiaient pas davantage.

   Ce qui suit lit le SOUS-ENSEMBLE dont l'import a besoin : une feuille,
   des chaînes, des nombres, des dates. Pas de formules — leur résultat
   mis en cache suffit —, pas de styles au-delà de ce qui distingue une
   date d'un nombre, pas d'écriture.

   Les garde-fous sont ici, et pas ailleurs : un .xlsx est une archive, et
   une archive vient d'un tiers. On plafonne donc le nombre d'entrées, la
   taille décompressée de chacune et celle du total — sans quoi un fichier
   de quelques kilooctets peut demander des gigaoctets de mémoire.
   ———————————————————————————————————————————————————————————————— */

/** Ce qu'une cellule peut valoir après lecture. */
export type CelluleXlsx = string | number | boolean | Date | null;

export interface FeuilleXlsx {
  nom: string;
  /** Les lignes dans l'ordre, chacune alignée sur les colonnes A, B, C… */
  lignes: CelluleXlsx[][];
}

export class XlsxIllisible extends Error {}

/** Plafonds : un fichier hostile ne doit pas pouvoir épuiser la mémoire. */
const MAX_ENTREES = 512;
const MAX_ENTREE_DECOMPRESSEE = 32 * 1024 * 1024;
const MAX_TOTAL_DECOMPRESSE = 64 * 1024 * 1024;
/** Une feuille d'effectif : cent mille lignes couvrent un ministère entier. */
const MAX_LIGNES = 100_000;
const MAX_COLONNES = 256;

/* ————————————————— L'archive ————————————————— */

interface EntreeZip {
  nom: string;
  methode: number;
  tailleCompressee: number;
  tailleDecompressee: number;
  offsetLocal: number;
}

/**
 * Le catalogue de l'archive, lu par la FIN.
 *
 * Un zip se lit à l'envers : son répertoire central est en queue, précédé
 * d'un marqueur qu'on cherche à reculons. C'est la seule façon correcte —
 * enchaîner les en-têtes locaux depuis le début suppose qu'aucun octet ne
 * traîne entre eux, ce que la spécification ne promet pas.
 */
function catalogue(buf: Buffer): EntreeZip[] {
  const debutEocd = trouverEocd(buf);
  const nombre = buf.readUInt16LE(debutEocd + 10);
  if (nombre > MAX_ENTREES)
    throw new XlsxIllisible('Ce fichier contient trop d’éléments pour être importé');
  let p = buf.readUInt32LE(debutEocd + 16);
  const entrees: EntreeZip[] = [];
  for (let i = 0; i < nombre; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50)
      throw new XlsxIllisible(
        'Ce fichier est endommagé : enregistrez-le de nouveau au format .xlsx',
      );
    const longueurNom = buf.readUInt16LE(p + 28);
    const longueurExtra = buf.readUInt16LE(p + 30);
    const longueurCommentaire = buf.readUInt16LE(p + 32);
    entrees.push({
      nom: buf.toString('utf8', p + 46, p + 46 + longueurNom),
      methode: buf.readUInt16LE(p + 10),
      tailleCompressee: buf.readUInt32LE(p + 20),
      tailleDecompressee: buf.readUInt32LE(p + 24),
      offsetLocal: buf.readUInt32LE(p + 42),
    });
    p += 46 + longueurNom + longueurExtra + longueurCommentaire;
  }
  return entrees;
}

function trouverEocd(buf: Buffer): number {
  // Le marqueur est à 22 octets de la fin, sauf commentaire d'archive : on
  // remonte alors, mais pas indéfiniment (65 535 octets au maximum légal).
  const plancher = Math.max(0, buf.length - 22 - 0xffff);
  for (let i = buf.length - 22; i >= plancher; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new XlsxIllisible('Ce fichier n’est pas un classeur .xlsx');
}

function extraire(buf: Buffer, e: EntreeZip, budget: { reste: number }): Buffer {
  if (e.tailleDecompressee > MAX_ENTREE_DECOMPRESSEE) {
    throw new XlsxIllisible('Ce fichier est trop volumineux une fois ouvert');
  }
  if (buf.readUInt32LE(e.offsetLocal) !== 0x04034b50) {
    throw new XlsxIllisible('Ce fichier est endommagé : enregistrez-le de nouveau au format .xlsx');
  }
  const longueurNom = buf.readUInt16LE(e.offsetLocal + 26);
  const longueurExtra = buf.readUInt16LE(e.offsetLocal + 28);
  const debut = e.offsetLocal + 30 + longueurNom + longueurExtra;
  const brut = buf.subarray(debut, debut + e.tailleCompressee);
  // La taille annoncée par l'archive se déclare, elle ne se vérifie pas : la
  // décompression elle-même s'arrête au plafond (ADR-0290).
  const plafond = Math.max(0, Math.min(MAX_ENTREE_DECOMPRESSEE, budget.reste));
  let sortie: Buffer;
  if (e.methode === 0) {
    sortie = Buffer.from(brut);
  } else if (e.methode === 8) {
    try {
      sortie = inflateRawSync(brut, { maxOutputLength: plafond });
    } catch (err) {
      throw new XlsxIllisible(
        (err as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE'
          ? 'Ce fichier est trop volumineux une fois ouvert'
          : 'Ce fichier est endommagé : enregistrez-le de nouveau au format .xlsx',
      );
    }
  } else {
    throw new XlsxIllisible('Ce fichier est endommagé : enregistrez-le de nouveau au format .xlsx');
  }
  budget.reste -= sortie.length;
  if (budget.reste < 0) throw new XlsxIllisible('Ce fichier est trop volumineux une fois ouvert');
  return sortie;
}

/* ───────────────── Le XML, lu en un seul passage ───────────────── */

/*
 * Pas d'expression régulière pour trouver les balises : une balise jamais
 * fermée faisait relire tout le reste du texte depuis chaque position, et un
 * fichier de 567 octets gelait l'API pendant sept secondes, pour toutes les
 * organisations (ADR-0391). Ici, chaque balise se cherche par `indexOf`, chaque
 * caractère n'est lu qu'un nombre borné de fois, et une balise ouverte sans fin
 * rend le fichier illisible au lieu de faire chercher sa fin indéfiniment.
 */

const ENDOMMAGE = 'Ce fichier est endommagé : enregistrez-le de nouveau au format .xlsx';

/** La plus longue cellule qu'Excel accepte : au-delà, le fichier n'en vient pas. */
export const MAX_CARACTERES_PAR_CELLULE = 32_767;
/**
 * Le texte que la lecture produit, toutes cellules comprises : une chaîne
 * partagée citée par des milliers de cellules se recopie à chaque citation, et
 * un fichier de 12 Ko épuisait ainsi la mémoire (ADR-0391).
 */
const MAX_CARACTERES_LUS = 16_000_000;
const MAX_CELLULES = 2_000_000;
/** Le temps de lecture : un fichier qui en demande davantage est refusé. */
const BUDGET_DE_LECTURE_MS = 10_000;

interface Lecture {
  debut: number;
  caracteres: number;
  cellules: number;
  tours: number;
}

function surveiller(lecture: Lecture): void {
  if (++lecture.tours % 2048 !== 0) return;
  if (Date.now() - lecture.debut > BUDGET_DE_LECTURE_MS) {
    throw new XlsxIllisible('Ce fichier est trop complexe pour être importé');
  }
}

const estBlanc = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d;

/**
 * Commentaires, instructions de traitement et sections CDATA, retirés avant
 * la lecture : une cellule écrite dans un commentaire n'existe pas pour
 * Excel, elle n'existe pas non plus ici. Le texte d'une CDATA, lui, reste du
 * texte, réécrit échappé.
 */
function sansCommentaires(xml: string): string {
  if (!xml.includes('<!') && !xml.includes('<?')) return xml;
  const morceaux: string[] = [];
  let i = 0;
  for (;;) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      morceaux.push(xml.slice(i));
      return morceaux.join('');
    }
    morceaux.push(xml.slice(i, lt));
    if (xml.startsWith('<!--', lt)) {
      const fin = xml.indexOf('-->', lt + 4);
      if (fin < 0) throw new XlsxIllisible(ENDOMMAGE);
      i = fin + 3;
    } else if (xml.startsWith('<![CDATA[', lt)) {
      const fin = xml.indexOf(']]>', lt + 9);
      if (fin < 0) throw new XlsxIllisible(ENDOMMAGE);
      morceaux.push(
        xml
          .slice(lt + 9, fin)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;'),
      );
      i = fin + 3;
    } else if (xml.startsWith('<?', lt)) {
      const fin = xml.indexOf('?>', lt + 2);
      if (fin < 0) throw new XlsxIllisible(ENDOMMAGE);
      i = fin + 2;
    } else if (xml.startsWith('<!', lt)) {
      // Une déclaration de type (DOCTYPE) : aucun classeur n'en porte, et une
      // entité déclarée là pourrait gonfler le texte. Le fichier est refusé.
      throw new XlsxIllisible(ENDOMMAGE);
    } else {
      morceaux.push('<');
      i = lt + 1;
    }
  }
}

/** La fin d'une balise ouvrante : le premier `>` hors des guillemets. */
function finDeBalise(xml: string, depuis: number): number {
  let guillemet = 0;
  for (let k = depuis; k < xml.length; k++) {
    const c = xml.charCodeAt(k);
    if (guillemet) {
      if (c === guillemet) guillemet = 0;
    } else if (c === 0x22 || c === 0x27) {
      guillemet = c;
    } else if (c === 0x3e) {
      return k;
    } else if (c === 0x3c) {
      // Un « < » avant la fin : la balise n'a jamais été fermée.
      return -1;
    }
  }
  return -1;
}

interface Element {
  /** Les attributs, tels qu'écrits (`r="B3" s="4"`). */
  attributs: string;
  /** Le contenu entre la balise ouvrante et la fermante ; null pour `<x/>`. */
  corps: string | null;
}

/**
 * Chaque élément `<nom …>…</nom>` ou `<nom …/>` du texte, dans l'ordre. Les
 * éléments lus ici ne s'emboîtent jamais dans un élément du même nom (ligne,
 * cellule, chaîne, style, relation) : leur fermeture se cherche telle quelle.
 */
function elements(xml: string, nom: string, lecture: Lecture): Element[] {
  const ouverture = `<${nom}`;
  const fermeture = `</${nom}>`;
  const trouves: Element[] = [];
  let i = 0;
  for (;;) {
    const debut = xml.indexOf(ouverture, i);
    if (debut < 0) return trouves;
    const apres = debut + ouverture.length;
    const c = xml.charCodeAt(apres);
    // `<rowBreaks` n'est pas `<row` : le nom s'arrête sur un blanc, `>` ou `/`.
    if (!(estBlanc(c) || c === 0x3e || c === 0x2f)) {
      i = apres;
      continue;
    }
    const fin = finDeBalise(xml, apres);
    if (fin < 0) throw new XlsxIllisible(ENDOMMAGE);
    if (xml.charCodeAt(fin - 1) === 0x2f) {
      trouves.push({ attributs: xml.slice(apres, fin - 1), corps: null });
      i = fin + 1;
    } else {
      const ferme = xml.indexOf(fermeture, fin + 1);
      if (ferme < 0) throw new XlsxIllisible(ENDOMMAGE);
      trouves.push({ attributs: xml.slice(apres, fin), corps: xml.slice(fin + 1, ferme) });
      i = ferme + fermeture.length;
    }
    surveiller(lecture);
  }
}

/** Le texte, sans les éléments de ce nom (ni leur contenu). */
function sauf(xml: string, nom: string, lecture: Lecture): string {
  const ouverture = `<${nom}`;
  const fermeture = `</${nom}>`;
  const morceaux: string[] = [];
  let i = 0;
  let depuis = 0;
  for (;;) {
    const debut = xml.indexOf(ouverture, i);
    if (debut < 0) break;
    const apres = debut + ouverture.length;
    const c = xml.charCodeAt(apres);
    if (!(estBlanc(c) || c === 0x3e || c === 0x2f)) {
      i = apres;
      continue;
    }
    const fin = finDeBalise(xml, apres);
    if (fin < 0) throw new XlsxIllisible(ENDOMMAGE);
    let suite: number;
    if (xml.charCodeAt(fin - 1) === 0x2f) suite = fin + 1;
    else {
      const ferme = xml.indexOf(fermeture, fin + 1);
      if (ferme < 0) throw new XlsxIllisible(ENDOMMAGE);
      suite = ferme + fermeture.length;
    }
    morceaux.push(xml.slice(depuis, debut));
    depuis = i = suite;
    surveiller(lecture);
  }
  morceaux.push(xml.slice(depuis));
  return morceaux.join('');
}

/** Le premier élément de ce nom, ou undefined. */
function premier(xml: string, nom: string, lecture: Lecture): Element | undefined {
  return elements(xml, nom, lecture)[0];
}

/** La valeur d'un attribut, lue attribut par attribut : `r` ne se confond pas avec `ref`. */
function attribut(attributs: string, nom: string): string | undefined {
  const n = attributs.length;
  let i = 0;
  while (i < n) {
    while (i < n && estBlanc(attributs.charCodeAt(i))) i++;
    const debutNom = i;
    while (i < n && attributs.charCodeAt(i) !== 0x3d && !estBlanc(attributs.charCodeAt(i))) i++;
    const cle = attributs.slice(debutNom, i);
    while (i < n && estBlanc(attributs.charCodeAt(i))) i++;
    if (attributs.charCodeAt(i) !== 0x3d) {
      if (i === debutNom) i++;
      continue;
    }
    i++;
    while (i < n && estBlanc(attributs.charCodeAt(i))) i++;
    const q = attributs.charCodeAt(i);
    if (q !== 0x22 && q !== 0x27) return undefined;
    const fin = attributs.indexOf(q === 0x22 ? '"' : "'", i + 1);
    if (fin < 0) return undefined;
    if (cle === nom) return attributs.slice(i + 1, fin);
    i = fin + 1;
  }
  return undefined;
}

const ENTITES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/**
 * `Mari&#233;` → « Marié ». Les classeurs échappent les accents en numérique.
 * Un numéro hors d'Unicode reste tel quel, au lieu d'arrêter la lecture ; un
 * caractère de contrôle ou un demi-caractère ne passe pas (ADR-0391).
 */
function decoder(texte: string): string {
  const decode = texte.replace(/&(#x?[0-9a-fA-F]{1,8}|[a-z]{2,4});/g, (tout, code: string) => {
    if (code.startsWith('#')) {
      const hexa = code[1] === 'x' || code[1] === 'X';
      const point = parseInt(code.slice(hexa ? 2 : 1), hexa ? 16 : 10);
      if (!Number.isInteger(point) || point < 0 || point > 0x10ffff) return tout;
      if (point >= 0xd800 && point <= 0xdfff) return '\uFFFD';
      return String.fromCodePoint(point);
    }
    return ENTITES[code] ?? tout;
  });
  return texteSain(decode);
}

/** Le texte d'une chaîne : ses fragments `<t>` recollés, sans la lecture phonétique. */
function texteDesFragments(corps: string, lecture: Lecture): string {
  // `<rPh>` porte la prononciation (des classeurs japonais) : Excel ne
  // l'affiche pas dans la cellule, elle n'y entre pas non plus.
  const sansPhonetique = corps.includes('<rPh') ? sauf(corps, 'rPh', lecture) : corps;
  const texte = elements(sansPhonetique, 't', lecture)
    .map((e) => e.corps ?? '')
    .join('');
  const decode = decoder(texte);
  if (decode.length > MAX_CARACTERES_PAR_CELLULE) {
    throw new XlsxIllisible('Une cellule dépasse la limite d’Excel (32 767 caractères)');
  }
  return decode;
}

/** « BC » → 54 : la colonne d'une référence de cellule, en base 26. */
function indexColonne(ref: string): number {
  let n = 0;
  for (const c of ref) {
    const v = c.charCodeAt(0) - 64;
    if (v < 1 || v > 26) break;
    n = n * 26 + v;
    if (n > MAX_COLONNES) return n - 1;
  }
  return n - 1;
}

/**
 * Les formats de nombre qui désignent une DATE.
 *
 * Excel ne stocke pas de dates : il stocke des nombres et leur applique un
 * format. Sans lire les styles, « 32975 » ne se distingue pas d'un salaire.
 * Les identifiants intégrés sont connus ; les formats personnalisés se
 * reconnaissent à leurs lettres de jour, de mois ou d'année — cherchées hors
 * des littéraux entre guillemets et hors des crochets de condition, où « d »
 * peut n'être qu'une lettre de texte.
 */
const NUMFMT_DATE_INTEGRES = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51,
  52, 53, 54, 55, 56, 57, 58,
]);

function formatsDate(stylesXml: string | undefined, lecture: Lecture): Set<number> {
  const dates = new Set<number>();
  if (!stylesXml) return dates;

  const personnalises = new Map<number, string>();
  for (const f of elements(stylesXml, 'numFmt', lecture)) {
    const id = Number(attribut(f.attributs, 'numFmtId'));
    const code = attribut(f.attributs, 'formatCode');
    if (Number.isInteger(id) && code !== undefined) personnalises.set(id, decoder(code));
  }

  const bloc = premier(stylesXml, 'cellXfs', lecture);
  if (!bloc?.corps) return dates;
  elements(bloc.corps, 'xf', lecture).forEach((xf, index) => {
    const id = Number(attribut(xf.attributs, 'numFmtId') ?? '0');
    const code = personnalises.get(id);
    const estDate =
      NUMFMT_DATE_INTEGRES.has(id) ||
      (code !== undefined && /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')));
    if (estDate) dates.add(index);
  });
  return dates;
}

/**
 * Le numéro de série d'Excel, en date ; un nombre qu'aucune date ne porte
 * (« ##### » dans Excel) reste un nombre, que l'import signale.
 *
 * L'origine est le 30 décembre 1899 — un jour AVANT ce que la
 * documentation annonce, parce que le tableur compte un 29 février 1900 qui
 * n'a jamais existé et qu'on préfère décaler l'origine plutôt que corriger
 * chaque date. La journée est ramenée à midi UTC : une date de naissance
 * lue à minuit recule d'un jour dès qu'on la relit dans un fuseau négatif.
 */
function serieEnDate(serie: number): Date | number {
  // Le 31 décembre 9999, dernier jour qu'Excel sait écrire.
  if (!Number.isFinite(serie) || serie < 0 || serie > 2_958_465) return serie;
  const jours = Math.floor(serie);
  return new Date(Date.UTC(1899, 11, 30 + jours, 12, 0, 0));
}

/* ————————————————— La lecture ————————————————— */

/**
 * La PREMIÈRE feuille VISIBLE du classeur, telle qu'elle se lit.
 *
 * Une seule feuille : le fichier d'effectif en a une, et lire les autres
 * inviterait à importer par erreur un onglet de notes ou de totaux. Une
 * feuille masquée ne compte pas : ce qu'Excel montre est ce qui s'importe
 * (ADR-0391).
 */
export function lirePremiereFeuille(buf: Buffer): FeuilleXlsx {
  try {
    return lireLaFeuille(buf);
  } catch (err) {
    // Un décalage hors du fichier, une date impossible : un classeur abîmé
    // se dit comme tel, jamais par une erreur 500.
    if (err instanceof XlsxIllisible) throw err;
    throw new XlsxIllisible(ENDOMMAGE);
  }
}

function lireLaFeuille(buf: Buffer): FeuilleXlsx {
  if (buf.length < 22) throw new XlsxIllisible('Ce fichier est vide');
  const lecture: Lecture = { debut: Date.now(), caracteres: 0, cellules: 0, tours: 0 };
  const entrees = catalogue(buf);
  const budget = { reste: MAX_TOTAL_DECOMPRESSE };
  const lire = (nom: string): string | undefined => {
    const e = entrees.find((x) => x.nom === nom);
    return e ? sansCommentaires(extraire(buf, e, budget).toString('utf8')) : undefined;
  };

  const workbook = lire('xl/workbook.xml');
  if (!workbook) throw new XlsxIllisible('Ce fichier n’est pas un classeur .xlsx');

  // Le nom de la feuille se lit dans le classeur ; son FICHIER se retrouve
  // par les relations, dont la cible peut être relative ou absolue — c'est
  // précisément ce qui met en défaut les lecteurs qui n'en prévoient qu'une.
  const feuilles = elements(workbook, 'sheet', lecture);
  const visible = (e: Element) => {
    const etat = attribut(e.attributs, 'state');
    return etat !== 'hidden' && etat !== 'veryHidden';
  };
  const choisie = feuilles.find(visible) ?? feuilles[0];
  const nomFeuille = decoder(
    choisie ? (attribut(choisie.attributs, 'name') ?? 'Feuille 1') : 'Feuille 1',
  );
  const idRelation = choisie ? attribut(choisie.attributs, 'r:id') : undefined;
  const relations = new Map<string, string>();
  for (const r of elements(lire('xl/_rels/workbook.xml.rels') ?? '', 'Relationship', lecture)) {
    const id = attribut(r.attributs, 'Id');
    const cible = attribut(r.attributs, 'Target');
    if (id !== undefined && cible !== undefined) relations.set(id, cible);
  }
  const cible = idRelation !== undefined ? relations.get(idRelation) : undefined;
  const cheminFeuille = cible ? cible.replace(/^\/?(xl\/)?/, 'xl/') : 'xl/worksheets/sheet1.xml';
  const feuille = lire(cheminFeuille) ?? lire('xl/worksheets/sheet1.xml');
  if (!feuille) throw new XlsxIllisible('Le fichier ne contient aucune feuille lisible');

  // Le tableau des chaînes partagées n'existe pas toujours : les classeurs
  // écrits par un script posent souvent le texte dans la cellule même. Une
  // chaîne découpée en fragments de mise en forme se recolle, sinon
  // « Direction du <b>Capital</b> Humain » perd un mot.
  const sharedXml = lire('xl/sharedStrings.xml');
  const partagees = sharedXml
    ? elements(sharedXml, 'si', lecture).map((si) => texteDesFragments(si.corps ?? '', lecture))
    : [];

  const dates = formatsDate(lire('xl/styles.xml'), lecture);
  const lignes: CelluleXlsx[][] = [];
  const compter = (valeur: CelluleXlsx) => {
    if (++lecture.cellules > MAX_CELLULES) {
      throw new XlsxIllisible('La feuille contient trop de cellules');
    }
    if (typeof valeur === 'string') {
      lecture.caracteres += valeur.length;
      if (lecture.caracteres > MAX_CARACTERES_LUS) {
        throw new XlsxIllisible('Ce fichier est trop volumineux une fois lu');
      }
    }
  };

  for (const row of elements(feuille, 'row', lecture)) {
    // Le numéro de la ligne fait foi : Excel omet les lignes vides, et la
    // DCH doit retrouver dans son tableur la ligne que le rapport nomme.
    const r = Number(attribut(row.attributs, 'r'));
    const numero = Number.isInteger(r) && r > lignes.length ? r : lignes.length + 1;
    if (numero > MAX_LIGNES || lignes.length >= MAX_LIGNES) {
      throw new XlsxIllisible('La feuille contient trop de lignes');
    }
    while (lignes.length < numero - 1) lignes.push([]);
    const cellules: CelluleXlsx[] = [];
    for (const c of elements(row.corps ?? '', 'c', lecture)) {
      const ref = /^[A-Z]{1,3}/.exec(attribut(c.attributs, 'r') ?? '')?.[0];
      const colonne = ref ? indexColonne(ref) : cellules.length;
      if (colonne < 0 || colonne >= MAX_COLONNES) continue;
      const type = attribut(c.attributs, 't') ?? 'n';
      const style = Number(attribut(c.attributs, 's') ?? '-1');
      const corps = c.corps ?? '';
      const brut = corps ? premier(corps, 'v', lecture)?.corps : undefined;

      let valeur: CelluleXlsx = null;
      if (type === 'inlineStr') {
        const is = premier(corps, 'is', lecture);
        valeur = is?.corps ? texteDesFragments(is.corps, lecture) : '';
      } else if (type === 's') valeur = partagees[Number(brut ?? '-1')] ?? null;
      else if (type === 'str') {
        valeur = decoder(brut ?? '');
        if (valeur.length > MAX_CARACTERES_PAR_CELLULE) {
          throw new XlsxIllisible('Une cellule dépasse la limite d’Excel (32 767 caractères)');
        }
      } else if (type === 'b') valeur = brut === '1';
      else if (type === 'd') {
        const date = brut ? new Date(brut) : null;
        valeur = date && Number.isFinite(date.getTime()) ? date : (brut ?? null);
      } else if (brut !== undefined && brut !== '') {
        const nombre = Number(brut);
        valeur = Number.isFinite(nombre) ? (dates.has(style) ? serieEnDate(nombre) : nombre) : null;
      }
      compter(valeur);
      // Les trous restent des trous : une cellule absente n'est pas une
      // colonne décalée.
      while (cellules.length < colonne) cellules.push(null);
      cellules[colonne] = valeur;
    }
    lignes.push(cellules);
  }

  return { nom: nomFeuille, lignes };
}
