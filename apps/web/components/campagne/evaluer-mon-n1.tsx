'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CLES_DE_L_EVALUATION_DES_N1,
  COMPETENCES_DU_N1,
  dateEnLettres,
  heureEnLettres,
  momentEnLettres,
  NIVEAUX,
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
import { effacerCopie, ecrireCopie, lireCopie, PREFIXE } from '../../lib/copies';
import { aujourdhui } from '../../lib/temps';
import { Icon } from '../icons';
import { CarteDeLaFiche, Echelle } from './auto-evaluation';
import { ChoixDeNiveau, Confirmation, messageDe } from './saisie';

/* ────────────────────────────────────────────────────────────────
   L'évaluation de son N+1 (ADR-0326, ADR-0328) : sept compétences, de A à
   D, chacune avec ce que veut dire son niveau, comme la grille des
   compétences de la fiche. Chaque choix s'enregistre aussitôt dans le
   navigateur, et seulement là (ADR-0329) : on quitte la page, on revient,
   et on retrouve ce qu'on avait coché. L'évaluation part ensuite en une
   fois, sans retour possible ; envoyée, elle s'ajoute, sans le nom de
   l'agent, aux comptes de son N+1.
   ──────────────────────────────────────────────────────────────── */

type Niveaux = Partial<Record<CleDeLEvaluationDesN1, Niveau>>;

/**
 * Le brouillon, dans ce navigateur, propre au compte et à l'année. Il
 * s'efface à l'envoi et, comme les autres copies du compte, à la
 * déconnexion (ADR-0291). Le serveur n'en garde aucun : il saurait qui
 * pense quoi de son N+1 (ADR-0326).
 */
const cleDuBrouillon = (compte: string, annee: number) => `${PREFIXE}${compte}:mon-n1:${annee}`;

/** Un brouillon relu : seulement des compétences et des niveaux connus. */
function brouillonRelu(contenu: unknown): Niveaux {
  const relu: Niveaux = {};
  if (!contenu || typeof contenu !== 'object') return relu;
  for (const cle of CLES_DE_L_EVALUATION_DES_N1) {
    const n = (contenu as Record<string, unknown>)[cle];
    const niveau = NIVEAUX.find((x) => x === n);
    if (niveau) relu[cle] = niveau;
  }
  return relu;
}

/** « à 14 h 32 », ou « le 12 décembre à 9 h » un autre jour : quand le brouillon a changé. */
function quandDe(le: number): string {
  const d = new Date(le);
  const deux = (n: number) => String(n).padStart(2, '0');
  const jour = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  const heure = heureEnLettres(`${deux(d.getHours())}:${deux(d.getMinutes())}`);
  return jour === aujourdhui() ? `à ${heure}` : `le ${dateEnLettres(jour, false)} à ${heure}`;
}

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
            Votre évaluation est enregistrée sans votre nom : ni votre N+1 ni la DCH ne peuvent
            savoir ce que vous avez répondu. La DCH ne verra que le total des réponses reçues pour
            votre N+1, et seulement s’il y en a au moins trois. L’évaluation reste ouverte jusqu’au{' '}
            {momentEnLettres(fermeture)}.
          </p>
        </div>
      </div>
    </Card>
  );
}

/** Les sept compétences à noter, puis l'envoi, confirmé, de l'évaluation. */
export function QuestionnaireDuN1({
  evaluation: e,
  annee,
  compte,
}: {
  evaluation: MonN1AEvaluer;
  annee: number;
  /** Le compte connecté, tel que les copies du navigateur le nomment. */
  compte: string;
}) {
  const qc = useQueryClient();
  const cle = cleDuBrouillon(compte, annee);
  // Ce qui avait été coché avant de quitter la page revient.
  const [brouillon, setBrouillon] = useState<{ niveaux: Niveaux; le: number | null }>(() => {
    const copie = lireCopie<Niveaux>(cle);
    const niveaux = copie ? brouillonRelu(copie.contenu) : {};
    return { niveaux, le: copie && Object.keys(niveaux).length > 0 ? copie.le : null };
  });
  const { niveaux } = brouillon;
  const [confirmer, setConfirmer] = useState(false);
  const complet = COMPETENCES_DU_N1.every((c) => niveaux[c.cle]);

  const envoi = useMutation({
    mutationFn: () =>
      api<MonN1AEvaluer>('/campagne/mon-n1', {
        method: 'POST',
        body: { niveaux } as ReponsesAuN1,
      }),
    // Partie, l'évaluation n'a plus de brouillon. L'accueil l'apprend : la
    // page remercie, et la barre n'a plus « Évaluer mon N+1 ».
    onSuccess: (envoyee) => {
      effacerCopie(cle);
      qc.setQueryData<AccueilDeLaCampagne>(CLE_CAMPAGNE, (a) =>
        a ? { ...a, evaluationDuN1: envoyee } : a,
      );
    },
    // Déjà envoyée d'un autre onglet, ou l'évaluation fermée entre-temps :
    // l'accueil relu, la page le dit. Fermée, le brouillon reste, pour une
    // réouverture.
    onError: (erreur) => {
      if (erreur instanceof ApiError && erreur.problem.status === 409) {
        if (erreur.problem.code === 'campagne.n1_deja_evalue') effacerCopie(cle);
        void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      }
    },
  });

  // Chaque choix s'enregistre aussitôt dans le navigateur.
  const choisir = (competence: CleDeLEvaluationDesN1, n: Niveau | null) => {
    const suite: Niveaux = { ...niveaux };
    if (n) suite[competence] = n;
    else delete suite[competence];
    const le = Date.now();
    const vide = Object.keys(suite).length === 0;
    if (vide) effacerCopie(cle);
    else ecrireCopie(cle, { contenu: suite, base: '', le });
    setBrouillon({ niveaux: suite, le: vide ? null : le });
  };

  return (
    <>
      <CarteDeLaFiche titre="Compétences managériales" chapeau={<Echelle />}>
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

      {/* À gauche, quand le brouillon a changé ; le bouton à droite, et sur
          toute la largeur d'un téléphone. */}
      <Card className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-5">
        {brouillon.le ? (
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] leading-relaxed font-semibold text-ink-muted">
            <Icon name="check" size={14} />
            Brouillon enregistré sur cet appareil {quandDe(brouillon.le)}
          </p>
        ) : null}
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
            sera envoyée anonymement. Elle ne pourra plus être modifiée.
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
