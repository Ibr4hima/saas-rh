'use client';

import type { QueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@teranga/contracts';
import { useEffect } from 'react';
import { oublierLesLecturesAnticipees } from './anticipation';
import { compteDe, effacerLesCopies, oublierLaCleDesCopies, purgerLesCopies } from './copies';

/* Un cache, un compte.

   Le cache des requêtes vit aussi longtemps que l'onglet ; ce qu'il garde
   appartient au compte qui l'a lu et ne doit jamais s'afficher sous un autre
   nom. Sans garde, « Bonsoir, Hawa » coiffait la fiche de Rokhaya : /me se
   relit à la minute, la fiche, elle, restait celle du compte précédent.

   · Ouvrir une session (connexion, invitation acceptée) part d'un cache vide.
   · Fermer la session le vide.
   · Les onglets se préviennent : une session fermée ailleurs fait relire, et
     la connexion redemandée ; une session ouverte ailleurs fait relire /me.
   · Et quel que soit le chemin (session reprise dans un autre onglet, page
     rendue par le bouton Retour du navigateur), dès que /me répond un autre
     compte que celui du cache, tout le reste est relu.
   · Les copies des saisies (cf. lib/copies.ts) suivent la même règle : dès
     que /me répond, celles des autres comptes s'effacent, et les trop
     vieilles avec elles (ADR-0291).
   · Ce que l'onglet retient des choix d'affichage, comme l'onglet de
     « À évaluer » (ADR-0388), s'oublie à chaque connexion, à chaque
     déconnexion et sous un autre compte : chaque connexion s'ouvre sur ce
     que la page propose (ADR-0446). */

/** Le début des clés que l'onglet du navigateur garde pour la session. */
const MEMOIRE = 'teranga.session.';

/** Un choix d'affichage gardé le temps de la session, ou `null`. */
export function memoireDeLaSession(cle: string): string | null {
  try {
    return typeof window === 'undefined' ? null : sessionStorage.getItem(MEMOIRE + cle);
  } catch {
    return null;
  }
}

/** Garde un choix d'affichage le temps de la session. */
export function retenirPourLaSession(cle: string, valeur: string): void {
  try {
    sessionStorage.setItem(MEMOIRE + cle, valeur);
  } catch {
    // Sans stockage, rien ne se garde : la page reste juste.
  }
}

function oublierLaMemoireDeLaSession(): void {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const cle = sessionStorage.key(i);
      if (cle?.startsWith(MEMOIRE)) sessionStorage.removeItem(cle);
    }
  } catch {
    // Sans stockage, il n'y a rien à oublier.
  }
}

type Evenement = 'ouverte' | 'fermee';

// Un seul canal par onglet : il n'entend pas ce qu'il annonce lui-même.
let canal: BroadcastChannel | null | undefined;
function leCanal(): BroadcastChannel | null {
  if (canal === undefined) {
    try {
      canal = new BroadcastChannel('teranga-session');
    } catch {
      // Navigateur sans BroadcastChannel : la garde sur /me suffit.
      canal = null;
    }
  }
  return canal;
}

function annoncer(evenement: Evenement) {
  leCanal()?.postMessage(evenement);
}

/**
 * Une session vient de s'ouvrir dans cet onglet. `compte` : celui que la
 * connexion vient de rendre, le même que /me ; la page suivante s'affiche
 * sans l'attendre (ADR-0396).
 */
export function ouvrirSession(client: QueryClient, compte?: SessionUser) {
  client.clear();
  oublierLesLecturesAnticipees();
  oublierLaMemoireDeLaSession();
  if (compte) client.setQueryData(['me'], compte);
  annoncer('ouverte');
}

/** La session de cet onglet vient de se fermer. */
export function fermerSession(client: QueryClient) {
  client.clear();
  oublierLesLecturesAnticipees();
  oublierLaMemoireDeLaSession();
  annoncer('fermee');
}

const toutSaufMoi = { predicate: (q: { queryKey: readonly unknown[] }) => q.queryKey[0] !== 'me' };

/** Veille sur le cache : il ne sert qu'au compte qui l'a rempli. */
export function useGardeDeSession(client: QueryClient) {
  useEffect(() => {
    let proprietaire: string | null = null;
    const desabonner = client.getQueryCache().subscribe((e) => {
      if (e.type !== 'updated' || e.query.queryKey[0] !== 'me') return;
      const u = e.query.state.data as SessionUser | undefined;
      if (!u) return;
      const compte = compteDe(u);
      if (proprietaire !== null && proprietaire !== compte) {
        // Les choix d'affichage du compte précédent ne le suivent pas.
        oublierLaMemoireDeLaSession();
        // Hors de la notification en cours, mais avant le rendu suivant.
        queueMicrotask(() => void client.resetQueries(toutSaufMoi));
      }
      if (proprietaire !== compte) {
        purgerLesCopies();
        effacerLesCopies(compte, true);
        // Un autre compte : la clé des copies du précédent ne sert plus (ADR-0404).
        oublierLaCleDesCopies();
      }
      proprietaire = compte;
    });

    const ailleurs = (m: MessageEvent<Evenement>) => {
      // Fermée ailleurs, elle l'est ici aussi : les choix d'affichage
      // s'oublient, tout se relit, /me répond 401 et la page de connexion
      // prend le relais. Ouverte ailleurs : /me dira qui.
      if (m.data === 'fermee') {
        oublierLaMemoireDeLaSession();
        void client.resetQueries();
      } else if (m.data === 'ouverte') void client.invalidateQueries({ queryKey: ['me'] });
    };
    leCanal()?.addEventListener('message', ailleurs);

    // Une page rendue telle quelle par le bouton Retour (cache du navigateur)
    // revient avec la mémoire d'avant : on redemande qui est connecté.
    const auRetour = (e: PageTransitionEvent) => {
      if (e.persisted) void client.invalidateQueries({ queryKey: ['me'] });
    };
    window.addEventListener('pageshow', auRetour);

    return () => {
      desabonner();
      leCanal()?.removeEventListener('message', ailleurs);
      window.removeEventListener('pageshow', auRetour);
    };
  }, [client]);
}
