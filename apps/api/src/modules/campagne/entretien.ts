import { sql } from 'drizzle-orm';
import type { EntretienPlanifie, ModeDeLEntretien, DureeDeLEntretien } from '@teranga/contracts';
import { FUSEAU_HORAIRE, type Tx } from '../../db/tenant-db';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import type { EntretienAnnonce } from '../courriels/gabarits';
import { adresseDe, nomDeLExpediteur } from '../courriels/transports';
import { enActivite } from '../people/en-activite';

/* ────────────────────────────────────────────────────────────────
   L'entretien d'évaluation, fixé par le N+1 avec l'agent (ADR-0301).

   Un par fiche, dans `entretiens` : le N+1 le fixe, le déplace, l'annule.
   À chaque changement, l'agent reçoit un courriel avec l'invitation pour son
   calendrier, et le N+1 aussi, pour le sien : l'invitation porte le même
   identifiant d'un envoi à l'autre et le numéro du changement, la dernière
   remplace les précédentes. Une invitation pas encore partie quand
   l'entretien change ne part plus : la nouvelle la remplace ; une
   annulation ne part qu'à qui avait reçu l'invitation.
   ──────────────────────────────────────────────────────────────── */

/** L'entretien tel qu'il est en base, à l'heure de l'organisation. */
type Ligne = {
  id: string;
  date: string;
  heure: string;
  duree: number;
  mode: ModeDeLEntretien;
  lieu: string | null;
  par_employee_id: string;
  annule: boolean;
  lien_teams: string | null;
  calendrier: 'a_faire' | 'fait' | 'echec' | null;
};

const COLONNES = sql`e.id, to_char(e.debut AT TIME ZONE ${FUSEAU_HORAIRE}, 'YYYY-MM-DD') AS date,
  to_char(e.debut AT TIME ZONE ${FUSEAU_HORAIRE}, 'HH24:MI') AS heure, e.duree, e.mode, e.lieu,
  e.par_employee_id, e.annule_le IS NOT NULL AS annule, e.lien_teams, e.calendrier`;

const planifie = (l: Ligne): EntretienPlanifie => ({
  date: l.date,
  heure: l.heure,
  duree: l.duree as DureeDeLEntretien,
  mode: l.mode,
  lieu: l.lieu,
  lienTeams: l.lien_teams,
});

/** L'entretien de la fiche `ficheId`, annulé ou non ; verrouillé avec `pourEcrire`. */
export async function entretienDe(
  tx: Tx,
  ficheId: string,
  pourEcrire = false,
): Promise<Ligne | null> {
  const { rows } = await tx.execute<Ligne>(sql`
    SELECT ${COLONNES} FROM entretiens e WHERE e.fiche_id = ${ficheId}
    ${pourEcrire ? sql`FOR UPDATE` : sql``}`);
  return rows[0] ?? null;
}

/** L'entretien fixé pour l'agent `employeeId` cette année ; `null` sans entretien, ou annulé. */
export async function entretienDeLAgent(
  tx: Tx,
  employeeId: string,
  annee: number,
): Promise<EntretienPlanifie | null> {
  return (await ligneDeLAgent(tx, employeeId, annee)).entretien;
}

/**
 * L'entretien de l'agent, et si le calendrier Microsoft 365 du N+1 a manqué
 * son dernier changement (ADR-0302) : annulé ou non.
 */
export async function ligneDeLAgent(
  tx: Tx,
  employeeId: string,
  annee: number,
): Promise<{ entretien: EntretienPlanifie | null; horsOutlook: boolean }> {
  const { rows } = await tx.execute<Ligne>(sql`
    SELECT ${COLONNES}
      FROM entretiens e JOIN fiches_entretien f ON f.id = e.fiche_id
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}`);
  const l = rows[0];
  return {
    entretien: l && !l.annule ? planifie(l) : null,
    horsOutlook: l?.calendrier === 'echec',
  };
}

/** Ce qu'un changement a fait de l'entretien : fixé (ou fixé à nouveau), déplacé, annulé. */
export type ChangementDEntretien = 'fixe' | 'deplace' | 'annule';

/** Ce que l'invitation et le courriel disent de l'entretien et de ses deux personnes. */
type Annonce = {
  annee: number;
  organisation: string;
  debut: string;
  duree: number;
  mode: ModeDeLEntretien;
  lieu: string | null;
  version: number;
  agent_id: string;
  agent_prenom: string;
  agent_nom: string;
  agent_email: string | null;
  agent_actif: boolean;
  n1_prenom: string;
  n1_nom: string;
  n1_email: string | null;
  n1_actif: boolean;
};

