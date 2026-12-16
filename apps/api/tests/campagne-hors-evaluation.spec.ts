/**
 * Les agents décochés dans « Qui évalue qui » (ADR-0365) : toujours là,
 * mais absents une bonne part de l'année (disponibilité, arrêt maladie).
 *
 * Ce qui compte : tout le monde est coché d'office. Décochée, la personne
 * sort de l'évaluation de l'année : pas d'auto-évaluation, plus de place
 * dans l'équipe de son évaluateur ni dans le suivi de la DCH, personne ne la
 * choisit pour évaluer, et ses agents ne l'évaluent pas non plus comme N+2
 * ni comme tête de leur direction. Sa fiche reste telle quelle, et revient
 * quand la case est recochée. Une fiche transmise à la DCH ne se décoche pas. Seule
 * l'administration coche et décoche.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { autoEvaluationVide, type SessionUser } from '@teranga/contracts';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { directeurDeLaDirection } from '../src/modules/campagne/directeur';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const ANNEE = Number(jour(0).slice(0, 4));

type Nom = 'dg' | 'awa' | 'mariama' | 'moussa' | 'fatou' | 'binta' | 'lamine';
const NOMS: Nom[] = ['dg', 'awa', 'mariama', 'moussa', 'fatou', 'binta', 'lamine'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const unites = {
  generale: randomUUID(),
  dch: randomUUID(),
  etudes: randomUUID(),
  dfc: randomUUID(),
};
const ADMIN = randomUUID();

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;

/** La DCH qui suit les évaluations, avec l'habilitation « Tableau de bord ». */
const pilotage = () => ({ ...session('awa'), capacites: ['pilotage'] }) as SessionUser;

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
    [comptes[qui], `hors-${qui}-${comptes[qui]}@test.local`, prenom, nom],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,$5)`,
    [personId, tenantId, comptes[qui], prenom, nom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                            manager_employee_id)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5)`,
    [agents[qui], tenantId, personId, `HORS-${qui.toUpperCase()}`, n1 ? agents[n1] : null],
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

/** Coche ou décoche, comme la case de « Qui évalue qui ». */
const cocher = (qui: Nom, evalue: boolean) =>
  campagne.fixerLaParticipation(session('admin'), agents[qui], evalue);

/** L'agent, sur la page de l'administration. */
async function ligne(qui: Nom) {
  const v = await campagne.administration(session('admin'));
  return v.agents.find((a) => a.employeeId === agents[qui])!;
}

/** Les agents de « Mon équipe ». */
const equipe = async (qui: Nom) =>
  (await campagne.accueil(session(qui))).equipe.map((a) => a.employeeId);

/** Les agents du suivi de la DCH. */
const suivi = async () => (await campagne.suiviDeLaDCH(pilotage())).fiches.map((a) => a.employeeId);

/** La personne que l'agent évalue dans son auto-évaluation : la tête de sa direction. */
const teteDeLaDirection = (qui: Nom) =>
  db.withTenant({ tenantId }, (tx) => directeurDeLaDirection(tx, agents[qui], ANNEE));

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  campagne = new CampagneService(db);

  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Hors évaluation',$2)`, [
    tenantId,
    `hors-evaluation-${tenantId.slice(0, 8)}`,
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
  await unite(unites.etudes, 'department', 'Département Études', unites.dch, null);
  await unite(unites.dfc, 'direction', 'Direction Financière et Comptable', unites.generale, 'DFC');

  await agent('dg', 'Cheikh', 'Mbaye', null, unites.generale, 'Direction générale', true);
  await agent('awa', 'Awa', 'Diop', 'dg', unites.dch, 'Responsable de la direction', true);
  await agent(
    'mariama',
    'Mariama',
    'Cissé',
    'awa',
    unites.etudes,
    'Responsable du département',
    true,
  );
  await agent('moussa', 'Moussa', 'Sarr', 'mariama', unites.etudes, 'Analyste');
  await agent('fatou', 'Fatou', 'Sall', 'mariama', unites.etudes, 'Secrétaire');
  await agent('binta', 'Binta', 'Kane', 'mariama', unites.etudes, 'Chargée d’études');
  await agent('lamine', 'Lamine', 'Ba', 'dg', unites.dfc, 'Responsable des finances', true);

  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `hors-admin-${ADMIN}@test.local`],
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

