'use client';

import type { CleDesCopies } from '@teranga/contracts';
import { api } from './api';

/* ────────────────────────────────────────────────────────────────
   Les copies des saisies dans le navigateur (ADR-0280) : chaque frappe
   d'une saisie de la campagne en garde une, propre au compte et à la page,
   pour qu'une coupure ne perde rien.

   Elles ne restent pas plus que nécessaire (ADR-0291) : trente jours au
   plus, effacées au démarrage ; celles du compte s'effacent à sa
   déconnexion, celles des autres comptes dès qu'un compte se connecte dans
   ce navigateur.

   Elles sont chiffrées (ADR-0404) : AES-GCM, avec une clé propre au compte
   que le serveur ne rend qu'à une session de ce compte. La clé reste en
   mémoire, non extractible, et ne s'écrit jamais dans le navigateur ; le
   chiffré est lié à sa place, le compte et la page. Sans session de ce
   compte, une copie ne se lit plus : un poste partagé n'en montre rien.
   Seul le moment de la dernière frappe reste en clair, pour la purge.
   ──────────────────────────────────────────────────────────────── */

/** Une copie du navigateur plus vieille que cela s'efface sans être reprise. */
const DUREE_DES_COPIES = 30 * 24 * 3600 * 1000;
export const PREFIXE = 'teranga:brouillon:';
/** La forme d'une copie chiffrée ; une copie d'avant, en clair, s'efface (ADR-0404). */
const FORME = 2;

/** La copie d'une saisie, dans le navigateur. */
export interface Copie<T> {
  contenu: T;
  /** L'empreinte de ce que le serveur gardait quand cette saisie a commencé. */
  base: string;
  /** Le moment de la dernière frappe, en millisecondes. */
  le: number;
}

/** Ce que le navigateur garde d'une copie. */
interface CopieChiffree {
  v: typeof FORME;
  le: number;
  iv: string;
  donnees: string;
}

const utf8 = new TextEncoder();

const enOctets = (b64: string): Uint8Array<ArrayBuffer> => {
  const brut = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const octets = new Uint8Array(brut.length);
  for (let i = 0; i < brut.length; i += 1) octets[i] = brut.charCodeAt(i);
  return octets;
};

const enBase64 = (donnees: ArrayBuffer | Uint8Array): string => {
  const octets = donnees instanceof Uint8Array ? donnees : new Uint8Array(donnees);
  let brut = '';
  for (const o of octets) brut += String.fromCharCode(o);
  return btoa(brut);
};

/** La clé des copies du compte connecté : demandée une fois par page, en mémoire seulement. */
let cle: { compte: string; promesse: Promise<CryptoKey | null> } | null = null;

function cleDuCompte(compte: string): Promise<CryptoKey | null> {
  if (cle?.compte === compte) return cle.promesse;
  const promesse = (async (): Promise<CryptoKey | null> => {
    try {
      const rendue = await api<CleDesCopies>('/auth/cle-des-copies');
      // Un autre compte s'est connecté entre-temps dans ce navigateur : sa
      // clé ne chiffre pas les copies de celui-ci.
      if (rendue.compte !== compte) return null;
      return await crypto.subtle.importKey('raw', enOctets(rendue.cle), 'AES-GCM', false, [
        'encrypt',
        'decrypt',
      ]);
    } catch {
      return null;
    }
  })();
  const demande = { compte, promesse };
  cle = demande;
  // Sans clé (réseau coupé, session finie), la prochaine copie la redemande.
  void promesse.then((k) => {
    if (!k && cle === demande) cle = null;
  });
  return promesse;
}

/**
 * La clé, demandée dès l'ouverture de la saisie : si le réseau tombe
 * ensuite, les frappes ont encore leur copie.
 */
export function preparerLesCopies(compte: string): void {
  void cleDuCompte(compte);
}

/** À la déconnexion : la clé quitte la mémoire de la page. */
export function oublierLaCleDesCopies(): void {
  cle = null;
}

