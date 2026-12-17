'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ceQuiManqueALaPartieReservee,
  dateEnLettres,
  LONGUEURS_DE_LA_FICHE,
  nomDeLaFiche,
  type FicheComplete,
  type FichePourLeN2,
} from '@teranga/contracts';
import { Card, EmptyState, Skeleton } from '@teranga/ui';
import {
  BarreDeTransmission,
  useEnregistrementAuto,
} from '../../../../../components/campagne/enregistrement';
import { CommentairesLus } from '../../../../../components/campagne/commentaires-de-l-agent';
import {
  CommentairesDuN2Lus,
  FicheDuN1,
} from '../../../../../components/campagne/evaluation-du-n1';
import {
  CarteDEtape,
  Etapes,
  periodeDeLAuto,
  RetourALAccueil,
  statutDeLAgent,
  statutDeMonEvaluation,
  statutDesCommentaires,
} from '../../../../../components/campagne/fiche';
import { BandeauDeLAgent } from '../../../../../components/campagne/charte';
import { TelechargerApresApercu } from '../../../../../components/campagne/apercu';
import { Confirmation, messageDe, ZoneDeTexte } from '../../../../../components/campagne/saisie';
import { Icon } from '../../../../../components/icons';
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, EQUIPE_DE_LA_CAMPAGNE } from '../../../../../lib/campagne';
import { LectureImpossible } from '../../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   La fiche d'un agent, ouverte par son N+2 depuis l'accueil (ADR-0218) :
   l'en-tête de l'agent, ses trois étapes, puis, une fois la fiche envoyée
   par le N+1 avec l'évaluation, la fiche S1/EN05 entière, en lecture,
   partie réservée comprise, sans attendre la validation de l'agent
   (ADR-0278). Les commentaires du N+2 ferment la partie réservée : ils
   s'enregistrent seuls, et la barre au bas de la page porte
   « Transmettre au N+1 », avec ou sans un mot (ADR-0241), une fois la
   partie réservée complète : le N+1 la remplit après la transmission pour
   signature (ADR-0356). Transmis, ils se lisent et ne changent plus, la
   partie réservée non plus. Reprise par le N+1, la fiche reste en
   lecture, sans les commentaires. Envoyée, reprise ou non, la fiche
   complète se télécharge en PDF depuis le bandeau (ADR-0279). Cette page
   ne s'ouvre qu'au N+2 de l'agent.
   ──────────────────────────────────────────────────────────────── */

const cleDe = (employeeId: string) => [...CLE_CAMPAGNE, 'n2', employeeId];

export default function FicheDuN2Page() {
  const { employeeId } = useParams<{ employeeId: string }>();
  const vue = useQuery({
    queryKey: cleDe(employeeId),
    queryFn: () => api<FichePourLeN2>(`/campagne/n2/${employeeId}`),
    retry: false,
    // La saisie garde son propre état : relire la fiche au retour sur
    // l'onglet n'apporterait rien.
    refetchOnWindowFocus: false,
  });
  const v = vue.data;

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil
        libelle="Accueil"
        horsCampagne={{ libelle: 'Mon équipe', href: EQUIPE_DE_LA_CAMPAGNE }}
      />
      {vue.error ? (
        <LectureImpossible
          icone="groups"
          titre={
            vue.error instanceof ApiError
              ? vue.error.problem.title
              : 'Impossible d’afficher la fiche de cet agent'
          }
          erreur={vue.error}
          enCours={vue.isFetching}
          onReessayer={() => void vue.refetch()}
        />
      ) : !v || !vue.isFetchedAfterMount ? (
        // La saisie part de la fiche relue à l'ouverture, jamais d'une copie
        // gardée en mémoire depuis une visite précédente (ADR-0280).
        <>
          <Skeleton className="mb-4 h-[158px] w-full rounded-bloc" />
          <Skeleton className="h-[86px] w-full rounded-bloc" />
        </>
      ) : (
        // Transmis, les commentaires repartent de zéro, en lecture.
        <Fiche key={v.etat === 'transmis' ? 'transmis' : 'saisie'} vue={v} />
      )}
    </div>
  );
}

