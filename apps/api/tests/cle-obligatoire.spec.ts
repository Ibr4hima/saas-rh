/**
 * La clé d'accès obligatoire des comptes d'administration et de la DCH
 * (ADR-0399).
 *
 * Ce qui compte : le mot de passe juste d'un tel compte n'ouvre aucune
 * session ; une session venue du courriel ne sert qu'à créer la clé, et la
 * clé créée la libère ; une session du seul mot de passe (d'avant la règle)
 * n'ouvre plus que le compte et la déconnexion ; un agent se connecte comme
 * avant.
 */
import { randomUUID } from 'node:crypto';
import { hash as argonHash } from '@node-rs/argon2';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compteAPrivileges, type SessionUser } from '@teranga/contracts';
import { fermeeSansCle } from '../src/common/cle-exigee';
import { EncryptionService } from '../src/common/encryption.service';
import { Limiteur } from '../src/common/limiteur';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { SESSION_COOKIE } from '../src/modules/auth/auth.constants';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService, cleDAccesExigee } from '../src/modules/auth/auth.service';
import { ClesDAccesService } from '../src/modules/auth/cles-d-acces.service';
import { ConnexionParCodeService } from '../src/modules/auth/connexion-par-code.service';
import type { ReinitialisationService } from '../src/modules/auth/reinitialisation.service';
import { SessionGuard } from '../src/modules/auth/session.guard';
import { Appareil, ORIGINE, RP_ID } from './appareil-de-test';

const env = loadEnv();
const tenantId = randomUUID();
const domaine = `cle-${tenantId.slice(0, 8)}.test.local`;
const MOT_DE_PASSE = 'MotDePasseDeTest1!';
const meta = { ip: '10.0.0.3', userAgent: 'test' };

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

async function refus(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof ProblemException) return e.problem;
    throw e;
  }
  throw new Error('Aucun refus');
}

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
    `cle-${tenantId.slice(0, 8)}`,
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

describe('qui doit présenter sa clé (ADR-0399)', () => {
  it('les comptes d’administration et de la DCH ; pas un agent', () => {
    expect(compteAPrivileges({ role: 'admin', capacites: [] })).toBe(true);
    expect(compteAPrivileges({ role: 'employee', dirigeLaDCH: true })).toBe(true);
    expect(compteAPrivileges({ role: 'employee', capacites: ['pilotage'] })).toBe(true);
    expect(compteAPrivileges({ role: 'employee', capacites: [] })).toBe(false);
    expect(compteAPrivileges(null)).toBe(false);
  });

  it('ce que la session doit encore apporter, selon ce qui l’a ouverte', () => {
    expect(cleDAccesExigee(false, 'mot_de_passe')).toBeNull();
    expect(cleDAccesExigee(true, 'cle')).toBeNull();
    expect(cleDAccesExigee(true, 'courriel')).toBe('a_creer');
    expect(cleDAccesExigee(true, 'mot_de_passe')).toBe('a_presenter');
    expect(cleDAccesExigee(true, null)).toBe('a_presenter');
  });

  it('sans sa clé, une session n’ouvre que son compte et la déconnexion ; venue du courriel, la création de la clé', () => {
    const avec = (cleDAcces: SessionUser['cleDAcces'] | undefined) =>
      ({ cleDAcces }) as SessionUser;
    for (const chemin of ['/v1/me', '/v1/auth/logout']) {
      expect(fermeeSansCle(avec('a_presenter'), chemin)).toBe(false);
      expect(fermeeSansCle(avec('a_creer'), chemin)).toBe(false);
    }
    for (const chemin of ['/v1/auth/cles/creation/options', '/v1/auth/cles/creation']) {
      expect(fermeeSansCle(avec('a_presenter'), chemin)).toBe(true);
      expect(fermeeSansCle(avec('a_creer'), chemin)).toBe(false);
    }
    for (const chemin of ['/v1/campagne', '/v1/campagne/dch', '/v1/employees', '/v1/me/x']) {
      expect(fermeeSansCle(avec('a_creer'), chemin)).toBe(true);
      expect(fermeeSansCle(avec('a_presenter'), chemin)).toBe(true);
    }
    expect(fermeeSansCle(avec(null), '/v1/campagne')).toBe(false);
    expect(fermeeSansCle(avec(undefined), '/v1/campagne')).toBe(false);
  });
});

describe('la connexion par mot de passe (ADR-0399)', () => {
  it('le mot de passe juste d’un compte d’administration n’ouvre aucune session, et dit quoi faire', async () => {
    const admin = await creerCompte('Lamine', 'admin');
    const sansCle = await refus(auth.login({ email: admin.email, password: MOT_DE_PASSE }, meta));
    expect(sansCle).toMatchObject({
      status: 403,
      code: 'auth.cle_exigee',
      title: 'Créez d’abord votre clé d’accès',
    });
    expect(sansCle.detail).toContain('Mot de passe oublié');
    await raw(
      `INSERT INTO cles_d_acces (id, user_id, identifiant, cle_publique, algorithme)
       VALUES ($1,$2,$3,'\\x00',-7)`,
      [randomUUID(), admin.userId, `cle-${randomUUID()}`],
    );
    expect(
      await refus(auth.login({ email: admin.email, password: MOT_DE_PASSE }, meta)),
    ).toMatchObject({
      status: 403,
      code: 'auth.cle_exigee',
      title: 'Connectez-vous avec votre clé d’accès',
    });
    const { rows } = await raw(`SELECT count(*)::int AS n FROM sessions WHERE user_id = $1`, [
      admin.userId,
    ]);
    expect(rows[0].n).toBe(0);
  });

  it('un agent se connecte comme avant, sans rien d’exigé', async () => {
    const agent = await creerCompte('Fatou', 'employee');
    const { user } = await auth.login({ email: agent.email, password: MOT_DE_PASSE }, meta);
    expect(user.cleDAcces).toBeNull();
  });
});

