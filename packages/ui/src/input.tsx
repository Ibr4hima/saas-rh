import * as React from 'react';
import { cn } from './cn';
import { DateInput } from './date';

/**
 * Champ de saisie, aux coins des boutons et des listes, comme dans e-Voting.
 *
 * La distinction avec un bouton se fait par le remplissage : un bouton est
 * plein ou bordé de la marque, un champ est blanc bordé de gris. Deux rayons
 * différents sur une même ligne se liraient comme un défaut d'alignement.
 */
export function Input({
  className,
  autoComplete = 'off',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  // Une date se tape en jj/mm/aaaa et se choisit dans notre calendrier,
  // pas dans celui du navigateur.
  if (props.type === 'date') return <DateInput className={className} {...props} />;
  return (
    <input
      // Pas de propositions du navigateur sous les champs : son historique
      // (« DGUPLI, DMG, DG… ») masque ce qu'on tape et n'aide pas à saisir
      // la fiche d'un autre. La connexion, les mots de passe et le code reçu
      // demandent les leurs explicitement.
      autoComplete={autoComplete}
      className={cn(
        'h-10 w-full rounded-controle border border-line-champ bg-surface px-3 text-sm text-ink',
        'placeholder:text-ink-muted/90',
        'transition-colors duration-150 ease-out',
        'focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
