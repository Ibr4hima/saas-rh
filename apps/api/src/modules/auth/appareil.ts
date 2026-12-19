import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import type { EncryptionService } from '../../common/encryption.service';
import { loadEnv } from '../../config/env';
import { optionsDuCookie } from './auth.constants';

/* ────────────────────────────────────────────────────────────────
   L'appareil reconnu (ADR-0392).

   Dix mots de passe faux en un quart d'heure bloquent un compte : c'est ce
   qui arrête qui devine. Mais n'importe qui, connaissant l'adresse d'un
   collègue, pouvait ainsi l'empêcher de se connecter, quart d'heure après
   quart d'heure. Après chaque connexion réussie, le navigateur reçoit donc
   un cookie signé, lié au compte : ses essais se comptent à part. Les
   mauvais mots de passe tapés ailleurs ne bloquent que les appareils
   inconnus ; ceux où la personne s'est déjà connectée restent ouverts, sous
   leur propre limite.

   Le cookie ne dit rien de la personne : une graine tirée au hasard et sa
   signature, qui ne vaut que pour ce compte. Copié sur un autre compte, il
   ne vaut rien.
   ──────────────────────────────────────────────────────────────── */

export const APPAREIL_COOKIE = loadEnv().COOKIE_SECURE ? '__Host-tg_appareil' : 'tg_appareil';

/** Six mois : un appareil où l'on ne s'est pas connecté depuis redevient inconnu. */
export const DUREE_DE_L_APPAREIL_MS = 182 * 24 * 3600_000;

const signature = (enc: EncryptionService, compte: string, graine: string): string =>
  enc.indexAveugle(`${compte}\u001e${graine}`, 'auth:appareil').toString('base64url');

/** Le cookie d'un appareil où le compte vient de se connecter. */
export function jetonDAppareil(enc: EncryptionService, compte: string): string {
  const graine = randomBytes(16).toString('base64url');
  return `${graine}.${signature(enc, compte, graine)}`;
}

/**
 * La graine de l'appareil, si son cookie a été donné à ce compte ; sinon
 * null, et l'appareil compte parmi les inconnus.
 */
export function appareilDuCompte(
  enc: EncryptionService,
  compte: string,
  jeton: string | undefined,
): string | null {
  if (!jeton || jeton.length > 128) return null;
  const [graine, signe, ...reste] = jeton.split('.');
  if (!graine || !signe || reste.length > 0) return null;
  const attendue = Buffer.from(signature(enc, compte, graine));
  const recue = Buffer.from(signe);
  return attendue.length === recue.length && timingSafeEqual(attendue, recue) ? graine : null;
}

/** L'appareil où le compte vient d'ouvrir sa session devient un appareil reconnu. */
export function reconnaitreLAppareil(res: Response, enc: EncryptionService, compte: string): void {
  res.cookie(
    APPAREIL_COOKIE,
    jetonDAppareil(enc, compte),
    optionsDuCookie(new Date(Date.now() + DUREE_DE_L_APPAREIL_MS)),
  );
}
