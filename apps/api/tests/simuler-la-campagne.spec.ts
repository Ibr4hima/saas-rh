/**
 * Simuler une campagne complète en local (ADR-0333) : à blanc rien ne
 * bouge ; confirmée, chaque fiche à évaluer qui n'est pas commencée va
 * jusqu'à la DCH ou presque, les fiches commencées restent telles quelles,
 * les objectifs existants aussi, chaque auto-évaluation simulée évalue la
 * personne qui dirige sa direction (ADR-0344), et la synthèse se lit ;
 * rejouée, elle ne refait rien ; annulée, tout repart comme avant. Jamais l'organisation voisine, jamais une base
 * distante ni la production.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { autoEvaluationSchema, type SessionUser } from '@teranga/contracts';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import {
  annulerLaSimulation,
  exigerUneBaseLocale,
  idDObjectifSimule,
  lignesDeLAnnulation,
  lignesDeLaSimulation,
  simulerLaCampagne,
  type BilanDeLaSimulation,
} from '../src/db/simuler-la-campagne';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';

const env = loadEnv();
const tenantId = randomUUID();
const voisinId = randomUUID();
const ANNEE = 2026;

type Nom = 'dg' | 'mariama' | 'awa' | 'moussa' | 'fatou' | 'ibou' | 'lamine' | 'voisin';
const agents = Object.fromEntries(
  (['dg', 'mariama', 'awa', 'moussa', 'fatou', 'ibou', 'lamine', 'voisin'] as Nom[]).map((n) => [
    n,
    randomUUID(),
  ]),
) as Record<Nom, string>;
const unites = { generale: randomUUID(), dch: randomUUID(), voisine: randomUUID() };
const compteDeMariama = randomUUID();
const OBJECTIFS_DE_FATOU = [
  { id: randomUUID(), intitule: 'Classer les archives de l’année' },
  { id: randomUUID(), intitule: 'Accueillir les nouveaux arrivants' },
];

let pool: Pool;
let proprietaire: Client;
let application: Client;
let db: TenantDb;
let simulation: BilanDeLaSimulation;
const raw = (q: string, p: unknown[] = []) => pool.query(q, p as never[]);
const ficheDe = async (qui: Nom) =>
  (
    await raw(`SELECT * FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`, [
      agents[qui],
      ANNEE,
    ])
  ).rows[0] as Record<string, unknown> | undefined;
const compte = async (table: string, tenant = tenantId) =>
  (
    await raw(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1 AND annee = $2`, [
      tenant,
      ANNEE,
    ])
  ).rows[0].n as number;

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  pool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  proprietaire = new Client({ connectionString: env.DATABASE_URL });
  application = new Client({ connectionString: env.APP_DATABASE_URL });
  await proprietaire.connect();
  await application.connect();
  db = new TenantDb();

  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Simulation',$2), ($3,'Voisine',$4)`, [
    tenantId,
    `simulation-${tenantId.slice(0, 8)}`,
    voisinId,
    `voisine-${voisinId.slice(0, 8)}`,
  ]);
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, short_name) VALUES
       ($1, $2, 'direction', 'Direction Générale', 'DG'),
       ($3, $4, 'direction', 'Direction Voisine', 'DV')`,
    [unites.generale, tenantId, unites.voisine, voisinId],
  );
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, short_name, parent_id,
                            direction_du_personnel)
     VALUES ($1, $2, 'direction', 'Direction du Capital Humain', 'DCH', $3, true)`,
    [unites.dch, tenantId, unites.generale],
  );
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1, $2, 'x', 'Mariama', 'Cissé')`,
    [compteDeMariama, `simulation-${compteDeMariama}@test.local`],
  );
  const personnel: [Nom, string, string, Nom | null, string, 'cadre' | 'non_cadre' | null][] = [
    ['dg', 'Cheikh', 'Mbaye', null, unites.generale, 'cadre'],
    ['mariama', 'Mariama', 'Cissé', 'dg', unites.dch, 'cadre'],
    ['awa', 'Awa', 'Diop', 'mariama', unites.dch, 'cadre'],
    ['moussa', 'Moussa', 'Sarr', 'mariama', unites.dch, 'non_cadre'],
    ['fatou', 'Fatou', 'Sall', 'awa', unites.dch, 'non_cadre'],
    // Sans N+1 ni évaluateur choisi : pas de fiche à simuler.
    ['ibou', 'Ibou', 'Ndiaye', null, unites.dch, 'non_cadre'],
    ['lamine', 'Lamine', 'Ba', 'mariama', unites.dch, null],
    ['voisin', 'Ousmane', 'Fall', null, unites.voisine, null],
  ];
  for (const [qui, prenom, nom, n1, unite, categorie] of personnel) {
    const personne = randomUUID();
    const tenant = qui === 'voisin' ? voisinId : tenantId;
    await raw(
      `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name)
       VALUES ($1, $2, $3, $4, $5)`,
      [personne, tenant, qui === 'mariama' ? compteDeMariama : null, prenom, nom],
    );
    await raw(
      `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                              manager_employee_id, personnel)
       VALUES ($1, $2, $3, $4, '2020-01-01', 'active', $5, $6)`,
      [agents[qui], tenant, personne, `SIM-${qui}`, n1 ? agents[n1] : null, categorie],
    );
    await raw(
      `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
       VALUES ($1, $2, $3, $4, 'Poste', daterange('2020-01-01'::date, NULL))`,
      [randomUUID(), tenant, agents[qui], unite],
    );
  }
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
    agents.dg,
    unites.generale,
  ]);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
    agents.mariama,
    unites.dch,
  ]);
  // Un stage n'est pas de la campagne.
  await raw(
    `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
     VALUES ($1, $2, $3, 'stage', '2026-01-01', '2027-06-30')`,
    [randomUUID(), tenantId, agents.lamine],
  );
  // Moussa Sarr a commencé sa fiche ; celle de Fatou Sall a ses objectifs ;
  // la voisine a une fiche vierge, et une réponse à elle. L'auto-évaluation
  // de l'année est close : la synthèse montre les directions évaluées.
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto, auto_transmise_le)
     VALUES ($1, $2, $3, $4, '{"vecu": "Une vraie fiche."}', now())`,
    [randomUUID(), tenantId, agents.moussa, ANNEE],
  );
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs)
     VALUES ($1, $2, $3, $4, $5)`,
    [randomUUID(), tenantId, agents.fatou, ANNEE, JSON.stringify(OBJECTIFS_DE_FATOU)],
  );
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee) VALUES ($1, $2, $3, $4)`,
    [randomUUID(), voisinId, agents.voisin, ANNEE],
  );
  await raw(
    `INSERT INTO evaluation_des_directeurs_reponses (tenant_id, annee, empreinte, reponse, envoyee)
     VALUES ($1, $2, $3, $4, true)`,
    [voisinId, ANNEE, randomBytes(32), randomBytes(64)],
  );
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), tenantId, ANNEE, `${ANNEE}-01-05`, `${ANNEE}-01-20`, `${ANNEE}-02-15`],
  );
});

afterAll(async () => {
  await proprietaire?.end();
  await application?.end();
  await pool?.end();
  await db?.pool.end();
});

describe('simuler une campagne complète (ADR-0333)', () => {
  it('à blanc, dit ce que la simulation ferait et ne touche à rien', async () => {
    const b = await simulerLaCampagne(application, tenantId, { annee: ANNEE, appliquer: false });
    expect(b.applique).toBe(false);
    // Mariama Cissé, Awa Diop, Fatou Sall ; Moussa Sarr a commencé ; Ibou
    // Ndiaye n'a pas d'évaluateur ; ni le DG ni un stage ne sont évalués.
    expect(b.transmises + b.enChemin).toBe(3);
    expect(b.dejaCommencees).toBe(1);
    expect(b.sansEvaluateur).toBe(1);
    expect(b.objectifsAjoutes).toBe(2);
    // Awa Diop et Fatou Sall évaluent Mariama Cissé, qui dirige la DCH ;
    // Mariama Cissé évalue le DG.
    expect(b.evaluationsDesDirecteurs).toBe(3);
    expect(b.directeurs).toBe(2);
    expect(b.resultatsApres).toBeNull();
    expect(b.dchDirigee).toBe(true);

    expect(await ficheDe('mariama')).toBeUndefined();
    expect((await ficheDe('fatou'))!.auto).toBeNull();
    expect(await compte('evaluation_des_directeurs_reponses')).toBe(0);
    expect(await compte('evaluation_des_directeurs_resultats')).toBe(0);
  });

  it('confirmée, les fiches vont jusqu’à la DCH ou presque, et la synthèse se lit', async () => {
    simulation = await simulerLaCampagne(application, tenantId, { annee: ANNEE, appliquer: true });
    expect(simulation.transmises + simulation.enChemin).toBe(3);

    for (const qui of ['mariama', 'awa', 'fatou'] as const) {
      const f = (await ficheDe(qui))!;
      expect(autoEvaluationSchema.safeParse(f.auto).success).toBe(true);
      expect(f.auto_transmise_le).not.toBeNull();
      expect((f.auto as { simulation?: unknown }).simulation).toBeDefined();
      if (f.transmise_dch_le) {
        expect(f.identite_figee).not.toBeNull();
        expect(f.validee_le).not.toBeNull();
      }
    }
    // L'évaluateur : le N+1 de l'organigramme ; Awa Diop encadre Fatou Sall.
    const awa = (await ficheDe('awa'))!;
    if (awa.evaluation_transmise_le) {
      expect(awa.evaluation_par_employee_id).toBe(agents.mariama);
      expect(awa.encadre_une_equipe).toBe(true);
    }
    const fatou = (await ficheDe('fatou'))!;
    expect(fatou.objectifs).toEqual(OBJECTIFS_DE_FATOU);
    if (fatou.evaluation_transmise_le) expect(fatou.encadre_une_equipe).toBe(false);
    // Sans objectif, trois objectifs fictifs, que l'annulation reconnaîtra.
    expect(((await ficheDe('mariama'))!.objectifs as { id: string }[]).map((o) => o.id)).toEqual(
      [0, 1, 2].map((rang) => idDObjectifSimule(agents.mariama, ANNEE, rang)),
    );
    // La fiche commencée et la voisine restent telles quelles.
    expect((await ficheDe('moussa'))!.auto).toEqual({ vecu: 'Une vraie fiche.' });
    expect((await ficheDe('voisin'))!.auto).toBeNull();
    expect(await ficheDe('ibou')).toBeUndefined();

    // Une réponse envoyée par auto-évaluation simulée, sur les comptes de la
    // personne évaluée.
    expect(await compte('evaluation_des_directeurs_reponses')).toBe(3);
    expect(await compte('evaluation_des_directeurs_resultats')).toBe(2);

    // La personne qui dirige la DCH lit la synthèse : chaque fiche transmise
    // a ses deux notes, et les personnes évaluées se lisent.
    const campagne = new CampagneService(db);
    const mariama = {
      userId: compteDeMariama,
      tenantId,
      role: 'employee',
      capacites: ['pilotage'],
    } as SessionUser;
    const s = await campagne.syntheseDesEvaluations(mariama);
    expect(s.fiches).toHaveLength(simulation.transmises);
    for (const f of s.fiches) {
      expect(f.note.n1).not.toBeNull();
      expect(f.note.agent).not.toBeNull();
    }
    expect(s.directeurs?.map((d) => [d.nom, d.reponses])).toEqual([
      ['Cissé', 2],
      ['Mbaye', 1],
    ]);
  });

  it('rejouée, elle ne refait rien : les fiches simulées sont commencées', async () => {
    const b = await simulerLaCampagne(application, tenantId, { annee: ANNEE, appliquer: true });
    expect(b.transmises + b.enChemin).toBe(0);
    expect(b.dejaCommencees).toBe(4);
    expect(b.evaluationsDesDirecteurs).toBe(0);
    expect(await compte('evaluation_des_directeurs_reponses')).toBe(3);
  });

  it('annulée, tout repart comme avant, sans toucher à la voisine', async () => {
    const aBlanc = await annulerLaSimulation(proprietaire, tenantId, {
      annee: ANNEE,
      appliquer: false,
    });
    expect(aBlanc).toMatchObject({
      fiches: 3,
      objectifsRetires: 2,
      reponses: 3,
      directeurs: 2,
      applique: false,
    });
    expect((await ficheDe('awa'))!.auto).not.toBeNull();

    await annulerLaSimulation(proprietaire, tenantId, { annee: ANNEE, appliquer: true });
    for (const qui of ['mariama', 'awa', 'fatou'] as const) {
      const f = (await ficheDe(qui))!;
      expect(f.auto).toBeNull();
      expect(f.evaluation).toBeNull();
      expect(f.transmise_dch_le).toBeNull();
      expect(f.identite_figee).toBeNull();
    }
    expect((await ficheDe('mariama'))!.objectifs).toEqual([]);
    expect((await ficheDe('fatou'))!.objectifs).toEqual(OBJECTIFS_DE_FATOU);
    expect((await ficheDe('moussa'))!.auto).toEqual({ vecu: 'Une vraie fiche.' });
    for (const table of [
      'evaluation_des_directeurs_reponses',
      'evaluation_des_directeurs_resultats',
    ]) {
      expect(await compte(table)).toBe(0);
    }
    expect(await compte('evaluation_des_directeurs_reponses', voisinId)).toBe(1);
  });

  it('une base locale seulement, et jamais en production', () => {
    const autorise = (url: string, nodeEnv = 'development') => {
      try {
        exigerUneBaseLocale(url, nodeEnv);
        return true;
      } catch {
        return false;
      }
    };
    expect(autorise('postgres://u:p@localhost:5432/teranga')).toBe(true);
    expect(autorise('postgres://u:p@db:5432/teranga')).toBe(true);
    expect(autorise('postgres:///teranga?host=/var/run/postgresql')).toBe(true);
    expect(autorise('postgres://u:p@localhost/teranga', 'production')).toBe(false);
    expect(autorise('postgres://u:p@prod.example.com/teranga')).toBe(false);
    expect(autorise('postgresql:///teranga?host=prod.example.com')).toBe(false);
    expect(autorise('postgres:///teranga')).toBe(false);
  });

  it('le bilan se lit en clair, à blanc comme une fois fait', () => {
    const bilan: BilanDeLaSimulation = {
      annee: ANNEE,
      transmises: 30,
      enChemin: 4,
      objectifsAjoutes: 34,
      dejaCommencees: 2,
      sansEvaluateur: 1,
      evaluationsDesDirecteurs: 28,
      directeurs: 9,
      resultatsApres: '2026-12-31',
      dchDirigee: true,
      applique: false,
    };
    const aBlanc = lignesDeLaSimulation(bilan).join('\n');
    expect(aBlanc).toContain('Fiches à simuler : 34, dont 30 jusqu’à la DCH et 4 encore en chemin');
    expect(aBlanc).toContain('Pour simuler : pnpm campagne:simuler --confirmer');
    expect(aBlanc).toContain('pnpm campagne:reinitialiser --confirmer');
    const fait = lignesDeLaSimulation({ ...bilan, applique: true }, ['--annee', '2026']).join('\n');
    expect(fait).toContain('Fiches simulées : 34, dont 30 transmises à la DCH');
    expect(fait).toContain(
      'Évaluation des capacités managériales : 28 évaluations, sur 9 personnes qui dirigent une direction',
    );
    expect(fait).toContain('après le 31 décembre 2026');
    expect(aBlanc).toContain('28 évaluations à ajouter');
    expect(fait).toContain('pnpm campagne:simuler --annuler --confirmer --annee 2026');
    expect(lignesDeLaSimulation({ ...bilan, dchDirigee: false }).join('\n')).toContain(
      'la synthèse ne s’ouvrira pour personne',
    );
    expect(
      lignesDeLAnnulation({
        annee: ANNEE,
        fiches: 0,
        objectifsRetires: 0,
        directeurs: 0,
        reponses: 0,
        applique: false,
      }),
    ).toEqual([
      '  Rien à annuler : aucune fiche simulée, aucune évaluation des capacités managériales cette année.',
    ]);
  });
});