/**
 * Annonce le changement de l'entretien `entretienId` à l'agent et au N+1
 * qui l'organise, dans la transaction du geste. Sans serveur de courrier,
 * rien ne part.
 */
export async function annoncerLEntretien(
  tx: Tx,
  expediteur: ExpediteurCourriels | null | undefined,
  tenantId: string,
  entretienId: string,
  changement: ChangementDEntretien,
  /**
   * L'annonce part telle quelle, sans tenir compte des courriels déjà
   * partis : le calendrier Microsoft 365 a manqué ce changement (ADR-0302).
   */
  o: { forcer?: boolean } = {},
): Promise<void> {
  if (!expediteur?.actif) return;
  const { rows } = await tx.execute<Annonce>(sql`
    SELECT f.annee, o.name AS organisation, e.debut::text AS debut, e.duree, e.mode, e.lieu,
           e.version,
           a.id AS agent_id, pa.given_name AS agent_prenom, pa.family_name AS agent_nom,
           a.work_email AS agent_email, COALESCE(${enActivite(sql`a.id`)}, false) AS agent_actif,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, n1.work_email AS n1_email,
           COALESCE(${enActivite(sql`n1.id`)}, false) AS n1_actif
      FROM entretiens e
      JOIN fiches_entretien f ON f.id = e.fiche_id
      JOIN tenants o ON o.id = e.tenant_id
      JOIN employees a ON a.id = f.employee_id
      JOIN persons pa ON pa.id = a.person_id
      JOIN employees n1 ON n1.id = e.par_employee_id
      JOIN persons p1 ON p1.id = n1.person_id
     WHERE e.id = ${entretienId}`);
  const x = rows[0];
  if (!x) return;
  const agent = `${x.agent_prenom} ${x.agent_nom}`;
  const n1 = `${x.n1_prenom} ${x.n1_nom}`;
  const aLAgent = x.agent_email && x.agent_actif ? x.agent_email : null;
  const auN1 = x.n1_email && x.n1_actif ? x.n1_email : null;

  // L'invitation qui attend encore n'a plus lieu de partir : celle-ci la remplace.
  await tx.execute(sql`
    UPDATE outbound_emails SET status = 'cancelled', body_encrypted = NULL
     WHERE subject_id = ${entretienId} AND status = 'pending'
       AND kind IN ('entretien_fixe', 'entretien_deplace', 'entretien_annule')`);

  const participants = [
    ...(aLAgent ? [{ nom: agent, email: aLAgent }] : []),
    ...(auN1 ? [{ nom: n1, email: auN1 }] : []),
  ];
  const de = expediteur.adresseDEnvoi;
  const organisateur = { nom: nomDeLExpediteur(de), email: adresseDe(de) };
  for (const [pour, prenom, email] of [
    ['agent', x.agent_prenom, aLAgent],
    ['n1', x.n1_prenom, auN1],
  ] as const) {
    if (!email) continue;
    // L'invitation est-elle en cours chez ce destinataire ? Le dernier courriel parti le dit.
    const { rows: dernier } = await tx.execute<{ kind: string }>(sql`
      SELECT kind FROM outbound_emails
       WHERE subject_id = ${entretienId} AND recipient = ${email} AND status = 'sent'
         AND kind IN ('entretien_fixe', 'entretien_deplace', 'entretien_annule')
       ORDER BY created_at DESC, id DESC LIMIT 1`);
    const enCours = dernier[0] !== undefined && dernier[0].kind !== 'entretien_annule';
    let nom: EntretienAnnonce['nom'];
    if (o.forcer) {
      nom = `entretien_${changement}`;
    } else if (changement === 'annule') {
      // Rien à retirer d'un calendrier qui ne l'a jamais reçu.
      if (!enCours) continue;
      nom = 'entretien_annule';
    } else {
      nom = changement === 'deplace' && enCours ? 'entretien_deplace' : 'entretien_fixe';
    }
    const gabarit: EntretienAnnonce = {
      nom,
      pour,
      prenom,
      organisation: x.organisation,
      annee: x.annee,
      agent,
      agentId: x.agent_id,
      agentPrevenu: aLAgent !== null,
      n1,
      debut: new Date(x.debut).toISOString(),
      duree: x.duree,
      mode: x.mode,
      lieu: x.lieu,
      invitation: { uid: entretienId, sequence: x.version, organisateur, participants },
    };
    await expediteur.mettreEnFile(tx, {
      tenantId,
      kind: nom,
      subjectId: entretienId,
      to: email,
      gabarit,
    });
  }
  expediteur.bientot();
}
