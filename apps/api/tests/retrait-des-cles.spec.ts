/**
 * Les clés d'accès du compte, et le retrait de celle d'un appareil perdu
 * (ADR-0405), avec la base.
 *
 * Ce qui compte : la liste ne montre que les clés du compte ; une clé
 * retirée n'ouvre plus rien, et les autres sessions du compte se ferment
 * avec elle ; le retrait demande une connexion récente ; un compte qui ne
 * s'ouvre qu'avec une clé garde la dernière, même sous deux retraits à la
 * fois.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '@teranga/contracts';
import { fermeeEnCampagne } from '../src/common/campagne-ouverte';
import { fermeeSansCle } from '../src/common/cle-exigee';
import { EncryptionService } from '../src/common/encryption.service';
import { ProblemException } from '../src/common/problem';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { SESSION_COOKIE } from '../src/modules/auth/auth.constants';
import { AuthService } from '../src/modules/auth/auth.service';
import { ClesDAccesController } from '../src/modules/auth/cles-d-acces.controller';
import { ClesDAccesService } from '../src/modules/auth/cles-d-acces.service';
import { ConnexionParCodeService } from '../src/modules/auth/connexion-par-code.service';
import { nomDeLAppareil } from '../src/modules/auth/nom-de-l-appareil';
import { hashToken } from '../src/modules/portal/invitation';
import { Appareil, ORIGINE, RP_ID } from './appareil-de-test';

const env = loadEnv();
const tenantId = randomUUID();
const marque = tenantId.slice(0, 8);
const meta = { ip: '10.0.0.3', userAgent: 'test' };
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const WINDOWS_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

let ownerPool: Pool;
let db: TenantDb;
let auth: AuthService;
let service: ClesDAccesService;
const enc = new EncryptionService();
const jetons = new Set<string>();

async function raw(q: string, params: unknown[] = []) {
  return ownerPool.query(q, params as never[]);
}

async function refus(p: Promise<unknown>): Promise<{ status: number; code: string }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ProblemException) return { status: e.problem.status, code: e.problem.code };
    throw e;
  }
  throw new Error('Aucun refus');
}

/** Un compte de l'organisation, sa session ouverte par une clé. */
async function creerCompte(
  prenom: string,
  role: 'employee' | 'admin' = 'employee',
): Promise<{ userId: string; user: SessionUser; jeton: string }> {
  const userId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1, $2, NULL, $3, 'Kerbal')`,
    [userId, `${prenom.toLowerCase()}-${marque}@apix.sn`, prenom],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,$4)`,
    [randomUUID(), tenantId, userId, role],
  );
  const session = await auth.issueSession(userId, tenantId, meta, 'cle');
  return { userId, user: session.user, jeton: session.token };
}

/** Une clé créée sur cet appareil, depuis ce navigateur. */
async function creerUneCle(
  user: SessionUser,
  navigateur?: string,
): Promise<{ appareil: Appareil; id: string }> {
  const appareil = new Appareil();
  const d = await service.optionsDeCreation(user);
  jetons.add(d.jeton);
  await service.creer(d.jeton, user, appareil.creer(d.options.challenge), undefined, navigateur);
  const { rows } = await raw(`SELECT id FROM cles_d_acces WHERE identifiant = $1`, [
    appareil.identifiant.toString('base64url'),
  ]);
  return { appareil, id: (rows[0] as { id: string }).id };
}

async function seConnecter(appareil: Appareil) {
  const d = await service.optionsDeConnexion();
  jetons.add(d.jeton);
  return service.seConnecter(d.jeton, appareil.presenter(d.options.challenge), meta);
}

async function sessionOuverte(jeton: string): Promise<boolean> {
  const { rows } = await raw(`SELECT revoked_at FROM sessions WHERE token_hash = $1`, [
    hashToken(jeton),
  ]);
  return (rows[0] as { revoked_at: Date | null }).revoked_at === null;
}

