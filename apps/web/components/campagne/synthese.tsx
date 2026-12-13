'use client';

import Link from 'next/link';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  NIVEAUX_DE_COMPETENCE,
  type ComptesDesNiveaux,
  type FicheDeLaSynthese,
  type Niveau,
} from '@teranga/contracts';
import { cn, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { ficheDeLaDCH } from '../../lib/campagne';
import {
  arrondi,
  chiffre,
  directionDe,
  ecartDe,
  ecartEnChiffres,
  ecartEntre,
  niveauDeLaNote,
  pourCent,
  totalDes,
  type LigneDeNiveaux,
} from '../../lib/synthese';

/* ────────────────────────────────────────────────────────────────
   Les graphiques de la synthèse des évaluations (ADR-0332).

   Une seule échelle de couleurs pour les niveaux, partout : deux bleus
   pour Excellent et Satisfaisant, à droite du centre ; deux oranges pour
   À améliorer et Non acceptable, à gauche ; le plus soutenu aux extrêmes.
   Les nombres restent dans les encres du texte, jamais dans la couleur
   d'une série. Chaque marque répond au survol et au clavier par une
   infobulle, et chaque graphique a son tableau.
   ──────────────────────────────────────────────────────────────── */

/** De gauche à droite : le négatif, puis le positif. */
export const ORDRE_DES_NIVEAUX: readonly Niveau[] = ['D', 'C', 'B', 'A'];

const FOND: Record<Niveau, string> = {
  A: 'bg-chart-a',
  B: 'bg-chart-b',
  C: 'bg-chart-c',
  D: 'bg-chart-d',
};
const ENCRE: Record<Niveau, string> = {
  A: 'text-chart-a-ink',
  B: 'text-chart-b-ink',
  C: 'text-chart-c-ink',
  D: 'text-chart-d-ink',
};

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
export function useBulle() {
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

export function Bulle({ etat }: { etat: EtatDeLaBulle | null }) {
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
function ComptesEnLignes({ comptes }: { comptes: ComptesDesNiveaux }) {
  const total = totalDes(comptes);
  return (
    <ul className="mt-1.5 flex flex-col gap-1">
      {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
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

/** La largeur d'un élément, suivie : un graphique en SVG se dessine au pixel près. */
export function useLargeur<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [largeur, setLargeur] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setLargeur(Math.round(el.getBoundingClientRect().width));
    const suivi = new ResizeObserver(([e]) => {
      if (e) setLargeur(Math.round(e.contentRect.width));
    });
    suivi.observe(el);
    return () => suivi.disconnect();
  }, []);
  return [ref, largeur] as const;
}

// ──────────────────────────────────────────────── les pièces

/** La légende des niveaux, dans l'ordre des barres : Non acceptable à gauche, Excellent à droite. */
export function LegendeDesNiveaux({ className }: { className?: string }) {
  return (
    <ul
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted',
        className,
      )}
    >
      {ORDRE_DES_NIVEAUX.map((n) => (
        <li key={n} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn('size-2.5 rounded-[3px]', FOND[n])} />
          {NIVEAUX_DE_COMPETENCE[n]}
        </li>
      ))}
    </ul>
  );
}

/** Un choix parmi deux ou trois, en boutons accolés : la vue, le personnel. */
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
            'h-8 rounded-controle-sm px-3 text-[12.5px] font-bold whitespace-nowrap transition-colors',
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

