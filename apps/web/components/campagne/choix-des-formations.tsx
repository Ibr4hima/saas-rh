'use client';

import { Fragment, useEffect, useId, useMemo, useState } from 'react';
import {
  CATALOGUE_DES_FORMATIONS,
  formationDuCatalogue,
  LIBELLES_DES_FAMILLES_DE_FORMATION,
  type FormationSouhaitee,
} from '@teranga/contracts';
import { cn } from '@teranga/ui';
import { Icon } from '../icons';
import { CHAMP, DEFILEMENT } from '../liste-des-documents';

/** Sans accents ni casse, l'apostrophe droite : « negociation » trouve « Négociation ». */
const aPlat = (t: string) =>
  t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();

/**
 * Les besoins en formation, choisis dans le catalogue (ADR-0385) : les
 * formations retenues, numérotées, chacune avec son thème ; en saisie,
 * dessous, un champ qui cherche dans le catalogue. Une formation écrite à
 * la main avant le catalogue reste, « hors catalogue », et se retire comme
 * les autres.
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
  return (
    <div className="px-5 pt-3 pb-5">
      {retenues.length > 0 ? (
        <ol>
          {retenues.map((f, i) => {
            const duCatalogue = formationDuCatalogue(f.intitule);
            return (
              <li
                key={`${i}-${f.intitule}`}
                className="flex items-start gap-3 border-b border-line-soft py-3 last:border-b-0"
              >
                <span className="w-6 shrink-0 pt-px text-[12.5px] text-ink-muted tabular-nums">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] leading-snug font-medium break-words text-ink-strong">
                    {f.intitule.trim()}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-ink-muted">
                    {duCatalogue ? duCatalogue.theme : 'Hors catalogue'}
                  </p>
                </div>
                {onChange ? (
                  <button
                    type="button"
                    aria-label={`Retirer ${f.intitule.trim()}`}
                    title="Retirer"
                    onClick={() => onChange(retenues.filter((_, k) => k !== i))}
                    className="grid size-7 shrink-0 place-items-center rounded-full text-ink-muted/70 transition-colors duration-150 outline-none hover:bg-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary/35"
                  >
                    <Icon name="close" size={16} />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {onChange ? (
        retenues.length < max ? (
          <RechercheDansLeCatalogue
            retenues={retenues}
            max={max}
            onChoisir={(intitule) => onChange([...retenues, { intitule }])}
            className={retenues.length > 0 ? 'mt-3' : undefined}
          />
        ) : (
          <p className="mt-3 text-[12.5px] text-ink-muted">
            {max} formations au plus : retirez-en une pour en choisir une autre.
          </p>
        )
      ) : null}
    </div>
  );
}

/**
 * Le champ qui cherche dans le catalogue : par mots, dans l'intitulé et le
 * thème, sans accents ni casse, au clavier comme à la souris. La liste
 * s'ouvre sous le champ, dans la page, rangée par famille puis par thème ;
 * une formation déjà retenue ne s'y propose plus. Choisir vide le champ et
 * laisse la liste ouverte, pour en choisir une autre.
 */
