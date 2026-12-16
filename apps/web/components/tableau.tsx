'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Checkbox, cn, Input, positionSous, Skeleton, Td, Th, type Position } from '@teranga/ui';
import { accorde, compte } from '../lib/mots';
import { Icon } from './icons';

/* ————————————————————————————————————————————————————————————————
   Le socle des tableaux.

   Quatorze tableaux dans neuf écrans, et ce qui leur était COMMUN était
   recopié : la colonne de cases à cocher (le même bloc de vingt lignes,
   trois fois), la logique de sélection (bascule, tout basculer, l'état
   indéterminé — trois fois), la barre d'action qui annonce « N
   sélectionnés » (trois fois, avec deux accords différents). Le tri, lui,
   n'existait qu'à un seul endroit : le personnel. Une colonne qui se trie
   ici et pas là n'est pas une économie, c'est une règle qu'on ne peut plus
   apprendre.

   Ce n'est pas un moteur de tableau. Les cellules de ce produit portent des
   liens, des badges, des délais colorés, des infobulles : une API de
   colonnes aurait enfermé ce JSX dans des objets, et l'écran serait devenu
   illisible pour économiser des balises. Ce sont donc des PIÈCES, que les
   écrans assemblent en gardant leur JSX explicite : la colonne de cases,
   l'en-tête qui trie, celui qui filtre, la barre de sélection, l'attente.
   ———————————————————————————————————————————————————————————————— */

/* ——————————————————————— La sélection ——————————————————————— */

export interface Selection<T> {
  /** Les lignes cochées ET encore présentes — voir la note ci-dessous. */
  choisis: T[];
  coche: (id: string) => boolean;
  bascule: (id: string) => void;
  toutBasculer: () => void;
  vider: () => void;
  /** Toutes les lignes visibles sont cochées (et il y en a au moins une). */
  tout: boolean;
  /** Une partie seulement : la case d'en-tête est alors indéterminée. */
  partiel: boolean;
}

/**
 * Cocher des lignes, et savoir lesquelles.
 *
 * `choisis` se RECALCULE à partir des lignes affichées au lieu de se
 * mémoriser : après une action groupée, la liste se recharge sans les
 * dossiers traités, et une sélection gardée en mémoire désignerait des
 * lignes qui n'existent plus — d'où des barres d'action qui comptent des
 * fantômes. On garde les identifiants, on croise à chaque rendu.
 *
 * `unique` : une ligne à la fois. En cocher une autre décoche la première,
 * comme pour les demandes de documents, qui se traitent une par une
 * (ADR-0192).
 */
export function useSelection<T extends { id: string }>(
  lignes: T[],
  { unique = false }: { unique?: boolean } = {},
): Selection<T> {
  const [ids, setIds] = React.useState<string[]>([]);
  const choisis = React.useMemo(() => lignes.filter((l) => ids.includes(l.id)), [lignes, ids]);
  return {
    choisis,
    coche: (id) => ids.includes(id),
    bascule: (id) =>
      setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : unique ? [id] : [...s, id])),
    toutBasculer: () =>
      setIds((s) =>
        lignes.length > 0 && choisis.length === lignes.length ? [] : lignes.map((l) => l.id),
      ),
    vider: () => setIds([]),
    tout: lignes.length > 0 && choisis.length === lignes.length,
    partiel: choisis.length > 0 && choisis.length < lignes.length,
  };
}

/** La case d'en-tête : tout cocher, tout désélectionner. */
export function ThCases<T>({ sel }: { sel: Selection<T> }) {
  return (
    <Th className="w-9 pr-0">
      <Checkbox
        aria-label="Tout sélectionner"
        checked={sel.tout}
        indeterminate={sel.partiel}
        onChange={sel.toutBasculer}
      />
    </Th>
  );
}

/**
 * La case d'une ligne.
 *
 * `quoi` complète « Sélectionner … » pour les lecteurs d'écran : sans lui,
 * trente cases annoncent trente fois la même chose.
 */
export function TdCase<T>({ sel, id, quoi }: { sel: Selection<T>; id: string; quoi: string }) {
  return (
    // Le clic ne REMONTE pas : sur les listes dont la ligne entière ouvre une
    // fiche, cocher une case emmenait sur la fiche, et l'on perdait la
    // sélection qu'on était en train de faire. La garde appartient au socle,
    // pas à chaque écran qui s'en souviendra ou non.
    <Td className="pr-0" onClick={(e) => e.stopPropagation()}>
      <Checkbox
        aria-label={`Sélectionner ${quoi}`}
        checked={sel.coche(id)}
        onChange={() => sel.bascule(id)}
      />
    </Td>
  );
}