describe('les sessions d’un compte d’administration (ADR-0399)', () => {
  it('chaque preuve, son état ; une session d’avant la règle vaut le mot de passe seul', async () => {
    const admin = await creerCompte('Ibou', 'admin');
    const etat = async (preuve: 'cle' | 'courriel' | 'mot_de_passe') =>
      (await auth.issueSession(admin.userId, tenantId, meta, preuve)).user.cleDAcces;
    expect(await etat('cle')).toBeNull();
    expect(await etat('courriel')).toBe('a_creer');
    expect(await etat('mot_de_passe')).toBe('a_presenter');
    const { token } = await auth.issueSession(admin.userId, tenantId, meta, 'cle');
    await raw(`UPDATE sessions SET preuve = NULL WHERE user_id = $1`, [admin.userId]);
    expect((await auth.resolveSession(token))?.cleDAcces).toBe('a_presenter');
  });

  it('la garde laisse le compte et la déconnexion, pas le reste', async () => {
    const admin = await creerCompte('Awa', 'admin');
    const { token } = await auth.issueSession(admin.userId, tenantId, meta, 'mot_de_passe');
    expect(await passe(token, '/v1/me')).toBe(true);
    expect(await refus(passe(token, '/v1/campagne/administration'))).toMatchObject({
      status: 403,
      code: 'auth.cle_exigee',
    });
    const parCle = await auth.issueSession(admin.userId, tenantId, meta, 'cle');
    expect(await passe(parCle.token, '/v1/campagne/administration')).toBe(true);
  });

  it('venue du courriel, la session crée sa clé, puis s’ouvre sans se reconnecter', async () => {
    const admin = await creerCompte('Moussa', 'admin');
    const enc = new EncryptionService();
    const service = new ClesDAccesService(
      db,
      enc,
      auth,
      new ConnexionParCodeService(db, enc, auth),
    );
    service.site = () => ({ rpId: RP_ID, origines: [ORIGINE] });
    const { token, user } = await auth.issueSession(admin.userId, tenantId, meta, 'courriel');
    expect(user.cleDAcces).toBe('a_creer');
    expect(await refus(passe(token, '/v1/campagne'))).toMatchObject({ code: 'auth.cle_exigee' });
    expect(await passe(token, '/v1/auth/cles/creation/options')).toBe(true);

    const d = await service.optionsDeCreation(user);
    await service.creer(d.jeton, user, new Appareil().creer(d.options.challenge), token);
    expect((await auth.resolveSession(token))?.cleDAcces).toBeNull();
    expect(await passe(token, '/v1/campagne')).toBe(true);
  });

  it('après le lien de « Mot de passe oublié » : une session pour la clé au compte d’administration, rien à l’agent', async () => {
    const admin = await creerCompte('Coumba', 'admin');
    const agent = await creerCompte('Daba', 'employee');
    const session = await auth.sessionPourLaCle(admin.userId, tenantId, meta);
    expect(session?.user.cleDAcces).toBe('a_creer');
    expect(await auth.sessionPourLaCle(agent.userId, tenantId, meta)).toBeNull();
  });

  it('la route du lien : la session et son cookie au compte d’administration, 204 à l’agent', async () => {
    const admin = await creerCompte('Awa2', 'admin');
    const agent = await creerCompte('Fatou2', 'employee');
    const reponse = () => {
      const r = { code: 0, cookies: [] as string[] };
      return {
        r,
        res: {
          status: (c: number) => void (r.code = c),
          cookie: (nom: string) => void r.cookies.push(nom),
          setHeader: () => undefined,
        } as never,
      };
    };
    for (const [qui, attendu] of [
      [admin, 200],
      [agent, 204],
    ] as const) {
      const reinit = {
        enregistrer: async () => ({ email: qui.email, userId: qui.userId, tenantId }),
      } as unknown as ReinitialisationService;
      const ctrl = new AuthController(auth, new Limiteur(db), reinit, new EncryptionService());
      const { r, res } = reponse();
      const corps = await ctrl.reinitialiser(
        'x'.repeat(43),
        { password: 'UnNouveauSecret2026!' },
        { ip: '10.0.0.9', headers: {} } as never,
        res,
      );
      expect(r.code).toBe(attendu);
      if (attendu === 200) {
        expect(corps?.user.cleDAcces).toBe('a_creer');
        expect(r.cookies).toContain(SESSION_COOKIE);
      } else {
        expect(corps).toBeUndefined();
        expect(r.cookies).toEqual([]);
      }
    }
  });
});
