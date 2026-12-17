'use client';

import { useCallback, useRef, useState } from 'react';
import {
  NIVEAUX_DE_COMPETENCE,
  NOTE_SUR,
  type ComptesDesNiveaux,
  type Niveau,
} from '@teranga/contracts';
import { cn } from '@teranga/ui';
import { chiffre, ecartEnChiffres, ecartEntre, pourCent, totalDes } from '../../lib/synthese';

/* ────────────────────────────────────────────────────────────────
   Les graphiques de la synthèse des évaluations (ADR-0332, ADR-0334).

   Deux formes, pas plus. Une barre de note pour une moyenne sur 4 : la
   piste entière vaut 4 (ADR-0338), la valeur s'écrit à côté. Une barre de
   répartition pour les niveaux d'une compétence : Excellent à gauche, Non
   acceptable à droite, sans chiffre dedans. Les nombres restent dans les
   encres du texte ; le détail d'une barre s'ouvre au survol ou au clavier,
   dans une infobulle.
   ──────────────────────────────────────────────────────────────── */

/** De gauche à droite, et dans la légende : du meilleur niveau au plus bas. */
export const ORDRE_DES_NIVEAUX: readonly Niveau[] = ['A', 'B', 'C', 'D'];

const FOND: Record<Niveau, string> = {
  A: 'bg-chart-a',
  B: 'bg-chart-b',
  C: 'bg-chart-c',
  D: 'bg-chart-d',
};

const ENTETE = 'text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase';

// ──────────────────────────────────────────────── l'infobulle

interface EtatDeLaBulle {
  x: number;
  haut: number;
  bas: number;
  largeur: number;
  contenu: React.ReactNode;
}

/**
 * L'infobulle d'un graphique : posée au-dessus de la marque survolée ou
 * atteinte au clavier, dessous quand le haut du cadre est trop proche.
 */
function useBulle() {
  const cadre = useRef<HTMLDivElement>(null);
  const [bulle, setBulle] = useState<EtatDeLaBulle | null>(null);
  const montrer = useCallback((cible: Element, contenu: React.ReactNode) => {
    const c = cadre.current?.getBoundingClientRect();
    if (!c) return;
    const r = cible.getBoundingClientRect();
    setBulle({
      x: r.left + r.width / 2 - c.left,
      haut: r.top - c.top,
      bas: r.bottom - c.top,
      largeur: c.width,
      contenu,
    });
  }, []);
  const cacher = useCallback(() => setBulle(null), []);
  return { cadre, bulle, montrer, cacher };
}

function Bulle({ etat }: { etat: EtatDeLaBulle | null }) {
  if (!etat) return null;
  const demi = Math.min(130, etat.largeur / 2);
  const x = Math.min(Math.max(etat.x, demi), etat.largeur - demi);
  const dessous = etat.haut < 110;
  return (
    <div
      role="tooltip"
      className={cn(
        'pointer-events-none absolute z-30 w-max max-w-[260px] -translate-x-1/2 rounded-controle border border-card-line bg-surface px-3 py-2.5 text-[12px] leading-snug text-ink shadow-lg',
        !dessous && '-translate-y-full',
      )}
      style={{ left: x, top: dessous ? etat.bas + 8 : etat.haut - 8 }}
    >
      {etat.contenu}
    </div>
  );
}

