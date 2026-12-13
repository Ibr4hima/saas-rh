'use client';

import { useEffect, useState } from 'react';
import type { AttenteDuCode, CodeValide } from '@teranga/contracts';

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
 * portail : un chemin, jamais une adresse d'un autre site. L'adresse se lit
 * comme le navigateur la suivrait : une tabulation ou un retour à la ligne
 * glissés dans « //autre.site » n'en font pas un chemin du portail
 * (ADR-0291).
 */
function suiteDeLaPage(): string | null {
  const suite = new URLSearchParams(window.location.search).get('suite');
  if (!suite?.startsWith('/')) return null;
  try {
    const lue = new URL(suite, window.location.origin);
    return lue.origin === window.location.origin ? `${lue.pathname}${lue.search}${lue.hash}` : null;
  } catch {
    return null;
  }
}

/** Où aller une fois la session ouverte. */
export const pageDeRetour = (): string => suiteDeLaPage() ?? '/';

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
