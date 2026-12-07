import { sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { FUSEAU_HORAIRE, type Tx } from '../../db/tenant-db';
import { detenteursDe, directionDuPersonnel, estDeLaDCH } from '../acces/dch';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import { evaluable } from '../evaluations/circuit';
import { enActivite } from '../people/en-activite';

/* ────────────────────────────────────────────────────────────────
   Le récapitulatif quotidien de la DCH (ADR-0300).

   Du lundi au vendredi, à 16 h, la DCH apprend par courriel combien de
   fiches d'évaluation lui ont été transmises dans la journée : celles
   transmises depuis le récapitulatif précédent (la veille à 16 h, le
   vendredi pour le lundi) jusqu'à 16 h. Une fiche transmise après 16 h
   compte dans celui du jour ouvré suivant. Aucune fiche, aucun courriel.

   La veille passe chaque minute (ADR-0067) : passé 16 h, son premier
   passage du jour fait le récapitulatif et l'inscrit, une fois par jour et
   par organisation, même avec plusieurs instances. Une API arrêtée à 16 h
   le fait à son retour ; arrêtée jusqu'au lendemain, le récapitulatif
   suivant reprend les fiches depuis le dernier inscrit : aucune ne se perd.

   « La DCH » : qui dirige la direction du personnel, et les membres de la
   DCH qui ont l'habilitation « Tableau de bord », qui lisent aussi le suivi
   des évaluations (ADR-0221).
   ──────────────────────────────────────────────────────────────── */

/** L'heure du récapitulatif, à l'heure de l'organisation. */
export const HEURE_DU_RECAPITULATIF = 16;

const JOURS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Le jour (AAAA-MM-JJ), l'heure et le jour de la semaine (1, lundi, à 7) à l'heure de l'organisation. */
function surPlace(instant: Date): { jour: string; heure: number; semaine: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSEAU_HORAIRE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    })
      .formatToParts(instant)
      .map((x) => [x.type, x.value]),
  ) as Record<string, string>;
  return {
    jour: `${p.year}-${p.month}-${p.day}`,
    heure: Number(p.hour),
    semaine: JOURS.indexOf(p.weekday ?? '') + 1,
  };
}

/** Le moment du récapitulatif d'un jour `j` (expression SQL de date). */
const aSeizeHeures = (j: ReturnType<typeof sql>) =>
  sql`((${j} + make_time(${HEURE_DU_RECAPITULATIF}::int, 0, 0)) AT TIME ZONE ${FUSEAU_HORAIRE})`;

/**
 * Le récapitulatif du jour, s'il est l'heure et qu'il n'est pas encore
 * fait : il s'inscrit, puis part à la DCH s'il compte au moins une fiche.
 * Rend le nombre de fiches, ou `null` quand il n'y a rien à faire.
 */
export async function recapitulerPourLaDCH(
  tx: Tx,
  tenantId: string,
  expediteur: ExpediteurCourriels | null | undefined,
  maintenant = new Date(),
): Promise<number | null> {
  const { jour, heure, semaine } = surPlace(maintenant);
  if (semaine > 5 || heure < HEURE_DU_RECAPITULATIF) return null;
  const date = sql`${jour}::date`;
  // Fait : la veille repasse chaque minute jusqu'à minuit.
  const { rows: fait } = await tx.execute(
    sql`SELECT 1 FROM recapitulatifs_dch WHERE jour = ${date} LIMIT 1`,
  );
  if (fait.length > 0) return null;
  // Sans fiche d'évaluation, l'organisation n'a pas de campagne : rien à
  // récapituler, rien à inscrire (ADR-0308).
  const { rows: fiches } = await tx.execute(sql`SELECT 1 FROM fiches_entretien LIMIT 1`);
  if (fiches.length === 0) return null;
  // Depuis le précédent ; le premier part du jour ouvré d'avant.
  const veille = sql`(${date} - ${semaine === 1 ? 3 : 1}::int)`;
  const id = uuidv7();
  const { rows } = await tx.execute<{ id: string; fiches: number; annee: number | null }>(sql`
    WITH fenetre AS (
      SELECT COALESCE((SELECT max(r.jusqua) FROM recapitulatifs_dch r WHERE r.jour < ${date}),
                      ${aSeizeHeures(veille)}) AS depuis,
             ${aSeizeHeures(date)} AS jusqua
    ), transmises AS (
      SELECT count(*)::int AS fiches, max(f.annee)::int AS annee
        FROM fiches_entretien f, fenetre w
       WHERE f.transmise_dch_le > w.depuis AND f.transmise_dch_le <= w.jusqua
    ), inscrit AS (
      INSERT INTO recapitulatifs_dch (id, tenant_id, jour, jusqua, fiches)
      SELECT ${id}, ${tenantId}, ${date}, w.jusqua, t.fiches FROM fenetre w, transmises t
      ON CONFLICT (tenant_id, jour) DO NOTHING
      RETURNING id, fiches
    )
    SELECT i.id, i.fiches, t.annee FROM inscrit i, transmises t`);
  const inscrit = rows[0];
  // Déjà fait aujourd'hui, par ce passage ou un autre.
  if (!inscrit) return null;
  if (inscrit.fiches > 0 && inscrit.annee !== null && expediteur?.actif) {
    await envoyerALaDCH(tx, tenantId, expediteur, inscrit.id, inscrit.fiches, inscrit.annee);
  }
  return inscrit.fiches;
}

/** Le courriel du récapitulatif, à chaque personne de la DCH qui suit les évaluations. */
async function envoyerALaDCH(
  tx: Tx,
  tenantId: string,
  expediteur: ExpediteurCourriels,
  recapitulatifId: string,
  fiches: number,
  annee: number,
): Promise<void> {
  const dch = await directionDuPersonnel(tx);
  if (!dch) return;
  const qui = new Set<string>();
  if (dch.directeurEmployeeId) qui.add(dch.directeurEmployeeId);
  for (const id of await detenteursDe(tx, 'pilotage')) {
    if (await estDeLaDCH(tx, dch, id)) qui.add(id);
  }
  if (qui.size === 0) return;
  const { rows: destinataires } = await tx.execute<{ prenom: string; email: string }>(sql`
    SELECT p.given_name AS prenom, e.work_email AS email
      FROM employees e
      JOIN persons p ON p.id = e.person_id AND p.deleted_at IS NULL
     WHERE e.id = ANY(${`{${[...qui].join(',')}}`}::uuid[])
       AND e.work_email IS NOT NULL AND ${enActivite(sql`e.id`)}
     ORDER BY p.family_name, p.given_name`);
  if (destinataires.length === 0) return;
  const { rows: suivi } = await tx.execute<{
    organisation: string;
    a_evaluer: number;
    transmises: number;
  }>(sql`
    SELECT (SELECT o.name FROM tenants o WHERE o.id = ${tenantId}) AS organisation,
           count(*)::int AS a_evaluer, count(f.transmise_dch_le)::int AS transmises
      FROM employees e
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE ${evaluable(sql`e`)}`);
  const s = suivi[0];
  if (!s) return;
  for (const d of destinataires) {
    await expediteur.mettreEnFile(tx, {
      tenantId,
      kind: 'recapitulatif_dch',
      subjectId: recapitulatifId,
      to: d.email,
      gabarit: {
        nom: 'recapitulatif_dch',
        prenom: d.prenom,
        organisation: s.organisation,
        annee,
        fiches,
        transmises: s.transmises,
        aEvaluer: s.a_evaluer,
      },
    });
  }
  expediteur.bientot();
}
