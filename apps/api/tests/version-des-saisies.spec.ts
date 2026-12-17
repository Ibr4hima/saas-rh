/**
 * La version des saisies de la campagne (ADR-0395).
 *
 * Ce qui compte : deux onglets, ou deux appareils, ouverts sur la même
 * saisie ne s'écrasent plus en silence. Chaque page lit une version avec la
 * fiche ; un enregistrement qui la rappelle passe tant que la saisie n'a pas
 * bougé, et la version suivante revient avec la réponse ; une version
 * dépassée est refusée (412), et rien ne s'écrit. Sans version, l'écriture se
 * fait comme avant.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  evaluationDuN1Vide,
  partieReserveeVide,
  type SessionUser,
} from '@teranga/contracts';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { versionAttendue, VERSION_SANS_FICHE } from '../src/modules/campagne/versions';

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

/** Le code du refus, ou `ok`. */
async function codeDe(geste: () => Promise<unknown>): Promise<string> {
  try {
    await geste();
    return 'ok';
  } catch (e) {
    if (e instanceof ProblemException) return `${e.getStatus()} ${e.problem.code}`;
    throw e;
  }
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  campagne = new CampagneService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Versions',$2)`, [
    tenantId,
    `versions-${tenantId.slice(0, 8)}`,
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
      [comptes[qui], `versions-${qui}-${comptes[qui]}@test.local`, qui],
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
      [agents[qui], tenantId, personId, `VER-${qui.toUpperCase()}`, n1 ? agents[n1] : null],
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

describe('l’en-tête If-Match (ADR-0395)', () => {
  it('lit la version entre guillemets, faible ou non, et refuse le reste', () => {
    const v = 'a'.repeat(32);
    expect(versionAttendue(undefined)).toBeNull();
    expect(versionAttendue('')).toBeNull();
    expect(versionAttendue(`"${v}"`)).toBe(v);
    expect(versionAttendue(`W/"${v}"`)).toBe(v);
    expect(() => versionAttendue('"pas une version"')).toThrow(ProblemException);
    expect(() => versionAttendue('*')).toThrow(ProblemException);
  });
});

describe('l’auto-évaluation, de deux onglets (ADR-0395)', () => {
  it('la version suit chaque enregistrement ; la version dépassée est refusée, sans rien écrire', async () => {
    const lue = await campagne.monAuto(session('fatou'));
    expect(lue.version).toBe(VERSION_SANS_FICHE);
    const premier = { ...autoEvaluationVide(), vecu: 'Premier onglet, première phrase.' };
    const apres = await campagne.enregistrerMonAuto(session('fatou'), premier, lue.version);
    expect(apres.version).not.toBe(lue.version);

    // Le second onglet, resté sur la version lue à l'ouverture.
    const second = { ...autoEvaluationVide(), vecu: 'Second onglet, plus ancien.' };
    expect(
      await codeDe(() => campagne.enregistrerMonAuto(session('fatou'), second, lue.version)),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.monAuto(session('fatou'))).auto.vecu).toBe(premier.vecu);

    // La version reçue avec la réponse fait passer l'enregistrement suivant.
    const suite = { ...premier, vecu: 'Premier onglet, deuxième phrase.' };
    const encore = await campagne.enregistrerMonAuto(session('fatou'), suite, apres.version);
    expect(encore.auto.vecu).toBe(suite.vecu);

    // Sans version : comme avant.
    expect(await codeDe(() => campagne.enregistrerMonAuto(session('fatou'), second, null))).toBe(
      'ok',
    );
  });
});

