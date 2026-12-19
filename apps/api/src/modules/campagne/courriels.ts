import { sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { Tx } from '../../db/tenant-db';
import { directionDuPersonnel } from '../acces/dch';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import { objetDe, pageDeLEtape, type EtapeDeLaCampagne } from '../courriels/gabarits';
import { notifier } from '../notifications/notifier';
import { enActivite } from '../people/en-activite';
import { EVALUATEUR } from './evaluateur';
import { nonEvalue } from './evaluable';

/* ────────────────────────────────────────────────────────────────
   Les courriels d'étape de la campagne (ADR-0299). À chaque étape, la
   personne qui doit agir ensuite l'apprend par courriel, à son adresse
   professionnelle :
   - l'auto-évaluation transmise : le N+1 ;
   - l'évaluation transmise pour signature : l'agent ;
   - l'évaluation validée par l'agent : le N+1, avec la suite de la fiche ;
   - la fiche arrivée chez le N+2, validée de l'agent et du N+1 : le N+2,
     quand le N+1 la lui envoie (ADR-0417) ;
   - la fiche transmise à la DCH par le N+2 : le N+1 ;
   - des objectifs ajoutés par un import à une fiche commencée : l'agent,
     dont l'auto-évaluation peut revenir (ADR-0441).

   Le courriel se met en file dans la transaction de l'étape : l'étape
   refusée, rien ne part. Il remplace celui de la même étape qui attend
   encore (une auto-évaluation reprise puis transmise à nouveau ne fait
   partir qu'un courriel). Au moment de partir, il ne part pas si l'étape n'a
   plus lieu d'être : une auto-évaluation reprise, une fiche remise à zéro
   (cf. annulerCeQuiNaPlusLieu). Une personne qui n'est plus en activité ne
   reçoit rien ; sans adresse professionnelle, pas de courriel.

   Chaque courriel a son double dans la cloche de la même personne
   (ADR-0373) : l'objet du courriel pour titre, la page de son bouton pour
   lien, sans second courriel. Il naît avec l'étape, serveur de courrier ou
   non, et remplace celui de la même étape sur la même fiche. La fiche
   transmise à la DCH, elle, ne part pas par courriel : la personne qui
   dirige la DCH l'apprend dans sa cloche, et le N+2 aussi, qui en garde la
   copie finale (ADR-0417).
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
  agent_compte: string | null;
  agent_actif: boolean;
  n1_prenom: string | null;
  n1_nom: string | null;
  n1_email: string | null;
  n1_compte: string | null;
  n1_actif: boolean;
  n2_prenom: string | null;
  n2_nom: string | null;
  n2_email: string | null;
  n2_compte: string | null;
  n2_actif: boolean;
  a_nouveau: boolean;
  suite: 'reservee' | 'n2' | 'dch';
  ensuite: 'n2' | 'dch';
  avec_commentaires: boolean;
  au: string | null;
  rendue: boolean;
  a_noter: number;
  auto_au: string | null;
  auto_ouverte: boolean;
};

/** Une personne à prévenir : en activité ; son adresse professionnelle et son compte, s'il y en a. */
const destinataire = (
  prenom: string | null,
  email: string | null,
  compte: string | null,
  actif: boolean,
) => (prenom && actif ? { prenom, email, compte } : null);

/** La clé des annonces d'une étape sur une fiche : la plus récente remplace les autres. */
const cleDeLAnnonce = (ficheId: string, etape: string) => `campagne:${ficheId}:${etape}:`;

const nomDe = (prenom: string | null, nom: string | null) =>
  [prenom, nom].filter(Boolean).join(' ');

/**
 * Annonce l'étape de la fiche `ficheId` à qui doit agir ensuite, dans la
 * transaction de l'étape : dans sa cloche, et par courriel quand un serveur
 * de courrier est là.
 */
export async function annoncerLEtape(
  tx: Tx,
  expediteur: ExpediteurCourriels | null | undefined,
  tenantId: string,
  etape: EtapeAnnoncee,
  ficheId: string,
): Promise<void> {
  const { rows } = await tx.execute<Fiche>(sql`
    SELECT f.annee, o.name AS organisation,
           e.id AS agent_id, pa.given_name AS agent_prenom, pa.family_name AS agent_nom,
           e.work_email AS agent_email, pa.user_id AS agent_compte,
           (COALESCE(${enActivite(sql`e.id`)}, false)
            AND NOT ${nonEvalue(sql`e`, sql`f.annee`)}) AS agent_actif,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, n1.work_email AS n1_email,
           p1.user_id AS n1_compte,
           (n1.id IS NOT NULL AND COALESCE(${enActivite(sql`n1.id`)}, false)
            AND NOT ${nonEvalue(sql`n1`, sql`f.annee`)}) AS n1_actif,
           p2.given_name AS n2_prenom, p2.family_name AS n2_nom, n2.work_email AS n2_email,
           p2.user_id AS n2_compte,
           (n2.id IS NOT NULL AND COALESCE(${enActivite(sql`n2.id`)}, false)
            AND NOT ${nonEvalue(sql`n2`, sql`f.annee`)}) AS n2_actif,
           COALESCE(f.auto_premiere_transmission_le < f.auto_transmise_le, false) AS a_nouveau,
           -- Où en est la fiche, validée par l'agent (ADR-0417) : partie à la
           -- DCH, arrivée chez le N+2, ou en attente de la partie réservée.
           CASE WHEN f.transmise_dch_le IS NOT NULL THEN 'dch'
                WHEN f.envoyee_n2_le IS NOT NULL AND f.commentaires_n2_transmis_le IS NULL
                     AND f.reprise_n2_le IS NULL THEN 'n2'
                ELSE 'reservee' END AS suite,
           CASE WHEN f.n2_apres_signature AND f.envoyee_n2_a IS NOT NULL
                     AND f.reprise_n2_le IS NULL AND f.commentaires_n2_transmis_le IS NULL
                THEN 'n2' ELSE 'dch' END AS ensuite,
           btrim(COALESCE(f.commentaires_n2, '')) <> '' AS avec_commentaires,
           per.au::text AS au,
           -- Les objectifs corrigés (ADR-0441) : l'auto-évaluation rendue a
           -- ses nouveaux objectifs à noter ; en cours, ceux encore sans note.
           f.objectifs_a_noter IS NOT NULL AS rendue,
           CASE WHEN f.objectifs_a_noter IS NOT NULL THEN jsonb_array_length(f.objectifs_a_noter)
                ELSE (SELECT count(*)::int FROM jsonb_array_elements(f.objectifs) o
                       WHERE jsonb_typeof(f.auto #> ARRAY['objectifs', o ->> 'id', 'note'])
                             IS DISTINCT FROM 'number') END AS a_noter,
           COALESCE(per.auto_au, per.au)::text AS auto_au,
           CURRENT_DATE <= COALESCE(per.auto_au, per.au) AS auto_ouverte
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

  let a: ReturnType<typeof destinataire> = null;
  let gabarit: EtapeDeLaCampagne | null = null;
  if (etape === 'auto_transmise') {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_compte, f.n1_actif);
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
    a = destinataire(f.agent_prenom, f.agent_email, f.agent_compte, f.agent_actif);
    if (a && f.au) gabarit = { nom: etape, ...commun, prenom: a.prenom, n1, jusquau: f.au };
  } else if (etape === 'fiche_au_n2') {
    a = destinataire(f.n2_prenom, f.n2_email, f.n2_compte, f.n2_actif);
    if (a) gabarit = { nom: etape, ...commun, prenom: a.prenom, n1, agent, agentId: f.agent_id };
  } else if (etape === 'objectifs_corriges') {
    // Une auto-évaluation en cours dont la période est passée ne se
    // complète plus : rien à annoncer. Rendue, elle se complète jusqu'à la
    // fin de la campagne.
    a = destinataire(f.agent_prenom, f.agent_email, f.agent_compte, f.agent_actif);
    const jusquau = f.rendue ? f.au : f.auto_ouverte ? f.auto_au : null;
    if (a && jusquau) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        rendue: f.rendue,
        aNoter: f.a_noter,
        jusquau,
      };
    }
  } else if (etape === 'evaluation_validee') {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_compte, f.n1_actif);
    if (a) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        agent,
        agentId: f.agent_id,
        suite: f.suite === 'reservee' ? `reservee_puis_${f.ensuite}` : f.suite,
      };
    }
  } else {
    a = destinataire(f.n1_prenom, f.n1_email, f.n1_compte, f.n1_actif);
    if (a) {
      gabarit = {
        nom: etape,
        ...commun,
        prenom: a.prenom,
        n2: nomDe(f.n2_prenom, f.n2_nom),
        agent,
        agentId: f.agent_id,
        avecCommentaires: f.avec_commentaires,
      };
    }
  }
  if (!a || !gabarit) return;

  // Dans la cloche : l'objet du courriel, la page de son bouton (ADR-0373).
  if (a.compte) {
    const cle = cleDeLAnnonce(ficheId, etape);
    await notifier(tx, tenantId, a.compte, {
      type: `campagne.${etape}`,
      sujet: 'campagne',
      title: objetDe(gabarit),
      link: pageDeLEtape(gabarit),
      dedupeKey: `${cle}${uuidv7()}`,
      remplace: cle,
      sansCourriel: true,
    });
  }
  if (!a.email || !expediteur?.actif) return;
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

/**
 * La fiche `ficheId` vient d'être transmise à la DCH par le compte
 * `parUserId` : la personne qui dirige la DCH l'apprend dans sa cloche,
 * sans courriel, et ouvre de là la fiche de l'agent (ADR-0373). Rien pour
 * une fiche transmise de sa propre main. Revenue après une correction de
 * ses objectifs, la fiche le dit (ADR-0441).
 */
export async function annoncerALaDCH(
  tx: Tx,
  tenantId: string,
  ficheId: string,
  parUserId: string,
): Promise<void> {
  const directeur = (await directionDuPersonnel(tx))?.directeur;
  if (!directeur || directeur.userId === parUserId) return;
  const { rows } = await tx.execute<{
    agent_id: string;
    prenom: string;
    nom: string;
    corrigee: boolean;
    deja: boolean;
  }>(sql`
    SELECT e.id AS agent_id, pa.given_name AS prenom, pa.family_name AS nom,
           f.avant_la_correction IS NOT NULL AS corrigee,
           f.avant_la_correction ? 'transmiseALaDCHLe' AS deja
      FROM fiches_entretien f
      JOIN employees e ON e.id = f.employee_id
      JOIN persons pa ON pa.id = e.person_id
     WHERE f.id = ${ficheId}`);
  const f = rows[0];
  if (!f) return;
  const cle = cleDeLAnnonce(ficheId, 'transmise_dch');
  await notifier(tx, tenantId, directeur.userId, {
    type: 'campagne.transmise_dch',
    sujet: 'campagne',
    title: `L’évaluation de ${nomDe(f.prenom, f.nom)} a été transmise ${f.deja ? 'de nouveau ' : ''}à la DCH${f.corrigee ? ', objectifs corrigés' : ''}`,
    link: `/evaluation-annuelle/dch/${f.agent_id}`,
    dedupeKey: `${cle}${uuidv7()}`,
    remplace: cle,
    sansCourriel: true,
  });
}

/**
 * La fiche `ficheId` vient de partir à la DCH : le N+2 gardé avec elle en
 * reçoit la copie finale, dans sa cloche, sans courriel, qu'il l'ait
 * commentée ou non (ADR-0417). Rien de son propre geste, ni pour une
 * personne qui n'est plus en activité.
 */
export async function annoncerLaCopieFinale(
  tx: Tx,
  tenantId: string,
  ficheId: string,
  parUserId: string,
): Promise<void> {
  const { rows } = await tx.execute<{
    agent_id: string;
    prenom: string;
    nom: string;
    compte: string | null;
    actif: boolean;
  }>(sql`
    SELECT e.id AS agent_id, pa.given_name AS prenom, pa.family_name AS nom,
           p2.user_id AS compte,
           (COALESCE(${enActivite(sql`n2.id`)}, false)
            AND NOT ${nonEvalue(sql`n2`, sql`f.annee`)}) AS actif
      FROM fiches_entretien f
      JOIN employees e ON e.id = f.employee_id
      JOIN persons pa ON pa.id = e.person_id
      JOIN employees n2 ON n2.id = f.envoyee_n2_a
      JOIN persons p2 ON p2.id = n2.person_id
     WHERE f.id = ${ficheId}`);
  const f = rows[0];
  if (!f?.compte || !f.actif || f.compte === parUserId) return;
  const cle = cleDeLAnnonce(ficheId, 'copie_finale');
  await notifier(tx, tenantId, f.compte, {
    type: 'campagne.copie_finale',
    sujet: 'campagne',
    title: `Copie finale de la fiche d’évaluation de ${nomDe(f.prenom, f.nom)}`,
    link: `/evaluation-annuelle/n2/${f.agent_id}`,
    dedupeKey: `${cle}${uuidv7()}`,
    remplace: cle,
    sansCourriel: true,
  });
}

/**
 * Les annonces d'une étape qui n'a plus lieu, ou de toute la fiche remise à
 * zéro (ADR-0270, ADR-0271), quittent les cloches, comme leurs courriels
 * encore en file ne partent plus. Une fiche qui revient de la DCH retire
 * aussi celles de son départ (ADR-0448).
 */
export async function retirerLesAnnonces(
  tx: Tx,
  ficheIds: readonly string[],
  etape?: EtapeAnnoncee | 'transmise_dch' | 'copie_finale',
): Promise<void> {
  if (ficheIds.length === 0) return;
  const suite = etape ? `${etape}:` : '';
  await tx.execute(sql`
    UPDATE notifications n SET remplacee_le = now()
      FROM unnest(${`{${ficheIds.join(',')}}`}::uuid[]) AS x(id)
     WHERE n.dedupe_key ^@ ('campagne:' || x.id || ':' || ${suite})
       AND n.remplacee_le IS NULL`);
}
