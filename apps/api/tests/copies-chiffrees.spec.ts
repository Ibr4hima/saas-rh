/**
 * La clé des copies que le navigateur garde des saisies (ADR-0404) : propre
 * à chaque compte, la même à chaque demande, jamais gardée par le serveur,
 * rendue à la session de son compte seule et jamais mise en cache.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { fermeeSansCle } from '../src/common/cle-exigee';
import { fermeeEnCampagne } from '../src/common/campagne-ouverte';

const enc = new EncryptionService();

describe('la clé des copies du navigateur (ADR-0404)', () => {
  it('fait 32 octets, la même à chaque demande, propre au compte et à l’organisation', () => {
    const tenant = randomUUID();
    const awa = randomUUID();
    const ibou = randomUUID();
    const cle = enc.cleDesCopies(tenant, awa);
    expect(cle).toHaveLength(32);
    expect(enc.cleDesCopies(tenant, awa).equals(cle)).toBe(true);
    expect(enc.cleDesCopies(tenant, ibou).equals(cle)).toBe(false);
    expect(enc.cleDesCopies(randomUUID(), awa).equals(cle)).toBe(false);
  });

  it('ne se confond avec aucune autre clé de l’application', () => {
    // Le chiffré d'un dossier ne se lit pas avec la clé des copies.
    const tenant = randomUUID();
    const awa = randomUUID();
    const dossier = enc.chiffrerOctets(Buffer.from('un dossier'), 'contexte', 'dossiers');
    expect(dossier.includes(enc.cleDesCopies(tenant, awa))).toBe(false);
    expect(enc.cleDesCopies(tenant, awa).equals(enc.indexAveugle(awa, 'copies'))).toBe(false);
  });

  it('se rend à la session du compte, en base64url, avec son compte, sans cache', () => {
    const user = { tenantId: randomUUID(), userId: randomUUID() } as SessionUser;
    const entetes: Record<string, string> = {};
    const res = { setHeader: (nom: string, valeur: string) => (entetes[nom] = valeur) };
    const reponse = AuthController.prototype.cleDesCopies.call(
      { enc },
      { sessionUser: user } as never,
      res as never,
    );
    expect(entetes['Cache-Control']).toBe('no-store');
    expect(reponse.compte).toBe(`${user.tenantId}:${user.userId}`);
    expect(
      Buffer.from(reponse.cle, 'base64url').equals(enc.cleDesCopies(user.tenantId, user.userId)),
    ).toBe(true);
  });

  it('reste fermée à une session qui doit encore présenter sa clé d’accès (ADR-0399)', () => {
    const privilegiee = { cleDAcces: 'a_presenter' } as SessionUser;
    expect(fermeeSansCle(privilegiee, '/v1/auth/cle-des-copies')).toBe(true);
    expect(fermeeSansCle({ cleDAcces: null } as SessionUser, '/v1/auth/cle-des-copies')).toBe(
      false,
    );
  });

  it('s’ouvre en campagne, où les saisies ont leurs copies (ADR-0211)', () => {
    // Un compte qui n'a que l'évaluation annuelle doit pouvoir la demander.
    const agent = { campagne: 2026, role: 'employee' } as SessionUser;
    expect(fermeeEnCampagne(agent, '/v1/auth/cle-des-copies')).toBe(false);
    expect(fermeeEnCampagne(agent, '/v1/employees')).toBe(true);
  });
});
