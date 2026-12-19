/**
 * La campagne durcie (ADR-0393).
 *
 * Ce qui compte : un brouillon enregistré toutes les deux secondes ne laisse
 * plus une copie de la fiche par enregistrement dans le journal d'audit,
 * alors que chaque transmission s'y trace toujours ; une personne réembauchée
 * ne lit pas, depuis le suivi, la fiche de son ancien dossier ; un compte ne
 * demande pas des centaines de PDF d'affilée ; une cellule du classeur ne
 * dépasse jamais ce qu'Excel lit.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionUser } from '@teranga/contracts';
import { classeurXlsx, MAX_CARACTERES_PAR_CELLULE } from '../src/common/classeur-xlsx';
import { DOCUMENTS_PAR_COMPTE, Limiteur } from '../src/common/limiteur';
import { ProblemException } from '../src/common/problem';
import { lirePremiereFeuille } from '../src/common/xlsx';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { LimiteDesDocuments } from '../src/modules/campagne/limite-des-documents.guard';

const env = loadEnv();
const tenantId = randomUUID();
const userId = randomUUID();
const personId = randomUUID();
const ancienDossier = randomUUID();
const nouveauDossier = randomUUID();
const ANNEE = new Date().getFullYear();

let ownerPool: Pool;
let db: TenantDb;
let limiteur: Limiteur;
let ficheId: string;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  limiteur = new Limiteur(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1, 'Durcie', $2)`, [
    tenantId,
    `campagne-durcie-${tenantId.slice(0, 8)}`,
  ]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1, $2, 'x', 'Fatou', 'TEST')`,
    [userId, `campagne-durcie-${userId}@test.local`],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,'employee')`,
    [randomUUID(), tenantId, userId],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,'Fatou','TEST')`,
    [personId, tenantId, userId],
  );
  // La même personne, deux dossiers : l'ancien, parti ; le nouveau, actif.
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status, archived_at)
     VALUES ($1,$2,$3,'DUR-1', CURRENT_DATE - 2000, 'archived', now()),
            ($4,$2,$3,'DUR-2', CURRENT_DATE - 100, 'active', NULL)`,
    [ancienDossier, tenantId, personId, nouveauDossier],
  );
  ficheId = randomUUID();
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, transmise_dch_le)
     VALUES ($1,$2,$3,$4, now() - interval '400 days')`,
    [ficheId, tenantId, ancienDossier, ANNEE - 1],
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('le journal des brouillons (ADR-0393)', () => {
  it('vingt enregistrements d’un brouillon : une seule trace ; la transmission se trace toujours', async () => {
    const fiche = randomUUID();
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee) VALUES ($1,$2,$3,$4)`,
      [fiche, tenantId, nouveauDossier, ANNEE],
    );
    const ecrire = (morceau: ReturnType<typeof sql>) =>
      db.withTenant({ tenantId, userId }, (tx) =>
        tx.execute(
          sql`UPDATE fiches_entretien SET ${morceau}, updated_at = now() WHERE id = ${fiche}`,
        ),
      );
    for (let i = 0; i < 20; i++) {
      await ecrire(sql`auto = ${JSON.stringify({ vecu: `Brouillon ${i}` })}::jsonb`);
    }
    const traces = async () =>
      (
        await raw(
          `SELECT action FROM audit_log WHERE row_id = $1 AND actor_user_id = $2 ORDER BY occurred_at`,
          [fiche, userId],
        )
      ).rows.map((r) => r.action);
    expect(await traces()).toEqual(['UPDATE']);

    // Le dernier état est la fiche elle-même : rien ne s'est perdu.
    const { rows } = await raw(`SELECT auto FROM fiches_entretien WHERE id = $1`, [fiche]);
    expect(rows[0].auto).toEqual({ vecu: 'Brouillon 19' });

    // Une transmission change autre chose qu'un brouillon : tracée.
    await ecrire(sql`auto_transmise_le = now()`);
    expect(await traces()).toEqual(['UPDATE', 'UPDATE']);
  });
});

describe('sa propre fiche, d’un dossier à l’autre (ADR-0393)', () => {
  it('l’ancien dossier d’une personne réembauchée reste sa fiche : il ne s’ouvre pas depuis le suivi', async () => {
    const campagne = new CampagneService(db);
    const moi = {
      userId,
      tenantId,
      role: 'employee',
      capacites: ['pilotage'],
      campagne: null,
    } as unknown as SessionUser;
    const refus = await campagne
      .ficheDeLaDCH(moi, ancienDossier, ANNEE - 1)
      .then(() => null)
      .catch((e: unknown) => e);
    expect((refus as ProblemException).problem).toMatchObject({
      status: 403,
      code: 'campagne.sa_propre_fiche',
    });
    expect(await campagne.fichesAuDossier(moi, ancienDossier)).toEqual([]);
  });
});

describe('les documents d’un compte (ADR-0393)', () => {
  it('cent vingt par dix minutes, puis 429 avec le délai', async () => {
    const garde = new LimiteDesDocuments(limiteur);
    const compte = `documents-${randomUUID()}`;
    let attente: string | undefined;
    const contexte = {
      switchToHttp: () => ({
        getRequest: () => ({ sessionUser: { userId: compte } }),
        getResponse: () => ({ setHeader: (_n: string, v: string) => void (attente = v) }),
      }),
    } as never;
    try {
      for (let i = 0; i < DOCUMENTS_PAR_COMPTE.max; i++) {
        expect(await garde.canActivate(contexte)).toBe(true);
      }
      const refus = await garde.canActivate(contexte).catch((e: unknown) => e);
      expect((refus as ProblemException).problem).toMatchObject({
        status: 429,
        code: 'campagne.trop_de_documents',
      });
      expect(Number(attente)).toBeGreaterThan(0);
    } finally {
      await limiteur.oublier(DOCUMENTS_PAR_COMPTE, compte);
    }
  });
});

describe('le classeur de la synthèse (ADR-0393)', () => {
  it('une cellule trop longue se coupe à la limite d’Excel, et le classeur se relit', () => {
    const longue = `${'Bénéficiaire, '.repeat(4000)}fin`;
    const xlsx = classeurXlsx({
      titre: 'Essai',
      auteur: 'Essai',
      feuilles: [
        {
          nom: 'Formations',
          colonnes: [{ titre: 'Bénéficiaires', largeur: 40 }],
          lignes: [[longue]],
        },
      ],
    });
    const lue = lirePremiereFeuille(xlsx);
    const cellule = lue.lignes[1]![0] as string;
    expect(cellule.length).toBe(MAX_CARACTERES_PAR_CELLULE);
    expect(cellule.endsWith('…')).toBe(true);
  });
});
