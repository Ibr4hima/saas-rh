import { inflateRawSync } from 'node:zlib';
import { crc32 } from '../src/common/zip';

/** Une entrée lue d'une archive zip. */
export interface EntreeLue {
  nom: string;
  dossier: boolean;
  /** Le nom est signalé en UTF-8 (bit 11). */
  utf8: boolean;
  octets: Buffer;
}

/**
 * Lit une archive zip comme un outil de décompression : par son répertoire
 * central, puis chaque entrée à son en-tête local, sa somme de contrôle
 * vérifiée. Une archive incomplète ou fausse fait échouer la lecture.
 */
export function lireLeZip(zip: Buffer): EntreeLue[] {
  const fin = zip.length - 22;
  if (fin < 0 || zip.readUInt32LE(fin) !== 0x06054b50) throw new Error('Fin d’archive absente');
  const nombre = zip.readUInt16LE(fin + 10);
  let p = zip.readUInt32LE(fin + 16);
  if (p + zip.readUInt32LE(fin + 12) !== fin) throw new Error('Répertoire mal placé');
  const entrees: EntreeLue[] = [];
  for (let i = 0; i < nombre; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('En-tête central attendu');
    const drapeaux = zip.readUInt16LE(p + 8);
    const methode = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const compresse = zip.readUInt32LE(p + 20);
    const taille = zip.readUInt32LE(p + 24);
    const longueurDuNom = zip.readUInt16LE(p + 28);
    const extra = zip.readUInt16LE(p + 30);
    const commentaire = zip.readUInt16LE(p + 32);
    const attributs = zip.readUInt32LE(p + 38);
    const local = zip.readUInt32LE(p + 42);
    const nom = zip.subarray(p + 46, p + 46 + longueurDuNom).toString('utf8');
    p += 46 + longueurDuNom + extra + commentaire;

    if (zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`En-tête local attendu : ${nom}`);
    const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const donnees = zip.subarray(debut, debut + compresse);
    const octets = methode === 8 ? inflateRawSync(donnees) : Buffer.from(donnees);
    if (octets.length !== taille || crc32(octets) !== crc) {
      throw new Error(`Contenu altéré : ${nom}`);
    }
    entrees.push({
      nom,
      dossier: nom.endsWith('/') && (attributs & 0x10) !== 0,
      utf8: (drapeaux & 0x0800) !== 0,
      octets,
    });
  }
  return entrees;
}
