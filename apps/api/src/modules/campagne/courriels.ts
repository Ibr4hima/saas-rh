import { sql } from 'drizzle-orm';
import type { Tx } from '../../db/tenant-db';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import type { EtapeDeLaCampagne } from '../courriels/gabarits';
import { enActivite } from '../people/en-activite';
import { EVALUATEUR } from './evaluateur';
import { nonEvalue } from './evaluable';

/* ────────────────────────────────────────────────────────────────
   Les courriels d'étape de la campagne (ADR-0299). À chaque étape, la
   personne qui doit agir ensuite l'apprend par courriel, à son adresse
   professionnelle :
   - l'auto-évaluation transmise : le N+1 ;
   - l'évaluation transmise pour signature : l'agent, et le N+2 quand la
     fiche part aussi au N+2 ;
   - l'évaluation validée par l'agent : le N+1 ;
   - les commentaires du N+2 transmis : le N+1.

   Le courriel se met en file dans la transaction de l'étape : l'étape
   refusée, rien ne part. Il remplace celui de la même étape qui attend
   encore (une auto-évaluation reprise puis transmise à nouveau ne fait
   partir qu'un courriel). Au moment de partir, il ne part pas si l'étape n'a
   plus lieu d'être : une auto-évaluation reprise, une fiche remise à zéro
   (cf. annulerCeQuiNaPlusLieu). Une personne qui n'est plus en activité, ou
   sans adresse professionnelle, ne reçoit rien.
   ──────────────────────────────────────────────────────────────── */

export type EtapeAnnoncee = EtapeDeLaCampagne['nom'];

/** Ce que la fiche dit des personnes à prévenir, le jour de l'étape. */
type Fiche = {
  annee: number;
  organisation: string;
  agent_id: string;
  agent_prenom: string;
  agent_nom: string;
  agent_email: string | null;
  agent_actif: boolean;
  n1_prenom: string | null;
  n1_nom: string | null;
  n1_email: string | null;
  n1_actif: boolean;
  n2_prenom: string | null;
  n2_nom: string | null;
  n2_email: string | null;
  n2_actif: boolean;
  a_nouveau: boolean;
  validee: boolean;
  sans_attente_du_n2: boolean;
  au: string | null;
};

/** Une personne à prévenir : en activité, avec une adresse professionnelle. */
const destinataire = (prenom: string | null, email: string | null, actif: boolean) =>
  prenom && email && actif ? { prenom, email } : null;

const nomDe = (prenom: string | null, nom: string | null) =>
  [prenom, nom].filter(Boolean).join(' ');

/**
 * Annonce l'étape de la fiche `ficheId` à qui doit agir ensuite, dans la
 * transaction de l'étape. Sans serveur de courrier, rien ne part.
 */
export async function annoncerLEtape(
  tx: Tx,
  expediteur: ExpediteurCourriels | null | undefined,
  tenantId: string,
  etape: EtapeAnnoncee,
  ficheId: string,
): Promise<void> {
  if (!expediteur?.actif) return;
  const { rows } = await tx.execute<Fiche>(sql`
    SELECT f.annee, o.name AS organisation,
           e.id AS agent_id, pa.given_name AS agent_prenom, pa.family_name AS agent_nom,
           e.work_email AS agent_email,
           (COALESCE(${enActivite(sql`e.id`)}, false)
            AND NOT ${nonEvalue(sql`e`, sql`f.annee`)}) AS agent_actif,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, n1.work_email AS n1_email,
           (n1.id IS NOT NULL AND COALESCE(${enActivite(sql`n1.id`)}, false)
            AND NOT ${nonEvalue(sql`n1`, sql`f.annee`)}) AS n1_actif,
           p2.given_name AS n2_prenom, p2.family_name AS n2_nom, n2.work_email AS n2_email,
           (n2.id IS NOT NULL AND COALESCE(${enActivite(sql`n2.id`)}, false)
            AND NOT ${nonEvalue(sql`n2`, sql`f.annee`)}) AS n2_actif,
           COALESCE(f.auto_premiere_transmission_le < f.auto_transmise_le, false) AS a_nouveau,
           f.validee_le IS NOT NULL AS validee,
           (f.envoyee_n2_le IS NULL OR f.commentaires_n2_transmis_le IS NOT NULL
            OR f.reprise_n2_le IS NOT NULL) AS sans_attente_du_n2,
           per.au::text AS au
      FROM fiches_entretien f
      JOIN employees e ON e.id = f.employee_id
      JOIN persons pa ON pa.id = e.person_id
      JOIN tenants o ON o.id = f.tenant_id
      LEFT JOIN employees n1 ON n1.id = ${EVALUATEUR}
      LEFT JOIN persons p1 ON p1.id = n1.person_id
      LEFT JOIN employees n2 ON n2.id = COALESCE(f.commentaires_n2_par, f.envoyee_n2_a)
      LEFT JOIN persons p2 ON p2.id = n2.person_id
      LEFT JOIN evaluation_periodes per ON per.annee = f.annee
     WHERE f.id = ${ficheId}`);
  const f = rows[0];
  if (!f) return;
  const agent = nomDe(f.agent_prenom, f.agent_nom);
  const n1 = nomDe(f.n1_prenom, f.n1_nom);
  const commun = { organisation: f.organisation, annee: f.annee };

  let a: { prenom: string; email: string } | null = null;
  let gabarit: EtapeDeLaCampagne | null = null;
  if (etape === 'auto_transmise') {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_actif);
    if (a) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        agent,
        agentId: f.agent_id,
        aNouveau: f.a_nouveau,
      };
    }
  } else if (etape === 'evaluation_a_valider') {
    a = destinataire(f.agent_prenom, f.agent_email, f.agent_actif);
    if (a && f.au) gabarit = { nom: etape, ...commun, prenom: a.prenom, n1, jusquau: f.au };
  } else if (etape === 'fiche_au_n2') {
    a = destinataire(f.n2_prenom, f.n2_email, f.n2_actif);
    if (a) gabarit = { nom: etape, ...commun, prenom: a.prenom, n1, agent, agentId: f.agent_id };
  } else if (etape === 'evaluation_validee') {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_actif);
    if (a) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        agent,
        agentId: f.agent_id,
        transmissible: f.sans_attente_du_n2,
      };
    }
  } else {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_actif);
    if (a) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        n2: nomDe(f.n2_prenom, f.n2_nom),
        agent,
        agentId: f.agent_id,
        transmissible: f.validee,
      };
    }
  }
  if (!a || !gabarit) return;

  // Celui de la même étape qui attend encore n'a plus lieu de partir.
  await tx.execute(sql`
    UPDATE outbound_emails SET status = 'cancelled', body_encrypted = NULL
     WHERE subject_id = ${ficheId} AND kind = ${etape} AND status = 'pending'`);
  await expediteur.mettreEnFile(tx, {
    tenantId,
    kind: etape,
    subjectId: ficheId,
    to: a.email,
    gabarit,
  });
  expediteur.bientot();
}
