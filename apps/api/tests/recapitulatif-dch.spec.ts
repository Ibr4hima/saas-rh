/**
 * Le récapitulatif quotidien de la DCH (ADR-0300).
 *
 * Ce qui compte : du lundi au vendredi, à 16 h, la DCH qui suit les
 * évaluations apprend combien de fiches lui ont été transmises depuis la
 * veille à 16 h (le vendredi pour le lundi) ; une fiche transmise après
 * 16 h compte le jour ouvré suivant ; rien le week-end, rien avant 16 h,
 * rien sans fiche ; une seule fois par jour ; une journée sans passage ne
 * fait perdre aucune fiche.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EncryptionService } from '../src/common/encryption.service';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { recapitulerPourLaDCH } from '../src/modules/campagne/recapitulatif-dch';
import { ExpediteurCourriels } from '../src/modules/courriels/expediteur';
import type { Courriel, Transport } from '../src/modules/courriels/transports';

const env = loadEnv();
const tenantId = randomUUID();
const PORTAIL = 'http://localhost:3002';
const ANNEE = 2026;

type Nom = 'dg' | 'aminata' | 'fatou' | 'ibou' | 'awa' | 'moussa' | 'ousmane' | 'lamine';
const NOMS: Nom[] = ['dg', 'aminata', 'fatou', 'ibou', 'awa', 'moussa', 'ousmane', 'lamine'];
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const adresse = (qui: Nom) => `${qui}@recap.test`;

/** Un transport qui garde ce qu'on lui confie. */
class TransportDeTest implements Transport {
  readonly nom = 'test';
  envoyes: Courriel[] = [];
  async envoyer(c: Courriel): Promise<void> {
    this.envoyes.push(c);
  }
}

let ownerPool: Pool;
let db: TenantDb;
let transport: TransportDeTest;
let expediteur: ExpediteurCourriels;
const enc = new EncryptionService();

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

/** Le récapitulatif à cet instant (UTC, l'heure de Dakar), puis ce qui est parti. */
async function recapituler(
  instant: string,
): Promise<{ fiches: number | null; envoyes: Courriel[] }> {
  transport.envoyes = [];
  const fiches = await db.withTenant({ tenantId }, (tx) =>
    recapitulerPourLaDCH(tx, tenantId, expediteur, new Date(instant)),
  );
  await expediteur.envoyerCeQuiAttend();
  return { fiches, envoyes: transport.envoyes };
}

