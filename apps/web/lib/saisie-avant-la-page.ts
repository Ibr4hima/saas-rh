'use client';

import { useLayoutEffect, type RefObject } from 'react';

/**
 * Ce qui a été tapé dans un champ avant que la page ne soit prête
 * (ADR-0450). Sur un appareil lent, la page paraît, son champ déjà actif,
 * une seconde ou plus avant que React ne la prenne en main. React laisse
 * alors au champ ce qui y a été tapé, puis l'efface au rendu suivant en y
 * remettant la valeur de son état, vide. Reprise dans l'état dès le
 * montage, la saisie reste.
 */
export function useSaisieDAvantLaPage(
  champ: RefObject<HTMLInputElement | null>,
  valeur: string,
  reprendre: (tapee: string) => void,
): void {
  useLayoutEffect(() => {
    const tapee = champ.current?.value;
    if (tapee && tapee !== valeur) reprendre(tapee);
    // Au montage seulement : ensuite, le champ suit l'état.
  }, []);
}
