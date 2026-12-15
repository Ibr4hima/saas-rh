'use client';

import { useCallback, useId, useRef, useState } from 'react';
import {
  ANONYMAT_DE_L_EVALUATION_DU_DIRECTEUR,
  COMPETENCES_DU_DIRECTEUR,
  titreDeLEvaluationDuDirecteur,
  type CleDeLEvaluationDuDirecteur,
  type DirecteurAEvaluer,
  type Niveau,
  type NiveauxDuDirecteur,
} from '@teranga/contracts';
import { Card, cn } from '@teranga/ui';
import { api } from '../../lib/api';
import { Icon } from '../icons';
import { Echelle } from './auto-evaluation';
import { TitreDeSection } from './charte';
import { CHIFFRES_DES_NIVEAUX, ChoixDeNiveau, messageDe, NiveauDonne } from './saisie';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des capacités managériales de la personne qui dirige la
   direction (ADR-0344), dernière partie de l'auto-évaluation, après
   « Préoccupations et souhaits ».

   Le titre dit « du Directeur » ou « de la Directrice », et le nom ;
   dessous, le cadenas et la phrase de l'anonymat. Puis les cinq
   capacités managériales de la grille des compétences, avec ses phrases,
   notées de 4 à 1 (ADR-0346). Chaque choix s'enregistre aussitôt sur le
   serveur, à part de la fiche. La partie part avec la transmission ; elle
   ne va pas au N+1, et se relit ensuite ici, sans plus changer.
   ──────────────────────────────────────────────────────────────── */

/** Sous le titre, le cadenas et la phrase de l'anonymat, comme l'évaluation des N+1 le disait. */
function Anonymat() {
  return (
    <Card>
      <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
        >
          <Icon name="lock" size={20} />
        </span>
        <p className="min-w-0 text-[14px] leading-snug font-bold text-ink-strong">
          {ANONYMAT_DE_L_EVALUATION_DU_DIRECTEUR}
        </p>
      </div>
    </Card>
  );
}

/**
 * La partie, à remplir (`onChange`) ou en lecture une fois envoyée. Pendant
 * la saisie, chaque compétence est obligatoire, marquée d'un astérisque.
 */
export function EvaluationDuDirecteur({
  directeur,
  niveaux,
  onChange,
  erreur,
}: {
  directeur: DirecteurAEvaluer;
  niveaux: NiveauxDuDirecteur;
  onChange?: (cle: CleDeLEvaluationDuDirecteur, niveau: Niveau | null) => void;
  /** Un choix qui n'a pas pu s'enregistrer. */
  erreur?: string | null;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 [&:not(:first-child)]:mt-5">
      <TitreDeSection id={id}>{titreDeLEvaluationDuDirecteur(directeur)}</TitreDeSection>
      <Anonymat />
      <Echelle />
      <Card>
        <ol>
          {COMPETENCES_DU_DIRECTEUR.map((c, i) => {
            const niveau = niveaux[c.cle] ?? null;
            return (
              <li
                key={c.cle}
                className={cn(
                  'border-b border-line-soft px-5 last:border-b-0',
                  // En lecture, la compétence à gauche et son niveau à droite,
                  // comme la grille des compétences.
                  onChange
                    ? 'py-5'
                    : 'grid grid-cols-1 gap-2 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-6',
                )}
              >
                <p
                  className={cn(
                    'text-[13.5px] leading-snug font-bold text-ink-strong',
                    onChange && 'mb-3',
                  )}
                >
                  <span className="mr-1.5 text-ink-muted tabular-nums">{i + 1}.</span>
                  {c.intitule}
                  {onChange ? <span className="text-danger">{' '}*</span> : null}
                </p>
                {onChange ? (
                  <ChoixDeNiveau
                    legende={c.intitule}
                    valeur={niveau}
                    libelles={c.niveaux}
                    marques={CHIFFRES_DES_NIVEAUX}
                    onChange={(n) => onChange(c.cle, n)}
                  />
                ) : (
                  <NiveauDonne
                    niveau={niveau}
                    libelle={niveau ? c.niveaux[niveau] : undefined}
                    marque={niveau ? CHIFFRES_DES_NIVEAUX[niveau] : undefined}
                  />
                )}
              </li>
            );
          })}
        </ol>
        {erreur ? (
          <p
            role="alert"
            className="border-t border-line-soft px-5 py-3 text-[12px] leading-relaxed text-danger"
          >
            {erreur}
          </p>
        ) : directeur.envoyee ? (
          <p className="flex items-center gap-1.5 border-t border-line-soft px-5 py-3 text-[12px] leading-relaxed font-semibold text-ink-muted">
            <Icon name="check" size={14} />
            Envoyée avec votre auto-évaluation : elle ne se modifie plus.
          </p>
        ) : null}
      </Card>
    </section>
  );
}

/**
 * Le brouillon de la partie, enregistré sur le serveur au fil des choix
 * (ADR-0344). Les envois se suivent, jamais en même temps : le dernier
 * choix part toujours le dernier. `attendre` laisse finir l'envoi en cours,
 * avant la transmission ; `contenu` donne les derniers niveaux choisis.
 */
export function useBrouillonDuDirecteur(chemin: string, initial: NiveauxDuDirecteur) {
  const [niveaux, setNiveaux] = useState<NiveauxDuDirecteur>(initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const dernier = useRef<NiveauxDuDirecteur>(initial);
  const encore = useRef(false);
  const envoi = useRef<Promise<void> | null>(null);

  const envoyer = useCallback(async () => {
    try {
      while (encore.current) {
        encore.current = false;
        try {
          await api(chemin, { method: 'PUT', body: { niveaux: dernier.current } });
          setErreur(null);
        } catch (e) {
          setErreur(messageDe(e, 'Votre choix n’a pas pu être enregistré.'));
        }
      }
    } finally {
      envoi.current = null;
    }
  }, [chemin]);

  const changer = useCallback(
    (cle: CleDeLEvaluationDuDirecteur, n: Niveau | null) => {
      const suite: NiveauxDuDirecteur = { ...dernier.current };
      if (n) suite[cle] = n;
      else delete suite[cle];
      dernier.current = suite;
      setNiveaux(suite);
      encore.current = true;
      envoi.current ??= envoyer();
    },
    [envoyer],
  );

  return {
    niveaux,
    erreur,
    changer,
    attendre: () => envoi.current ?? Promise.resolve(),
    contenu: () => dernier.current,
  };
}
