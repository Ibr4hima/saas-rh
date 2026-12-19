'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ceQuiManqueALaPartieReservee,
  ceQuiManqueALaTransmission,
  dateEnLettres,
  nomDeLaFiche,
  type AutoEvaluation,
  type EcritureDeLEvaluation,
  type EvaluationDeLAgent,
  type PartieReservee,
} from '@teranga/contracts';
import { Button, Card, Checkbox, cn, Skeleton } from '@teranga/ui';
import {
  BarreDeTransmission,
  EtatEcrit,
  useEnregistrementAuto,
  type Changement,
  type EtatDeLEnregistrement,
} from '../../../../../components/campagne/enregistrement';
import {
  CommentairesDuN2Lus,
  FicheDuN1,
} from '../../../../../components/campagne/evaluation-du-n1';
import {
  CarteDEtape,
  Etapes,
  jourCourt,
  periodeDeLAutoDeLAgent,
  periodeDeLEvaluation,
  RetourALAccueil,
  statutDeLAgent,
  statutDeMonEvaluation,
  type Statut,
} from '../../../../../components/campagne/fiche';
import { TelechargerApresApercu } from '../../../../../components/campagne/apercu';
import { CommentairesLus } from '../../../../../components/campagne/commentaires-de-l-agent';
import { BandeauDeLAgent } from '../../../../../components/campagne/charte';
import { Confirmation, messageDe } from '../../../../../components/campagne/saisie';
import { Icon } from '../../../../../components/icons';
import { Encart } from '../../../../../components/message';
import { useLuePourLaVisite } from '../../../../../lib/anticipation';
import { api, ApiError } from '../../../../../lib/api';
import {
  CLE_CAMPAGNE,
  cleDeLAgent,
  EQUIPE_DE_LA_CAMPAGNE,
  lectureDeLAgent,
} from '../../../../../lib/campagne';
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
   où en est l'enregistrement (ADR-0254) et ne porte que « Transmettre pour
   signature » (ADR-0241, ADR-0284) : « Valider », qui montrait la fiche en
   PDF avant l'envoi, n'existe plus (ADR-0445).
   L'évaluation se fait devant l'agent : la fiche suit ses préoccupations
   et ses souhaits. Vient ensuite la partie réservée, que le N+1 remplit
   hors de la présence de l'agent, avec le reste de la fiche, puis la
   confirmation de l'entretien (ADR-0424) : « Transmettre pour signature »
   attend les deux, et la transmission vaut la signature du N+1
   (ADR-0422). Une fiche transmise sans partie réservée, avant, la reçoit
   après, puis le N+1 la valide (ADR-0356, ADR-0417).
   En la transmettant à l'agent, le N+1 peut choisir, d'une case de la
   confirmation, que la fiche parte ensuite au N+2 ; la case oubliée, il
   l'y envoie plus tard, même partie à la DCH (ADR-0448). Transmise,
   l'évaluation se lit ; l'agent la valide (ADR-0217), sans pouvoir la
   renvoyer (ADR-0267). Validée de l'agent, la fiche part d'elle-même au
   N+2, qui la transmet à la DCH, ou directement à la DCH (ADR-0417). La
   barre du bas suit l'agent et le N+2 ; elle porte « Reprendre au N+2 »
   tant que le N+2 n'a pas transmis la fiche, « Ne pas envoyer au N+2 »
   avant qu'elle ne lui parvienne, ou « Transmettre au N+2 » sur une fiche
   transmise sans cet envoi, et « Valider la partie réservée » sur une
   fiche transmise sans elle. Dès la transmission à l'agent, le bandeau
   porte « Télécharger » : l'aperçu de la fiche complète, partie réservée
   comprise, puis son enregistrement au besoin (ADR-0279, ADR-0370). Cette
   page ne s'ouvre qu'à l'évaluateur de l'agent.
   Une correction des objectifs par la DCH rend l'auto-évaluation à l'agent
   (ADR-0441) : un encart le dit sous les étapes. Revenue, la fiche garde
   l'évaluation commencée, la partie réservée et l'entretien ; un encart
   demande de noter les nouveaux objectifs, et le choix du N+2 reste coché.
   ──────────────────────────────────────────────────────────────── */

