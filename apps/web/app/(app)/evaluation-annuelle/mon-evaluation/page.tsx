'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ceQuiManqueALaValidation,
  dateEnLettres,
  nomDeLaFiche,
  TITRE_DE_LA_FICHE,
  type CommentairesDeLAgent,
  type EvaluationDuN1,
  type MonEvaluation,
} from '@teranga/contracts';
import { Card, EmptyState, Skeleton } from '@teranga/ui';
import {
  CommentairesLus,
  SaisieDesCommentaires,
} from '../../../../components/campagne/commentaires-de-l-agent';
import {
  BarreDeTransmission,
  useEnregistrementAuto,
} from '../../../../components/campagne/enregistrement';
import { FicheDuN1 } from '../../../../components/campagne/evaluation-du-n1';
import {
  EvaluationValidee,
  RetourALAccueil,
  superieurHierarchique,
} from '../../../../components/campagne/fiche';
import { Repere } from '../../../../components/fiche';
import { BandeauDePage } from '../../../../components/campagne/charte';
import { TelechargerApresApercu } from '../../../../components/campagne/apercu';
import { Confirmation, messageDe } from '../../../../components/campagne/saisie';
import { Icon } from '../../../../components/icons';
import { api, ApiError } from '../../../../lib/api';
import { ACCUEIL_DE_LA_CAMPAGNE, CLE_CAMPAGNE } from '../../../../lib/campagne';

/* ────────────────────────────────────────────────────────────────
   Son évaluation par le N+1 (ADR-0217), ouverte par le bouton « Valider mon
   évaluation » de l'accueil, ou par la carte de l'étape.

   En tête : le N+1, le jour où l'évaluation est arrivée, le nombre
   d'objectifs, sa validation. Dessous, la fiche telle que le N+1 l'a
   transmise, qui s'arrête avant la partie réservée à la hiérarchie : la
   page ne la reçoit pas. Tout en bas, « Souhaitez-vous ajouter des
   commentaires à votre évaluation ? », oui ou non, puis, sur un oui, le
   bloc de saisie, qui s'enregistre seul ; enfin « Valider mon évaluation »,
   actif une fois la question répondue (ADR-0294). Le renvoi au N+1 n'existe
   plus (ADR-0267). Validée, la fiche se lit et ne change plus, avec la
   réponse de l'agent au bas. « Télécharger », dans le bandeau, ouvre alors
   l'aperçu de la fiche en PDF, sans la partie réservée à la hiérarchie,
   puis l'enregistre au besoin (ADR-0268, ADR-0269, ADR-0370).
   ──────────────────────────────────────────────────────────────── */

const CHEMIN = '/campagne/mon-evaluation';
const CLE = [...CLE_CAMPAGNE, 'mon-evaluation'] as const;

export default function MonEvaluationPage() {
  const router = useRouter();
  const requete = useQuery({
    queryKey: CLE,
    queryFn: () => api<MonEvaluation>(CHEMIN),
    retry: false,
  });
  // Sans évaluation (au sommet de l'organigramme, en stage), retour à l'accueil.
  const sansEvaluation = requete.error instanceof ApiError && requete.error.problem.status === 404;
  useEffect(() => {
    if (sansEvaluation) router.replace(ACCUEIL_DE_LA_CAMPAGNE);
  }, [sansEvaluation, router]);

  if (requete.error && !sansEvaluation) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="checklist" size={22} />}
            title={messageDe(requete.error, 'Impossible d’afficher votre évaluation')}
          />
        </Card>
      </div>
    );
  }
  if (!requete.data) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
        <Skeleton className="h-[212px] w-full rounded-barre" />
        <Skeleton className="mt-5 h-72 w-full rounded-bloc" />
      </div>
    );
  }
  // Validée, la page repart de zéro.
  return <Evaluation key={requete.data.etat} vue={requete.data} />;
}

