/**
 * La connexion durcie (ADR-0392).
 *
 * Ce qui compte : la page où revenir après la connexion n'est jamais un autre
 * site ; un tiers qui enchaîne les mauvais mots de passe sur un compte ne
 * bloque pas les appareils où la personne s'est déjà connectée ; les calculs
 * de mot de passe passent à tour de rôle, et une rafale reçoit 503 au lieu de
 * faire tomber la machine ; une inscription fermée répond sans retenir de
 * connexion à la base ; un compte suspendu perd ses sessions ; un site
 * public suit les règles de la production, NODE_ENV oublié ou non.
 */
import { randomUUID } from 'node:crypto';
import { hash as argonHashDirect } from '@node-rs/argon2';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cheminDeRetour,
  motDePasseCourant,
  passwordShortfall,
  registerInputSchema,
} from '@teranga/contracts';
import { argonHash, occupation } from '../src/common/argon';
import { EncryptionService } from '../src/common/encryption.service';
import {
  ECHECS_PAR_ADRESSE,
  ECHECS_PAR_APPAREIL,
  ECHECS_PAR_COMPTE,
  INSCRIPTIONS_PAR_ADRESSE,
  Limiteur,
  empreinte,
} from '../src/common/limiteur';
import { ProblemException } from '../src/common/problem';
import { envSchema, loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { APPAREIL_COOKIE, appareilDuCompte, jetonDAppareil } from '../src/modules/auth/appareil';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import type { ReinitialisationService } from '../src/modules/auth/reinitialisation.service';

const env = loadEnv();
const tenantId = randomUUID();
const domaine = `durcie-${tenantId.slice(0, 8)}.test.local`;
const MOT_DE_PASSE = 'K8#vQ2!mZp4@Lune';

let ownerPool: Pool;
let db: TenantDb;
let auth: AuthService;
let limiteur: Limiteur;
let ctrl: AuthController;
const enc = new EncryptionService();

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function creerCompte(prenom: string): Promise<{ userId: string; email: string }> {
  const userId = randomUUID();
  const email = `${prenom.toLowerCase()}-${randomUUID().slice(0, 6)}@${domaine}`;
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,$3,$4,'TEST')`,
    [userId, email, await argonHashDirect(MOT_DE_PASSE), prenom],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role)
     VALUES ($1,$2,$3,'employee')`,
    [randomUUID(), tenantId, userId],
  );
  return { userId, email };
}

/** Une requête du navigateur, avec ses cookies et son adresse. */
const requete = (ip: string, cookies: Record<string, string> = {}) =>
  ({ ip, headers: {}, cookies, socket: { remoteAddress: ip } }) as never;

/** Une réponse qui garde les cookies posés. */
function reponse() {
  const poses: Record<string, string> = {};
  const res = {
    setHeader: () => undefined,
    cookie: (nom: string, valeur: string) => void (poses[nom] = valeur),
    clearCookie: () => undefined,
  } as never;
  return { res, poses };
}

