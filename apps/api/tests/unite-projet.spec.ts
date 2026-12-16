/**
 * Le projet, quatrième type d'unité (ADR-0361).
 *
 * Il se range comme un service : sous une direction ou sous un département,
 * jamais au sommet, et rien ne se range sous lui. Sa tête porte le titre de
 * chef ou de cheffe de projet, au genre de la personne, et relève de l'unité
 * qui coiffe le projet ; l'équipe du projet relève d'office de cette personne.
 *
 * Le bac d'essai : la Direction Générale au sommet, la DGT dessous, avec le
 * département Études et le service Courrier.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  natureDeLUnite,
  ORG_UNIT_PARENT_TYPES,
  ORG_UNIT_TYPE_LABELS,
  posteDeResponsable,
  uniteAvecArticle,
  type CreateEmployeeInput,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { identiteFigeeSchema } from '../src/modules/campagne/identite-figee';
import { unitesDe } from '../src/modules/campagne/unites';
import { aLUnite } from '../src/modules/documents/redaction';
import { chefDeProjet, natureDuPoste } from '../src/modules/people/import-employes';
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
let uDG: string;
let uDGT: string;
let uEtudes: string;
let uCourrier: string;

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

async function agent(
  matricule: string,
  uniteId: string,
  genre: 'female' | 'male' = 'male',
  n1?: string,
): Promise<string> {
  const input = {
    person: { givenName: matricule, familyName: 'Test', gender: genre },
    employee: {
      employeeNumber: matricule,
      hiredOn: '2024-01-01',
      ...(n1 ? { managerEmployeeId: n1 } : {}),
    },
    assignment: { positionTitle: 'Analyste', startDate: '2024-01-01', orgUnitId: uniteId },
  } as CreateEmployeeInput;
  return (await people.create(user, input)).id;
}

/** Désigne, depuis l'organigramme ; la personne remplacée devient conseillère. */
const nommer = (uniteId: string, employeeId: string | null) =>
  organigramme.update(user, uniteId, {
    managerEmployeeId: employeeId,
    depuis: '2024-01-01',
    posteDeLAncien: 'Conseiller',
  });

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
  await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  await raw(`UPDATE employees SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  for (const table of ['assignments', 'contracts', 'employees', 'persons', 'org_units']) {
    await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  }
  await raw(`DELETE FROM audit_log WHERE tenant_id = $1`, [tenantId]);
}

/** Le DG et la tête de la DGT, en place. */
async function laTete(): Promise<{ dg: string; directeur: string }> {
  const dg = await agent('DG', uDG);
  await nommer(uDG, dg);
  const directeur = await agent('DIR', uDGT);
  await nommer(uDGT, directeur);
  return { dg, directeur };
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  people = new PeopleService(db, new EncryptionService());
  organigramme = new OrgUnitsService(db);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Test','Admin')`,
    [userId, `projet-${userId}@test.local`],
  );
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Projets',$2)`, [
    tenantId,
    `projets-${tenantId.slice(0, 8)}`,
  ]);
});

beforeEach(async () => {
  await vider();
  uDG = await unite('Direction Générale', 'direction', null, 'DG');
  uDGT = await unite('Direction des Grands Travaux', 'direction', uDG, 'DGT');
  uEtudes = await unite('Département Études', 'department', uDGT);
  uCourrier = await unite('Service Courrier', 'service', uDGT);
});

