import type { ChangeEvent, CompositionEvent } from 'react';

/* ────────────────────────────────────────────────────────────────
   Un nom de famille s'écrit en capitales dès la frappe (ADR-0360) :
   « Cissé » devient CISSÉ, accents gardés. Le serveur et la base le
   mettent en capitales de toute façon ; le champ montre déjà ce qui sera
   enregistré.
   ──────────────────────────────────────────────────────────────── */

type Saisie = ChangeEvent<HTMLInputElement> | CompositionEvent<HTMLInputElement>;

/**
 * La valeur du champ passée en capitales, le curseur laissé où il était :
 * React, qui y trouve déjà la bonne valeur, ne la réécrit pas, ce qui
 * renverrait le curseur au bout. Pendant la composition d'un accent (« ^ »
 * puis « e »), la saisie reste telle quelle, la changer romprait la touche
 * morte : la fin de la composition la corrige.
 */
export function enCapitales(e: Saisie): string {
  const champ = e.currentTarget;
  if ((e.nativeEvent as InputEvent).isComposing) return champ.value;
  const valeur = champ.value.toLocaleUpperCase('fr-FR');
  if (valeur !== champ.value) {
    const { selectionStart, selectionEnd } = champ;
    champ.value = valeur;
    champ.setSelectionRange(selectionStart, selectionEnd);
  }
  return valeur;
}

/** Le champ d'un nom de famille tenu par l'état du composant : sa frappe, puis sa composition. */
export function saisieEnCapitales(poser: (valeur: string) => void) {
  return {
    autoCapitalize: 'characters' as const,
    onChange: (e: ChangeEvent<HTMLInputElement>) => poser(enCapitales(e)),
    onCompositionEnd: (e: CompositionEvent<HTMLInputElement>) => poser(enCapitales(e)),
  };
}

/**
 * Le champ d'un nom de famille enregistré auprès de react-hook-form : la
 * frappe passe en capitales avant que le formulaire ne la lise.
 */
export function enregistreEnCapitales<
  R extends { onChange: (e: { target: unknown; type?: unknown }) => unknown },
>(champ: R) {
  return {
    ...champ,
    autoCapitalize: 'characters' as const,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      enCapitales(e);
      return champ.onChange(e);
    },
    onCompositionEnd: (e: CompositionEvent<HTMLInputElement>) => {
      enCapitales(e);
      void champ.onChange(e);
    },
  };
}
