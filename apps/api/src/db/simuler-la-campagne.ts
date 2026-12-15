/**
 * Simuler une campagne d'évaluation complète, pour voir le suivi et la
 * synthèse des évaluations remplis avant la vraie campagne (ADR-0333) :
 * chaque agent à évaluer s'auto-évalue, et évalue au passage la personne
 * qui dirige sa direction (ADR-0344) ; son évaluateur l'évalue, l'agent
 * valide, la fiche part à la DCH.
 *
 *   pnpm campagne:simuler                           essai à blanc : rien ne change
 *   pnpm campagne:simuler --confirmer               simule la campagne
 *   pnpm campagne:simuler --annuler                 essai à blanc de l'annulation
 *   pnpm campagne:simuler --annuler --confirmer     efface ce que la simulation a écrit
 *   --annee <AAAA>                                  une autre année que celle de la campagne
 *   --organisation <identifiant>                    quand la base en compte plusieurs
 *
 * Une base locale seulement, jamais en production : les évaluations sont
 * fictives. Une fiche déjà commencée reste telle quelle ; une fiche sans
 * objectif en reçoit trois, fictifs. Rien ne part par courriel. La même
 * organisation et la même année donnent toujours la même simulation.
 *
 * L'annulation remet à zéro les fiches que la simulation a écrites, leur
 * retire les objectifs fictifs, et efface les réponses de l'année à
 * l'évaluation des personnes qui dirigent une direction : anonymes, elles
 * ne se distinguent pas de vraies réponses.
 *
 * La simulation passe par le rôle de l'application (APP_DATABASE_URL), sous
 * le cloisonnement des organisations, comme le site : le propriétaire de la
 * base l'ignore, et une règle comme « le DG n'est pas évalué » y lirait
 * l'organisation voisine. L'annulation, elle, passe par le propriétaire
 * (DATABASE_URL), seul à pouvoir effacer des réponses anonymes, avec
 * l'organisation écrite dans chaque requête.
 *
 * Tout se joue dans UNE transaction : à blanc, elle s'annule à la fin, et le
 * bilan dit exactement ce que la commande ferait.
 */
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { parse } from 'pg-connection-string';
import { v7 as uuidv7 } from 'uuid';
import {
  autoEvaluationSchema,
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  dateEnLettres,
  evaluationDuN1Schema,
  evaluationDuN1Vide,
  objectifEvalueSchema,
  partieReserveeSchema,
  type CleDeCompetence,
  type CleDeLEvaluationDuDirecteur,
  type Niveau,
  type NoteDObjectif,
  type ObjectifEvalue,
} from '@teranga/contracts';
import { EncryptionService } from '../common/encryption.service';
import { loadEnv } from '../config/env';
import { figerLesFichesTransmises } from '../modules/campagne/campagne.service';
import { directeurDeLaDirection } from '../modules/campagne/directeur';
import { evaluable } from '../modules/campagne/evaluable';
import { EVALUATEUR } from '../modules/campagne/evaluateur';
import { ficheCommencee, REMISE_A_ZERO } from '../modules/campagne/remise-a-zero';
import { envoyerLaReponse } from '../modules/campagne/reponses-anonymes';
import { directionDeLUnite } from '../modules/people/chaine';
import { LOCAL_HOSTS } from './reset';
import * as schema from './schema';
import type { Tx } from './tenant-db';

// ──────────────────────────────────────────────── la base visée

/**
 * Une base locale seulement, et jamais en production : la simulation écrit
 * des évaluations fictives. La chaîne se lit avec l'analyseur de `pg`, comme
 * le garde de `db:reset` : un `?host=` distant ne passe pas pour local.
 */
export function exigerUneBaseLocale(url: string, nodeEnv: string): void {
  if (nodeEnv === 'production') {
    throw new Error('La simulation est interdite quand NODE_ENV=production.');
  }
  let hote: string;
  let base: string;
  try {
    const p = parse(url);
    hote = (p.host ?? '')
      .trim()
      .replace(/^\[|\]$/g, '')
      .toLowerCase();
    base = p.database ?? '';
  } catch {
    throw new Error(
      'DATABASE_URL n’est pas une chaîne de connexion exploitable : la simulation s’arrête.',
    );
  }
  if (!base)
    throw new Error('La simulation ne sait pas quelle base elle remplirait : elle s’arrête.');
  if (hote.startsWith('/') || LOCAL_HOSTS.has(hote)) return;
  throw new Error(
    `La simulation remplirait la base « ${base} » sur l’hôte « ${hote || 'inconnu'} » : ` +
      'elle ne s’écrit que sur une base locale.',
  );
}

