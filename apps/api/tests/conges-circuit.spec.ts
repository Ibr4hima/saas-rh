/**
 * Le circuit d'une demande de congé : le N+1, puis la DCH.
 *
 * Décidé avec l'APIX : le N+1 de l'agent vise d'abord ; une fois visée, la
 * demande passe au directeur du Capital Humain — le responsable de la
 * direction du personnel —, qui la traite ou la confie à un membre de sa
 * direction — une demande à la main, ou toutes, en habilitant des membres.
 * Chaque règle a son test : qui peut viser, qui est prévenu, ce que le
 * demandeur apprend.
 *
 * Le bac d'essai : la Direction Générale et son DG (Cheikh) ; la DCH, dirigée
 * par Mariama, avec Awa, Coumba et Binta (N+1 : Awa) ; la DSID, où Moussa
 * relève d'Ousmane, et Fatou d'un N+1 sans accès au portail ; un compte sans
 * dossier, et l'administrateur.
 */
import { randomUUID } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CAPACITES_DELEGABLES,
  CAPACITES_GESTION,
  createAbsenceRequestSchema,
  finDeLaDuree,
  type Capacite,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { chiffrerLesPieces } from '../src/db/chiffrer-pieces';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { capacitesDe } from '../src/modules/acces/dch';
import { HabilitationsService } from '../src/modules/acces/habilitations.service';
import { OrgUnitsService } from '../src/modules/people/org-units.service';
import { PeopleService } from '../src/modules/people/people.service';
import { AbsencesService } from '../src/modules/time/absences.service';
import { DashboardController } from '../src/modules/analytics/dashboard.controller';
import { AccesGuard } from '../src/modules/auth/acces.guard';
import type { AuthenticatedRequest } from '../src/modules/auth/session.guard';
import { reconcilierLeCircuit } from '../src/modules/time/visas';
import { countWorkdays } from '../src/modules/time/workdays';

const env = loadEnv();
const tenantId = randomUUID();

let ownerPool: Pool;
let db: TenantDb;
let absences: AbsencesService;
let habilitations: HabilitationsService;
let people: PeopleService;
let organigramme: OrgUnitsService;
let typeId: string;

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

interface Agent {
  employeeId: string;
  session: SessionUser;
  prenom: string;
}

async function compte(prenom: string, role: string): Promise<SessionUser> {
  const userId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x',$3,'Test')`,
    [userId, `${prenom.toLowerCase()}-${userId}@test.local`, prenom],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,$4)`,
    [randomUUID(), tenantId, userId, role],
  );
  return { userId, tenantId, role, givenName: prenom, familyName: 'Test' } as SessionUser;
}

async function agent(
  prenom: string,
  unite: string,
  n1: string | null,
  portail: string | null = 'employee',
): Promise<Agent> {
  const session = portail ? await compte(prenom, portail) : null;
  const personId = randomUUID();
  const employeeId = randomUUID();
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,'Test')`,
    [personId, tenantId, session?.userId ?? null, prenom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, manager_employee_id)
     VALUES ($1,$2,$3,$4,'2024-01-01',$5)`,
    [employeeId, tenantId, personId, `CC-${prenom}`, n1],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
     VALUES ($1,$2,$3,$4,'Agent', daterange('2024-01-01', NULL))`,
    [randomUUID(), tenantId, employeeId, unite],
  );
  return { employeeId, session: session ?? ({} as SessionUser), prenom };
}

async function unite(nom: string, parent: string | null, dch = false): Promise<string> {
  const id = randomUUID();
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, direction_du_personnel)
     VALUES ($1,$2,'direction',$3,$4,$5)`,
    [id, tenantId, nom, parent, dch],
  );
  return id;
}

let uDG: string;
let uDCH: string;
let uDSID: string;
let dg: Agent;
let mariama: Agent;
let awa: Agent;
let coumba: Agent;
let binta: Agent;
let ousmane: Agent;
let moussa: Agent;
let sansCompte: Agent;
let fatou: Agent;
let sansDossier: SessionUser;
let missionId: string;
let maladieId: string;
let admin: SessionUser;

let semaine = 0;
function periode() {
  const lundi = new Date(Date.UTC(2027, 0, 4 + 7 * semaine++));
  const vendredi = new Date(lundi);
  vendredi.setUTCDate(lundi.getUTCDate() + 4);
  return {
    startDate: lundi.toISOString().slice(0, 10),
    endDate: vendredi.toISOString().slice(0, 10),
  };
}

const poser = async (qui: Agent) =>
  (
    await absences.createRequest(qui.session, {
      employeeId: qui.employeeId,
      absenceTypeId: typeId,
      ...periode(),
    })
  ).id;

/** La demande, telle que l'administrateur la voit (il voit tout). */
async function vue(id: string, session: SessionUser = admin) {
  const r = (await absences.listRequests(session, { limit: 100 } as never)).find(
    (x) => x.id === id,
  );
  if (!r) throw new Error('demande invisible pour cet utilisateur');
  return r;
}
const circuit = async (id: string) =>
  (await vue(id)).circuit.map(
    (e) => `${e.etape}:${e.etat}:${e.qui ?? ''}${e.parDelegationDe ? `/${e.parDelegationDe}` : ''}`,
  );

/** Qui a reçu un appel à viser, pour cette demande. */
async function appels(id: string): Promise<string[]> {
  const { rows } = await raw(
    `SELECT u.given_name AS qui, split_part(n.dedupe_key, ':', 4) AS etape
       FROM notifications n JOIN users u ON u.id = n.recipient_user_id
      WHERE n.dedupe_key LIKE $1 ORDER BY 2, 1`,
    [`conge:${id}:appel:%`],
  );
  return rows.map((r) => `${r.etape}:${r.qui}`);
}
async function notif(prenom: string, cle: string): Promise<string | null> {
  const { rows } = await raw(
    `SELECT n.title FROM notifications n JOIN users u ON u.id = n.recipient_user_id
      WHERE u.given_name = $1 AND n.tenant_id = $2 AND n.dedupe_key LIKE $3
        AND n.remplacee_le IS NULL`,
    [prenom, tenantId, cle],
  );
  return rows[0]?.title ?? null;
}

/** Mariama, qui dirige la DCH, confie les demandes de congé à ce membre. */
const habiliter = (qui: Agent, accordee = true, capacite: Capacite = 'demandes.conges') =>
  habilitations.accorder(mariama.session, { employeeId: qui.employeeId, capacite, accordee });

const viser = (
  qui: Agent | SessionUser,
  id: string,
  decision: 'approved' | 'rejected' = 'approved',
) => absences.decide('session' in qui ? qui.session : qui, id, { decision });
const reconcilier = () =>
  db.withTenant({ tenantId, userId: admin.userId }, (tx) => reconcilierLeCircuit(tx, tenantId));

/** Un congé approuvé qui couvre aujourd'hui, jusqu'à J+`fin` : l'agent est absent. */
async function enConge(qui: Agent, type = typeId, fin = 3): Promise<string> {
  const id = randomUUID();
  await raw(
    `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date, days_count, status)
     VALUES ($1,$2,$3,$4, CURRENT_DATE - 1, CURRENT_DATE + $5::int, 3, 'approved')`,
    [id, tenantId, qui.employeeId, type, fin],
  );
  return id;
}

/** Une demande de J+`debut` à J+`fin`, à l'horloge de la base. */
async function poserDu(qui: Agent, debut: number, fin: number): Promise<string> {
  const { rows } = await raw(
    `SELECT (CURRENT_DATE + $1::int)::text AS d, (CURRENT_DATE + $2::int)::text AS f`,
    [debut, fin],
  );
  return (
    await absences.createRequest(qui.session, {
      employeeId: qui.employeeId,
      absenceTypeId: typeId,
      startDate: rows[0]!.d as string,
      endDate: rows[0]!.f as string,
    })
  ).id;
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  absences = new AbsencesService(db);
  habilitations = new HabilitationsService(db);
  people = new PeopleService(db, new EncryptionService());
  organigramme = new OrgUnitsService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Circuit',$2)`, [
    tenantId,
    `circuit-${tenantId.slice(0, 8)}`,
  ]);
  typeId = randomUUID();
  await raw(
    `INSERT INTO absence_types (id, tenant_id, name, deducts_balance, allowance_days, frequency)
     VALUES ($1,$2,'Congé annuel',true,300,'annual')`,
    [typeId, tenantId],
  );
  maladieId = randomUUID();
  await raw(
    `INSERT INTO absence_types (id, tenant_id, name, deducts_balance, frequency, requires_document)
     VALUES ($1,$2,'Maladie',false,'none',true)`,
    [maladieId, tenantId],
  );
  missionId = randomUUID();
  await raw(
    `INSERT INTO absence_types (id, tenant_id, name, deducts_balance, frequency, reste_joignable)
     VALUES ($1,$2,'Mission',false,'none',true)`,
    [missionId, tenantId],
  );
  sansDossier = await compte('Rokhaya', 'employee');
  admin = await compte('Ibrahima', 'admin');

  uDG = await unite('Direction Générale', null);
  uDCH = await unite('Direction du Capital Humain', uDG, true);
  uDSID = await unite('Direction des Systèmes', uDG);
  dg = await agent('Cheikh', uDG, null);
  await raw(`UPDATE org_units SET manager_employee_id = $2 WHERE id = $1`, [uDG, dg.employeeId]);
  mariama = await agent('Mariama', uDCH, dg.employeeId);
  await raw(`UPDATE org_units SET manager_employee_id = $2 WHERE id = $1`, [
    uDCH,
    mariama.employeeId,
  ]);
  awa = await agent('Awa', uDCH, mariama.employeeId);
  coumba = await agent('Coumba', uDCH, mariama.employeeId);
  binta = await agent('Binta', uDCH, awa.employeeId);
  ousmane = await agent('Ousmane', uDSID, dg.employeeId);
  moussa = await agent('Moussa', uDSID, ousmane.employeeId);
  sansCompte = await agent('Sans', uDSID, dg.employeeId, null);
  fatou = await agent('Fatou', uDSID, sansCompte.employeeId);
});

beforeEach(async () => {
  await raw(`DELETE FROM notifications WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM absence_documents WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM absence_approvals WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM absence_requests WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM habilitations WHERE tenant_id = $1`, [tenantId]);
  // L'organigramme d'origine : Mariama dirige la DCH, chacun à sa place.
  await raw(
    `UPDATE org_units SET manager_employee_id = $2, direction_du_personnel = true WHERE id = $1`,
    [uDCH, mariama.employeeId],
  );
  await raw(
    `UPDATE employees SET status = 'active', fin_activite = NULL, inactivite_motif = NULL
      WHERE tenant_id = $1`,
    [tenantId],
  );
  await raw(`UPDATE employees SET manager_employee_id = $2 WHERE id = $1`, [
    moussa.employeeId,
    ousmane.employeeId,
  ]);
  await raw(`UPDATE employees SET manager_employee_id = $2 WHERE id = $1`, [
    mariama.employeeId,
    dg.employeeId,
  ]);
  // Une relève à la tête de la DCH fait passer l'équipe de Mariama au
  // nouveau directeur : chacune revient sous elle.
  for (const membre of [coumba, awa]) {
    await raw(`UPDATE employees SET manager_employee_id = $2 WHERE id = $1`, [
      membre.employeeId,
      mariama.employeeId,
    ]);
  }
  await raw(`UPDATE assignments SET org_unit_id = $2 WHERE employee_id = $1`, [
    awa.employeeId,
    uDCH,
  ]);
});

