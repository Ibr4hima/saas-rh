/**
 * La sécurité de l'API, réglage par réglage : ce que la production refuse
 * au démarrage, qui peut appeler l'API, ce qu'un autre site ne peut pas
 * faire, et ce que chaque réponse dit au navigateur.
 */
import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { controleDOrigine, entetesDeSecurite, originesAutorisees } from '../src/common/securite';
import { envSchema } from '../src/config/env';
import { optionsDuCookie } from '../src/modules/auth/auth.constants';
import { fermeeEnCampagne } from '../src/modules/auth/session.guard';

const base = {
  DATABASE_URL: 'postgres://x',
  APP_DATABASE_URL: 'postgres://x',
  DATA_ENCRYPTION_KEY: 'q'.repeat(43) + '=',
};
const production = {
  ...base,
  NODE_ENV: 'production',
  TRUST_PROXY: 'loopback',
  COOKIE_SECURE: 'true',
  PUBLIC_WEB_URL: 'https://rh.apix.sn',
};
const refus = (env: Record<string, string>) => {
  const r = envSchema.safeParse(env);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
};

describe('la production refuse de démarrer mal réglée', () => {
  it('bien réglée, elle démarre', () => {
    expect(refus(production)).toEqual([]);
  });

  it('sans HTTPS, avec l’inscription ouverte ou une origine en clair : non', () => {
    expect(refus({ ...production, COOKIE_SECURE: 'false' })).toContain('COOKIE_SECURE');
    expect(refus({ ...production, PUBLIC_WEB_URL: 'http://rh.apix.sn' })).toContain(
      'PUBLIC_WEB_URL',
    );
    expect(refus({ ...production, INSCRIPTION_OUVERTE: 'true' })).toContain('INSCRIPTION_OUVERTE');
    expect(refus({ ...production, CORS_ORIGINS: 'http://autre.apix.sn' })).toContain(
      'CORS_ORIGINS',
    );
  });

  it('le développement garde ses réglages de confort', () => {
    expect(refus({ ...base, COOKIE_SECURE: 'false', INSCRIPTION_OUVERTE: 'true' })).toEqual([]);
  });

  it('une origine se donne entière, sans chemin', () => {
    expect(refus({ ...base, CORS_ORIGINS: 'https://a.apix.sn/chemin' })).toContain('CORS_ORIGINS');
  });
});

describe('qui peut appeler l’API', () => {
  it('en production : le portail, et ce qu’on nomme ; rien de local', () => {
    const env = envSchema.parse({ ...production, CORS_ORIGINS: 'https://intranet.apix.sn' });
    expect(originesAutorisees(env).sort()).toEqual([
      'https://intranet.apix.sn',
      'https://rh.apix.sn',
    ]);
  });

  it('en développement : les ports locaux en plus', () => {
    expect(originesAutorisees(envSchema.parse(base))).toEqual(
      expect.arrayContaining(['http://localhost:3002', 'http://localhost:3000']),
    );
  });
});

/** Une requête, et ce que le contrôle en fait : `suite` ou un refus. */
function passer(method: string, headers: Record<string, string>) {
  let statut = 0;
  let suite = false;
  const res = {
    status(s: number) {
      statut = s;
      return res;
    },
    type: () => res,
    json: () => res,
  } as unknown as Response;
  controleDOrigine(['https://rh.apix.sn'])({ method, headers } as Request, res, (() => {
    suite = true;
  }) as NextFunction);
  return suite ? 'passe' : statut;
}

describe('un autre site ne fait pas agir une session', () => {
  it('un geste venu du portail passe', () => {
    expect(passer('POST', { origin: 'https://rh.apix.sn', 'sec-fetch-site': 'same-site' })).toBe(
      'passe',
    );
  });

  it('un geste venu d’ailleurs est refusé, quelle que soit la méthode', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(passer(method, { origin: 'https://attaquant.example' })).toBe(403);
    }
    expect(passer('POST', { 'sec-fetch-site': 'cross-site' })).toBe(403);
    expect(passer('POST', { origin: 'null' })).toBe(403);
  });

  it('une lecture passe : elle ne change rien', () => {
    expect(passer('GET', { origin: 'https://attaquant.example' })).toBe('passe');
  });

  it('un outil sans navigateur passe : il ne porte le cookie de personne', () => {
    expect(passer('POST', {})).toBe('passe');
  });
});