// ──────────────────────────────────────────────── le hasard, rejouable

/** Un nombre de 0 à 1, toujours le même pour la même clé : la simulation se rejoue à l'identique. */
function hasard(...cle: (string | number)[]): number {
  return createHash('sha256').update(cle.join(':')).digest().readUInt32BE(0) / 2 ** 32;
}

/** Une loi normale, par Box-Muller, sur deux tirages de la même clé. */
function normale(moyenne: number, ecart: number, ...cle: (string | number)[]): number {
  const u = 1 - hasard(...cle, 'u');
  const v = hasard(...cle, 'v');
  return moyenne + ecart * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const borne = (x: number, bas: number, haut: number) => Math.min(Math.max(x, bas), haut);
const niveauDe = (v: number): Niveau => (v >= 0.85 ? 'A' : v >= 0.62 ? 'B' : v >= 0.42 ? 'C' : 'D');
const noteDe = (v: number): NoteDObjectif => (v >= 0.85 ? 4 : v >= 0.6 ? 3 : v >= 0.4 ? 2 : 1);
const choisir = <T>(liste: readonly T[], ...cle: (string | number)[]): T =>
  liste[Math.floor(hasard(...cle) * liste.length)]!;

/**
 * L'identifiant d'un objectif fictif : toujours le même pour l'agent,
 * l'année et le rang, au format d'un UUID. L'annulation le reconnaît.
 */
export function idDObjectifSimule(employeeId: string, annee: number, rang: number): string {
  const h = createHash('sha256').update(`simulation:${employeeId}:${annee}:${rang}`).digest('hex');
  const variante = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// ──────────────────────────────────────────────── ce que la simulation écrit

/** Les compétences où une organisation réussit plus ou moins, d'une année à l'autre. */
const DECALAGES: Partial<Record<CleDeCompetence, number>> = {
  connaissances: 0.04,
  qualite: 0.01,
  organisation: -0.07,
  initiative: -0.05,
  engagement: 0.05,
  equipe: 0.03,
  responsabilite: 0.02,
  imprevus: -0.04,
  assiduite: 0.06,
  resolution: -0.03,
  management: -0.02,
  accompagnement: -0.07,
  delegation: -0.06,
  cohesion: 0.01,
  exemplarite: 0.03,
};

const DECALAGES_DU_DIRECTEUR: Record<CleDeLEvaluationDuDirecteur, number> = {
  vision: 0.02,
  mobilisation: -0.02,
  delegation: -0.05,
  developpement: -0.07,
  decision: 0,
  performance: 0.01,
  communication: 0.03,
};

const OBJECTIFS = [
  'Réduire les délais de traitement des dossiers',
  'Mener à bien le projet prioritaire de la direction',
  'Former deux collègues aux outils du service',
  'Fiabiliser les tableaux de bord mensuels',
  'Améliorer la satisfaction des usagers',
  'Documenter les procédures du service',
];

const FORMATIONS = [
  { intitule: 'Gestion de projet', justification: 'Mieux piloter les dossiers transversaux.' },
  {
    intitule: 'Rédaction administrative',
    justification: 'Gagner en clarté dans les notes et les courriers.',
  },
  {
    intitule: 'Outils bureautiques avancés',
    justification: 'Automatiser les tableaux de suivi.',
  },
  {
    intitule: 'Prise de parole en public',
    justification: 'Présenter les travaux devant les partenaires.',
  },
];

const RESULTATS: Record<NoteDObjectif, string> = {
  4: 'Atteint au-delà de ce qui était prévu.',
  3: 'Atteint, dans les délais.',
  2: 'Atteint en partie, avec du retard sur la dernière étape.',
  1: 'Peu avancé : les priorités ont changé en cours d’année.',
};

/** Une phrase au moins par objectif, comme l'écran la demande au N+1 (ADR-0339). */
const COMMENTAIRES_DU_N1: Record<NoteDObjectif, string> = {
  4: 'Résultat remarquable, au-delà de ce qui était prévu.',
  3: 'Résultat conforme aux attentes.',
  2: 'Résultat à consolider l’an prochain.',
  1: 'Objectif à reprendre avec un appui.',
};

/** La fiche que la simulation laisse, et ce qu'elle a mis où. */
type Etape = 'dch' | 'validee' | 'chez_l_agent' | 'chez_le_n1';

const etapeDe = (t: number): Etape =>
  t < 0.86 ? 'dch' : t < 0.92 ? 'validee' : t < 0.96 ? 'chez_l_agent' : 'chez_le_n1';

const ilYA = (jours: number) => new Date(Date.now() - jours * 86_400_000);

export interface BilanDeLaSimulation {
  annee: number;
  /** Les fiches simulées : jusqu'à la DCH, ou encore en chemin. */
  transmises: number;
  enChemin: number;
  /** Les fiches simulées qui n'avaient pas d'objectif et en ont reçu trois. */
  objectifsAjoutes: number;
  /** Les fiches déjà commencées : la simulation n'y touche pas. */
  dejaCommencees: number;
  /** Les agents sans évaluateur : ni N+1 en activité, ni évaluateur choisi. */
  sansEvaluateur: number;
  /**
   * L'évaluation des personnes qui dirigent une direction : les évaluations
   * ajoutées, et les personnes qu'elles notent (ADR-0344).
   */
  evaluationsDesDirecteurs: number;
  directeurs: number;
  /**
   * AAAA-MM-JJ : la fin de l'auto-évaluation, quand elle n'est pas encore
   * passée ; la synthèse ne montre ces évaluations qu'après. `null` sinon.
   */
  resultatsApres: string | null;
  /** Une direction du personnel a son responsable : la synthèse s'ouvre pour cette personne. */
  dchDirigee: boolean;
  applique: boolean;
}

export interface BilanDeLAnnulation {
  annee: number;
  /** Les fiches simulées, remises à zéro. */
  fiches: number;
  /** Celles dont les objectifs fictifs s'en vont. */
  objectifsRetires: number;
  /**
   * L'évaluation des personnes qui dirigent une direction, effacée pour
   * l'année : les comptes de chaque personne évaluée, et la réponse de
   * chaque agent, brouillon ou envoyée.
   */
  directeurs: number;
  reponses: number;
  applique: boolean;
}

/** Un essai à blanc : la transaction s'annule, le bilan remonte. */
class EssaiABlanc<T> extends Error {
  constructor(readonly bilan: T) {
    super('essai à blanc');
  }
}

/**
 * La transaction de la simulation, sur une connexion du rôle de
 * l'application : au nom de l'organisation, sans auteur.
 */
async function dansLOrganisation<T>(
  client: Client,
  tenantId: string,
  appliquer: boolean,
  travail: (tx: Tx) => Promise<T>,
): Promise<T> {
  try {
    return await drizzle(client, { schema }).transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      await tx.execute(
        sql`SELECT set_config('app.tenant_id', ${tenantId}, true),
                   set_config('app.user_id', '', true)`,
      );
      const bilan = await travail(tx);
      if (!appliquer) throw new EssaiABlanc(bilan);
      return bilan;
    });
  } catch (e) {
    if (e instanceof EssaiABlanc) return e.bilan as T;
    throw e;
  }
}