describe('« Qui évalue qui », une liste cochable (ADR-0365)', () => {
  it('tout le monde est coché d’office, le DG mis à part', async () => {
    const v = await campagne.administration(session('admin'));
    expect(v.agents.map((a) => a.employeeId).sort()).toEqual(
      NOMS.filter((n) => n !== 'dg')
        .map((n) => agents[n])
        .sort(),
    );
    expect(v.agents.every((a) => a.evalue && !a.evaluateurDecoche)).toBe(true);
  });

  it('décochée, la personne sort de l’évaluation ; recochée, sa fiche revient telle quelle', async () => {
    await campagne.enregistrerMonAuto(session('moussa'), autoEvaluationVide());
    expect(await equipe('mariama')).toContain(agents.moussa);
    expect(await suivi()).toContain(agents.moussa);

    const v = await cocher('moussa', false);
    const decoche = v.agents.find((a) => a.employeeId === agents.moussa)!;
    expect(decoche).toMatchObject({ evalue: false, avancement: 'auto_commencee' });
    expect(await equipe('mariama')).not.toContain(agents.moussa);
    expect(await suivi()).not.toContain(agents.moussa);
    expect((await campagne.accueil(session('moussa'))).moi?.auto).toBeNull();
    await expect(
      campagne.enregistrerMonAuto(session('moussa'), autoEvaluationVide()),
    ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.sans_auto_evaluation' } });
    // Décocher deux fois ne change rien.
    expect((await cocher('moussa', false)).agents).toEqual(v.agents);

    await cocher('moussa', true);
    expect(await ligne('moussa')).toMatchObject({ evalue: true, avancement: 'auto_commencee' });
    expect(await equipe('mariama')).toContain(agents.moussa);
    expect((await campagne.accueil(session('moussa'))).moi?.auto?.etat).toBe('en_cours');
  });

  it('l’évaluateur décoché est « À remplacer », et personne ne le choisit', async () => {
    await cocher('mariama', false);
    expect(await ligne('fatou')).toMatchObject({ evalue: true, evaluateurDecoche: true });
    expect((await campagne.accueil(session('fatou'))).moi?.evaluateur).toBeNull();
    await expect(
      campagne.choisirLEvaluateur(session('admin'), agents.binta, agents.mariama),
    ).rejects.toMatchObject({ problem: { status: 422, code: 'campagne.evaluateur_non_evalue' } });

    // Une autre personne prend la fiche : plus rien à remplacer.
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.awa);
    expect(await ligne('fatou')).toMatchObject({ evaluateurDecoche: false });
    expect(await equipe('awa')).toContain(agents.fatou);

    await cocher('mariama', true);
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, null);
    expect(await ligne('fatou')).toMatchObject({ evaluateurDecoche: false, choisi: null });
  });

  it('le N+2 décoché ne reçoit pas la fiche, la tête de la direction décochée n’est pas évaluée', async () => {
    expect((await campagne.agentDeLEquipe(session('mariama'), agents.binta)).n2?.nom).toBe('DIOP');
    expect((await teteDeLaDirection('binta'))?.id).toBe(agents.awa);

    await cocher('awa', false);
    expect((await campagne.agentDeLEquipe(session('mariama'), agents.binta)).n2).toBeNull();
    expect(await teteDeLaDirection('binta')).toBeNull();

    await cocher('awa', true);
    expect((await campagne.agentDeLEquipe(session('mariama'), agents.binta)).n2?.nom).toBe('DIOP');
  });

  it('une fiche transmise à la DCH ne se décoche pas', async () => {
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, transmise_dch_le,
                                     transmise_dch_par)
       VALUES ($1,$2,$3,$4, now(), $5)`,
      [randomUUID(), tenantId, agents.lamine, ANNEE, agents.dg],
    );
    await expect(cocher('lamine', false)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_transmise' },
    });
    expect(await ligne('lamine')).toMatchObject({ evalue: true, transmise: true });
  });

  it('seule l’administration coche et décoche, parmi les agents de la campagne', async () => {
    await expect(
      campagne.fixerLaParticipation(session('mariama'), agents.moussa, false),
    ).rejects.toMatchObject({ problem: { status: 403 } });
    // Le DG n'est pas dans la campagne : rien à décocher.
    await expect(cocher('dg', false)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_introuvable' },
    });
    expect((await ligne('moussa')).evalue).toBe(true);
  });

  it('le journal d’audit garde qui a décoché qui', async () => {
    await cocher('binta', false);
    await cocher('binta', true);
    const { rows } = await raw(
      `SELECT action, actor_user_id AS qui FROM audit_log
        WHERE tenant_id = $1 AND table_name = 'agents_non_evalues'
          AND (new_data ->> 'employee_id' = $2 OR old_data ->> 'employee_id' = $2)
        ORDER BY occurred_at`,
      [tenantId, agents.binta],
    );
    expect(rows).toEqual([
      { action: 'INSERT', qui: ADMIN },
      { action: 'DELETE', qui: ADMIN },
    ]);
  });
});
