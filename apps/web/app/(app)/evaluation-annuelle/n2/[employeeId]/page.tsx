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
  periodeDeLAutoDeLAgent,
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
import { Encart, MessageEnLigne } from '../../../../../components/message';

/* ────────────────────────────────────────────────────────────────
   La fiche d'un agent, ouverte par son N+2 depuis l'accueil (ADR-0218) :
   l'en-tête de l'agent, ses trois étapes, puis, une fois la fiche arrivée
   chez le N+2, validée par l'agent et par le N+1, la fiche S1/EN05 entière,
   en lecture, partie réservée comprise (ADR-0417). Les commentaires du N+2
   s'enregistrent seuls, et la barre au bas de la page porte « Valider et
   transmettre à la DCH », avec ou sans un mot (ADR-0241) : la fiche part
   alors à la DCH, et ne change plus. Reprise par le N+1, la fiche reste en
   lecture, sans les commentaires. Transmise à la DCH, passée par le N+2 ou
   non, elle se lit en copie finale (ADR-0417). La fiche complète se
   télécharge en PDF depuis le bandeau (ADR-0279). Cette page ne s'ouvre
   qu'au N+2 de l'agent.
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
        <Fiche key={v.modifiable ? 'saisie' : 'lecture'} vue={v} />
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
          // La copie du N+2 : la fiche complète, dès son arrivée, même reprise,
          // puis sa copie finale (ADR-0279, ADR-0417).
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
          periode={periodeDeLAutoDeLAgent(v.agent.auto, v.periode)}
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
            {...enAttente(v)}
          />
        </Card>
      ) : v.modifiable ? (
        <>
          {/* Revenue après une correction des objectifs (ADR-0441). */}
          {v.objectifsCorrigesLe ? (
            <Encart>
              Les objectifs de l’agent ont été corrigés le {dateEnLettres(v.objectifsCorrigesLe)}{' '}
              par la DCH : relisez la fiche avant de la transmettre. Vos commentaires sont gardés.
            </Encart>
          ) : null}
          <Saisie vue={v} fiche={v.fiche} />
        </>
      ) : (
        <>
          {v.transmiseALaDCHLe ? (
            <MessageEnLigne ton="succes" icone="task_alt" role="status">
              Copie finale : fiche transmise à la DCH le {dateEnLettres(v.transmiseALaDCHLe)}.
            </MessageEnLigne>
          ) : null}
          <FicheDuN1
            annee={v.annee}
            objectifs={v.objectifs}
            encadreUneEquipe={v.fiche.encadreUneEquipe}
            auto={v.fiche.auto}
            evaluation={v.fiche.evaluation}
            reservee={v.fiche.reservee}
            // Reprise par le N+1, ou jamais arrivée chez le N+2, la fiche est
            // une copie, sans commentaires du N+2.
            commentairesDuN2={
              v.etat === 'transmis' ? <CommentairesDuN2Lus texte={v.commentaires} /> : undefined
            }
            commentairesDeLAgent={
              v.fiche.commentairesDeLAgent ? (
                <CommentairesLus commentaires={v.fiche.commentairesDeLAgent} />
              ) : undefined
            }
          />
        </>
      )}
    </>
  );
}

/**
 * Avant que la fiche n'arrive chez le N+2, pourquoi : elle lui parviendra
 * une fois validée par l'agent et par le N+1 ; le N+1 l'a reprise, ou ne la
 * lui envoie pas. Dans les deux derniers cas, la copie finale suivra
 * (ADR-0417).
 */
function enAttente(v: FichePourLeN2): { title: string; description: string } {
  if (v.envoiPrevu && v.etat !== 'reprise') {
    return {
      title: 'La fiche vous sera transmise une fois validée',
      description:
        'Elle vous parviendra dès que l’agent et le N+1 l’auront validée, pour vos commentaires.',
    };
  }
  return {
    title: 'La fiche ne vous est pas envoyée pour commentaires',
    description: 'Vous en recevrez la copie finale une fois transmise à la DCH.',
  };
}

/** Le corps d'un envoi : les commentaires, tels qu'ils sont écrits. */
const corpsDesCommentaires = (commentaires: string) => ({ commentaires });

/** Les commentaires, tels que le serveur les rend après un enregistrement. */
const lireLesCommentaires = (r: unknown) => (r as FichePourLeN2).commentaires;

/** Les commentaires à écrire, qui s'enregistrent seuls, puis partent avec la fiche à la DCH. */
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
  // La fiche arrive validée, sa partie réservée complète (ADR-0417) : revérifié.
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
        libelle="Valider et transmettre à la DCH"
        enCours={transmettre.isPending}
        onTransmettre={() => setConfirmer(true)}
      />
      {confirmer ? (
        <Confirmation
          titre={sansCommentaire ? 'Valider sans commentaire ?' : 'Valider avec vos commentaires ?'}
          libelle="Valider et transmettre"
          enCours={transmettre.isPending}
          erreur={transmettre.error ? messageDe(transmettre.error) : null}
          onConfirmer={() => transmettre.mutate()}
          onClose={() => {
            setConfirmer(false);
            transmettre.reset();
          }}
        >
          {sansCommentaire
            ? 'La fiche sera transmise à la DCH sans commentaire de votre part. Elle ne pourra plus être modifiée.'
            : 'La fiche sera transmise à la DCH avec vos commentaires. Ils ne pourront plus être modifiés.'}{' '}
          Le N+1 en sera informé.
        </Confirmation>
      ) : null}
    </>
  );
}
