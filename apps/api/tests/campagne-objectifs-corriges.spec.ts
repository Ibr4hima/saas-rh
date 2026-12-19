/**
 * Les objectifs corrigés en cours de campagne (ADR-0441). Un nouvel import
 * compare chaque fiche objectif par objectif : le même intitulé garde ses
 * notes, où qu'il soit ; un intitulé très proche est une simple
 * correction, sauf si l'administration la décoche ; un nouvel intitulé est
 * à noter ; un intitulé qui disparaît part avec ses notes.
 *
 * Ce qui compte : sans objectif ajouté, la fiche reste où elle en est ;
 * avec un objectif ajouté, l'auto-évaluation transmise revient à l'agent,
 * toutes ses réponses gardées, et la fiche refait son parcours jusqu'à la
 * DCH, ce que chaque personne a écrit gardé : l'agent note les nouveaux
 * objectifs, le N+1 aussi, l'agent valide de nouveau, le N+2 transmet de
 * nouveau. L'évaluation du directeur déjà envoyée ne se refait pas ; une
 * page restée ouverte pendant l'import ne réécrit pas la fiche.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  evaluationDuN1Vide,
  parcoursDeLaFiche,
  type AutoEvaluation,
  type EcritureDeLEvaluation,
  type ImportDesObjectifs,
  type Niveau,
  type NiveauxDuDirecteur,
  type ObjectifEvalue,
  type SessionUser,
} from '@teranga/contracts';
import { classeurXlsx, type CelluleDuClasseur } from '../src/common/classeur-xlsx';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import {
  corrige,
  distanceBornee,
  lireLesSepares,
} from '../src/modules/campagne/import-des-objectifs';
import { composer } from '../src/modules/courriels/gabarits';
import { NotificationsService } from '../src/modules/notifications/notifications.service';

const env = loadEnv();
const tenantId = randomUUID();
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const AUJOURD_HUI = jour(0);
const ANNEE = Number(AUJOURD_HUI.slice(0, 4));

type Nom = 'awa' | 'ibou' | 'fatou' | 'lamine' | 'binta' | 'moussa' | 'mariama';
const NOMS: Nom[] = ['awa', 'ibou', 'fatou', 'lamine', 'binta', 'moussa', 'mariama'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const ADMIN = randomUUID();
const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;
/** L'administration qui dirige la DCH : elle lit le suivi. */
const DCH = { ...session('admin'), dirigeLaDCH: true } as SessionUser;

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;
const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function codeDe(geste: () => Promise<unknown>): Promise<string> {
  try {
    await geste();
    return 'ok';
  } catch (e) {
    if (e instanceof ProblemException) return `${e.getStatus()} ${e.problem.code}`;
    throw e;
  }
}

/** Le détail d'un refus : « À compléter : … ». */
async function detailDe(geste: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await geste();
    return undefined;
  } catch (e) {
    if (e instanceof ProblemException) return e.problem.detail;
    throw e;
  }
}

const matriculeDe = (qui: Nom) => `COR-${qui.toUpperCase()}`;

/** Un classeur de la DCH : le matricule, le nom, puis les objectifs de chaque agent. */
function classeur(lignes: [Nom, ...string[]][]): Buffer {
  const n = Math.max(1, ...lignes.map((l) => l.length - 1));
  return classeurXlsx({
    titre: 'Objectifs',
    auteur: 'DCH',
    feuilles: [
      {
        nom: 'Objectifs',
        colonnes: [
          { titre: 'Matricule de l’évalué', largeur: 14 },
          { titre: 'Évalué', largeur: 26 },
          ...Array.from({ length: n }, (_, i) => ({ titre: `Objectif ${i + 1}`, largeur: 40 })),
        ],
        lignes: lignes.map(([qui, ...objectifs]): CelluleDuClasseur[] => [
          matriculeDe(qui),
          `${qui} TEST`,
          ...objectifs,
          ...Array.from({ length: n - objectifs.length }, () => null),
        ]),
      },
    ],
  });
}

const importer = (
  lignes: [Nom, ...string[]][],
  appliquer = false,
  separes = new Map<number, Set<number>>(),
): Promise<ImportDesObjectifs> =>
  campagne.importerLesObjectifs(session('admin'), classeur(lignes), appliquer, separes);