afterAll(async () => {
  for (const table of [
    'notifications',
    'absence_documents',
    'absence_approvals',
    'absence_requests',
    'absence_types',
    'habilitations',
  ]) {
    await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  }
  await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  await raw(`UPDATE employees SET manager_employee_id = NULL WHERE tenant_id = $1`, [tenantId]);
  for (const table of [
    'assignments',
    'org_units',
    'employees',
    'persons',
    'user_tenant_memberships',
  ]) {
    await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  }
  await raw(`DELETE FROM holidays WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM holiday_seeds WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM audit_log WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('le N+1 d’abord, puis la DCH', () => {
  it('la demande attend le N+1, seul prévenu ; ni un autre compte ni l’administrateur ne visent à sa place', async () => {
    const id = await poser(moussa);
    expect(await circuit(id)).toEqual(['n1:attendue:Ousmane TEST', 'dch:a_venir:']);
    expect(await appels(id)).toEqual(['n1:Ousmane']);
    expect(await codeOf(() => viser(sansDossier, id))).toBe('absence.reservee_au_n1');
    expect(await codeOf(() => viser(admin, id))).toBe('absence.reservee_au_n1');
    expect(await codeOf(() => viser(mariama, id))).toBe('absence.reservee_au_n1');
  });

  it('visée par le N+1, elle passe au directeur du Capital Humain — pas à un rôle', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await circuit(id)).toEqual(['n1:visee:Ousmane TEST', 'dch:attendue:Mariama TEST']);
    expect(await appels(id)).toEqual(['dch:Mariama']);
    expect(await codeOf(() => viser(sansDossier, id))).toBe('absence.reservee_a_la_dch');
    expect(await codeOf(() => viser(admin, id))).toBe('absence.reservee_a_la_dch');
    await viser(mariama, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await appels(id)).toEqual([]);
    expect(await notif('Moussa', `conge:${id}:verdict`)).toMatch(
      /^Votre congé annuel du \d+ au \d+ \S+ 2027 a été approuvé$/,
    );
  });

  it('refusée par le N+1, elle s’arrête là : la DCH n’est jamais appelée', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id, 'rejected');
    expect(await circuit(id)).toEqual(['n1:refusee:Ousmane TEST', 'dch:sans_objet:']);
    expect(await appels(id)).toEqual([]);
  });

  it('personne ne vise sa propre demande', async () => {
    const id = await poser(ousmane);
    expect(await codeOf(() => viser(ousmane, id))).toBe('absence.propre_demande');
  });
});

describe('quand le N+1 ne peut pas viser, la demande va directement à la DCH', () => {
  it('un N+1 sans accès au portail', async () => {
    const id = await poser(fatou);
    expect(await circuit(id)).toEqual(['n1:passee:', 'dch:attendue:Mariama TEST']);
    expect(await appels(id)).toEqual(['dch:Mariama']);
  });

  it('un N+1 en congé qui rentre avant le congé demandé : il garde la main', async () => {
    await enConge(ousmane);
    const id = await poser(moussa);
    expect(await appels(id)).toEqual(['n1:Ousmane']);
    expect(await circuit(id)).toEqual(['n1:attendue:Ousmane TEST', 'dch:a_venir:']);
  });

  it('un N+1 qui ne rentre pas à temps : la DCH, pas le N+2, le temps de son absence', async () => {
    const absence = await enConge(ousmane);
    // Ousmane rentre dans quatre jours ; le congé commence dans trois.
    const id = await poserDu(moussa, 3, 10);
    expect(await circuit(id)).toEqual(['n1:passee:', 'dch:attendue:Mariama TEST']);
    expect(await codeOf(() => viser(dg, id))).toBe('absence.reservee_a_la_dch');
    expect(await appels(id)).toEqual(['dch:Mariama']);
    // Il écourte son congé : la demande lui revient, la DCH n'est plus appelée.
    await raw(`UPDATE absence_requests SET end_date = CURRENT_DATE - 1 WHERE id = $1`, [absence]);
    await reconcilier();
    expect(await appels(id)).toEqual(['n1:Ousmane']);
    expect(await circuit(id)).toEqual(['n1:attendue:Ousmane TEST', 'dch:a_venir:']);
  });

  it('pendant l’absence du N+1, la DCH vise : la demande est approuvée', async () => {
    await enConge(ousmane);
    const id = await poserDu(moussa, 2, 9);
    await viser(mariama, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await circuit(id)).toEqual(['n1:passee:', 'dch:visee:Mariama TEST']);
  });

  it('en mission, le N+1 reste joignable : il garde la main', async () => {
    await enConge(ousmane, missionId, 30);
    const id = await poserDu(moussa, 2, 9);
    expect(await appels(id)).toEqual(['n1:Ousmane']);
    expect((await vue(id)).etapeAttendue).toBe('n1');
  });

  it('le DG : directement à la DCH', async () => {
    const id = await poser(dg);
    expect((await vue(id)).etapeAttendue).toBe('dch');
  });
});

describe('la DCH saisit pour un agent ; le justificatif suit', () => {
  const PDF = Buffer.from('%PDF-1.4 certificat').toString('base64');
  const certificat = { filename: 'certificat.pdf', contentBase64: PDF };
  /** Un arrêt maladie, du lundi d'une semaine au vendredi, sans justificatif. */
  const arret = (par: Agent, pour: Agent) =>
    absences.createRequest(par.session, {
      employeeId: pour.employeeId,
      absenceTypeId: maladieId,
      ...periode(),
    });

  it('un agent sans portail : la DCH saisit, la demande suit le même circuit', async () => {
    const { id } = await absences.createRequest(mariama.session, {
      employeeId: sansCompte.employeeId,
      absenceTypeId: typeId,
      ...periode(),
    });
    // Son N+1 est le DG : il vise d'abord, comme pour toute demande.
    expect(await appels(id)).toEqual(['n1:Cheikh']);
    expect((await vue(id)).saisiePar).toBe('Mariama TEST');
  });

  it('un agent hospitalisé : il apprend la saisie ; un autre agent ne saisit pas pour lui', async () => {
    const { id } = await arret(mariama, moussa);
    expect(await notif('Moussa', `conge:${id}:saisie`)).toMatch(
      /^La DCH a saisi pour vous un congé maladie du /,
    );
    expect(await codeOf(() => arret(fatou, moussa))).toBe('absence.self_only');
    expect(await codeOf(() => absences.agentsPourSaisie(moussa.session))).toBe(
      'absence.reserve_a_la_dch',
    );
    const agents = (await absences.agentsPourSaisie(mariama.session)).map((a) => a.nom);
    expect(agents).toContain('Moussa TEST');
    expect(agents).not.toContain('Mariama TEST');
  });

  it('le justificatif arrive après coup : la DCH ne valide qu’avec lui', async () => {
    const { id } = await arret(moussa, moussa);
    expect(await vue(id)).toMatchObject({ justificatifAttendu: true, documentName: null });
    await viser(ousmane, id);
    expect(await codeOf(() => viser(mariama, id))).toBe('absence.justificatif_attendu');
    // Ni un collègue ; l'agent, oui.
    expect(await codeOf(() => absences.joindreJustificatif(fatou.session, id, certificat))).toBe(
      'absence.document_forbidden',
    );
    await absences.joindreJustificatif(moussa.session, id, certificat);
    expect(await vue(id)).toMatchObject({
      justificatifAttendu: false,
      documentName: 'certificat.pdf',
    });
    await viser(mariama, id);
    expect((await vue(id)).status).toBe('approved');
    // Traitée avec celui-ci : il ne se remplace plus.
    expect(await codeOf(() => absences.joindreJustificatif(moussa.session, id, certificat))).toBe(
      'absence.justificatif_clos',
    );
  });

  it('qui a saisi pour l’agent joint son justificatif ; le refus, lui, n’en a pas besoin', async () => {
    const { id } = await arret(mariama, sansCompte);
    await absences.joindreJustificatif(mariama.session, id, certificat);
    expect((await vue(id)).documentName).toBe('certificat.pdf');
    const { id: autre } = await arret(mariama, moussa);
    await viser(ousmane, autre);
    await viser(mariama, autre, 'rejected');
    expect((await vue(autre)).status).toBe('rejected');
  });
});

describe('un stagiaire n’a pas de congé annuel', () => {
  const stage = randomUUID();
  const crees: string[] = [];
  beforeAll(() =>
    raw(
      `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
       VALUES ($1,$2,$3,'stage','2026-01-01','2027-12-31')`,
      [stage, tenantId, fatou.employeeId],
    ),
  );
  afterAll(async () => {
    await raw(`DELETE FROM absence_requests WHERE id = ANY($1)`, [crees]);
    await raw(`DELETE FROM contracts WHERE employee_id = $1`, [fatou.employeeId]);
  });
  const demande = async (par: Agent, type: string, p = periode()) => {
    const { id } = await absences.createRequest(par.session, {
      employeeId: fatou.employeeId,
      absenceTypeId: type,
      ...p,
    });
    crees.push(id);
    return id;
  };

  it('ni posé par lui, ni saisi par la DCH ; le reste lui est ouvert', async () => {
    expect(await codeOf(() => demande(fatou, typeId))).toBe('absence.stagiaire');
    expect(await codeOf(() => demande(mariama, typeId))).toBe('absence.stagiaire');
    expect(await codeOf(() => demande(fatou, maladieId))).toBe('AUCUNE ERREUR');
    const agents = await absences.agentsPourSaisie(mariama.session);
    expect(agents.find((a) => a.nom === 'Fatou TEST')?.stagiaire).toBe(true);
    expect(agents.find((a) => a.nom === 'Moussa TEST')?.stagiaire).toBe(false);
    // Sa fiche ne montre pas de solde de congé annuel ; celle d'un salarié, si.
    const soldes = async (qui: Agent) =>
      (await absences.balances(mariama.session, qui.employeeId, 2026)).map(
        (b) => b.absenceTypeName,
      );
    expect(await soldes(fatou)).not.toContain('Congé annuel');
    expect(await soldes(fatou)).toContain('Maladie');
    expect(await soldes(moussa)).toContain('Congé annuel');
  });

  it('embauché à la fin du stage : le congé annuel s’ouvre au premier jour du contrat', async () => {
    const p = periode();
    await raw(`UPDATE contracts SET end_date = $2::date - 1 WHERE id = $1`, [stage, p.startDate]);
    await raw(
      `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
       VALUES ($1,$2,$3,'cdd',$4,'2027-12-31')`,
      [randomUUID(), tenantId, fatou.employeeId, p.startDate],
    );
    expect(await codeOf(() => demande(fatou, typeId, p))).toBe('AUCUNE ERREUR');
  });
});

describe('les cas où une seule signature suffit', () => {
  it('la demande du directeur du Capital Humain : le visa du DG suffit', async () => {
    const id = await poser(mariama);
    expect(await appels(id)).toEqual(['n1:Cheikh']);
    await viser(dg, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await circuit(id)).toEqual(['n1:visee:Cheikh TEST', 'dch:sans_objet:']);
  });

  it('le N+1 est le directeur du Capital Humain : un seul visa', async () => {
    const id = await poser(coumba);
    await viser(mariama, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await circuit(id)).toEqual(['n1:visee:Mariama TEST', 'dch:visee:Mariama TEST']);
  });

  it('le N+1 est le membre qui traite pour la DCH : un seul visa', async () => {
    await habiliter(awa);
    const id = await poser(binta);
    await viser(awa, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await circuit(id)).toEqual(['n1:visee:Awa TEST', 'dch:visee:Awa TEST/Mariama TEST']);
  });
});

describe('le directeur confie une demande', () => {
  it('confiée à Awa : elle est prévenue, elle traite par délégation', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    const r = await absences.confier(mariama.session, id, awa.employeeId);
    expect(r.proposerHabilitation).toBe(true);
    expect(await appels(id)).toEqual(['dch:Awa']);
    expect((await vue(id)).traitement).toMatchObject({
      traitants: 'Awa TEST',
      confiee: { nom: 'Awa TEST' },
    });
    await viser(awa, id);
    expect(await circuit(id)).toEqual(['n1:visee:Ousmane TEST', 'dch:visee:Awa TEST/Mariama TEST']);
    expect(await notif('Moussa', `conge:${id}:verdict`)).toMatch(/a été approuvé$/);
  });

  it('le directeur garde la main : il vise lui-même une demande confiée, ou la reprend', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    await absences.confier(mariama.session, id, awa.employeeId);
    expect((await vue(id, mariama.session)).canDecide).toBe(true);
    await absences.confier(mariama.session, id, null);
    expect(await appels(id)).toEqual(['dch:Mariama']);
  });

  it('ne se confie qu’à un membre de la DCH, présent, qui n’est pas le demandeur', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await codeOf(() => absences.confier(mariama.session, id, ousmane.employeeId))).toBe(
      'absence.pas_membre_dch',
    );
    expect(await codeOf(() => absences.confier(awa.session, id, coumba.employeeId))).toBe(
      'absence.reserve_au_directeur_dch',
    );
    await enConge(coumba);
    expect(await codeOf(() => absences.confier(mariama.session, id, coumba.employeeId))).toBe(
      'absence.membre_absent',
    );
  });
});

describe('le directeur habilite des membres de sa direction', () => {
  it('les demandes vont directement au membre ; le directeur n’est plus prévenu, mais voit tout', async () => {
    await habiliter(awa);
    // La délégation ne se notifie pas : la demande qui arrive, si.
    expect(await notif('Awa', 'habilitation:%')).toBeNull();
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await appels(id)).toEqual(['dch:Awa']);
    expect((await vue(id, mariama.session)).canDecide).toBe(true);
    // Déléguer n'ôte rien : la demande reste dans sa file, et dans celle d'Awa.
    expect(await absences.compteurs(mariama.session)).toMatchObject({ aTraiter: { conges: 1 } });
    expect(await absences.compteurs(awa.session)).toMatchObject({ aTraiter: { conges: 1 } });
    const etat = await habilitations.etat(mariama.session);
    expect(etat.estDirecteur).toBe(true);
    expect(etat.membres.map((m) => `${m.nom}:${m.capacites.join(',')}`)).toEqual([
      'Awa TEST:demandes.conges',
      'Binta TEST:',
      'Coumba TEST:',
    ]);
  });

  it('deux membres habilités : l’appel à la personne principale, l’avis au backup ; la demande confiée aux backups, le premier visa l’emporte (ADR-0128)', async () => {
    await habiliter(awa);
    await habiliter(coumba);
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await appels(id)).toEqual(['backup:Coumba', 'dch:Awa']);
    expect(await circuit(id)).toEqual(['n1:visee:Ousmane TEST', 'dch:attendue:Awa TEST']);
    await absences.ouvrirAuxBackups(awa.session, id);
    expect(await appels(id)).toEqual(['dch:Awa', 'dch:Coumba']);
    expect(await circuit(id)).toEqual([
      'n1:visee:Ousmane TEST',
      'dch:attendue:Awa TEST ou Coumba TEST',
    ]);
    await viser(coumba, id);
    expect(await circuit(id)).toEqual([
      'n1:visee:Ousmane TEST',
      'dch:visee:Coumba TEST/Mariama TEST',
    ]);
    expect(await appels(id)).toEqual([]);
  });

  it('le membre en congé : les demandes vont aux autres, sinon au directeur', async () => {
    await habiliter(coumba);
    await enConge(coumba);
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await appels(id)).toEqual(['dch:Mariama']);
    await habiliter(awa);
    expect(await appels(id)).toEqual(['dch:Awa']);
    const etat = await habilitations.etat(mariama.session);
    expect(etat.membres.find((m) => m.nom === 'Coumba TEST')?.absent).toBe(true);
  });

  it('le membre ne traite pas sa propre demande : elle revient au directeur', async () => {
    await habiliter(binta);
    const id = await poser(binta);
    await viser(awa, id);
    expect(await appels(id)).toEqual(['dch:Mariama']);
  });

  it('le membre quitte la DCH : ses habilitations tombent, le directeur est prévenu', async () => {
    await habiliter(awa);
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await appels(id)).toEqual(['dch:Awa']);
    await raw(`UPDATE assignments SET org_unit_id = $2 WHERE employee_id = $1`, [
      awa.employeeId,
      uDSID,
    ]);
    await reconcilier();
    expect(await appels(id)).toEqual(['dch:Mariama']);
    expect(await notif('Mariama', 'habilitations:%:partie:%')).toBe(
      'Awa TEST a quitté la DCH : ses délégations ont été retirées',
    );
    const { rows } = await raw(`SELECT fin_motif FROM habilitations WHERE employee_id = $1`, [
      awa.employeeId,
    ]);
    expect(rows).toEqual([{ fin_motif: 'partie' }]);
  });

  it('retirée par le directeur : sans notification, les demandes reviennent', async () => {
    await habiliter(awa);
    const id = await poser(moussa);
    await viser(ousmane, id);
    await habiliter(awa, false);
    expect(await appels(id)).toEqual(['dch:Mariama']);
    expect(await notif('Awa', 'habilitation:%')).toBeNull();
  });

  it('un nouveau directeur trouve les délégations en place (elles sont à la DCH), sans avis', async () => {
    await habiliter(awa);
    const dejaConfiee = await poser(moussa);
    await viser(ousmane, dejaConfiee);
    // Coumba prend la tête de la DCH ; Mariama y reste, conseillère.
    await organigramme.update(admin, uDCH, {
      managerEmployeeId: coumba.employeeId,
      posteDeLAncien: 'Conseillère',
    });
    expect(await appels(dejaConfiee)).toEqual(['dch:Awa']);
    const nouvelle = await poser(fatou);
    expect(await appels(nouvelle)).toEqual(['dch:Awa']);
    expect(await notif('Coumba', 'dch:directeur:%')).toBeNull();
    expect((await habilitations.etat(coumba.session)).estDirecteur).toBe(true);
  });

  it('seul le directeur habilite, et seulement les membres de sa direction', async () => {
    expect(
      await codeOf(() =>
        habilitations.accorder(awa.session, {
          employeeId: coumba.employeeId,
          capacite: 'demandes.conges',
          accordee: true,
        }),
      ),
    ).toBe('habilitations.reserve_au_directeur_dch');
    expect(await codeOf(() => habiliter(moussa))).toBe('habilitations.pas_membre_dch');
    expect(await codeOf(() => habilitations.etat(awa.session))).toBe(
      'habilitations.reserve_au_directeur_dch',
    );
  });
});

describe('les accès se lisent dans l’organigramme', () => {
  const de = (qui: SessionUser) =>
    db.withTenant({ tenantId, userId: qui.userId }, (tx) => capacitesDe(tx, qui.userId, qui.role));

  it('le directeur a tout, sauf les textes ; l’administrateur, la gestion sans les demandes, les candidatures, les accès ni la génération des contrats ; un agent, rien', async () => {
    expect((await de(mariama.session)).capacites.sort()).toEqual([...CAPACITES_DELEGABLES].sort());
    expect((await de(mariama.session)).capacites).toContain('academy');
    expect((await de(mariama.session)).capacites).not.toContain('textes');
    expect((await de(admin)).capacites.sort()).toEqual(
      CAPACITES_GESTION.filter(
        (c) => c !== 'recrutement.candidatures' && c !== 'acces' && !c.startsWith('generation.'),
      ).sort(),
    );
    expect(await de(moussa.session)).toEqual({
      capacites: [],
      estAgent: true,
      dirigeLaDCH: false,
      estDG: false,
      pilotageDeLaDCH: false,
    });
    expect(await de(sansDossier)).toEqual({
      capacites: [],
      estAgent: false,
      dirigeLaDCH: false,
      estDG: false,
      pilotageDeLaDCH: false,
    });
  });

  it('un membre a ce qui lui est confié — tant qu’il est à la DCH', async () => {
    await habiliter(awa, true, 'personnel.consulter');
    expect((await de(awa.session)).capacites).toEqual(['personnel.consulter']);
    await raw(`UPDATE assignments SET org_unit_id = $2 WHERE employee_id = $1`, [
      awa.employeeId,
      uDSID,
    ]);
    // Sans attendre la réconciliation : la session ne l'accorde plus.
    expect((await de(awa.session)).capacites).toEqual([]);
  });
});

describe('le poste de directeur vacant', () => {
  it('l’administrateur est prévenu, et l’intérimaire désigné reçoit la demande', async () => {
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [uDCH]);
    const id = await poser(moussa);
    await viser(ousmane, id);
    expect(await appels(id)).toEqual([]);
    expect(await notif('Ibrahima', 'dch:vacante')).toBe(
      'Une demande est bloquée : la Direction du Capital Humain n’a pas de responsable',
    );
    // L'intérim : l'administrateur désigne Coumba à la tête de la DCH.
    await organigramme.update(admin, uDCH, { managerEmployeeId: coumba.employeeId });
    expect(await appels(id)).toEqual(['dch:Coumba']);
    expect(await notif('Ibrahima', 'dch:vacante')).toBeNull();
  });
});

describe('la demande suit le N+1, et se clôt proprement', () => {
  it('un nouveau N+1 reprend la demande, et il est prévenu', async () => {
    const id = await poser(moussa);
    await people.update(admin, moussa.employeeId, {
      employee: { managerEmployeeId: sansCompte.employeeId },
    });
    // Le nouveau N+1 n'a pas d'accès : la demande va à la DCH.
    expect(await appels(id)).toEqual(['dch:Mariama']);
  });

  it('annulée par le demandeur : les appels à viser s’en vont', async () => {
    const id = await poser(moussa);
    await absences.cancel(moussa.session, id);
    expect(await appels(id)).toEqual([]);
  });

  it('un agent désactivé : ses demandes en attente sont annulées', async () => {
    const id = await poser(moussa);
    await people.archive(admin, { ids: [moussa.employeeId], archived: true });
    expect((await vue(id)).status).toBe('cancelled');
    expect(await appels(id)).toEqual([]);
  });
});

describe('qui voit quoi', () => {
  it('le directeur du Capital Humain voit tout ; un agent, les siennes', async () => {
    const id = await poser(moussa);
    expect((await vue(id, mariama.session)).employeeName).toBe('Moussa TEST');
    const siennes = await absences.listRequests(fatou.session, { limit: 100 } as never);
    expect(siennes.map((r) => r.id)).not.toContain(id);
  });

  it('le N+1 voit son équipe, et ses compteurs ; le directeur, ce qu’il traite', async () => {
    const id = await poser(moussa);
    expect(await absences.compteurs(ousmane.session)).toMatchObject({ equipe: 1, aViser: 1 });
    await viser(ousmane, id);
    expect(await absences.compteurs(mariama.session)).toMatchObject({
      aTraiter: { conges: 1 },
    });
    expect(await absences.compteurs(moussa.session)).toMatchObject({
      aTraiter: { conges: 0 },
    });
  });
});

describe('l’organigramme tient la direction du personnel', () => {
  it('une seule : la marquer la retire à l’autre', async () => {
    await organigramme.update(admin, uDSID, { directionDuPersonnel: true });
    const { rows } = await raw(
      `SELECT name FROM org_units WHERE tenant_id = $1 AND direction_du_personnel`,
      [tenantId],
    );
    expect(rows.map((r) => r.name)).toEqual(['Direction des Systèmes']);
    await raw(`UPDATE org_units SET direction_du_personnel = false WHERE id = $1`, [uDSID]);
  });

  it('elle ne se dissout pas', async () => {
    expect(await codeOf(() => organigramme.remove(admin, uDCH, {}))).toBe('org.dch_indissoluble');
  });
});

describe('les relances', () => {
  it('attendue depuis plus de deux jours ouvrés : la personne attendue reçoit un rappel, une fois', async () => {
    const id = await poser(moussa);
    // L'appel du N+1 date d'il y a dix jours.
    await raw(
      `UPDATE notifications SET created_at = now() - interval '10 days' WHERE dedupe_key = $1`,
      [`conge:${id}:appel:n1`],
    );
    await reconcilier();
    await reconcilier();
    const { rows } = await raw(
      `SELECT u.given_name AS qui, n.title, n.remplacee_le IS NOT NULL AS remplacee
         FROM notifications n JOIN users u ON u.id = n.recipient_user_id
        WHERE n.dedupe_key LIKE $1 ORDER BY n.created_at`,
      [`conge:${id}:%:n1`],
    );
    // Le rappel prend la place de l'appel dans la boîte.
    expect(rows).toEqual([
      { qui: 'Ousmane', title: expect.stringMatching(/^Moussa TEST demande/), remplacee: true },
      {
        qui: 'Ousmane',
        title: expect.stringMatching(/^Rappel : Moussa TEST demande un congé annuel du /),
        remplacee: false,
      },
    ]);
  });

  it('pas de rappel avant le délai', async () => {
    const id = await poser(moussa);
    await reconcilier();
    expect(await notif('Ousmane', `conge:${id}:rappel:%`)).toBeNull();
  });

  it('l’étape passée, le rappel s’en va avec l’appel ; le délai repart pour le suivant', async () => {
    const id = await poser(moussa);
    await raw(
      `UPDATE notifications SET created_at = now() - interval '10 days' WHERE dedupe_key = $1`,
      [`conge:${id}:appel:n1`],
    );
    await reconcilier();
    await viser(ousmane, id);
    expect(await notif('Ousmane', `conge:${id}:rappel:%`)).toBeNull();
    expect(await notif('Mariama', `conge:${id}:rappel:%`)).toBeNull();
  });
});

describe('la file ne se coupe pas', () => {
  it('une demande ancienne en attente reste dans la file, derrière plus de cent traitées plus récentes', async () => {
    const id = await poser(moussa);
    await raw(`UPDATE absence_requests SET created_at = now() - interval '1 year' WHERE id = $1`, [
      id,
    ]);
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date, days_count, status)
       SELECT gen_random_uuid(), $1, $2, $3, DATE '2029-01-01' + g, DATE '2029-01-01' + g, 1, 'rejected'
         FROM generate_series(1, 110) g`,
      [tenantId, awa.employeeId, typeId],
    );
    try {
      const liste = await absences.listRequests(admin, { limit: 100 } as never);
      expect(liste.some((r) => r.id === id)).toBe(true);
      expect(liste.filter((r) => r.status === 'rejected').length).toBe(100);
    } finally {
      await raw(`DELETE FROM absence_requests WHERE employee_id = $1 AND status = 'rejected'`, [
        awa.employeeId,
      ]);
    }
  });
});