export default function AgentDeLEquipePage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  const vue = useQuery({
    ...lectureDeLAgent(employeeId),
    // La saisie garde son propre état : relire la fiche au retour sur
    // l'onglet n'apporterait rien.
    refetchOnWindowFocus: false,
  });
  const lue = useLuePourLaVisite(vue, cleDeLAgent(employeeId));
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
      ) : !v || !lue ? (
        // La saisie part de la fiche relue à l'ouverture, ou lue d'avance
        // par le geste qui l'a ouverte, jamais d'une copie gardée en mémoire
        // depuis une visite précédente (ADR-0280, ADR-0450).
        <>
          <Skeleton className="mb-4 h-[158px] w-full rounded-bloc" />
          <Skeleton className="h-[86px] w-full rounded-bloc" />
        </>
      ) : (
        // Transmise, la fiche repart de zéro : tout en lecture, ou la partie
        // réservée à écrire, sur une fiche transmise sans elle (ADR-0356).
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
      periode={periodeDeLAutoDeLAgent(v.agent.auto, v.periode)}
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
      {/* Rendue à l'agent par une correction de ses objectifs (ADR-0441). */}
      {!v.autoEvaluation && v.agent.auto?.aCompleter ? (
        <Encart>
          Les objectifs de l’agent ont été corrigés
          {v.objectifsCorrigesLe ? ` le ${dateEnLettres(v.objectifsCorrigesLe)}` : ''} :
          l’auto-évaluation lui est revenue pour les nouveaux objectifs. Vous la retrouverez ici une
          fois transmise de nouveau
          {v.etatDeLEvaluation === 'a_faire'
            ? '.'
            : ', avec votre évaluation gardée : seuls les nouveaux objectifs resteront à noter.'}
        </Encart>
      ) : null}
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
              <Signatures vue={v} reservee={v.reservee} />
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

/**
 * L'évaluation à remplir, partie réservée comprise, qui s'enregistre seule,
 * puis se transmet à l'agent, signée du N+1 (ADR-0422).
 */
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
  // La fiche part ensuite au N+2, une fois validée de l'agent, au choix du
  // N+1 (ADR-0417). Revenue après une correction des objectifs, elle garde
  // le choix d'avant ; reprise au N+2, elle n'y retourne plus (ADR-0441).
  const versLeN2 = v.n2 !== null && v.repriseAuN2Le === null;
  const [auN2, setAuN2] = useState(versLeN2 && v.n2ApresSignature);
  // L'évaluation commencée avant une correction des objectifs garde ses
  // notes : il reste les nouveaux objectifs (ADR-0441).
  const [corrigee] = useState(
    () =>
      v.objectifsCorrigesLe !== null &&
      v.objectifs.some((o) => (v.evaluation.objectifs[o.id]?.note ?? null) !== null) &&
      v.objectifs.some((o) => (v.evaluation.objectifs[o.id]?.note ?? null) === null),
  );
  // L'entretien se tient entre la première transmission de l'auto-évaluation
  // et aujourd'hui (ADR-0265, ADR-0296).
  const entretien = {
    du: v.premiereTransmissionDeLAuto ?? v.agent.auto?.transmiseLe ?? null,
    au: aujourdhui(),
  };
  // La partie réservée part avec l'évaluation : sans elle, rien ne part (ADR-0422).
  const manque = ceQuiManqueALaTransmission(valeur, v.objectifs, v.encadreUneEquipe, entretien);

  const transmettre = useMutation({
    mutationFn: () =>
      sousSaVersion((entetes) =>
        api<EvaluationDeLAgent>(`${chemin}/transmission`, {
          method: 'POST',
          body: { ...contenu(), envoyerAuN2: versLeN2 && auN2 },
          entetes,
        }),
      ),
    onSuccess: async (vue) => {
      qc.setQueryData([...CLE_CAMPAGNE, 'equipe', v.agent.employeeId], vue);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  return (
    <>
      {corrigee ? (
        <Encart ton="attention">
          <p className="font-bold">
            Les objectifs de l’agent ont été corrigés
            {v.objectifsCorrigesLe ? ` le ${dateEnLettres(v.objectifsCorrigesLe)}` : ''}
          </p>
          <p className="mt-1">
            Notez les nouveaux objectifs, puis transmettez de nouveau la fiche pour signature. Le
            reste de votre évaluation, la partie réservée et l’entretien sont gardés.
          </p>
        </Encart>
      ) : null}
      {/* La saisie reste ouverte jusqu'à la transmission (ADR-0445). Après
          les souhaits de l'agent, la partie réservée, hors de sa présence
          (ADR-0422), puis l'entretien (ADR-0424). */}
      <FicheDuN1
        annee={v.annee}
        objectifs={v.objectifs}
        encadreUneEquipe={v.encadreUneEquipe}
        auto={auto}
        evaluation={valeur.evaluation}
        reservee={valeur.reservee}
        entretien={{
          agent: `${v.agent.prenom} ${v.agent.nom}`,
          ...entretien,
        }}
        onChange={changer}
      />
      <BarreDeTransmission
        etat={etat}
        manque={manque}
        libelle="Transmettre pour signature"
        enCours={transmettre.isPending}
        onTransmettre={() => setConfirmer(true)}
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
          pourra plus être modifiée, partie réservée comprise.
          {v.n2 && versLeN2 ? (
            // Le choix se fait là ; la case oubliée, « Transmettre au N+2 »,
            // au bas de la page, le rattrape (ADR-0448). La fiche part au N+2
            // une fois validée de l'agent (ADR-0417, ADR-0422).
            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <Checkbox
                className="mt-[3px]"
                checked={auN2}
                onChange={(ev) => setAuN2(ev.target.checked)}
              />
              <span>
                <span className="block font-medium text-ink-strong">
                  Transmettre ensuite au N+2, {v.n2.prenom} {v.n2.nom}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">
                  Une fois la fiche validée par l’agent. Sinon, elle part directement à la DCH.
                </span>
              </span>
            </label>
          ) : null}
        </Confirmation>
      ) : null}
    </>
  );
}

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
 * Une fiche transmise pour signature sans sa partie réservée, avant
 * l'ADR-0422 : la partie réservée à écrire, hors de la présence de l'agent.
 * Elle s'enregistre seule, comme l'évaluation (ADR-0280), et la barre du
 * bas dit où en est l'enregistrement (ADR-0356).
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
  return (
    <>
      <FicheTransmise vue={v} auto={auto} reservee={valeur} onChangeDeLaReservee={changer} />
      <Signatures vue={v} reservee={valeur} enregistrement={etat} sousSaVersion={sousSaVersion} />
    </>
  );
}