/** `client` : une connexion du rôle de l'application (APP_DATABASE_URL). */
export async function simulerLaCampagne(
  client: Client,
  tenantId: string,
  { annee, appliquer }: { annee: number; appliquer: boolean },
): Promise<BilanDeLaSimulation> {
  return dansLOrganisation(client, tenantId, appliquer, async (tx) => ({
    ...(await simulerDans(tx, tenantId, annee)),
    applique: appliquer,
  }));
}

async function simulerDans(
  tx: Tx,
  tenantId: string,
  annee: number,
): Promise<Omit<BilanDeLaSimulation, 'applique'>> {
  const { rows: agents } = await tx.execute<{
    id: string;
    fiche_id: string | null;
    commencee: boolean;
    objectifs: unknown;
    evaluateur: string | null;
    direction: string | null;
  }>(sql`
    SELECT e.id, f.id AS fiche_id, COALESCE(${sql.raw(ficheCommencee('f'))}, false) AS commencee,
           f.objectifs, v.id AS evaluateur,
           ${directionDeLUnite(sql`a.org_unit_id`, 'name')} AS direction
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN employees v ON v.id = ${EVALUATEUR} AND v.status = 'active'
     WHERE e.tenant_id = ${tenantId} AND ${evaluable(sql`e`)}
     ORDER BY p.family_name, p.given_name`);

  // Encadre une équipe : au moins un agent à évaluer l'a pour évaluateur.
  const encadrants = new Set(agents.flatMap((a) => (a.evaluateur ? [a.evaluateur] : [])));
  let transmises = 0;
  let enChemin = 0;
  let objectifsAjoutes = 0;
  let dejaCommencees = 0;
  let sansEvaluateur = 0;
  /** Les agents dont la simulation a transmis l'auto-évaluation. */
  const autoTransmises: string[] = [];

  for (const a of agents) {
    if (a.commencee) {
      dejaCommencees += 1;
      continue;
    }
    if (!a.evaluateur) {
      sansEvaluateur += 1;
      continue;
    }
    const cle = (...suite: (string | number)[]) => [a.id, annee, ...suite];
    const encadre = encadrants.has(a.id);
    const lus = objectifEvalueSchema.array().safeParse(a.objectifs ?? []);
    const existants = lus.success ? lus.data : [];
    const objectifs: ObjectifEvalue[] =
      existants.length > 0
        ? existants
        : [0, 1, 2].map((rang) => ({
            id: idDObjectifSimule(a.id, annee, rang),
            intitule: OBJECTIFS[(Math.floor(hasard(...cle('objectifs')) * 6) + rang) % 6]!,
          }));
    if (existants.length === 0) objectifsAjoutes += 1;

    // L'agent : une capacité, un peu plus haute ou plus basse selon sa
    // direction ; et sa façon de se noter, souvent un peu plus haut.
    const capacite = borne(
      normale(
        0.68 + (hasard(annee, a.direction ?? 'sans direction') - 0.5) * 0.12,
        0.12,
        ...cle('capacite'),
      ),
      0.3,
      0.97,
    );
    const biais = normale(0.06, 0.08, ...cle('biais'));
    const competences: Partial<Record<CleDeCompetence, Niveau>> = {};
    const competencesDeLAgent: Partial<Record<CleDeCompetence, Niveau>> = {};
    for (const c of competencesDe(encadre)) {
      const v = capacite + (DECALAGES[c.cle] ?? 0) + normale(0, 0.08, ...cle(c.cle));
      competences[c.cle] = niveauDe(v);
      competencesDeLAgent[c.cle] = niveauDe(v + biais + normale(0, 0.05, ...cle(c.cle, 'auto')));
    }
    const notesDuN1 = objectifs.map((o) =>
      noteDe(capacite - 0.09 + normale(0, 0.16, ...cle(o.id))),
    );
    const notesDeLAgent = objectifs.map((o) =>
      noteDe(capacite - 0.09 + biais + normale(0, 0.12, ...cle(o.id, 'auto'))),
    );

    const difficultes = hasard(...cle('difficultes')) < 0.5;
    const auto = {
      ...autoEvaluationSchema.parse({
        ...autoEvaluationVide(),
        vecu: 'Une année chargée, avec des dossiers variés et un rythme soutenu.',
        aDesDifficultes: difficultes,
        difficultes: difficultes
          ? 'Des délais serrés au second semestre.\nDes outils encore en déploiement.'
          : '',
        objectifs: Object.fromEntries(
          objectifs.map((o, i) => [
            o.id,
            { note: notesDeLAgent[i]!, resultats: RESULTATS[notesDeLAgent[i]!] },
          ]),
        ),
        autresRealisations: 'Appui à l’organisation d’un événement de la direction.',
        competences: competencesDeLAgent,
        avenir: 'Prendre davantage de responsabilités sur les projets de la direction.',
        missions: 'Le suivi des dossiers transversaux.',
        contraintes: 'Des délais de validation parfois longs.',
        aDesCompetencesInexploitees: false,
      }),
      // La marque de la simulation, que l'annulation retrouve. La lecture
      // de la fiche l'ignore.
      simulation: { objectifs: existants.length === 0 },
    };

    const etape = etapeDe(hasard(...cle('etape')));
    const decalage = Math.floor(hasard(...cle('jours')) * 4);
    const autoLe = ilYA(21 + decalage);
    const evaluationLe = etape === 'chez_le_n1' ? null : ilYA(12 + decalage);
    const valideeLe = etape === 'dch' || etape === 'validee' ? ilYA(8 + decalage) : null;
    const dchLe = etape === 'dch' ? ilYA(1 + decalage) : null;
    const formations =
      capacite < 0.6 || hasard(...cle('formation')) < 0.35
        ? [choisir(FORMATIONS, ...cle('formation', 1))]
        : [];
    const evaluation = evaluationLe
      ? evaluationDuN1Schema.parse({
          ...evaluationDuN1Vide(),
          objectifs: Object.fromEntries(
            objectifs.map((o, i) => [
              o.id,
              { note: notesDuN1[i]!, commentaire: COMMENTAIRES_DU_N1[notesDuN1[i]!] },
            ]),
          ),
          competences,
          formations,
          entretienConfirme: true,
          dateDeLEntretien: new Date(evaluationLe.getTime() - 2 * 86_400_000)
            .toISOString()
            .slice(0, 10),
        })
      : null;
    const reservee = evaluationLe
      ? partieReserveeSchema.parse({
          comprehension: niveauDe(capacite + normale(0, 0.06, ...cle('comprehension'))),
          tenue: niveauDe(capacite + normale(0, 0.06, ...cle('tenue'))),
          observations: 'Un engagement constant, des progrès à faire sur l’organisation.',
        })
      : null;

    const valeurs = {
      objectifs: JSON.stringify(objectifs),
      auto: JSON.stringify(auto),
      evaluation: evaluation ? JSON.stringify(evaluation) : null,
      reservee: reservee ? JSON.stringify(reservee) : null,
      commentaires: valideeLe
        ? JSON.stringify({ aDesCommentaires: false, commentaires: '' })
        : null,
    };
    const ficheId = a.fiche_id ?? uuidv7();
    if (!a.fiche_id) {
      await tx.execute(sql`
        INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs)
        VALUES (${ficheId}, ${tenantId}, ${a.id}, ${annee}, ${valeurs.objectifs}::jsonb)`);
    }
    await tx.execute(sql`
      UPDATE fiches_entretien
         SET objectifs = ${valeurs.objectifs}::jsonb,
             auto = ${valeurs.auto}::jsonb,
             auto_transmise_le = ${autoLe},
             auto_premiere_transmission_le = ${autoLe},
             evaluation = ${valeurs.evaluation}::jsonb,
             reservee = ${valeurs.reservee}::jsonb,
             evaluation_par_employee_id = ${evaluationLe ? a.evaluateur : null},
             evaluation_transmise_le = ${evaluationLe},
             encadre_une_equipe = ${evaluationLe ? encadre : null},
             validee_le = ${valideeLe},
             commentaires_agent = ${valeurs.commentaires}::jsonb,
             transmise_dch_le = ${dchLe},
             transmise_dch_par = ${dchLe ? a.evaluateur : null},
             updated_at = now()
       WHERE id = ${ficheId}`);
    if (dchLe) transmises += 1;
    else enChemin += 1;
    autoTransmises.push(a.id);
  }

  // Les fiches parties à la DCH figent l'identité du jour, comme à une
  // vraie transmission (ADR-0314).
  for (let tour = 0; tour < 100; tour++) {
    if ((await figerLesFichesTransmises(tx, tenantId)) === 0) break;
  }

  // L'évaluation de la personne qui dirige la direction, partie avec
  // chaque auto-évaluation transmise (ADR-0344) : chaque personne est vue un
  // peu mieux ou un peu moins bien.
  const enc = new EncryptionService();
  let evaluationsDesDirecteurs = 0;
  const directeursEvalues = new Set<string>();
  for (const id of autoTransmises) {
    const directeur = await directeurDeLaDirection(tx, id);
    if (!directeur) continue;
    const qualite = borne(normale(0.66, 0.14, directeur.id, annee, 'qualite'), 0.3, 0.95);
    const niveaux = Object.fromEntries(
      CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((c) => [
        c,
        niveauDe(qualite + DECALAGES_DU_DIRECTEUR[c] + normale(0, 0.1, id, annee, c, 'directeur')),
      ]),
    ) as Record<CleDeLEvaluationDuDirecteur, Niveau>;
    const ajoutee = await envoyerLaReponse(tx, enc, {
      tenantId,
      annee,
      moi: id,
      directeur: directeur.id,
      reponses: { niveaux },
    });
    if (ajoutee) {
      evaluationsDesDirecteurs += 1;
      directeursEvalues.add(directeur.id);
    }
  }
  // La synthèse ne les montre qu'une fois l'auto-évaluation close.
  const { rows: fin } = await tx.execute<{ fin: string }>(sql`
    SELECT COALESCE(auto_au, au)::text AS fin FROM evaluation_periodes
     WHERE annee = ${annee} AND CURRENT_DATE <= COALESCE(auto_au, au)`);

  const { rows: dch } = await tx.execute<{ dirigee: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM org_units
                    WHERE tenant_id = ${tenantId} AND direction_du_personnel
                      AND deleted_at IS NULL AND manager_employee_id IS NOT NULL) AS dirigee`);
  return {
    annee,
    transmises,
    enChemin,
    objectifsAjoutes,
    dejaCommencees,
    sansEvaluateur,
    evaluationsDesDirecteurs,
    directeurs: directeursEvalues.size,
    resultatsApres: evaluationsDesDirecteurs > 0 ? (fin[0]?.fin ?? null) : null,
    dchDirigee: dch[0]?.dirigee === true,
  };
}

/**
 * Efface ce que la simulation a écrit : ses fiches repartent de zéro, sans
 * leurs objectifs fictifs ; les réponses de l'année à l'évaluation des
 * personnes qui dirigent une direction s'effacent.
 * `client` : une connexion du propriétaire (DATABASE_URL), qui ignore le
 * cloisonnement des organisations : chaque requête nomme la sienne.
 */
export async function annulerLaSimulation(
  client: Client,
  tenantId: string,
  { annee, appliquer }: { annee: number; appliquer: boolean },
): Promise<BilanDeLAnnulation> {
  await client.query('BEGIN');
  try {
    await client.query(`SET LOCAL lock_timeout = '5s'`);
    const { rows } = await client.query<{ id: string; objectifs: boolean }>(
      `SELECT id, COALESCE((auto -> 'simulation' ->> 'objectifs')::boolean, false) AS objectifs
         FROM fiches_entretien
        WHERE tenant_id = $1 AND annee = $2 AND auto -> 'simulation' IS NOT NULL`,
      [tenantId, annee],
    );
    const fiches = rows.map((r) => r.id);
    const sansObjectifs = rows.filter((r) => r.objectifs).map((r) => r.id);
    if (fiches.length > 0) {
      await client.query(
        `UPDATE fiches_entretien
            SET ${REMISE_A_ZERO},
                objectifs = CASE WHEN id = ANY($2::uuid[]) THEN '[]'::jsonb ELSE objectifs END,
                updated_at = now()
          WHERE id = ANY($1::uuid[])`,
        [fiches, sansObjectifs],
      );
      // Un entretien fixé sur une fiche simulée s'annule avec elle, comme à
      // la remise à zéro (ADR-0301).
      await client.query(
        `UPDATE entretiens
            SET annule_le = now(), version = version + 1, updated_at = now(),
                calendrier = CASE WHEN evenement_id IS NOT NULL THEN 'a_faire' ELSE calendrier END,
                calendrier_changement = CASE WHEN evenement_id IS NOT NULL THEN 'annule'
                                             ELSE calendrier_changement END
          WHERE fiche_id = ANY($1::uuid[]) AND annule_le IS NULL`,
        [fiches],
      );
    }
    const efface = async (table: string) =>
      (
        await client.query(`DELETE FROM ${table} WHERE tenant_id = $1 AND annee = $2`, [
          tenantId,
          annee,
        ])
      ).rowCount ?? 0;
    const bilan: BilanDeLAnnulation = {
      annee,
      fiches: fiches.length,
      objectifsRetires: sansObjectifs.length,
      directeurs: await efface('evaluation_des_directeurs_resultats'),
      reponses: await efface('evaluation_des_directeurs_reponses'),
      applique: appliquer,
    };
    await client.query(appliquer ? 'COMMIT' : 'ROLLBACK');
    return bilan;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

// ──────────────────────────────────────────────── la commande

const pluriel = (n: number, mot: string, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;

/** Le bilan de la simulation, en lignes : ce qui est fait, ou ce qui le serait. */
export function lignesDeLaSimulation(b: BilanDeLaSimulation, options: string[] = []): string[] {
  const fait = b.applique;
  const simulees = b.transmises + b.enChemin;
  const lignes: string[] = [];
  if (simulees === 0) {
    lignes.push(
      b.dejaCommencees > 0
        ? '  Aucune fiche à simuler : celles de l’année sont toutes commencées.'
        : '  Aucune fiche à simuler : aucun agent à évaluer n’a d’évaluateur.',
    );
  } else {
    lignes.push(
      `  ${fait ? 'Fiches simulées' : 'Fiches à simuler'} : ${simulees}, dont ${b.transmises} ` +
        `${fait ? 'transmises à la DCH' : 'jusqu’à la DCH'}` +
        (b.enChemin > 0 ? ` et ${b.enChemin} encore en chemin` : ''),
    );
  }
  if (b.objectifsAjoutes > 0) {
    lignes.push(
      `  Objectifs fictifs : trois par fiche, sur ${pluriel(b.objectifsAjoutes, 'fiche')} sans objectif`,
    );
  }
  if (b.dejaCommencees > 0) {
    lignes.push(
      `  Laissées telles quelles : ${pluriel(b.dejaCommencees, 'fiche déjà commencée', 'fiches déjà commencées')}`,
    );
  }
  if (b.sansEvaluateur > 0) {
    lignes.push(`  Sans évaluateur, pas de fiche simulée : ${pluriel(b.sansEvaluateur, 'agent')}`);
  }
  lignes.push(
    b.evaluationsDesDirecteurs > 0
      ? `  Évaluation des capacités managériales : ${pluriel(b.evaluationsDesDirecteurs, 'évaluation')}` +
          `${fait ? '' : ' à ajouter'}, sur ` +
          pluriel(
            b.directeurs,
            'personne qui dirige une direction',
            'personnes qui dirigent une direction',
          )
      : '  Évaluation des capacités managériales : aucune évaluation à ajouter',
  );
  if (b.resultatsApres) {
    lignes.push(
      `  Elles se liront dans la synthèse une fois l’auto-évaluation close, après le ${dateEnLettres(b.resultatsApres)}.`,
    );
  }
  if (!b.dchDirigee) {
    lignes.push(
      '',
      'Attention : la direction du personnel n’a pas de responsable dans l’organigramme ; ' +
        'la synthèse ne s’ouvrira pour personne.',
    );
  }
  const commande = (...debut: string[]) => [...debut, ...options].join(' ');
  if (b.dejaCommencees > 0) {
    lignes.push(
      '',
      `Pour simuler aussi les fiches commencées : ${commande('pnpm campagne:reinitialiser --confirmer')}, puis cette commande.`,
    );
  }
  lignes.push(
    '',
    fait
      ? 'C’est fait. La synthèse des évaluations s’ouvre depuis le suivi, avec le compte de la personne qui dirige la DCH.'
      : `Essai à blanc : rien n’a changé. Pour simuler : ${commande('pnpm campagne:simuler --confirmer')}`,
  );
  if (fait)
    lignes.push(`Pour tout effacer : ${commande('pnpm campagne:simuler --annuler --confirmer')}`);
  return lignes;
}

/** Le bilan de l'annulation, en lignes. */
export function lignesDeLAnnulation(b: BilanDeLAnnulation, options: string[] = []): string[] {
  const fait = b.applique;
  if (b.fiches === 0 && b.reponses === 0 && b.directeurs === 0) {
    return [
      '  Rien à annuler : aucune fiche simulée, aucune évaluation des capacités managériales cette année.',
    ];
  }
  const lignes: string[] = [];
  if (b.fiches > 0) {
    lignes.push(
      `  ${fait ? 'Fiches simulées remises à zéro' : 'Fiches simulées à remettre à zéro'} : ${b.fiches}` +
        (b.objectifsRetires > 0
          ? `, objectifs fictifs ${fait ? 'retirés' : 'à retirer'} sur ${b.objectifsRetires}`
          : ''),
    );
  }
  lignes.push(
    `  Évaluation des capacités managériales de l’année ${fait ? 'effacée' : 'à effacer'} : ` +
      `${pluriel(b.reponses, 'réponse')}, sur ` +
      pluriel(b.directeurs, 'personne évaluée', 'personnes évaluées'),
    '',
    fait
      ? 'C’est fait : la campagne repart de zéro pour ces fiches.'
      : `Essai à blanc : rien n’a changé. Pour annuler : ${['pnpm campagne:simuler --annuler --confirmer', ...options].join(' ')}`,
  );
  return lignes;
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2);
  const valeur = (option: string): string | undefined => {
    const rang = args.indexOf(option);
    if (rang < 0) return undefined;
    const v = args[rang + 1];
    if (!v || v.startsWith('--')) throw new Error(`${option} attend une valeur.`);
    return v;
  };
  const appliquer = args.includes('--confirmer');
  const annuler = args.includes('--annuler');
  const anneeDemandee = valeur('--annee');
  const identifiant = valeur('--organisation');
  if (anneeDemandee !== undefined && !/^20\d\d$/.test(anneeDemandee)) {
    throw new Error('--annee attend une année, comme 2026.');
  }

  const env = loadEnv();
  exigerUneBaseLocale(env.DATABASE_URL, env.NODE_ENV);
  exigerUneBaseLocale(env.APP_DATABASE_URL, env.NODE_ENV);
  const annee = anneeDemandee
    ? Number(anneeDemandee)
    : (env.CAMPAGNE_D_EVALUATION ?? new Date().getFullYear());
  const cible = parse(env.DATABASE_URL);
  const client = new Client({ connectionString: env.DATABASE_URL });
  const application = new Client({ connectionString: env.APP_DATABASE_URL });
  await client.connect();
  await application.connect();
  try {
    const { rows: organisations } = await client.query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM tenants ORDER BY created_at`,
    );
    const organisation = identifiant
      ? organisations.find((o) => o.slug === identifiant)
      : organisations.length === 1
        ? organisations[0]
        : undefined;
    if (!organisation) {
      console.error(
        identifiant
          ? `Aucune organisation « ${identifiant} » dans cette base.`
          : 'Cette base compte plusieurs organisations : précisez laquelle avec --organisation.',
      );
      for (const o of organisations) console.error(`  ${o.slug}  (${o.name})`);
      process.exitCode = 1;
      return;
    }
    console.log(
      `Organisation ${organisation.name} (${organisation.slug}), base « ${cible.database} » sur ${cible.host ?? 'socket local'}.`,
    );
    const options = [
      ...(anneeDemandee ? ['--annee', anneeDemandee] : []),
      ...(identifiant ? ['--organisation', identifiant] : []),
    ];

    if (annuler) {
      console.log(`Campagne ${annee} : annulation de la simulation.\n`);
      const b = await annulerLaSimulation(client, organisation.id, { annee, appliquer });
      for (const ligne of lignesDeLAnnulation(b, options)) console.log(ligne);
      return;
    }
    console.log(`Campagne ${annee} : simulation d’une campagne complète.\n`);
    const b = await simulerLaCampagne(application, organisation.id, { annee, appliquer });
    for (const ligne of lignesDeLaSimulation(b, options)) console.log(ligne);
  } finally {
    await client.end();
    await application.end();
  }
}

if (require.main === module) {
  principal().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