describe('l’échéance', () => {
  /** Les rappels de cette demande, chez cette personne : la date et s'ils sont dans la boîte. */
  async function rappels(id: string, prenom: string) {
    const { rows } = await raw(
      `SELECT n.created_at > now() - interval '1 hour' AS recent
         FROM notifications n JOIN users u ON u.id = n.recipient_user_id
        WHERE u.given_name = $1 AND n.dedupe_key LIKE $2`,
      [prenom, `conge:${id}:rappel:%`],
    );
    return rows.map((r) => (r.recent ? 'recent' : 'ancien'));
  }

  it('le N+1 est rappelé tous les deux jours ouvrés ; un seul rappel à la fois dans sa boîte', async () => {
    const id = await poser(moussa);
    await raw(
      `UPDATE notifications SET created_at = now() - interval '10 days' WHERE dedupe_key = $1`,
      [`conge:${id}:appel:n1`],
    );
    await reconcilier();
    expect(await rappels(id, 'Ousmane')).toEqual(['recent']);
    // Le rappel date d'une semaine : un nouveau prend sa place.
    await raw(
      `UPDATE notifications SET created_at = now() - interval '7 days' WHERE dedupe_key = $1`,
      [`conge:${id}:rappel:n1`],
    );
    await reconcilier();
    expect(await rappels(id, 'Ousmane')).toEqual(['recent']);
    expect(await notif('Ousmane', `conge:${id}:rappel:n1`)).toMatch(/^Rappel : Moussa TEST/);
  });

  it('à la DCH, le rappel reste unique', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    await raw(
      `UPDATE notifications SET created_at = now() - interval '10 days' WHERE dedupe_key = $1`,
      [`conge:${id}:appel:dch`],
    );
    await reconcilier();
    await raw(
      `UPDATE notifications SET created_at = now() - interval '7 days' WHERE dedupe_key = $1`,
      [`conge:${id}:rappel:dch`],
    );
    await reconcilier();
    expect(await rappels(id, 'Mariama')).toEqual(['ancien']);
  });

  it('cinq jours ouvrés sans visa du N+1 : la demande passe à la DCH, qui décide', async () => {
    const id = await poser(moussa);
    await raw(`UPDATE absence_requests SET created_at = now() - interval '14 days' WHERE id = $1`, [
      id,
    ]);
    await reconcilier();
    expect(await circuit(id)).toEqual(['n1:sans_reponse:', 'dch:attendue:Mariama TEST']);
    expect(await appels(id)).toEqual(['dch:Mariama']);
    // Le N+1 n'a plus la main : elle est à la DCH.
    expect(await codeOf(() => viser(ousmane, id))).toBe('absence.reservee_a_la_dch');
    await viser(mariama, id);
    expect(await circuit(id)).toEqual(['n1:sans_reponse:', 'dch:visee:Mariama TEST']);
    expect((await vue(id)).status).toBe('approved');
  });

  it('avant le délai, elle reste au N+1', async () => {
    const id = await poser(moussa);
    await raw(`UPDATE absence_requests SET created_at = now() - interval '1 day' WHERE id = $1`, [
      id,
    ]);
    await reconcilier();
    expect(await circuit(id)).toEqual(['n1:attendue:Ousmane TEST', 'dch:a_venir:']);
  });

  /** Une demande déposée il y a trois jours, qui commence aujourd'hui. */
  async function arriveeASonPremierJour(): Promise<string> {
    const id = await poser(moussa);
    await raw(
      `UPDATE absence_requests SET start_date = CURRENT_DATE, end_date = CURRENT_DATE + 4,
              created_at = now() - interval '3 days' WHERE id = $1`,
      [id],
    );
    return id;
  }

  it('son premier jour arrivé sans réponse, elle expire : l’agent, son N+1 et la DCH le savent', async () => {
    const id = await arriveeASonPremierJour();
    expect(await codeOf(() => viser(ousmane, id))).toBe('absence.expiree');
    const r = await vue(id);
    expect(r.status).toBe('expired');
    expect(r.gestes.annuler).toBe(false);
    expect(await circuit(id)).toEqual(['n1:sans_reponse:', 'dch:sans_objet:']);
    expect(await appels(id)).toEqual([]);
    expect(await notif('Moussa', `conge:${id}:expiree`)).toMatch(
      /^Votre demande de congé annuel du .+ a expiré sans réponse$/,
    );
    for (const qui of ['Ousmane', 'Mariama']) {
      expect(await notif(qui, `conge:${id}:expiree`)).toMatch(
        /^La demande de congé annuel de Moussa TEST du .+ a expiré sans réponse$/,
      );
    }
    expect(await codeOf(() => viser(ousmane, id))).toBe('absence.already_decided');
  });

  it('expirée, elle ne retient plus de jours : l’agent en dépose une autre sur la même période', async () => {
    const id = await arriveeASonPremierJour();
    await reconcilier();
    expect((await vue(id)).status).toBe('expired');
    const { rows } = await raw(
      `SELECT start_date::text AS du, end_date::text AS au FROM absence_requests WHERE id = $1`,
      [id],
    );
    const nouvelle = await absences.createRequest(moussa.session, {
      employeeId: moussa.employeeId,
      absenceTypeId: typeId,
      startDate: rows[0].du,
      endDate: rows[0].au,
    });
    // Déposée le jour même : elle n'expire pas, elle attend le N+1.
    await reconcilier();
    expect((await vue(nouvelle.id)).status).toBe('pending');
  });
});