/** Les niveaux comptés, dans une infobulle : une ligne par niveau, du meilleur au plus bas. */
export function ComptesEnLignes({ comptes }: { comptes: ComptesDesNiveaux }) {
  const total = totalDes(comptes);
  return (
    <ul className="mt-1.5 flex flex-col gap-1">
      {ORDRE_DES_NIVEAUX.map((n) => (
        <li key={n} className="flex items-center gap-2">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-[3px]', FOND[n])} />
          <span className="flex-1">{NIVEAUX_DE_COMPETENCE[n]}</span>
          <span className="font-semibold tabular-nums">{comptes[n]}</span>
          <span className="w-10 text-right text-ink-muted tabular-nums">
            {pourCent(comptes[n], total)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Les niveaux comptés, en une phrase pour un lecteur d'écran. */
export const comptesEnPhrase = (comptes: ComptesDesNiveaux) =>
  ORDRE_DES_NIVEAUX.map((n) => `${NIVEAUX_DE_COMPETENCE[n]} ${comptes[n]}`).join(', ');

// ──────────────────────────────────────────────── les pièces

/** La légende des niveaux, dans l'ordre des barres : Excellent à gauche, Non acceptable à droite. */
export function LegendeDesNiveaux() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted">
      {ORDRE_DES_NIVEAUX.map((n) => (
        <li key={n} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn('size-2.5 rounded-[3px]', FOND[n])} />
          {NIVEAUX_DE_COMPETENCE[n]}
        </li>
      ))}
    </ul>
  );
}

/** La légende des barres comparées : l'auto-évaluation en bleu clair, le N+1 en bleu soutenu. */
export function LegendeAutoEtN1() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted">
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-[3px] bg-chart-b" />
        Auto-évaluation
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-[3px] bg-chart-a" />
        Évaluation du N+1
      </li>
    </ul>
  );
}

/**
 * Un choix parmi deux ou trois, en boutons accolés : le personnel. Il a la
 * mesure des onglets, 36 px : un bouton de 28 px dans un cadre de 3 px
 * (ADR-0358).
 */
export function ChoixAccoles<T extends string>({
  libelle,
  valeur,
  choix,
  onChoisir,
}: {
  libelle: string;
  valeur: T;
  choix: readonly { valeur: T; libelle: string }[];
  onChoisir: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className="inline-flex gap-1 rounded-groupe border border-line-soft bg-bg p-[3px]"
    >
      {choix.map((c) => (
        <button
          key={c.valeur}
          type="button"
          role="radio"
          aria-checked={valeur === c.valeur}
          onClick={() => onChoisir(c.valeur)}
          className={cn(
            'h-7 rounded-controle-sm px-3 text-[12.5px] font-bold whitespace-nowrap transition-colors',
            'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
            valeur === c.valeur
              ? 'bg-surface text-primary shadow-sm'
              : 'text-ink-muted hover:text-ink',
          )}
        >
          {c.libelle}
        </button>
      ))}
    </div>
  );
}

/** Un grand nombre : son nom, sa valeur en Anton, son unité, et une ligne qui le précise. */
export function Tuile({
  label,
  valeur,
  unite,
  detail,
}: {
  label: string;
  valeur: string | null;
  unite?: string;
  detail?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-bloc border border-card-line bg-surface px-5 py-4 shadow-xs">
      <p className={ENTETE}>{label}</p>
      <p className="mt-2.5 flex items-baseline gap-1.5">
        <span
          className={cn(
            'font-titre text-[32px] leading-none tracking-[0.01em] sm:text-[36px]',
            // En grand, 3:1 suffit ; plus pâle, « Aucune » ne se lisait plus.
            valeur === null ? 'text-ink-muted/80' : 'text-ink-strong',
          )}
        >
          {valeur ?? 'Aucune'}
        </span>
        {unite && valeur !== null ? (
          <span className="text-[12.5px] font-semibold text-ink-muted">{unite}</span>
        ) : null}
      </p>
      {detail ? <p className="mt-2 text-[12px] leading-snug text-ink-muted">{detail}</p> : null}
    </div>
  );
}

/** Un écart, en texte : signé, dans l'encre du texte. */
export function Ecart({ valeur, className }: { valeur: number | null; className?: string }) {
  if (valeur === null) return <span className="text-ink-muted">Aucun</span>;
  return (
    <span className={cn('font-semibold whitespace-nowrap tabular-nums', className)}>
      {ecartEnChiffres(valeur)}
    </span>
  );
}

// ──────────────────────────────────────────────── les barres

/** Une note sur 4 en barre : la piste entière vaut 4 (ADR-0338). */
export function BarreDeNote({
  valeur,
  couleur = 'bg-chart',
  attenuee = false,
}: {
  valeur: number | null;
  /** La couleur de la marque : le bleu des graphiques, ou celui d'une série comparée. */
  couleur?: string;
  /** Une barre hors du filtre, quand le graphique compare tout le monde. */
  attenuee?: boolean;
}) {
  return (
    <div className="h-2.5 overflow-hidden rounded-[4px] bg-chart-track">
      {valeur !== null && valeur > 0 ? (
        <div
          className={cn('h-full rounded-[4px]', couleur, attenuee && 'opacity-35')}
          style={{ width: `${Math.min(valeur / NOTE_SUR, 1) * 100}%` }}
        />
      ) : null}
    </div>
  );
}

/** Des niveaux comptés, en une barre pleine : Excellent à gauche, Non acceptable à droite. */
export function BarreDeRepartition({ comptes }: { comptes: ComptesDesNiveaux }) {
  const total = totalDes(comptes);
  const presents = ORDRE_DES_NIVEAUX.filter((n) => comptes[n] > 0);
  return (
    <div className="flex h-4 gap-[2px]">
      {total === 0 ? <span className="flex-1 rounded-[4px] bg-chart-track" /> : null}
      {presents.map((n, i) => (
        <span
          key={n}
          className={cn(
            'h-full min-w-[3px]',
            FOND[n],
            i === 0 && 'rounded-l-[4px]',
            i === presents.length - 1 && 'rounded-r-[4px]',
          )}
          style={{ width: `${(comptes[n] / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

// ──────────────────────────────────────────────── le graphique en barres

/** Une ligne du graphique : un intitulé, sa barre, sa valeur. */
export interface LigneDuGraphe {
  cle: string;
  libelle: React.ReactNode;
  /** Une ligne plus discrète sous l'intitulé : un nombre de fiches, une direction. */
  precision?: React.ReactNode;
  barre: React.ReactNode;
  valeur: string | null;
  /** Ce que dit la barre, pour un lecteur d'écran. */
  resume: string;
  /** Le détail de la barre, au survol et au clavier. */
  bulle?: React.ReactNode;
  /** Une ligne hors du filtre, quand le graphique compare tout le monde. */
  attenuee?: boolean;
}

/**
 * Des barres l'une sous l'autre : l'intitulé à gauche, la barre, la valeur à
 * droite. Dans une carte étroite, l'intitulé passe au-dessus de sa barre.
 */
export function GrapheEnBarres({
  lignes,
  colonnes,
}: {
  lignes: readonly LigneDuGraphe[];
  /** Les titres des colonnes, quand la carte est assez large : l'intitulé et la valeur. */
  colonnes?: { libelle: string; valeur: string };
}) {
  const { cadre, bulle, montrer, cacher } = useBulle();
  return (
    <div ref={cadre} className="@container relative">
      {colonnes ? (
        <div className="hidden grid-cols-[minmax(0,15rem)_minmax(0,1fr)_3.5rem] gap-x-5 pb-1.5 @[38rem]:grid">
          <span className={ENTETE}>{colonnes.libelle}</span>
          <span />
          <span className={cn(ENTETE, 'text-right')}>{colonnes.valeur}</span>
        </div>
      ) : null}
      <ol>
        {lignes.map((l) => (
          <li
            key={l.cle}
            className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1.5 border-t border-line-soft py-2.5 first:border-t-0 @[38rem]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_3.5rem] @[38rem]:gap-x-5"
          >
            <div className="col-span-2 min-w-0 @[38rem]:col-span-1">
              <p
                className={cn(
                  'text-[13px] leading-snug font-semibold',
                  l.attenuee ? 'text-ink-muted' : 'text-ink-strong',
                )}
              >
                {l.libelle}
              </p>
              {l.precision ? (
                <p className="text-[12px] leading-snug text-ink-muted">{l.precision}</p>
              ) : null}
            </div>
            <div
              role="img"
              aria-label={l.resume}
              tabIndex={l.bulle ? 0 : undefined}
              onMouseEnter={l.bulle ? (e) => montrer(e.currentTarget, l.bulle) : undefined}
              onMouseLeave={l.bulle ? cacher : undefined}
              onFocus={l.bulle ? (e) => montrer(e.currentTarget, l.bulle) : undefined}
              onBlur={l.bulle ? cacher : undefined}
              className={cn(
                'rounded-[4px] py-1',
                l.bulle &&
                  'cursor-default focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
              )}
            >
              {l.barre}
            </div>
            <span
              className={cn(
                'text-right text-[13.5px] font-bold tabular-nums',
                l.attenuee ? 'text-ink-muted' : 'text-ink-strong',
              )}
            >
              {l.valeur}
            </span>
          </li>
        ))}
      </ol>
      <Bulle etat={bulle} />
    </div>
  );
}

// ──────────────────────────────────────────────── l'auto-évaluation face au N+1

/** Une partie de la note, en moyenne, vue par l'agent et par le N+1. */
export interface PartieComparee {
  cle: string;
  libelle: string;
  agent: number | null;
  n1: number | null;
}

/**
 * Chaque partie de la note en deux barres, l'auto-évaluation au-dessus, le
 * N+1 dessous, et leur écart à droite de l'intitulé.
 */
export function BarresComparees({ parties }: { parties: readonly PartieComparee[] }) {
  return (
    <ul className="flex flex-col">
      {parties.map((p) => (
        <li
          key={p.cle}
          className="flex flex-col gap-2 border-t border-line-soft py-3.5 first:border-t-0 first:pt-0 last:pb-0"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[13.5px] font-bold text-ink-strong">{p.libelle}</span>
            <span className="text-[12.5px] whitespace-nowrap text-ink-muted">
              Écart <Ecart valeur={ecartEntre(p.agent, p.n1)} className="text-ink-strong" />
            </span>
          </div>
          <BarreNommee libelle="Auto-évaluation" valeur={p.agent} couleur="bg-chart-b" />
          <BarreNommee libelle="N+1" valeur={p.n1} couleur="bg-chart-a" />
        </li>
      ))}
    </ul>
  );
}

function BarreNommee({
  libelle,
  valeur,
  couleur,
}: {
  libelle: string;
  valeur: number | null;
  couleur: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${libelle} : ${valeur !== null ? chiffre(valeur) : 'aucune note'}`}
      className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.75rem] items-center gap-x-3"
    >
      <span aria-hidden className="text-[12px] text-ink-muted">
        {libelle}
      </span>
      <BarreDeNote valeur={valeur} couleur={couleur} />
      <span
        aria-hidden
        className="text-right text-[13px] font-semibold text-ink-strong tabular-nums"
      >
        {valeur !== null ? chiffre(valeur) : ''}
      </span>
    </div>
  );
}
