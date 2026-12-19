/**
 * L'intérim d'une unité sans responsable (ADR-0362).
 *
 * Une personne qui a déjà son poste, ici ou dans une autre direction, couvre
 * l'unité : les agents qui relevaient d'office de sa tête, ou du DG en
 * attendant, relèvent de cette personne, comme les chefs des unités dessous.
 * Son poste, celui de ses documents, ne change pas ; un responsable désigné
 * met fin à l'intérim.
 *
 * Le bac d'essai : la Direction Générale au sommet ; la DGT dessous, sans
 * responsable, avec le département Études et le service Courrier ; la DCH,
 * pourvue, avec le service Paie.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CreateEmployeeInput, SessionUser } from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { inactiverLesContratsEchus } from '../src/modules/people/activite';
import { HierarchieService } from '../src/modules/people/hierarchie.service';
import { OrgUnitsService } from '../src/modules/people/org-units.service';
import { PeopleService } from '../src/modules/people/people.service';

const env = loadEnv();
const tenantId = randomUUID();
const userId = randomUUID();
const user = { userId, tenantId, role: 'admin' } as SessionUser;

let ownerPool: Pool;
let db: TenantDb;
let people: PeopleService;
let organigramme: OrgUnitsService;
let hierarchie: HierarchieService;
let uDG: string;
let uDGT: string;
let uEtudes: string;
let uCourrier: string;
let uDCH: string;
let uPaie: string;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function codeOf(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return 'AUCUNE ERREUR';
  } catch (err) {
    if (err instanceof ProblemException) return err.problem.code;
    return `NON-PROBLEM: ${(err as Error).message}`;
  }
}

async function agent(matricule: string, uniteId: string, n1?: string): Promise<string> {
  const input = {
    person: { givenName: matricule, familyName: 'Test', gender: 'male' },
    employee: {
      employeeNumber: matricule,
      hiredOn: '2024-01-01',
      ...(n1 ? { managerEmployeeId: n1 } : {}),
    },
    assignment: { positionTitle: 'Analyste', startDate: '2024-01-01', orgUnitId: uniteId },
  } as CreateEmployeeInput;
  return (await people.create(user, input)).id;
}

const nommer = (uniteId: string, employeeId: string | null) =>
  organigramme.update(user, uniteId, {
    managerEmployeeId: employeeId,
    depuis: '2024-01-01',
    posteDeLAncien: 'Conseiller',
  });

const confier = (uniteId: string, employeeId: string | null) =>
  organigramme.update(user, uniteId, { interimEmployeeId: employeeId });

async function n1(employeeId: string): Promise<string | null> {
  const { rows } = await raw(`SELECT manager_employee_id AS n1 FROM employees WHERE id = $1`, [
    employeeId,
  ]);
  return (rows[0] as { n1: string | null }).n1;
}

async function poste(employeeId: string): Promise<{ unite: string; poste: string }> {
  const { rows } = await raw(
    `SELECT org_unit_id AS unite, position_title AS poste FROM assignments
      WHERE employee_id = $1 AND validity @> CURRENT_DATE`,
    [employeeId],
  );
  return rows[0] as { unite: string; poste: string };
}

async function teteDe(
  uniteId: string,
): Promise<{ responsable: string | null; interim: string | null }> {
  const { rows } = await raw(
    `SELECT manager_employee_id AS responsable, interim_employee_id AS interim
       FROM org_units WHERE id = $1`,
    [uniteId],
  );
  return rows[0] as { responsable: string | null; interim: string | null };
}

/** Son seul contrat : un type, et une fin à tant de jours d'aujourd'hui. */
async function contrat(employeeId: string, type: string, finDansJours: number) {
  await raw(`DELETE FROM contracts WHERE employee_id = $1`, [employeeId]);
  await raw(
    `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
     VALUES ($1, $2, $3, $4, '2024-01-01', CURRENT_DATE + $5::int)`,
    [randomUUID(), tenantId, employeeId, type, finDansJours],
  );
}