/**
 * La transmission à la DCH, sur sa carte : faite, en vert ; chez le N+2, qui
 * la transmettra, en bleu-vert ; rien avant (ADR-0417).
 */
function statutDeLaTransmission(v: EvaluationDeLAgent): Statut | null {
  if (v.dch === 'transmise') {
    return {
      libelle: v.transmiseALaDCHLe ? `Transmise le ${jourCourt(v.transmiseALaDCHLe)}` : 'Transmise',
      ton: 'vert',
    };
  }
  return chezLeN2(v) ? { libelle: 'Chez le N+2', ton: 'teal' } : null;
}

/** Arrivée chez le N+2, qui ne l'a ni transmise ni rendue au N+1 (ADR-0417). */
const chezLeN2 = (v: EvaluationDeLAgent) =>
  v.envoyeeAuN2Le !== null &&
  (v.etatDesCommentaires === 'a_commenter' || v.etatDesCommentaires === 'en_cours');

type GesteDuN1 = 'validation' | 'reprise-n2' | 'envoi-n2';

/**
 * Le suivi des signatures, au bas de la page (ADR-0417) : une ligne pour la
 * partie réservée, validée par la transmission (ADR-0422), une pour
 * l'agent, une pour la suite, le N+2 ou la DCH, chacune avec son jour. Sur
 * une fiche transmise sans sa partie réservée, avant l'ADR-0422, « Valider
 * la partie réservée » signe la fiche : avant l'agent, elle attend sa
 * validation ; après, elle part aussitôt. Tant que le N+2 n'a pas transmis
 * la fiche, le N+1 peut la reprendre, ou renoncer à la lui envoyer avant
 * qu'elle ne lui parvienne, pour de bon. Transmise sans envoi au N+2, elle
 * peut toujours lui partir, d'un « Transmettre au N+2 » : la barre reste
 * alors au bas de la fiche, même partie à la DCH, d'où elle revient
 * (ADR-0448). Pendant que la partie réservée s'écrit, la barre dit aussi où
 * en est son enregistrement (ADR-0356).
 */
