'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ceQuiManqueALaPartieReservee,
  ceQuiManqueALEvaluationDuN1,
  dateEnLettres,
  nomDeLaFiche,
  type AutoEvaluation,
  type EcritureDeLEvaluation,
  type EvaluationDeLAgent,
  type PartieReservee,
} from '@teranga/contracts';
import { Button, Card, Checkbox, Skeleton } from '@teranga/ui';
import {
  BarreDeTransmission,
  EtatEcrit,
  useEnregistrementAuto,
  type Changement,
  type EtatDeLEnregistrement,
} from '../../../../../components/campagne/enregistrement';
import {
  ANCRE_DE_LA_PARTIE_RESERVEE,
  CommentairesDuN2Lus,
  FicheDuN1,
} from '../../../../../components/campagne/evaluation-du-n1';
import {
  CarteDEtape,
  Etapes,
  jourCourt,
  periodeDeLAuto,
  periodeDeLEvaluation,
  RetourALAccueil,
  statutDeLAgent,
  statutDeMonEvaluation,
  type Statut,
} from '../../../../../components/campagne/fiche';
import { ApercuEnPdf, TelechargerApresApercu } from '../../../../../components/campagne/apercu';
import { CommentairesLus } from '../../../../../components/campagne/commentaires-de-l-agent';
import { BandeauDeLAgent } from '../../../../../components/campagne/charte';
import { Confirmation, messageDe } from '../../../../../components/campagne/saisie';
import { Icon } from '../../../../../components/icons';
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, EQUIPE_DE_LA_CAMPAGNE } from '../../../../../lib/campagne';
import { aujourdhui } from '../../../../../lib/temps';
import { LectureImpossible } from '../../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   Un agent de l'équipe, ouvert depuis sa carte (ADR-0211) : sa fiche,
   comme sur l'accueil ; ses étapes, l'auto-évaluation, l'évaluation par le
   N+1 et la transmission à la DCH, côte à côte sur un grand écran ; puis,
   l'auto-évaluation transmise, la fiche S1/EN05 entière, que le N+1 remplit
   (ADR-0216). Avant, la page s'arrête aux étapes : toute carte de l'équipe
   s'ouvre, l'auto-évaluation faite ou non (ADR-0257).
   Chaque modification s'enregistre seule ; la barre au bas de la page dit
   où en est l'enregistrement (ADR-0254) et porte « Valider », qui montre la
   fiche en PDF à la place de la saisie, puis « Modifier » (ADR-0260), et
   « Transmettre pour signature » (ADR-0241, ADR-0284).
   L'évaluation se fait devant l'agent : la fiche s'arrête à ses
   préoccupations et ses souhaits, puis à la confirmation de l'entretien.
   La partie réservée n'y paraît pas ; transmise l'évaluation, la page y
   descend aussitôt, et le N+1 la remplit hors de la présence de l'agent.
   Elle s'enregistre seule, jusqu'à la transmission à la DCH, qui l'attend
   complète, ou jusqu'aux commentaires du N+2 (ADR-0356).
   En la transmettant à l'agent, le N+1 peut envoyer la fiche au N+2 en
   même temps, d'une case de la confirmation ; plus tard, ce n'est plus
   possible (ADR-0278). Transmise, l'évaluation se lit ; l'agent la valide
   (ADR-0217), sans pouvoir la renvoyer (ADR-0267), pendant que le N+2 la
   commente : ses commentaires ferment la partie réservée une fois transmis
   (ADR-0218), sans étape propre dans la bande (ADR-0252). La barre du bas
   suit l'agent et le N+2, porte « Reprendre au N+2 » tant que le N+2 garde
   la fiche, puis « Transmettre à la DCH » une fois la fiche validée et
   revenue du N+2, ou dès la validation sans envoi au N+2 (ADR-0221). Dès
   la transmission à l'agent, le bandeau porte « Télécharger » : l'aperçu
   de la fiche complète, partie réservée comprise, puis son enregistrement
   au besoin (ADR-0279, ADR-0370). Cette page ne s'ouvre qu'à l'évaluateur
   de l'agent.
   ──────────────────────────────────────────────────────────────── */

export default function AgentDeLEquipePage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  const vue = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'equipe', employeeId],
    queryFn: () => api<EvaluationDeLAgent>(`/campagne/equipe/${employeeId}`),
    retry: false,
    // La saisie garde son propre état : relire la fiche au retour sur
    // l'onglet n'apporterait rien.
    refetchOnWindowFocus: false,
  });
  const v = vue.data;

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil
        libelle="À évaluer"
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
        // Transmise, la fiche repart de zéro : la partie réservée à écrire,
        // puis tout en lecture (ADR-0356).
        <Agent
          key={v.modifiable ? 'saisie' : v.reserveeModifiable ? 'reservee' : 'lecture'}
          vue={v}
        />
      )}
    </div>
  );
}

