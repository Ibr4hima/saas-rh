/**
 * Les réponses compressées (ADR-0450) : au-delà d'un kilo-octet, en brotli
 * ou en gzip selon le navigateur ; en deçà, telles quelles. Les archives et
 * les PDF, déjà compressés, partent tels quels, et l'archive envoyée à son
 * rythme (cf. `ecrireDansLaReponse`) va à son terme.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import express, { type Response } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compressionDesReponses, SEUIL_DE_COMPRESSION } from '../src/common/compression';

/** Un suivi de quatre cents fiches, ou presque. */
const SUIVI = {
  fiches: Array.from({ length: 400 }, (_, i) => ({
    employeeId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    prenom: 'Prénom',
    nom: `NOM ${i}`,
    poste: 'Chargé de mission',
    auto: 'transmise',
    evaluation: 'en cours',
  })),
};

const ARCHIVE = 2 * 1024 * 1024;

/** Écrit en attendant que la réponse se vide quand elle est pleine, comme l'archive des fiches. */
function ecrire(res: Response, morceau: Buffer): Promise<void> {
  if (res.destroyed || res.write(morceau)) return Promise.resolve();
  return new Promise((resolve) => {
    const suite = () => {
      res.off('drain', suite);
      res.off('close', suite);
      resolve();
    };
    res.on('drain', suite);
    res.on('close', suite);
  });
}

let serveur: http.Server;
let port: number;

beforeAll(async () => {
  const app = express();
  app.use(compressionDesReponses());
  app.get('/suivi', (_req, res) => void res.json(SUIVI));
  app.get('/petit', (_req, res) => void res.json({ ok: true }));
  app.get('/pdf', (_req, res) => {
    res.type('application/pdf').send(Buffer.alloc(8 * 1024, 7));
  });
  app.get('/archive', async (_req, res) => {
    res.type('application/zip');
    for (let envoye = 0; envoye < ARCHIVE; envoye += 64 * 1024) {
      await ecrire(res, Buffer.alloc(64 * 1024, envoye % 251));
    }
    res.end();
  });
  serveur = app.listen(0);
  await new Promise((ok) => serveur.once('listening', ok));
  port = (serveur.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((ok) => serveur.close(() => ok())));

/** La réponse brute, telle que le réseau la porte. */
function lire(chemin: string, encodages?: string) {
  return new Promise<{ encodage: string | undefined; corps: Buffer }>((ok, ko) => {
    const req = http.get(
      { port, path: chemin, headers: encodages ? { 'accept-encoding': encodages } : {} },
      (res) => {
        const morceaux: Buffer[] = [];
        res.on('data', (m: Buffer) => morceaux.push(m));
        res.on('end', () =>
          ok({ encodage: res.headers['content-encoding'], corps: Buffer.concat(morceaux) }),
        );
      },
    );
    req.on('error', ko);
  });
}

describe('les réponses de l’API', () => {
  it('au-delà d’un kilo-octet, en brotli quand le navigateur le sait', async () => {
    const { encodage, corps } = await lire('/suivi', 'gzip, deflate, br, zstd');
    expect(encodage).toBe('br');
    const clair = brotliDecompressSync(corps);
    expect(JSON.parse(clair.toString('utf8'))).toEqual(SUIVI);
    // Plusieurs fois plus légère sur le réseau.
    expect(corps.length * 5).toBeLessThan(clair.length);
  });

  it('en gzip sinon', async () => {
    const { encodage, corps } = await lire('/suivi', 'gzip');
    expect(encodage).toBe('gzip');
    expect(JSON.parse(gunzipSync(corps).toString('utf8'))).toEqual(SUIVI);
  });

  it('telles quelles pour qui ne sait pas les lire', async () => {
    const { encodage, corps } = await lire('/suivi');
    expect(encodage).toBeUndefined();
    expect(JSON.parse(corps.toString('utf8'))).toEqual(SUIVI);
  });

  it('en deçà du seuil, telles quelles', async () => {
    const { encodage, corps } = await lire('/petit', 'gzip, br');
    expect(encodage).toBeUndefined();
    expect(corps.length).toBeLessThan(SEUIL_DE_COMPRESSION);
  });

  it('un PDF, déjà compressé, tel quel', async () => {
    const { encodage, corps } = await lire('/pdf', 'gzip, br');
    expect(encodage).toBeUndefined();
    expect(corps.length).toBe(8 * 1024);
  });

  it('l’archive des fiches, envoyée à son rythme, va à son terme, telle quelle', async () => {
    const { encodage, corps } = await lire('/archive', 'gzip, br');
    expect(encodage).toBeUndefined();
    expect(corps.length).toBe(ARCHIVE);
  });
});