afterAll(async () => {
  await vider();
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await raw(`DELETE FROM users WHERE id = $1`, [userId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('les mots du projet', () => {
  it('le poste au genre de la personne, et le projet dans une phrase', () => {
    const projet = { name: 'Projet ZES Diass', unitType: 'project' as const, sommet: false };
    expect(posteDeResponsable(projet, 'male')).toBe('Chef de projet ZES Diass');
    expect(posteDeResponsable(projet, 'female')).toBe('Cheffe de projet ZES Diass');
    expect(posteDeResponsable(projet, null)).toBe('Responsable du projet ZES Diass');
    // Un nom sans le mot « Projet » le garde tel quel.
    expect(posteDeResponsable({ ...projet, name: 'Port Sec' }, 'female')).toBe(
      'Cheffe de projet Port Sec',
    );
    expect(uniteAvecArticle('à', projet)).toBe('au projet ZES Diass');
    expect(uniteAvecArticle('dans', { ...projet, name: 'Port Sec' })).toBe(
      'dans le projet Port Sec',
    );
    expect(aLUnite('Projet ZES Diass', 'project')).toBe('au Projet ZES Diass');
    expect(natureDeLUnite('project')).toBe('projet');
    expect(ORG_UNIT_TYPE_LABELS.project).toBe('Projet');
    expect(ORG_UNIT_PARENT_TYPES.project).toEqual(['direction', 'department']);
  });

  it('un projet qui a son acronyme se dit par lui, comme une direction (ADR-0363)', () => {
    const projet = {
      name: 'Projet de Développement Touristique de Saly',
      unitType: 'project' as const,
      shortName: 'PDT/SL',
      sommet: false,
    };
    expect(posteDeResponsable(projet, 'male')).toBe('Chef de projet PDT/SL');
    expect(posteDeResponsable(projet, 'female')).toBe('Cheffe de projet PDT/SL');
    expect(posteDeResponsable(projet, null)).toBe('Responsable du projet PDT/SL');
    expect(uniteAvecArticle('de', projet)).toBe('du projet PDT/SL');
    expect(uniteAvecArticle('dans', projet)).toBe('dans le projet PDT/SL');
    // Le libellé que la phrase donne l'emporte, comme pour une direction.
    expect(uniteAvecArticle('à', projet, projet.name)).toBe(
      'au Projet de Développement Touristique de Saly',
    );
  });

  it('« Chef de projet » se reconnaît avec ou sans le nom du projet (ADR-0363)', () => {
    expect(chefDeProjet('CHEF DE PROJET')).toEqual({ nom: null });
    expect(chefDeProjet('Cheffe de projet PDT/SL')).toEqual({ nom: 'PDT/SL' });
    expect(chefDeProjet('Responsable du projet')).toEqual({ nom: null });
    expect(chefDeProjet('Chef du projet ZES Diass')).toEqual({ nom: 'ZES Diass' });
    // Ni un adjoint, ni un autre métier du projet, ni un chef d'unité.
    expect(chefDeProjet('Chef de projet adjoint')).toBeNull();
    expect(chefDeProjet('Chargé de projet')).toBeNull();
    expect(chefDeProjet('Chef du département Études')).toBeNull();
  });

  it('le poste « Chef de projet » nomme un projet ; sans nom, c’est un métier', () => {
    expect(natureDuPoste('CHEFFE DE PROJET ZES DIASS')).toEqual({
      nature: 'chef',
      type: 'project',
      nom: 'ZES DIASS',
    });
    expect(natureDuPoste('Chef du projet Port Sec')).toEqual({
      nature: 'chef',
      type: 'project',
      nom: 'Port Sec',
    });
    expect(natureDuPoste('Chef de projet')).toEqual({ nature: 'agent' });
    expect(natureDuPoste('Responsable de projet')).toEqual({ nature: 'agent' });
    // Le département passe avant le projet qu'on mène à côté.
    expect(natureDuPoste('Chef du département Aménagement et chef de projet ZES Diass')).toEqual({
      nature: 'chef',
      type: 'department',
      nom: 'Aménagement',
    });
  });
});

describe('le rattachement', () => {
  it('sous une direction ou un département ; ni au sommet, ni sous un service ou un projet', async () => {
    const zes = await organigramme.create(user, {
      name: 'Projet ZES Diass',
      unitType: 'project',
      parentId: uDGT,
    });
    expect(zes.id).toBeTruthy();
    expect(
      (
        await organigramme.create(user, {
          name: 'Projet Port Sec',
          unitType: 'project',
          parentId: uEtudes,
        })
      ).id,
    ).toBeTruthy();
    expect(
      await codeOf(() => organigramme.create(user, { name: 'Projet Seul', unitType: 'project' })),
    ).toBe('org.parent_required');
    expect(
      await codeOf(() =>
        organigramme.create(user, {
          name: 'Projet Courrier',
          unitType: 'project',
          parentId: uCourrier,
        }),
      ),
    ).toBe('org.parent_type_invalid');
    expect(
      await codeOf(() =>
        organigramme.create(user, {
          name: 'Service Archives',
          unitType: 'service',
          parentId: zes.id,
        }),
      ),
    ).toBe('org.parent_type_invalid');
  });

  it('la fiche d’évaluation le nomme par son acronyme, sinon par son nom (ADR-0366)', async () => {
    const sousLeDepartement = await unite('Projet Port Sec', 'project', uEtudes);
    const lire = () => db.withTenant({ tenantId, userId }, (tx) => unitesDe(tx, sousLeDepartement));
    expect(await lire()).toEqual({
      direction: 'Direction des Grands Travaux',
      departement: 'Département Études',
      service: null,
      projet: { nom: 'Projet Port Sec', sigle: null },
    });
    await raw(`UPDATE org_units SET short_name = 'PPS' WHERE id = $1`, [sousLeDepartement]);
    expect((await lire()).projet).toEqual({ nom: 'Projet Port Sec', sigle: 'PPS' });
  });

  it('une fiche figée avant garde l’identité de sa transmission, sans projet (ADR-0366)', () => {
    const figee = identiteFigeeSchema.parse({
      agent: {
        prenom: 'Awa',
        nom: 'Diop',
        matricule: 'P-001',
        poste: 'Chargée d’études',
        personnel: 'cadre',
        direction: 'Direction des Grands Travaux',
        directionAbregee: 'DGT',
        departement: 'Département Études',
        service: null,
        email: null,
        evaluateur: null,
      },
      posteDepuis: null,
      aujourdhui: '2026-12-01',
    });
    expect(figee.agent.projet).toBeNull();
  });
});

describe('le chef ou la cheffe de projet', () => {
  it('prend le poste au genre, relève de la tête de la direction, et l’équipe du projet relève d’office de cette personne', async () => {
    const { directeur } = await laTete();
    const projet = await unite('Projet ZES Diass', 'project', uDGT);
    const cheffe = await agent('CHEFFE', uDGT, 'female', directeur);
    const r = await nommer(projet, cheffe);
    expect(await poste(cheffe)).toEqual({ unite: projet, poste: 'Cheffe de projet ZES Diass' });
    expect(await n1(cheffe)).toBe(directeur);
    expect(r.changements).not.toContainEqual(expect.objectContaining({ employeeId: cheffe }));
    const membre = await agent('MEMBRE', projet);
    expect(await n1(membre)).toBe(cheffe);
  });

  it('sous un département, relève du chef du département', async () => {
    await laTete();
    const chefEtudes = await agent('ETUDES', uEtudes);
    await nommer(uEtudes, chefEtudes);
    const projet = await unite('Projet Port Sec', 'project', uEtudes);
    const chef = await agent('CHEF', uEtudes, 'male', chefEtudes);
    await nommer(projet, chef);
    expect(await poste(chef)).toEqual({ unite: projet, poste: 'Chef de projet Port Sec' });
    expect(await n1(chef)).toBe(chefEtudes);
  });
});