function Agent({ vue: v }: { vue: EvaluationDeLAgent }) {
  const auto = v.agent.auto ? statutDeLAgent(v.agent.auto) : null;
  const evaluation = statutDeMonEvaluation(v);
  const dch = statutDeLaTransmission(v);
  // Une étape à faire dit sa période ; faite, son jour suffit (ADR-0371).
  // L'évaluation est faite dès sa transmission à l'agent ; la transmission
  // à la DCH se ferme, comme elle, à la fin de la période (ADR-0273).
  const evaluee = v.etatDeLEvaluation === 'transmise' || v.etatDeLEvaluation === 'validee';
  const carteDeLAuto = auto ? (
    <CarteDEtape
      titre="Auto-évaluation"
      etat={auto.libelle}
      periode={v.agent.auto?.etat === 'transmise' ? null : periodeDeLAuto(v.periode)}
    />
  ) : null;
  return (
    <>
      <BandeauDeLAgent
        agent={v.agent}
        action={
          // La fiche complète, partie réservée comprise, dès la transmission
          // à l'agent (ADR-0279).
          v.evaluationTransmiseLe ? (
            <TelechargerApresApercu
              chemin={`/campagne/equipe/${v.agent.employeeId}/pdf`}
              nom={nomDeLaFiche(v.annee, v.agent.matricule, true)}
              titre={`Fiche d’évaluation ${v.annee} · ${v.agent.prenom} ${v.agent.nom}`}
            />
          ) : undefined
        }
      />
      {/* Les étapes côte à côte : l'auto-évaluation, l'évaluation par le N+1,
          la DCH. Les commentaires du N+2 se lisent sur la fiche (ADR-0252). */}
      <Etapes nombre={3}>
        {carteDeLAuto}
        <CarteDEtape
          titre="Évaluation par le N+1"
          etat={evaluation?.libelle}
          periode={evaluee ? null : periodeDeLEvaluation(v.periode)}
        />
        <CarteDEtape
          titre="Transmission à la DCH"
          etat={dch?.libelle}
          periode={v.dch === 'transmise' ? null : periodeDeLEvaluation(v.periode)}
        />
      </Etapes>
      {/* Sans auto-évaluation transmise, la page s'arrête aux étapes (ADR-0257). */}
      {v.autoEvaluation ? (
        <>
          {v.modifiable ? (
            <Saisie vue={v} auto={v.autoEvaluation} />
          ) : v.reserveeModifiable ? (
            <PartieReserveeASaisir vue={v} auto={v.autoEvaluation} />
          ) : (
            <>
              <FicheTransmise vue={v} auto={v.autoEvaluation} reservee={v.reservee} />
              <VersLaDCH vue={v} reservee={v.reservee} />
            </>
          )}
        </>
      ) : null}
    </>
  );
}

/** Le corps d'un envoi : l'évaluation et la partie réservée, telles qu'elles sont écrites. */
const corpsDeLEvaluation = (e: EcritureDeLEvaluation) => e;

/** L'évaluation et la partie réservée, telles que le serveur les rend après un enregistrement. */
const lireLEvaluation = (r: unknown): EcritureDeLEvaluation => {
  const vue = r as EvaluationDeLAgent;
  return { evaluation: vue.evaluation, reservee: vue.reservee };
};