export type Vue = 'graphique' | 'tableau';
export const VUES: readonly { valeur: Vue; libelle: string }[] = [
  { valeur: 'graphique', libelle: 'Graphique' },
  { valeur: 'tableau', libelle: 'Tableau' },
];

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
      <p className="text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">{label}</p>
      <p className="mt-2.5 flex items-baseline gap-1.5">
        <span
          className={cn(
            'font-titre text-[32px] leading-none tracking-[0.01em] sm:text-[36px]',
            valeur === null ? 'text-ink-muted/45' : 'text-ink-strong',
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

/** Un écart, en texte : signé, dans l'encre du texte ; les points en infobulle. */
export function Ecart({ valeur, className }: { valeur: number | null; className?: string }) {
  if (valeur === null) return <span className="text-ink-muted/45">Aucun</span>;
  return (
    <span className={cn('font-semibold whitespace-nowrap tabular-nums', className)}>
      {ecartEnChiffres(valeur)}
    </span>
  );
}

// ──────────────────────────────────────────────── la barre divergente

/**
 * Les niveaux d'une compétence en une barre : À améliorer et Non acceptable
 * à gauche du centre, Satisfaisant et Excellent à droite, chaque moitié
 * comptant pour cent pour cent. Les bouts sont arrondis, le centre est droit.
 */
export function BarreDesNiveaux({ comptes }: { comptes: ComptesDesNiveaux }) {
  const total = totalDes(comptes);
  const bout = (cote: 'gauche' | 'droite'): Niveau | null =>
    cote === 'gauche'
      ? comptes.D
        ? 'D'
        : comptes.C
          ? 'C'
          : null
      : comptes.A
        ? 'A'
        : comptes.B
          ? 'B'
          : null;
  const segment = (n: Niveau, cote: 'gauche' | 'droite') => {
    const part = total > 0 ? comptes[n] / total : 0;
    if (part === 0) return null;
    return (
      <span
        key={n}
        className={cn(
          'flex h-full min-w-[3px] items-center justify-center overflow-hidden text-[11px] font-bold tabular-nums',
          FOND[n],
          ENCRE[n],
          bout(cote) === n && (cote === 'gauche' ? 'rounded-l-[4px]' : 'rounded-r-[4px]'),
        )}
        style={{ width: `${part * 100}%` }}
      >
        {part >= 0.14 ? comptes[n] : null}
      </span>
    );
  };
  return (
    <div className="relative grid h-5 grid-cols-2 gap-[2px]">
      <div className="flex justify-end gap-[2px]">
        {segment('D', 'gauche')}
        {segment('C', 'gauche')}
      </div>
      <div className="flex gap-[2px]">
        {segment('B', 'droite')}
        {segment('A', 'droite')}
      </div>
    </div>
  );
}

/** Les repères verticaux d'une barre divergente : le centre, et la moitié de chaque côté. */
function Grille() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {[25, 75].map((x) => (
        <span key={x} className="absolute inset-y-0 w-px bg-line-soft" style={{ left: `${x}%` }} />
      ))}
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line" />
    </div>
  );
}

/** L'axe d'une barre divergente : cent pour cent à chaque bout, zéro au centre. */
function AxeDesParts() {
  const reperes = [
    { x: 0, texte: '100 %', place: 'translate-x-0' },
    { x: 25, texte: '50 %', place: '-translate-x-1/2' },
    { x: 50, texte: '0', place: '-translate-x-1/2' },
    { x: 75, texte: '50 %', place: '-translate-x-1/2' },
    { x: 100, texte: '100 %', place: '-translate-x-full' },
  ];
  return (
    <div aria-hidden className="relative h-4 text-[10.5px] text-ink-muted tabular-nums">
      {reperes.map((r) => (
        <span
          key={r.x}
          className={cn('absolute top-0 whitespace-nowrap', r.place)}
          style={{ left: `${r.x}%` }}
        >
          {r.texte.replace(' ', ' ')}
        </span>
      ))}
    </div>
  );
}

/**
 * Des compétences, chacune en barre divergente, la mieux notée en haut ; à
 * droite, la moyenne du N+1, et, s'il y a lieu, celle des auto-évaluations
 * et leur écart. Sur un téléphone, l'intitulé passe au-dessus de sa barre.
 */
