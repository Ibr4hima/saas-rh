import * as React from 'react';
import { cn } from './cn';

/** Zone de texte, aux coins des champs. */
export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'min-h-24 w-full rounded-controle border border-line-champ bg-surface px-3 py-2.5 text-sm text-ink',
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