/**
 * L'ordre des écritures, par place : une copie qui finit de se chiffrer en
 * retard n'écrase pas la suivante, ni ne revient après un effacement.
 */
const ecritures = new Map<string, number>();
let derniere = 0;
const marquer = (place: string): number => {
  derniere += 1;
  ecritures.set(place, derniere);
  return derniere;
};

// Le stockage du navigateur peut manquer, être plein ou refusé ; le
// chiffrement, échouer : la saisie continue sans copie.
export async function lireCopie<T>(compte: string, place: string): Promise<Copie<T> | null> {
  try {
    const brut = window.localStorage.getItem(place);
    if (!brut) return null;
    const c = JSON.parse(brut) as Partial<CopieChiffree>;
    if (
      c.v !== FORME ||
      typeof c.le !== 'number' ||
      typeof c.iv !== 'string' ||
      typeof c.donnees !== 'string'
    ) {
      return null;
    }
    const k = await cleDuCompte(compte);
    if (!k) return null;
    const clair = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: enOctets(c.iv), additionalData: utf8.encode(place) },
      k,
      enOctets(c.donnees),
    );
    const lue = JSON.parse(new TextDecoder().decode(clair)) as { contenu?: T; base?: unknown };
    return typeof lue.base === 'string' && 'contenu' in lue
      ? { contenu: lue.contenu as T, base: lue.base, le: c.le }
      : null;
  } catch {
    return null;
  }
}

export async function ecrireCopie<T>(
  compte: string,
  place: string,
  copie: Copie<T>,
): Promise<void> {
  const n = marquer(place);
  try {
    const k = await cleDuCompte(compte);
    if (!k || ecritures.get(place) !== n) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const chiffre = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: utf8.encode(place) },
      k,
      utf8.encode(JSON.stringify({ contenu: copie.contenu, base: copie.base })),
    );
    if (ecritures.get(place) !== n) return;
    const gardee: CopieChiffree = {
      v: FORME,
      le: copie.le,
      iv: enBase64(iv),
      donnees: enBase64(chiffre),
    };
    window.localStorage.setItem(place, JSON.stringify(gardee));
  } catch {
    // Rien à faire : l'envoi au serveur suit.
  }
}

export function effacerCopie(place: string): void {
  marquer(place);
  try {
    window.localStorage.removeItem(place);
  } catch {
    // Rien à faire.
  }
}

/**
 * Les copies trop vieilles, illisibles, ou gardées en clair avant le
 * chiffrement (ADR-0404), s'effacent : au démarrage, et à chaque saisie.
 */
export function purgerLesCopies(): void {
  try {
    const limite = Date.now() - DUREE_DES_COPIES;
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const place = window.localStorage.key(i);
      if (!place?.startsWith(PREFIXE)) continue;
      let c: Partial<CopieChiffree> | null = null;
      try {
        c = JSON.parse(window.localStorage.getItem(place) ?? 'null') as Partial<CopieChiffree>;
      } catch {
        c = null;
      }
      if (!c || c.v !== FORME || typeof c.le !== 'number' || c.le < limite) {
        window.localStorage.removeItem(place);
      }
    }
  } catch {
    // Rien à faire.
  }
}

/**
 * Les copies d'un compte, ou celles de tous les autres : à la déconnexion,
 * rien du compte ne reste dans le navigateur ; à la connexion, rien d'un
 * autre compte (ADR-0291).
 */
export function effacerLesCopies(compte: string, lesAutres = false): void {
  try {
    const sienne = `${PREFIXE}${compte}:`;
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const place = window.localStorage.key(i);
      if (!place?.startsWith(PREFIXE)) continue;
      if (place.startsWith(sienne) !== lesAutres) window.localStorage.removeItem(place);
    }
  } catch {
    // Rien à faire.
  }
}

/** Le compte d'une session, tel que les copies le nomment. */
export const compteDe = (u: { tenantId: string; userId: string }) => `${u.tenantId}:${u.userId}`;