function Fiche({ vue: v }: { vue: FichePourLeN2 }) {
  const auto = v.agent.auto ? statutDeLAgent(v.agent.auto) : null;
  // Envoyée au N+2, la fiche l'est aussi à l'agent, qui la valide (ADR-0278).
  const evaluation = v.evaluationTransmiseLe
    ? statutDeMonEvaluation({
        etatDeLEvaluation: v.valideeLe ? 'validee' : 'transmise',
        evaluationTransmiseLe: v.evaluationTransmiseLe,
        valideeLe: v.valideeLe,
      })
    : null;
  const commentaires = statutDesCommentaires(
    v.etat,
    v.etat === 'reprise' ? v.repriseLe : v.transmisLe,
    'n2',
  );
  return (
    <>
      <BandeauDeLAgent
        agent={v.agent}
        action={
          // La copie du N+2 : la fiche complète, dès l'envoi, même reprise (ADR-0279).
          v.fiche ? (
            <TelechargerApresApercu
              chemin={`/campagne/n2/${v.agent.employeeId}/pdf`}
              nom={nomDeLaFiche(v.annee, v.agent.matricule, true)}
              titre={`Fiche d’évaluation ${v.annee} · ${v.agent.prenom} ${v.agent.nom}`}
            />
          ) : undefined
        }
      />
      <Etapes nombre={3}>
        {/* Faite, l'auto-évaluation ne dit que son jour (ADR-0371). */}
        <CarteDEtape
          titre="Auto-évaluation"
          etat={auto?.libelle}
          periode={v.agent.auto?.etat === 'transmise' ? null : periodeDeLAuto(v.periode)}
        />
        <CarteDEtape
          titre="Évaluation par le N+1"
          etat={evaluation?.libelle}
          periode={
            v.agent.evaluateur
              ? `${v.agent.evaluateur.prenom} ${v.agent.evaluateur.nom}`
              : 'Sans N+1'
          }
        />
        <CarteDEtape
          titre="Commentaires du N+2"
          etat={commentaires?.libelle}
          periode={v.envoyeeLe ? `Fiche reçue le ${dateEnLettres(v.envoyeeLe)}` : 'Fiche non reçue'}
        />
      </Etapes>
      {!v.fiche ? (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="how_to_reg" size={22} />}
            title="La fiche ne vous a pas été envoyée"
          />
        </Card>
      ) : v.modifiable ? (
        <Saisie vue={v} fiche={v.fiche} />
      ) : (
        <FicheDuN1
          annee={v.annee}
          objectifs={v.objectifs}
          encadreUneEquipe={v.fiche.encadreUneEquipe}
          auto={v.fiche.auto}
          evaluation={v.fiche.evaluation}
          reservee={v.fiche.reservee}
          // Reprise par le N+1, la fiche reste une copie, sans les commentaires.
          commentairesDuN2={
            v.etat === 'reprise' ? undefined : <CommentairesDuN2Lus texte={v.commentaires} />
          }
          commentairesDeLAgent={
            v.fiche.commentairesDeLAgent ? (
              <CommentairesLus commentaires={v.fiche.commentairesDeLAgent} />
            ) : undefined
          }
        />
      )}
    </>
  );
}

/** Le corps d'un envoi : les commentaires, tels qu'ils sont écrits. */
const corpsDesCommentaires = (commentaires: string) => ({ commentaires });

/** Les commentaires, tels que le serveur les rend après un enregistrement. */
const lireLesCommentaires = (r: unknown) => (r as FichePourLeN2).commentaires;

/** Les commentaires à écrire, qui s'enregistrent seuls, puis se transmettent au N+1. */
function Saisie({ vue: v, fiche }: { vue: FichePourLeN2; fiche: FicheComplete }) {
  const qc = useQueryClient();
  const chemin = `/campagne/n2/${v.agent.employeeId}/commentaires`;
  const { valeur, etat, changer, sousSaVersion, contenu } = useEnregistrementAuto(
    chemin,
    v.commentaires,
    corpsDesCommentaires,
    { lire: lireLesCommentaires, version: v.version },
  );
  const [confirmer, setConfirmer] = useState(false);
  const sansCommentaire = !valeur.trim();
  // Le N+1 remplit la partie réservée après la transmission pour signature :
  // les commentaires attendent qu'elle soit complète (ADR-0356).
  const reserveeIncomplete = ceQuiManqueALaPartieReservee(fiche.reservee).length > 0;

  const transmettre = useMutation({
    mutationFn: () =>
      sousSaVersion((entetes) =>
        api<FichePourLeN2>(`${chemin}/transmission`, {
          method: 'POST',
          body: corpsDesCommentaires(contenu()),
          entetes,
        }),
      ),
    onSuccess: async (vue) => {
      qc.setQueryData(cleDe(v.agent.employeeId), vue);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  return (
    <>
      <FicheDuN1
        annee={v.annee}
        objectifs={v.objectifs}
        encadreUneEquipe={fiche.encadreUneEquipe}
        auto={fiche.auto}
        evaluation={fiche.evaluation}
        reservee={fiche.reservee}
        commentairesDuN2={
          <ZoneDeTexte
            aria-label="Commentaires du N+2"
            max={LONGUEURS_DE_LA_FICHE.texte}
            value={valeur}
            onChange={(ev) => {
              const texte = ev.target.value;
              changer(() => texte);
            }}
          />
        }
        commentairesDeLAgent={
          fiche.commentairesDeLAgent ? (
            <CommentairesLus commentaires={fiche.commentairesDeLAgent} />
          ) : undefined
        }
      />
      <BarreDeTransmission
        etat={etat}
        manque={reserveeIncomplete ? ['la partie réservée'] : []}
        libelle="Transmettre au N+1"
        enCours={transmettre.isPending}
        onTransmettre={() => setConfirmer(true)}
        indication={
          reserveeIncomplete ? (
            <p className="text-ink-muted">
              Le N+1 remplit encore la partie réservée : vos commentaires se transmettront ensuite.
            </p>
          ) : undefined
        }
      />
      {confirmer ? (
        <Confirmation
          titre={
            sansCommentaire ? 'Transmettre sans commentaire ?' : 'Transmettre vos commentaires ?'
          }
          libelle="Transmettre"
          enCours={transmettre.isPending}
          erreur={transmettre.error ? messageDe(transmettre.error) : null}
          onConfirmer={() => transmettre.mutate()}
          onClose={() => {
            setConfirmer(false);
            transmettre.reset();
          }}
        >
          {/* Les textes de la plateforme de base (ADR-0154). */}
          {sansCommentaire
            ? 'La fiche sera renvoyée au N+1 sans commentaire de votre part. Vous ne pourrez plus la commenter.'
            : 'Vos commentaires seront transmis au N+1. Vous ne pourrez plus les modifier.'}
        </Confirmation>
      ) : null}
    </>
  );
}
