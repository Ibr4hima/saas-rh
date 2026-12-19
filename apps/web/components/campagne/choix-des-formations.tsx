'use client';

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CATALOGUE_DES_FORMATIONS,
  LIBELLES_DES_FAMILLES_DE_FORMATION,
  type FormationSouhaitee,
} from '@teranga/contracts';
import { Case, cn, garderEnPlace, garderEnVue, usePointeurQuiBouge } from '@teranga/ui';
import { Icon } from '../icons';
import { CHAMP, DEFILEMENT } from '../liste-des-documents';

/** Sans accents ni casse, l'apostrophe droite : « negociation » trouve « Négociation ». */
const aPlat = (t: string) =>
  t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();

/**
 * Les besoins en formation, choisis dans la liste de la DCH (ADR-0385,
 * ADR-0421) : les formations retenues, numérotées, leur intitulé seul ; en
 * saisie, dessous, la liste déroulante où elles se cochent. Rien ne s'y
 * écrit. Les familles et les thèmes ne se montrent que dans la liste, pour
 * s'y retrouver. Une formation retenue avant ce catalogue reste sur la fiche,
 * et se retire comme les autres.
 */
export function ChoixDesFormations({
  formations,
  max,
  onChange,
}: {
  formations: readonly FormationSouhaitee[];
  max: number;
  /** Absent : la lecture. */
  onChange?: (formations: FormationSouhaitee[]) => void;
}) {
  const retenues = formations.filter((f) => f.intitule.trim() !== '');
  if (!onChange && retenues.length === 0) {
    return <p className="px-5 pt-3 pb-5 text-[13px] text-ink-muted">Néant</p>;
  }
  const retirer = (intitule: string) =>
    onChange?.(retenues.filter((f) => aPlat(f.intitule.trim()) !== aPlat(intitule)));
  return (
    <div className="px-5 pt-3 pb-5">
      {retenues.length > 0 ? (
        <ol>
          {retenues.map((f, i) => (
            <li
              key={`${i}-${f.intitule}`}
              className="flex items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
            >
              <span className="w-6 shrink-0 text-[12.5px] text-ink-muted tabular-nums">
                {i + 1}
              </span>
              <p className="min-w-0 flex-1 text-[13.5px] leading-snug font-medium break-words text-ink-strong">
                {f.intitule.trim()}
              </p>
              {onChange ? (
                <button
                  type="button"
                  aria-label={`Retirer ${f.intitule.trim()}`}
                  title="Retirer"
                  onClick={() => retirer(f.intitule)}
                  className="grid size-7 shrink-0 place-items-center rounded-full text-ink-muted/70 transition-colors duration-150 outline-none hover:bg-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary/35"
                >
                  <Icon name="close" size={16} />
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {onChange ? (
        <ListeDesFormations
          retenues={retenues}
          max={max}
          onCocher={(intitule) => onChange([...retenues, { intitule }])}
          onDecocher={retirer}
          className={retenues.length > 0 ? 'mt-3' : undefined}
        />
      ) : null}
    </div>
  );
}

/**
 * La liste déroulante des formations, comme les autres listes à choix
 * multiples de la plateforme : rangée par famille puis par thème, chaque
 * formation se coche dans sa case, et la liste reste ouverte pour la
 * suivante. Rien ne s'y tape : au clavier, les flèches passent d'une
 * formation à l'autre, Entrée ou Espace la coche, et les premières lettres
 * d'un intitulé y mènent. Une fois le maximum atteint, les autres attendent
 * qu'une formation se retire. La formation cochée s'ajoute au-dessus de la
 * liste sans la déplacer à l'écran : elle reste sous le pointeur (ADR-0444).
 */
function ListeDesFormations({
  retenues,
  max,
  onCocher,
  onDecocher,
  className,
}: {
  retenues: readonly FormationSouhaitee[];
  max: number;
  onCocher: (intitule: string) => void;
  onDecocher: (intitule: string) => void;
  className?: string;
}) {
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  // La ligne désignée au clavier se montre ; le survol ne fait rien défiler,
  // et seul un pointeur qui bouge désigne (ADR-0444).
  const montrer = useRef(false);
  const bouge = usePointeurQuiBouge();
  const [ouverte, setOuverte] = useState(false);
  const [courant, setCourant] = useState(0);
  // Les lettres tapées à la suite mènent à l'intitulé qui commence par elles.
  const lettres = useRef({ texte: '', le: 0 });

  const cochees = useMemo(() => new Set(retenues.map((f) => aPlat(f.intitule.trim()))), [retenues]);
  const plein = retenues.length >= max;
  // Toutes les formations, dans l'ordre de la liste, chacune avec son rang.
  const { groupes, intitules } = useMemo(() => {
    const intitules: string[] = [];
    const groupes = CATALOGUE_DES_FORMATIONS.map((t) => ({
      theme: t.theme,
      famille: t.famille,
      formations: t.formations.map((intitule) => ({
        intitule,
        rang: intitules.push(intitule) - 1,
      })),
    }));
    return { groupes, intitules };
  }, []);
  const cochee = (rang: number) => cochees.has(aPlat(intitules[rang] ?? ''));
  const ouvrable = (rang: number) => cochee(rang) || !plein;

  // Un clic hors de la liste la referme.
  useEffect(() => {
    if (!ouverte) return;
    const auClic = (e: PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuverte(false);
    };
    document.addEventListener('pointerdown', auClic);
    return () => document.removeEventListener('pointerdown', auClic);
  }, [ouverte]);

  // Au clavier, la ligne désignée reste en vue : la liste défile, et la page
  // seulement quand la ligne sort de l'écran.
  useLayoutEffect(() => {
    if (!ouverte || !montrer.current) return;
    montrer.current = false;
    garderEnVue(liste.current, document.getElementById(`${id}-${courant}`), true);
  }, [id, ouverte, courant]);

  const ouvrir = () => {
    const premiere = intitules.findIndex((_, rang) => ouvrable(rang));
    setCourant(Math.max(premiere, 0));
    setOuverte(true);
  };
  const basculer = (rang: number) => {
    const intitule = intitules[rang];
    if (!intitule || !ouvrable(rang)) return;
    // La liste des formations retenues change au-dessus : la liste reste où
    // elle est à l'écran.
    garderEnPlace(bouton.current);
    if (cochee(rang)) onDecocher(intitule);
    else onCocher(intitule);
  };
  /** La suivante ou la précédente qui se coche, sans sortir de la liste. */
  const deplacer = (pas: number, depuis = courant) => {
    for (let rang = depuis + pas; rang >= 0 && rang < intitules.length; rang += pas) {
      if (ouvrable(rang)) {
        montrer.current = true;
        setCourant(rang);
        return;
      }
    }
  };
  const allerALaLettre = (lettre: string) => {
    const maintenant = Date.now();
    const l = lettres.current;
    l.texte = maintenant - l.le > 800 ? lettre : l.texte + lettre;
    l.le = maintenant;
    const cible = aPlat(l.texte);
    const depart = l.texte.length === 1 ? courant + 1 : courant;
    for (let k = 0; k < intitules.length; k++) {
      const rang = (depart + k) % intitules.length;
      if (ouvrable(rang) && aPlat(intitules[rang]!).startsWith(cible)) {
        montrer.current = true;
        setCourant(rang);
        return;
      }
    }
  };

  return (
    <div ref={racine} className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span id={`${id}-libelle`} className="text-[12.5px] font-semibold text-ink-strong">
          Choisir dans la liste
        </span>
        <span className="text-[11.5px] text-ink-muted tabular-nums">
          {retenues.length} sur {max}
        </span>
      </div>
      <button
        ref={bouton}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-libelle`}
        aria-haspopup="listbox"
        aria-expanded={ouverte}
        aria-controls={`${id}-liste`}
        aria-activedescendant={ouverte ? `${id}-${courant}` : undefined}
        onClick={() => (ouverte ? setOuverte(false) : ouvrir())}
        onKeyDown={(e) => {
          const touches: Record<string, () => void> = {
            ArrowDown: () => (ouverte ? deplacer(1) : ouvrir()),
            ArrowUp: () => (ouverte ? deplacer(-1) : ouvrir()),
            Home: () => ouverte && deplacer(1, -1),
            End: () => ouverte && deplacer(-1, intitules.length),
            PageDown: () => ouverte && deplacer(1, Math.min(courant + 7, intitules.length - 1)),
            PageUp: () => ouverte && deplacer(-1, Math.max(courant - 7, 0)),
            Enter: () => (ouverte ? basculer(courant) : ouvrir()),
            ' ': () => (ouverte ? basculer(courant) : ouvrir()),
            Escape: () => setOuverte(false),
          };
          const geste = touches[e.key];
          if (geste) {
            e.preventDefault();
            geste();
          } else if (e.key === 'Tab') {
            setOuverte(false);
          } else if (ouverte && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            allerALaLettre(e.key);
          }
        }}
        className={cn(
          CHAMP,
          'flex h-10 items-center gap-2 pr-2 pl-3 text-left',
          ouverte ? 'border-primary' : 'border-line hover:border-ink-muted/40',
        )}
      >
        <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted">
          {plein ? `${max} formations au plus` : 'Choisir une formation'}
        </span>
        <Icon
          name="chevron_right"
          size={16}
          className={cn(
            'shrink-0 text-ink-muted transition-transform duration-150',
            ouverte ? '-rotate-90' : 'rotate-90',
          )}
        />
      </button>
      {/* Dans la page, sous le bouton : rien ne la cache, ni le bas de la
          carte ni la barre des gestes. */}
      {ouverte ? (
        <div className="overflow-hidden rounded-bloc border border-card-line bg-surface shadow-sm">
          <div
            ref={liste}
            id={`${id}-liste`}
            role="listbox"
            aria-labelledby={`${id}-libelle`}
            aria-multiselectable
            className={cn(DEFILEMENT, 'max-h-[min(22rem,calc(100dvh_-_12rem))]')}
          >
            {groupes.map((g, k) => (
              <Fragment key={g.theme}>
                {k === 0 || groupes[k - 1]!.famille !== g.famille ? (
                  <p
                    aria-hidden
                    className={cn(
                      'px-3 pt-3 pb-1 text-[10.5px] font-bold tracking-[0.1em] text-accent-text uppercase',
                      k === 0 && 'pt-1.5',
                    )}
                  >
                    {LIBELLES_DES_FAMILLES_DE_FORMATION[g.famille]}
                  </p>
                ) : null}
                <div role="group" aria-labelledby={`${id}-theme-${k}`}>
                  <p
                    id={`${id}-theme-${k}`}
                    className="px-3 pt-2 pb-1 text-[11.5px] font-semibold text-ink-muted"
                  >
                    {g.theme}
                  </p>
                  {g.formations.map(({ intitule, rang }) => {
                    const coche = cochee(rang);
                    const libre = ouvrable(rang);
                    return (
                      <div
                        key={intitule}
                        id={`${id}-${rang}`}
                        role="option"
                        aria-selected={coche}
                        aria-disabled={libre ? undefined : true}
                        // Le bouton garde le focus : la liste se ferme sur son départ.
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerMove={(e) => bouge(e) && libre && setCourant(rang)}
                        onClick={() => basculer(rang)}
                        className={cn(
                          'flex items-center gap-2.5 rounded-controle-sm px-3 py-[7px] text-[13px] leading-snug transition-colors duration-150',
                          libre ? 'cursor-pointer' : 'cursor-not-allowed text-ink-muted/60',
                          rang === courant && libre && 'bg-hover',
                          coche ? 'font-semibold text-ink-strong' : libre && 'text-ink',
                        )}
                      >
                        <span className={cn(!libre && 'opacity-60')}>
                          <Case coche={coche} />
                        </span>
                        <span className="min-w-0 flex-1">{intitule}</span>
                      </div>
                    );
                  })}
                </div>
              </Fragment>
            ))}
          </div>
          {/* Sous la liste, pas en tête : les formations ne descendent pas sous
              le pointeur quand le maximum est atteint (ADR-0444). */}
          {plein ? (
            <p className="border-t border-line-soft px-4 py-2 text-[12px] text-ink-muted">
              {max} formations au plus : décochez-en une pour en choisir une autre.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
