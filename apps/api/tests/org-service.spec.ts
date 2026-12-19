/**
 * Règles APPLICATIVES de l'organigramme — celles que le SQL ne tient pas.
 *
 * La migration 0012 le dit elle-même : la hiérarchie des types et
 * l'appartenance d'un responsable à son unité « demandent de remonter l'arbre :
 * elles sont tenues côté applicatif, pas ici ». Elles étaient donc livrées sans
 * aucun filet — y compris `remove()`, l'opération la plus destructive du module.
 *
 * Une revue adverse a trouvé trois chemins qui contournaient la règle du
 * responsable (mutation, dissolution, re-rattachement) : chacun a son test.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createOrgUnitSchema, type SessionUser } from '@teranga/contracts';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { OrgUnitsService } from '../src/modules/people/org-units.service';

const env = loadEnv();

const tenantId = randomUUID();
const userId = randomUUID();
const user = {
  userId,
  tenantId,
  role: 'admin',
  givenName: 'Test',
  familyName: 'Admin',
} as SessionUser;

let ownerPool: Pool;
let db: TenantDb;
let service: OrgUnitsService;

/** Identifiants recréés à chaque test : les cas se détruisent mutuellement. */
let racine: string;
let dgId: string;
let direction: string;
let departement: string;
let serviceUnit: string;
let autreDirection: string;
let chefId: string;

const today = () => new Date().toISOString().slice(0, 10);

async function raw(query: string, params: unknown[] = []) {
  return ownerPool.query(query, params as never[]);
}

/** Le code d'erreur RFC 9457 d'un appel censé échouer. */
async function codeOf(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return 'AUCUNE ERREUR';
  } catch (err) {
    if (err instanceof ProblemException) return err.problem.code;
    return `NON-PROBLEM: ${(err as Error).message}`;
  }
}

async function creerEmploye(numero: string, orgUnitId: string | null): Promise<string> {
  const personId = randomUUID();
  const employeeId = randomUUID();
  await raw(
    `INSERT INTO persons (id, tenant_id, given_name, family_name) VALUES ($1,$2,'Agent',$3)`,
    [personId, tenantId, numero],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on)
     VALUES ($1,$2,$3,$4,'2024-01-01')`,
    [employeeId, tenantId, personId, numero],
  );
  if (orgUnitId) {
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Agent', daterange('2024-01-01', NULL))`,
      [randomUUID(), tenantId, employeeId, orgUnitId],
    );
  }
  return employeeId;
}

async function creerUnite(
  name: string,
  unitType: string,
  parentId: string | null,
): Promise<string> {
  const id = randomUUID();
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id) VALUES ($1,$2,$3,$4,$5)`,
    [id, tenantId, unitType, name, parentId],
  );
  return id;
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  service = new OrgUnitsService(db);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Test','Admin')`,
    [userId, `orgsvc-${userId}@test.local`],
  );
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'OrgSvc',$2)`, [
    tenantId,
    `orgsvc-${tenantId.slice(0, 8)}`,
  ]);
});

beforeEach(async () => {
  await raw(`DELETE FROM assignments WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM contracts WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM job_postings WHERE tenant_id = $1`, [tenantId]);
  await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM employees WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM persons WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM org_units WHERE tenant_id = $1`, [tenantId]);

  // Un seul sommet — la Direction Générale, et son responsable le DG —, deux
  // directions dessous : l'organigramme tel que la règle le veut.
  racine = await creerUnite('Direction Générale', 'direction', null);
  dgId = await creerEmploye('DG-1', racine);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [dgId, racine]);
  direction = await creerUnite('Direction Mère', 'direction', racine);
  autreDirection = await creerUnite('Direction Voisine', 'direction', racine);
  departement = await creerUnite('Département Fils', 'department', direction);
  serviceUnit = await creerUnite('Service Petit-Fils', 'service', departement);
  chefId = await creerEmploye('CHEF-1', serviceUnit);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [chefId, departement]);
});