describe('un agent de la DCH qui n’a pas encore activé son compte', () => {
  it('on lui délègue déjà ; il traite dès qu’il active son compte', async () => {
    const nogaye = await agent('Nogaye', uDCH, mariama.employeeId, null);
    try {
      const etat = await habilitations.etat(mariama.session);
      expect(etat.membres.find((m) => m.nom === 'Nogaye TEST')).toMatchObject({ compte: false });
      await habiliter(nogaye);
      const id = await poser(moussa);
      await viser(ousmane, id);
      // Sans compte, personne à prévenir : la demande va au directeur.
      expect(await appels(id)).toEqual(['dch:Mariama']);
      await reconcilier();
      // La délégation l'attend.
      const { rows } = await raw(`SELECT fin_at FROM habilitations WHERE employee_id = $1`, [
        nogaye.employeeId,
      ]);
      expect(rows).toEqual([{ fin_at: null }]);
      // Il active son compte : la demande lui arrive.
      const session = await compte('Nogaye', 'employee');
      await raw(
        `UPDATE persons SET user_id = $2 WHERE id = (SELECT person_id FROM employees WHERE id = $1)`,
        [nogaye.employeeId, session.userId],
      );
      await reconcilier();
      expect(await appels(id)).toEqual(['dch:Nogaye']);
      expect((await vue(id, session)).canDecide).toBe(true);
    } finally {
      await raw(`UPDATE assignments SET org_unit_id = $2 WHERE employee_id = $1`, [
        nogaye.employeeId,
        uDSID,
      ]);
    }
  });
});