export function GrapheDesNiveaux({
  lignes,
  avecAuto,
  libelleDeLaMoyenne,
  compte,
}: {
  lignes: readonly LigneDeNiveaux[];
  avecAuto: boolean;
  libelleDeLaMoyenne: string;
  /** Ce que compte chaque niveau donné, dans l'infobulle : « 31 fiches », « 30 agents ». */
  compte: (n: number) => string;
}) {
  const { cadre, bulle, montrer, cacher } = useBulle();
  const colonnes = avecAuto
    ? '@[46rem]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_3.75rem_3.75rem_3.75rem]'
    : '@[46rem]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_3.75rem]';
  return (
    <div ref={cadre} className="@container relative">
      <div className={cn('hidden items-end gap-x-4 pb-1.5 @[46rem]:grid', colonnes)}>
        <span className="text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          Compétence
        </span>
        <AxeDesParts />
        <span className="text-right text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          {libelleDeLaMoyenne}
        </span>
        {avecAuto ? (
          <>
            <span className="text-right text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
              Auto
            </span>
            <span className="text-right text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
              Écart
            </span>
          </>
        ) : null}
      </div>
      <ol>
        {lignes.map((l) => {
          const total = totalDes(l.comptes);
          const ecart = ecartEntre(l.auto, l.moyenne);
          const resume = `${l.intitule} : ${ORDRE_DES_NIVEAUX.slice()
            .reverse()
            .map((n) => `${NIVEAUX_DE_COMPETENCE[n]} ${l.comptes[n]}`)
            .join(', ')}${l.moyenne !== null ? `, moyenne ${chiffre(l.moyenne)}` : ''}`;
          const contenu = (
            <>
              <p className="font-bold text-ink-strong">{l.intitule}</p>
              <ComptesEnLignes comptes={l.comptes} />
              <p className="mt-2 border-t border-line-soft pt-2 text-ink-muted">
                {libelleDeLaMoyenne}{' '}
                <span className="font-semibold text-ink tabular-nums">
                  {l.moyenne !== null ? chiffre(l.moyenne) : 'aucune'}
                </span>
                {l.auto !== null ? (
                  <>
                    {' '}
                    · Auto{' '}
                    <span className="font-semibold text-ink tabular-nums">{chiffre(l.auto)}</span>
                  </>
                ) : null}{' '}
                · {compte(total)}
              </p>
            </>
          );
          return (
            <li
              key={l.cle}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-soft py-2.5 first:border-t-0',
                colonnes,
              )}
            >
              <span className="col-start-1 row-start-1 text-[13px] leading-snug font-semibold text-ink-strong">
                {l.intitule}
              </span>
              {/* Sur un téléphone, la moyenne reste à côté de l'intitulé ; la barre passe dessous. */}
              <div
                tabIndex={0}
                role="img"
                aria-label={resume}
                onMouseEnter={(e) => montrer(e.currentTarget, contenu)}
                onMouseLeave={cacher}
                onFocus={(e) => montrer(e.currentTarget, contenu)}
                onBlur={cacher}
                className="relative col-span-2 row-start-2 mt-2 cursor-default rounded-[4px] py-1 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none @[46rem]:col-span-1 @[46rem]:col-start-2 @[46rem]:row-start-1 @[46rem]:mt-0"
              >
                <Grille />
                <BarreDesNiveaux comptes={l.comptes} />
              </div>
              <span className="col-start-2 row-start-1 text-right text-[13.5px] font-bold text-ink-strong tabular-nums @[46rem]:col-start-3">
                {l.moyenne !== null ? chiffre(l.moyenne) : null}
              </span>
              {avecAuto ? (
                <>
                  <span className="hidden text-right text-[13px] text-ink-muted tabular-nums @[46rem]:col-start-4 @[46rem]:row-start-1 @[46rem]:block">
                    {l.auto !== null ? chiffre(l.auto) : null}
                  </span>
                  <span className="hidden text-right text-[13px] @[46rem]:col-start-5 @[46rem]:row-start-1 @[46rem]:block">
                    <Ecart valeur={ecart} />
                  </span>
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Bulle etat={bulle} />
    </div>
  );
}

/** Le tableau d'un graphique de niveaux : les comptes, la moyenne, l'auto-évaluation, l'écart. */
export function TableauDesNiveaux({
  lignes,
  avecAuto,
  libelleDeLaMoyenne,
}: {
  lignes: readonly LigneDeNiveaux[];
  avecAuto: boolean;
  libelleDeLaMoyenne: string;
}) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <THead>
          <tr>
            <Th>Compétence</Th>
            {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
              <Th key={n} className="text-right">
                {NIVEAUX_DE_COMPETENCE[n]}
              </Th>
            ))}
            <Th className="text-right">{libelleDeLaMoyenne}</Th>
            {avecAuto ? (
              <>
                <Th className="text-right">Auto</Th>
                <Th className="text-right">Écart</Th>
              </>
            ) : null}
          </tr>
        </THead>
        <TBody>
          {lignes.map((l) => (
            <Tr key={l.cle}>
              <Td className="font-semibold text-ink-strong">{l.intitule}</Td>
              {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
                <Td key={n} className="text-right tabular-nums">
                  {l.comptes[n]}
                </Td>
              ))}
              <Td className="text-right font-semibold tabular-nums">
                {l.moyenne !== null ? chiffre(l.moyenne) : null}
              </Td>
              {avecAuto ? (
                <>
                  <Td className="text-right tabular-nums">
                    {l.auto !== null ? chiffre(l.auto) : null}
                  </Td>
                  <Td className="text-right">
                    <Ecart valeur={ecartEntre(l.auto, l.moyenne)} />
                  </Td>
                </>
              ) : null}
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

// ──────────────────────────────────────────────── le nuage des notes

const MIN = 20;
const MAX = 100;
const GRADUATIONS = [25, 50, 75, 100];

/** Des fiches au même point du nuage : une seule marque, avec leur nombre. */
interface Point {
  agent: number;
  n1: number;
  fiches: FicheDeLaSynthese[];
}

function pointsDu(fiches: readonly FicheDeLaSynthese[]): Point[] {
  const points = new Map<string, Point>();
  for (const f of fiches) {
    if (f.note.agent === null || f.note.n1 === null) continue;
    const agent = arrondi(f.note.agent);
    const n1 = arrondi(f.note.n1);
    const cle = `${agent}:${n1}`;
    const p = points.get(cle) ?? { agent, n1, fiches: [] };
    p.fiches.push(f);
    points.set(cle, p);
  }
  return [...points.values()];
}

/**
 * Chaque fiche en un point : en abscisse la note de l'auto-évaluation, en
 * ordonnée celle du N+1. Sur la diagonale, les deux s'accordent ; dessous,
 * l'agent se note plus haut que le N+1 ; dessus, plus bas.
 */
export function NuageDesNotes({
  fiches,
  onOuvrir,
}: {
  fiches: readonly FicheDeLaSynthese[];
  onOuvrir: (employeeId: string) => void;
}) {
  const [ref, largeur] = useLargeur<HTMLDivElement>();
  const { cadre, bulle, montrer, cacher } = useBulle();
  const points = pointsDu(fiches);
  const L = largeur;
  const H = Math.round(Math.min(Math.max(L * 0.8, 260), 400));
  const m = { haut: 28, droite: 14, bas: 40, gauche: 34 };
  const x = (v: number) => m.gauche + ((v - MIN) / (MAX - MIN)) * (L - m.gauche - m.droite);
  const y = (v: number) => H - m.bas - ((v - MIN) / (MAX - MIN)) * (H - m.haut - m.bas);
  const contenuDe = (p: Point) => (
    <>
      {p.fiches.slice(0, 5).map((f) => (
        <p key={f.employeeId} className="font-bold text-ink-strong">
          {f.prenom} {f.nom}
          <span className="ml-1.5 font-normal text-ink-muted">{directionDe(f)}</span>
        </p>
      ))}
      {p.fiches.length > 5 ? (
        <p className="text-ink-muted">et {p.fiches.length - 5} de plus</p>
      ) : null}
      <p className="mt-1.5 text-ink-muted">
        Auto <span className="font-semibold text-ink tabular-nums">{chiffre(p.agent)}</span> · N+1{' '}
        <span className="font-semibold text-ink tabular-nums">{chiffre(p.n1)}</span> · Écart{' '}
        <span className="font-semibold text-ink tabular-nums">
          {ecartEnChiffres(ecartEntre(p.agent, p.n1) ?? 0)}
        </span>
      </p>
    </>
  );
  return (
    <div ref={cadre} className="relative">
      <div ref={ref} className="w-full">
        {L > 0 ? (
          <svg
            width={L}
            height={H}
            role="img"
            aria-label="Note de l’auto-évaluation et note du N+1, une marque par fiche"
            className="block overflow-visible"
          >
            {GRADUATIONS.map((g) => (
              <g key={g}>
                <line
                  x1={x(MIN)}
                  x2={x(MAX)}
                  y1={y(g)}
                  y2={y(g)}
                  className="stroke-line-soft"
                  strokeWidth={1}
                />
                <line
                  x1={x(g)}
                  x2={x(g)}
                  y1={y(MIN)}
                  y2={y(MAX)}
                  className="stroke-line-soft"
                  strokeWidth={1}
                />
                <text
                  x={x(MIN) - 8}
                  y={y(g)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-ink-muted text-[10.5px] tabular-nums"
                >
                  {g}
                </text>
                <text
                  x={x(g)}
                  y={y(MIN) + 16}
                  textAnchor="middle"
                  className="fill-ink-muted text-[10.5px] tabular-nums"
                >
                  {g}
                </text>
              </g>
            ))}
            {/* La diagonale : la même note des deux côtés. */}
            <line
              x1={x(MIN)}
              y1={y(MIN)}
              x2={x(MAX)}
              y2={y(MAX)}
              className="stroke-ink-muted"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
            <text
              x={x(MAX) - 6}
              y={y(MAX) - 8}
              textAnchor="end"
              className="fill-ink-muted text-[11px] font-semibold"
            >
              Même note
            </text>
            <text x={x(MIN) + 6} y={y(MAX) + 14} className="fill-ink-muted text-[11px]">
              Le N+1 note plus haut
            </text>
            <text
              x={x(MAX) - 6}
              y={y(MIN) - 8}
              textAnchor="end"
              className="fill-ink-muted text-[11px]"
            >
              L’agent se note plus haut
            </text>
            <text
              x={x(MIN)}
              y={14}
              textAnchor="start"
              className="fill-ink-muted text-[11px] font-bold"
            >
              Note du N+1
            </text>
            <text
              x={x(MAX)}
              y={H - 6}
              textAnchor="end"
              className="fill-ink-muted text-[11px] font-bold"
            >
              Note de l’auto-évaluation
            </text>
            {points.map((p) => {
              const seul = p.fiches.length === 1 ? p.fiches[0]! : null;
              const cx = x(p.agent);
              const cy = y(p.n1);
              return (
                <g
                  key={`${p.agent}:${p.n1}`}
                  tabIndex={0}
                  role={seul ? 'link' : 'img'}
                  aria-label={`${p.fiches.map((f) => `${f.prenom} ${f.nom}`).join(', ')} : auto ${chiffre(p.agent)}, N+1 ${chiffre(p.n1)}`}
                  onMouseEnter={(e) => montrer(e.currentTarget, contenuDe(p))}
                  onMouseLeave={cacher}
                  onFocus={(e) => montrer(e.currentTarget, contenuDe(p))}
                  onBlur={cacher}
                  onClick={seul ? () => onOuvrir(seul.employeeId) : undefined}
                  onKeyDown={(e) => {
                    if (seul && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onOuvrir(seul.employeeId);
                    }
                  }}
                  className={cn(
                    'outline-none [&:focus-visible>circle:last-of-type]:stroke-primary',
                    seul && 'cursor-pointer',
                  )}
                >
                  <circle cx={cx} cy={cy} r={12} fill="transparent" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={p.fiches.length > 1 ? 7 : 5}
                    className="fill-chart stroke-surface"
                    strokeWidth={2}
                  />
                  {p.fiches.length > 1 ? (
                    <text
                      x={cx + 10}
                      y={cy}
                      dy="0.32em"
                      className="fill-ink text-[10.5px] font-bold tabular-nums"
                    >
                      {p.fiches.length}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        ) : (
          <div style={{ height: 300 }} />
        )}
      </div>
      <Bulle etat={bulle} />
    </div>
  );
}

/** Le tableau du nuage : chaque fiche, sa note d'auto-évaluation, celle du N+1, l'écart. */
export function TableauDesNotes({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const lignes = fiches
    .filter((f) => f.note.agent !== null && f.note.n1 !== null)
    .sort((a, b) => (ecartDe(b.note) ?? 0) - (ecartDe(a.note) ?? 0));
  return (
    <div className="max-h-[420px] overflow-auto">
      <Table>
        <THead>
          <tr>
            <Th>Agent</Th>
            <Th className="max-sm:hidden">Direction</Th>
            <Th className="text-right">Auto</Th>
            <Th className="text-right">N+1</Th>
            <Th className="text-right">Écart</Th>
          </tr>
        </THead>
        <TBody>
          {lignes.map((f) => (
            <Tr key={f.employeeId}>
              <Td>
                <Link
                  href={ficheDeLaDCH(f.employeeId)}
                  className="font-semibold text-ink-strong hover:text-primary"
                >
                  {f.prenom} {f.nom}
                </Link>
              </Td>
              <Td className="max-sm:hidden" title={f.directionNom ?? undefined}>
                {directionDe(f)}
              </Td>
              <Td className="text-right tabular-nums">{chiffre(f.note.agent!)}</Td>
              <Td className="text-right font-semibold tabular-nums">{chiffre(f.note.n1!)}</Td>
              <Td className="text-right">
                <Ecart valeur={ecartDe(f.note)} />
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

// ──────────────────────────────────────────────── l'haltère

const BAS = 25;
const HAUT = 100;
const place = (v: number) => `${((Math.min(Math.max(v, BAS), HAUT) - BAS) / (HAUT - BAS)) * 100}%`;

/**
 * Deux notes sur une même règle, de 25 à 100 : l'auto-évaluation en rond
 * creux, le N+1 en rond plein, reliés par l'écart.
 */
export function Haltere({ agent, n1 }: { agent: number | null; n1: number | null }) {
  return (
    <div aria-hidden className="relative h-5">
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
      {[50, 75].map((g) => (
        <span
          key={g}
          className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-line"
          style={{ left: place(g) }}
        />
      ))}
      {agent !== null && n1 !== null ? (
        <span
          className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-ink-muted/35"
          style={{
            left: place(Math.min(agent, n1)),
            width: `${(Math.abs(agent - n1) / (HAUT - BAS)) * 100}%`,
          }}
        />
      ) : null}
      {agent !== null ? (
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-muted bg-surface"
          style={{ left: place(agent) }}
        />
      ) : null}
      {n1 !== null ? (
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart ring-2 ring-surface"
          style={{ left: place(n1) }}
        />
      ) : null}
    </div>
  );
}

/** L'axe des haltères : 25, 50, 75 et 100, les points de chaque niveau. */
export function AxeDesHalteres() {
  return (
    <div aria-hidden className="relative h-4 text-[10.5px] text-ink-muted tabular-nums">
      {[25, 50, 75, 100].map((g, i, t) => (
        <span
          key={g}
          className={cn(
            'absolute top-0',
            i === 0
              ? 'translate-x-0'
              : i === t.length - 1
                ? '-translate-x-full'
                : '-translate-x-1/2',
          )}
          style={{ left: place(g) }}
        >
          {g}
        </span>
      ))}
    </div>
  );
}

/** La légende des haltères. */
export function LegendeDesHalteres() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted">
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-3 rounded-full border-2 border-ink-muted bg-surface" />
        Auto-évaluation
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-3 rounded-full bg-chart" />
        Évaluation du N+1
      </li>
    </ul>
  );
}

// ──────────────────────────────────────────────── la répartition

/** Des niveaux comptés, en une barre pleine : du plus bas à gauche au meilleur à droite. */
export function BarreDeRepartition({ comptes }: { comptes: ComptesDesNiveaux }) {
  const total = totalDes(comptes);
  const presents = ORDRE_DES_NIVEAUX.filter((n) => comptes[n] > 0);
  return (
    <div
      role="img"
      aria-label={[...ORDRE_DES_NIVEAUX]
        .reverse()
        .map((n) => `${NIVEAUX_DE_COMPETENCE[n]} ${comptes[n]}`)
        .join(', ')}
      className="flex h-6 gap-[2px]"
    >
      {total === 0 ? <span className="flex-1 rounded-[4px] bg-chart-track" /> : null}
      {presents.map((n, i) => (
        <span
          key={n}
          className={cn(
            'flex h-full min-w-[3px] items-center justify-center overflow-hidden text-[11px] font-bold tabular-nums',
            FOND[n],
            ENCRE[n],
            i === 0 && 'rounded-l-[4px]',
            i === presents.length - 1 && 'rounded-r-[4px]',
          )}
          style={{ width: `${(comptes[n] / total) * 100}%` }}
        >
          {comptes[n] / total >= 0.08 ? comptes[n] : null}
        </span>
      ))}
    </div>
  );
}

// ──────────────────────────────────────────────── la carte de chaleur

/** Une ligne de la carte de chaleur : un intitulé, et sa valeur pour des fiches. */
export interface LigneDeLaCarte {
  cle: string;
  intitule: string;
  valeur: (fiches: readonly FicheDeLaSynthese[]) => number | null;
  forte?: boolean;
}

/**
 * La moyenne du N+1, compétence par compétence et direction par direction :
 * chaque case dans la couleur du niveau le plus proche, sa valeur dedans.
 */
export function CarteDeChaleur({
  fiches,
  lignes,
}: {
  fiches: readonly FicheDeLaSynthese[];
  lignes: readonly LigneDeLaCarte[];
}) {
  const { cadre, bulle, montrer, cacher } = useBulle();
  const directions = [...new Set(fiches.map(directionDe))].sort((a, b) => a.localeCompare(b, 'fr'));
  const nomDe = (d: string) => fiches.find((f) => directionDe(f) === d)?.directionNom ?? d;
  const fichesDe = (d: string) => fiches.filter((f) => directionDe(f) === d);
  return (
    <div ref={cadre} className="relative">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-[2px] text-[12px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface" />
              {directions.map((d) => (
                <th
                  key={d}
                  scope="col"
                  title={nomDe(d)}
                  className="min-w-[54px] px-1 pb-1.5 text-center align-bottom"
                >
                  <span className="block text-[11.5px] font-bold text-ink-strong">{d}</span>
                  <span className="block text-[10.5px] font-normal whitespace-nowrap text-ink-muted tabular-nums">
                    {fichesDe(d).length} {fichesDe(d).length > 1 ? 'fiches' : 'fiche'}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.cle}>
                <th
                  scope="row"
                  className={cn(
                    'sticky left-0 z-10 max-w-[15rem] min-w-[9.5rem] bg-surface py-1 pr-3 text-left text-[12.5px] leading-snug',
                    l.forte ? 'font-bold text-ink-strong' : 'font-semibold text-ink',
                  )}
                >
                  {l.intitule}
                </th>
                {directions.map((d) => {
                  const v = l.valeur(fichesDe(d));
                  const niveau = v !== null ? niveauDeLaNote(v) : null;
                  const contenu = (
                    <>
                      <p className="font-bold text-ink-strong">{l.intitule}</p>
                      <p className="mt-1 text-ink-muted">
                        {nomDe(d)} :{' '}
                        <span className="font-semibold text-ink tabular-nums">
                          {v !== null ? chiffre(v) : 'aucune note'}
                        </span>
                      </p>
                      <p className="text-ink-muted">
                        {fichesDe(d).length} {fichesDe(d).length > 1 ? 'fiches' : 'fiche'}
                      </p>
                    </>
                  );
                  return (
                    <td
                      key={d}
                      tabIndex={0}
                      onMouseEnter={(e) => montrer(e.currentTarget, contenu)}
                      onMouseLeave={cacher}
                      onFocus={(e) => montrer(e.currentTarget, contenu)}
                      onBlur={cacher}
                      className={cn(
                        'h-9 rounded-[4px] text-center font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
                        niveau ? [FOND[niveau], ENCRE[niveau]] : 'bg-chart-track text-ink-muted',
                      )}
                    >
                      {v !== null ? Math.round(v) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Bulle etat={bulle} />
    </div>
  );
}