function RechercheDansLeCatalogue({
  retenues,
  max,
  onChoisir,
  className,
}: {
  retenues: readonly FormationSouhaitee[];
  max: number;
  onChoisir: (intitule: string) => void;
  className?: string;
}) {
  const id = useId();
  const [texte, setTexte] = useState('');
  const [ouverte, setOuverte] = useState(false);
  const [courant, setCourant] = useState(0);

  // Les formations proposées, par thème, chacune avec son rang dans la liste.
  const { groupes, options } = useMemo(() => {
    const deja = new Set(retenues.map((f) => aPlat(f.intitule.trim())));
    const mots = aPlat(texte).split(/\s+/).filter(Boolean);
    const options: string[] = [];
    const groupes = CATALOGUE_DES_FORMATIONS.map((t) => ({
      theme: t.theme,
      famille: t.famille,
      formations: t.formations
        .filter((intitule) => {
          if (deja.has(aPlat(intitule))) return false;
          const lu = aPlat(`${intitule} ${t.theme}`);
          return mots.every((m) => lu.includes(m));
        })
        .map((intitule) => ({ intitule, rang: options.push(intitule) - 1 })),
    })).filter((t) => t.formations.length > 0);
    return { groupes, options };
  }, [retenues, texte]);

  useEffect(() => setCourant(0), [texte]);

  /** Au clavier, la ligne courante reste en vue. */
  const allerA = (rang: number) => {
    setCourant(rang);
    requestAnimationFrame(() =>
      document.getElementById(`${id}-${rang}`)?.scrollIntoView({ block: 'nearest' }),
    );
  };
  const choisir = (intitule: string | undefined) => {
    if (!intitule) return;
    onChoisir(intitule);
    setTexte('');
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`${id}-champ`} className="text-[12.5px] font-semibold text-ink-strong">
          Ajouter une formation du catalogue
        </label>
        <span className="text-[11.5px] text-ink-muted tabular-nums">
          {retenues.length} sur {max}
        </span>
      </div>
      <div className="relative">
        <Icon
          name="search"
          size={15}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted/70"
        />
        <input
          id={`${id}-champ`}
          role="combobox"
          aria-expanded={ouverte}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={ouverte && options[courant] ? `${id}-${courant}` : undefined}
          autoComplete="off"
          placeholder="Anglais, FIDIC, négociation, zones économiques…"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setOuverte(true);
          }}
          onFocus={() => setOuverte(true)}
          onClick={() => setOuverte(true)}
          onBlur={() => setOuverte(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOuverte(true);
              allerA(Math.min(courant + 1, Math.max(options.length - 1, 0)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              allerA(Math.max(courant - 1, 0));
            } else if (e.key === 'Enter' && ouverte) {
              e.preventDefault();
              choisir(options[courant]);
            } else if (e.key === 'Escape') {
              setOuverte(false);
            }
          }}
          className={cn(
            CHAMP,
            'h-10 border-line pr-3 pl-8 text-[13px] font-medium text-ink-strong placeholder:font-normal placeholder:text-ink-muted hover:border-ink-muted/40 focus:border-primary',
          )}
        />
      </div>
      {ouverte ? (
        <div
          id={`${id}-liste`}
          role="listbox"
          aria-label="Catalogue des formations"
          className={cn(
            DEFILEMENT,
            'max-h-[21rem] rounded-bloc border border-card-line bg-surface shadow-sm',
          )}
        >
          {groupes.length === 0 ? (
            <p className="px-2.5 py-2 text-[12.5px] text-ink-muted">
              Aucune formation ne correspond. Essayez un autre mot.
            </p>
          ) : (
            groupes.map((g, k) => (
              <Fragment key={g.theme}>
                {k === 0 || groupes[k - 1]!.famille !== g.famille ? (
                  <p
                    aria-hidden
                    className="px-2.5 pt-3 pb-1 text-[10.5px] font-bold tracking-[0.1em] text-accent-text uppercase first:pt-1.5"
                  >
                    {LIBELLES_DES_FAMILLES_DE_FORMATION[g.famille]}
                  </p>
                ) : null}
                <div role="group" aria-labelledby={`${id}-theme-${k}`}>
                  <p
                    id={`${id}-theme-${k}`}
                    className="px-2.5 pt-2 pb-1 text-[11.5px] font-semibold text-ink-muted"
                  >
                    {g.theme}
                  </p>
                  {g.formations.map(({ intitule, rang }) => (
                    <div
                      key={intitule}
                      id={`${id}-${rang}`}
                      role="option"
                      aria-selected={rang === courant}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setCourant(rang)}
                      onClick={() => choisir(intitule)}
                      className={cn(
                        'cursor-pointer rounded-controle-sm px-2.5 py-2 text-[13px] leading-snug text-ink-strong transition-colors duration-150',
                        rang === courant ? 'bg-hover' : null,
                      )}
                    >
                      {intitule}
                    </div>
                  ))}
                </div>
              </Fragment>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
