'use client';

import { useRef } from 'react';
import { saisieDeLaPartieLocale } from '@teranga/contracts';

/**
 * La saisie de la partie locale d'une adresse professionnelle, le domaine
 * posé dans le champ (ADR-0354, ADR-0355) : les gestionnaires à poser sur
 * le champ. « @ », le domaine tapé à sa suite et ce qu'une adresse ne porte
 * pas ne s'y écrivent pas ; une adresse collée n'y laisse que sa partie
 * locale. `onChange` reçoit la partie locale corrigée.
 */
export function useSaisieDeLaPartieLocale(valeur: string, onChange: (locale: string) => void) {
  // Pendant une composition (une touche morte, le clavier d'un téléphone),
  // la saisie reste telle quelle : la corriger la romprait. Elle se corrige
  // à la fin, depuis la valeur d'avant.
  const avantLaComposition = useRef<string | null>(null);
  /** Ce qui a été tapé de « @apix.sn » au bout du champ, sans s'écrire. */
  const domaine = useRef<number | null>(null);

  /**
   * Le champ corrigé sur-le-champ, curseur compris : React, qui y trouve
   * déjà la bonne valeur, ne la réécrit pas, ce qui renverrait le curseur
   * au bout (comme le nom, ADR-0229).
   */
  const corriger = (champ: HTMLInputElement, avant: string) => {
    const {
      valeur: corrigee,
      curseur,
      domaine: suite,
    } = saisieDeLaPartieLocale(avant, champ.value, domaine.current);
    domaine.current = suite;
    if (corrigee !== champ.value) {
      champ.value = corrigee;
      champ.setSelectionRange(curseur, curseur);
    }
    onChange(corrigee);
  };

  return {
    onCompositionStart: () => {
      avantLaComposition.current = valeur;
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if ((e.nativeEvent as InputEvent).isComposing) onChange(e.target.value);
      else corriger(e.currentTarget, valeur);
    },
    onCompositionEnd: (e: React.CompositionEvent<HTMLInputElement>) => {
      corriger(e.currentTarget, avantLaComposition.current ?? valeur);
      avantLaComposition.current = null;
    },
    // Hors du champ, le domaine en cours s'oublie : au retour, la frappe écrit la partie locale.
    onBlur: () => {
      domaine.current = null;
    },
  };
}
