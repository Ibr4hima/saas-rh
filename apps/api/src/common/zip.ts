import { deflateRawSync } from 'node:zlib';

/**
 * Les archives zip de l'API, écrites à la main : le classeur Excel
 * (ADR-0386), qui en est une, et l'archive des fiches de la DCH (ADR-0419).
 * Des noms en UTF-8, signalés comme tels (bit 11), que Windows, macOS et
 * Linux lisent avec leurs accents ; ni zip64 ni chiffrement : une archive
 * reste sous 4 Go et 65 535 entrées.
 */

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Buffer): number {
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

/** Les noms sont en UTF-8 (bit 11 des drapeaux). */
const NOMS_EN_UTF8 = 0x0800;
/** L'attribut MS-DOS d'un dossier. */
const ATTRIBUT_DOSSIER = 0x10;
const LIMITE_32_BITS = 0xffffffff;
const LIMITE_DES_ENTREES = 0xffff;

/** Une entrée de l'archive, déjà encodée : son en-tête local, son nom, ses octets. */
interface EntreeEncodee {
  locale: Buffer[];
  centrale: (decalage: number) => Buffer[];
  longueur: number;
}

/**
 * Encode une entrée. `contenu` nul : un dossier, `nom` finissant par « / ».
 * `niveau` : la compression deflate, de 1 à 9 ; 0 garde les octets tels
 * quels.
 */
function encoder(
  nom: string,
  contenu: Buffer | null,
  niveau: number,
  { heure, jour }: { heure: number; jour: number },
): EntreeEncodee {
  const octetsDuNom = Buffer.from(nom.normalize('NFC'), 'utf8');
  const brut = contenu ?? Buffer.alloc(0);
  const deflate = contenu !== null && niveau > 0;
  const donnees = deflate ? deflateRawSync(brut, { level: niveau }) : brut;
  const crc = contenu === null ? 0 : crc32(brut);
  const methode = deflate ? 8 : 0;
  const locale = Buffer.alloc(30);
  locale.writeUInt32LE(0x04034b50, 0);
  locale.writeUInt16LE(20, 4);
  locale.writeUInt16LE(NOMS_EN_UTF8, 6);
  locale.writeUInt16LE(methode, 8);
  locale.writeUInt16LE(heure, 10);
  locale.writeUInt16LE(jour, 12);
  locale.writeUInt32LE(crc, 14);
  locale.writeUInt32LE(donnees.length, 18);
  locale.writeUInt32LE(brut.length, 22);
  locale.writeUInt16LE(octetsDuNom.length, 26);
  locale.writeUInt16LE(0, 28);
  return {
    locale: [locale, octetsDuNom, donnees],
    longueur: locale.length + octetsDuNom.length + donnees.length,
    centrale: (decalage) => {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0);
      c.writeUInt16LE(20, 4);
      c.writeUInt16LE(20, 6);
      c.writeUInt16LE(NOMS_EN_UTF8, 8);
      c.writeUInt16LE(methode, 10);
      c.writeUInt16LE(heure, 12);
      c.writeUInt16LE(jour, 14);
      c.writeUInt32LE(crc, 16);
      c.writeUInt32LE(donnees.length, 20);
      c.writeUInt32LE(brut.length, 24);
      c.writeUInt16LE(octetsDuNom.length, 28);
      c.writeUInt32LE(contenu === null ? ATTRIBUT_DOSSIER : 0, 38);
      c.writeUInt32LE(decalage, 42);
      return [c, octetsDuNom];
    },
  };
}

/** La fin de l'archive : le nombre d'entrées, et où commence leur répertoire. */
function finDeLArchive(entrees: number, repertoire: number, debut: number): Buffer {
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entrees, 8);
  fin.writeUInt16LE(entrees, 10);
  fin.writeUInt32LE(repertoire, 12);
  fin.writeUInt32LE(debut, 16);
  return fin;
}

/**
 * Une archive zip écrite au fil de l'eau : chaque entrée part dès qu'elle
 * est prête, sans attendre les suivantes, et le répertoire ferme l'archive.
 * `ecrire` reçoit les octets dans l'ordre et peut faire attendre la suite
 * (la place manque dans la réponse, par exemple).
 */
export class EcrivainZip {
  private decalage = 0;
  private readonly repertoire: Buffer[] = [];
  private entrees = 0;
  private readonly quand: { heure: number; jour: number };

  constructor(
    private readonly ecrire: (morceau: Buffer) => Promise<void>,
    quand: Date = new Date(),
  ) {
    this.quand = dateDos(quand);
  }

  /** Un dossier : son nom finit par « / ». */
  dossier(nom: string): Promise<void> {
    return this.ajouter(nom.endsWith('/') ? nom : `${nom}/`, null, 0);
  }

  /** Un fichier ; `niveau` 0 le garde tel quel, de 1 à 9 le compresse. */
  fichier(nom: string, contenu: Buffer, niveau = 6): Promise<void> {
    return this.ajouter(nom, contenu, niveau);
  }

  /** Le répertoire des entrées, puis la fin : l'archive est complète. */
  async fermer(): Promise<void> {
    const repertoire = Buffer.concat(this.repertoire);
    await this.ecrire(
      Buffer.concat([repertoire, finDeLArchive(this.entrees, repertoire.length, this.decalage)]),
    );
  }

  private async ajouter(nom: string, contenu: Buffer | null, niveau: number): Promise<void> {
    const e = encoder(nom, contenu, niveau, this.quand);
    if (this.entrees + 1 > LIMITE_DES_ENTREES || this.decalage + e.longueur > LIMITE_32_BITS) {
      throw new Error('Archive trop grande pour le format zip sans zip64');
    }
    this.repertoire.push(...e.centrale(this.decalage));
    this.entrees += 1;
    this.decalage += e.longueur;
    await this.ecrire(Buffer.concat(e.locale));
  }
}

/** Une archive zip en mémoire, ses entrées déflatées au niveau 9, dans l'ordre donné. */
export function archiveZip(
  entrees: readonly { nom: string; contenu: Buffer }[],
  quand: Date,
): Buffer {
  const quandDos = dateDos(quand);
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let decalage = 0;
  for (const { nom, contenu } of entrees) {
    const e = encoder(nom, contenu, 9, quandDos);
    locales.push(...e.locale);
    centrales.push(...e.centrale(decalage));
    decalage += e.longueur;
  }
  const repertoire = Buffer.concat(centrales);
  return Buffer.concat([
    ...locales,
    repertoire,
    finDeLArchive(entrees.length, repertoire.length, decalage),
  ]);
}
