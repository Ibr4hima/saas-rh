/**
 * La clé d'accès, un choix pour chaque compte, l'administration et la DCH
 * comprises (ADR-0413, qui révise l'ADR-0399), avec la base.
 *
 * Ce qui compte : le mot de passe juste d'un compte d'administration ouvre
 * sa session, qu'il ait une clé ou non ; une session du mot de passe, même
 * ouverte avant que la session ne garde sa preuve, passe partout où son
 * compte a droit ; le lien de « Mot de passe oublié » renvoie à la
 * connexion, sans ouvrir de session, pour chaque compte.
 */
import { randomUUID } from 'node:crypto';
import { hash as argonHash } from '@node-rs/argon2';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EncryptionService } from '../src/common/encryption.service';
import { Limiteur } from '../src/common/limiteur';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { SESSION_COOKIE } from '../src/modules/auth/auth.constants';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import type { ReinitialisationService } from '../src/modules/auth/reinitialisation.service';
import { SessionGuard } from '../src/modules/auth/session.guard';

const env = loadEnv();
const tenantId = randomUUID();
const domaine = `facultative-${tenantId.slice(0, 8)}.test.local`;
const MOT_DE_PASSE = 'MotDePasseDeTest1!';
const meta = { ip: '10.0.0.4', userAgent: 'test' };

let ownerPool: Pool;
let db: TenantDb;
let auth: AuthService;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function creerCompte(
  prenom: string,
  role: 'admin' | 'employee',
): Promise<{ userId: string; email: string }> {
  const userId = randomUUID();
  const email = `${prenom.toLowerCase()}@${domaine}`;
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,$3,$4,'Test')`,
    [userId, email, await argonHash(MOT_DE_PASSE), prenom],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,$4)`,
    [randomUUID(), tenantId, userId, role],
  );
  return { userId, email };
}

const sessionsDe = async (userId: string) =>
  (
    await raw(`SELECT preuve FROM sessions WHERE user_id = $1 AND revoked_at IS NULL`, [userId])
  ).rows.map((r: { preuve: string | null }) => r.preuve);

/** La garde de session, telle qu'une requête sur ce chemin la rencontre. */
const passe = (jeton: string, chemin: string) =>
  new SessionGuard(auth).canActivate({
    switchToHttp: () => ({
      getRequest: () => ({ cookies: { [SESSION_COOKIE]: jeton }, headers: {}, path: chemin }),
    }),
  } as never);

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  auth = new AuthService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'APIX Test',$2)`, [
    tenantId,
    `facultative-${tenantId.slice(0, 8)}`,
  ]);
});

afterAll(async () => {
  const { rows } = await raw(`SELECT id FROM users WHERE email LIKE $1`, [`%@${domaine}`]);
  const ids = rows.map((r: { id: string }) => r.id);
  await raw(`DELETE FROM audit_log WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM user_tenant_memberships WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM sessions WHERE user_id = ANY($1::uuid[])`, [ids]);
  await raw(`DELETE FROM cles_d_acces WHERE user_id = ANY($1::uuid[])`, [ids]);
  await raw(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('la connexion par mot de passe (ADR-0413)', () => {
  it('ouvre la session d’un compte d’administration, sans clé comme avec une clé', async () => {
    const admin = await creerCompte('Lamine', 'admin');
    const sansCle = await auth.login({ email: admin.email, password: MOT_DE_PASSE }, meta);
    expect(sansCle.token).toBeTruthy();
    expect(sansCle.user.role).toBe('admin');
    expect(sansCle.user).not.toHaveProperty('cleDAcces');

    await raw(
      `INSERT INTO cles_d_acces (id, user_id, identifiant, cle_publique, algorithme)
       VALUES ($1,$2,$3,'\\x00',-7)`,
      [randomUUID(), admin.userId, `cle-${randomUUID()}`],
    );
    const avecCle = await auth.login({ email: admin.email, password: MOT_DE_PASSE }, meta);
    expect(avecCle.token).toBeTruthy();
    expect(await sessionsDe(admin.userId)).toEqual(['mot_de_passe', 'mot_de_passe']);
  });

  it('et celle d’un agent, comme avant', async () => {
    const agent = await creerCompte('Fatou', 'employee');
    const { token, user } = await auth.login({ email: agent.email, password: MOT_DE_PASSE }, meta);
    expect(token).toBeTruthy();
    expect(user.role).toBe('employee');
  });
});

describe('les sessions d’un compte d’administration (ADR-0413)', () => {
  it('passent la garde quelle que soit leur preuve, ou sans preuve', async () => {
    const admin = await creerCompte('Awa', 'admin');
    for (const preuve of ['mot_de_passe', 'courriel', 'cle'] as const) {
      const { token } = await auth.issueSession(admin.userId, tenantId, meta, preuve);
      expect(await passe(token, '/v1/me')).toBe(true);
      expect(await passe(token, '/v1/campagne/administration')).toBe(true);
    }
    // Une session ouverte avant que la session ne garde sa preuve.
    const { token } = await auth.issueSession(admin.userId, tenantId, meta, 'mot_de_passe');
    await raw(`UPDATE sessions SET preuve = NULL WHERE user_id = $1`, [admin.userId]);
    expect(await passe(token, '/v1/campagne/administration')).toBe(true);
  });
});

describe('le lien de « Mot de passe oublié » (ADR-0413)', () => {
  it('renvoie à la connexion sans ouvrir de session, pour chaque compte', async () => {
    const admin = await creerCompte('Coumba', 'admin');
    const agent = await creerCompte('Daba', 'employee');
    for (const qui of [admin, agent]) {
      const reinit = {
        enregistrer: async () => ({ email: qui.email }),
      } as unknown as ReinitialisationService;
      const ctrl = new AuthController(auth, new Limiteur(db), reinit, new EncryptionService());
      expect(
        await ctrl.reinitialiser('x'.repeat(43), { password: 'UnNouveauSecret2026!' }),
      ).toBeUndefined();
      expect(await sessionsDe(qui.userId)).toEqual([]);
    }
  });
});
