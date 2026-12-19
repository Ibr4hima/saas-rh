'use client';

import { useEffect, useState } from 'react';
import {
  cheminDeRetour,
  type AttenteDuCode,
  type CodeValide,
  type SessionUser,
} from '@teranga/contracts';
import { ACCUEIL_DE_LA_CAMPAGNE, accueilDuCompte } from '../../lib/campagne';

/** Les deux écrans qui demandent un code (ADR-0321). */
export const PREMIERE_CONNEXION = '/login/premiere-connexion';
export const MOT_DE_PASSE_OUBLIE = '/mot-de-passe-oublie';

/** L'écran du mot de passe, une fois le code juste. */
export const NOUVEAU_MOT_DE_PASSE = '/login/nouveau-mot-de-passe';

/**
 * Ce que la connexion garde d'un écran à l'autre, le temps de l'onglet : le
 * nom et l'adresse saisis (« Modifier mes informations » les retrouve), la
 * réponse à la demande du code, l'écran d'où elle est partie, le code juste,
 * et l'erreur à montrer au retour sur cet écran. Rien n'est écrit dans le
 * navigateur.
 */
export const memoire: {
  nom: string;
  email: string;
  attente: AttenteDuCode | null;
  depart: typeof PREMIERE_CONNEXION | typeof MOT_DE_PASSE_OUBLIE;
  codeValide: CodeValide | null;
  erreur: string | null;
} = {
  nom: '',
  email: '',
  attente: null,
  depart: PREMIERE_CONNEXION,
  codeValide: null,
  erreur: null,
};

/**
 * Le mot de l'écran de connexion quand la session, ouverte dans l'onglet,
 * a pris fin (inactivité, durée maximale, mot de passe changé ailleurs) :
 * la reconnexion ramène à la page, et la saisie en cours y attend
 * (ADR-0280, ADR-0394).
 */
export const SESSION_TERMINEE =
  'Votre session a pris fin : reconnectez-vous pour reprendre là où vous en étiez.';

/** L'écran de connexion du compte : celui de l'administration pour son compte (ADR-0210). */
export const ecranDeConnexion = (administration: boolean): string =>
  administration ? '/admin/connexion' : '/login';

/**
 * La page quitte la session refusée pour la connexion. `ouverte` : la
 * session avait servi dans l'onglet, l'écran de connexion le dit.
 * `administration` : le compte était celui de l'administration, qui ne se
 * connecte pas sur l'écran des agents.
 */
export function versLaConnexion(ouverte: boolean, administration: boolean): string {
  if (ouverte && memoire.erreur === null) memoire.erreur = SESSION_TERMINEE;
  const suite = `${window.location.pathname}${window.location.search}`;
  return `${ecranDeConnexion(administration)}?suite=${encodeURIComponent(suite)}`;
}

/** La connexion terminée : rien de ce qui a été saisi ne reste dans l'onglet. */
export function oublierLaConnexion(): void {
  Object.assign(memoire, {
    nom: '',
    email: '',
    attente: null,
    depart: PREMIERE_CONNEXION,
    codeValide: null,
    erreur: null,
  });
}

/**
 * Le nom de famille tel qu'il s'écrit dans le champ : en capitales, sans
 * accents, « Sène » donne SENE (ADR-0229). Le serveur le compare de la même
 * façon, espaces et traits d'union en moins : la saisie ne change rien à la
 * reconnaissance du compte. Sa longueur ne bouge pas, le curseur reste en
 * place.
 */
export function nomEnCapitales(saisie: string): string {
  return saisie
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .normalize('NFC')
    .toUpperCase();
}

/**
 * La page d'où l'on venait (le lien d'un courriel), si c'en est une du
 * portail : un chemin, jamais une adresse d'un autre site (ADR-0291,
 * ADR-0392 ; cf. `cheminDeRetour`).
 */
function suiteDeLaPage(): string | null {
  return cheminDeRetour(
    new URLSearchParams(window.location.search).get('suite'),
    window.location.origin,
  );
}

/**
 * Où aller une fois la session ouverte : la page d'où l'on venait, sinon
 * celle du compte, sans passer par la page racine qui y renvoie (ADR-0450).
 */
export const pageDeRetour = (compte?: SessionUser): string =>
  suiteDeLaPage() ?? (compte ? accueilDuCompte(compte) : '/');

/**
 * La page où mènera sans doute la connexion, à charger pendant la saisie
 * (ADR-0450) : la page d'où l'on venait, sinon, en campagne, l'évaluation
 * annuelle, où tout le monde arrive.
 */
export const pageAttendue = (campagneOuverte: boolean): string | null =>
  suiteDeLaPage() ?? (campagneOuverte ? ACCUEIL_DE_LA_CAMPAGNE : null);

const avecLaSuite = (chemin: string, suite: string | null) =>
  suite ? `${chemin}?suite=${encodeURIComponent(suite)}` : chemin;

/**
 * Le chemin d'un autre écran de la connexion, qui garde la page de retour.
 * Pour un geste : l'adresse de la page se lit au moment où il se fait.
 */
export const versLEcran = (chemin: string): string => avecLaSuite(chemin, suiteDeLaPage());

/**
 * Le même chemin, pour un lien de la page. Lu après le premier rendu : le
 * serveur ne connaît pas l'adresse.
 */
export function useEcranDeConnexion(): (chemin: string) => string {
  const [suite, setSuite] = useState<string | null>(null);
  useEffect(() => setSuite(suiteDeLaPage()), []);
  return (chemin) => avecLaSuite(chemin, suite);
}