/** Les objectifs de la fiche de l'année d'un agent. */
async function objectifsDe(qui: Nom): Promise<ObjectifEvalue[]> {
  const { rows } = await raw(
    `SELECT objectifs FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
    [agents[qui], ANNEE],
  );
  return (rows[0]?.objectifs as ObjectifEvalue[] | undefined) ?? [];
}

/** La fiche de l'année d'un agent, telle que la base la garde. */
async function ficheDe(qui: Nom): Promise<Record<string, unknown>> {
  const { rows } = await raw(
    `SELECT auto, evaluation, reservee, commentaires_agent, commentaires_n2,
            n2_apres_signature, envoyee_n2_a,
            auto_transmise_le IS NOT NULL AS auto_transmise,
            auto_premiere_transmission_le::text AS premiere,
            evaluation_transmise_le IS NOT NULL AS evaluation_transmise,
            reservee_validee_le IS NOT NULL AS reservee_validee,
            validee_le IS NOT NULL AS validee,
            envoyee_n2_le IS NOT NULL AS chez_le_n2,
            commentaires_n2_transmis_le IS NOT NULL AS n2_transmis,
            transmise_dch_le IS NOT NULL AS a_la_dch,
            identite_figee IS NOT NULL AS identite_figee,
            objectifs_a_noter, objectifs_corriges_le::date::text AS corriges_le,
            avant_la_correction
       FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
    [agents[qui], ANNEE],
  );
  return rows[0] as Record<string, unknown>;
}

/** La cloche d'un compte en campagne, la plus récente d'abord (ADR-0373). */
async function cloche(qui: Nom): Promise<{ type: string; title: string; link: string | null }[]> {
  const page = await new NotificationsService(db).list(
    { ...session(qui), campagne: ANNEE } as SessionUser,
    'inbox',
  );
  return page.items.map(({ type, title, link }) => ({ type, title, link }));
}

const competencesB = () => Object.fromEntries(competencesDe(false).map((c) => [c.cle, 'B']));

/** Une auto-évaluation complète, ses objectifs notés à `note`. */
const autoComplete = (
  objectifs: readonly ObjectifEvalue[],
  note: 1 | 2 | 3 | 4 = 3,
  vecu = 'Une année chargée, avec la reprise des dossiers du service.',
): AutoEvaluation => ({
  ...autoEvaluationVide(),
  vecu,
  aDesDifficultes: false,
  avenir: 'Prendre davantage de responsabilités dans les projets du service.',
  missions: 'L’accueil des agents',
  competencesADevelopper: 'La conduite de projet',
  contraintes: 'Des archives à reprendre.',
  competences: competencesB() as AutoEvaluation['competences'],
  objectifs: Object.fromEntries(
    objectifs.map((o) => [o.id, { note, resultats: `Résultats de ${o.intitule}.` }]),
  ),
});

/** Les cinq capacités managériales, toutes au même niveau. */
const niveaux = (n: Niveau): NiveauxDuDirecteur =>
  Object.fromEntries(
    CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, n]),
  ) as NiveauxDuDirecteur;

/** L'évaluation complète du N+1, chaque objectif noté 3, et sa partie réservée. */
const evaluationComplete = (objectifs: readonly ObjectifEvalue[]): EcritureDeLEvaluation => ({
  evaluation: {
    ...evaluationDuN1Vide(),
    objectifs: Object.fromEntries(
      objectifs.map((o) => [
        o.id,
        { note: 3, commentaire: `L’objectif ${o.intitule} est bien suivi toute l’année.` },
      ]),
    ),
    competences: competencesB() as EcritureDeLEvaluation['evaluation']['competences'],
    entretienConfirme: true,
    dateDeLEntretien: AUJOURD_HUI,
  },
  reservee: {
    comprehension: 'B',
    tenue: 'B',
    observations: 'Un bilan général de l’année, en une phrase au moins.',
  },
});

