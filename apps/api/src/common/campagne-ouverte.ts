import type { SessionUser } from '@teranga/contracts';

/**
 * En campagne (ADR-0211), un compte qui n'est pas d'administration n'a que
 * l'évaluation annuelle : sa session, la campagne, la déconnexion, ses
 * clés d'accès, et la boîte de sa cloche, où ne paraissent que les annonces
 * de la campagne (ADR-0373). Le reste de l'API est fermé à ce compte, comme
 * les écrans (ADR-0290), les réglages des notifications compris.
 *
 * La règle vit ici, à part : la garde de session l'applique à chaque route,
 * et la porte des corps avant de lire un fichier (ADR-0391).
 */
const OUVERT_EN_CAMPAGNE =
  /^(\/v1)?\/(campagne(\/|$)|me$|auth\/|notifications(\/(read-all|archive|unarchive|archive-all|clear|[0-9a-f-]{36}\/read))?$)/;

/** La route demandée hors de la campagne, pour un compte qui n'a que la campagne. */
export const fermeeEnCampagne = (user: SessionUser, chemin: string): boolean =>
  user.campagne !== null && user.role !== 'admin' && !OUVERT_EN_CAMPAGNE.test(chemin);
