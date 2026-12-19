'use client';

import { useEffect } from 'react';

/* ────────────────────────────────────────────────────────────────
   Descendre vite jusqu'à une section de la page (ADR-0437). Le défilement
   doux des navigateurs prend son temps sur une longue page : 1,5 s pour
   une fiche de 8 500 px dans Chrome. Celui-ci dure de 0,25 à 0,6 s, selon
   la distance. Il s'arrête au premier geste de la personne (molette,
   doigt, clic, touche), et saute d'un coup quand le système demande moins
   d'animations.
   ──────────────────────────────────────────────────────────────── */

/** Les gestes qui reprennent la main sur le défilement. */
const GESTES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Lent au départ et à l'arrivée, vif entre les deux. */
const adouci = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Fait défiler la fenêtre jusqu'à `cible`, sous la marge que lui donne sa
 * classe (`scroll-mt-*`), au plus bas de la page. Rend de quoi l'arrêter.
 */
export function defilerJusquA(cible: HTMLElement): () => void {
  const arrivee = () => {
    const marge = parseFloat(getComputedStyle(cible).scrollMarginTop) || 0;
    const bas = document.documentElement.scrollHeight - window.innerHeight;
    const haut = window.scrollY + cible.getBoundingClientRect().top - marge;
    return Math.max(0, Math.min(bas, haut));
  };
  const depart = window.scrollY;
  const distance = Math.abs(arrivee() - depart);
  if (distance < 1) return () => undefined;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: arrivee(), behavior: 'instant' });
    return () => undefined;
  }
  // Un quart de seconde pour un écran, six dixièmes au plus pour une longue fiche.
  const duree = Math.min(600, Math.max(250, 6 * Math.sqrt(distance)));
  let debut: number | null = null;
  let image = 0;
  const arreter = () => {
    cancelAnimationFrame(image);
    for (const g of GESTES) window.removeEventListener(g, arreter, true);
  };
  const pas = (t: number) => {
    debut ??= t;
    const avance = Math.min(1, (t - debut) / duree);
    // L'arrivée se relit à chaque image : la page peut encore bouger.
    window.scrollTo({ top: depart + (arrivee() - depart) * adouci(avance), behavior: 'instant' });
    if (avance < 1) image = requestAnimationFrame(pas);
    else arreter();
  };
  for (const g of GESTES) window.addEventListener(g, arreter, { capture: true, passive: true });
  image = requestAnimationFrame(pas);
  return arreter;
}

/**
 * Ouverte à l'adresse de la section (`…#ancre`), la page y descend une fois
 * la section affichée, et y pose le focus : la touche Tab part de là.
 */
export function useArriveeALAncre(ancre: string) {
  useEffect(() => {
    if (window.location.hash !== `#${ancre}`) return;
    const section = document.getElementById(ancre);
    if (!section) return;
    section.focus({ preventScroll: true });
    return defilerJusquA(section);
  }, [ancre]);
}

/** Ce que `suivreLeLien` demande du routeur de Next. */
type Routeur = { push: (href: string, options?: { scroll?: boolean }) => void };

/**
 * Suit un lien qui peut finir par une ancre, celui d'une annonce de la
 * cloche par exemple (ADR-0447). Vers une autre page, elle s'ouvre, puis
 * descend à la section une fois affichée (`useArriveeALAncre`). Vers la page
 * déjà ouverte, dont la section est à l'écran, l'adresse prend l'ancre et
 * la page y descend aussitôt, de la même façon, le focus posé sur elle.
 */
export function suivreLeLien(routeur: Routeur, lien: string): void {
  const vers = new URL(lien, window.location.href);
  const ici = vers.pathname === window.location.pathname && vers.search === window.location.search;
  const section = ici && vers.hash ? document.getElementById(vers.hash.slice(1)) : null;
  if (!section) {
    routeur.push(lien);
    return;
  }
  routeur.push(lien, { scroll: false });
  section.focus({ preventScroll: true });
  defilerJusquA(section);
}
