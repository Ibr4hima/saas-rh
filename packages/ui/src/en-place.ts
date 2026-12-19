'use client';

import { useCallback, useRef } from 'react';

/* ────────────────────────────────────────────────────────────────
   Les listes déroulantes ne font pas sauter la page (ADR-0444).

   Choisir dans une liste change la page autour d'elle : une formation
   retenue s'ajoute au-dessus de la liste, un filtre raccourcit le tableau
   dessous, et la page, plus courte, remonte. La liste fuyait sous le
   pointeur. Survoler une option coupée au bord de la liste la faisait
   défiler, et la page avec elle quand la liste dépassait de l'écran.

   `garderEnPlace` tient ce qui a ouvert la liste à sa place à l'écran
   pendant que la page se refait. `garderEnVue` montre l'option désignée
   au clavier, et seulement au clavier : la liste défile, pas la page.
   `usePointeurQuiBouge` ne laisse le survol désigner une option que si le
   pointeur bouge : une liste qui défile sous un pointeur immobile ne
   change pas l'option désignée au clavier.
   ──────────────────────────────────────────────────────────────── */

/** Les gestes qui rendent la main : la personne fait défiler elle-même. */
const GESTES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Le temps que la page se refasse après un choix, données comprises. */
const DUREE = 400;

/** La page elle-même, quand c'est elle qui défile. */
const laPage = (): HTMLElement =>
  document.scrollingElement instanceof HTMLElement
    ? document.scrollingElement
    : document.documentElement;

const defile = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1;

/**
 * Ce qui fait défiler `el` : son premier parent qui défile, sinon la page.
 * Rien dans une fenêtre posée par-dessus la page (position fixe) qui ne
 * défile pas : la page gelée derrière elle ne doit pas bouger.
 */
function panneauDe(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const style = getComputedStyle(p);
    if (/auto|scroll|overlay/.test(style.overflowY) && defile(p)) return p;
    if (style.position === 'fixed') return null;
  }
  const page = laPage();
  return defile(page) ? page : null;
}

/**
 * Le vide ajouté au bas d'un panneau devenu trop court pour garder une
 * liste à sa place. Il ne montre jamais que du vide sous la page, et se
 * retire à mesure qu'on remonte : la page ne remonte pas d'elle-même.
 */
const vides = new Map<HTMLElement, HTMLDivElement>();

function allonger(panneau: HTMLElement, manque: number) {
  let vide = vides.get(panneau);
  if (!vide) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.height = '0px';
    el.style.pointerEvents = 'none';
    const page = panneau === laPage();
    const parent = page ? document.body : panneau;
    parent.appendChild(el);
    const source: HTMLElement | Window = page ? window : panneau;
    const suivre = () => {
      const h = el.offsetHeight;
      // Ce que le vide montre encore au bas de l'écran : il ne garde que cela.
      const montre = panneau.scrollTop + panneau.clientHeight - (panneau.scrollHeight - h);
      if (montre <= 0) {
        source.removeEventListener('scroll', suivre);
        tailles?.disconnect();
        el.remove();
        vides.delete(panneau);
      } else if (montre < h) {
        el.style.height = `${montre}px`;
      }
    };
    // La page change autour du vide (une autre page, des données qui
    // arrivent) : il se mesure de nouveau, comme au défilement, et ne
    // laisse pas de blanc à faire défiler.
    const tailles = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(suivre);
    for (const enfant of Array.from(parent.children)) if (enfant !== el) tailles?.observe(enfant);
    source.addEventListener('scroll', suivre, { passive: true });
    vides.set(panneau, el);
    vide = el;
  }
  vide.style.height = `${vide.offsetHeight + Math.ceil(manque)}px`;
}

/** Fait défiler `panneau` de `ecart`, en l'allongeant s'il le faut. */
function defiler(panneau: HTMLElement, ecart: number) {
  const vise = panneau.scrollTop + ecart;
  const manque = vise - (panneau.scrollHeight - panneau.clientHeight);
  if (manque > 0) allonger(panneau, manque);
  panneau.scrollTo({ top: Math.max(0, vise), behavior: 'instant' });
}

/**
 * Tient `el`, ce qui a ouvert la liste, à sa place à l'écran pendant que la
 * page se refait après un choix : son panneau défile d'autant que `el` a
 * bougé, avant chaque image, pendant 400 ms ou jusqu'au premier geste de
 * la personne. À appeler avant le changement, au moment du choix.
 */
export function garderEnPlace(el: HTMLElement | null | undefined): void {
  if (!el || typeof window === 'undefined') return;
  const panneau = panneauDe(el);
  if (!panneau) return;
  const depart = el.getBoundingClientRect().top;
  const fin = performance.now() + DUREE;
  let image = 0;
  const arreter = () => {
    cancelAnimationFrame(image);
    for (const g of GESTES) window.removeEventListener(g, arreter, true);
  };
  const pas = () => {
    if (!el.isConnected) return arreter();
    const ecart = el.getBoundingClientRect().top - depart;
    if (Math.abs(ecart) >= 1) defiler(panneau, ecart);
    if (performance.now() < fin) image = requestAnimationFrame(pas);
    else arreter();
  };
  for (const g of GESTES) window.addEventListener(g, arreter, { capture: true, passive: true });
  image = requestAnimationFrame(pas);
}

/**
 * Montre `option`, désignée au clavier, dans `liste` qui défile : la liste
 * défile juste ce qu'il faut, jamais la page. Avec `page`, pour une liste
 * posée dans la page, la page descend aussi quand l'option sort de l'écran,
 * de ce qu'il faut et de rien de plus.
 */
export function garderEnVue(
  liste: HTMLElement | null | undefined,
  option: HTMLElement | null | undefined,
  page = false,
): void {
  if (!liste || !option) return;
  const style = getComputedStyle(liste);
  const l = liste.getBoundingClientRect();
  const o = option.getBoundingClientRect();
  const haut = l.top + liste.clientTop + (parseFloat(style.scrollPaddingTop) || 0);
  const bas =
    l.top + liste.clientTop + liste.clientHeight - (parseFloat(style.scrollPaddingBottom) || 0);
  if (o.top < haut) liste.scrollTop -= haut - o.top;
  else if (o.bottom > bas) liste.scrollTop += o.bottom - bas;
  if (!page) return;
  const v = option.getBoundingClientRect();
  if (v.top < 0 || v.bottom > window.innerHeight) option.scrollIntoView({ block: 'nearest' });
}

/** Ce que `usePointeurQuiBouge` lit d'un mouvement du pointeur. */
type Mouvement = { screenX: number; screenY: number; movementX: number; movementY: number };

/**
 * Dit, à chaque `pointermove` d'une liste, si le pointeur a vraiment bougé :
 * seul ce survol-là désigne une option. Quand la liste défile sous un
 * pointeur immobile, au clavier ou parce que la page se refait, d'autres
 * options passent sous lui ; le navigateur le signale (`mouseenter`, et
 * parfois un mouvement à la même place), alors que la personne n'a rien
 * désigné. Le premier mouvement compte s'il a un déplacement ; les
 * suivants, s'ils changent de place.
 */
export function usePointeurQuiBouge(): (e: Mouvement) => boolean {
  const dernier = useRef<{ x: number; y: number } | null>(null);
  return useCallback((e: Mouvement) => {
    const avant = dernier.current;
    dernier.current = { x: e.screenX, y: e.screenY };
    return avant
      ? avant.x !== e.screenX || avant.y !== e.screenY
      : e.movementX !== 0 || e.movementY !== 0;
  }, []);
}
