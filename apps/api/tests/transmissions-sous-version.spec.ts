/**
 * Les transmissions sous la version que la page a lue (ADR-0403). Partie
 * d'un onglet resté ouvert, quand un autre a écrit entre-temps, une
 * transmission est refusée (412) et ne transmet rien : ni l'auto-évaluation,
 * ni l'évaluation du N+1, ni la validation de l'agent, ni les commentaires
 * du N+2, ni les objectifs, ni la fiche à la DCH. Le brouillon de
 * l'évaluation de la personne qui dirige la direction a sa version, lui
 * aussi, et son propre refus.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  evaluationDuN1Vide,
  type AutoEvaluation,
  type EcritureDeLEvaluation,
  type Niveau,
  type NiveauxDuDirecteur,
  type PartieReservee,
  type SessionUser,
} from '@teranga/contracts';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { VERSION_SANS_FICHE } from '../src/modules/campagne/versions';

const env = loadEnv();
const tenantId = randomUUID();
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const ANNEE = Number(jour(0).slice(0, 4));

type Nom = 'awa' | 'ibou' | 'fatou' | 'lamine';
const NOMS: Nom[] = ['awa', 'ibou', 'fatou', 'lamine'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const session = (qui: Nom) => ({ userId: comptes[qui], tenantId, role: 'employee' }) as SessionUser;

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

/** Une auto-évaluation complète, sans objectif, sans équipe à encadrer. */
const autoComplete = (): AutoEvaluation => ({
  ...autoEvaluationVide(),
  vecu: 'Une année chargée, avec la reprise des dossiers du service.',
  aDesDifficultes: false,
  avenir: 'Prendre davantage de responsabilités dans les projets du service.',
  missions: 'L’accueil des agents',
  competencesADevelopper: 'La conduite de projet',
  contraintes: 'Des archives à reprendre.',
  competences: Object.fromEntries(
    competencesDe(false).map((c) => [c.cle, 'B']),
  ) as AutoEvaluation['competences'],
});

/** Les cinq capacités managériales, toutes au même niveau. */
const niveaux = (n: Niveau): NiveauxDuDirecteur =>
  Object.fromEntries(
    CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, n]),
  ) as NiveauxDuDirecteur;

/** La partie réservée, complète. */
const reserveeComplete = (): PartieReservee => ({
  comprehension: 'B',
  tenue: 'B',
  observations: 'Un bilan général de l’année, en une phrase au moins.',
});

