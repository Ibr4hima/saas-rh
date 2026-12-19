/**
 * Toute la campagne de l'année réinitialisée depuis l'administration
 * (ADR-0455) : ce que la commande pnpm campagne:reinitialiser efface sans
 * --agent (ADR-0270), par un compte d'administration, dans son organisation
 * et pour l'année de la campagne seulement.
 *
 * Ce qui compte : chaque fiche commencée repart de zéro, avec ses annonces
 * et l'évaluation des capacités managériales de l'année ; les objectifs,
 * les évaluateurs et la participation restent ; ni l'année d'avant ni
 * l'organisation voisine ne bougent. Rien ne s'efface pour un compte qui
 * n'est pas d'administration, pour une autre année, ni pour un compte relié
 * à un dossier dont la fiche est commencée (ADR-0398).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CAPACITES_DE_L_ADMINISTRATEUR,
  reinitialisationDeLaCampagneSchema,
  type SessionUser,
} from '@teranga/contracts';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { COLONNES_DE_LA_CAMPAGNE } from '../src/modules/campagne/remise-a-zero';

const env = loadEnv();
const tenantId = randomUUID();
const voisinId = randomUUID();
/** Deux comptes d'administration, l'un sans dossier, l'autre relié au sien ; un agent. */
const comptes = { technique: randomUUID(), relie: randomUUID(), awa: randomUUID() };
const dossiers = {
  awa: randomUUID(),
  moussa: randomUUID(),
  fatou: randomUUID(),
  cheikh: randomUUID(),
  relie: randomUUID(),
  voisin: randomUUID(),
};
const fiches = {
  awa: randomUUID(),
  awaAvant: randomUUID(),
  moussa: randomUUID(),
  fatou: randomUUID(),
  relie: randomUUID(),
  voisin: randomUUID(),
};
const OBJECTIFS = [{ id: 'o1', intitule: 'Produire l’étude sectorielle', indicateurs: '' }];
const CHIFFRE = Buffer.from('chiffré');

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;
let ANNEE: number;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

/** Une session de l'organisation, telle que le serveur la construit. */
const session = (userId: string, role: 'admin' | 'employee') =>
  ({
    userId,
    tenantId,
    role,
    capacites: role === 'admin' ? [...CAPACITES_DE_L_ADMINISTRATEUR] : [],
    estAgent: userId !== comptes.technique,
    dirigeLaDCH: false,
    pilotageDeLaDCH: false,
    estDG: false,
    campagne: null,
  }) as unknown as SessionUser;

/** Le refus d'une promesse, ou `null` si elle aboutit. */
const refus = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { problem?: { status: number; code: string } }) => e.problem ?? null,
  );

/** Tout ce qu'une réinitialisation toucherait, dans les deux organisations. */
const etat = async () => {
  const deux = [tenantId, voisinId];
  return {
    fiches: (
      await raw(
        `SELECT id, updated_at FROM fiches_entretien WHERE tenant_id = ANY($1::uuid[]) ORDER BY id`,
        [deux],
      )
    ).rows,
    annonces: (
      await raw(
        `SELECT dedupe_key, remplacee_le IS NOT NULL AS retiree
           FROM notifications WHERE tenant_id = ANY($1::uuid[]) ORDER BY dedupe_key`,
        [deux],
      )
    ).rows,
    directeurs: await lignesDesDirecteurs(),
  };
};

/** Les réponses et les comptes de l'évaluation des capacités managériales, par organisation et par année. */
const lignesDesDirecteurs = async () =>
  (
    await raw(
      `SELECT t.cle, t.annee,
              (SELECT count(*)::int FROM evaluation_des_directeurs_reponses r
                WHERE r.tenant_id = t.id AND r.annee = t.annee) AS reponses,
              (SELECT count(*)::int FROM evaluation_des_directeurs_resultats c
                WHERE c.tenant_id = t.id AND c.annee = t.annee) AS comptes
         FROM (VALUES ('campagne', $1::uuid, $3::int), ('campagne', $1::uuid, $3::int - 1),
                      ('voisine', $2::uuid, $3::int)) AS t(cle, id, annee)
        ORDER BY t.cle, t.annee`,
      [tenantId, voisinId, ANNEE],
    )
  ).rows;