/**
 * La gouttière de la colonne de cases, sans la case.
 *
 * Deux tableaux empilés dans le même écran — la file à traiter, puis
 * l'historique — dont un seul se sélectionne : sans cale, leurs premières
 * colonnes démarraient à trente-deux pixels d'écart, et deux tableaux
 * identiques par ailleurs se lisaient de travers.
 */
export function ThGouttiere() {
  return <Th className="w-9 pr-0" />;
}

export function TdGouttiere() {
  return <Td className="pr-0" />;
}

/** La teinte d'une ligne cochée — pour que le regard retrouve ce qu'il a pris. */
export const LIGNE_COCHEE = 'bg-primary/[0.04]';

/**
 * La barre d'action d'une sélection.
 *
 * Elle n'existe QUE pendant la sélection : au repos, des boutons désactivés
 * en permanence ne feraient que du bruit. Et elle porte un bouton de
 * relâche — sans lui, on décoche à la main ce qu'on a coché d'un geste.
 */
export function BarreSelection<T>({
  sel,
  quoi,
  pluriel,
  feminin,
  children,
}: {
  sel: Selection<T>;
  quoi: string;
  pluriel?: string;
  /** « 2 offres sélectionnées » : le genre ne se devine pas d'un nom commun. */
  feminin?: boolean;
  children?: React.ReactNode;
}) {
  const n = sel.choisis.length;
  if (n === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11.5px] font-semibold text-ink-muted">
        {compte(n, quoi, pluriel)} {accorde(n, 'sélectionné', feminin)}
      </span>
      {children}
      <button
        type="button"
        onClick={sel.vider}
        className="rounded-[6px] px-2 py-1 text-[11.5px] font-semibold text-ink-muted transition-colors hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
        Désélectionner
      </button>
    </div>
  );
}

/* ——————————————————————— Le tri ——————————————————————— */

export type Sens = 'asc' | 'desc';

/**
 * Un en-tête qui trie.
 *
 * Chaque colonne triable porte un double chevron, pâle : c'est lui qui dit
 * qu'un clic sur l'intitulé trie. La colonne active se distingue d'un coup
 * d'œil : son intitulé passe en bleu et il ne lui reste qu'un chevron, celui
 * du sens. Le bouton remplit toute la cellule : on vise un intitulé de
 * colonne, pas cinq caractères.
 */
export function ThTri<C extends string>({
  label,
  colonne,
  courant,
  sens,
  onTrier,
  className,
  droite,
}: {
  /** L'intitulé ; un intitulé court sur un téléphone, s'il le faut (ADR-0379). */
  label: React.ReactNode;
  colonne: C;
  courant: C;
  sens: Sens;
  onTrier: (c: C) => void;
  className?: string;
  /** Colonne de nombres : l'intitulé se range à droite, comme les chiffres. */
  droite?: boolean;
}) {
  const actif = courant === colonne;
  return (
    <Th
      className={cn('p-0', className)}
      aria-sort={actif ? (sens === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onTrier(colonne)}
        className={cn(
          'group flex w-full items-center gap-1 px-3.5 py-[11px] tracking-[0.12em] uppercase transition-colors',
          'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
          droite ? 'justify-end text-right' : 'text-left',
          actif ? 'text-primary' : 'text-ink-muted hover:text-ink',
        )}
      >
        {droite ? <FlecheTri actif={actif} sens={sens} /> : null}
        {label}
        {droite ? null : <FlecheTri actif={actif} sens={sens} />}
      </button>
    </Th>
  );
}

/**
 * Les deux chevrons, haut et bas. Au repos, les deux, pâles ; sur la colonne
 * active, celui du sens seul, recentré, en bleu (la couleur de l'intitulé).
 */
function FlecheTri({ actif, sens }: { actif: boolean; sens: Sens }) {
  const garde = (c: Sens) => (!actif ? 'opacity-100' : sens === c ? 'opacity-100' : 'opacity-0');
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        'size-[13px] shrink-0 transition-opacity duration-150',
        actif ? 'opacity-100' : 'opacity-45 group-hover:opacity-80',
      )}
    >
      <path
        d="M5 6.25 8 3.25 11 6.25"
        className={cn(
          'transition-[opacity,transform] duration-150',
          garde('asc'),
          actif && sens === 'asc' && 'translate-y-[2.75px]',
        )}
      />
      <path
        d="M5 9.75 8 12.75 11 9.75"
        className={cn(
          'transition-[opacity,transform] duration-150',
          garde('desc'),
          actif && sens === 'desc' && '-translate-y-[2.75px]',
        )}
      />
    </svg>
  );
}