describe('un congé validé qui change', () => {
  /** Une date à `n` jours d'aujourd'hui, en ISO. */
  const jour = (n: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  /** Un congé déjà validé pour cet agent, de `debut` à `fin` jours d'aujourd'hui. */
  async function congeValide(qui: Agent, debut: number, fin: number): Promise<string> {
    const id = randomUUID();
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date,
         days_count, status, current_level, requested_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',1,$8)`,
      [id, tenantId, qui.employeeId, typeId, jour(debut), jour(fin), 9, qui.session.userId],
    );
    return id;
  }
  const jourApres = (iso: string, n: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  /** Le problème renvoyé : son code, son titre, son détail. */
  async function refus(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      if (err instanceof ProblemException) return err.problem;
    }
    throw new Error('aucun refus');
  }
  /** Le congé tel que son N+1 le voit, sur l'écran de son équipe. */
  async function vueEquipe(id: string, n1: Agent) {
    const r = (await absences.listRequests(n1.session, { limit: 100, equipe: true } as never)).find(
      (x) => x.id === id,
    );
    if (!r) throw new Error('congé invisible pour ce N+1');
    return r;
  }
  async function appelsReprise(id: string): Promise<string[]> {
    const { rows } = await raw(
      `SELECT u.given_name AS qui, split_part(n.dedupe_key, ':', 4) AS etape
         FROM notifications n JOIN users u ON u.id = n.recipient_user_id
        WHERE n.dedupe_key LIKE $1 ORDER BY 2, 1`,
      [`reprise:${id}:appel:%`],
    );
    return rows.map((r) => `${r.etape}:${r.qui}`);
  }

  it('l’agent annule un congé validé à venir : sans validation, N+1 et DCH sont prévenus', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    await viser(mariama, id);
    expect((await vue(id, moussa.session)).gestes.annuler).toBe(true);
    await absences.cancel(moussa.session, id);
    const v = await vue(id);
    expect(v.status).toBe('cancelled');
    expect(v.annulation).toBeNull();
    expect(await notif('Ousmane', `conge:${id}:annule`)).toMatch(
      /^Le congé annuel de Moussa TEST .* a été annulé$/,
    );
    expect(await notif('Mariama', `conge:${id}:annule`)).not.toBeNull();
    // L'avis « approuvé » ne dit plus vrai : il a quitté sa boîte.
    expect(await notif('Moussa', `conge:${id}:verdict`)).toBeNull();
  });

  it('le calendrier de la DCH montre son propre congé sans geste : il s’annule depuis son espace', async () => {
    await habiliter(awa);
    const id = await congeValide(awa, 10, 14);
    const auCalendrier = async (qui: Agent) =>
      (await absences.upcoming(qui.session)).find((r) => r.id === id);
    // Awa traite les congés : le sien s'y lit, comme les autres, sans rien à en faire.
    expect((await auCalendrier(awa))?.gestes).toEqual({
      annuler: false,
      demanderReprise: false,
      confirmerReprise: false,
      rappeler: false,
      joindreJustificatif: false,
      renouveler: false,
    });
    // Dans son espace, Awa l'annule ; au calendrier, qui dirige la DCH le peut aussi.
    expect((await vue(id, awa.session)).gestes.annuler).toBe(true);
    expect((await auCalendrier(mariama))?.gestes.annuler).toBe(true);
  });

  it('un congé commencé ne s’annule plus : il s’écourte', async () => {
    const id = await congeValide(moussa, -2, 6);
    const v = await vue(id, moussa.session);
    expect(v.gestes).toMatchObject({ annuler: false, demanderReprise: true });
    expect(await codeOf(() => absences.cancel(moussa.session, id))).toBe('absence.not_cancellable');
  });

  it('la DCH annule un congé à venir avec un motif ; ni le N+1, ni l’administrateur', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    await viser(mariama, id);
    expect(await codeOf(() => absences.cancel(ousmane.session, id, { motif: 'x' }))).toBe(
      'absence.cancel_forbidden',
    );
    expect(await codeOf(() => absences.cancel(admin, id, { motif: 'x' }))).toBe(
      'absence.cancel_forbidden',
    );
    expect(await codeOf(() => absences.cancel(mariama.session, id))).toBe('absence.motif_requis');
    await absences.cancel(mariama.session, id, { motif: 'Audit de fin d’année' });
    expect((await vue(id)).annulation).toEqual({
      par: 'Mariama TEST',
      motif: 'Audit de fin d’année',
    });
    expect(await notif('Moussa', `conge:${id}:annule`)).toMatch(
      /^Votre congé annuel .* a été annulé$/,
    );
    expect(await notif('Ousmane', `conge:${id}:annule`)).not.toBeNull();
  });

  it('saisir un congé pour un agent ne donne la main que tant qu’on gère ses congés (ADR-0290)', async () => {
    const id = await congeValide(moussa, 30, 34);
    // Saisi par Ousmane Fall, qui ne gère pas les congés : ni annulation,
    // ni justificatif de sa part.
    const saisiPar = (qui: Agent) =>
      raw(`UPDATE absence_requests SET requested_by_user_id = $2 WHERE id = $1`, [
        id,
        qui.session.userId,
      ]);
    await saisiPar(ousmane);
    expect(await codeOf(() => absences.cancel(ousmane.session, id))).toBe(
      'absence.cancel_forbidden',
    );
    expect(
      await codeOf(() =>
        absences.joindreJustificatif(ousmane.session, id, {
          filename: 'certificat.pdf',
          contentBase64: Buffer.from('%PDF-1.4 certificat').toString('base64'),
        }),
      ),
    ).toBe('absence.document_forbidden');
    // Saisi par qui gère les congés : l'annulation se fait comme celle de
    // l'agent, et porte le nom de la personne qui annule.
    await saisiPar(mariama);
    await absences.cancel(mariama.session, id);
    expect((await vue(id)).annulation).toEqual({ par: 'Mariama TEST', motif: null });
    expect(await notif('Moussa', `conge:${id}:annule`)).toMatch(
      /^Votre congé annuel .* a été annulé$/,
    );
  });

  it('l’agent revient plus tôt : son N+1 confirme, les jours sont recomptés', async () => {
    const id = await congeValide(moussa, -3, 7);
    await absences.demanderReprise(moussa.session, id, { reprise: jour(1) });
    expect(await appelsReprise(id)).toEqual(['n1:Ousmane']);
    expect(await absences.compteurs(ousmane.session)).toMatchObject({ aViser: 1 });
    expect((await vueEquipe(id, ousmane)).gestes.confirmerReprise).toBe(true);
    expect(
      await codeOf(() => absences.deciderReprise(coumba.session, id, { decision: 'approved' })),
    ).toBe('absence.reprise_reservee');
    await absences.deciderReprise(ousmane.session, id, { decision: 'approved' });
    const v = await vue(id);
    expect(v).toMatchObject({
      endDate: jour(0),
      finInitiale: jour(7),
      repriseDemandee: null,
      daysCount: countWorkdays(jour(-3), jour(0), new Set()).workingDays,
      ecourtement: { nature: 'retour', par: 'Ousmane TEST', motif: null },
    });
    expect(await appelsReprise(id)).toEqual([]);
    expect(await notif('Moussa', `conge:${id}:ecourte:%`)).toMatch(
      /^Votre reprise le .* a été confirmée$/,
    );
    expect(await notif('Mariama', `conge:${id}:ecourte:%`)).toMatch(/a été écourté : reprise le/);
  });

  it('le N+1 absent : la DCH confirme le retour', async () => {
    await enConge(ousmane);
    const id = await congeValide(moussa, -3, 7);
    await absences.demanderReprise(moussa.session, id, { reprise: jour(2) });
    expect(await appelsReprise(id)).toEqual(['dch:Mariama']);
    expect(await absences.compteurs(mariama.session)).toMatchObject({ aTraiter: { conges: 1 } });
    await absences.deciderReprise(mariama.session, id, { decision: 'approved' });
    expect((await vue(id)).endDate).toBe(jour(1));
  });

  it('retour refusé, ou retiré : le congé reste tel quel', async () => {
    const id = await congeValide(moussa, -3, 7);
    await absences.demanderReprise(moussa.session, id, { reprise: jour(1) });
    await absences.deciderReprise(ousmane.session, id, { decision: 'rejected' });
    expect(await vue(id)).toMatchObject({
      endDate: jour(7),
      repriseDemandee: null,
      ecourtement: null,
    });
    expect(await notif('Moussa', `conge:${id}:reprise-refusee:%`)).toMatch(
      /n’a pas été confirmée$/,
    );
    await absences.demanderReprise(moussa.session, id, { reprise: jour(2) });
    await absences.retirerReprise(moussa.session, id);
    expect(await appelsReprise(id)).toEqual([]);
    expect((await vue(id)).endDate).toBe(jour(7));
  });

  it('la reprise tombe entre aujourd’hui et la fin prévue, exclue', async () => {
    const id = await congeValide(moussa, -3, 7);
    for (const reprise of [jour(-1), jour(7), jour(8)]) {
      expect(await codeOf(() => absences.demanderReprise(moussa.session, id, { reprise }))).toBe(
        'absence.reprise_hors_conge',
      );
      expect(
        await codeOf(() => absences.rappeler(ousmane.session, id, { reprise, motif: 'x' })),
      ).toBe('absence.reprise_hors_conge');
    }
    // Aujourd'hui, et la veille de la fin prévue : les deux bornes passent.
    await absences.demanderReprise(moussa.session, id, { reprise: jour(0) });
    await absences.demanderReprise(moussa.session, id, { reprise: jour(6) });
    expect((await vue(id)).repriseDemandee).toBe(jour(6));
    await absences.retirerReprise(moussa.session, id);
    const avenir = await poser(moussa);
    expect(
      await codeOf(() => absences.demanderReprise(moussa.session, avenir, { reprise: jour(1) })),
    ).toBe('absence.pas_validee');
    // Un congé fini ne s'écourte plus.
    const fini = await congeValide(moussa, -20, -12);
    expect((await vue(fini, moussa.session)).gestes.demanderReprise).toBe(false);
    expect(
      await codeOf(() => absences.demanderReprise(moussa.session, fini, { reprise: jour(-14) })),
    ).toBe('absence.termine');
  });

  it('le N+1 rappelle un agent en congé, avec un motif ; un collègue ne le peut pas', async () => {
    const id = await congeValide(moussa, -3, 7);
    expect((await vueEquipe(id, ousmane)).gestes.rappeler).toBe(true);
    expect(
      await codeOf(() => absences.rappeler(coumba.session, id, { reprise: jour(1), motif: 'x' })),
    ).toBe('absence.rappel_reserve');
    expect(
      await codeOf(() => absences.rappeler(moussa.session, id, { reprise: jour(1), motif: 'x' })),
    ).toBe('absence.propre_demande');
    await absences.rappeler(ousmane.session, id, {
      reprise: jour(1),
      motif: 'Incident en production',
    });
    expect(await vue(id)).toMatchObject({
      endDate: jour(0),
      ecourtement: { nature: 'rappel', par: 'Ousmane TEST', motif: 'Incident en production' },
    });
    expect(await notif('Moussa', `conge:${id}:ecourte:%`)).toMatch(
      /^Votre congé annuel a été écourté : reprise le/,
    );
    expect(await notif('Mariama', `conge:${id}:ecourte:%`)).not.toBeNull();
    expect(await notif('Ousmane', `conge:${id}:ecourte:%`)).toBeNull();
  });

  it('un chevauchement dit quel congé, et le jour où commencer', async () => {
    const id = await poser(moussa);
    await viser(ousmane, id);
    await viser(mariama, id);
    const v = await vue(id);
    const p = await refus(() =>
      absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: typeId,
        startDate: v.endDate,
        endDate: jourApres(v.endDate, 5),
      }),
    );
    expect(p.code).toBe('absence.overlap');
    expect(p.title).toMatch(/^Cette période chevauche votre congé annuel du /);
    expect(p.detail).toMatch(/^Votre congé annuel va jusqu’au .* : commencez celle-ci le .*\.$/);
  });
});

describe('les envois simultanés', () => {
  it('deux demandes au même instant ne dépassent pas le solde', async () => {
    const court = randomUUID();
    await raw(
      `INSERT INTO absence_types (id, tenant_id, name, deducts_balance, allowance_days, frequency)
       VALUES ($1,$2,'Congé court',true,5,'annual')`,
      [court, tenantId],
    );
    try {
      // Deux demandes de 3 jours, chacune possible seule, pas les deux.
      const envoyer = (debut: string, fin: string) =>
        codeOf(() =>
          absences.createRequest(moussa.session, {
            employeeId: moussa.employeeId,
            absenceTypeId: court,
            startDate: debut,
            endDate: fin,
          }),
        );
      const codes = await Promise.all([
        envoyer('2027-03-01', '2027-03-03'),
        envoyer('2027-03-08', '2027-03-10'),
      ]);
      expect(codes.sort()).toEqual(['AUCUNE ERREUR', 'absence.insufficient_balance']);
    } finally {
      await raw(`DELETE FROM absence_requests WHERE absence_type_id = $1`, [court]);
      await raw(`DELETE FROM absence_types WHERE id = $1`, [court]);
    }
  });

  it('le même férié ajouté deux fois au même instant n’est inscrit qu’une fois', async () => {
    try {
      const ajouter = () =>
        codeOf(() =>
          absences.createHoliday(mariama.session, { year: 2027, label: 'Fête de l’agence' }),
        );
      const codes = await Promise.all([ajouter(), ajouter()]);
      expect(codes.sort()).toEqual(['AUCUNE ERREUR', 'absence.holiday_label_exists']);
    } finally {
      await raw(`DELETE FROM holidays WHERE tenant_id = $1`, [tenantId]);
    }
  });
});

describe('un congé à cheval sur deux années', () => {
  it('chaque année retranche ses jours de son solde, et chacune doit les avoir', async () => {
    const court = randomUUID();
    await raw(
      `INSERT INTO absence_types (id, tenant_id, name, deducts_balance, allowance_days, frequency)
       VALUES ($1,$2,'Congé court',true,5,'annual')`,
      [court, tenantId],
    );
    const poserCourt = (debut: string, fin: string) =>
      absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: court,
        startDate: debut,
        endDate: fin,
      });
    const solde = async (annee: number) =>
      (await absences.balances(admin, moussa.employeeId, annee)).find(
        (b) => b.absenceTypeId === court,
      )!;
    try {
      // Du lundi 29 décembre 2031 au mercredi 7 janvier 2032 : 3 jours sur
      // 2031, le reste sur 2032. Le tout dépasse le droit d'une année, pas
      // la part de chacune.
      const apercu = await absences.preview(moussa.session, '2031-12-29', '2032-01-07');
      const [sur2031, sur2032] = apercu.parAnnee;
      expect(sur2031).toEqual({ annee: 2031, jours: 3 });
      expect(sur2032!.annee).toBe(2032);
      expect(sur2031!.jours + sur2032!.jours).toBe(apercu.workingDays);
      expect(apercu.workingDays).toBeGreaterThan(5);

      const { daysCount } = await poserCourt('2031-12-29', '2032-01-07');
      expect(daysCount).toBe(apercu.workingDays);
      expect(await solde(2031)).toMatchObject({ pendingDays: 3, remainingDays: 2 });
      expect(await solde(2032)).toMatchObject({
        pendingDays: sur2032!.jours,
        remainingDays: 5 - sur2032!.jours,
      });

      // Ce qui reste à 2031 se pose encore ; 2032, déjà entamé, refuse ce qui le dépasse.
      await poserCourt('2031-12-26', '2031-12-26');
      const refus = await poserCourt('2032-01-12', '2032-01-16').catch(
        (e: ProblemException) => e.problem,
      );
      expect(refus).toMatchObject({ code: 'absence.insufficient_balance' });
      expect((refus as { detail: string }).detail).toMatch(/ en 2032, /);
    } finally {
      await raw(`DELETE FROM absence_requests WHERE absence_type_id = $1`, [court]);
      await raw(`DELETE FROM absence_types WHERE id = $1`, [court]);
    }
  });
});

