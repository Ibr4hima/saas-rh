/**
 * Les clés d'accès, retirées pour le moment à la demande de la DCH
 * (ADR-0434), par l'API elle-même, sans base.
 *
 * Ce qui compte : l'interrupteur est éteint ; chaque route des clés répond
 * 404 (`auth.cles_fermees`) avant même de demander la session, sans rien
 * toucher derrière elle ; rallumé, tout revient tel qu'avant : la création
 * demande de nouveau la session, la connexion donne son défi.
 */
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLES_D_ACCES_OUVERTES } from '@teranga/contracts';
import { Limiteur } from '../src/common/limiteur';
import { ProblemFilter } from '../src/common/problem';
import { AuthService } from '../src/modules/auth/auth.service';
import { ClesDAccesController, ClesOuvertes } from '../src/modules/auth/cles-d-acces.controller';
import { ClesDAccesService } from '../src/modules/auth/cles-d-acces.service';

/** Ce que les routes ont touché derrière la garde. */
const touche: string[] = [];
const noter =
  (nom: string, valeur: unknown = undefined) =>
  async () => {
    touche.push(nom);
    return valeur;
  };

@Module({
  controllers: [ClesDAccesController],
  providers: [
    {
      provide: ClesDAccesService,
      useValue: {
        exigerUneConnexionRecente: noter('exigerUneConnexionRecente'),
        optionsDeCreation: noter('optionsDeCreation'),
        creer: noter('creer'),
        lister: noter('lister'),
        retirer: noter('retirer'),
        optionsDeConnexion: noter('optionsDeConnexion', {
          jeton: 'jeton-du-defi',
          expiresAt: new Date(Date.now() + 60_000),
          options: {
            challenge: 'defi',
            rpId: 'localhost',
            timeout: 120_000,
            userVerification: 'required',
            allowCredentials: [],
          },
        }),
        seConnecter: noter('seConnecter'),
      },
    },
    { provide: Limiteur, useValue: { compter: noter('limiteur', { bloque: false }) } },
    { provide: AuthService, useValue: { resolveSession: noter('session', null) } },
  ],
})
class ModuleDesCles {}

let app: INestApplication;
let adresse: string;

const appeler = async (methode: string, chemin: string) => {
  const r = await fetch(`${adresse}/auth/cles${chemin}`, {
    method: methode,
    headers: { 'content-type': 'application/json' },
    body: methode === 'GET' || methode === 'DELETE' ? undefined : '{}',
  });
  return { status: r.status, corps: (await r.json()) as { code?: string } };
};

const ROUTES: [string, string][] = [
  ['POST', '/creation/options'],
  ['POST', '/creation'],
  ['GET', ''],
  ['DELETE', '/0193f0a2-7c1d-7e51-9b0a-3c4d5e6f7a8b'],
  ['POST', '/connexion/options'],
  ['POST', '/connexion'],
];

beforeAll(async () => {
  app = await NestFactory.create(ModuleDesCles, { logger: false });
  app.useGlobalFilters(new ProblemFilter());
  await app.listen(0, '127.0.0.1');
  adresse = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

describe('Les clés d’accès, retirées pour le moment (ADR-0434)', () => {
  it('l’interrupteur est éteint : ni le web ni l’API ne proposent de clé', () => {
    expect(CLES_D_ACCES_OUVERTES).toBe(false);
  });

  it('chaque route répond 404 avant la session, sans rien toucher derrière', async () => {
    for (const [methode, chemin] of ROUTES) {
      const r = await appeler(methode, chemin);
      expect({ route: `${methode} ${chemin}`, ...r }).toEqual({
        route: `${methode} ${chemin}`,
        status: 404,
        corps: expect.objectContaining({ code: 'auth.cles_fermees' }),
      });
    }
    expect(touche).toEqual([]);
  });

  it('rallumées, les routes reviennent telles qu’avant', async () => {
    const garde = app.get(ClesOuvertes, { strict: false });
    garde.ouvertes = () => true;
    try {
      // La création demande de nouveau la session, la connexion son défi.
      expect((await appeler('POST', '/creation/options')).corps.code).toBe('auth.session_required');
      const connexion = await appeler('POST', '/connexion/options');
      expect(connexion.status).toBe(200);
      expect(touche).toEqual(['limiteur', 'optionsDeConnexion']);
    } finally {
      garde.ouvertes = () => CLES_D_ACCES_OUVERTES;
    }
  });
});
