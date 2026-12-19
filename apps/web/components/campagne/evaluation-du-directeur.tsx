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
import { api, ApiError } from '../../lib/api';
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
 * La partie, à remplir (`onChange`) ou en lecture une fois envoyée, sans
 * mention de plus (ADR-0349). Pendant la saisie, chaque compétence est
 * obligatoire, marquée d'un astérisque.
 */
export function EvaluationDuDirecteur({
  directeur,
  niveaux,
  onChange,
  erreur,
  onGarder,
}: {
  directeur: DirecteurAEvaluer;
  niveaux: NiveauxDuDirecteur;
  onChange?: (cle: CleDeLEvaluationDuDirecteur, niveau: Niveau | null) => void;
  /** Un choix qui n'a pas pu s'enregistrer. */
  erreur?: string | null;
  /**
   * Les choix ont changé dans un autre onglet (ADR-0403) : recharger la
   * dernière version, ou garder ceux d'ici, en connaissance de cause.
   */
  onGarder?: () => void;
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
          <div
            role="alert"
            className="border-t border-line-soft px-5 py-3 text-[12px] leading-relaxed text-danger"
          >
            <p>{erreur}</p>
            {onGarder ? (
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                <button
                  type="button"
                  className="text-primary underline-offset-4 hover:underline"
                  onClick={() => window.location.reload()}
                >
                  Recharger la dernière version
                </button>
                <button
                  type="button"
                  className="text-primary underline-offset-4 hover:underline"
                  onClick={onGarder}
                >
                  Garder mes choix
                </button>
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>
    </section>
  );
}

/**
 * Le brouillon de la partie, enregistré sur le serveur au fil des choix
 * (ADR-0344). Les envois se suivent, jamais en même temps : le dernier
 * choix part toujours le dernier. Chacun rappelle la version du brouillon
 * lue avec la page (ADR-0403) : un choix fait entre-temps dans un autre
 * onglet n'est plus écrasé en silence ; les envois s'arrêtent, et la partie
 * propose de recharger, ou de garder ses choix (`conflit`, `garder`).
 * `attendre` laisse finir l'envoi en cours, avant la transmission ;
 * `contenu` donne les derniers niveaux choisis, `version` la version qu'ils
 * rappellent.
 */
export function useBrouillonDuDirecteur(
  chemin: string,
  initial: NiveauxDuDirecteur,
  versionLue?: string,
) {
  const [niveaux, setNiveaux] = useState<NiveauxDuDirecteur>(initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const [conflit, setConflit] = useState(false);
  const dernier = useRef<NiveauxDuDirecteur>(initial);
  const version = useRef<string | null>(versionLue ?? null);
  const enConflit = useRef(false);
  const encore = useRef(false);
  const envoi = useRef<Promise<void> | null>(null);

  // Changés ailleurs : les choix d'ici attendent la décision.
  const signaler = useCallback(() => {
    setConflit(true);
    setErreur(
      'Vos choix ont changé dans un autre onglet ou sur un autre appareil : ceux d’ici ne sont plus enregistrés.',
    );
  }, []);

  const envoyer = useCallback(async () => {
    try {
      while (encore.current && !enConflit.current) {
        encore.current = false;
        try {
          const lu = await api<DirecteurAEvaluer>(chemin, {
            method: 'PUT',
            body: { niveaux: dernier.current },
            entetes: version.current ? { 'If-Match': `"${version.current}"` } : undefined,
          });
          version.current = lu.version;
          setErreur(null);
        } catch (e) {
          if (e instanceof ApiError && e.problem.status === 412) {
            enConflit.current = true;
            signaler();
          } else {
            setErreur(messageDe(e, 'Votre choix n’a pas pu être enregistré.'));
          }
        }
      }
    } finally {
      envoi.current = null;
    }
  }, [chemin, signaler]);

  /** La transmission a trouvé le brouillon changé ailleurs : la partie le dit. */
  const signalerUnConflit = useCallback(() => {
    enConflit.current = true;
    signaler();
  }, [signaler]);

  /** Garder ses choix, en connaissance de cause : le prochain envoi part sans condition. */
  const garder = useCallback(() => {
    enConflit.current = false;
    setConflit(false);
    setErreur(null);
    version.current = null;
    encore.current = true;
    envoi.current ??= envoyer();
  }, [envoyer]);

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
    conflit,
    changer,
    garder,
    signalerUnConflit,
    attendre: () => envoi.current ?? Promise.resolve(),
    contenu: () => dernier.current,
    version: () => version.current ?? undefined,
  };
}