const fiche = async (id: string) =>
  (await raw(`SELECT * FROM fiches_entretien WHERE id = $1`, [id])).rows[0] as Record<
    string,
    unknown
  >;

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  campagne = new CampagneService(db);
  ANNEE = (await raw(`SELECT extract(year FROM CURRENT_DATE)::int AS annee`)).rows[0].annee;
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Campagne',$2), ($3,'Voisine',$4)`, [
    tenantId,
    `reinitialisation-${tenantId.slice(0, 8)}`,
    voisinId,
    `reinitialisation-voisine-${voisinId.slice(0, 8)}`,
  ]);
  for (const [id, prenom] of [
    [comptes.technique, 'Technique'],
    [comptes.relie, 'Ibou'],
    [comptes.awa, 'Awa'],
  ] as const) {
    await raw(
      `INSERT INTO users (id, email, password_hash, given_name, family_name)
       VALUES ($1,$2,'x',$3,'TEST')`,
      [id, `reinitialisation-${id}@test.local`, prenom],
    );
  }
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role)
     VALUES ($1,$4,$5,'admin'), ($2,$4,$6,'admin'), ($3,$4,$7,'employee')`,
    [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      tenantId,
      comptes.technique,
      comptes.relie,
      comptes.awa,
    ],
  );
  // Awa Diop a son compte ; le second compte d'administration est relié à son dossier.
  const personnes = [
    ['awa', tenantId, comptes.awa, 'Awa', 'DIOP', 'R-AWA'],
    ['moussa', tenantId, null, 'Moussa', 'SARR', 'R-MOUSSA'],
    ['fatou', tenantId, null, 'Fatou', 'SALL', 'R-FATOU'],
    ['cheikh', tenantId, null, 'Cheikh', 'MBAYE', 'R-CHEIKH'],
    ['relie', tenantId, comptes.relie, 'Ibou', 'TEST', 'R-ADM'],
    ['voisin', voisinId, null, 'Lamine', 'BA', 'V-1'],
  ] as const;
  for (const [cle, tenant, compte, prenom, nom, matricule] of personnes) {
    const personne = randomUUID();
    await raw(
      `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name)
       VALUES ($1,$2,$3,$4,$5)`,
      [personne, tenant, compte, prenom, nom],
    );
    await raw(
      `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status)
       VALUES ($1,$2,$3,$4, CURRENT_DATE - 900, 'active')`,
      [dossiers[cle], tenant, personne, matricule],
    );
  }
  const objectifs = JSON.stringify(OBJECTIFS);
  // Awa Diop : sa fiche est allée jusqu'à la DCH, évaluée par Cheikh Mbaye,
  // choisi par l'administration ; ses objectifs de l'année, Cheikh Mbaye les
  // a aussi fixés sur la plateforme (ADR-0274).
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, evaluateur_employee_id,
            objectifs, objectifs_brouillon, objectifs_par_employee_id, objectifs_transmis_le,
            auto, auto_transmise_le, auto_premiere_transmission_le, evaluation, reservee,
            evaluation_par_employee_id, evaluation_transmise_le, encadre_une_equipe,
            validee_le, commentaires_agent, commentaires_n2, commentaires_n2_par,
            commentaires_n2_transmis_le, envoyee_n2_le, envoyee_n2_a, n2_apres_signature,
            reservee_validee_le, transmise_dch_le, transmise_dch_par, identite_figee)
     VALUES ($1,$2,$3,$4,$5,$6,$6,$5,now(),
             '{"bilan":"Une année dense."}',now(),now(),'{"pointsForts":"Rigueur."}',
             '{"observations":"Bonne année."}',$5,now(),false,
             now(),'{"reponse":"Merci."}','Un agent fiable.',$5,
             now(),now(),$5,true,
             now(),now(),$5,'{"nom":"DIOP"}')`,
    [fiches.awa, tenantId, dossiers.awa, ANNEE, dossiers.cheikh, objectifs],
  );
  // La sienne, l'année d'avant : une autre campagne.
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto, auto_transmise_le)
     VALUES ($1,$2,$3,$4,'{"bilan":"L’année d’avant."}',now())`,
    [fiches.awaAvant, tenantId, dossiers.awa, ANNEE - 1],
  );
  // Moussa Sarr : un brouillon d'auto-évaluation. Fatou Sall et le dossier
  // du compte d'administration : leurs objectifs seulement.
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs, auto)
     VALUES ($1,$2,$3,$4,$5,'{"bilan":"Brouillon."}'), ($6,$2,$7,$4,$5,NULL),
            ($8,$2,$9,$4,$5,NULL)`,
    [
      fiches.moussa,
      tenantId,
      dossiers.moussa,
      ANNEE,
      objectifs,
      fiches.fatou,
      dossiers.fatou,
      fiches.relie,
      dossiers.relie,
    ],
  );
  // L'organisation voisine a sa fiche commencée.
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto)
     VALUES ($1,$2,$3,$4,'{"bilan":"Voisine."}')`,
    [fiches.voisin, voisinId, dossiers.voisin, ANNEE],
  );
  // Fatou Sall n'est pas évaluée cette année (ADR-0365).
  await raw(
    `INSERT INTO agents_non_evalues (id, tenant_id, annee, employee_id) VALUES ($1,$2,$3,$4)`,
    [randomUUID(), tenantId, ANNEE, dossiers.fatou],
  );
  // Les annonces des fiches d'Awa Diop et de Moussa Sarr, une autre qui ne
  // vient pas de la campagne, et celle de la voisine.
  for (const [tenant, cle] of [
    [tenantId, `campagne:${fiches.awa}:evaluation_a_valider:${randomUUID()}`],
    [tenantId, `campagne:${fiches.moussa}:auto_transmise:${randomUUID()}`],
    [tenantId, `conges:${randomUUID()}`],
    [voisinId, `campagne:${fiches.voisin}:auto_transmise:${randomUUID()}`],
  ] as const) {
    await raw(
      `INSERT INTO notifications (id, tenant_id, recipient_user_id, type, title, dedupe_key)
       VALUES ($1,$2,$3,'test','Une annonce',$4)`,
      [randomUUID(), tenant, comptes.awa, cle],
    );
  }
  // Cette année, deux agents ont évalué Cheikh Mbaye et un troisième a un
  // brouillon ; un agent l'année d'avant ; la voisine a sa réponse.
  for (const [tenant, annee, directeur] of [
    [tenantId, ANNEE, dossiers.cheikh],
    [tenantId, ANNEE - 1, dossiers.cheikh],
    [voisinId, ANNEE, dossiers.voisin],
  ] as const) {
    await raw(
      `INSERT INTO evaluation_des_directeurs_resultats
              (tenant_id, annee, directeur_employee_id, comptes)
       VALUES ($1,$2,$3,$4)`,
      [tenant, annee, directeur, CHIFFRE],
    );
  }
  for (const [tenant, annee, envoyee] of [
    [tenantId, ANNEE, true],
    [tenantId, ANNEE, true],
    [tenantId, ANNEE, false],
    [tenantId, ANNEE - 1, true],
    [voisinId, ANNEE, true],
  ] as const) {
    await raw(
      `INSERT INTO evaluation_des_directeurs_reponses (tenant_id, annee, empreinte, reponse, envoyee)
       VALUES ($1,$2,$3,$4,$5)`,
      [tenant, annee, randomBytes(32), CHIFFRE, envoyee],
    );
  }
});

afterAll(async () => {
  for (const t of [tenantId, voisinId]) {
    for (const table of [
      'notifications',
      'evaluation_des_directeurs_reponses',
      'evaluation_des_directeurs_resultats',
      'agents_non_evalues',
      'fiches_entretien',
      'employees',
      'persons',
      'user_tenant_memberships',
      'audit_log',
    ]) {
      await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [t]);
    }
    await raw(`DELETE FROM tenants WHERE id = $1`, [t]);
  }
  await raw(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [Object.values(comptes)]);
  await ownerPool?.end();
  await db?.pool.end();
});

describe('réinitialiser toute la campagne depuis l’administration (ADR-0455)', () => {
  it('demande l’année de la campagne, en nombre', () => {
    expect(reinitialisationDeLaCampagneSchema.safeParse({ annee: 2026 }).success).toBe(true);
    for (const corps of [{}, { annee: '2026' }, { annee: 2026.5 }, null]) {
      expect(reinitialisationDeLaCampagneSchema.safeParse(corps).success).toBe(false);
    }
  });

  it('est réservée aux comptes d’administration, et rien ne s’efface', async () => {
    const avant = await etat();
    expect(
      await refus(campagne.reinitialiserLaCampagne(session(comptes.awa, 'employee'), ANNEE)),
    ).toMatchObject({ status: 403, code: 'campagne.administration_reservee' });
    expect(await etat()).toEqual(avant);
  });

  it('refuse une autre année que celle de la campagne, et rien ne s’efface', async () => {
    const avant = await etat();
    for (const annee of [ANNEE - 1, ANNEE + 1]) {
      expect(
        await refus(campagne.reinitialiserLaCampagne(session(comptes.technique, 'admin'), annee)),
      ).toMatchObject({ status: 409, code: 'campagne.autre_annee' });
    }
    expect(await etat()).toEqual(avant);
  });

  it('refuse au compte relié à un dossier dont la fiche est commencée (ADR-0398)', async () => {
    await raw(`UPDATE fiches_entretien SET auto = '{"bilan":"La mienne."}' WHERE id = $1`, [
      fiches.relie,
    ]);
    const avant = await etat();
    expect(
      await refus(campagne.reinitialiserLaCampagne(session(comptes.relie, 'admin'), ANNEE)),
    ).toMatchObject({ status: 403, code: 'campagne.administration_de_soi' });
    expect(await etat()).toEqual(avant);
    await raw(`UPDATE fiches_entretien SET auto = NULL WHERE id = $1`, [fiches.relie]);
  });

  it('remet chaque fiche commencée à zéro, et garde les objectifs, les évaluateurs, la participation', async () => {
    const { administration: vue, fiches: remises } = await campagne.reinitialiserLaCampagne(
      session(comptes.technique, 'admin'),
      ANNEE,
    );
    // Les fiches d'Awa Diop et de Moussa Sarr, seules commencées cette année.
    expect(remises).toBe(2);
    expect(vue.annee).toBe(ANNEE);
    expect(vue.agents.filter((a) => a.avancement !== null)).toEqual([]);

    // Tout ce que la campagne avait écrit sur la fiche d'Awa Diop s'en va.
    const awa = await fiche(fiches.awa);
    expect(COLONNES_DE_LA_CAMPAGNE.filter((c) => awa[c] !== null)).toEqual([]);
    expect(awa.n2_apres_signature).toBe(false);
    // Ses objectifs, son évaluateur et les objectifs fixés par son N+1 restent.
    expect([awa.objectifs, awa.objectifs_brouillon]).toEqual([OBJECTIFS, OBJECTIFS]);
    expect([awa.evaluateur_employee_id, awa.objectifs_par_employee_id]).toEqual([
      dossiers.cheikh,
      dossiers.cheikh,
    ]);
    expect(awa.objectifs_transmis_le).not.toBeNull();
    expect((await fiche(fiches.moussa)).auto).toBeNull();
    expect((await fiche(fiches.fatou)).objectifs).toEqual(OBJECTIFS);

    // Ni l'année d'avant, ni l'organisation voisine.
    expect((await fiche(fiches.awaAvant)).auto).toEqual({ bilan: 'L’année d’avant.' });
    expect((await fiche(fiches.voisin)).auto).toEqual({ bilan: 'Voisine.' });

    // Fatou Sall reste hors de l'évaluation de l'année.
    const horsEvaluation = await raw(
      `SELECT employee_id FROM agents_non_evalues WHERE tenant_id = $1 AND annee = $2`,
      [tenantId, ANNEE],
    );
    expect(horsEvaluation.rows).toEqual([{ employee_id: dossiers.fatou }]);

    // Les annonces des fiches remises à zéro quittent les cloches ; les autres restent.
    const annonces = (await etat()).annonces as { dedupe_key: string; retiree: boolean }[];
    const retiree = (prefixe: string) =>
      annonces.filter((a) => a.dedupe_key.startsWith(prefixe)).map((a) => a.retiree);
    expect(retiree(`campagne:${fiches.awa}:`)).toEqual([true]);
    expect(retiree(`campagne:${fiches.moussa}:`)).toEqual([true]);
    expect(retiree('conges:')).toEqual([false]);
    expect(retiree(`campagne:${fiches.voisin}:`)).toEqual([false]);

    // L'évaluation des capacités managériales de l'année s'efface, brouillon
    // compris ; l'année d'avant et la voisine restent.
    expect(await lignesDesDirecteurs()).toEqual([
      { cle: 'campagne', annee: ANNEE - 1, reponses: 1, comptes: 1 },
      { cle: 'campagne', annee: ANNEE, reponses: 0, comptes: 0 },
      { cle: 'voisine', annee: ANNEE, reponses: 1, comptes: 1 },
    ]);

    // Le journal d'audit garde qui a remis chaque fiche à zéro, et ce qu'elle contenait.
    const trace = await raw(
      `SELECT row_id FROM audit_log
        WHERE table_name = 'fiches_entretien' AND action = 'UPDATE' AND tenant_id = $1
          AND actor_user_id = $2 AND old_data->>'auto' IS NOT NULL AND new_data->>'auto' IS NULL
        ORDER BY row_id`,
      [tenantId, comptes.technique],
    );
    expect(trace.rows.map((r: { row_id: string }) => r.row_id)).toEqual(
      [fiches.awa, fiches.moussa].sort(),
    );
  });

  it('se refait sans rien changer, et un compte relié à un dossier vierge réinitialise aussi', async () => {
    const avant = await etat();
    for (const compte of [comptes.technique, comptes.relie]) {
      const refaite = await campagne.reinitialiserLaCampagne(session(compte, 'admin'), ANNEE);
      expect(refaite.fiches).toBe(0);
    }
    expect(await etat()).toEqual(avant);
  });
});
