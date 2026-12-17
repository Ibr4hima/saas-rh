import type { SessionUser } from '@teranga/contracts';
import { problem } from './problem';

/**
 * Un compte d'administration ou de la DCH n'ouvre ses pages qu'avec sa clé
 * d'accès (ADR-0399). Une session qui ne l'a pas apportée ne sert qu'à lire
 * son compte et à se déconnecter ; venue du courriel, elle sert aussi à
 * créer la clé.
 *
 * La règle vit ici, à part, comme celle du mode campagne : la garde de
 * session l'applique à chaque route, et la porte des corps avant de lire un
 * fichier (ADR-0391).
 */
const OUVERT_SANS_CLE = /^(\/v1)?\/(me|auth\/logout)$/;
const CREATION_DE_LA_CLE = /^(\/v1)?\/auth\/cles\/creation(\/options)?$/;

/** La route demandée, fermée à cette session tant que sa clé d'accès manque. */
export const fermeeSansCle = (user: SessionUser, chemin: string): boolean =>
  Boolean(user.cleDAcces) &&
  !OUVERT_SANS_CLE.test(chemin) &&
  !(user.cleDAcces === 'a_creer' && CREATION_DE_LA_CLE.test(chemin));

/** Le refus d'une route fermée sans clé : il se lit seul, sans le titre. */
export const cleExigee = (): never =>
  problem(
    403,
    'auth.cle_exigee',
    'Clé d’accès exigée',
    'Votre compte a des droits d’administration ou de la DCH : reconnectez-vous avec votre clé d’accès.',
  );
