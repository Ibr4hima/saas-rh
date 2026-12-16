/**
 * « Définir comme N+1 » dans le choix de l'évaluateur de la campagne
 * (ADR-0310, ADR-0364).
 *
 * Ce qui compte : coché, l'évaluateur devient le N+1 de l'organigramme et
 * l'agent passe dans son unité, librement. Dans la même unité, ou dans une
 * unité qui relève déjà d'office de ce N+1, le N+1 change et l'affectation
 * reste ; ailleurs, c'est une mutation du jour, que l'historique garde. Le
 * N+1 déjà en place range aussi l'agent dans son unité. Les règles de la fiche agent ne s'appliquent pas : le
 * responsable d'une unité reste à sa tête, un agent qui encadre une équipe
 * change d'unité. Seule une boucle est refusée, et rien ne s'écrit alors.
 * Sans la case, l'organigramme ne bouge pas. Dans tous les cas, l'agent
 * quitte aussitôt « Mon équipe » de l'évaluateur d'avant pour celle de
 * l'évaluateur choisi.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { choixDeLEvaluateurSchema, type SessionUser } from '@teranga/contracts';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { placementSousLeN1, type PlanDesUnites } from '../src/modules/campagne/organigramme';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const AUJOURD_HUI = jour(0);
const ANNEE = Number(AUJOURD_HUI.slice(0, 4));

type Nom =
  'dg' | 'awa' | 'mariama' | 'moussa' | 'fatou' | 'ousmane' | 'lamine' | 'ibou' | 'aminata';
const NOMS: Nom[] = [
  'dg',
  'awa',
  'mariama',
  'moussa',
  'fatou',
  'ousmane',
  'lamine',
  'ibou',
  'aminata',
];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const unites = {
  generale: randomUUID(),
  dch: randomUUID(),
  developpement: randomUUID(),
  administration: randomUUID(),
  dfc: randomUUID(),
  comptabilite: randomUUID(),
};
const ADMIN = randomUUID();

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function agent(
  qui: Nom,
  prenom: string,
  nom: string,
  n1: Nom | null,
  unite: string,
  poste: string,
  responsable = false,
) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `orga-${qui}-${comptes[qui]}@test.local`, prenom, nom],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,$5)`,
    [personId, tenantId, comptes[qui], prenom, nom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                            manager_employee_id)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5)`,
    [agents[qui], tenantId, personId, `ORGA-${qui.toUpperCase()}`, n1 ? agents[n1] : null],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title,
                              responsable, validity)
     VALUES ($1,$2,$3,$4,$5,$6,daterange('2020-01-01'::date, NULL))`,
    [randomUUID(), tenantId, agents[qui], unite, poste, responsable],
  );
  if (responsable) {
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents[qui], unite]);
  }
}

/** L'agent, sur la page de l'administration. */
async function ligne(qui: Nom) {
  const v = await campagne.administration(session('admin'));
  return v.agents.find((a) => a.employeeId === agents[qui])!;
}

/** Son N+1 dans l'organigramme, et ses affectations : unité, poste, du, au. */
async function dossier(qui: Nom) {
  const { rows: n1 } = await raw(`SELECT manager_employee_id AS n1 FROM employees WHERE id = $1`, [
    agents[qui],
  ]);
  const { rows: affectations } = await raw(
    `SELECT org_unit_id AS unite, position_title AS poste,
            lower(validity)::text AS du, upper(validity)::text AS au
       FROM assignments WHERE employee_id = $1 ORDER BY lower(validity)`,
    [agents[qui]],
  );
  return { n1: (n1[0] as { n1: string | null }).n1, affectations };
}