/**
 * Le tri en mémoire, pour les tableaux qui tiennent dans une réponse.
 *
 * Le personnel se trie au SERVEUR — il se pagine, et trier la page affichée
 * trierait un échantillon. Partout ailleurs la liste est entière : on la
 * trie ici, sans aller-retour.
 *
 * Deux règles dans le comparateur, et elles comptent :
 *   — le VIDE va toujours en dernier, dans les deux sens. Une fin de contrat
 *     non renseignée n'est pas « avant 1970 » : elle est absente, et une
 *     absence ne se classe pas, elle se met de côté.
 *   — les textes se comparent en français, accents et casse neutralisés :
 *     sans quoi « Élise » se rangerait après « Zoé ».
 */
export function useTriLocal<T, C extends string>(
  lignes: T[],
  cles: Record<C, (l: T) => string | number | null | undefined>,
  // `NoInfer` : le paramètre de type se déduit des CLÉS du dictionnaire, pas
  // de la colonne de départ. Sans lui, TypeScript l'inférait du littéral
  // `{ colonne: 'createdAt' }` et refusait ensuite toutes les autres
  // colonnes du même tableau.
  depart: { colonne: NoInfer<C>; sens?: Sens },
  /**
   * Le sens NATUREL de chaque colonne au premier clic : un nom se lit de A à
   * Z, une ancienneté de la plus longue à la plus courte, un retard du plus
   * grand au plus petit. Sans cela, cliquer « Temps écoulé » remonterait
   * d'abord les demandes arrivées à l'instant — l'inverse de ce qu'on
   * cherchait en cliquant.
   */
  premierSens?: Partial<Record<NoInfer<C>, Sens>>,
): { lignes: T[]; colonne: C; sens: Sens; trier: (c: C) => void } {
  const [colonne, setColonne] = React.useState<C>(depart.colonne);
  const [sens, setSens] = React.useState<Sens>(depart.sens ?? 'asc');

  const triees = React.useMemo(() => {
    const lire = cles[colonne];
    const signe = sens === 'asc' ? 1 : -1;
    return [...lignes].sort((a, b) => {
      const x = lire(a);
      const y = lire(b);
      const xVide = x === null || x === undefined || x === '';
      const yVide = y === null || y === undefined || y === '';
      if (xVide || yVide) return xVide && yVide ? 0 : xVide ? 1 : -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * signe;
      return String(x).localeCompare(String(y), 'fr', { sensitivity: 'base' }) * signe;
    });
    // `cles` est un objet littéral recréé à chaque rendu de l'appelant : le
    // mettre en dépendance relancerait le tri à chaque frappe ailleurs dans
    // l'écran. La colonne et le sens suffisent à décrire ce qui change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lignes, colonne, sens]);

  return {
    lignes: triees,
    colonne,
    sens,
    // Le même en-tête inverse le sens ; un autre en-tête repart au sens
    // naturel de SA donnée — un nom se lit de A à Z, une date de la plus
    // récente à la plus ancienne. C'est l'appelant qui l'a dit au départ.
    trier: (c: C) => {
      if (c === colonne) return setSens((s) => (s === 'asc' ? 'desc' : 'asc'));
      setColonne(c);
      setSens(premierSens?.[c] ?? 'asc');
    },
  };
}

/* ─────────────────────── Le filtre ─────────────────────── */

/** Une réponse proposée par un en-tête qui filtre. */
export interface ChoixDuFiltre<V extends string> {
  valeur: V;
  libelle: string;
}

/**
 * Un en-tête qui filtre (ADR-0309).
 *
 * L'intitulé porte un chevron : un clic ouvre les réponses de la colonne, et
 * la première, « Tout », retire le filtre. Un filtre posé se voit comme un
 * tri : l'intitulé passe en bleu. Le bouton remplit toute la cellule, comme
 * celui du tri.
 *
 * Le menu part dans un portail : le tableau défile en largeur, et son
 * débordement couperait la liste. Ouvert, il prend le focus ; les flèches
 * passent d'une réponse à l'autre, Échap et la tabulation le referment.
 */
export function ThFiltre<V extends string>({
  label,
  valeur,
  choix,
  onChoisir,
  className,
}: {
  label: string;
  valeur: V;
  /** Les réponses, dans l'ordre du menu ; la première ne filtre rien. */
  choix: readonly ChoixDuFiltre<V>[];
  onChoisir: (valeur: V) => void;
  className?: string;
}) {
  const id = React.useId();
  const bouton = React.useRef<HTMLButtonElement>(null);
  const menu = React.useRef<HTMLDivElement>(null);
  const [ouvert, setOuvert] = React.useState(false);
  const [position, setPosition] = React.useState<Position | null>(null);
  const courant = choix.find((c) => c.valeur === valeur);
  const actif = valeur !== choix[0]?.valeur;

  const placer = React.useCallback(() => {
    const b = bouton.current?.getBoundingClientRect();
    if (b) setPosition(positionSous(b));
  }, []);
  const ouvrir = () => {
    placer();
    setOuvert(true);
  };
  const fermer = () => {
    setOuvert(false);
    bouton.current?.focus();
  };

  // Ouvert, le menu prend le focus, sur la réponse retenue.
  React.useEffect(() => {
    if (ouvert) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [ouvert]);

  // Le menu suit son en-tête quand la page défile ; un clic ailleurs le ferme.
  React.useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (menu.current?.contains(cible) || bouton.current?.contains(cible)) return;
      setOuvert(false);
    };
    window.addEventListener('scroll', placer, true);
    window.addEventListener('resize', placer);
    document.addEventListener('mousedown', dehors);
    return () => {
      window.removeEventListener('scroll', placer, true);
      window.removeEventListener('resize', placer);
      document.removeEventListener('mousedown', dehors);
    };
  }, [ouvert, placer]);

  const auClavier = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const reponses = Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [],
    );
    const ici = reponses.indexOf(document.activeElement as HTMLElement);
    const aller = (i: number) => {
      e.preventDefault();
      reponses[(i + reponses.length) % reponses.length]?.focus();
    };
    if (e.key === 'ArrowDown') aller(ici + 1);
    else if (e.key === 'ArrowUp') aller(ici - 1);
    else if (e.key === 'Home') aller(0);
    else if (e.key === 'End') aller(reponses.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      fermer();
    }
  };

  return (
    <Th className={cn('p-0', className)}>
      <button
        ref={bouton}
        id={`${id}-entete`}
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={ouvert ? `${id}-menu` : undefined}
        onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            ouvrir();
          }
        }}
        className={cn(
          'flex w-full items-center gap-1 px-4 py-3 text-left tracking-[0.12em] uppercase transition-colors',
          'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
          actif ? 'text-primary' : 'text-ink-muted hover:text-ink',
        )}
      >
        {label}
        {actif && courant ? <span className="sr-only"> (filtre : {courant.libelle})</span> : null}
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn(
            'size-3.5 shrink-0 transition-transform duration-200',
            ouvert && '-rotate-180',
          )}
        >
          <path d="M4 6.5 8 10.5 12 6.5" />
        </svg>
      </button>

      {ouvert && position
        ? createPortal(
            <div
              ref={menu}
              id={`${id}-menu`}
              role="menu"
              aria-labelledby={`${id}-entete`}
              onKeyDown={auClavier}
              className="tg-menu fixed z-[70] rounded-bloc border border-line bg-surface p-1.5 shadow-lg"
              style={{
                left: position.left,
                top: position.top,
                bottom: position.bottom,
                minWidth: Math.max(position.width, 144),
                maxWidth: position.maxWidth,
              }}
            >
              {choix.map((c) => {
                const retenue = c.valeur === valeur;
                return (
                  <button
                    key={c.valeur}
                    type="button"
                    role="menuitemradio"
                    aria-checked={retenue}
                    onClick={() => {
                      onChoisir(c.valeur);
                      fermer();
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-controle-sm px-3 py-[7px] text-left text-[13px] leading-snug transition-colors duration-150',
                      'hover:bg-hover focus:bg-hover focus:outline-none',
                      retenue ? 'font-semibold text-primary' : 'text-ink',
                    )}
                  >
                    <span className="flex-1">{c.libelle}</span>
                    {retenue ? (
                      <svg
                        aria-hidden
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="size-4 shrink-0"
                      >
                        <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                      </svg>
                    ) : null}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </Th>
  );
}

/* ——————————————————————— Le chargement ——————————————————————— */

/**
 * L'attente d'un tableau, toujours la même.
 *
 * Trois écrans montraient trois attentes différentes — un bloc de 96 px,
 * cinq barres, un rectangle plein. Un produit n'a qu'une façon d'attendre.
 */
export function SqueletteTableau({ lignes = 6 }: { lignes?: number }) {
  return (
    <div className="flex flex-col gap-2.5 px-5 py-4">
      {Array.from({ length: lignes }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full shrink-0" />
      ))}
    </div>
  );
}

/**
 * La recherche d'un tableau, à droite du titre de son bloc : la loupe, puis
 * le champ, en 12,5 px et à la hauteur des boutons, comme au personnel. Le
 * texte d'invite dit ce qu'elle cherche : « Nom ou matricule… ».
 */
export function RechercheDuTableau({
  valeur,
  onChange,
  placeholder,
  libelle,
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder: string;
  /** Le nom du champ, pour qui ne voit pas la loupe : « Rechercher une offre ». */
  libelle: string;
}) {
  return (
    <div className="relative">
      <Icon
        name="search"
        size={15}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted/70"
      />
      <Input
        placeholder={placeholder}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        aria-label={libelle}
        className="h-8 w-44 pl-8 text-[12.5px] sm:w-56"
      />
    </div>
  );
}
