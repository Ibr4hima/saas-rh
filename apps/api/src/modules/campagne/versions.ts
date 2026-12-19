import { createHash } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { problem } from '../../common/problem';

/* ────────────────────────────────────────────────────────────────
   La version d'une saisie de la fiche (ADR-0395).

   Chaque page de saisie lit une version avec la fiche : l'empreinte de ce
   qui est écrit dans les colonnes de sa saisie. Chaque enregistrement la
   renvoie dans l'en-tête `If-Match` ; la fiche ne prend le texte que si la
   saisie n'a pas bougé depuis. Sinon, 412 : un autre onglet, un autre
   appareil l'a changée entre-temps, et le dernier enregistrement
   n'écrase plus le précédent en silence. Sans en-tête, l'écriture se fait
   comme avant.
   ──────────────────────────────────────────────────────────────── */

export type SaisieVersionnee = 'auto' | 'evaluation' | 'n2' | 'agent' | 'objectifs';

/** Les colonnes de chaque saisie : la page de l'évaluation écrit l'une puis l'autre. */
const COLONNES: Record<SaisieVersionnee, readonly string[]> = {
  auto: ['auto'],
  evaluation: ['evaluation', 'reservee'],
  n2: ['commentaires_n2'],
  agent: ['commentaires_agent'],
  objectifs: ['objectifs_brouillon', 'objectifs'],
};

/**
 * Les saisies qu'une correction des objectifs fait relire (ADR-0441) : leur
 * version change avec elle, et une page restée ouverte pendant l'import ne
 * réécrit pas la fiche. Sans correction, leur version ne change pas.
 */
const APRES_UNE_CORRECTION: ReadonlySet<SaisieVersionnee> = new Set([
  'auto',
  'evaluation',
  'n2',
  'agent',
]);

/** La version d'une saisie sans ligne : rien d'écrit. */
export const VERSION_SANS_FICHE = createHash('md5').update('').digest('hex');

/**
 * L'empreinte SQL de la saisie sur la ligne `ligne` de `fiches_entretien`
 * (un alias, ou le nom de la table). Les colonnes et l'alias viennent du
 * code, jamais d'une requête.
 */
export function versionSql(saisie: SaisieVersionnee, ligne: 'f' | 'fiches_entretien'): SQL {
  const parties = COLONNES[saisie]
    .map((c) => `coalesce(${ligne}.${c}::text, '')`)
    .join(` || '|' || `);
  const correction = APRES_UNE_CORRECTION.has(saisie)
    ? ` || coalesce('|' || extract(epoch from ${ligne}.objectifs_corriges_le)::text, '')`
    : '';
  return sql.raw(`md5(${parties}${correction})`);
}

/** La condition d'une écriture : la saisie telle que la page l'a lue ; sans version, aucune. */
export function siLaVersion(
  saisie: SaisieVersionnee,
  ligne: 'f' | 'fiches_entretien',
  attendue: string | null,
): SQL {
  return attendue === null ? sql`TRUE` : sql`${versionSql(saisie, ligne)} = ${attendue}`;
}

/**
 * La version que la page a lue, depuis l'en-tête `If-Match` : `"…"`, sans
 * ses guillemets ; `null` sans en-tête. Une version mal formée est refusée.
 */
export function versionAttendue(ifMatch: string | string[] | undefined): string | null {
  if (ifMatch === undefined) return null;
  const brute = (Array.isArray(ifMatch) ? ifMatch.join(',') : ifMatch).trim();
  if (brute === '') return null;
  const v = brute.replace(/^W\//, '').replace(/^"([^"]*)"$/, '$1');
  if (!/^[0-9a-f]{32}$/.test(v)) {
    problem(400, 'campagne.version_invalide', 'Version de la saisie illisible');
  }
  return v;
}

/**
 * Le brouillon de l'évaluation de la personne qui dirige la direction a
 * changé depuis la lecture de la page (ADR-0403) : rien ne s'écrit, et la
 * transmission ne part pas. Son code dit à la page quelle partie recharger.
 */
export function brouillonModifieAilleurs(): never {
  return problem(
    412,
    'campagne.brouillon_modifie_ailleurs',
    'Vos choix ont été modifiés ailleurs',
    'Un autre onglet ou un autre appareil les a enregistrés entre-temps. Rechargez la page pour reprendre la dernière version.',
  );
}

/** La saisie a changé depuis la lecture de la page : rien ne s'écrit. */
export function saisieModifieeAilleurs(): never {
  return problem(
    412,
    'campagne.saisie_modifiee_ailleurs',
    'Cette fiche a été modifiée ailleurs',
    'Un autre onglet ou un autre appareil l’a enregistrée entre-temps. Rechargez la page pour reprendre la dernière version.',
  );
}