/** L'évaluation du N+1, complète, sans objectif, et sa partie réservée (ADR-0422). */
const evaluationComplete = (): EcritureDeLEvaluation => ({
  evaluation: {
    ...evaluationDuN1Vide(),
    competences: Object.fromEntries(
      competencesDe(false).map((c) => [c.cle, 'B']),
    ) as EcritureDeLEvaluation['evaluation']['competences'],
    entretienConfirme: true,
    dateDeLEntretien: jour(0),
  },
  reservee: reserveeComplete(),
});

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  campagne = new CampagneService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Transmissions',$2)`, [
    tenantId,
    `transmissions-${tenantId.slice(0, 8)}`,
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
      [comptes[qui], `transmissions-${qui}-${comptes[qui]}@test.local`, qui],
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
      [agents[qui], tenantId, personId, `TRA-${qui.toUpperCase()}`, n1 ? agents[n1] : null],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Poste',daterange('2020-01-01'::date, NULL))`,
      [randomUUID(), tenantId, agents[qui], unite],
    );
  };
  await agent('awa', null, direction);
  await agent('ibou', 'awa', service);
  await agent('fatou', 'ibou', service);
  await agent('lamine', 'ibou', service);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.awa, direction]);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.ibou, service]);
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au) VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('l’auto-évaluation et la dernière partie, de deux onglets (ADR-0403)', () => {
  it('la transmission d’un onglet en retard ne transmet rien ; à jour, tout part', async () => {
    const fatou = session('fatou');
    const lue = await campagne.monAuto(fatou);
    expect(lue.directeur).not.toBeNull();
    const directeurLu = lue.directeur!.version;
    expect(directeurLu).toBe(VERSION_SANS_FICHE);

    // Le premier onglet écrit ; le second, resté sur la version lue, transmet.
    const apres = await campagne.enregistrerMonAuto(fatou, autoComplete(), lue.version);
    expect(
      await codeDe(() =>
        campagne.transmettreMonAuto(fatou, autoComplete(), niveaux('B'), lue.version, directeurLu),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.monAuto(fatou)).etat).not.toBe('transmise');

    // La dernière partie : le premier onglet choisit, le second ne l'écrase plus.
    const choisie = await campagne.enregistrerMonDirecteur(
      fatou,
      { niveaux: niveaux('A') },
      directeurLu,
    );
    expect(choisie.version).not.toBe(directeurLu);
    expect(
      await codeDe(() =>
        campagne.enregistrerMonDirecteur(fatou, { niveaux: niveaux('D') }, directeurLu),
      ),
    ).toBe('412 campagne.brouillon_modifie_ailleurs');
    expect((await campagne.monAuto(fatou)).directeur?.niveaux).toEqual(niveaux('A'));
    expect((await campagne.monAuto(fatou)).directeur?.version).toBe(choisie.version);

    // L'auto-évaluation à jour, la dernière partie en retard : rien ne part.
    expect(
      await codeDe(() =>
        campagne.transmettreMonAuto(
          fatou,
          autoComplete(),
          niveaux('D'),
          apres.version,
          directeurLu,
        ),
      ),
    ).toBe('412 campagne.brouillon_modifie_ailleurs');
    const encore = await campagne.monAuto(fatou);
    expect(encore.etat).not.toBe('transmise');
    expect(encore.directeur?.envoyee).toBe(false);

    // Les deux à jour : l'auto-évaluation part, la dernière partie avec elle.
    const partie = await campagne.transmettreMonAuto(
      fatou,
      autoComplete(),
      niveaux('A'),
      apres.version,
      choisie.version,
    );
    expect(partie.etat).toBe('transmise');
    expect(partie.directeur?.envoyee).toBe(true);
  });
});