async function unite(
  nom: string,
  type: string,
  parentId: string | null,
  sigle: string | null = null,
): Promise<string> {
  const id = randomUUID();
  await raw(
    `INSERT INTO org_units (id, tenant_id, parent_id, unit_type, name, short_name)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, tenantId, parentId, type, nom, sigle],
  );
  return id;
}

async function vider() {
  await raw(
    `UPDATE org_units SET manager_employee_id = NULL, interim_employee_id = NULL
      WHERE tenant_id = $1`,
    [tenantId],
  );
  await raw(`UPDATE employees SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  for (const table of [
    'periodes_inactivite',
    'assignments',
    'contracts',
    'employees',
    'persons',
    'org_units',
  ]) {
    await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  }
  await raw(`DELETE FROM audit_log WHERE tenant_id = $1`, [tenantId]);
}

/**
 * L'organigramme de l'essai, peuplé : le DG ; la DCH et sa tête, un agent
 * de la Paie ; à la DGT sans tête, le chef du département Études et un agent
 * de son équipe, un agent rattaché à la direction et un au Courrier, que le DG couvre
 * en attendant.
 */
async function peupler() {
  const dg = await agent('DG', uDG);
  await nommer(uDG, dg);
  const dirDCH = await agent('DCH', uDCH, dg);
  await nommer(uDCH, dirDCH);
  const paie = await agent('PAIE', uPaie);
  const chef = await agent('CHEF', uEtudes, dg);
  await nommer(uEtudes, chef);
  const etudes = await agent('ETUDES', uEtudes);
  const direct = await agent('DIRECT', uDGT, dg);
  const courrier = await agent('COURRIER', uCourrier, dg);
  return { dg, dirDCH, paie, chef, etudes, direct, courrier };
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  people = new PeopleService(db, new EncryptionService());
  organigramme = new OrgUnitsService(db);
  hierarchie = new HierarchieService(db);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Test','Admin')`,
    [userId, `interim-${userId}@test.local`],
  );
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Intérims',$2)`, [
    tenantId,
    `interims-${tenantId.slice(0, 8)}`,
  ]);
});

beforeEach(async () => {
  await vider();
  uDG = await unite('Direction Générale', 'direction', null, 'DG');
  uDGT = await unite('Direction des Grands Travaux', 'direction', uDG, 'DGT');
  uEtudes = await unite('Département Études', 'department', uDGT);
  uCourrier = await unite('Service Courrier', 'service', uDGT);
  uDCH = await unite('Direction du Capital Humain', 'direction', uDG, 'DCH');
  uPaie = await unite('Service Paie', 'service', uDCH);
});

afterAll(async () => {
  await vider();
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await raw(`DELETE FROM users WHERE id = $1`, [userId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('confier l’intérim', () => {
  it('au chef d’un département de la direction : la direction et le Courrier relèvent de cette personne, dont le poste ne bouge pas', async () => {
    const { dg, chef, etudes, direct, courrier } = await peupler();
    const avant = await poste(chef);
    const r = await confier(uDGT, chef);

    expect(await teteDe(uDGT)).toEqual({ responsable: null, interim: chef });
    // Le DG couvrait la direction en attendant : l'intérim la couvre.
    expect(await n1(direct)).toBe(chef);
    expect(await n1(courrier)).toBe(chef);
    expect(r.changements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ employeeId: direct, motif: 'interim' }),
        expect.objectContaining({ employeeId: courrier, motif: 'interim' }),
      ]),
    );
    // Son équipe reste la sienne, et sa place de chef aussi : au-dessus de
    // la direction couverte par l'intérim, le DG.
    expect(await n1(etudes)).toBe(chef);
    expect(await n1(chef)).toBe(dg);
    // Le poste de ses documents : le sien, pas l'intérim.
    expect(await poste(chef)).toEqual(avant);
    expect(avant.poste).toBe('Chef du département Études');
    expect(r.aRevoir).toEqual([]);
  });

  it('à un agent d’une autre direction : la DGT relève de cette personne, chef du département compris', async () => {
    const { dirDCH, paie, chef, etudes, direct, courrier } = await peupler();
    const r = await confier(uDGT, paie);

    expect(await n1(direct)).toBe(paie);
    expect(await n1(courrier)).toBe(paie);
    // Le chef d'un département relève de la tête de l'unité au-dessus : qui
    // en assure l'intérim (règle 3 bis).
    expect(await n1(chef)).toBe(paie);
    expect(await n1(etudes)).toBe(chef);
    // Son poste, sa direction et son N+1 ne changent pas.
    expect(await poste(paie)).toEqual({ unite: uPaie, poste: 'Analyste' });
    expect(await n1(paie)).toBe(dirDCH);
    // Le contrôle de la chaîne ne reproche rien : d'une autre direction,
    // l'intérim couvre l'unité.
    expect(r.aRevoir).toEqual([]);
    const controle = await hierarchie.controle(user);
    expect(
      controle.anomalies.filter((a) => [direct, courrier, chef].includes(a.employeeId)),
    ).toEqual([]);
    // Une nouvelle recrue de la DGT peut avoir l'intérim pour N+1.
    const recrue = await agent('RECRUE', uDGT, paie);
    expect(await n1(recrue)).toBe(paie);
  });

  it('se lit dans l’organigramme, avec le poste officiel', async () => {
    const { chef } = await peupler();
    await confier(uDGT, chef);
    const dgt = (await organigramme.list(user)).find((u) => u.id === uDGT)!;
    expect(dgt.managerEmployeeId).toBeNull();
    expect(dgt.interim).toEqual({
      employeeId: chef,
      nomAbrege: 'CHEF TEST',
      genre: 'male',
      matricule: 'CHEF',
      poste: 'Chef du département Études',
    });
    const possibles = await organigramme.interimairesPossibles(user, uDGT);
    // Tout le personnel en activité, responsables compris ; jamais le DG.
    expect(possibles.map((p) => p.employeeNumber).sort()).toEqual(
      ['CHEF', 'COURRIER', 'DCH', 'DIRECT', 'ETUDES', 'PAIE'].sort(),
    );
  });

  it('refuse ce que la règle refuse', async () => {
    const { dg, chef, paie, direct } = await peupler();
    // Au sommet, le DG ; une unité pourvue n'a pas d'intérim.
    expect(await codeOf(() => confier(uDG, chef))).toBe('org.interim_au_sommet');
    expect(await codeOf(() => confier(uEtudes, paie))).toBe('org.interim_unite_pourvue');
    expect(await codeOf(() => confier(uDGT, dg))).toBe('org.interim_dg');
    // L'intérim se confie à part.
    expect(
      await codeOf(() =>
        organigramme.update(user, uDGT, { interimEmployeeId: chef, name: 'DGT renommée' }),
      ),
    ).toBe('org.interim_seul');
    // Un intérim par personne.
    await confier(uDGT, paie);
    expect(await codeOf(() => confier(uCourrier, paie))).toBe('org.interim_deja_assure');
    // Ni un dossier inactif, ni un stagiaire.
    await raw(`UPDATE employees SET status = 'archived' WHERE id = $1`, [direct]);
    expect(await codeOf(() => confier(uCourrier, direct))).toBe('org.manager_not_active');
    await raw(`UPDATE employees SET status = 'active' WHERE id = $1`, [direct]);
    await contrat(direct, 'stage', 60);
    expect(await codeOf(() => confier(uCourrier, direct))).toBe('org.manager_stagiaire');
  });
});