function Signatures({
  vue: v,
  reservee,
  enregistrement,
  sousSaVersion,
}: {
  vue: EvaluationDeLAgent;
  reservee: PartieReservee;
  enregistrement?: EtatDeLEnregistrement;
  /**
   * Enregistrer la partie réservée sans attendre, puis la valider sous la
   * version que la page a lue (ADR-0403).
   */
  sousSaVersion?: <R>(
    envoi: (entetes: Record<string, string> | undefined) => Promise<R>,
  ) => Promise<R>;
}) {
  const qc = useQueryClient();
  const [confirmer, setConfirmer] = useState<GesteDuN1 | null>(null);
  const geste = useMutation({
    mutationFn: (g: GesteDuN1) => {
      const route = g === 'validation' ? 'reservee/validation' : g;
      const envoi = (entetes?: Record<string, string>) =>
        api<EvaluationDeLAgent>(`/campagne/equipe/${v.agent.employeeId}/${route}`, {
          method: 'POST',
          entetes,
        });
      // La partie réservée se valide telle qu'elle est affichée, ou pas du tout.
      return g === 'validation' && sousSaVersion ? sousSaVersion(envoi) : envoi();
    },
    onSuccess: async (vue) => {
      setConfirmer(null);
      qc.setQueryData([...CLE_CAMPAGNE, 'equipe', v.agent.employeeId], vue);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    },
  });
  const transmiseLe = v.evaluationTransmiseLe;
  const aLaDCH = v.dch === 'transmise';
  // Transmise sans envoi au N+2, la fiche peut encore lui partir, même déjà
  // à la DCH : ni reprise ni commentée, l'agent ayant un N+2. Partie à la
  // DCH sans les deux validations, avant l'ADR-0417, elle y reste
  // (ADR-0448).
  const envoiPossible =
    v.n2 !== null &&
    !v.n2ApresSignature &&
    v.repriseAuN2Le === null &&
    v.commentairesDuN2 === null &&
    (!aLaDCH || (v.valideeLe !== null && v.reserveeValideeLe !== null));
  // La campagne terminée, la fiche est verrouillée : plus de geste (ADR-0273).
  if (v.phase === 'terminee' || !transmiseLe || (aLaDCH && !envoiPossible)) return null;

  const agent = `${v.agent.prenom} ${v.agent.nom}`;
  const n2 = v.n2 ? `${v.n2.prenom} ${v.n2.nom}` : null;
  const reserveeComplete = ceQuiManqueALaPartieReservee(reservee).length === 0;
  // La fiche passe encore par le N+2 : choisie à la transmission, ni reprise,
  // ni déjà commentée.
  const parLeN2 =
    v.n2ApresSignature && v.etatDesCommentaires !== 'reprise' && v.commentairesDuN2 === null;
  const arrivee = chezLeN2(v);
  const versLeN2 = `au N+2${n2 ? `, ${n2},` : ''}`;
  const ensuite = parLeN2 ? `${versLeN2} pour ses commentaires` : 'à la DCH';

  const lignes: { texte: string; ton: 'fait' | 'attente' | 'a_faire' }[] = [
    v.reserveeValideeLe
      ? { texte: `Partie réservée validée le ${dateEnLettres(v.reserveeValideeLe)}`, ton: 'fait' }
      : {
          texte: reserveeComplete ? 'Partie réservée à valider' : 'Partie réservée à compléter',
          ton: 'a_faire',
        },
    v.valideeLe
      ? { texte: `Validée par ${agent} le ${dateEnLettres(v.valideeLe)}`, ton: 'fait' }
      : {
          texte: `Chez l’agent, ${agent}, depuis le ${dateEnLettres(transmiseLe)}`,
          ton: 'attente',
        },
    aLaDCH
      ? {
          texte: v.transmiseALaDCHLe
            ? `Transmise à la DCH le ${dateEnLettres(v.transmiseALaDCHLe)}`
            : 'Transmise à la DCH',
          ton: 'fait',
        }
      : arrivee
        ? {
            texte: `Chez le N+2${n2 ? `, ${n2},` : ''} depuis le ${dateEnLettres(v.envoyeeAuN2Le!)}`,
            ton: 'attente',
          }
        : v.commentairesDuN2
          ? {
              texte: `Commentaires du N+2 reçus le ${dateEnLettres(v.commentairesDuN2.le)}`,
              ton: 'fait',
            }
          : v.repriseAuN2Le
            ? { texte: `Reprise au N+2 le ${dateEnLettres(v.repriseAuN2Le)}`, ton: 'fait' }
            : { texte: `Partira ensuite ${ensuite}`, ton: 'attente' },
  ];
  const enCours = (g: GesteDuN1) => geste.isPending && geste.variables === g;
  const fermer = () => {
    setConfirmer(null);
    geste.reset();
  };
  // Après la validation, la suite : aussitôt si l'agent a validé, sinon dès
  // qu'il l'aura fait.
  const suiteDeLaValidation = v.valideeLe
    ? `La fiche partira aussitôt ${ensuite}.`
    : `La fiche partira ${ensuite} dès que ${agent} aura validé son évaluation.`;
  // L'envoi au N+2 après coup, hors de la DCH : à la dernière des deux
  // validations (ADR-0448).
  const quandAuN2 = !v.valideeLe
    ? `dès que ${agent} aura validé son évaluation`
    : 'dès que vous aurez validé la partie réservée';

  return (
    <>
      <div className="sticky bottom-4 z-20">
        <Card className="flex flex-col gap-3 px-5 py-3.5 shadow-[0_10px_30px_-12px_rgb(0_40_90/0.3)] sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0 flex-1 text-[12px] leading-relaxed text-ink-muted">
            {enregistrement ? <EtatEcrit etat={enregistrement} /> : null}
            {lignes.map((l) => (
              <p
                key={l.texte}
                className={cn(
                  'flex items-center gap-1.5',
                  l.ton === 'a_faire' && 'font-semibold text-warning',
                )}
              >
                <Icon
                  name={
                    l.ton === 'fait' ? 'check_circle' : l.ton === 'a_faire' ? 'warning' : 'schedule'
                  }
                  size={14}
                  className={cn('shrink-0', l.ton === 'fait' && 'text-success')}
                />
                {l.texte}
              </p>
            ))}
            {geste.error && !confirmer ? (
              <p role="alert" className="mt-1 text-danger">
                {messageDe(geste.error)}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
            {arrivee ? (
              <Button
                variant="secondary"
                className="h-9 px-4"
                onClick={() => setConfirmer('reprise-n2')}
              >
                <Icon name="replay" size={15} />
                Reprendre au N+2
              </Button>
            ) : parLeN2 ? (
              <Button
                variant="secondary"
                className="h-9 px-4"
                onClick={() => setConfirmer('reprise-n2')}
              >
                <Icon name="arrow_split" size={15} />
                Ne pas envoyer au N+2
              </Button>
            ) : envoiPossible ? (
              <Button
                variant="secondary"
                className="h-9 px-4"
                onClick={() => setConfirmer('envoi-n2')}
              >
                <Icon name="rate_review" size={15} />
                Transmettre au N+2
              </Button>
            ) : null}
            {v.reserveeValideeLe ? null : (
              <Button
                className="h-9 px-5"
                disabled={!reserveeComplete}
                onClick={() => setConfirmer('validation')}
              >
                <Icon name="task_alt" size={15} />
                Valider la partie réservée
              </Button>
            )}
          </div>
        </Card>
      </div>
      {confirmer === 'validation' ? (
        <Confirmation
          titre="Valider la partie réservée ?"
          libelle="Valider"
          enCours={enCours('validation')}
          erreur={geste.error ? messageDe(geste.error) : null}
          onConfirmer={() => geste.mutate('validation')}
          onClose={fermer}
        >
          Votre validation signe la fiche d’évaluation {v.annee} de{' '}
          <span className="font-semibold text-ink-strong">{agent}</span>. La partie réservée ne
          pourra plus être modifiée. {suiteDeLaValidation}
        </Confirmation>
      ) : null}
      {confirmer === 'reprise-n2' ? (
        <Confirmation
          titre={arrivee ? 'Reprendre la fiche au N+2 ?' : 'Ne pas envoyer la fiche au N+2 ?'}
          libelle={arrivee ? 'Reprendre' : 'Confirmer'}
          enCours={enCours('reprise-n2')}
          erreur={geste.error ? messageDe(geste.error) : null}
          onConfirmer={() => geste.mutate('reprise-n2')}
          onClose={fermer}
        >
          {arrivee ? (
            <>
              {n2 ? <span className="font-semibold text-ink-strong">{n2}</span> : 'Le N+2'} ne
              pourra plus la commenter, mais en gardera une copie. La fiche partira aussitôt à la
              DCH. La reprise est définitive.
            </>
          ) : (
            <>
              La fiche ne passera pas par{' '}
              {n2 ? <span className="font-semibold text-ink-strong">{n2}</span> : 'le N+2'} : elle
              partira à la DCH dès qu’elle sera validée par l’agent et par vous, et le N+2 en
              recevra la copie finale. Ce choix est définitif.
            </>
          )}
        </Confirmation>
      ) : null}
      {confirmer === 'envoi-n2' ? (
        <Confirmation
          titre="Transmettre la fiche au N+2 ?"
          libelle="Transmettre"
          enCours={enCours('envoi-n2')}
          erreur={geste.error ? messageDe(geste.error) : null}
          onConfirmer={() => geste.mutate('envoi-n2')}
          onClose={fermer}
        >
          {aLaDCH ? (
            <>
              La fiche de <span className="font-semibold text-ink-strong">{agent}</span> quitte la
              DCH et part aussitôt à <span className="font-semibold text-ink-strong">{n2}</span>,
              pour ses commentaires. Le N+2 la transmettra ensuite à la DCH.
            </>
          ) : (
            <>
              La fiche partira à <span className="font-semibold text-ink-strong">{n2}</span>, pour
              ses commentaires, {quandAuN2}, au lieu de partir directement à la DCH. Le N+2 la
              transmettra ensuite à la DCH.
            </>
          )}
        </Confirmation>
      ) : null}
    </>
  );
}
