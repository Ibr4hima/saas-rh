import type { ProjetDeLAgent } from '@teranga/contracts';
import { EcrivainZip } from '../../common/zip';

/* ────────────────────────────────────────────────────────────────
   L'archive des fiches de la DCH (ADR-0419) : toutes les fiches de
   l'année transmises à la DCH, en PDF complet, dans un zip rangé comme
   un classeur de dossiers. À la racine, « Évaluation annuelle 2026 » ;
   dedans, un dossier par direction, et un par projet rattaché à la
   Direction générale ; dans chacun, les fiches de ses agents, nommées
   « matricule-prenom-nom.pdf ».
   ──────────────────────────────────────────────────────────────── */

/** Ce qui range une fiche : l'agent tel qu'il était à la transmission (ADR-0314). */
export interface PlaceDeLaFiche {
  matricule: string;
  prenom: string;
  nom: string;
  direction: string | null;
  directionAbregee: string | null;
  projet: ProjetDeLAgent | null;
}

/** Le sommet de l'organigramme, la Direction générale : son nom et son sigle. */
export interface Sommet {
  nom: string;
  sigle: string | null;
}

/** Le dossier des agents rattachés à aucune direction. */
export const SANS_DIRECTION = 'Sans direction';

/** Le dossier racine de l'archive, et le nom du zip. */
export const racineDeLArchive = (annee: number) => `Évaluation annuelle ${annee}`;

/** Les noms que Windows refuse à un dossier, quelle que soit la casse. */
const NOMS_RESERVES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Un nom de dossier que Windows, macOS et Linux acceptent tous : « / » et
 * « \ » deviennent « - » (PDT/SL se range dans PDT-SL), les autres signes
 * interdits sous Windows une espace, sans point ni espace au bout.
 */
export function nomDeDossier(s: string): string {
  const nom = s
    .normalize('NFC')
    .replace(/[/\\]/g, '-')
    .replace(/[:*?"<>|\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .trim();
  return NOMS_RESERVES.test(nom) ? `${nom}-` : nom;
}

/**
 * Le dossier d'une fiche : sa direction, par son sigle, sinon son nom ;
 * pour l'agent d'un projet rattaché à la Direction générale, le projet, par
 * son sigle, sinon son nom. Un projet rattaché à une autre direction se
 * range dans le dossier de cette direction.
 */
export function dossierDeLaFiche(f: PlaceDeLaFiche, sommet: Sommet | null): string {
  const auSommet =
    f.direction === null ||
    (sommet !== null &&
      (f.direction === sommet.nom ||
        (sommet.sigle !== null && f.directionAbregee === sommet.sigle)));
  const nom =
    f.projet && auSommet
      ? (f.projet.sigle ?? f.projet.nom)
      : (f.directionAbregee ?? f.direction ?? '');
  return nomDeDossier(nom) || SANS_DIRECTION;
}

/** En minuscules, sans accents, les mots liés par des tirets : « jean-marc-dupont ». */
function enTirets(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** « 1234-jean-marc-dupont.pdf » : le matricule, le prénom et le nom (ADR-0419). */
export function nomDuFichier(f: Pick<PlaceDeLaFiche, 'matricule' | 'prenom' | 'nom'>): string {
  return `${enTirets(`${f.matricule} ${f.prenom} ${f.nom}`).slice(0, 120) || 'fiche'}.pdf`;
}

/** Une fiche de l'archive : son dossier, son nom de fichier, et de quoi dessiner son PDF. */
export interface FicheDeLArchive<D> {
  dossier: string;
  fichier: string;
  donnees: D;
}

/**
 * Les fiches rangées : par dossier, puis par nom de fichier, dans l'ordre
 * alphabétique. Deux fiches du même nom dans un dossier (deux homonymes
 * sans matricule distinct) prennent « -2 », « -3 ».
 */
export function rangerLesFiches<D>(fiches: readonly FicheDeLArchive<D>[]): FicheDeLArchive<D>[] {
  const ordre = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
  const triees = [...fiches].sort(
    (a, b) => ordre.compare(a.dossier, b.dossier) || ordre.compare(a.fichier, b.fichier),
  );
  const pris = new Set<string>();
  return triees.map((f) => {
    let fichier = f.fichier;
    for (let n = 2; pris.has(`${f.dossier}/${fichier}`.toLowerCase()); n++) {
      fichier = f.fichier.replace(/\.pdf$/, `-${n}.pdf`);
    }
    pris.add(`${f.dossier}/${fichier}`.toLowerCase());
    return { ...f, fichier };
  });
}

/** Où l'archive s'écrit : la réponse, ou un tampon dans les tests. */
export interface SortieDeLArchive {
  ecrire(morceau: Buffer): Promise<void>;
  /** Vrai quand le demandeur est parti : l'archive s'arrête là. */
  abandonnee(): boolean;
}

/**
 * La pause entre deux PDF. Un PDF se dessine d'un seul tenant, deux cents
 * millisecondes environ, sans rendre la main ; la pause laisse aux autres
 * requêtes le temps de finir, leurs allers et retours avec la base compris.
 * Deux cents fiches y gagnent cinq secondes.
 */
const PAUSE_ENTRE_DEUX_PDF_MS = 25;

/**
 * Écrit l'archive : la racine, chaque dossier, et ses fiches dessinées une
 * à une. Entre deux PDF, le serveur rend la main : les autres requêtes
 * passent pendant que l'archive se prépare. Rend faux si le demandeur est
 * parti en route.
 */
export async function ecrireLArchive<D>(
  annee: number,
  fiches: readonly FicheDeLArchive<D>[],
  dessiner: (donnees: D) => Promise<Buffer>,
  sortie: SortieDeLArchive,
): Promise<boolean> {
  const zip = new EcrivainZip((m) => sortie.ecrire(m));
  const racine = racineDeLArchive(annee);
  await zip.dossier(racine);
  let dossier: string | null = null;
  for (const f of rangerLesFiches(fiches)) {
    await new Promise<void>((resolve) => setTimeout(resolve, PAUSE_ENTRE_DEUX_PDF_MS));
    if (sortie.abandonnee()) return false;
    if (f.dossier !== dossier) {
      dossier = f.dossier;
      await zip.dossier(`${racine}/${dossier}`);
    }
    await zip.fichier(`${racine}/${dossier}/${f.fichier}`, await dessiner(f.donnees));
  }
  if (sortie.abandonnee()) return false;
  await zip.fermer();
  return true;
}

let archiveEnPreparation = false;

/**
 * Une archive à la fois sur le serveur (ADR-0419) : la suivante attend que
 * la première soit écrite. Rend de quoi libérer la place, une seule fois ;
 * nul si une archive se prépare déjà.
 */
export function prendreLeTourDeLArchive(): (() => void) | null {
  if (archiveEnPreparation) return null;
  archiveEnPreparation = true;
  let libre = false;
  return () => {
    if (libre) return;
    libre = true;
    archiveEnPreparation = false;
  };
}