describe('la fin de l’intérim', () => {
  it('un responsable désigné y met fin : la direction le suit', async () => {
    const { dg, chef, etudes, direct, courrier } = await peupler();
    await confier(uDGT, chef);
    await nommer(uDGT, direct);

    expect(await teteDe(uDGT)).toEqual({ responsable: direct, interim: null });
    expect(await n1(direct)).toBe(dg);
    expect(await n1(courrier)).toBe(direct);
    // Le chef du département relève désormais de la tête en titre.
    expect(await n1(chef)).toBe(direct);
    expect(await n1(etudes)).toBe(chef);
  });

  it('retiré sans successeur : la direction sans tête revient au DG', async () => {
    const { dg, paie, chef, direct, courrier } = await peupler();
    await confier(uDGT, paie);
    const r = await confier(uDGT, null);

    expect(await teteDe(uDGT)).toEqual({ responsable: null, interim: null });
    expect(await n1(direct)).toBe(dg);
    expect(await n1(courrier)).toBe(dg);
    expect(await n1(chef)).toBe(dg);
    expect(r.changements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ employeeId: direct, motif: 'fin_d_interim' }),
        expect.objectContaining({ employeeId: courrier, motif: 'fin_d_interim' }),
      ]),
    );
  });

  it('un départ attend la fin de l’intérim ; la fin du contrat y met fin sans autre geste', async () => {
    const { dg, paie, direct } = await peupler();
    await confier(uDGT, paie);

    const depart = await people.archive(user, { ids: [paie], archived: true });
    expect(depart.skipped).toEqual([
      expect.objectContaining({
        id: paie,
        reason: expect.stringContaining("Assure l'intérim de « Direction des Grands Travaux »"),
      }),
    ]);

    await contrat(paie, 'cdd', -1);
    await db.withTenant({ tenantId, userId }, (tx) => inactiverLesContratsEchus(tx, tenantId));
    expect(await teteDe(uDGT)).toEqual({ responsable: null, interim: null });
    // L'agent couvert ne relève plus d'un dossier parti : le DG couvre de
    // nouveau la direction sans tête.
    expect(await n1(direct)).toBe(dg);
  });
});
