/**
 * Le compte d'administration règle la campagne sans en lire le contenu
 * (ADR-0398).
 *
 * Ce qui compte : le rôle d'administrateur, qui donne le « Tableau de bord »
 * de la plateforme, n'ouvre ni le suivi de la DCH, ni les fiches, ni leurs
 * PDF, ni la synthèse ; un compte d'administration relié à un dossier
 * d'agent ne règle pas sa propre évaluation, et ne se désigne évaluateur de
 * personne.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CAPACITES_DE_L_ADMINISTRATEUR,
  litLesEvaluations,
  peut,
  type SessionUser,
} from '@teranga/contracts';
import { classeurXlsx } from '../src/common/classeur-xlsx';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import {
  importerLesObjectifsDans,
  lireLeClasseurDesObjectifs,
} from '../src/modules/campagne/import-des-objectifs';

const env = loadEnv();
const tenantId = randomUUID();
const adminUserId = randomUUID();
const sonDossier = randomUUID();
const autreDossier = randomUUID();

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

/** La session du compte d'administration, telle que le serveur la construit. */
const admin = {
  userId: adminUserId,
  tenantId,
  role: 'admin',
  capacites: [...CAPACITES_DE_L_ADMINISTRATEUR],
  estAgent: true,
  dirigeLaDCH: false,
  pilotageDeLaDCH: false,
  estDG: false,
  campagne: null,
} as unknown as SessionUser;

/** Le code du refus d'une promesse, ou `null` si elle aboutit. */
const refus = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: { problem?: { status: number; code: string } }) => e.problem ?? null,
  );

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  campagne = new CampagneService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1, 'Administration', $2)`, [
    tenantId,
    `administration-sans-lecture-${tenantId.slice(0, 8)}`,
  ]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1, $2, 'x', 'Ibou', 'TEST')`,
    [adminUserId, `administration-${adminUserId}@test.local`],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,'admin')`,
    [randomUUID(), tenantId, adminUserId],
  );
  // Le compte d'administration est relié à un dossier d'agent ; un collègue a le sien.
  const sienne = randomUUID();
  const collegue = randomUUID();
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name)
     VALUES ($1,$2,$3,'Ibou','TEST'), ($4,$2,NULL,'Awa','TEST')`,
    [sienne, tenantId, adminUserId, collegue],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status)
     VALUES ($1,$2,$3,'ADM-1', CURRENT_DATE - 900, 'active'),
            ($4,$2,$5,'ADM-2', CURRENT_DATE - 900, 'active')`,
    [sonDossier, tenantId, sienne, autreDossier, collegue],
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('qui lit les évaluations annuelles (ADR-0398)', () => {
  it('le rôle d’administrateur donne le tableau de bord, pas les évaluations', () => {
    expect(peut(admin, 'pilotage')).toBe(true);
    expect(litLesEvaluations(admin)).toBe(false);
    // Administrateur ET à la tête de la DCH, ou délégué : ce compte les lit à ce titre-là.
    expect(litLesEvaluations({ ...admin, dirigeLaDCH: true })).toBe(true);
    expect(litLesEvaluations({ ...admin, pilotageDeLaDCH: true })).toBe(true);
    // Un agent les lit avec le tableau de bord confié par la DCH.
    expect(litLesEvaluations({ role: 'employee', capacites: ['pilotage'] })).toBe(true);
    expect(litLesEvaluations({ role: 'employee', capacites: [] })).toBe(false);
    expect(litLesEvaluations(null)).toBe(false);
  });

  it('le compte d’administration n’ouvre ni le suivi, ni une fiche, ni un PDF, ni la synthèse', async () => {
    // Chaque lecture lancée l'une après l'autre : un refus n'attend pas sans gestion.
    const lectures = [
      () => campagne.suiviDeLaDCH(admin),
      () => campagne.ficheDeLaDCH(admin, autreDossier),
      () => campagne.pdfDeLaDCH(admin, autreDossier),
      () => campagne.fichesAuDossier(admin, autreDossier),
      () => campagne.syntheseDesEvaluations(admin),
      () => campagne.classeurDeLaSynthese(admin),
    ];
    for (const lire of lectures) {
      expect(await refus(lire())).toMatchObject({ status: 403, code: 'auth.forbidden' });
    }
  });

  it('l’accueil ne donne pas le suivi en bref au compte d’administration', async () => {
    const accueil = await campagne.accueil(admin);
    expect(accueil.dch).toBeNull();
    expect(accueil.administration).toBe(true);
  });
});

describe('sa propre évaluation ne se règle pas depuis son compte (ADR-0398)', () => {
  it('ni remise à zéro, ni participation, ni évaluateur, sur son propre dossier', async () => {
    const attendu = { status: 403, code: 'campagne.administration_de_soi' };
    expect(await refus(campagne.remettreAZero(admin, sonDossier))).toMatchObject(attendu);
    expect(await refus(campagne.fixerLaParticipation(admin, sonDossier, false))).toMatchObject(
      attendu,
    );
    expect(await refus(campagne.choisirLEvaluateur(admin, sonDossier, null))).toMatchObject(
      attendu,
    );
    // Se désigner évaluateur d'un collègue ouvrirait sa fiche à ce compte.
    expect(
      await refus(campagne.choisirLEvaluateur(admin, autreDossier, sonDossier, true)),
    ).toMatchObject(attendu);
  });

  it('le dossier d’un collègue, oui : le refus de soi ne s’applique pas', async () => {
    const r = await refus(campagne.remettreAZero(admin, autreDossier));
    expect(r?.code).not.toBe('campagne.administration_de_soi');
  });

  it('ses propres objectifs ne s’importent pas : la ligne est refusée, les autres passent', async () => {
    const agent = (id: string, matricule: string) => ({
      id,
      prenom: 'Awa',
      nom: 'TEST',
      matricule,
      email: null,
      poste: null,
      non_evalue: false,
      avancement: null,
      objectifs: [],
    });
    const tx = {
      execute: async () => ({ rows: [agent('moi', 'M-1'), agent('collegue', 'M-2')] }),
    } as never;
    const feuille = lireLeClasseurDesObjectifs(
      classeurXlsx({
        titre: 'Objectifs',
        auteur: 'Test',
        feuilles: [
          {
            nom: 'Objectifs',
            colonnes: [
              { titre: 'Matricule', largeur: 10 },
              { titre: 'Objectif 1', largeur: 40 },
            ],
            lignes: [
              ['M-1', 'Livrer le tableau de bord'],
              ['M-2', 'Former deux personnes'],
            ],
          },
        ],
      }),
    );
    const r = await importerLesObjectifsDans(
      tx,
      { tenantId: 't', annee: 2026, soi: new Set(['moi']) },
      feuille,
      false,
    );
    expect(r.lignes.map((l) => l.etat)).toEqual(['refusee', 'a_poser']);
    expect(r.lignes[0]!.message).toContain('Vos propres objectifs');
  });
});