function Evaluation({ vue: v }: { vue: MonEvaluation }) {
  const n1 = v.evaluateur;
  const nomDuN1 = n1 ? `${n1.prenom} ${n1.nom}` : null;

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
      <BandeauDePage
        icone="task_alt"
        titre="Mon évaluation"
        marque={v.etat === 'validee' ? <EvaluationValidee le={v.valideeLe} /> : null}
        sousTitre={`${TITRE_DE_LA_FICHE} ${v.annee}`}
        action={
          v.etat === 'validee' ? (
            <TelechargerApresApercu
              chemin={`${CHEMIN}/pdf`}
              nom={nomDeLaFiche(v.annee, v.matricule)}
              titre={`Mon évaluation ${v.annee}`}
            />
          ) : undefined
        }
        reperes={[
          <Repere key="n1" label={superieurHierarchique(n1)} valeur={nomDuN1} />,
          <Repere
            key="recue"
            label="Reçue le"
            valeur={v.transmiseLe ? dateEnLettres(v.transmiseLe) : null}
          />,
          <Repere key="objectifs" label="Objectifs" valeur={String(v.objectifs.length)} />,
          <Repere
            key="validee"
            label="Validée le"
            valeur={v.valideeLe ? dateEnLettres(v.valideeLe) : null}
          />,
        ]}
      />

      {v.etat === 'en_attente' ? (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="checklist" size={22} />}
            title="Votre N+1 n’a pas encore transmis votre évaluation"
          />
        </Card>
      ) : v.evaluation && v.validable ? (
        <AValider vue={v} evaluation={v.evaluation} />
      ) : v.evaluation ? (
        <FicheDuN1
          annee={v.annee}
          objectifs={v.objectifs}
          encadreUneEquipe={v.encadreUneEquipe}
          auto={v.auto}
          evaluation={v.evaluation}
          reservee={null}
          commentairesDeLAgent={
            // Validée avant la question, la fiche n'a pas de réponse à montrer.
            v.etat === 'validee' && v.commentaires.aDesCommentaires !== null ? (
              <CommentairesLus commentaires={v.commentaires} />
            ) : undefined
          }
        />
      ) : null}
    </div>
  );
}

/** Le corps d'un envoi : la réponse, telle qu'elle est écrite. */
const corpsDesCommentaires = (c: CommentairesDeLAgent) => c;

/** La réponse, telle que le serveur la rend après un enregistrement. */
const lireLesCommentaires = (r: unknown) => (r as MonEvaluation).commentaires;

/**
 * L'évaluation à valider : la fiche, la question des commentaires au bas,
 * puis « Valider mon évaluation », tout en bas (ADR-0294).
 */
function AValider({ vue: v, evaluation }: { vue: MonEvaluation; evaluation: EvaluationDuN1 }) {
  const qc = useQueryClient();
  const { valeur, etat, changer, vider, contenu } = useEnregistrementAuto(
    `${CHEMIN}/commentaires`,
    v.commentaires,
    corpsDesCommentaires,
    { lire: lireLesCommentaires },
  );
  const [aConfirmer, setAConfirmer] = useState(false);

  const valider = useMutation({
    mutationFn: async () => {
      await vider();
      return api<MonEvaluation>(`${CHEMIN}/validation`, { method: 'POST', body: contenu() });
    },
    onSuccess: async (nouvelle) => {
      qc.setQueryData(CLE, nouvelle);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });
  const fermer = () => {
    setAConfirmer(false);
    valider.reset();
  };

  return (
    <>
      <FicheDuN1
        annee={v.annee}
        objectifs={v.objectifs}
        encadreUneEquipe={v.encadreUneEquipe}
        auto={v.auto}
        evaluation={evaluation}
        reservee={null}
        commentairesDeLAgent={<SaisieDesCommentaires valeur={valeur} onChange={changer} />}
      />
      <BarreDeTransmission
        etat={etat}
        manque={ceQuiManqueALaValidation(valeur)}
        libelle="Valider mon évaluation"
        enCours={valider.isPending}
        onTransmettre={() => setAConfirmer(true)}
      />
      {aConfirmer ? (
        <Confirmation
          titre="Valider votre évaluation ?"
          libelle="Valider"
          enCours={valider.isPending}
          erreur={valider.error ? messageDe(valider.error) : null}
          onConfirmer={() => valider.mutate()}
          onClose={fermer}
        >
          {/* Le texte de l'APIX (ADR-0357). */}
          Elle devient définitive et ne pourra plus être modifiée.
        </Confirmation>
      ) : null}
    </>
  );
}