describe('le tableau de bord compte ce que ses listes montrent', () => {
  const tableau = () => new DashboardController(db, absences);
  const chiffres = (session: SessionUser) =>
    tableau().stats({ sessionUser: session } as AuthenticatedRequest);

  it('l’âge moyen : l’effectif actif de toute l’agence, en années révolues', async () => {
    const naissance = (qui: Agent, ans: number) =>
      raw(
        `UPDATE persons SET birth_date = CURRENT_DATE - make_interval(years => $2)
          WHERE id = (SELECT person_id FROM employees WHERE id = $1)`,
        [qui.employeeId, ans],
      );
    try {
      await naissance(moussa, 30);
      await naissance(ousmane, 41);
      // Parti, il ne compte plus.
      await naissance(fatou, 60);
      await raw(`UPDATE employees SET status = 'archived' WHERE id = $1`, [fatou.employeeId]);
      // La moyenne est la même pour tous ceux qui ouvrent l'accueil.
      for (const qui of [admin, awa.session]) {
        expect(await chiffres(qui)).toMatchObject({
          averageAge: 35.5,
          youngestAge: 30,
          oldestAge: 41,
          agesKnown: 2,
        });
      }
    } finally {
      await raw(`UPDATE persons SET birth_date = NULL WHERE tenant_id = $1`, [tenantId]);
      await raw(`UPDATE employees SET status = 'active' WHERE id = $1`, [fatou.employeeId]);
    }
  });

  it('l’ancienneté moyenne : comme la fiche, celle du contrat en cours, des CDI et des CDD seuls (ADR-0083)', async () => {
    const contrats: string[] = [];
    const ecarts: string[] = [];
    /** Un contrat, du premier au dernier jour, comptés depuis aujourd'hui. */
    const contrat = async (qui: Agent, type: string, debut: number, fin: number | null) => {
      const id = randomUUID();
      contrats.push(id);
      await raw(
        `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
         VALUES ($1, $2, $3, $4, CURRENT_DATE + $5::int, CURRENT_DATE + $6::int)`,
        [id, tenantId, qui.employeeId, type, debut, fin],
      );
    };
    /** Un départ, puis un retour. */
    const ecart = async (qui: Agent, dernier: number, reprise: number) => {
      const id = randomUUID();
      ecarts.push(id);
      await raw(
        `INSERT INTO periodes_inactivite (id, tenant_id, employee_id, dernier_jour, reprise_le)
         VALUES ($1, $2, $3, CURRENT_DATE + $4::int, CURRENT_DATE + $5::int)`,
        [id, tenantId, qui.employeeId, dernier, reprise],
      );
    };
    const aPart = [moussa, ousmane, awa, coumba, binta, fatou, sansCompte];
    try {
      // Les autres actifs : un CDI depuis quatre ans, jour pour jour.
      const { rows: cdi } = await raw(
        `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date)
         SELECT gen_random_uuid(), tenant_id, id, 'cdi', CURRENT_DATE - 1461
           FROM employees
          WHERE tenant_id = $1 AND status = 'active' AND NOT (id = ANY($2::uuid[]))
         RETURNING id`,
        [tenantId, aPart.map((a) => a.employeeId)],
      );
      contrats.push(...cdi.map((r: { id: string }) => r.id));
      // Dix ans de CDI, puis deux ans dehors : l'ancienneté repart du
      // retour, il y a quatre ans.
      await contrat(moussa, 'cdi', -3653, null);
      await ecart(moussa, -2192, -1461);
      // Deux CDD, le second vingt jours après la fin du premier : ils se
      // cumulent, sans les vingt jours. Huit ans.
      await contrat(ousmane, 'cdd', -2942, -1001);
      await contrat(ousmane, 'cdd', -980, 3000);
      await ecart(ousmane, -1001, -980);
      // Un stage, puis un CDD : l'ancienneté part du CDD. Quatre ans.
      await contrat(awa, 'stage', -1700, -1462);
      await contrat(awa, 'cdd', -1461, 3000);
      // En stage aujourd'hui, ou consultant : pas d'ancienneté.
      await contrat(coumba, 'stage', -3000, 3000);
      await contrat(binta, 'consultant', -3000, null);
      // Un CDI qui n'a pas commencé ; l'agent sans compte, sans contrat.
      await contrat(fatou, 'cdi', 10, null);

      const { rows } = await raw(
        `SELECT count(*)::int AS n FROM employees WHERE tenant_id = $1 AND status = 'active'`,
        [tenantId],
      );
      // Ni Coumba, ni Binta, ni Fatou, ni l'agent sans contrat.
      const comptes = rows[0].n - 4;
      // (comptes - 1) fois quatre ans, et huit ans.
      const moyenne = Math.round((40 * (comptes + 1)) / comptes) / 10;
      for (const qui of [admin, awa.session]) {
        expect(await chiffres(qui)).toMatchObject({
          averageSeniority: moyenne,
          shortestSeniorityMonths: 48,
          longestSeniorityMonths: 96,
        });
      }
    } finally {
      await raw(`DELETE FROM contracts WHERE id = ANY($1::uuid[])`, [contrats]);
      await raw(`DELETE FROM periodes_inactivite WHERE id = ANY($1::uuid[])`, [ecarts]);
    }
  });

  it('la fiche d’une direction : son responsable, sa parité, son âge moyen', async () => {
    const personne = (qui: Agent, genre: string, ans: number | null) =>
      raw(
        `UPDATE persons SET gender = $2,
                birth_date = CASE WHEN $3::int IS NULL THEN NULL
                                  ELSE CURRENT_DATE - make_interval(years => $3::int) END
          WHERE id = (SELECT person_id FROM employees WHERE id = $1)`,
        [qui.employeeId, genre, ans],
      );
    try {
      await personne(mariama, 'female', 50);
      await personne(awa, 'female', 30);
      await personne(coumba, 'female', null);
      await personne(binta, 'male', null);
      const { headcountByDirection } = await chiffres(admin);
      const de = (id: string) => headcountByDirection.find((x) => x.id === id);
      expect(de(uDCH)).toMatchObject({
        headcount: 4,
        responsable: 'Mariama TEST',
        women: 3,
        men: 1,
        averageAge: 40,
        agesKnown: 2,
      });
      expect(de(uDSID)).toMatchObject({ responsable: null, averageAge: null, agesKnown: 0 });
    } finally {
      await raw(`UPDATE persons SET gender = NULL, birth_date = NULL WHERE tenant_id = $1`, [
        tenantId,
      ]);
    }
  });

  it('le directeur général l’ouvre dans son espace, sans le suivi des contrats', async () => {
    const garde = new AccesGuard(new Reflector());
    const ouvre = (sessionUser: object) => {
      try {
        return garde.canActivate({
          getHandler: () => DashboardController.prototype.stats,
          getClass: () => DashboardController,
          switchToHttp: () => ({ getRequest: () => ({ sessionUser }) }),
        } as unknown as ExecutionContext);
      } catch {
        return false;
      }
    };
    expect(ouvre({ role: 'employee', capacites: [], estDG: true })).toBe(true);
    expect(ouvre({ role: 'employee', capacites: [], estDG: false })).toBe(false);
    expect(ouvre({ role: 'employee', capacites: ['pilotage'], estDG: false })).toBe(true);

    const droits = await db.withTenant({ tenantId, userId: dg.session.userId }, (tx) =>
      capacitesDe(tx, dg.session.userId, 'employee'),
    );
    expect(droits).toMatchObject({ capacites: [], estDG: true });
    const cdd = randomUUID();
    try {
      await raw(
        `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
         VALUES ($1, $2, $3, 'cdd', CURRENT_DATE - 30, CURRENT_DATE + 60)`,
        [cdd, tenantId, moussa.employeeId],
      );
      const pourLeDG = await chiffres({ ...dg.session, ...droits });
      const pourLaGestion = await chiffres(admin);
      expect(pourLeDG.headcountByDirection).toEqual(pourLaGestion.headcountByDirection);
      expect(pourLeDG.activeEmployees).toBe(pourLaGestion.activeEmployees);
      expect(pourLaGestion.contractFollowUp.map((c) => c.employeeId)).toContain(moussa.employeeId);
      expect(pourLeDG.contractFollowUp).toEqual([]);
    } finally {
      await raw(`DELETE FROM contracts WHERE id = $1`, [cdd]);
    }
  });

  it('le suivi des contrats : ce qui finit d’ici un an et la date manquante, rien au-delà', async () => {
    const contrats: [Agent, string, string | null][] = [
      [moussa, 'CURRENT_DATE - 30', 'CURRENT_DATE + 365'],
      [awa, 'CURRENT_DATE - 30', 'CURRENT_DATE + 366'],
      [coumba, 'CURRENT_DATE - 30', 'CURRENT_DATE + 30'],
      [ousmane, 'CURRENT_DATE - 30', null],
    ];
    const ids = contrats.map(() => randomUUID());
    try {
      for (const [i, [qui, debut, fin]] of contrats.entries()) {
        await raw(
          `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
           VALUES ($1, $2, $3, 'cdd', ${debut}, ${fin ?? 'NULL'})`,
          [ids[i], tenantId, qui.employeeId],
        );
      }
      const suivi = Object.fromEntries(
        (await chiffres(admin)).contractFollowUp.map((c) => [c.employeeId, c.daysLeft]),
      );
      expect(suivi[moussa.employeeId]).toBe(365);
      expect(suivi[coumba.employeeId]).toBe(30);
      expect(suivi[ousmane.employeeId]).toBeNull();
      expect(awa.employeeId in suivi).toBe(false);
    } finally {
      await raw(`DELETE FROM contracts WHERE id = ANY($1::uuid[])`, [ids]);
    }
  });

  it('le calendrier des absences : en cours et à venir, sur trente jours', async () => {
    const enCours = await enConge(moussa);
    const validee = async (debut: number) => {
      const id = randomUUID();
      await raw(
        `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date, days_count, status)
         VALUES ($1,$2,$3,$4, CURRENT_DATE + $5::int, CURRENT_DATE + $5::int + 1, 2, 'approved')`,
        [id, tenantId, ousmane.employeeId, typeId, debut],
      );
      return id;
    };
    const bientot = await validee(10);
    const tard = await validee(40);
    const calendrier = (await absences.upcoming(admin)).map((r) => r.id);
    expect(calendrier).toEqual(expect.arrayContaining([enCours, bientot]));
    expect(calendrier).not.toContain(tard);
  });
});