describe('l’évaluation du N+1, la validation de l’agent, la fiche à la DCH (ADR-0403)', () => {
  beforeAll(async () => {
    // L'auto-évaluation de Lamine transmise : le N+1 l'évalue.
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto, auto_transmise_le)
       VALUES ($1,$2,$3,$4,'{}',now())`,
      [randomUUID(), tenantId, agents.lamine, ANNEE],
    );
  });

  it('chaque transmission en retard est refusée, sans rien transmettre', async () => {
    const ibou = session('ibou');
    const lue = await campagne.agentDeLEquipe(ibou, agents.lamine);
    const ecrite = await campagne.enregistrerEvaluation(
      ibou,
      agents.lamine,
      evaluationComplete(),
      lue.version,
    );
    expect(
      await codeDe(() =>
        campagne.transmettreEvaluation(
          ibou,
          agents.lamine,
          { ...evaluationComplete(), envoyerAuN2: false },
          lue.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.agentDeLEquipe(ibou, agents.lamine)).evaluationTransmiseLe).toBeNull();
    const transmise = await campagne.transmettreEvaluation(
      ibou,
      agents.lamine,
      { ...evaluationComplete(), envoyerAuN2: false },
      ecrite.version,
    );
    // Signée du N+1 à la transmission, partie réservée comprise (ADR-0422).
    expect([transmise.evaluationTransmiseLe, transmise.reserveeValideeLe]).toEqual([
      expect.any(String),
      expect.any(String),
    ]);

    // Une fiche transmise sans sa partie réservée, avant l'ADR-0422 : la
    // partie réservée écrite d'un onglet ; validée d'un autre, en retard
    // (ADR-0417).
    await raw(
      `UPDATE fiches_entretien SET reservee = NULL, reservee_validee_le = NULL
        WHERE employee_id = $1 AND annee = $2`,
      [agents.lamine, ANNEE],
    );
    const avant = await campagne.agentDeLEquipe(ibou, agents.lamine);
    const reservee = await campagne.enregistrerPartieReservee(
      ibou,
      agents.lamine,
      reserveeComplete(),
      avant.version,
    );
    expect(
      await codeDe(() => campagne.validerPartieReservee(ibou, agents.lamine, avant.version)),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.agentDeLEquipe(ibou, agents.lamine)).reserveeValideeLe).toBeNull();
    const validee = await campagne.validerPartieReservee(ibou, agents.lamine, reservee.version);
    expect([validee.reserveeValideeLe, validee.dch]).toEqual([expect.any(String), 'en_attente']);

    // L'agent valide : un onglet écrit ses commentaires, l'autre valide en retard.
    const lamine = session('lamine');
    const mienne = await campagne.monEvaluation(lamine);
    const merci = { aDesCommentaires: true, commentaires: 'Merci pour cet échange.' };
    const ecrits = await campagne.enregistrerMesCommentaires(lamine, merci, mienne.version);
    expect(
      await codeDe(() =>
        campagne.validerMonEvaluation(
          lamine,
          { aDesCommentaires: false, commentaires: '' },
          mienne.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.monEvaluation(lamine)).validable).toBe(true);
    await campagne.validerMonEvaluation(lamine, merci, ecrits.version);
    expect((await campagne.monEvaluation(lamine)).validable).toBe(false);
    // Validée de l'agent et du N+1, sans envoi au N+2 : la fiche part à la DCH.
    expect((await campagne.agentDeLEquipe(ibou, agents.lamine)).dch).toBe('transmise');
  });

  it('les commentaires du N+2 transmis en retard sont refusés', async () => {
    // L'évaluation de Fatou transmise à l'agent, partie réservée comprise,
    // signée du N+1 et promise au N+2 ; validée de l'agent, la fiche arrive
    // chez le N+2 (ADR-0417, ADR-0422).
    const ibou = session('ibou');
    const lue = await campagne.agentDeLEquipe(ibou, agents.fatou);
    await campagne.transmettreEvaluation(
      ibou,
      agents.fatou,
      { ...evaluationComplete(), envoyerAuN2: true },
      lue.version,
    );
    await campagne.validerMonEvaluation(session('fatou'), {
      aDesCommentaires: false,
      commentaires: '',
    });

    const awa = session('awa');
    const fiche = await campagne.ficheDuN2(awa, agents.fatou);
    const avis = await campagne.enregistrerCommentaires(
      awa,
      agents.fatou,
      'Un avis.',
      fiche.version,
    );
    expect(
      await codeDe(() =>
        campagne.transmettreCommentaires(awa, agents.fatou, 'Un avis plus ancien.', fiche.version),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.ficheDuN2(awa, agents.fatou)).transmisLe).toBeNull();
    const transmis = await campagne.transmettreCommentaires(
      awa,
      agents.fatou,
      'Un avis.',
      avis.version,
    );
    expect(transmis.transmisLe).not.toBeNull();
  });
});

describe('les objectifs de l’année à venir (ADR-0403)', () => {
  it('la transmission en retard est refusée, sans rien transmettre', async () => {
    await raw(
      `INSERT INTO objectifs_periodes (id, tenant_id, annee, du, au) VALUES ($1,$2,$3,$4,$5)`,
      [randomUUID(), tenantId, ANNEE + 1, jour(-1), jour(10)],
    );
    const ibou = session('ibou');
    const objectifs = [
      'Livrer le projet du service.',
      'Former deux agents.',
      'Classer les archives.',
    ].map((objectif) => ({ objectif, echeance: `${ANNEE + 1}-06-30` }));
    const lue = await campagne.objectifsDeLAgent(ibou, agents.lamine);
    const ecrits = await campagne.enregistrerLesObjectifs(
      ibou,
      agents.lamine,
      objectifs,
      lue.version,
    );
    expect(
      await codeDe(() =>
        campagne.transmettreLesObjectifs(ibou, agents.lamine, objectifs, lue.version),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.objectifsDeLAgent(ibou, agents.lamine)).transmisLe).toBeNull();
    const transmis = await campagne.transmettreLesObjectifs(
      ibou,
      agents.lamine,
      objectifs,
      ecrits.version,
    );
    expect(transmis.transmisLe).not.toBeNull();
  });
});