/** L'évaluation à remplir, qui s'enregistre seule, puis se transmet à l'agent. */
function Saisie({ vue: v, auto }: { vue: EvaluationDeLAgent; auto: AutoEvaluation }) {
  const qc = useQueryClient();
  const chemin = `/campagne/equipe/${v.agent.employeeId}/evaluation`;
  const { valeur, etat, changer, sousSaVersion, contenu } = useEnregistrementAuto(
    chemin,
    { evaluation: v.evaluation, reservee: v.reservee },
    corpsDeLEvaluation,
    { lire: lireLEvaluation, version: v.version },
  );
  const [confirmer, setConfirmer] = useState(false);
  // L'envoi au N+2 en même temps qu'à l'agent, au choix du N+1 (ADR-0278).
  const [auN2, setAuN2] = useState(false);
  // Validée, la saisie se replie : la fiche s'affiche en PDF (ADR-0260).
  const [validee, setValidee] = useState(false);
  /** Valider, ou revenir à la saisie : la page repart de son haut. */
  const basculer = (valider: boolean) => {
    setValidee(valider);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // L'entretien se tient entre la première transmission de l'auto-évaluation
  // et aujourd'hui (ADR-0265, ADR-0296).
  const entretien = {
    du: v.premiereTransmissionDeLAuto ?? v.agent.auto?.transmiseLe ?? null,
    au: aujourdhui(),
  };
  const manque = ceQuiManqueALEvaluationDuN1(
    valeur.evaluation,
    v.objectifs,
    v.encadreUneEquipe,
    entretien,
  );

  const transmettre = useMutation({
    mutationFn: () =>
      sousSaVersion((entetes) =>
        api<EvaluationDeLAgent>(`${chemin}/transmission`, {
          method: 'POST',
          body: { ...contenu(), envoyerAuN2: v.n2 !== null && auN2 },
          entetes,
        }),
      ),
    onSuccess: async (vue) => {
      // L'agent parti, la page descend aussitôt à la partie réservée (ADR-0356).
      versLaPartieReservee = vue.reserveeModifiable;
      qc.setQueryData([...CLE_CAMPAGNE, 'equipe', v.agent.employeeId], vue);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      if (!vue.reserveeModifiable) window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  return (
    <>
      {validee ? (
        // La fiche que l'agent signera, sans la partie réservée, telle que la
        // saisie la remplit, enregistrée ou non (ADR-0356).
        <ApercuEnPdf
          chemin={`/campagne/equipe/${v.agent.employeeId}/apercu`}
          corps={valeur}
          cle={[...CLE_CAMPAGNE, 'equipe', v.agent.employeeId]}
          titre={`Fiche d’entretien ${v.annee} de ${v.agent.prenom} ${v.agent.nom}`}
        />
      ) : (
        // Devant l'agent, la fiche s'arrête à l'entretien : la partie réservée
        // se remplit après la transmission (ADR-0356).
        <FicheDuN1
          annee={v.annee}
          objectifs={v.objectifs}
          encadreUneEquipe={v.encadreUneEquipe}
          auto={auto}
          evaluation={valeur.evaluation}
          reservee={null}
          entretien={{
            agent: `${v.agent.prenom} ${v.agent.nom}`,
            ...entretien,
          }}
          onChange={changer}
        />
      )}
      <BarreDeTransmission
        etat={etat}
        manque={manque}
        libelle="Transmettre pour signature"
        enCours={transmettre.isPending}
        onTransmettre={() => setConfirmer(true)}
        avant={
          validee ? (
            <Button variant="secondary" className="h-9 px-5" onClick={() => basculer(false)}>
              <Icon name="edit" size={15} />
              Modifier
            </Button>
          ) : (
            <Button
              variant="secondary"
              className="h-9 px-5"
              disabled={manque.length > 0 || transmettre.isPending}
              onClick={() => basculer(true)}
            >
              Valider
            </Button>
          )
        }
      />
      {confirmer ? (
        <Confirmation
          titre="Transmettre l’évaluation ?"
          libelle="Transmettre"
          enCours={transmettre.isPending}
          erreur={transmettre.error ? messageDe(transmettre.error) : null}
          onConfirmer={() => transmettre.mutate()}
          onClose={() => {
            setConfirmer(false);
            transmettre.reset();
          }}
        >
          {/* Le texte de l'APIX (ADR-0266, ADR-0284). */}
          Votre évaluation sera transmise à{' '}
          <span className="font-semibold text-ink-strong">
            {v.agent.prenom} {v.agent.nom}
          </span>
          , sans la partie réservée à la hiérarchie{' '}
          <strong className="font-semibold text-ink-strong">pour&nbsp;signature</strong>. Elle ne
          pourra plus être modifiée.
          {v.n2 ? (
            // Le N+2 la reçoit en même temps, ou jamais (ADR-0278).
            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <Checkbox
                className="mt-[3px]"
                checked={auN2}
                onChange={(ev) => setAuN2(ev.target.checked)}
              />
              <span className="font-medium text-ink-strong">
                Envoyer aussi la fiche au N+2, {v.n2.prenom} {v.n2.nom} pour&nbsp;signature
              </span>
            </label>
          ) : null}
        </Confirmation>
      ) : null}
    </>
  );
}

/**
 * L'évaluation vient de partir : la page descend une fois à la partie
 * réservée, que le N+1 remplit aussitôt (ADR-0356).
 */
let versLaPartieReservee = false;

/** La fiche transmise, en lecture ; la partie réservée, à écrire avec `onChangeDeLaReservee`. */
function FicheTransmise({
  vue: v,
  auto,
  reservee,
  onChangeDeLaReservee,
}: {
  vue: EvaluationDeLAgent;
  auto: AutoEvaluation;
  reservee: PartieReservee;
  onChangeDeLaReservee?: Changement<PartieReservee>;
}) {
  const n2 = v.commentairesDuN2;
  return (
    <FicheDuN1
      annee={v.annee}
      objectifs={v.objectifs}
      encadreUneEquipe={v.encadreUneEquipe}
      auto={auto}
      evaluation={v.evaluation}
      reservee={reservee}
      onChangeDeLaReservee={onChangeDeLaReservee}
      commentairesDuN2={
        n2 ? <CommentairesDuN2Lus texte={n2.texte} par={n2.par} le={n2.le} /> : undefined
      }
      commentairesDeLAgent={
        v.commentairesDeLAgent ? (
          <CommentairesLus commentaires={v.commentairesDeLAgent} />
        ) : undefined
      }
    />
  );
}

/** Le corps d'un envoi de la partie réservée : telle qu'elle est écrite. */
const corpsDeLaReservee = (r: PartieReservee) => r;

/** La partie réservée, telle que le serveur la rend après un enregistrement. */
const lireLaReservee = (r: unknown): PartieReservee => (r as EvaluationDeLAgent).reservee;

/**
 * L'évaluation transmise, la partie réservée à écrire, hors de la présence
 * de l'agent : elle s'enregistre seule, comme l'évaluation (ADR-0280), et
 * la barre du bas dit où en est l'enregistrement (ADR-0356).
 */
function PartieReserveeASaisir({
  vue: v,
  auto,
}: {
  vue: EvaluationDeLAgent;
  auto: AutoEvaluation;
}) {
  const { valeur, etat, changer, sousSaVersion } = useEnregistrementAuto(
    `/campagne/equipe/${v.agent.employeeId}/reservee`,
    v.reservee,
    corpsDeLaReservee,
    { lire: lireLaReservee, version: v.version },
  );
  // Juste transmise, l'évaluation laisse la place à la partie réservée.
  useEffect(() => {
    if (!versLaPartieReservee) return;
    versLaPartieReservee = false;
    const section = document.getElementById(ANCRE_DE_LA_PARTIE_RESERVEE);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  return (
    <>
      <FicheTransmise vue={v} auto={auto} reservee={valeur} onChangeDeLaReservee={changer} />
      <VersLaDCH vue={v} reservee={valeur} enregistrement={etat} sousSaVersion={sousSaVersion} />
    </>
  );
}

/** La transmission à la DCH, sur sa carte : à faire en orange, faite en vert ; rien avant. */
function statutDeLaTransmission(v: EvaluationDeLAgent): Statut | null {
  if (v.dch === 'transmise') {
    return {
      libelle: v.transmiseALaDCHLe ? `Transmise le ${jourCourt(v.transmiseALaDCHLe)}` : 'Transmise',
      ton: 'vert',
    };
  }
  return v.dch === 'a_transmettre' ? { libelle: 'À transmettre', ton: 'orange' } : null;
}

type GesteVersLaDCH = 'dch' | 'reprise-n2';

/**
 * Le suivi de la fiche transmise, au bas de la page (ADR-0278) : une ligne
 * pour l'agent, qui la valide, et une pour le N+2 quand le N+1 a envoyé la
 * fiche au N+2, chaque ligne avec son jour. Tant que le N+2 garde la fiche,
 * le N+1 peut la reprendre, pour de bon. Validée par l'agent, revenue du
 * N+2 ou reprise, ou sans envoi au N+2, le N+1 la transmet à la DCH
 * (ADR-0221), la partie réservée complète ; pendant qu'elle s'écrit, la
 * barre dit aussi où en est son enregistrement (ADR-0356).
 */
function VersLaDCH({
  vue: v,
  reservee,
  enregistrement,
  sousSaVersion,
}: {
  vue: EvaluationDeLAgent;
  reservee: PartieReservee;
  enregistrement?: EtatDeLEnregistrement;
  /**
   * Enregistrer la partie réservée sans attendre, puis transmettre à la DCH
   * sous la version que la page a lue (ADR-0403).
   */
  sousSaVersion?: <R>(
    envoi: (entetes: Record<string, string> | undefined) => Promise<R>,
  ) => Promise<R>;
}) {
  const qc = useQueryClient();
  const [confirmer, setConfirmer] = useState<GesteVersLaDCH | null>(null);
  const geste = useMutation({
    mutationFn: (route: GesteVersLaDCH) => {
      const envoi = (entetes?: Record<string, string>) =>
        api<EvaluationDeLAgent>(`/campagne/equipe/${v.agent.employeeId}/${route}`, {
          method: 'POST',
          entetes,
        });
      // La fiche part à la DCH telle qu'elle est affichée, ou pas du tout.
      return route === 'dch' && sousSaVersion ? sousSaVersion(envoi) : envoi();
    },
    onSuccess: async (vue) => {
      setConfirmer(null);
      qc.setQueryData([...CLE_CAMPAGNE, 'equipe', v.agent.employeeId], vue);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    },
  });
  const transmiseLe = v.evaluationTransmiseLe;
  const chezLeN2 =
    v.envoyeeAuN2Le !== null &&
    (v.etatDesCommentaires === 'a_commenter' || v.etatDesCommentaires === 'en_cours');
  // La campagne terminée, la fiche est verrouillée : plus de geste (ADR-0273).
  if (v.phase === 'terminee' || !transmiseLe || v.dch === 'transmise') return null;

  const agent = `${v.agent.prenom} ${v.agent.nom}`;
  const n2 = v.n2 ? `${v.n2.prenom} ${v.n2.nom}` : null;
  const recus = v.commentairesDuN2;
  const chezLAgent = v.valideeLe
    ? `Validée par ${agent} le ${dateEnLettres(v.valideeLe)}`
    : `Chez l’agent, ${agent}, depuis le ${dateEnLettres(transmiseLe)}`;
  const auN2 = !v.envoyeeAuN2Le
    ? null
    : chezLeN2
      ? `Chez le N+2${n2 ? `, ${n2},` : ''} depuis le ${dateEnLettres(v.envoyeeAuN2Le)}`
      : recus
        ? `Commentaires du N+2 reçus le ${dateEnLettres(recus.le)}`
        : v.repriseAuN2Le
          ? `Reprise au N+2 le ${dateEnLettres(v.repriseAuN2Le)}`
          : null;
  const enCours = (route: GesteVersLaDCH) => geste.isPending && geste.variables === route;
  const reserveeComplete = ceQuiManqueALaPartieReservee(reservee).length === 0;
  const fermer = () => {
    setConfirmer(null);
    geste.reset();
  };

  return (
    <>
      <div className="sticky bottom-4 z-20">
        <Card className="flex flex-col gap-3 px-5 py-3.5 shadow-[0_10px_30px_-12px_rgb(0_40_90/0.3)] sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0 flex-1 text-[12px] leading-relaxed text-ink-muted">
            {enregistrement ? <EtatEcrit etat={enregistrement} /> : null}
            {reserveeComplete ? null : (
              <p className="font-semibold text-warning">Partie réservée à compléter</p>
            )}
            <p>{chezLAgent}</p>
            {auN2 ? <p>{auN2}</p> : null}
            {geste.error && !confirmer ? (
              <p role="alert" className="mt-1 text-danger">
                {messageDe(geste.error)}
              </p>
            ) : null}
          </div>
          {chezLeN2 || v.dch === 'a_transmettre' ? (
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
              {chezLeN2 ? (
                <Button
                  variant="secondary"
                  className="h-9 px-4"
                  onClick={() => setConfirmer('reprise-n2')}
                >
                  <Icon name="replay" size={15} />
                  Reprendre au N+2
                </Button>
              ) : null}
              {v.dch === 'a_transmettre' ? (
                <Button
                  className="h-9 px-5"
                  disabled={!reserveeComplete}
                  onClick={() => setConfirmer('dch')}
                >
                  <Icon name="task_alt" size={15} />
                  Transmettre à la DCH
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>
      {confirmer === 'dch' ? (
        <Confirmation
          titre="Transmettre la fiche à la DCH ?"
          libelle="Transmettre"
          enCours={enCours('dch')}
          erreur={geste.error ? messageDe(geste.error) : null}
          onConfirmer={() => geste.mutate('dch')}
          onClose={fermer}
        >
          La fiche d’évaluation {v.annee} de{' '}
          <span className="font-semibold text-ink-strong">{agent}</span> sera transmise à la DCH.
          Elle ne pourra plus être modifiée.
        </Confirmation>
      ) : null}
      {confirmer === 'reprise-n2' ? (
        <Confirmation
          titre="Reprendre la fiche au N+2 ?"
          libelle="Reprendre"
          enCours={enCours('reprise-n2')}
          erreur={geste.error ? messageDe(geste.error) : null}
          onConfirmer={() => geste.mutate('reprise-n2')}
          onClose={fermer}
        >
          {n2 ? <span className="font-semibold text-ink-strong">{n2}</span> : 'Le N+2'} ne pourra
          plus la commenter, mais en gardera une copie. La reprise est définitive.
        </Confirmation>
      ) : null}
    </>
  );
}