/** L'auto-évaluation de l'agent, transmise avec la dernière partie. */
async function transmettreLAuto(qui: Nom, note: 1 | 2 | 3 | 4 = 3) {
  await campagne.transmettreMonAuto(
    session(qui),
    autoComplete(await objectifsDe(qui), note),
    niveaux('B'),
  );
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  campagne = new CampagneService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Objectifs corrigés',$2)`, [
    tenantId,
    `objectifs-corriges-${tenantId.slice(0, 8)}`,
  ]);
  const direction = randomUUID();
  const service = randomUUID();
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, short_name) VALUES ($1,$2,'direction','Direction Générale','DG')`,
    [direction, tenantId],
  );
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id) VALUES ($1,$2,'service','Service des essais',$3)`,
    [service, tenantId, direction],
  );
  const agent = async (qui: Nom, n1: Nom | null, unite: string) => {
    const personId = randomUUID();
    await raw(
      `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,'TEST')`,
      [comptes[qui], `corriges-${qui}-${comptes[qui]}@test.local`, qui],
    );
    await raw(
      `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,'employee')`,
      [randomUUID(), tenantId, comptes[qui]],
    );
    await raw(
      `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,'TEST')`,
      [personId, tenantId, comptes[qui], qui],
    );
    await raw(
      `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status, manager_employee_id)
       VALUES ($1,$2,$3,$4,'2020-01-01','active',$5)`,
      [agents[qui], tenantId, personId, matriculeDe(qui), n1 ? agents[n1] : null],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Poste',daterange('2020-01-01'::date, NULL))`,
      [randomUUID(), tenantId, agents[qui], unite],
    );
  };
  await agent('awa', null, direction);
  await agent('ibou', 'awa', service);
  for (const qui of ['fatou', 'lamine', 'binta', 'moussa', 'mariama'] as const) {
    await agent(qui, 'ibou', service);
  }
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.awa, direction]);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.ibou, service]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `corriges-admin-${ADMIN}@test.local`],
  );
  // L'auto-évaluation ouverte encore trois jours, l'évaluation dix.
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au) VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
  // Les objectifs de l'année, posés avant que rien ne commence.
  await importer(
    [
      ['fatou', 'Ob F1', 'Ob F2'],
      ['lamine', 'Ob L1'],
      ['binta', 'Ob B1', 'Ob B2'],
      ['moussa', 'Améliorer le taux de recouvrement des créances de 10 %', 'Former deux agents'],
      ['mariama', 'Ob M1'],
    ],
    true,
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('la fiche déjà à la DCH, rendue à l’agent pour un objectif ajouté (ADR-0441)', () => {
  let avant: ObjectifEvalue[];
  let nouvel: ObjectifEvalue;
  /** La version de l'évaluation qu'une page du N+1 a lue avant l'import. */
  let luParLeN1: string;

  beforeAll(async () => {
    // Le parcours entier : l'agent, le N+1, l'agent, le N+2, la DCH.
    await transmettreLAuto('fatou');
    avant = await objectifsDe('fatou');
    await campagne.transmettreEvaluation(session('ibou'), agents.fatou, {
      ...evaluationComplete(avant),
      envoyerAuN2: true,
    });
    await campagne.validerMonEvaluation(session('fatou'), {
      aDesCommentaires: true,
      commentaires: 'Merci pour cet échange.',
    });
    await campagne.transmettreCommentaires(session('awa'), agents.fatou, 'Un avis du N+2.');
    expect(await ficheDe('fatou')).toMatchObject({ a_la_dch: true, identite_figee: true });
  });

  it('l’aperçu dit ce qui attend la fiche ; rien n’est écrit', async () => {
    const r = await importer([['fatou', 'Ob F1', 'Ob F2', 'Ob F3']]);
    expect(r.lignes).toHaveLength(1);
    expect(r.lignes[0]).toMatchObject({
      etat: 'a_poser',
      suite: 'fiche_rouverte',
      changements: { ajoutes: ['Ob F3'], retires: [], corrections: [] },
      message:
        'La fiche est transmise à la DCH. La fiche revient à l’agent pour le nouvel objectif, puis refait son parcours jusqu’à la DCH, tout le reste gardé : le N+1 note à son tour le nouvel objectif.',
    });
    expect(await objectifsDe('fatou')).toEqual(avant);
    expect(await ficheDe('fatou')).toMatchObject({ a_la_dch: true });
  });

  it('appliqué, la fiche revient à l’agent : les transmissions partent, tout ce qui est écrit reste', async () => {
    const lue = await campagne.monAuto(session('fatou'));
    luParLeN1 = (await campagne.agentDeLEquipe(session('ibou'), agents.fatou)).version;
    const ecrit = await ficheDe('fatou');

    const r = await importer([['fatou', 'Ob F1', 'Ob F2', 'Ob F3']], true);
    expect(r.lignes[0]).toMatchObject({ etat: 'a_poser', suite: 'fiche_rouverte' });
    const apres = await objectifsDe('fatou');
    // Les deux objectifs gardent leur identifiant ; le troisième est nouveau.
    expect(apres.slice(0, 2)).toEqual(avant);
    nouvel = apres[2]!;
    expect(nouvel.intitule).toBe('Ob F3');

    expect(await ficheDe('fatou')).toEqual({
      // Ce que chaque personne a écrit reste.
      auto: ecrit.auto,
      evaluation: ecrit.evaluation,
      reservee: ecrit.reservee,
      commentaires_agent: ecrit.commentaires_agent,
      commentaires_n2: ecrit.commentaires_n2,
      n2_apres_signature: true,
      envoyee_n2_a: agents.awa,
      // Les transmissions et les validations partent ; la première
      // transmission de l'auto-évaluation reste (ADR-0296).
      auto_transmise: false,
      premiere: ecrit.premiere,
      evaluation_transmise: false,
      reservee_validee: false,
      validee: false,
      chez_le_n2: false,
      n2_transmis: false,
      a_la_dch: false,
      identite_figee: false,
      objectifs_a_noter: [nouvel.id],
      corriges_le: AUJOURD_HUI,
      // Les jours d'avant restent à l'historique.
      avant_la_correction: {
        autoTransmiseLe: AUJOURD_HUI,
        evaluationTransmiseLe: AUJOURD_HUI,
        valideeLe: AUJOURD_HUI,
        commentairesDuN2Le: AUJOURD_HUI,
        transmiseALaDCHLe: AUJOURD_HUI,
      },
    });

    // L'agent l'apprend ; les annonces d'avant quittent les cloches.
    expect(await cloche('fatou')).toEqual([
      {
        type: 'campagne.objectifs_corriges',
        title: 'Vos objectifs de l’année ont été corrigés',
        link: '/evaluation-annuelle/auto-evaluation',
      },
    ]);
    expect(await cloche('awa')).toEqual([]);

    // L'auto-évaluation chez l'agent, le N+1 attend ; la page de l'agent
    // lue avant l'import a une autre version (ADR-0395).
    expect(
      await codeDe(() =>
        campagne.enregistrerEvaluation(session('ibou'), agents.fatou, evaluationComplete(apres)),
      ),
    ).toBe('409 campagne.auto_non_transmise');
    expect(lue.version).not.toBe((await campagne.monAuto(session('fatou'))).version);
    // L'accueil de l'agent l'attend : l'auto-évaluation est à compléter.
    expect((await campagne.accueil(session('fatou'))).moi?.auto).toEqual({
      etat: 'en_cours',
      transmiseLe: null,
      aCompleter: true,
    });
  });

  it('l’agent note le nouvel objectif seul : le reste est gardé tel que le N+1 l’a lu', async () => {
    const fatou = session('fatou');
    const mienne = await campagne.monAuto(fatou);
    expect(mienne).toMatchObject({
      etat: 'en_cours',
      modifiable: true,
      objectifsANoter: [nouvel.id],
      seulementLesObjectifsANoter: true,
      objectifsCorrigesLe: AUJOURD_HUI,
      reprenable: false,
    });
    // La dernière partie, déjà envoyée, ne se refait pas.
    expect(mienne.directeur?.envoyee).toBe(true);
    const apres = await objectifsDe('fatou');

    // Tout ce que l'agent change hors du nouvel objectif est ignoré.
    const changee = autoComplete(apres, 1, 'Un autre vécu, écrit après la correction.');
    const sansLeNouvel = { ...changee, objectifs: { ...changee.objectifs } };
    delete sansLeNouvel.objectifs[nouvel.id];
    expect(
      await detailDe(() =>
        campagne.transmettreMonAuto(fatou, sansLeNouvel, undefined, mienne.version),
      ),
    ).toBe('À compléter : la note de l’objectif 3, les résultats de l’objectif 3.');
    const enregistree = await campagne.enregistrerMonAuto(fatou, changee, mienne.version);
    expect(enregistree.auto.vecu).toBe(mienne.auto.vecu);
    expect(enregistree.auto.objectifs[avant[0]!.id]).toEqual(mienne.auto.objectifs[avant[0]!.id]);
    expect(enregistree.auto.objectifs[nouvel.id]).toMatchObject({ note: 1 });

    const transmise = await campagne.transmettreMonAuto(
      fatou,
      changee,
      undefined,
      enregistree.version,
    );
    expect(transmise).toMatchObject({
      etat: 'transmise',
      modifiable: false,
      objectifsANoter: null,
    });
    expect(transmise.auto.vecu).toBe(mienne.auto.vecu);
    expect(await ficheDe('fatou')).toMatchObject({ auto_transmise: true, objectifs_a_noter: null });
  });

  it('le N+1 retrouve son évaluation, note le nouvel objectif, puis la transmet de nouveau', async () => {
    const ibou = session('ibou');
    const lue = await campagne.agentDeLEquipe(ibou, agents.fatou);
    expect(lue).toMatchObject({
      n2ApresSignature: true,
      objectifsCorrigesLe: AUJOURD_HUI,
      evaluationTransmiseLe: null,
      modifiable: true,
    });
    expect(lue.evaluation.objectifs[avant[0]!.id]).toMatchObject({ note: 3 });
    expect(lue.evaluation.objectifs[nouvel.id]).toBeUndefined();
    // Telle quelle, il lui manque le nouvel objectif.
    const gardee = { evaluation: lue.evaluation, reservee: lue.reservee };
    expect(
      await detailDe(() =>
        campagne.transmettreEvaluation(ibou, agents.fatou, { ...gardee, envoyerAuN2: true }),
      ),
    ).toBe('À compléter : la note de l’objectif 3, le commentaire de l’objectif 3.');
    // L'entretien du premier passage reste confirmé, à sa date ; une page
    // restée ouverte pendant l'import ne réécrit pas l'évaluation.
    const complete = {
      ...gardee,
      evaluation: {
        ...gardee.evaluation,
        objectifs: {
          ...gardee.evaluation.objectifs,
          [nouvel.id]: {
            note: 4 as const,
            commentaire: 'Le nouvel objectif est déjà bien engagé.',
          },
        },
      },
    };
    expect(
      await codeDe(() =>
        campagne.transmettreEvaluation(
          ibou,
          agents.fatou,
          { ...complete, envoyerAuN2: true },
          luParLeN1,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    const transmise = await campagne.transmettreEvaluation(
      ibou,
      agents.fatou,
      { ...complete, envoyerAuN2: true },
      lue.version,
    );
    expect(transmise.evaluationTransmiseLe).toBe(AUJOURD_HUI);
    expect(transmise.reserveeValideeLe).toBe(AUJOURD_HUI);
    expect(transmise.reservee).toEqual(lue.reservee);
  });

  it('l’agent valide de nouveau, ses commentaires gardés ; le N+2 transmet de nouveau à la DCH', async () => {
    const fatou = session('fatou');
    const mienne = await campagne.monEvaluation(fatou);
    expect(mienne).toMatchObject({
      validable: true,
      objectifsCorrigesLe: AUJOURD_HUI,
      commentaires: { aDesCommentaires: true, commentaires: 'Merci pour cet échange.' },
    });
    await campagne.validerMonEvaluation(fatou, mienne.commentaires, mienne.version);
    // Validée des deux, la fiche repart chez le N+2, qui l'apprend.
    expect(await ficheDe('fatou')).toMatchObject({ chez_le_n2: true, a_la_dch: false });
    expect((await cloche('awa')).map((n) => n.type)).toEqual(['campagne.fiche_au_n2']);

    const awa = session('awa');
    const fiche = await campagne.ficheDuN2(awa, agents.fatou);
    expect(fiche).toMatchObject({
      commentaires: 'Un avis du N+2.',
      transmisLe: null,
      objectifsCorrigesLe: AUJOURD_HUI,
      modifiable: true,
    });
    await campagne.transmettreCommentaires(awa, agents.fatou, fiche.commentaires, fiche.version);
    expect(await ficheDe('fatou')).toMatchObject({ a_la_dch: true, identite_figee: true });
  });

  it('au suivi de la DCH, le parcours garde les jours d’avant la correction', async () => {
    const suivi = await campagne.suiviDeLaDCH(DCH);
    const ligne = suivi.fiches.find((f) => f.employeeId === agents.fatou)!;
    expect(ligne.parcours).toMatchObject({
      transmiseALaDCHLe: AUJOURD_HUI,
      objectifsCorrigesLe: AUJOURD_HUI,
      avantLaCorrection: { transmiseALaDCHLe: AUJOURD_HUI, autoTransmiseLe: AUJOURD_HUI },
    });
    const p = parcoursDeLaFiche(ligne.parcours);
    expect(p.statut).toBe('transmise');
    expect(p.etapes.find((e) => e.cle === 'auto')!.faits.map((f) => f.texte)).toEqual([
      'Transmise au N+1 avant la correction',
      'Objectifs corrigés',
      'Transmise au N+1',
    ]);
    expect(p.etapes.find((e) => e.cle === 'transmission')!.faits.map((f) => f.texte)).toEqual([
      'Transmise à la DCH avant la correction',
      'Transmise à la DCH',
    ]);
  });

  it('un import qui ne change que l’ordre laisse la fiche à la DCH', async () => {
    const r = await importer([['fatou', 'Ob F3', 'ob  f1', 'Ob F2']]);
    expect(r.lignes[0]).toMatchObject({
      etat: 'inchanges',
      suite: null,
      changements: null,
      message: null,
    });
    await importer([['fatou', 'Ob F3', 'ob  f1', 'Ob F2']], true);
    expect(await ficheDe('fatou')).toMatchObject({ a_la_dch: true });
  });
});

describe('l’auto-évaluation transmise, le N+1 pas encore au travail (ADR-0441)', () => {
  it('elle revient à l’agent, toute modifiable pendant sa période, et ne se lit plus chez le N+1', async () => {
    await transmettreLAuto('lamine');
    const r = await importer([['lamine', 'Ob L1', 'Ob L2']]);
    expect(r.lignes[0]).toMatchObject({
      etat: 'a_poser',
      suite: 'auto_rendue',
      message:
        'L’auto-évaluation déjà transmise revient à l’agent, toutes ses réponses gardées : le nouvel objectif à noter, puis une nouvelle transmission au N+1.',
    });
    await importer([['lamine', 'Ob L1', 'Ob L2']], true);
    const [l1, l2] = await objectifsDe('lamine');

    const lamine = session('lamine');
    const mienne = await campagne.monAuto(lamine);
    expect(mienne).toMatchObject({
      etat: 'en_cours',
      modifiable: true,
      objectifsANoter: [l2!.id],
      // Rien d'écrit par le N+1, la période ouverte : tout se reprend.
      seulementLesObjectifsANoter: false,
    });
    expect(mienne.auto.objectifs[l1!.id]).toMatchObject({ note: 3 });
    // Le N+1 ne la lit plus.
    const chezLeN1 = await campagne.agentDeLEquipe(session('ibou'), agents.lamine);
    expect([chezLeN1.autoEvaluation, chezLeN1.modifiable]).toEqual([null, false]);
    expect((await cloche('lamine')).map((n) => n.type)).toEqual(['campagne.objectifs_corriges']);

    const changee = autoComplete(
      [l1!, l2!],
      2,
      'Un vécu repris après la correction des objectifs.',
    );
    const transmise = await campagne.transmettreMonAuto(lamine, changee, undefined, mienne.version);
    expect(transmise).toMatchObject({ etat: 'transmise', objectifsANoter: null });
    expect(transmise.auto.vecu).toBe('Un vécu repris après la correction des objectifs.');
    expect(transmise.auto.objectifs[l1!.id]).toMatchObject({ note: 2 });
  });
});

describe('des objectifs retirés ou corrigés, rien d’ajouté (ADR-0441)', () => {
  it('un objectif retiré part avec ses notes ; la fiche reste où elle en est', async () => {
    await transmettreLAuto('binta');
    const [b1] = await objectifsDe('binta');
    const r = await importer([['binta', 'Ob B1']]);
    expect(r.lignes[0]).toMatchObject({
      etat: 'a_poser',
      suite: 'en_place',
      changements: { ajoutes: [], retires: ['Ob B2'], corrections: [] },
      message:
        'Rien d’ajouté : la fiche reste où elle en est, et ses moyennes suivent les objectifs du classeur.',
    });
    await importer([['binta', 'Ob B1']], true);
    expect(await objectifsDe('binta')).toEqual([b1]);
    const fiche = await ficheDe('binta');
    expect(fiche).toMatchObject({
      auto_transmise: true,
      objectifs_a_noter: null,
      corriges_le: AUJOURD_HUI,
      avant_la_correction: null,
    });
    expect(Object.keys((fiche.auto as AutoEvaluation).objectifs)).toEqual([b1!.id]);
    // Personne n'a rien à faire : personne n'est prévenu.
    expect(await cloche('binta')).toEqual([]);
  });

  it('une simple correction garde ses notes ; décochée, elle devient un nouvel objectif', async () => {
    await transmettreLAuto('moussa');
    const [recouvrement, former] = await objectifsDe('moussa');
    const corrigee = 'Améliorer le taux de recouvrement des créances de 15 %';
    const lignes: [Nom, ...string[]][] = [['moussa', corrigee, 'Former deux agents']];
    const r = await importer(lignes);
    expect(r.lignes[0]).toMatchObject({
      etat: 'a_poser',
      suite: 'en_place',
      changements: {
        ajoutes: [],
        retires: [],
        corrections: [
          { rang: 1, avant: recouvrement!.intitule, apres: corrigee, gardeLesNotes: true },
        ],
      },
      message: 'Intitulé corrigé, ses notes gardées : la fiche reste où elle en est.',
    });
    // Décochée (ligne 2 du classeur, objectif 1) : un nouvel objectif, à noter.
    const separee = await importer(lignes, false, new Map([[2, new Set([1])]]));
    expect(separee.lignes[0]).toMatchObject({
      suite: 'auto_rendue',
      changements: {
        ajoutes: [corrigee],
        retires: [recouvrement!.intitule],
        corrections: [{ rang: 1, gardeLesNotes: false }],
      },
    });

    await importer(lignes, true);
    expect(await objectifsDe('moussa')).toEqual([{ ...recouvrement, intitule: corrigee }, former]);
    const mienne = await campagne.monAuto(session('moussa'));
    expect(mienne.etat).toBe('transmise');
    expect(mienne.auto.objectifs[recouvrement!.id]).toMatchObject({ note: 3 });
  });
});

describe('l’auto-évaluation en cours (ADR-0441)', () => {
  it('le nouvel objectif s’ajoute au brouillon ; la page restée ouverte demande de recharger', async () => {
    const mariama = session('mariama');
    const [m1] = await objectifsDe('mariama');
    const lue = await campagne.monAuto(mariama);
    const brouillon = await campagne.enregistrerMonAuto(
      mariama,
      autoComplete([m1!], 4),
      lue.version,
    );
    const r = await importer([['mariama', 'Ob M1', 'Ob M2']]);
    expect(r.lignes[0]).toMatchObject({
      suite: 'brouillon',
      message: 'L’auto-évaluation est en cours : le nouvel objectif s’y ajoute, à noter.',
    });
    await importer([['mariama', 'Ob M1', 'Ob M2']], true);
    expect(
      await codeDe(() =>
        campagne.enregistrerMonAuto(mariama, autoComplete([m1!], 1), brouillon.version),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    const relue = await campagne.monAuto(mariama);
    expect(relue).toMatchObject({
      etat: 'en_cours',
      modifiable: true,
      objectifsANoter: null,
      seulementLesObjectifsANoter: false,
    });
    expect(relue.objectifs.map((o) => o.intitule)).toEqual(['Ob M1', 'Ob M2']);
    expect(relue.auto.objectifs[m1!.id]).toMatchObject({ note: 4 });
    expect(await cloche('mariama')).toEqual([
      {
        type: 'campagne.objectifs_corriges',
        title: 'Vos objectifs de l’année ont été corrigés',
        link: '/evaluation-annuelle/auto-evaluation',
      },
    ]);
  });
});

describe('la période d’auto-évaluation passée (ADR-0441)', () => {
  beforeAll(async () => {
    await raw(
      `UPDATE evaluation_periodes SET du = $2, auto_au = $3 WHERE tenant_id = $1 AND annee = $4`,
      [tenantId, jour(-12), jour(-1), ANNEE],
    );
  });

  it('rendue, l’auto-évaluation se complète jusqu’à la fin de la campagne : les nouveaux objectifs seuls', async () => {
    const r = await importer([['binta', 'Ob B1', 'Ob B3']]);
    expect(r.lignes[0]).toMatchObject({ suite: 'auto_rendue' });
    await importer([['binta', 'Ob B1', 'Ob B3']], true);
    const [b1, b3] = await objectifsDe('binta');
    const binta = session('binta');
    const mienne = await campagne.monAuto(binta);
    expect(mienne).toMatchObject({
      phase: 'evaluation',
      modifiable: true,
      objectifsANoter: [b3!.id],
      seulementLesObjectifsANoter: true,
    });
    const transmise = await campagne.transmettreMonAuto(
      binta,
      autoComplete([b1!, b3!], 1, 'Un vécu que la période passée ne laisse plus changer.'),
      undefined,
      mienne.version,
    );
    expect(transmise.etat).toBe('transmise');
    expect(transmise.auto.vecu).toBe(mienne.auto.vecu);
    expect(transmise.auto.objectifs[b1!.id]).toMatchObject({ note: 3 });
    expect(transmise.auto.objectifs[b3!.id]).toMatchObject({ note: 1 });
  });

  it('en cours, l’auto-évaluation fermée ne se rouvre pas : personne n’est prévenu', async () => {
    const avant = await cloche('mariama');
    await importer([['mariama', 'Ob M1', 'Ob M2', 'Ob M3']], true);
    const mienne = await campagne.monAuto(session('mariama'));
    expect(mienne).toMatchObject({ modifiable: false, objectifsANoter: null });
    expect(mienne.objectifs.map((o) => o.intitule)).toEqual(['Ob M1', 'Ob M2', 'Ob M3']);
    expect(await cloche('mariama')).toEqual(avant);
    expect(await codeDe(() => campagne.enregistrerMonAuto(session('mariama'), mienne.auto))).toBe(
      '409 campagne.auto_fermee',
    );
  });
});

describe('ce que l’import compare (ADR-0441)', () => {
  it('une distance d’édition bornée', () => {
    expect(distanceBornee('kitten', 'sitting', 5)).toBe(3);
    expect(distanceBornee('kitten', 'sitting', 2)).toBe(3);
    expect(distanceBornee('abc', 'abc', 0)).toBe(0);
    expect(distanceBornee('abc', 'abcdef', 2)).toBe(3);
  });

  it('une correction : très proche, sans casse, accents ni ponctuation', () => {
    expect(
      corrige(
        'Réduire les délais de traitement des dossiers',
        'Reduire les delais de traitement des dossier',
      ),
    ).toBe(true);
    expect(corrige('Former deux agents', 'FORMER DEUX AGENTS !')).toBe(true);
    // Deux objectifs différents, même proches par la forme.
    expect(corrige('formation', 'communication')).toBe(false);
    expect(corrige('Ob B', 'Ob C')).toBe(false);
    expect(corrige('Former deux agents', 'Former 2 agents')).toBe(false);
  });

  it('les corrections décochées : la ligne du classeur, puis le rang de l’objectif', () => {
    expect(lireLesSepares(undefined)).toEqual(new Map());
    expect(lireLesSepares('')).toEqual(new Map());
    expect(lireLesSepares('12-2,15-1,12-4')).toEqual(
      new Map([
        [12, new Set([2, 4])],
        [15, new Set([1])],
      ]),
    );
    for (const mal of ['12', '12-', 'a-1', '12-2,,3-1', '12-2;3-1', '123456-1']) {
      let code: string | undefined;
      try {
        lireLesSepares(mal);
      } catch (e) {
        if (e instanceof ProblemException) code = e.problem.code;
      }
      expect(code, mal).toBe('import.separes_invalide');
    }
  });
});

describe('le courriel des objectifs corrigés (ADR-0441)', () => {
  const rendu = { portail: 'https://rh.apix.sn/', annee: 2026 };
  const courriel = (rendue: boolean, aNoter: number) =>
    composer(
      {
        nom: 'objectifs_corriges',
        prenom: 'Fatou',
        organisation: 'APIX',
        annee: 2026,
        rendue,
        aNoter,
        jusquau: '2026-12-30',
      },
      rendu,
    );

  it('rendue, l’auto-évaluation attend les nouveaux objectifs, puis une nouvelle transmission', () => {
    const c = courriel(true, 1);
    expect(c.subject).toBe('Vos objectifs de l’année ont été corrigés');
    expect(c.text).toContain(
      'La DCH a corrigé vos objectifs de l’année. Votre auto-évaluation vous revient, toutes vos réponses gardées : notez le nouvel objectif, puis transmettez-la à nouveau à votre N+1.',
    );
    expect(c.text).toContain('Vous pouvez la compléter jusqu’au 30 décembre 2026.');
    expect(courriel(true, 2).text).toContain('notez les 2 nouveaux objectifs');
  });

  it('en cours, l’auto-évaluation reprend les objectifs du classeur', () => {
    expect(courriel(false, 2).text).toContain(
      'La DCH a corrigé vos objectifs de l’année : votre auto-évaluation en cours les reprend. 2 objectifs sont à noter avant de la transmettre à votre N+1.',
    );
    expect(courriel(false, 1).text).toContain('Un objectif est à noter avant');
    expect(courriel(false, 0).text).toContain('Tous vos objectifs sont notés avant');
  });
});
