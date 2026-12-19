/**
 * Les noms de famille en capitales, partout (ADR-0360, migration 0164).
 *
 * La base y veille : un nom écrit « Cissé » se lit CISSÉ, d'où que vienne
 * l'écriture, même sous la locale C où upper() ne connaît que l'ASCII. Les
 * contrats, la filiation de l'import, les candidatures chiffrées et
 * l'identité figée des fiches suivent la même règle ; le prénom garde la
 * sienne.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applySchema,
  ficheStagiaireSchema,
  nomDeFamille,
  personFieldsSchema,
  registerInputSchema,
  updatePersonFieldsSchema,
} from '@teranga/contracts';
import type { EncryptionService } from '../src/common/encryption.service';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { identiteFigeeSchema } from '../src/modules/campagne/identite-figee';
import { lireFiliation } from '../src/modules/people/import-valeurs';
import { dechiffrerCandidature, nomsDuCandidat } from '../src/modules/recruitment/chiffrement';

const env = loadEnv();
const tenantId = randomUUID();
const userId = randomUUID();
let ownerPool: Pool;

const raw = (q: string, params: unknown[] = []) => ownerPool.query(q, params as never[]);

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1, 'Capitales', $2)`, [
    tenantId,
    `capitales-${tenantId.slice(0, 8)}`,
  ]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1, $2, 'x', 'Awa', 'Diop')`,
    [userId, `capitales-${userId}@test.local`],
  );
});

afterAll(async () => {
  await raw('DELETE FROM persons WHERE tenant_id = $1', [tenantId]);
  await raw('DELETE FROM tenants WHERE id = $1', [tenantId]);
  await raw('DELETE FROM users WHERE id = $1', [userId]);
  await ownerPool?.end();
});

describe('la base', () => {
  it('écrit en capitales le nom du compte, à la création comme à la modification', async () => {
    const lu = async () =>
      (await raw('SELECT given_name, family_name FROM users WHERE id = $1', [userId])).rows[0];
    expect(await lu()).toEqual({ given_name: 'Awa', family_name: 'DIOP' });
    await raw(`UPDATE users SET family_name = 'Sène' WHERE id = $1`, [userId]);
    expect(await lu()).toEqual({ given_name: 'Awa', family_name: 'SÈNE' });
  });

  it('écrit en capitales le nom de la personne et celui de sa mère, accents gardés', async () => {
    const id = randomUUID();
    await raw(
      `INSERT INTO persons (id, tenant_id, given_name, family_name)
       VALUES ($1, $2, 'Mariama', 'Cissé')`,
      [id, tenantId],
    );
    const lu = async () =>
      (await raw('SELECT given_name, family_name, nom_de_la_mere FROM persons WHERE id = $1', [id]))
        .rows[0];
    expect(await lu()).toEqual({
      given_name: 'Mariama',
      family_name: 'CISSÉ',
      nom_de_la_mere: null,
    });
    await raw(
      `UPDATE persons SET family_name = 'n''diaye-ba', nom_de_la_mere = 'Sall' WHERE id = $1`,
      [id],
    );
    expect(await lu()).toEqual({
      given_name: 'Mariama',
      family_name: "N'DIAYE-BA",
      nom_de_la_mere: 'SALL',
    });
  });

  it('met les lettres accentuées en capitales, même sous la locale C', async () => {
    const { rows } = await raw(`SELECT en_capitales('Cissé Sène Ŋoor ŋom' COLLATE "C") AS nom`);
    expect(rows[0].nom).toBe('CISSÉ SÈNE ŊOOR ŊOM');
  });
});

describe('les contrats', () => {
  it('écrivent le nom de famille en capitales, le prénom tel quel', () => {
    expect(nomDeFamille('  dos   santos ')).toBe('DOS SANTOS');
    expect(nomDeFamille('Cissé')).toBe('CISSÉ');
    expect(
      personFieldsSchema.parse({ givenName: 'Awa', familyName: ' Dia ', nomDeLaMere: 'sall' }),
    ).toMatchObject({ givenName: 'Awa', familyName: 'DIA', nomDeLaMere: 'SALL' });
    expect(
      updatePersonFieldsSchema.parse({ givenName: 'Awa', familyName: 'ba', nomDeLaMere: '' }),
    ).toMatchObject({ familyName: 'BA', nomDeLaMere: null });
    expect(applySchema.shape.familyName.parse('Ndoye')).toBe('NDOYE');
    expect(registerInputSchema.shape.familyName.parse('Sène')).toBe('SÈNE');
  });

  it('et les fiches des documents, pour la personne comme pour sa mère', () => {
    expect(ficheStagiaireSchema.shape.nom.parse('diallo')).toBe('DIALLO');
    expect(ficheStagiaireSchema.shape.mereNom.parse('Fall')).toBe('FALL');
    expect(ficheStagiaireSchema.shape.prenom.parse('fatou')).toBe('Fatou');
  });
});

describe('ce que la base ne reprend pas', () => {
  /** Un chiffrement qui rend ce qu'on lui donne : le test porte sur la casse. */
  const enc = {
    dechiffrerTexte: (v: string) => v,
  } as unknown as EncryptionService;

  it('la filiation de l’import donne le nom de la mère en capitales', () => {
    expect(lireFiliation('Fils de Moussa et de Awa Diop', 'NDIAYE')).toMatchObject({
      valeur: { prenomDuPere: 'Moussa', prenomDeLaMere: 'Awa', nomDeLaMere: 'DIOP' },
    });
  });

  it('une candidature se relit en capitales, chiffrée ou d’avant le chiffrement', () => {
    const ligne = { tenantId, id: randomUUID(), givenName: 'Awa', familyName: 'Diop' };
    expect(nomsDuCandidat(enc, { ...ligne, cleVersion: null })).toEqual({
      givenName: 'Awa',
      familyName: 'DIOP',
    });
    expect(nomsDuCandidat(enc, { ...ligne, cleVersion: 1 })).toEqual({
      givenName: 'Awa',
      familyName: 'DIOP',
    });
    const complete = { ...ligne, email: 'a@exemple.sn', phone: null, message: null };
    expect(dechiffrerCandidature(enc, { ...complete, cleVersion: 1 }).familyName).toBe('DIOP');
    expect(dechiffrerCandidature(enc, { ...complete, cleVersion: null }).familyName).toBe('DIOP');
  });

  it('l’identité figée d’une fiche se relit en capitales', () => {
    const figee = identiteFigeeSchema.parse({
      agent: {
        prenom: 'Awa',
        nom: 'Diop',
        matricule: 'M-1',
        poste: null,
        personnel: null,
        direction: null,
        directionAbregee: null,
        departement: null,
        service: null,
        email: null,
        evaluateur: { prenom: 'Mariama', nom: 'Cissé', poste: null },
      },
      posteDepuis: null,
      aujourdhui: '2026-12-15',
    });
    expect(figee.agent).toMatchObject({ prenom: 'Awa', nom: 'DIOP' });
    expect(figee.agent.evaluateur).toMatchObject({ prenom: 'Mariama', nom: 'CISSÉ' });
  });
});