/** La fiche d'un agent, transmise à la DCH à cet instant. */
const transmise = (qui: Nom, instant: string) =>
  raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, transmise_dch_le)
     VALUES ($1,$2,$3,$4,$5)`,
    [randomUUID(), tenantId, agents[qui], ANNEE, instant],
  );

async function agent(qui: Nom, prenom: string, nom: string, unite: string) {
  const personId = randomUUID();
  await raw(`INSERT INTO persons (id, tenant_id, given_name, family_name) VALUES ($1,$2,$3,$4)`, [
    personId,
    tenantId,
    prenom,
    nom,
  ]);
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status, work_email)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5)`,
    [agents[qui], tenantId, personId, `RD-${qui.toUpperCase()}`, adresse(qui)],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
     VALUES ($1,$2,$3,$4,'Agent',daterange('2020-01-01'::date, NULL))`,
    [randomUUID(), tenantId, agents[qui], unite],
  );
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'APIX',$2)`, [
    tenantId,
    `recapitulatif-${tenantId.slice(0, 8)}`,
  ]);
  const [generale, dch, etudes] = [randomUUID(), randomUUID(), randomUUID()];
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name, direction_du_personnel)
     VALUES ($1,$2,'direction','Direction Générale',NULL,'DG',false),
            ($3,$2,'direction','Direction du Capital Humain',$1,'DCH',true),
            ($4,$2,'direction','Direction des Études',$1,'DE',false)`,
    [generale, tenantId, dch, etudes],
  );
  await agent('dg', 'Cheikh', 'Mbaye', generale);
  await agent('aminata', 'Aminata', 'Ndour', dch);
  await agent('fatou', 'Fatou', 'Sall', dch);
  await agent('ibou', 'Ibou', 'Ndiaye', dch);
  await agent('awa', 'Awa', 'Diop', etudes);
  await agent('moussa', 'Moussa', 'Sarr', etudes);
  await agent('ousmane', 'Ousmane', 'Fall', etudes);
  await agent('lamine', 'Lamine', 'Ba', etudes);
  for (const [unite, responsable] of [
    [generale, agents.dg],
    [dch, agents.aminata],
    [etudes, agents.awa],
  ] as const) {
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [responsable, unite]);
  }
  // Fatou Sall suit les évaluations ; Ibou Ndiaye, à la DCH aussi, ne les suit pas.
  await raw(
    `INSERT INTO habilitations (id, tenant_id, capacite, employee_id, accordee_par_employee_id)
     VALUES ($1,$2,'pilotage',$3,$4), ($5,$2,'conges.soldes',$6,$4)`,
    [randomUUID(), tenantId, agents.fatou, agents.aminata, randomUUID(), agents.ibou],
  );
});

beforeEach(() => {
  transport = new TransportDeTest();
  expediteur = new ExpediteurCourriels(
    db,
    enc,
    transport,
    'Capital Humain <rh@apix.test>',
    PORTAIL,
    async () => null,
  );
});

afterEach(async () => {
  await expediteur.onModuleDestroy();
});

afterAll(async () => {
  // Rien ne reste en file : l'expéditeur d'un autre fichier l'enverrait.
  await raw(
    `UPDATE outbound_emails SET status = 'cancelled', body_encrypted = NULL
      WHERE tenant_id = $1 AND status = 'pending'`,
    [tenantId],
  );
  await ownerPool?.end();
  await db?.pool.end();
});

describe('le récapitulatif de la DCH (ADR-0300)', () => {
  it('sans fiche d’évaluation, pas de campagne : rien ne s’inscrit (ADR-0308)', async () => {
    expect(await recapituler('2026-12-07T16:00:00Z')).toEqual({ fiches: null, envoyes: [] });
    const { rows } = await raw(
      `SELECT count(*)::int AS n FROM recapitulatifs_dch WHERE tenant_id = $1`,
      [tenantId],
    );
    expect(rows[0].n).toBe(0);
  });

  it('rien le week-end, ni avant 16 h', async () => {
    await transmise('moussa', '2026-12-08T17:00:00Z');
    await transmise('ousmane', '2026-12-09T10:00:00Z');
    expect(await recapituler('2026-12-12T17:00:00Z')).toEqual({ fiches: null, envoyes: [] });
    expect(await recapituler('2026-12-09T15:59:00Z')).toEqual({ fiches: null, envoyes: [] });
    const { rows } = await raw(
      `SELECT count(*)::int AS n FROM recapitulatifs_dch WHERE tenant_id = $1`,
      [tenantId],
    );
    expect(rows[0].n).toBe(0);
  });

  it('à 16 h, les fiches depuis la veille 16 h, à qui suit les évaluations, une fois', async () => {
    const { fiches, envoyes } = await recapituler('2026-12-09T16:05:00Z');
    expect(fiches).toBe(2);
    // La directrice de la DCH et Fatou Sall ; ni Ibou Ndiaye, ni le reste du personnel.
    expect(envoyes.map((c) => c.to).sort()).toEqual([adresse('aminata'), adresse('fatou')]);
    const [c] = envoyes;
    expect(c!.subject).toBe('2 fiches d’évaluation transmises aujourd’hui');
    expect(c!.text).toContain(
      'Aujourd’hui, 2 fiches d’évaluation ont été transmises à la DCH. Depuis le début de la campagne, 2 fiches sur 7 ont été transmises.',
    );
    expect(c!.text).toContain(`Voir le suivi des évaluations : ${PORTAIL}/evaluation-annuelle/dch`);
    expect(c!.html).toContain(`Évaluation annuelle ${ANNEE}`);
    // Les passages suivants de la journée ne refont rien.
    expect(await recapituler('2026-12-09T16:06:00Z')).toEqual({ fiches: null, envoyes: [] });
    expect(await recapituler('2026-12-09T23:59:00Z')).toEqual({ fiches: null, envoyes: [] });
  });

  it('une fiche transmise après 16 h compte le lendemain', async () => {
    await transmise('lamine', '2026-12-09T16:30:00Z');
    const { fiches, envoyes } = await recapituler('2026-12-10T16:00:00Z');
    expect(fiches).toBe(1);
    expect(envoyes[0]!.subject).toBe('1 fiche d’évaluation transmise aujourd’hui');
    expect(envoyes[0]!.text).toContain(
      'Aujourd’hui, 1 fiche d’évaluation a été transmise à la DCH. Depuis le début de la campagne, 3 fiches sur 7 ont été transmises.',
    );
  });

  it('aucune fiche, aucun courriel ; le lundi reprend le vendredi soir et le week-end', async () => {
    expect(await recapituler('2026-12-11T16:00:00Z')).toEqual({ fiches: 0, envoyes: [] });
    await transmise('awa', '2026-12-12T11:00:00Z');
    const { fiches, envoyes } = await recapituler('2026-12-14T16:01:00Z');
    expect(fiches).toBe(1);
    expect(envoyes).toHaveLength(2);
  });

  it('un jour sans passage ne fait rien perdre, et la dernière fiche le dit', async () => {
    // Mardi, l'API ne passe pas : les fiches du jour comptent mercredi.
    for (const qui of ['aminata', 'fatou', 'ibou'] as const) {
      await transmise(qui, '2026-12-15T09:00:00Z');
    }
    const { fiches, envoyes } = await recapituler('2026-12-16T16:00:00Z');
    expect(fiches).toBe(3);
    expect(envoyes[0]!.text).toContain(
      'Aujourd’hui, 3 fiches d’évaluation ont été transmises à la DCH. Toutes les fiches de la campagne ont maintenant été transmises.',
    );
    const { rows } = await raw(
      `SELECT jour::text, fiches FROM recapitulatifs_dch WHERE tenant_id = $1 ORDER BY jour`,
      [tenantId],
    );
    expect(rows).toEqual([
      { jour: '2026-12-09', fiches: 2 },
      { jour: '2026-12-10', fiches: 1 },
      { jour: '2026-12-11', fiches: 0 },
      { jour: '2026-12-14', fiches: 1 },
      { jour: '2026-12-16', fiches: 3 },
    ]);
  });

  it('sans serveur de courrier, le récapitulatif s’inscrit, et rien ne part', async () => {
    // La fiche de l'année suivante, transmise jeudi matin.
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, transmise_dch_le)
       VALUES ($1,$2,$3,$4,'2026-12-17T08:00:00Z')`,
      [randomUUID(), tenantId, agents.moussa, ANNEE + 1],
    );
    const fiches = await db.withTenant({ tenantId }, (tx) =>
      recapitulerPourLaDCH(tx, tenantId, null, new Date('2026-12-17T16:00:00Z')),
    );
    expect(fiches).toBe(1);
    const { rows } = await raw(
      `SELECT count(*)::int AS n FROM outbound_emails WHERE tenant_id = $1 AND status = 'pending'`,
      [tenantId],
    );
    expect(rows[0].n).toBe(0);
  });
});
