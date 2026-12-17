'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@teranga/ui';

/**
 * Emplacement réservé dans l'en-tête de l'écran, que la page vient remplir.
 *
 * Les onglets appartiennent à l'écran, pas à la coquille : c'est la page qui
 * connaît ses effectifs et ce qu'un onglet doit faire. Mais ils se posent DANS
 * l'en-tête, à côté du titre. Un portail règle les deux : la coquille laisse
 * la place, la page y écrit, et rien ne remonte de l'une à l'autre.
 */
export const ANCRE_ONGLETS = 'entete-onglets';

export interface Onglet {
  cle: string;
  label: string;
  compte?: number;
}

/**
 * Le contrôle lui-même, sans son emplacement.
 *
 * Il sert deux fois : dans l'en-tête sur écran large, et dans la page quand
 * l'en-tête n'a plus la place. Les mêmes coins aux deux endroits, ceux des
 * contrôles (ADR-0108) : 10 px pour le cadre, 7 px pour un onglet, et son
 * nombre en clair, sans pastille. Il a la hauteur des boutons de l'en-tête,
 * 36 px : un onglet de 28 px dans un cadre de 3 px. Les choix de même dessin
 * (« Oui » ou « Non », « Quelques heures » ou « Un ou plusieurs jours »)
 * ont la même mesure.
 */
export function Onglets({
  onglets,
  courant,
  onChange,
  className,
  label = 'Filtrer le personnel',
  pastilles = false,
}: {
  onglets: Onglet[];
  courant: string;
  onChange: (cle: string) => void;
  className?: string;
  /** Ce que filtrent les onglets, pour les lecteurs d'écran. */
  label?: string;
  /**
   * Le nombre dans une pastille, celle du nombre d'un titre de la campagne :
   * bleue sous l'onglet choisi, grise sous les autres (ADR-0388).
   */
  pastilles?: boolean;
}) {
  const boutons = React.useRef<(HTMLButtonElement | null)[]>([]);
  // Au clavier, comme le veut le motif des onglets : un seul arrêt de
  // tabulation, l'onglet choisi ; les flèches, Début et Fin vont d'un onglet
  // à l'autre et le choisissent (ADR-0397).
  const auClavier = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const ici = onglets.findIndex((o) => o.cle === courant);
    const dernier = onglets.length - 1;
    const cible =
      e.key === 'ArrowRight'
        ? ici >= dernier
          ? 0
          : ici + 1
        : e.key === 'ArrowLeft'
          ? ici <= 0
            ? dernier
            : ici - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? dernier
              : null;
    if (cible === null || cible === ici) return;
    e.preventDefault();
    onChange(onglets[cible]!.cle);
    boutons.current[cible]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={auClavier}
      className={cn(
        'flex items-center gap-1 rounded-groupe border border-line-soft bg-bg p-[3px]',
        className,
      )}
    >
      {onglets.map((o, i) => {
        const actif = o.cle === courant;
        // Sans onglet choisi, le premier garde l'arrêt de tabulation : la
        // rangée reste joignable au clavier.
        const arret = actif || (i === 0 && !onglets.some((x) => x.cle === courant));
        return (
          <button
            key={o.cle}
            ref={(el) => {
              boutons.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={actif}
            tabIndex={arret ? 0 : -1}
            onClick={() => onChange(o.cle)}
            className={cn(
              'flex items-center gap-2 h-7 rounded-controle-sm px-3.5 text-[12.5px] font-bold whitespace-nowrap transition-colors duration-150',
              'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
              actif ? 'bg-surface text-primary shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {o.label}
            {o.compte !== undefined && pastilles ? (
              <span
                className={cn(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                  actif ? 'bg-primary-soft text-primary' : 'bg-line-soft text-ink-muted',
                )}
              >
                {o.compte}
              </span>
            ) : o.compte !== undefined ? (
              <span
                className={cn(
                  'text-[11px] font-semibold',
                  actif ? 'text-primary' : 'text-ink-muted',
                )}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {o.compte}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function OngletsDeLEntete({
  onglets,
  courant,
  onChange,
  label,
}: {
  onglets: Onglet[];
  courant: string;
  onChange: (cle: string) => void;
  /** Ce que filtrent les onglets, pour les lecteurs d'écran. */
  label?: string;
}) {
  // Le portail ne peut viser sa cible qu'après le premier rendu du client :
  // au rendu serveur, l'élément n'existe pas encore.
  const [cible, setCible] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => setCible(document.getElementById(ANCRE_ONGLETS)), []);
  if (!cible) return null;

  return createPortal(
    // Posé sur le fond, le cadre prend le voile d'encre des rangées du menu :
    // le fond de la page ne le dessinerait pas sur le fond de la page.
    <Onglets
      onglets={onglets}
      courant={courant}
      onChange={onChange}
      label={label}
      className="border-transparent bg-menu-survol"
    />,
    cible,
  );
}