describe('un motif confidentiel', () => {
  const PDF = Buffer.from('%PDF-1.4 certificat').toString('base64');
  beforeAll(() =>
    raw(`UPDATE absence_types SET motif_confidentiel = true WHERE id = $1`, [maladieId]),
  );
  afterAll(() =>
    raw(`UPDATE absence_types SET motif_confidentiel = false WHERE id = $1`, [maladieId]),
  );
  const arret = async () =>
    (
      await absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: maladieId,
        ...periode(),
        reason: 'Grippe',
        document: { filename: 'certificat-medical.pdf', contentBase64: PDF },
      })
    ).id;
  const avec = (qui: Agent, ...capacites: Capacite[]) =>
    ({ ...qui.session, capacites }) as SessionUser;

  it('le N+1 vise une absence : ni le type, ni le motif, ni le certificat', async () => {
    const id = await arret();
    const equipe = await absences.listRequests(ousmane.session, {
      equipe: true,
      limit: 100,
    } as never);
    expect(equipe.find((r) => r.id === id)).toMatchObject({
      absenceTypeId: null,
      absenceTypeName: 'Absence',
      reason: null,
      documentName: null,
      justificatifAttendu: false,
      canDecide: true,
    });
    expect(await notif('Ousmane', `conge:${id}:appel:%`)).toMatch(
      /^Moussa TEST demande une absence du /,
    );
    expect(await codeOf(() => absences.document(ousmane.session, id))).toBe(
      'absence.document_forbidden',
    );
    // L'agent et la DCH lisent tout.
    for (const qui of [moussa, mariama]) {
      expect(await vue(id, qui.session)).toMatchObject({
        absenceTypeId: maladieId,
        absenceTypeName: 'Maladie',
        reason: 'Grippe',
        documentName: 'certificat-medical.pdf',
      });
    }
    await viser(ousmane, id);
    expect(await notif('Mariama', `conge:${id}:appel:%`)).toMatch(
      /^Moussa TEST demande un congé maladie du /,
    );
  });

  it('le calendrier du N+1 et du tableau de bord : une absence', async () => {
    const id = await enConge(moussa, maladieId);
    const type = async (session: SessionUser) =>
      (await absences.upcoming(session)).find((r) => r.id === id)?.absenceTypeName;
    expect(await type(ousmane.session)).toBe('Absence');
    expect(await type(avec(dg, 'pilotage'))).toBe('Absence');
    expect(await type(avec(dg, 'pilotage', 'personnel.sensible'))).toBe('Maladie');
    expect(await type(moussa.session)).toBe('Maladie');
  });

  it('l’annulation : le N+1 apprend qu’une absence est annulée, la DCH lit le motif', async () => {
    const id = randomUUID();
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date, days_count, status)
       VALUES ($1,$2,$3,$4, CURRENT_DATE + 20, CURRENT_DATE + 21, 2, 'approved')`,
      [id, tenantId, moussa.employeeId, maladieId],
    );
    await absences.cancel(moussa.session, id);
    expect(await notif('Ousmane', `conge:${id}:annule`)).toMatch(
      /^L’absence de Moussa TEST du .* a été annulée$/,
    );
    expect(await notif('Mariama', `conge:${id}:annule`)).toMatch(
      /^Le congé maladie de Moussa TEST du .* a été annulé$/,
    );
  });

  it('les soldes : la ligne de la maladie reste à l’agent et aux données sensibles', async () => {
    await enConge(moussa, maladieId);
    const annee = new Date().getFullYear();
    const types = async (session: SessionUser) =>
      (await absences.balances(session, moussa.employeeId, annee)).map((b) => b.absenceTypeName);
    expect(await types(avec(coumba, 'personnel.consulter'))).not.toContain('Maladie');
    expect(await types(avec(coumba, 'personnel.consulter', 'personnel.sensible'))).toContain(
      'Maladie',
    );
    expect(await types(moussa.session)).toContain('Maladie');
  });

  it('un type modifié sans le dire garde son motif confidentiel', async () => {
    await absences.updateType(avec(mariama, 'conges.parametres'), maladieId, {
      name: 'Maladie',
      deductsBalance: false,
      frequency: 'none',
      requiresDocument: true,
    });
    const { rows } = await raw(`SELECT motif_confidentiel FROM absence_types WHERE id = $1`, [
      maladieId,
    ]);
    expect(rows[0]?.motif_confidentiel).toBe(true);
  });
});

describe('un subordonné ne traite pas la demande de son chef', () => {
  it('Binta, habilitée, s’efface devant la demande d’Awa, sa N+1 : le directeur la traite', async () => {
    await habiliter(binta);
    // Mariama, N+1 d'Awa, ne rentre pas à temps : la demande passe à la DCH.
    await enConge(mariama);
    const id = await poserDu(awa, 3, 10);
    expect((await vue(id)).etapeAttendue).toBe('dch');
    expect(await appels(id)).toEqual(['dch:Mariama']);
    expect(await codeOf(() => viser(binta, id))).toBe('absence.reservee_a_la_dch');
    // Un autre membre habilité, qui ne relève pas d'Awa, la reçoit.
    await habiliter(coumba);
    await reconcilier();
    expect(await appels(id)).toEqual(['dch:Coumba']);
  });

  it('le directeur ne la confie pas à qui relève du demandeur', async () => {
    await enConge(mariama);
    const id = await poserDu(awa, 3, 10);
    expect(await codeOf(() => absences.confier(mariama.session, id, binta.employeeId))).toBe(
      'absence.confiee_au_subordonne',
    );
    await absences.confier(mariama.session, id, coumba.employeeId);
    expect(await appels(id)).toEqual(['dch:Coumba']);
  });

  it('la demande du directeur, DG absent, reste à ses membres habilités', async () => {
    await habiliter(awa);
    await enConge(dg);
    const id = await poserDu(mariama, 3, 10);
    expect(await appels(id)).toEqual(['dch:Awa']);
  });
});

describe('le justificatif, chiffré au repos', () => {
  const certificat = Buffer.from('%PDF-1.4 certificat médical de Moussa');
  const deposer = async (filename: string) =>
    (
      await absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: maladieId,
        ...periode(),
        document: { filename, contentBase64: certificat.toString('base64') },
      })
    ).id;
  const ligne = async (requestId: string) =>
    (
      await raw(
        `SELECT id, filename, data, cle_version FROM absence_documents WHERE request_id = $1`,
        [requestId],
      )
    ).rows[0] as { id: string; filename: string; data: Buffer; cle_version: number | null };

  it('la base ne garde ni le fichier ni son nom en clair ; l’application les rend', async () => {
    const id = await deposer('certificat-medical.pdf');
    const stocke = await ligne(id);
    expect(stocke.cle_version).toBe(1);
    expect(stocke.filename).not.toContain('certificat');
    expect(stocke.data.includes(Buffer.from('%PDF'))).toBe(false);
    expect(stocke.data.includes(Buffer.from('Moussa'))).toBe(false);

    const lu = await absences.document(moussa.session, id);
    expect(lu).toMatchObject({ filename: 'certificat-medical.pdf', data: certificat });
    expect((await vue(id, mariama.session)).documentName).toBe('certificat-medical.pdf');
  });

  it('recopié sur une autre demande, le chiffré ne se lit plus', async () => {
    const source = await ligne(await deposer('a.pdf'));
    const cible = await deposer('b.pdf');
    await raw(`UPDATE absence_documents SET filename = $2, data = $3 WHERE request_id = $1`, [
      cible,
      source.filename,
      source.data,
    ]);
    await expect(absences.document(moussa.session, cible)).rejects.toThrow();
  });

  it('un justificatif d’avant le chiffrement se lit, puis le migrateur le chiffre', async () => {
    const id = await deposer('ancien.pdf');
    await raw(
      `UPDATE absence_documents SET filename = 'ancien.pdf', data = $2, cle_version = NULL
        WHERE request_id = $1`,
      [id, certificat],
    );
    expect(await absences.document(moussa.session, id)).toMatchObject({
      filename: 'ancien.pdf',
      data: certificat,
    });

    const client = new Client({ connectionString: env.DATABASE_URL });
    await client.connect();
    try {
      expect(await chiffrerLesPieces(client)).toBeGreaterThanOrEqual(1);
    } finally {
      await client.end();
    }
    const stocke = await ligne(id);
    expect(stocke.cle_version).toBe(1);
    expect(stocke.data.includes(Buffer.from('%PDF'))).toBe(false);
    expect(await absences.document(moussa.session, id)).toMatchObject({
      filename: 'ancien.pdf',
      data: certificat,
    });
  });
});

describe('ce qui reste à qui a traité, et le congé d’un chef', () => {
  const PDF = Buffer.from('%PDF-1.4 certificat').toString('base64');
  const certificat = { filename: 'certificat.pdf', contentBase64: PDF };
  const jour = (n: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  async function congeValide(qui: Agent, debut: number, fin: number, type = typeId) {
    const id = randomUUID();
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date,
         days_count, status, current_level, requested_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,5,'approved',1,$7)`,
      [id, tenantId, qui.employeeId, type, jour(debut), jour(fin), qui.session.userId],
    );
    return id;
  }
  const liste = async (qui: Agent) =>
    (await absences.listRequests(qui.session, { limit: 100 } as never)).map((r) => r.id);

  it('une demande confiée, une fois traitée, ne reste pas à qui l’a traitée', async () => {
    const { id } = await absences.createRequest(moussa.session, {
      employeeId: moussa.employeeId,
      absenceTypeId: maladieId,
      ...periode(),
      document: { filename: 'certificat.pdf', contentBase64: PDF },
    });
    await viser(ousmane, id);
    await absences.confier(mariama.session, id, awa.employeeId);
    expect(await liste(awa)).toContain(id);
    expect((await absences.document(awa.session, id)).filename).toBe('certificat.pdf');
    await viser(awa, id);
    expect((await vue(id)).status).toBe('approved');
    expect(await liste(awa)).not.toContain(id);
    expect(await codeOf(() => absences.document(awa.session, id))).toBe(
      'absence.document_forbidden',
    );
  });

  it('un délégué n’annule, ne rappelle ni ne touche au justificatif du congé de son chef', async () => {
    await habiliter(binta);
    const aVenir = await congeValide(awa, 10, 14);
    const enCours = await congeValide(awa, -2, 6);
    expect((await vue(aVenir, binta.session)).gestes.annuler).toBe(false);
    expect((await vue(enCours, binta.session)).gestes.rappeler).toBe(false);
    expect(await codeOf(() => absences.cancel(binta.session, aVenir, { motif: 'x' }))).toBe(
      'absence.cancel_forbidden',
    );
    expect(
      await codeOf(() =>
        absences.rappeler(binta.session, enCours, { reprise: jour(1), motif: 'x' }),
      ),
    ).toBe('absence.rappel_reserve');
    expect(
      await codeOf(() => absences.joindreJustificatif(binta.session, aVenir, certificat)),
    ).toBe('absence.document_forbidden');
    // Le congé d'un autre agent, elle le gère.
    const autre = await congeValide(moussa, 10, 14);
    expect((await vue(autre, binta.session)).gestes.annuler).toBe(true);
    await absences.cancel(binta.session, autre, { motif: 'Audit' });
    expect((await vue(autre)).status).toBe('cancelled');
  });

  it('le motif et le certificat d’un chef restent cachés au délégué qui relève de lui', async () => {
    await raw(`UPDATE absence_types SET motif_confidentiel = true WHERE id = $1`, [maladieId]);
    try {
      await habiliter(binta);
      await habiliter(coumba);
      const { id } = await absences.createRequest(awa.session, {
        employeeId: awa.employeeId,
        absenceTypeId: maladieId,
        ...periode(),
        reason: 'Grippe',
        document: { filename: 'certificat.pdf', contentBase64: PDF },
      });
      expect(await vue(id, binta.session)).toMatchObject({
        absenceTypeName: 'Absence',
        reason: null,
        documentName: null,
      });
      expect(await codeOf(() => absences.document(binta.session, id))).toBe(
        'absence.document_forbidden',
      );
      expect(await vue(id, coumba.session)).toMatchObject({
        absenceTypeName: 'Maladie',
        reason: 'Grippe',
      });
      expect((await absences.document(coumba.session, id)).filename).toBe('certificat.pdf');
    } finally {
      await raw(`UPDATE absence_types SET motif_confidentiel = false WHERE id = $1`, [maladieId]);
    }
  });

  it('le congé du directeur du Capital Humain reste géré par les membres de sa direction', async () => {
    await habiliter(awa);
    const id = await congeValide(mariama, 10, 14);
    expect((await vue(id, awa.session)).gestes.annuler).toBe(true);
    await absences.cancel(awa.session, id, { motif: 'Mission annulée' });
    expect((await vue(id)).status).toBe('cancelled');
  });
});

