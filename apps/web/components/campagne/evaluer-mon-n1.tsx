'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  COMPETENCES_DU_N1,
  momentEnLettres,
  type AccueilDeLaCampagne,
  type CleDeLEvaluationDesN1,
  type Moment,
  type MonN1AEvaluer,
  type Niveau,
  type ReponsesAuN1,
} from '@teranga/contracts';
import { Button, Card, EmptyState } from '@teranga/ui';
import { api, ApiError } from '../../lib/api';
import { CLE_CAMPAGNE } from '../../lib/campagne';
import { Icon } from '../icons';
import { CarteDeLaFiche, Echelle } from './auto-evaluation';
import { ChoixDeNiveau, Confirmation, messageDe, useGardeDeSaisie } from './saisie';

/* ────────────────────────────────────────────────────────────────
   L'évaluation de son N+1 (ADR-0326, ADR-0328) : sept compétences, de A à
   D, chacune avec ce que veut dire son niveau, comme la grille des
   compétences de la fiche. Rien ne s'enregistre avant l'envoi : les
   réponses restent sur la page, puis partent en une fois, sans retour
   possible. Envoyées, elles s'ajoutent, sans le nom de l'agent, aux
   comptes de son N+1.
   ──────────────────────────────────────────────────────────────── */

type Niveaux = Partial<Record<CleDeLEvaluationDesN1, Niveau>>;

/** Ce que l'anonymat veut dire, et jusqu'à quand l'évaluation reste ouverte. */
export function Anonymat({ fermeture }: { fermeture: Moment }) {
  return (
    <Card>
      <div className="flex gap-3.5 px-5 py-5 sm:px-6">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
        >
          <Icon name="lock" size={20} />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] leading-snug font-bold text-ink-strong">
            Votre évaluation est anonyme
          </p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink">
            Vos réponses s’ajoutent, sans votre nom, à celles des autres agents qui évaluent votre
            N+1 : ni votre N+1 ni la DCH ne peuvent savoir ce que vous avez répondu. Les résultats
            ne se lisent que regroupés, à partir de trois réponses. L’évaluation reste ouverte
            jusqu’au {momentEnLettres(fermeture)}.
          </p>
        </div>
      </div>
    </Card>
  );
}

/** Les sept compétences à noter, puis l'envoi, confirmé, de l'évaluation. */
export function QuestionnaireDuN1({ evaluation: e }: { evaluation: MonN1AEvaluer }) {
  const qc = useQueryClient();
  const [niveaux, setNiveaux] = useState<Niveaux>({});
  const [confirmer, setConfirmer] = useState(false);
  const complet = COMPETENCES_DU_N1.every((c) => niveaux[c.cle]);

  const envoi = useMutation({
    mutationFn: () =>
      api<MonN1AEvaluer>('/campagne/mon-n1', {
        method: 'POST',
        body: { niveaux } as ReponsesAuN1,
      }),
    // L'accueil apprend que l'évaluation est partie : la page remercie, et
    // la barre n'a plus « Évaluer mon N+1 ».
    onSuccess: (envoyee) =>
      qc.setQueryData<AccueilDeLaCampagne>(CLE_CAMPAGNE, (a) =>
        a ? { ...a, evaluationDuN1: envoyee } : a,
      ),
    // Déjà envoyée d'un autre onglet, ou l'évaluation fermée entre-temps :
    // l'accueil relu, la page le dit.
    onError: (erreur) => {
      if (erreur instanceof ApiError && erreur.problem.status === 409) {
        void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      }
    },
  });

  // Des réponses commencées : quitter la page les perdrait, le navigateur le rappelle.
  useGardeDeSaisie(Object.keys(niveaux).length > 0 && !envoi.isSuccess);

  const choisir = (cle: CleDeLEvaluationDesN1, n: Niveau | null) =>
    setNiveaux((v) => {
      const suite = { ...v };
      if (n) suite[cle] = n;
      else delete suite[cle];
      return suite;
    });

  return (
    <>
      <CarteDeLaFiche
        titre="Compétences managériales"
        chapeau={
          <>
            <p>Pour chaque compétence, choisissez la phrase qui décrit le mieux votre N+1.</p>
            <Echelle />
          </>
        }
      >
        <ol>
          {COMPETENCES_DU_N1.map((c, i) => (
            <li key={c.cle} className="border-b border-line-soft px-5 py-5 last:border-b-0">
              <p className="mb-3 text-[13.5px] leading-snug font-bold text-ink-strong">
                <span className="mr-1.5 text-ink-muted tabular-nums">{i + 1}.</span>
                {c.intitule}
                <span className="text-danger">{' '}*</span>
              </p>
              <ChoixDeNiveau
                legende={c.intitule}
                valeur={niveaux[c.cle] ?? null}
                libelles={c.niveaux}
                onChange={(n) => choisir(c.cle, n)}
              />
            </li>
          ))}
        </ol>
      </CarteDeLaFiche>

      <Card className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-5">
        <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-ink-muted">
          Rien ne s’enregistre avant l’envoi. Une fois envoyée, votre évaluation ne se modifie plus.
        </p>
        <Button
          className="h-9 w-full shrink-0 px-5 sm:w-auto"
          disabled={!complet}
          onClick={() => setConfirmer(true)}
        >
          Envoyer mon évaluation
        </Button>
      </Card>

      {confirmer ? (
        <Confirmation
          titre="Envoyer votre évaluation ?"
          libelle="Envoyer"
          enCours={envoi.isPending}
          erreur={envoi.error ? messageDe(envoi.error) : null}
          onConfirmer={() => envoi.mutate()}
          onClose={() => {
            setConfirmer(false);
            envoi.reset();
          }}
        >
          <p>
            Votre évaluation de{' '}
            <strong className="font-semibold text-ink-strong">
              {e.n1.prenom} {e.n1.nom}
            </strong>{' '}
            part sans votre nom. Une fois envoyée, elle ne se modifie plus.
          </p>
        </Confirmation>
      ) : null}
    </>
  );
}

/** L'évaluation envoyée : elle ne se refait pas. */
export function EvaluationEnvoyee({ evaluation: e }: { evaluation: MonN1AEvaluer }) {
  return (
    <Card>
      <EmptyState
        className="py-12"
        icon={<Icon name="task_alt" size={22} />}
        title="Merci, votre évaluation est envoyée"
        description={`Elle s’ajoute, sans votre nom, aux évaluations de ${e.n1.prenom} ${e.n1.nom}. Elle ne se modifie plus.`}
      />
    </Card>
  );
}