/** Les agents de « Mon équipe ». */
const equipe = async (qui: Nom) =>
  (await campagne.accueil(session(qui))).equipe.map((a) => a.employeeId);

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  campagne = new CampagneService(db);

  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Organigramme',$2)`, [
    tenantId,
    `organigramme-${tenantId.slice(0, 8)}`,
  ]);
  const unite = (
    id: string,
    type: string,
    nom: string,
    parent: string | null,
    abrege: string | null,
  ) =>
    raw(
      `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, tenantId, type, nom, parent, abrege],
    );
  await unite(unites.generale, 'direction', 'Direction Générale', null, 'DG');
  await unite(unites.dch, 'direction', 'Direction du Capital Humain', unites.generale, 'DCH');
  await unite(
    unites.developpement,
    'department',
    'Département Développement du personnel',
    unites.dch,
    null,
  );
  await unite(
    unites.administration,
    'service',
    'Service Administration du personnel',
    unites.developpement,
    null,
  );
  await unite(unites.dfc, 'direction', 'Direction Financière et Comptable', unites.generale, 'DFC');
  await unite(unites.comptabilite, 'service', 'Service Comptabilité', unites.dfc, null);

  await agent('dg', 'Cheikh', 'Mbaye', null, unites.generale, 'Direction générale', true);
  await agent('awa', 'Awa', 'Diop', 'dg', unites.dch, 'Responsable de la direction', true);
  await agent(
    'mariama',
    'Mariama',
    'Cissé',
    'awa',
    unites.developpement,
    'Responsable du département',
    true,
  );
  await agent('moussa', 'Moussa', 'Sarr', 'mariama', unites.administration, 'Gestionnaire');
  await agent('fatou', 'Fatou', 'Sall', 'mariama', unites.administration, 'Secrétaire');
  await agent('ousmane', 'Ousmane', 'Fall', 'mariama', unites.administration, 'Analyste');
  await agent('lamine', 'Lamine', 'Ba', 'dg', unites.dfc, 'Responsable des finances', true);
  await agent(
    'ibou',
    'Ibou',
    'Ndiaye',
    'lamine',
    unites.comptabilite,
    'Responsable de la comptabilité',
  );
  await agent('aminata', 'Aminata', 'Ndour', 'ibou', unites.comptabilite, 'Comptable');

  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `orga-admin-${ADMIN}@test.local`],
  );
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('l’évaluateur de la campagne, et l’organigramme (ADR-0310)', () => {
  it('sans la case, l’évaluateur change et l’organigramme ne bouge pas', async () => {
    expect(await equipe('mariama')).toContain(agents.fatou);
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.moussa);
    // L'agent quitte aussitôt l'équipe de l'évaluateur d'avant pour celle de l'évaluateur choisi.
    expect(await equipe('moussa')).toContain(agents.fatou);
    expect(await equipe('mariama')).not.toContain(agents.fatou);
    const fatou = await ligne('fatou');
    expect([fatou.organigramme?.nom, fatou.choisi?.nom]).toEqual(['CISSÉ', 'SARR']);
    expect((await dossier('fatou')).n1).toBe(agents.mariama);
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, null);
    expect(await equipe('mariama')).toContain(agents.fatou);
  });

  it('dans la même unité, la case change seulement le N+1', async () => {
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.moussa, true);
    const fatou = await ligne('fatou');
    // Le N+1 est désormais l'évaluateur : la fiche suit l'organigramme.
    expect([fatou.organigramme?.nom, fatou.choisi, fatou.direction]).toEqual(['SARR', null, 'DCH']);
    const d = await dossier('fatou');
    expect(d.n1).toBe(agents.moussa);
    expect(d.affectations).toEqual([
      { unite: unites.administration, poste: 'Secrétaire', du: '2020-01-01', au: null },
    ]);
    expect(await equipe('moussa')).toContain(agents.fatou);
    expect(await equipe('mariama')).not.toContain(agents.fatou);
  });

  it('sous la tête de la direction, l’agent d’un service rejoint la direction (ADR-0364)', async () => {
    // Fatou Sall est au service du personnel, que le département de Mariama
    // Cissé coiffe : sous Awa Diop, son unité ne relève pas d'office de la
    // personne choisie, et Fatou Sall passe à la direction.
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.awa, true);
    const d = await dossier('fatou');
    expect(d.n1).toBe(agents.awa);
    expect(d.affectations).toEqual([
      { unite: unites.administration, poste: 'Secrétaire', du: '2020-01-01', au: AUJOURD_HUI },
      { unite: unites.dch, poste: 'Secrétaire', du: AUJOURD_HUI, au: null },
    ]);
    expect((await ligne('fatou')).unite).toEqual({
      nom: 'Direction du Capital Humain',
      type: 'direction',
      sigle: 'DCH',
    });
    // Déjà son N+1, et déjà dans son unité : la case ne change rien.
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.awa, true);
    expect(await dossier('fatou')).toEqual(d);
    expect(await equipe('awa')).toContain(agents.fatou);
    expect(await equipe('moussa')).not.toContain(agents.fatou);
  });

  it('ailleurs, l’agent passe dans l’unité de son N+1 : une mutation du jour', async () => {
    await campagne.choisirLEvaluateur(session('admin'), agents.ousmane, agents.ibou, true);
    const ousmane = await ligne('ousmane');
    expect([ousmane.organigramme?.nom, ousmane.choisi, ousmane.direction]).toEqual([
      'NDIAYE',
      null,
      'DFC',
    ]);
    const d = await dossier('ousmane');
    expect(d.n1).toBe(agents.ibou);
    // L'ancienne affectation se clôt ; l'historique la garde. Le poste suit l'agent.
    expect(d.affectations).toEqual([
      { unite: unites.administration, poste: 'Analyste', du: '2020-01-01', au: AUJOURD_HUI },
      { unite: unites.comptabilite, poste: 'Analyste', du: AUJOURD_HUI, au: null },
    ]);
    expect(await equipe('ibou')).toContain(agents.ousmane);
    expect(await equipe('mariama')).not.toContain(agents.ousmane);
  });

  it('une affectation qui commence aujourd’hui change simplement d’unité', async () => {
    // Ousmane Fall a rejoint la comptabilité aujourd'hui ; Moussa Sarr est au service du personnel.
    await campagne.choisirLEvaluateur(session('admin'), agents.ousmane, agents.moussa, true);
    const d = await dossier('ousmane');
    expect(d.n1).toBe(agents.moussa);
    expect(d.affectations).toEqual([
      { unite: unites.administration, poste: 'Analyste', du: '2020-01-01', au: AUJOURD_HUI },
      { unite: unites.administration, poste: 'Analyste', du: AUJOURD_HUI, au: null },
    ]);
  });

  it('le responsable d’une unité reste à sa tête : le N+1 change, l’unité reste', async () => {
    await campagne.choisirLEvaluateur(session('admin'), agents.mariama, agents.lamine, true);
    const d = await dossier('mariama');
    expect(d.n1).toBe(agents.lamine);
    expect(d.affectations).toEqual([
      {
        unite: unites.developpement,
        poste: 'Responsable du département',
        du: '2020-01-01',
        au: null,
      },
    ]);
    const { rows } = await raw(`SELECT manager_employee_id AS tete FROM org_units WHERE id = $1`, [
      unites.developpement,
    ]);
    expect(rows).toEqual([{ tete: agents.mariama }]);
    expect(await equipe('lamine')).toContain(agents.mariama);
  });

  it('un agent qui encadre une équipe change d’unité, librement, et garde son équipe', async () => {
    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, agents.moussa, true);
    const d = await dossier('ibou');
    expect(d.n1).toBe(agents.moussa);
    expect(d.affectations).toEqual([
      {
        unite: unites.comptabilite,
        poste: 'Responsable de la comptabilité',
        du: '2020-01-01',
        au: AUJOURD_HUI,
      },
      {
        unite: unites.administration,
        poste: 'Responsable de la comptabilité',
        du: AUJOURD_HUI,
        au: null,
      },
    ]);
    expect((await ligne('ibou')).direction).toBe('DCH');
    // Son équipe ne bouge pas.
    expect((await dossier('aminata')).n1).toBe(agents.ibou);
  });

  it('une boucle est refusée : personne ne devient le N+2 de sa propre fiche', async () => {
    // Ibou Ndiaye relève désormais de Moussa Sarr.
    const avant = await dossier('moussa');
    await expect(
      campagne.choisirLEvaluateur(session('admin'), agents.moussa, agents.ibou, true),
    ).rejects.toMatchObject({
      problem: {
        status: 422,
        code: 'campagne.n1_boucle',
        title: 'Ibou NDIAYE relève déjà de Moussa SARR',
        detail: 'Changez d’abord le N+1 de Ibou NDIAYE.',
      },
    });
    expect(await dossier('moussa')).toEqual(avant);
    expect((await ligne('moussa')).choisi).toBeNull();
  });

  it('sans affectation, l’agent en reçoit une dans l’unité de son N+1', async () => {
    await raw(`DELETE FROM assignments WHERE employee_id = $1`, [agents.fatou]);
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.lamine, true);
    const d = await dossier('fatou');
    expect(d.n1).toBe(agents.lamine);
    expect(d.affectations).toEqual([{ unite: unites.dfc, poste: '', du: AUJOURD_HUI, au: null }]);
    expect((await ligne('fatou')).direction).toBe('DFC');
  });

  it('dans une unité qui relève d’office du N+1, l’agent y reste (ADR-0364)', async () => {
    // Ibou Ndiaye est au service du personnel, sans chef : le département de
    // Mariama Cissé le coiffe.
    expect((await ligne('ibou')).unite?.nom).toBe('Service Administration du personnel');
    const avant = (await dossier('ibou')).affectations;
    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, agents.mariama, true);
    const d = await dossier('ibou');
    expect(d.n1).toBe(agents.mariama);
    expect(d.affectations).toEqual(avant);
    expect((await ligne('ibou')).uniteDuN1).toBeNull();
  });

  it('le N+1 déjà en place range l’agent dans son unité quand le service a son chef', async () => {
    // Le service du personnel prend un chef : Ibou Ndiaye n'y relève plus
    // d'office de Mariama Cissé, son N+1, qui dirige le département.
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
      agents.moussa,
      unites.administration,
    ]);
    expect((await ligne('ibou')).uniteDuN1).toEqual({
      nom: 'Département Développement du personnel',
      type: 'department',
      sigle: null,
    });
    expect(
      await campagne.placementSousLeN1(session('admin'), agents.ibou, agents.mariama),
    ).toMatchObject({ rejoint: { nom: 'Département Développement du personnel' }, reste: null });
    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, agents.mariama, true);
    const d = await dossier('ibou');
    expect(d.n1).toBe(agents.mariama);
    // L'affectation commencée aujourd'hui change simplement d'unité.
    expect(d.affectations.at(-1)).toEqual({
      unite: unites.developpement,
      poste: 'Responsable de la comptabilité',
      du: AUJOURD_HUI,
      au: null,
    });
    const ibou = await ligne('ibou');
    expect([ibou.unite?.nom, ibou.uniteDuN1, ibou.choisi]).toEqual([
      'Département Développement du personnel',
      null,
      null,
    ]);
  });

  it('l’aperçu dit ce que la case ferait, sans rien écrire', async () => {
    const avant = await dossier('ibou');
    expect(await campagne.placementSousLeN1(session('admin'), agents.ibou, agents.lamine)).toEqual({
      rejoint: { nom: 'Direction Financière et Comptable', type: 'direction', sigle: 'DFC' },
      reste: null,
      unite: { nom: 'Département Développement du personnel', type: 'department', sigle: null },
    });
    expect(await dossier('ibou')).toEqual(avant);
    expect(
      await campagne.placementSousLeN1(session('admin'), agents.mariama, agents.awa),
    ).toMatchObject({ rejoint: null, reste: 'tete', unite: { type: 'department' } });
    expect(
      await campagne.placementSousLeN1(session('admin'), agents.ibou, agents.mariama),
    ).toMatchObject({ rejoint: null, reste: 'meme_unite' });
    // Réservé à l'administration.
    await expect(
      campagne.placementSousLeN1(session('moussa'), agents.ibou, agents.lamine),
    ).rejects.toMatchObject({ problem: { status: 403 } });
  });

  it('la case demande un évaluateur', () => {
    expect(
      choixDeLEvaluateurSchema.safeParse({ evaluateurEmployeeId: null, definirCommeN1: true })
        .success,
    ).toBe(false);
    expect(
      choixDeLEvaluateurSchema.safeParse({ evaluateurEmployeeId: agents.moussa }).success,
    ).toBe(true);
  });
});

describe('la place de l’agent sous son N+1 (ADR-0364)', () => {
  // La direction D, son département DEP et deux services : S1 sans chef,
  // S2 avec son chef ; le projet P n'a qu'une personne qui en assure l'intérim.
  const unite = (
    id: string,
    parent: string | null,
    type: 'direction' | 'department' | 'service' | 'project',
    tete: string | null,
  ) => [id, { id, parent, nom: id, type, sigle: null, tete }] as const;
  const plan: PlanDesUnites = {
    unites: new Map([
      unite('D', null, 'direction', 'tete-d'),
      unite('DEP', 'D', 'department', 'chef-dep'),
      unite('S1', 'DEP', 'service', null),
      unite('S2', 'DEP', 'service', 'chef-s2'),
      unite('P', 'D', 'project', 'interim-p'),
    ]),
    dirigees: new Map([
      ['tete-d', 'D'],
      ['chef-dep', 'DEP'],
      ['chef-s2', 'S2'],
    ]),
  };
  const place = (agentId: string, mienne: string | null, n1Id: string, sienne: string | null) => {
    const r = placementSousLeN1(plan, {
      agentId,
      uniteDeLAgent: mienne,
      n1Id,
      uniteDuN1: sienne,
    });
    return r.rejoint ? `rejoint ${r.rejoint.nom}` : r.reste;
  };

  it('rejoint l’unité de son N+1, sauf dans quatre cas', () => {
    // La tête d'une unité y reste.
    expect(place('chef-s2', 'S2', 'tete-d', 'D')).toBe('tete');
    // Un N+1 sans unité ne déplace personne.
    expect(place('agent', 'S1', 'quelqu-un', null)).toBe('sans_unite');
    // Déjà dans l'unité de son N+1.
    expect(place('agent', 'DEP', 'collegue', 'DEP')).toBe('meme_unite');
    // Un service sans chef relève d'office du chef du département.
    expect(place('agent', 'S1', 'chef-dep', 'DEP')).toBe('releve');
    // Un projet relève de qui en assure l'intérim, quelle que soit l'unité de cette personne.
    expect(place('agent', 'P', 'interim-p', 'S2')).toBe('releve');
    // Le service a son chef : sous le chef du département, l'agent le rejoint.
    expect(place('agent', 'S2', 'chef-dep', 'DEP')).toBe('rejoint DEP');
    // Sous la tête de la direction, l'agent du département passe à la direction.
    expect(place('agent', 'DEP', 'tete-d', 'D')).toBe('rejoint D');
    // Sous un collègue d'un service, l'agent rejoint ce service.
    expect(place('agent', 'DEP', 'collegue', 'S1')).toBe('rejoint S1');
    // Sans unité, l'agent prend celle de son N+1.
    expect(place('agent', null, 'chef-s2', 'S2')).toBe('rejoint S2');
  });
});
