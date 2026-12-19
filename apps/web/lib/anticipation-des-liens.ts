'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { apiUrl } from './api';
import { anticiperLaPage } from './campagne';

/**
 * Le temps que le pointeur reste sur un lien avant que sa page ne parte :
 * assez pour ignorer celui qui ne fait que passer.
 */
const ATTARDE = 80;

/**
 * Les liens de la page annoncent leur page avant le clic (ADR-0450) : le
 * pointeur qui s'y attarde, le doigt ou le bouton qui s'y pose, le clavier
 * qui s'y arrête. La page d'arrivée part au complet, et les données qu'elle
 * lira avec elle ; au clic, il ne reste plus qu'à l'afficher. Une seule
 * écoute, sur le document : chaque lien en profite, ceux d'aujourd'hui et
 * ceux de demain.
 */
export function useAnticipationDesLiens(): void {
  const router = useRouter();
  const client = useQueryClient();

  useEffect(() => {
    const api = apiUrl('/');
    /** Le chemin de la page qu'ouvre le lien, si c'en est une du site, autre que celle-ci. */
    const cheminDe = (lien: HTMLAnchorElement): string | null => {
      if ((lien.target && lien.target !== '_self') || lien.hasAttribute('download')) return null;
      const adresse = new URL(lien.href, window.location.href);
      // Un fichier de l'API n'est pas une page, même servi à l'adresse du site
      // (ADR-0452) : l'annoncer le ferait produire, voire télécharger.
      if (adresse.origin !== window.location.origin || adresse.href.startsWith(api)) return null;
      const chemin = `${adresse.pathname}${adresse.search}`;
      return chemin === `${window.location.pathname}${window.location.search}` ? null : chemin;
    };
    const lienSous = (e: Event): HTMLAnchorElement | null =>
      e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    const annoncer = (lien: HTMLAnchorElement) => {
      const chemin = cheminDe(lien);
      if (chemin === null) return;
      router.prefetch(chemin);
      anticiperLaPage(client, chemin);
    };

    let survole: HTMLAnchorElement | null = null;
    let attente: number | undefined;
    const auSurvol = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const lien = lienSous(e);
      if (lien === survole) return;
      survole = lien;
      window.clearTimeout(attente);
      if (lien) attente = window.setTimeout(() => annoncer(lien), ATTARDE);
    };
    const alAppui = (e: PointerEvent) => {
      const lien = lienSous(e);
      if (!lien) return;
      window.clearTimeout(attente);
      annoncer(lien);
    };
    const auFocus = (e: FocusEvent) => {
      const lien = lienSous(e);
      if (lien?.matches(':focus-visible')) annoncer(lien);
    };

    document.addEventListener('pointerover', auSurvol, { passive: true });
    document.addEventListener('pointerdown', alAppui, { capture: true, passive: true });
    document.addEventListener('focusin', auFocus);
    return () => {
      window.clearTimeout(attente);
      document.removeEventListener('pointerover', auSurvol);
      document.removeEventListener('pointerdown', alAppui, { capture: true });
      document.removeEventListener('focusin', auFocus);
    };
  }, [router, client]);
}