const codeDe = async (promesse: Promise<unknown>): Promise<string> => {
  try {
    await promesse;
    return 'ok';
  } catch (e) {
    return e instanceof ProblemException ? e.problem.code : String(e);
  }
};

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  db = new TenantDb();
  auth = new AuthService(db);
  limiteur = new Limiteur(db);
  ctrl = new AuthController(auth, limiteur, {} as ReinitialisationService, enc);
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1, 'Durcie', $2)`, [
    tenantId,
    `durcie-${tenantId.slice(0, 8)}`,
  ]);
});

afterAll(async () => {
  await raw(`DELETE FROM rate_limit_counters WHERE subject LIKE '198.51.100.%' OR bucket = $1`, [
    ECHECS_PAR_APPAREIL.bucket,
  ]).catch(() => undefined);
  await ownerPool?.end();
  await db?.pool.end();
});

describe('la page où revenir après la connexion', () => {
  const site = 'https://rh.apix.sn';

  it('un chemin du site revient tel quel', () => {
    for (const chemin of ['/', '/evaluation-annuelle', '/a/b?c=1#d', '/%2F/x']) {
      expect(cheminDeRetour(chemin, site), chemin).toBe(chemin);
    }
  });

  it('jamais un autre site, même déguisé en chemin', () => {
    for (const piege of [
      '//x.example',
      '/\\x.example',
      '/.//x.example',
      '/..//x.example',
      '/%2e//x.example',
      '/./\\x.example',
      '/a/..//x.example',
      '/\t/x.example',
      'https://x.example/',
      'x.example',
      '',
      null,
      undefined,
    ]) {
      expect(cheminDeRetour(piege, site), JSON.stringify(piege)).toBeNull();
    }
  });
});

describe('un appareil reconnu ne se bloque pas d’ailleurs', () => {
  it('dix mots de passe faux d’un tiers bloquent les appareils inconnus, pas celui de la personne', async () => {
    const lamine = await creerCompte('Lamine');
    const compte = empreinte(lamine.email);
    try {
      // La personne se connecte une fois : son navigateur est reconnu.
      const premiere = reponse();
      await ctrl.login(
        { email: lamine.email, password: MOT_DE_PASSE },
        requete('198.51.100.1'),
        premiere.res,
      );
      const appareil = premiere.poses[APPAREIL_COOKIE]!;
      expect(appareil).toBeTruthy();
      expect(appareilDuCompte(enc, compte, appareil)).not.toBeNull();

      // Un tiers, d'ailleurs, enchaîne les mauvais mots de passe.
      for (let i = 0; i < 10; i++) {
        expect(
          await codeDe(
            ctrl.login(
              { email: lamine.email, password: `Faux${i}!Mot` },
              requete(`198.51.100.${10 + i}`),
              reponse().res,
            ),
          ),
        ).toBe('auth.invalid_credentials');
      }
      expect(
        await codeDe(
          ctrl.login(
            { email: lamine.email, password: MOT_DE_PASSE },
            requete('198.51.100.40'),
            reponse().res,
          ),
        ),
      ).toBe('auth.too_many_attempts');

      // L'appareil de la personne entre toujours.
      const revenue = reponse();
      await ctrl.login(
        { email: lamine.email, password: MOT_DE_PASSE },
        requete('198.51.100.1', { [APPAREIL_COOKIE]: appareil }),
        revenue.res,
      );
      // Déjà reconnu, il ne reçoit pas de nouveau cookie.
      expect(revenue.poses[APPAREIL_COOKIE]).toBeUndefined();
    } finally {
      await limiteur.oublier(ECHECS_PAR_COMPTE, compte);
    }
  });

  it('le cookie d’un autre compte, ou retouché, ne vaut rien', async () => {
    const fatou = await creerCompte('Fatou');
    const ibou = await creerCompte('Ibou');
    const deFatou = jetonDAppareil(enc, empreinte(fatou.email));
    expect(appareilDuCompte(enc, empreinte(ibou.email), deFatou)).toBeNull();
    const [graine, signe] = deFatou.split('.');
    expect(
      appareilDuCompte(enc, empreinte(fatou.email), `${graine}.${signe!.slice(1)}A`),
    ).toBeNull();
    expect(appareilDuCompte(enc, empreinte(fatou.email), `${graine}x.${signe}`)).toBeNull();
    expect(appareilDuCompte(enc, empreinte(fatou.email), 'a'.repeat(500))).toBeNull();
    expect(appareilDuCompte(enc, empreinte(fatou.email), undefined)).toBeNull();
  });

  it('un appareil reconnu garde sa propre limite : dix essais faux, puis il attend aussi', async () => {
    const awa = await creerCompte('Awa');
    const compte = empreinte(awa.email);
    const appareil = jetonDAppareil(enc, compte);
    const graine = appareilDuCompte(enc, compte, appareil)!;
    try {
      for (let i = 0; i < 10; i++) {
        expect(
          await codeDe(
            ctrl.login(
              { email: awa.email, password: `Faux${i}!Mot` },
              requete(`198.51.100.${60 + i}`, { [APPAREIL_COOKIE]: appareil }),
              reponse().res,
            ),
          ),
        ).toBe('auth.invalid_credentials');
      }
      expect(
        await codeDe(
          ctrl.login(
            { email: awa.email, password: MOT_DE_PASSE },
            requete('198.51.100.80', { [APPAREIL_COOKIE]: appareil }),
            reponse().res,
          ),
        ),
      ).toBe('auth.too_many_attempts');
      // Le compteur des appareils inconnus, lui, n'a rien vu.
      expect((await limiteur.consulter(ECHECS_PAR_COMPTE, compte)).bloque).toBe(false);
    } finally {
      await limiteur.oublier(ECHECS_PAR_APPAREIL, `${compte}|${graine}`);
      for (let i = 0; i < 10; i++)
        await limiteur.oublier(ECHECS_PAR_ADRESSE, `198.51.100.${60 + i}`);
    }
  });
});

describe('les calculs de mot de passe, à tour de rôle', () => {
  it('quelques-uns à la fois ; au-delà de la file, 503 tout de suite', async () => {
    const { max } = occupation();
    let auPlus = 0;
    const releve = setInterval(() => (auPlus = Math.max(auPlus, occupation().enCours)), 1);
    try {
      const issues = await Promise.all(
        Array.from({ length: max + 64 + 6 }, () => codeDe(argonHash('Rafale!2026x'))),
      );
      expect(issues.filter((i) => i === 'ok')).toHaveLength(max + 64);
      expect(issues.filter((i) => i === 'auth.occupe')).toHaveLength(6);
    } finally {
      clearInterval(releve);
    }
    expect(auPlus).toBeLessThanOrEqual(max);
    expect(occupation()).toMatchObject({ enCours: 0, enAttente: 0 });
  });
});

describe('l’inscription', () => {
  it('fermée, vingt demandes simultanées répondent toutes sans retenir la base', async () => {
    const debut = Date.now();
    const issues = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        codeDe(
          auth.register(
            {
              organizationName: 'Rafale',
              givenName: 'Lamine',
              familyName: 'TEST',
              email: `rafale-${i}-${randomUUID()}@exemple.sn`,
              password: MOT_DE_PASSE,
            },
            {},
          ),
        ),
      ),
    );
    expect(new Set(issues)).toEqual(new Set(['auth.inscription_fermee']));
    expect(Date.now() - debut).toBeLessThan(5000);
    // La base répond toujours.
    expect((await raw('SELECT 1 AS un')).rows[0]).toEqual({ un: 1 });
  });

  it('dix par heure et par adresse, puis 429', async () => {
    const ip = `198.51.100.${200 + Math.floor(Math.random() * 50)}`;
    const corps = {
      organizationName: 'Rafale',
      givenName: 'Fatou',
      familyName: 'TEST',
      email: `rafale-${randomUUID()}@exemple.sn`,
      password: MOT_DE_PASSE,
    };
    try {
      for (let i = 0; i < 10; i++) {
        expect(await codeDe(ctrl.register(corps, requete(ip), reponse().res))).toBe(
          'auth.inscription_fermee',
        );
      }
      expect(await codeDe(ctrl.register(corps, requete(ip), reponse().res))).toBe(
        'auth.trop_de_demandes',
      );
    } finally {
      await limiteur.oublier(INSCRIPTIONS_PAR_ADRESSE, ip);
    }
  });
});

describe('un compte suspendu', () => {
  it('perd ses sessions ouvertes, comme sa connexion', async () => {
    const ibou = await creerCompte('Ibou');
    const { token } = await auth.login({ email: ibou.email, password: MOT_DE_PASSE }, {});
    expect(await auth.resolveSession(token)).not.toBeNull();
    await raw(`UPDATE users SET status = 'suspended' WHERE id = $1`, [ibou.userId]);
    expect(await auth.resolveSession(token)).toBeNull();
  });
});

describe('un mot de passe courant', () => {
  it('se devine : refusé, même long et varié', () => {
    for (const p of ['Motdepasse2026!', 'Apix@Dakar2026', 'Sénégal@2026!!', 'Azerty123456!']) {
      expect(motDePasseCourant(p), p).toBe(true);
      expect(passwordShortfall(p), p).toMatch(/se devine trop facilement/);
    }
    for (const p of ['K8#vQ2!mZp4@Lune', 'Maison#Bleue2026', 'Correct-Horse-Battery-9']) {
      expect(motDePasseCourant(p), p).toBe(false);
      expect(passwordShortfall(p), p).toBeNull();
    }
    const inscription = registerInputSchema.safeParse({
      organizationName: 'Essai',
      givenName: 'Awa',
      familyName: 'TEST',
      email: 'awa@exemple.sn',
      password: 'Bienvenue2026!',
    });
    expect(inscription.success).toBe(false);
  });
});

describe('un site public suit les règles de la production, NODE_ENV oublié', () => {
  const base = {
    DATABASE_URL: 'postgres://x',
    APP_DATABASE_URL: 'postgres://x',
    DATA_ENCRYPTION_KEY: 'q'.repeat(43) + '=',
  };
  const refus = (e: Record<string, string>) => {
    const r = envSchema.safeParse({ ...base, ...e });
    return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
  };

  it('sans NODE_ENV, un site public exige HTTPS, le proxy et l’inscription fermée', () => {
    const publique = { PUBLIC_WEB_URL: 'http://rh.apix.sn' };
    expect(refus(publique)).toEqual(
      expect.arrayContaining(['TRUST_PROXY', 'COOKIE_SECURE', 'PUBLIC_WEB_URL']),
    );
    expect(
      refus({
        PUBLIC_WEB_URL: 'https://rh.apix.sn',
        COOKIE_SECURE: 'true',
        TRUST_PROXY: 'loopback',
        INSCRIPTION_OUVERTE: 'true',
      }),
    ).toEqual(['INSCRIPTION_OUVERTE']);
    expect(
      refus({
        PUBLIC_WEB_URL: 'https://rh.apix.sn',
        COOKIE_SECURE: 'true',
        TRUST_PROXY: 'loopback',
      }),
    ).toEqual([]);
  });

  it('en local, le développement garde ses réglages', () => {
    expect(refus({ PUBLIC_WEB_URL: 'http://localhost:3002', INSCRIPTION_OUVERTE: 'true' })).toEqual(
      [],
    );
    expect(refus({ PUBLIC_WEB_URL: 'http://192.168.1.20:3002' })).toEqual([]);
  });
});
