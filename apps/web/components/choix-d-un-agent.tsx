'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn, garderEnPlace, garderEnVue, usePointeurQuiBouge } from '@teranga/ui';
import { Icon } from './icons';
import { CHAMP, DEFILEMENT } from './liste-des-documents';

/** Une personne à choisir : sa clé, son nom, et de quoi la reconnaître. */
export interface AgentAChoisir {
  cle: string;
  nom: string;
  /** Matricule, poste, direction. */
  detail: string;
}

/** Sans accents ni casse : « cisse » trouve « CISSÉ ». */
const aPlat = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Au plus autant de lignes sous le champ : on affine en écrivant. */
const LIGNES = 8;

/**
 * Chercher une personne parmi tout le personnel (ADR-0362) : le champ filtre
 * par nom, matricule, poste ou direction, au clavier comme à la souris. La
 * liste s'ouvre sous le champ, dans la page : une fenêtre qui défile ne la
 * coupe pas. Le champ montre le nom retenu ; y écrire en cherche un autre,
 * le quitter sans choisir garde le premier.
 */
export function ChoixDUnAgent({
  id: idDuChamp,
  label,
  agents,
  valeur,
  onChoisir,
  disabled,
  className,
}: {
  id?: string;
  /** L'intitulé du champ, pour les lecteurs d'écran. */
  label: string;
  agents: AgentAChoisir[];
  /** La clé de la personne retenue ; `null` : personne. */
  valeur: string | null;
  onChoisir: (cle: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const retenu = agents.find((a) => a.cle === valeur) ?? null;
  const [texte, setTexte] = useState(retenu?.nom ?? '');
  const [ouverte, setOuverte] = useState(false);
  const [courant, setCourant] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLUListElement>(null);
  // La ligne désignée au clavier se montre ; le survol ne fait rien défiler,
  // et seul un pointeur qui bouge désigne (ADR-0444).
  const montrer = useRef(false);
  const bouge = usePointeurQuiBouge();
  useEffect(() => setTexte(retenu?.nom ?? ''), [retenu?.nom]);
  useLayoutEffect(() => {
    if (!montrer.current) return;
    montrer.current = false;
    garderEnVue(liste.current, document.getElementById(`${id}-${courant}`), true);
  }, [id, courant]);

  // Le nom retenu, tel que le champ le montre, ne filtre rien.
  const cherche = retenu && texte === retenu.nom ? '' : texte.trim();
  const trouves = useMemo(() => {
    const mots = aPlat(cherche).split(/\s+/).filter(Boolean);
    if (mots.length === 0) return agents.slice(0, LIGNES);
    return agents
      .filter((a) => {
        const lu = aPlat(`${a.nom} ${a.detail}`);
        return mots.every((m) => lu.includes(m));
      })
      .slice(0, LIGNES);
  }, [agents, cherche]);
  useEffect(() => setCourant(0), [cherche]);

  const remettre = () => setTexte(retenu?.nom ?? '');
  /**
   * La liste se referme sous le champ : ce qui suit remonte, le champ reste
   * où il est, même au bas de la page (ADR-0444).
   */
  const refermer = () => {
    if (ouverte) garderEnPlace(champ.current);
    setOuverte(false);
  };
  const choisir = (a: AgentAChoisir | undefined) => {
    if (!a) return;
    refermer();
    setTexte(a.nom);
    onChoisir(a.cle);
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="relative">
        <Icon
          name="search"
          size={15}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted/70"
        />
        <input
          ref={champ}
          id={idDuChamp}
          role="combobox"
          aria-label={label}
          aria-expanded={ouverte}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={ouverte && trouves[courant] ? `${id}-${courant}` : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder="Nom, matricule ou poste…"
          value={texte}
          onChange={(e) => {
            setTexte(e.target.value);
            setOuverte(true);
          }}
          onFocus={(e) => {
            e.target.select();
            setOuverte(true);
          }}
          onBlur={() => {
            refermer();
            remettre();
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOuverte(true);
              montrer.current = true;
              setCourant((c) => Math.min(c + 1, Math.max(trouves.length - 1, 0)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              montrer.current = true;
              setCourant((c) => Math.max(c - 1, 0));
            } else if (e.key === 'Enter' && ouverte) {
              e.preventDefault();
              choisir(trouves[courant]);
            } else if (e.key === 'Escape') {
              refermer();
              remettre();
            }
          }}
          className={cn(
            CHAMP,
            'border-line pr-3 pl-8 font-medium text-ink-strong placeholder:font-normal placeholder:text-ink-muted hover:border-ink-muted/40 focus:border-primary disabled:cursor-not-allowed disabled:opacity-60',
          )}
        />
      </div>
      {ouverte ? (
        <ul
          ref={liste}
          id={`${id}-liste`}
          role="listbox"
          aria-label={label}
          className={cn(
            DEFILEMENT,
            'max-h-[15rem] rounded-bloc border border-card-line bg-surface shadow-sm',
          )}
        >
          {trouves.length === 0 ? (
            <li className="px-2.5 py-2 text-[12.5px] text-ink-muted">Aucun agent ne correspond</li>
          ) : (
            trouves.map((a, i) => (
              <li
                key={a.cle}
                id={`${id}-${i}`}
                role="option"
                aria-selected={a.cle === valeur}
                onMouseDown={(e) => e.preventDefault()}
                onPointerMove={(e) => bouge(e) && setCourant(i)}
                onClick={() => choisir(a)}
                className={cn(
                  'cursor-pointer rounded-controle-sm px-2.5 py-2 transition-colors duration-150',
                  a.cle === valeur ? 'bg-primary/[0.06]' : i === courant ? 'bg-hover' : null,
                )}
              >
                <span className="block truncate text-[13px] font-medium text-ink-strong">
                  {a.nom}
                </span>
                <span className="block truncate text-[11.5px] text-ink-muted">{a.detail}</span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
