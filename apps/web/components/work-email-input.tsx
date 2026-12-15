'use client';

import * as React from 'react';
import { DOMAINE_COURRIEL_PRO } from '@teranga/contracts';
import { useSaisieDeLaPartieLocale } from '../lib/partie-locale';

/**
 * Domaine des adresses professionnelles : le même que celui que le serveur
 * exige, à l'import comme à la saisie (ADR-0158).
 */
export const WORK_EMAIL_DOMAIN = DOMAINE_COURRIEL_PRO;

/** Recompose l'adresse complète, ou rien si la partie locale est vide. */
export function composeWorkEmail(local: string): string | undefined {
  const clean = local.trim();
  return clean ? `${clean}@${WORK_EMAIL_DOMAIN}` : undefined;
}

/**
 * Partie locale d'une adresse enregistrée, pour pré-remplir le champ.
 * Une adresse d'un autre domaine (import ancien) n'est PAS réécrite pour
 * autant : le formulaire n'envoie que les champs modifiés, si bien qu'une
 * adresse qu'on ne touche pas reste telle quelle en base.
 */
export function localWorkEmail(email: string | null | undefined): string {
  return (email ?? '').split('@')[0] ?? '';
}

/**
 * Champ d'adresse professionnelle : on ne saisit que ce qui varie.
 *
 * Le domaine est affiché DANS le champ, à droite, en gris — il fait partie de
 * l'adresse, pas d'une explication à côté. L'utilisateur voit donc l'adresse
 * complète se former à mesure qu'il tape, sans pouvoir se tromper de domaine
 * ni le saisir deux fois.
 *
 * La saisie est celle de la connexion (ADR-0354, ADR-0355) : « @ », le
 * domaine tapé à sa suite et ce qu'une adresse ne porte pas ne s'écrivent
 * pas ; une adresse collée n'y laisse que sa partie locale.
 */
export function WorkEmailInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (local: string) => void;
  /** Vide par défaut : le domaine à droite montre déjà la forme attendue. */
  placeholder?: string;
}) {
  const saisie = useSaisieDeLaPartieLocale(value, onChange);
  return (
    <div className="flex h-10 w-full items-center rounded-controle border border-line bg-surface transition-colors duration-150 ease-out focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-primary/40">
      <input
        id={id}
        type="text"
        inputMode="email"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none"
        placeholder={placeholder}
        value={value}
        {...saisie}
      />
      <span
        aria-hidden
        className="shrink-0 border-l border-line-soft px-3 text-sm text-ink-muted select-none"
      >
        @{WORK_EMAIL_DOMAIN}
      </span>
    </div>
  );
}