describe('les saisies du N+1, du N+2 et de l’agent (ADR-0395)', () => {
  beforeAll(async () => {
    // L'auto-évaluation de Lamine transmise : le N+1 l'évalue.
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto, auto_transmise_le)
       VALUES ($1,$2,$3,$4,'{}',now())`,
      [randomUUID(), tenantId, agents.lamine, ANNEE],
    );
  });

  /** L'évaluation du N+1, avec une justification qui change à chaque écriture. */
  const ecriture = (mot: string) => ({
    evaluation: { ...evaluationDuN1Vide(), justificationDeLArrondi: mot },
    reservee: partieReserveeVide(),
  });

  it('l’évaluation du N+1 : la version dépassée est refusée, sans rien écrire', async () => {
    const lue = await campagne.agentDeLEquipe(session('ibou'), agents.lamine);
    const apres = await campagne.enregistrerEvaluation(
      session('ibou'),
      agents.lamine,
      ecriture('Le premier onglet.'),
      lue.version,
    );
    expect(apres.version).not.toBe(lue.version);
    expect(
      await codeDe(() =>
        campagne.enregistrerEvaluation(
          session('ibou'),
          agents.lamine,
          ecriture('Un onglet resté ouvert.'),
          lue.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    const relue = await campagne.agentDeLEquipe(session('ibou'), agents.lamine);
    expect(relue.evaluation.justificationDeLArrondi).toBe('Le premier onglet.');
    expect(relue.version).toBe(apres.version);
  });

  it('la partie réservée, les commentaires de l’agent et ceux du N+2', async () => {
    // L'évaluation transmise pour signature, et envoyée au N+2.
    await raw(
      `UPDATE fiches_entretien
          SET evaluation_transmise_le = now(), evaluation_par_employee_id = $2,
              envoyee_n2_le = now(), envoyee_n2_a = $3
        WHERE employee_id = $1 AND annee = $4`,
      [agents.lamine, agents.ibou, agents.awa, ANNEE],
    );

    // La partie réservée, par le N+1.
    const n1 = await campagne.agentDeLEquipe(session('ibou'), agents.lamine);
    const reservee = { ...partieReserveeVide(), observations: 'Un premier bilan.' };
    const n1Apres = await campagne.enregistrerPartieReservee(
      session('ibou'),
      agents.lamine,
      reservee,
      n1.version,
    );
    expect(
      await codeDe(() =>
        campagne.enregistrerPartieReservee(
          session('ibou'),
          agents.lamine,
          { ...reservee, observations: 'Un bilan plus ancien.' },
          n1.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect(
      await codeDe(() =>
        campagne.enregistrerPartieReservee(
          session('ibou'),
          agents.lamine,
          reservee,
          n1Apres.version,
        ),
      ),
    ).toBe('ok');

    // Les commentaires de l'agent.
    const agent = await campagne.monEvaluation(session('lamine'));
    const commentaires = { aDesCommentaires: true, commentaires: 'Merci pour l’entretien.' };
    await campagne.enregistrerMesCommentaires(session('lamine'), commentaires, agent.version);
    expect(
      await codeDe(() =>
        campagne.enregistrerMesCommentaires(
          session('lamine'),
          { aDesCommentaires: false, commentaires: '' },
          agent.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.monEvaluation(session('lamine'))).commentaires).toEqual(commentaires);

    // Les commentaires du N+2.
    const n2 = await campagne.ficheDuN2(session('awa'), agents.lamine);
    await campagne.enregistrerCommentaires(session('awa'), agents.lamine, 'Un avis.', n2.version);
    expect(
      await codeDe(() =>
        campagne.enregistrerCommentaires(session('awa'), agents.lamine, 'Un autre.', n2.version),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.ficheDuN2(session('awa'), agents.lamine)).commentaires).toBe('Un avis.');
  });
});

describe('les objectifs de l’année à venir (ADR-0395)', () => {
  it('le brouillon du N+1 : la version dépassée est refusée', async () => {
    await raw(
      `INSERT INTO objectifs_periodes (id, tenant_id, annee, du, au) VALUES ($1,$2,$3,$4,$5)`,
      [randomUUID(), tenantId, ANNEE + 1, jour(-1), jour(10)],
    );
    const lue = await campagne.objectifsDeLAgent(session('ibou'), agents.fatou);
    const premier = [{ objectif: 'Livrer le projet du service.', echeance: null }];
    const apres = await campagne.enregistrerLesObjectifs(
      session('ibou'),
      agents.fatou,
      premier,
      lue.version,
    );
    expect(apres.version).not.toBe(lue.version);
    expect(
      await codeDe(() =>
        campagne.enregistrerLesObjectifs(
          session('ibou'),
          agents.fatou,
          [{ objectif: 'Un objectif plus ancien.', echeance: null }],
          lue.version,
        ),
      ),
    ).toBe('412 campagne.saisie_modifiee_ailleurs');
    expect((await campagne.objectifsDeLAgent(session('ibou'), agents.fatou)).objectifs).toEqual(
      premier,
    );
  });
});