afterAll(async () => {
  // Les responsables d'abord : org_units référence employees.
  await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  for (const table of ['assignments', 'contracts', 'job_postings', 'employees', 'persons']) {
    await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  }
  await raw(`DELETE FROM org_units WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await raw(`DELETE FROM users WHERE id = $1`, [userId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('hiérarchie des types', () => {
  it('refuse une direction rattachée sous un service', async () => {
    // « autreDirection » n'est pas un ancêtre du service : c'est bien la règle
    // de type qui doit parler, pas l'anti-cycle.
    expect(
      await codeOf(() => service.update(user, autreDirection, { parentId: serviceUnit })),
    ).toBe('org.parent_type_invalid');
  });

  it('accepte une direction sous une AUTRE direction — une sous-direction', async () => {
    await service.update(user, autreDirection, { parentId: direction });
    const unites = await service.list(user);
    expect(unites.find((u) => u.id === autreDirection)?.parentId).toBe(direction);
  });

  it('refuse un second sommet, à la création comme au re-rattachement', async () => {
    expect(
      await codeOf(() =>
        service.create(user, { name: 'Direction Bis', unitType: 'direction', shortName: 'DB' }),
      ),
    ).toBe('org.sommet_unique');
    const fille = await creerUnite('Direction Fille', 'direction', direction);
    expect(await codeOf(() => service.update(user, fille, { parentId: null }))).toBe(
      'org.sommet_unique',
    );
  });

  it('la base elle-même refuse un second sommet, quelle que soit la porte', async () => {
    // Un script, un import, deux requêtes simultanées : l'index tient.
    const err = await creerUnite('Direction Pirate', 'direction', null).catch(
      (e: { constraint?: string }) => e.constraint,
    );
    expect(err).toBe('org_units_un_seul_sommet');
  });

  it('dit au client quelle unité est LE sommet', async () => {
    const unites = await service.list(user);
    expect(unites.filter((u) => u.sommet).map((u) => u.id)).toEqual([racine]);
  });

  it('garde la Direction Générale au sommet', async () => {
    expect(await codeOf(() => service.update(user, racine, { parentId: direction }))).toBe(
      'org.sommet_fixe',
    );
  });

  it('refuse de ranger une direction sous sa propre descendante', async () => {
    // `direction` → `departement` → `serviceUnit`. Une direction sœur du
    // département ferait une boucle si sa mère venait s'y ranger.
    const fille = await creerUnite('Direction Fille', 'direction', direction);
    expect(await codeOf(() => service.update(user, direction, { parentId: fille }))).toBe(
      'org.cycle',
    );
  });

  it('refuse un département sans rattachement', async () => {
    expect(
      await codeOf(() => service.create(user, { name: 'Orphelin', unitType: 'department' })),
    ).toBe('org.parent_required');
  });

  it('refuse un département sous un service', async () => {
    expect(
      await codeOf(() =>
        service.create(user, {
          name: 'Sous-service',
          unitType: 'department',
          parentId: serviceUnit,
        }),
      ),
    ).toBe('org.parent_type_invalid');
  });

  it('refuse un changement de type qui rendrait les enfants illégitimes', async () => {
    expect(await codeOf(() => service.update(user, departement, { unitType: 'service' }))).toBe(
      'org.children_type_invalid',
    );
  });
});

describe('responsable', () => {
  it('refuse un employé qui ne travaille pas dans l’unité', async () => {
    const etranger = await creerEmploye('ETR-1', autreDirection);
    expect(
      await codeOf(() => service.update(user, direction, { managerEmployeeId: etranger })),
    ).toBe('org.manager_outside_unit');
  });

  it('refuse un directeur affecté dans une SOUS-direction : elle a sa propre tête', async () => {
    const fille = await creerUnite('Direction Fille', 'direction', direction);
    const x = await creerEmploye('SOUS-1', fille);
    expect(await codeOf(() => service.update(user, direction, { managerEmployeeId: x }))).toBe(
      'org.manager_outside_unit',
    );
    const eligibles = await service.eligibleManagers(user, direction);
    expect(eligibles.map((e) => e.employeeNumber)).not.toContain('SOUS-1');
  });

  it('refuse un responsable dont la mutation est déjà programmée ailleurs', async () => {
    const x = await creerEmploye('PARTANT-1', serviceUnit);
    await raw(
      `UPDATE assignments SET validity = daterange('2024-01-01', CURRENT_DATE + 10)
        WHERE employee_id = $1`,
      [x],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Agent', daterange(CURRENT_DATE + 10, NULL))`,
      [randomUUID(), tenantId, x, autreDirection],
    );
    expect(await codeOf(() => service.update(user, serviceUnit, { managerEmployeeId: x }))).toBe(
      'org.manager_outside_unit',
    );
    const eligibles = await service.eligibleManagers(user, serviceUnit);
    expect(eligibles.map((e) => e.employeeNumber)).not.toContain('PARTANT-1');
  });

  it('ne propose pas qui dirige déjà une autre unité', async () => {
    // chefId dirige le département et travaille dans le service.
    const eligibles = await service.eligibleManagers(user, serviceUnit);
    expect(eligibles.map((e) => e.employeeNumber)).not.toContain('CHEF-1');
  });

  it('accepte un employé du sous-arbre', async () => {
    // chefId est affecté au service, petit-fils de la direction. On le libère
    // du département d'abord : un employé ne dirige qu'une unité.
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await service.update(user, direction, { managerEmployeeId: chefId });
    const units = await service.list(user);
    expect(units.find((u) => u.id === direction)!.managerEmployeeId).toBe(chefId);
  });

  it('refuse un employé au dossier archivé', async () => {
    await raw(`UPDATE employees SET status = 'archived' WHERE id = $1`, [chefId]);
    expect(await codeOf(() => service.update(user, direction, { managerEmployeeId: chefId }))).toBe(
      'org.manager_not_active',
    );
  });

  it('abrège le responsable pour les blocs de l’organigramme', async () => {
    await raw(
      `UPDATE persons SET given_name = 'Mouhamadou Moustapha Habib', family_name = 'KANE'
       WHERE id = (SELECT person_id FROM employees WHERE id = $1)`,
      [chefId],
    );
    const dept = (await service.list(user)).find((u) => u.id === departement)!;
    expect(dept.managerName).toBe('Mouhamadou Moustapha Habib KANE');
    expect(dept.managerShortName).toBe('Mouhamadou M. H. KANE');
  });

  it('ne désigne ni ne propose un stagiaire ; embauché, il peut diriger', async () => {
    const stagiaire = await creerEmploye('STAGE-1', direction);
    await raw(
      `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
       VALUES ($1,$2,$3,'stage', CURRENT_DATE - 30, CURRENT_DATE + 60)`,
      [randomUUID(), tenantId, stagiaire],
    );
    expect(
      await codeOf(() => service.update(user, direction, { managerEmployeeId: stagiaire })),
    ).toBe('org.manager_stagiaire');
    const proposes = async () =>
      (await service.eligibleManagers(user, direction)).map((e) => e.employeeNumber);
    expect(await proposes()).not.toContain('STAGE-1');

    // Le stage fini hier, un CDI commence aujourd'hui.
    await raw(`UPDATE contracts SET end_date = CURRENT_DATE - 1 WHERE employee_id = $1`, [
      stagiaire,
    ]);
    await raw(
      `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date)
       VALUES ($1,$2,$3,'cdi', CURRENT_DATE)`,
      [randomUUID(), tenantId, stagiaire],
    );
    expect(await proposes()).toContain('STAGE-1');
    await service.update(user, direction, { managerEmployeeId: stagiaire });
    expect((await service.list(user)).find((u) => u.id === direction)!.managerEmployeeId).toBe(
      stagiaire,
    );
  });

  it('ni à la tête de la Direction Générale', async () => {
    const stagiaire = await creerEmploye('STAGE-DG', racine);
    await raw(
      `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
       VALUES ($1,$2,$3,'stage', CURRENT_DATE - 30, CURRENT_DATE + 60)`,
      [randomUUID(), tenantId, stagiaire],
    );
    expect(await codeOf(() => service.update(user, racine, { managerEmployeeId: stagiaire }))).toBe(
      'org.manager_stagiaire',
    );
    expect(
      (await service.eligibleManagers(user, racine)).map((e) => e.employeeNumber),
    ).not.toContain('STAGE-DG');
  });

  it('propose les agents de la direction de l’unité, pas ceux des autres', async () => {
    await creerEmploye('ETR-2', autreDirection);
    await creerEmploye('MERE-1', direction);
    const numeros = async (unite: string) =>
      (await service.eligibleManagers(user, unite)).map((e) => e.employeeNumber);
    expect(await numeros(departement)).toEqual(['CHEF-1', 'MERE-1']);
    // CHEF-1 dirige déjà le département : il ne dirige pas aussi le service.
    expect(await numeros(serviceUnit)).toEqual(['MERE-1']);
  });

  it('refuse un agent d’une autre direction à la tête d’un département', async () => {
    const etranger = await creerEmploye('ETR-3', autreDirection);
    expect(
      await codeOf(() => service.update(user, serviceUnit, { managerEmployeeId: etranger })),
    ).toBe('org.manager_outside_unit');
  });
});