describe('ce que chaque réponse dit au navigateur', () => {
  const entetes = (secure: boolean) => {
    const poses: Record<string, string> = {};
    entetesDeSecurite({ COOKIE_SECURE: secure })(
      {} as Request,
      { setHeader: (k: string, v: string) => (poses[k.toLowerCase()] = v) } as unknown as Response,
      (() => undefined) as NextFunction,
    );
    return poses;
  };

  it('ni cadre, ni devinette, ni cache, ni référent', () => {
    expect(entetes(false)).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'cross-origin-resource-policy': 'same-site',
    });
    expect(entetes(false)['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  it('en HTTPS, le navigateur ne revient jamais en clair', () => {
    expect(entetes(false)).not.toHaveProperty('strict-transport-security');
    expect(entetes(true)['strict-transport-security']).toMatch(/max-age=\d{8}; includeSubDomains/);
  });

  it('le cookie de session : illisible par la page, envoyé par le seul site', () => {
    expect(optionsDuCookie()).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/' });
  });
});

describe('un chiffré se lit entier, ou pas du tout', () => {
  const enc = new EncryptionService();

  it('un tag raccourci est refusé, même juste (ADR-0288)', () => {
    const stocke = enc.encrypt('1234567890123');
    expect(enc.decrypt(stocke)).toBe('1234567890123');
    const [v, iv, tag, chiffre] = stocke.split(':') as [string, string, string, string];
    const court = Buffer.from(tag, 'base64').subarray(0, 4).toString('base64');
    expect(() => enc.decrypt([v, iv, court, chiffre].join(':'))).toThrow(/invalide/);
    expect(() => enc.decrypt(`${stocke}:de-trop`)).toThrow(/invalide/);
  });

  it('une valeur vide se chiffre et se relit', () => {
    expect(enc.decrypt(enc.encrypt(''))).toBe('');
  });
});

describe('en campagne, l’API se ferme comme les écrans (ADR-0290)', () => {
  const agent = { role: 'employee', campagne: 2026 } as SessionUser;

  it('un agent n’a que sa session, la campagne, la déconnexion et la boîte de sa cloche', () => {
    for (const ouvert of [
      '/v1/me',
      '/v1/campagne',
      '/v1/campagne/equipe/x/pdf',
      '/v1/auth/logout',
      '/v1/auth/cles/creation',
      // La boîte de la cloche, où ne paraît que la campagne (ADR-0373).
      '/v1/notifications',
      '/v1/notifications/0193f0a2-7c1d-7e51-9b0a-3c4d5e6f7a8b/read',
      '/v1/notifications/read-all',
      '/v1/notifications/archive',
      '/v1/notifications/unarchive',
      '/v1/notifications/archive-all',
      '/v1/notifications/clear',
    ]) {
      expect(fermeeEnCampagne(agent, ouvert), ouvert).toBe(false);
    }
    for (const ferme of [
      '/v1/employees',
      '/v1/me/documents',
      '/v1/campagnes',
      '/v1/leave-requests',
      '/v1/notifications/reglages',
      '/v1/notifications/reglages/sujets',
      '/v1/notifications-x',
      '/v1/org-units',
    ]) {
      expect(fermeeEnCampagne(agent, ferme), ferme).toBe(true);
    }
  });

  it('l’administration garde toute l’API ; hors campagne, rien ne change', () => {
    expect(fermeeEnCampagne({ ...agent, role: 'admin' }, '/v1/employees')).toBe(false);
    expect(fermeeEnCampagne({ ...agent, campagne: null }, '/v1/employees')).toBe(false);
  });
});
