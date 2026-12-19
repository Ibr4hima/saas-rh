import * as React from 'react';
import { cn } from '@teranga/ui';
import { Icon, type IconName } from './icons';

/* ────────────────────────────────────────────────────────────────
   Les messages de l'application, sans fond teinté ni cadre de couleur
   (ADR-0414) : l'icône du ton, puis le texte, aligné à gauche, comme dans
   les grands logiciels en ligne. Une erreur se lit en rouge ; le reste
   dans la couleur de son ton.

   `MessageEnLigne` : une ligne sous un champ, au-dessus d'un bouton, dans
   le pied d'une fenêtre ou en tête d'une page.
   `Encart` : une remarque à part dans une page ou une fenêtre ; un filet
   neutre la tient, l'icône seule porte la couleur.
   ──────────────────────────────────────────────────────────────── */

export type TonDuMessage = 'erreur' | 'attention' | 'succes' | 'info';

const TONS: Record<TonDuMessage, { icone: IconName; couleur: string }> = {
  erreur: { icone: 'error', couleur: 'text-danger' },
  attention: { icone: 'warning', couleur: 'text-warning' },
  succes: { icone: 'check_circle', couleur: 'text-success' },
  info: { icone: 'info_i', couleur: 'text-ink-muted' },
};

/** Le rôle par défaut : une erreur s'annonce aussitôt, le reste à son tour. */
const roleDe = (ton: TonDuMessage) => (ton === 'erreur' ? 'alert' : 'status');

export function MessageEnLigne({
  ton = 'erreur',
  icone,
  role,
  id,
  ref,
  className,
  children,
}: {
  ton?: TonDuMessage;
  /** À la place de l'icône du ton : `mail` pour un code envoyé, par exemple. */
  icone?: IconName;
  role?: React.AriaRole;
  id?: string;
  ref?: React.Ref<HTMLParagraphElement>;
  /** Marges, largeur, taille du texte : ce que la place du message demande. */
  className?: string;
  children: React.ReactNode;
}) {
  const t = TONS[ton];
  return (
    <p
      ref={ref}
      id={id}
      role={role ?? roleDe(ton)}
      className={cn(
        'flex items-start gap-2 text-left text-[13px] leading-snug',
        t.couleur,
        ton === 'erreur' && 'font-medium',
        className,
      )}
    >
      <Icon name={icone ?? t.icone} size={16} aria-hidden className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function Encart({
  ton = 'info',
  icone,
  role,
  className,
  children,
}: {
  ton?: TonDuMessage;
  icone?: IconName;
  /** Une erreur s'annonce ; une remarque posée avec la page, non. */
  role?: React.AriaRole;
  className?: string;
  children: React.ReactNode;
}) {
  const t = TONS[ton];
  return (
    <div
      role={role ?? (ton === 'erreur' ? 'alert' : undefined)}
      className={cn(
        'flex gap-2.5 rounded-bloc border border-line-soft bg-surface px-4 py-3 text-[13px] leading-relaxed text-ink-strong',
        className,
      )}
    >
      <Icon
        name={icone ?? t.icone}
        size={18}
        aria-hidden
        className={cn('mt-px shrink-0', t.couleur)}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