describe('une absence ponctuelle', () => {
  let ponctuelleId: string;
  beforeAll(async () => {
    ponctuelleId = randomUUID();
    await raw(
      `INSERT INTO absence_types (id, tenant_id, name, allows_hours, max_days_per_request)
       VALUES ($1,$2,'Absence ponctuelle',true,3)`,
      [ponctuelleId, tenantId],
    );
  });

  /** Le lundi 1er mars 2027 : un jour ouvré, sans férié. */
  const LUNDI = '2027-03-01';
  const aLHeure = (qui: Agent, debut: string, fin: string, jour = LUNDI) =>
    absences.createRequest(qui.session, {
      employeeId: qui.employeeId,
      absenceTypeId: ponctuelleId,
      startDate: jour,
      endDate: jour,
      startTime: debut,
      endTime: fin,
    });
  const aLaJournee = (qui: Agent, debut: string, fin: string, type = ponctuelleId) =>
    absences.createRequest(qui.session, {
      employeeId: qui.employeeId,
      absenceTypeId: type,
      startDate: debut,
      endDate: fin,
    });
  async function refusDe(fn: () => Promise<unknown>) {
    try {
      await fn();
    } catch (err) {
      if (err instanceof ProblemException) return err.problem;
      throw err;
    }
    throw new Error('aucun refus');
  }

  it('à l’heure : deux rendez-vous du même jour tiennent ; un troisième qui les chevauche est refusé', async () => {
    const matin = await aLHeure(moussa, '10:00', '12:00');
    expect(matin.daysCount).toBe(0.25);
    await aLHeure(moussa, '12:00', '13:30');
    await aLHeure(moussa, '15:00', '16:00');
    const p = await refusDe(() => aLHeure(moussa, '11:00', '12:30'));
    expect(p.code).toBe('absence.overlap');
    expect(p.title).toMatch(
      /^Cette période chevauche votre demande d’absence ponctuelle le 1er mars 2027 de 10\sh à 12\sh$/,
    );
    expect(p.detail).toBeUndefined();
    const v = await vue(matin.id);
    expect([v.startTime, v.endTime, v.daysCount]).toEqual(['10:00', '12:00', 0.25]);
  });

  it('une journée posée refuse les heures de ce jour ; des heures posées refusent la journée', async () => {
    await aLaJournee(moussa, '2027-03-02', '2027-03-02');
    const p = await refusDe(() => aLHeure(moussa, '08:00', '09:00', '2027-03-02'));
    expect(p.code).toBe('absence.overlap');
    expect(p.title).toBe(
      'Cette période chevauche votre demande d’absence ponctuelle le 2 mars 2027',
    );
    await aLHeure(moussa, '14:00', '15:00', '2027-03-03');
    const q = await refusDe(() => aLaJournee(moussa, '2027-03-03', '2027-03-04', maladieId));
    expect(q.title).toMatch(
      /^Cette période chevauche votre demande d’absence ponctuelle le 3 mars 2027 de 14\sh à 15\sh$/,
    );
  });

  it('à l’heure seulement si le type le permet, et un jour ouvré', async () => {
    const annuel = await refusDe(() =>
      absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: typeId,
        startDate: LUNDI,
        endDate: LUNDI,
        startTime: '10:00',
        endTime: '12:00',
      }),
    );
    expect(annuel.code).toBe('absence.heures_refusees');
    expect(annuel.title).toBe('« Congé annuel » ne peut être demandé qu’à la journée');
    const samedi = await refusDe(() => aLHeure(moussa, '10:00', '12:00', '2027-03-06'));
    expect(samedi.code).toBe('absence.no_working_days');
    expect(samedi.title).toBe('Ce jour n’est pas un jour ouvré');
  });

  it('entre 8 h et 17 h seulement : la journée de travail', async () => {
    const tot = await refusDe(() => aLHeure(moussa, '07:30', '09:00'));
    expect(tot.code).toBe('absence.hors_horaires');
    expect(tot.title).toMatch(/^Une absence à l’heure doit être comprise entre 8\sh et 17\sh$/);
    expect(await codeOf(() => aLHeure(moussa, '16:00', '17:30'))).toBe('absence.hors_horaires');
    expect((await aLHeure(moussa, '08:00', '17:00')).daysCount).toBe(1);
  });

  it('le formulaire : les deux heures, le même jour, la fin après le début', () => {
    const base = {
      employeeId: randomUUID(),
      absenceTypeId: randomUUID(),
      startDate: LUNDI,
      endDate: LUNDI,
    };
    const valide = (v: object) => createAbsenceRequestSchema.safeParse({ ...base, ...v }).success;
    expect(valide({ startTime: '10:00', endTime: '12:00' })).toBe(true);
    expect(valide({ startTime: '10:00' })).toBe(false);
    expect(valide({ endDate: '2027-03-02', startTime: '10:00', endTime: '12:00' })).toBe(false);
    expect(valide({ startTime: '12:00', endTime: '12:00' })).toBe(false);
    expect(valide({ startTime: '9:00', endTime: '12:00' })).toBe(false);
    expect(valide({ startTime: '07:45', endTime: '09:00' })).toBe(false);
    expect(valide({ startTime: '16:00', endTime: '17:15' })).toBe(false);
    expect(valide({ startTime: '08:00', endTime: '17:00' })).toBe(true);
  });

  it('trois jours ouvrés au plus par demande : le week-end ne compte pas', async () => {
    // Du lundi au jeudi : quatre jours ouvrés.
    const p = await refusDe(() => aLaJournee(moussa, '2027-03-08', '2027-03-11'));
    expect(p.code).toBe('absence.duree_max');
    expect(p.title).toBe('« Absence ponctuelle » peut être demandé pour 3 jours ouvrés maximum');
    expect(p.detail).toBe('Cette période en compte 4.');
    // Du jeudi au lundi : trois.
    expect((await aLaJournee(moussa, '2027-03-11', '2027-03-15')).daysCount).toBe(3);
  });

  it('un N+1 absent quelques heures garde la main sur les demandes de son équipe', async () => {
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date,
                                     start_time, end_time, days_count, status)
       VALUES ($1,$2,$3,$4, CURRENT_DATE, CURRENT_DATE, '00:00', '23:59', 1, 'approved')`,
      [randomUUID(), tenantId, ousmane.employeeId, ponctuelleId],
    );
    const id = await poserDu(moussa, 2, 9);
    expect(await appels(id)).toEqual(['n1:Ousmane']);
    expect(await circuit(id)).toEqual(['n1:attendue:Ousmane TEST', 'dch:a_venir:']);
  });

  it('les avis disent le jour et les heures', async () => {
    const { id } = await aLHeure(moussa, '10:00', '12:00');
    expect(await notif('Ousmane', `conge:${id}:appel:n1`)).toMatch(
      /^Moussa TEST demande une absence ponctuelle le 1er mars 2027 de 10\sh à 12\sh$/,
    );
    await viser(ousmane, id);
    await viser(mariama, id);
    expect(await notif('Moussa', `conge:${id}:verdict`)).toMatch(
      /^Votre absence ponctuelle le 1er mars 2027 de 10\sh à 12\sh a été approuvée$/,
    );
  });

  it('validée pour plus tard dans la journée, elle s’annule encore ; commencée, plus', async () => {
    const validee = async (debut: string, fin: string) => {
      const id = randomUUID();
      await raw(
        `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date,
                                       start_time, end_time, days_count, status)
         VALUES ($1,$2,$3,$4, CURRENT_DATE, CURRENT_DATE, $5, $6, 0.01, 'approved')`,
        [id, tenantId, moussa.employeeId, ponctuelleId, debut, fin],
      );
      return id;
    };
    const tot = await validee('00:00', '00:01');
    const tard = await validee('23:58', '23:59');
    // L'horloge de Dakar (UTC) : avant 23 h 58, l'absence du soir n'a pas commencé.
    const avantLeSoir = new Date().toISOString().slice(11, 16) < '23:58';
    expect((await vue(tot, moussa.session)).gestes.annuler).toBe(false);
    expect((await vue(tard, moussa.session)).gestes.annuler).toBe(avantLeSoir);
    expect(await codeOf(() => absences.cancel(moussa.session, tot))).toBe(
      'absence.not_cancellable',
    );
    // Passées, ses heures quittent le calendrier des absences.
    const calendrier = (await absences.upcoming(admin)).map((r) => r.id);
    const passee = new Date().toISOString().slice(11, 16) >= '00:01';
    expect(calendrier.includes(tot)).toBe(!passee);
    expect(calendrier.includes(tard)).toBe(new Date().toISOString().slice(11, 16) < '23:59');
    if (avantLeSoir) {
      await absences.cancel(moussa.session, tard);
      expect((await vue(tard)).status).toBe('cancelled');
    }
  });

  it('son jour devenu férié, l’absence est annulée ; resté ouvré, elle garde ses heures', async () => {
    const { id } = await aLHeure(moussa, '10:00', '12:00', '2027-03-02');
    // Un recompte qui laisse le jour ouvré : les heures ne deviennent pas une journée.
    const recompter = absences as unknown as {
      recompterLesConges(tx: unknown, tenant: string, jours: string[]): Promise<void>;
    };
    await db.withTenant({ tenantId, userId: admin.userId }, (tx) =>
      recompter.recompterLesConges(tx, tenantId, ['2027-03-02']),
    );
    expect((await vue(id)).daysCount).toBe(0.25);
    try {
      await absences.createHoliday(admin, { year: 2027, day: '2027-03-02', label: 'Jour chômé' });
      expect((await vue(id)).status).toBe('cancelled');
      expect(await notif('Moussa', `conge:${id}:ferie`)).toMatch(
        /^Votre absence ponctuelle le 2 mars 2027 de 10\sh à 12\sh a été annulée : ce jour est férié$/,
      );
    } finally {
      await raw(`DELETE FROM holidays WHERE tenant_id = $1 AND day = '2027-03-02'`, [tenantId]);
    }
  });
});

describe('une disponibilité', () => {
  let disponibiliteId: string;
  let sabbatiqueId: string;
  beforeAll(async () => {
    disponibiliteId = randomUUID();
    sabbatiqueId = randomUUID();
    await raw(
      `INSERT INTO absence_types (id, tenant_id, name, max_years_per_request, renouvelable)
       VALUES ($1,$2,'Disponibilité',2,true), ($3,$2,'Congé sabbatique',1,false)`,
      [disponibiliteId, tenantId, sabbatiqueId],
    );
  });

  it('deux ans au plus par demande : jusqu’à la veille du même jour, deux ans plus tard', async () => {
    const demande = (fin: string) =>
      absences.createRequest(moussa.session, {
        employeeId: moussa.employeeId,
        absenceTypeId: disponibiliteId,
        startDate: '2031-03-03',
        endDate: fin,
      });
    const refus = await demande('2033-03-03').then(
      () => null,
      (err: unknown) => (err instanceof ProblemException ? err.problem : err),
    );
    expect(refus).toMatchObject({
      code: 'absence.duree_max',
      title: '« Disponibilité » peut être demandé pour 2 ans maximum',
      detail: 'Terminez la demande le 2 mars 2033 au plus tard.',
    });
    expect((await demande('2033-03-02')).daysCount).toBeGreaterThan(450);
  });

  it('renouvelable : pendant sa période, l’agent demande la suivante, d’un à deux ans', async () => {
    const id = await enConge(moussa, disponibiliteId, 60);
    expect((await vue(id, moussa.session)).gestes.renouveler).toBe(true);
    expect(await codeOf(() => absences.renouveler(moussa.session, id, { annees: 3 }))).toBe(
      'absence.duree_max',
    );
    expect(await codeOf(() => absences.renouveler(ousmane.session, id, { annees: 1 }))).toBe(
      'absence.renouvellement_le_sien',
    );
    const { id: suite } = await absences.renouveler(moussa.session, id, { annees: 2 });
    const { rows } = await raw(
      `SELECT r.start_date::text AS du, r.end_date::text AS au, r.renouvelle_id, r.status,
              (o.end_date + 1)::text AS lendemain
         FROM absence_requests r JOIN absence_requests o ON o.id = r.renouvelle_id
        WHERE r.id = $1`,
      [suite],
    );
    const lendemain = rows[0]!.lendemain as string;
    expect(rows[0]).toMatchObject({
      renouvelle_id: id,
      status: 'pending',
      du: lendemain,
      au: finDeLaDuree(lendemain, 24),
    });
    expect((await vue(suite, moussa.session)).renouvellement).toBe(true);
    // Le N+1 l'apprend comme un renouvellement.
    expect(await appels(suite)).toEqual(['n1:Ousmane']);
    expect(await notif('Ousmane', `conge:${suite}:appel:%`)).toMatch(
      /^Moussa TEST demande le renouvellement de sa disponibilité, du .+ au .+$/,
    );
    // La suite demandée, la période ne se renouvelle plus.
    expect((await vue(id, moussa.session)).gestes.renouveler).toBe(false);
    expect(await codeOf(() => absences.renouveler(moussa.session, id, { annees: 1 }))).toBe(
      'absence.overlap',
    );
  });

  it('pas avant le premier jour, ni d’un type qui ne se renouvelle pas', async () => {
    const aVenir = randomUUID();
    await raw(
      `INSERT INTO absence_requests (id, tenant_id, employee_id, absence_type_id, start_date, end_date, days_count, status)
       VALUES ($1,$2,$3,$4, CURRENT_DATE + 10, CURRENT_DATE + 40, 20, 'approved')`,
      [aVenir, tenantId, moussa.employeeId, disponibiliteId],
    );
    expect((await vue(aVenir, moussa.session)).gestes.renouveler).toBe(false);
    expect(await codeOf(() => absences.renouveler(moussa.session, aVenir, { annees: 1 }))).toBe(
      'absence.renouvellement_hors_periode',
    );
    const sabbatique = await enConge(moussa, sabbatiqueId, 5);
    expect((await vue(sabbatique, moussa.session)).gestes.renouveler).toBe(false);
    expect(await codeOf(() => absences.renouveler(moussa.session, sabbatique, { annees: 1 }))).toBe(
      'absence.pas_renouvelable',
    );
  });
});