describe('dissolution', () => {
  it('refuse tant que l’unité en contient d’autres', async () => {
    expect(await codeOf(() => service.remove(user, direction, {}))).toBe('org.unit_has_children');
  });

  it('ne dissout jamais la Direction Générale', async () => {
    expect(await codeOf(() => service.remove(user, racine, {}))).toBe('org.sommet_indissoluble');
  });

  it('garde l’échéance d’une affectation, sans chevaucher la mutation déjà programmée', async () => {
    // L'agent quitte le service dans 30 jours pour la direction voisine. On
    // dissout le service vers le département : sa nouvelle affectation doit
    // s'arrêter là où s'arrêtait l'ancienne — pas courir à l'infini et
    // heurter la suivante.
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await raw(
      `UPDATE assignments SET validity = daterange('2024-01-01', CURRENT_DATE + 30)
        WHERE employee_id = $1`,
      [chefId],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Agent', daterange(CURRENT_DATE + 30, NULL))`,
      [randomUUID(), tenantId, chefId, autreDirection],
    );
    await service.remove(user, serviceUnit, { reassignTo: departement });
    const { rows } = await raw(
      `SELECT org_unit_id, (upper(validity) - CURRENT_DATE) AS reste
         FROM assignments WHERE employee_id = $1 AND lower(validity) = CURRENT_DATE`,
      [chefId],
    );
    expect(rows).toEqual([{ org_unit_id: departement, reste: 30 }]);
  });

  it('détache les employés quand aucune unité d’accueil n’est indiquée', async () => {
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await service.remove(user, serviceUnit, {});
    const { rows } = await raw(
      `SELECT org_unit_id, position_title, lower(validity)::text AS debut,
              upper(validity)::text AS fin
       FROM assignments WHERE employee_id = $1 ORDER BY lower(validity)`,
      [chefId],
    );
    // L'ancienne se ferme aujourd'hui en gardant son unité ; la nouvelle reste
    // ouverte, au même poste, mais sans rattachement. L'agent n'a rien perdu
    // d'autre que son unité.
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ org_unit_id: serviceUnit, debut: '2024-01-01', fin: today() });
    expect(rows[1]).toMatchObject({
      org_unit_id: null,
      position_title: 'Agent',
      debut: today(),
      fin: null,
    });
  });

  it('ne casse pas sur une affectation commencée aujourd’hui', async () => {
    // Clore aujourd'hui ce qui a commencé aujourd'hui donne un intervalle
    // VIDE, que la contrainte de la table refuse : il faut rediriger en place.
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await raw(`DELETE FROM assignments WHERE employee_id = $1`, [chefId]);
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Agent', daterange(CURRENT_DATE, NULL))`,
      [randomUUID(), tenantId, chefId, serviceUnit],
    );
    await service.remove(user, serviceUnit, {});
    const { rows } = await raw(`SELECT org_unit_id FROM assignments WHERE employee_id = $1`, [
      chefId,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].org_unit_id).toBeNull();
  });

  it('annonce AUSSI les dossiers archivés, invisibles à l’effectif', async () => {
    // Un dossier archivé sort des écrans mais reste rattaché : l'annoncer est
    // la seule façon de ne pas le détacher à l'insu de tout le monde.
    await raw(`UPDATE employees SET status = 'archived' WHERE id = $1`, [chefId]);
    const unite = (await service.list(user)).find((u) => u.id === serviceUnit)!;
    expect(unite.headcount).toBe(0);
    expect(unite.attachedEmployees).toBe(1);
  });

  it('annonce des PERSONNES, pas des affectations', async () => {
    // Une mutation déjà programmée sur la même unité : deux affectations non
    // terminées, un seul agent à prévenir.
    await raw(
      `UPDATE assignments SET validity = daterange('2024-01-01', CURRENT_DATE + 30)
       WHERE employee_id = $1`,
      [chefId],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1,$2,$3,$4,'Agent principal', daterange(CURRENT_DATE + 30, NULL))`,
      [randomUUID(), tenantId, chefId, serviceUnit],
    );
    const unite = (await service.list(user)).find((u) => u.id === serviceUnit)!;
    expect(unite.attachedEmployees).toBe(1);
  });

  it('refuse si une offre de recrutement vise l’unité', async () => {
    await raw(
      `INSERT INTO job_postings
         (id, tenant_id, reference, title, description, contract_type, org_unit_id, status,
          public_slug, created_by_user_id)
       VALUES ($1,$2,'OFF-2026-001','Poste','desc','cdi',$3,'published',$4,$5)`,
      [randomUUID(), tenantId, serviceUnit, randomUUID().slice(0, 20), userId],
    );
    expect(await codeOf(() => service.remove(user, serviceUnit, { reassignTo: direction }))).toBe(
      'org.unit_has_job_postings',
    );
  });

  it('préserve l’historique : clôt l’ancienne affectation et en ouvre une neuve', async () => {
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await service.remove(user, serviceUnit, { reassignTo: autreDirection });
    const { rows } = await raw(
      `SELECT org_unit_id, lower(validity)::text AS debut, upper(validity)::text AS fin
       FROM assignments WHERE employee_id = $1 ORDER BY lower(validity)`,
      [chefId],
    );
    expect(rows).toHaveLength(2);
    // L'ancienne garde son unité et se ferme aujourd'hui — le dossier ne dira
    // jamais que l'agent était ailleurs depuis 2024.
    expect(rows[0]).toMatchObject({ org_unit_id: serviceUnit, debut: '2024-01-01', fin: today() });
    expect(rows[1]).toMatchObject({ org_unit_id: autreDirection, debut: today(), fin: null });
  });

  it('refuse de faire sortir un responsable de l’unité qu’il dirige', async () => {
    // chefId dirige le département et travaille dans son service. Dissoudre le
    // service vers une autre direction le sortirait de son périmètre.
    expect(
      await codeOf(() => service.remove(user, serviceUnit, { reassignTo: autreDirection })),
    ).toBe('org.manager_would_leave_unit');
  });
});

describe('l’acronyme', () => {
  it('une direction en a un : à la création, en devenant direction, et il ne s’efface pas', async () => {
    expect(
      createOrgUnitSchema.safeParse({ name: 'Direction X', unitType: 'direction' }).success,
    ).toBe(false);
    expect(
      createOrgUnitSchema.safeParse({ name: 'Direction X', unitType: 'direction', shortName: 'dx' })
        .data?.shortName,
    ).toBe('DX');
    expect(createOrgUnitSchema.safeParse({ name: 'Dépt', unitType: 'department' }).success).toBe(
      true,
    );
    expect(
      await codeOf(() =>
        service.create(user, { name: 'Direction X', unitType: 'direction', parentId: racine }),
      ),
    ).toBe('org.acronyme_requis');
    const dept = await creerUnite('Département X', 'department', direction);
    expect(await codeOf(() => service.update(user, dept, { unitType: 'direction' }))).toBe(
      'org.acronyme_requis',
    );
    await service.update(user, dept, { unitType: 'direction', shortName: 'DX' });
    expect(await codeOf(() => service.update(user, dept, { shortName: null }))).toBe(
      'org.acronyme_requis',
    );
    // Le reste se modifie sans y toucher.
    await service.update(user, dept, { name: 'Direction X' });
    const { rows } = await raw(`SELECT name, short_name FROM org_units WHERE id = $1`, [dept]);
    expect(rows[0]).toEqual({ name: 'Direction X', short_name: 'DX' });
  });

  it('un projet peut avoir le sien (ADR-0363) ; un département ou un service, jamais', async () => {
    // « PDT/SL » : la barre oblique est admise, la casse se redresse.
    expect(
      createOrgUnitSchema.safeParse({ name: 'Projet X', unitType: 'project', shortName: 'pdt/sl' })
        .data?.shortName,
    ).toBe('PDT/SL');
    expect(createOrgUnitSchema.safeParse({ name: 'Projet X', unitType: 'project' }).success).toBe(
      true,
    );
    const { id: projet } = await service.create(user, {
      name: 'Projet de Développement Touristique de Saly',
      unitType: 'project',
      parentId: direction,
      shortName: 'PDT/SL',
    });
    // Sans acronyme aussi : il reste facultatif pour un projet.
    const { id: sansSigle } = await service.create(user, {
      name: 'Projet Port Sec',
      unitType: 'project',
      parentId: direction,
    });
    const sigleDe = async (id: string) =>
      (
        (await raw(`SELECT short_name FROM org_units WHERE id = $1`, [id])).rows[0] as {
          short_name: string | null;
        }
      ).short_name;
    expect(await sigleDe(projet)).toBe('PDT/SL');
    expect(await sigleDe(sansSigle)).toBeNull();
    await service.update(user, sansSigle, { shortName: 'PSE' });
    expect(await sigleDe(sansSigle)).toBe('PSE');
    // Un acronyme ne désigne qu'une unité : direction ou projet.
    await service.update(user, direction, { shortName: 'DME' });
    expect(await codeOf(() => service.update(user, sansSigle, { shortName: 'dme' }))).toBe(
      'org.short_name_taken',
    );
    expect(
      await codeOf(() =>
        service.create(user, {
          name: 'Service Y',
          unitType: 'service',
          parentId: direction,
          shortName: 'SY',
        }),
      ),
    ).toBe('org.short_name_direction_only');
    expect(await codeOf(() => service.update(user, departement, { shortName: 'DF' }))).toBe(
      'org.short_name_direction_only',
    );
    // Devenu service, le projet perd son acronyme.
    await service.update(user, sansSigle, { unitType: 'service' });
    expect(await sigleDe(sansSigle)).toBeNull();
    // La base refuse d'elle-même un acronyme à un service.
    await expect(
      raw(`UPDATE org_units SET short_name = 'SPF' WHERE id = $1`, [serviceUnit]),
    ).rejects.toThrow(/org_units_short_name_direction_ou_projet/);
  });
});

describe('re-rattachement', () => {
  it('refuse un changement de type qui ferait sortir un responsable de son périmètre', async () => {
    // chefId dirige la direction mère depuis le département : ériger le
    // département en direction l'en ferait sortir — une sous-direction a
    // sa propre tête.
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [chefId, direction]);
    expect(
      await codeOf(() =>
        service.update(user, departement, { unitType: 'direction', shortName: 'DX' }),
      ),
    ).toBe('org.manager_would_leave_unit');
  });

  it('refuse une réorganisation qui ferait sortir le DG de la Direction Générale', async () => {
    const cabinet = await creerUnite('Cabinet', 'department', racine);
    await raw(`UPDATE assignments SET org_unit_id = $1 WHERE employee_id = $2`, [cabinet, dgId]);
    expect(await codeOf(() => service.update(user, cabinet, { parentId: direction }))).toBe(
      'org.dg_hors_direction_generale',
    );
  });

  it('refuse de faire sortir un responsable par déplacement de son unité', async () => {
    expect(
      await codeOf(() => service.update(user, serviceUnit, { parentId: autreDirection })),
    ).toBe('org.manager_would_leave_unit');
  });

  it('accepte un déplacement qui garde le responsable dans son périmètre', async () => {
    const autreDept = await creerUnite('Département Voisin', 'department', direction);
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [departement]);
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [chefId, direction]);
    // Le service reste sous la direction que chefId dirige : périmètre conservé.
    await service.update(user, serviceUnit, { parentId: autreDept });
    const units = await service.list(user);
    expect(units.find((u) => u.id === serviceUnit)!.parentId).toBe(autreDept);
  });
});

describe('traductions d’erreurs SQL', () => {
  it('un abrégé déjà pris devient un 422 lisible', async () => {
    await service.update(user, direction, { shortName: 'DGX' });
    expect(await codeOf(() => service.update(user, autreDirection, { shortName: 'dgx' }))).toBe(
      'org.short_name_taken',
    );
  });

  it('deux unités sœurs homonymes deviennent un 422 lisible', async () => {
    const jumeau = {
      name: 'Département Jumeau',
      unitType: 'department',
      parentId: direction,
    } as const;
    await service.create(user, jumeau);
    expect(
      await codeOf(() => service.create(user, { ...jumeau, name: 'département jumeau' })),
    ).toBe('org.name_taken');
  });

  it('un employé qui dirige déjà une unité devient un 422 lisible', async () => {
    // chefId dirige le département ; on tente de lui donner aussi le service.
    expect(
      await codeOf(() => service.update(user, serviceUnit, { managerEmployeeId: chefId })),
    ).toBe('org.manager_already_assigned');
  });
});

describe('l’effectif d’une unité', () => {
  it('compte tout son périmètre, sans les directions qu’elle coiffe, et ses membres le nomment', async () => {
    // Direction Mère : un agent direct, deux dans son département (dont
    // Chef-1 au service). La sous-direction garde les siens.
    await creerEmploye('DIR-1', direction);
    await creerEmploye('DEP-1', departement);
    const sousDirection = await creerUnite('Sous-Direction', 'direction', direction);
    await creerEmploye('SD-1', sousDirection);

    const unites = await service.list(user);
    const effectif = (id: string) => unites.find((u) => u.id === id)!.headcount;
    expect(effectif(direction)).toBe(3);
    expect(effectif(departement)).toBe(2);
    expect(effectif(serviceUnit)).toBe(1);
    expect(effectif(sousDirection)).toBe(1);
    // La Direction Générale ne compte que les siens : ses directions ont leur tête.
    expect(effectif(racine)).toBe(1);

    const membres = await service.members(user, direction);
    expect(membres.map((m) => [m.employeeNumber, m.unite ?? null])).toEqual([
      ['CHEF-1', 'Service Petit-Fils'],
      ['DEP-1', 'Département Fils'],
      ['DIR-1', null],
    ]);
    expect(membres).toHaveLength(effectif(direction));
  });
});