async function vider() {
  const { rows } = await raw(`SELECT id FROM users WHERE email LIKE $1`, [`%-${marque}@apix.sn`]);
  const ids = rows.map((r: { id: string }) => r.id);
  await raw(`DELETE FROM audit_log WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM user_tenant_memberships WHERE tenant_id = $1`, [tenantId]);
  await raw(`DELETE FROM sessions WHERE user_id = ANY($1::uuid[])`, [ids]);
  await raw(`DELETE FROM defis_de_cle WHERE jeton_hash = ANY($1::text[])`, [
    [...jetons].map(hashToken),
  ]);
  await raw(`DELETE FROM cles_d_acces WHERE user_id = ANY($1::uuid[])`, [ids]);
  await raw(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [ids]);
  jetons.clear();
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  auth = new AuthService(db);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'APIX Test',$2)`, [
    tenantId,
    `retrait-${marque}`,
  ]);
});

beforeEach(async () => {
  await vider();
  const comptes = new ConnexionParCodeService(db, enc, auth);
  service = new ClesDAccesService(db, enc, auth, comptes);
  service.site = () => ({ rpId: RP_ID, origines: [ORIGINE] });
});

afterAll(async () => {
  await vider();
  await raw(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
  await db?.pool.end();
  await ownerPool?.end();
});

describe('le nom de l’appareil d’une clé', () => {
  it('se lit dans l’en-tête du navigateur, ou ne se dit pas', () => {
    expect(nomDeLAppareil(IPHONE)).toBe('iPhone · Safari');
    expect(nomDeLAppareil(WINDOWS_EDGE)).toBe('Windows · Edge');
    expect(
      nomDeLAppareil(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe('Mac · Chrome');
    expect(
      nomDeLAppareil(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Android · Samsung Internet');
    expect(
      nomDeLAppareil(
        'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
      ),
    ).toBe('Linux · Firefox');
    expect(nomDeLAppareil('curl/8.5.0')).toBeNull();
    expect(nomDeLAppareil('')).toBeNull();
    expect(nomDeLAppareil(undefined)).toBeNull();
  });

  it('s’écrit à la création de la clé', async () => {
    const awa = await creerCompte('Awa');
    const { id } = await creerUneCle(awa.user, IPHONE);
    const { rows } = await raw(`SELECT appareil FROM cles_d_acces WHERE id = $1`, [id]);
    expect(rows).toEqual([{ appareil: 'iPhone · Safari' }]);
  });
});

describe('la liste des clés du compte', () => {
  it('ne montre que les clés du compte, la plus récente d’abord, sans cache', async () => {
    const awa = await creerCompte('Awa');
    const ibou = await creerCompte('Ibou');
    const premiere = await creerUneCle(awa.user, IPHONE);
    const seconde = await creerUneCle(awa.user, WINDOWS_EDGE);
    await creerUneCle(ibou.user, IPHONE);
    await raw(`UPDATE cles_d_acces SET created_at = now() - interval '2 days' WHERE id = $1`, [
      premiere.id,
    ]);
    await seConnecter(premiere.appareil);

    const entetes: Record<string, string> = {};
    const res = { setHeader: (nom: string, valeur: string) => (entetes[nom] = valeur) };
    const liste = await ClesDAccesController.prototype.lister.call(
      { service },
      { sessionUser: awa.user, cookies: { [SESSION_COOKIE]: awa.jeton } } as never,
      res as never,
    );
    expect(entetes['Cache-Control']).toBe('no-store');
    expect(liste).toMatchObject({
      obligatoire: false,
      connexionRecente: true,
      rpId: RP_ID,
      poignee: service.poignee(awa.userId),
    });
    expect(liste.cles.map((c) => c.id)).toEqual([seconde.id, premiere.id]);
    expect(liste.cles[0]).toMatchObject({
      appareil: 'Windows · Edge',
      utiliseeLe: null,
      identifiant: seconde.appareil.identifiant.toString('base64url'),
    });
    expect(liste.cles[1]?.appareil).toBe('iPhone · Safari');
    expect(liste.cles[1]?.utiliseeLe).not.toBeNull();
  });
});

describe('le retrait d’une clé', () => {
  it('la clé n’ouvre plus rien, et les autres sessions du compte se ferment', async () => {
    const awa = await creerCompte('Awa');
    const perdue = await creerUneCle(awa.user, IPHONE);
    const gardee = await creerUneCle(awa.user, WINDOWS_EDGE);
    // La session que l'appareil perdu garde ouverte.
    const surLAppareilPerdu = await seConnecter(perdue.appareil);

    expect(await service.retirer(awa.user, perdue.id, awa.jeton)).toEqual({ sessionsFermees: 1 });
    expect(await sessionOuverte(surLAppareilPerdu.token)).toBe(false);
    expect(await sessionOuverte(awa.jeton)).toBe(true);
    expect(await refus(seConnecter(perdue.appareil))).toEqual({
      status: 401,
      code: 'auth.cle_inconnue',
    });
    // L'autre clé ouvre toujours le compte.
    const encore = await seConnecter(gardee.appareil);
    expect(encore.user.userId).toBe(awa.userId);
  });

  it('ne touche jamais la clé d’un autre compte', async () => {
    const awa = await creerCompte('Awa');
    const ibou = await creerCompte('Ibou');
    const sienne = await creerUneCle(ibou.user, IPHONE);
    expect(await refus(service.retirer(awa.user, sienne.id, awa.jeton))).toEqual({
      status: 404,
      code: 'auth.cle_introuvable',
    });
    const { rows } = await raw(`SELECT 1 FROM cles_d_acces WHERE id = $1`, [sienne.id]);
    expect(rows).toHaveLength(1);
    expect(await sessionOuverte(ibou.jeton)).toBe(true);
  });

  it('demande une connexion récente, comme la création (ADR-0288)', async () => {
    const awa = await creerCompte('Awa');
    const cle = await creerUneCle(awa.user, IPHONE);
    await raw(
      `UPDATE sessions SET created_at = now() - interval '16 minutes' WHERE token_hash = $1`,
      [hashToken(awa.jeton)],
    );
    expect(await refus(service.retirer(awa.user, cle.id, awa.jeton))).toEqual({
      status: 403,
      code: 'auth.connexion_recente',
    });
    expect(await refus(service.retirer(awa.user, cle.id, undefined))).toEqual({
      status: 403,
      code: 'auth.connexion_recente',
    });
    expect((await service.lister(awa.user, awa.jeton)).connexionRecente).toBe(false);
    const { rows } = await raw(`SELECT 1 FROM cles_d_acces WHERE id = $1`, [cle.id]);
    expect(rows).toHaveLength(1);
  });

  it('un compte qui ne s’ouvre qu’avec une clé garde la dernière (ADR-0399)', async () => {
    const lamine = await creerCompte('Lamine', 'admin');
    const une = await creerUneCle(lamine.user, IPHONE);
    expect((await service.lister(lamine.user, lamine.jeton)).obligatoire).toBe(true);
    expect(await refus(service.retirer(lamine.user, une.id, lamine.jeton))).toEqual({
      status: 409,
      code: 'auth.derniere_cle',
    });
    const autre = await creerUneCle(lamine.user, WINDOWS_EDGE);
    await service.retirer(lamine.user, une.id, lamine.jeton);
    expect(await refus(service.retirer(lamine.user, autre.id, lamine.jeton))).toEqual({
      status: 409,
      code: 'auth.derniere_cle',
    });
    // Un agent, qui a son mot de passe, peut retirer la dernière.
    const fatou = await creerCompte('Fatou');
    const sienne = await creerUneCle(fatou.user, IPHONE);
    expect(await service.retirer(fatou.user, sienne.id, fatou.jeton)).toEqual({
      sessionsFermees: 0,
    });
  });

  it('deux retraits à la fois laissent au compte sa dernière clé', async () => {
    const lamine = await creerCompte('Lamine', 'admin');
    const une = await creerUneCle(lamine.user, IPHONE);
    const autre = await creerUneCle(lamine.user, WINDOWS_EDGE);
    const issues = await Promise.allSettled([
      service.retirer(lamine.user, une.id, lamine.jeton),
      service.retirer(lamine.user, autre.id, lamine.jeton),
    ]);
    expect(issues.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
    const refuse = issues.find((i) => i.status === 'rejected') as PromiseRejectedResult;
    expect((refuse.reason as ProblemException).problem.code).toBe('auth.derniere_cle');
    const { rows } = await raw(`SELECT 1 FROM cles_d_acces WHERE user_id = $1`, [lamine.userId]);
    expect(rows).toHaveLength(1);
  });
});

describe('les portes de la liste et du retrait', () => {
  it('s’ouvrent en campagne, et restent fermées sans la clé d’accès exigée', () => {
    const agent = { campagne: 2026, role: 'employee' } as SessionUser;
    const id = randomUUID();
    expect(fermeeEnCampagne(agent, '/v1/auth/cles')).toBe(false);
    expect(fermeeEnCampagne(agent, `/v1/auth/cles/${id}`)).toBe(false);
    for (const cleDAcces of ['a_presenter', 'a_creer'] as const) {
      const session = { cleDAcces } as SessionUser;
      expect(fermeeSansCle(session, '/v1/auth/cles')).toBe(true);
      expect(fermeeSansCle(session, `/v1/auth/cles/${id}`)).toBe(true);
    }
  });
});
