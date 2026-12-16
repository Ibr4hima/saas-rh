'use client';

import { cn } from '@teranga/ui';

/* ────────────────────────────────────────────────────────────────
   Les chiffres en tête d'une fenêtre (ADR-0380). À gauche, une ligne par
   chiffre : son libellé entier, sur une ligne, sa valeur à droite, et sa
   jauge dessous quand elle en a une. À droite, le chiffre fort, en bleu,
   dans son propre cadre. Le résumé de l'évaluation et le détail d'un
   évaluateur le partagent : les libellés longs ne s'entassent plus dans des
   tuiles, et les valeurs se lisent sur une même colonne. Sur un téléphone,
   le chiffre fort passe en tête.
   ──────────────────────────────────────────────────────────────── */

export interface ChiffreEnTete {
  cle: string;
  libelle: string;
  /** La valeur, telle qu'elle s'écrit : « 3,33 », « 2 », « 100 % » ; `null` : non renseignée. */
  valeur: string | null;
  /** Après la valeur, en petit : « / 4 ». */
  sur?: string;
  /** La part que montre la jauge, de 0 à 1 ; sans part, pas de jauge. */
  part?: number;
}

export function ChiffresEnTete({ lignes, fort }: { lignes: ChiffreEnTete[]; fort: ChiffreEnTete }) {
  const avecJauges = lignes.some((l) => l.part !== undefined);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_14rem] sm:gap-6">
      {/* Avec leur jauge, les lignes se séparent par l'air : la jauge les
          rythme. Sans jauge, un filet mène l'œil du libellé à la valeur. */}
      <ul
        className={cn(
          'order-last flex flex-col justify-center sm:order-none',
          avecJauges ? 'gap-4' : 'divide-y divide-line-soft',
        )}
      >
        {lignes.map((l) => (
          <li key={l.cle} className={avecJauges ? undefined : 'py-3 first:pt-0 last:pb-0'}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 text-[13.5px] leading-snug font-semibold text-ink">
                {l.libelle}
              </span>
              {l.valeur === null ? (
                <span className="shrink-0 text-[13px] text-ink-muted/70">Non renseignée</span>
              ) : (
                <span className="shrink-0 whitespace-nowrap text-ink-strong tabular-nums">
                  <span className="text-[17px] leading-none font-extrabold">{l.valeur}</span>
                  {l.sur ? (
                    <>
                      {' '}
                      <span className="text-[12px] font-semibold text-ink-muted">{l.sur}</span>
                    </>
                  ) : null}
                </span>
              )}
            </div>
            {l.part !== undefined ? <Jauge part={l.part} className="mt-2 h-1" /> : null}
          </li>
        ))}
      </ul>
      <div className="flex flex-col justify-center rounded-bloc border border-primary/20 bg-primary-soft px-5 py-4">
        <p className="text-[10.5px] leading-snug font-bold tracking-[0.1em] text-primary uppercase">
          {fort.libelle}
        </p>
        {fort.valeur === null ? (
          <p className="mt-2 text-[13px] text-ink-muted">Non renseignée</p>
        ) : (
          <p className="mt-2 whitespace-nowrap text-primary tabular-nums">
            <span className="text-[32px] leading-none font-extrabold">{fort.valeur}</span>
            {fort.sur ? (
              <>
                {' '}
                <span className="text-[13px] font-semibold text-ink-muted">{fort.sur}</span>
              </>
            ) : null}
          </p>
        )}
        {fort.part !== undefined ? <Jauge part={fort.part} className="mt-3.5" /> : null}
      </div>
    </div>
  );
}

/**
 * La jauge d'une part : un rail bleu pâle, la part en bleu. La valeur
 * s'écrit à côté, en chiffres : la jauge ne la dit qu'aux yeux.
 */
export function Jauge({ part, className }: { part: number; className?: string }) {
  const largeur = Math.min(100, Math.max(0, part * 100));
  return (
    <span
      aria-hidden
      className={cn('block h-1.5 overflow-hidden rounded-full bg-primary/15', className)}
    >
      <span className="block h-full rounded-full bg-primary" style={{ width: `${largeur}%` }} />
    </span>
  );
}
