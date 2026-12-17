'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ceQuiManqueALAutoEvaluation,
  ceQuiManqueALEvaluationDuDirecteur,
  COMPETENCES_DU_DIRECTEUR,
  dateEnLettres,
  intituleDeLEvaluationDuDirecteur,
  nomDeLAutoEvaluation,
  reponsesObligatoiresDeLAuto,
  type AccueilDeLaCampagne,
  type AutoEvaluation,
  type MonAutoEvaluation,
} from '@teranga/contracts';
import { Button, Skeleton } from '@teranga/ui';
import {
  AutoEvaluationEnLecture,
  SaisieDeLAuto,
} from '../../../../components/campagne/auto-evaluation';
import {
  BarreDeTransmission,
  useEnregistrementAuto,
} from '../../../../components/campagne/enregistrement';
import {
  AutoFaite,
  BOUTON_DU_BANDEAU,
  nomAvecCivilite,
  periodeDeLAuto,
  RetourALAccueil,
  superieurHierarchique,
} from '../../../../components/campagne/fiche';
import { Repere } from '../../../../components/fiche';
import { ApercuEnPdf, TelechargerApresApercu } from '../../../../components/campagne/apercu';
import { BandeauDePage, GestesDuBandeau } from '../../../../components/campagne/charte';
import {
  EvaluationDuDirecteur,
  useBrouillonDuDirecteur,
} from '../../../../components/campagne/evaluation-du-directeur';
import { Confirmation, messageDe } from '../../../../components/campagne/saisie';
import { Icon } from '../../../../components/icons';
import { api, ApiError } from '../../../../lib/api';
import { ACCUEIL_DE_LA_CAMPAGNE, CLE_CAMPAGNE } from '../../../../lib/campagne';
import { LectureImpossible } from '../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   L'auto-évaluation de la personne connectée (ADR-0214, ADR-0215), ouverte
   par le bouton « M’auto-évaluer » de sa fiche.

   En tête : le titre, la période, et ce qui compte pour la remplir, le N+1
   qui la recevra, la date limite, l'avancement des réponses obligatoires.
   Dessous, les cartes de la fiche. Chaque modification s'enregistre seule,
   un peu après la dernière frappe ; au bas de la page, une barre dit où en
   est l'enregistrement, ce qui manque, et porte « Valider » et
   « Transmettre à mon N+1 » (ADR-0241). « Valider » replie la saisie et
   montre la fiche de l'agent en PDF, comme un document généré ;
   « Modifier » rouvre la saisie. Transmise, l'auto-évaluation se lit ;
   « Modifier » la reprend en brouillon, pendant la période d'auto-évaluation
   et tant que le N+1 n'a rien saisi (ADR-0296). « Télécharger », sur le
   bandeau à côté de « Modifier » (ADR-0350), l'ouvre en PDF dans une
   fenêtre, d'où elle s'enregistre (ADR-0303). Sans auto-évaluation à faire
   (au sommet de l'organigramme, en stage), la page renvoie à l'accueil.

   Après les cartes de la fiche, la dernière partie : l'évaluation des
   capacités managériales de la personne qui dirige la direction (ADR-0344).
   Elle part avec la transmission, de façon anonyme, à la DCH ; ni la fiche
   ni le PDF ne la portent, le N+1 ne la reçoit pas. Envoyée, elle se relit
   ici.
   ──────────────────────────────────────────────────────────────── */

const CHEMIN = '/campagne/auto-evaluation';
const CLE_AUTO = [...CLE_CAMPAGNE, 'auto-evaluation'] as const;

export default function AutoEvaluationPage() {
  const router = useRouter();
  const requete = useQuery({
    queryKey: CLE_AUTO,
    queryFn: () => api<MonAutoEvaluation>(CHEMIN),
    retry: false,
    // La saisie garde son propre état : relire la fiche au retour sur
    // l'onglet n'apporterait rien.
    refetchOnWindowFocus: false,
  });
  const sansAuto = requete.error instanceof ApiError && requete.error.problem.status === 404;
  useEffect(() => {
    if (sansAuto) router.replace(ACCUEIL_DE_LA_CAMPAGNE);
  }, [sansAuto, router]);

  if (requete.error && !sansAuto) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
        <LectureImpossible
          icone="rate_review"
          titre={messageDe(requete.error, 'Impossible d’afficher votre auto-évaluation')}
          erreur={requete.error}
          enCours={requete.isFetching}
          onReessayer={() => void requete.refetch()}
        />
      </div>
    );
  }
  // La saisie part de l'auto-évaluation relue à l'ouverture, jamais d'une
  // copie gardée en mémoire depuis une visite précédente (ADR-0280).
  if (!requete.data || !requete.isFetchedAfterMount) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
        <Skeleton className="h-[212px] w-full rounded-barre" />
        <Skeleton className="mt-5 h-72 w-full rounded-bloc" />
      </div>
    );
  }
  // Transmise, la fiche repart de zéro, en lecture.
  return (
    <AutoEvaluation
      key={requete.data.etat === 'transmise' ? 'transmise' : 'saisie'}
      vue={requete.data}
    />
  );
}

/** Le corps d'un envoi : l'auto-évaluation, telle qu'elle est écrite. */
const corpsDeLAuto = (auto: AutoEvaluation) => ({ auto });

/** L'auto-évaluation, telle que le serveur la rend après un enregistrement. */
const lireLAuto = (r: unknown) => (r as MonAutoEvaluation).auto;

/** Commencée, l'auto-évaluation se continue : l'accueil le dit sans attendre (ADR-0280). */
const commencee = (a: AccueilDeLaCampagne | undefined) =>
  a?.moi?.auto?.etat === 'a_faire'
    ? { ...a, moi: { ...a.moi, auto: { ...a.moi.auto, etat: 'en_cours' as const } } }
    : a;

function AutoEvaluation({ vue }: { vue: MonAutoEvaluation }) {
  const qc = useQueryClient();
  const {
    valeur: auto,
    etat,
    changer,
    sousSaVersion,
    contenu,
  } = useEnregistrementAuto(CHEMIN, vue.auto, corpsDeLAuto, {
    lire: lireLAuto,
    apresEnregistrement: () => qc.setQueryData<AccueilDeLaCampagne>(CLE_CAMPAGNE, commencee),
    version: vue.version,
  });
  const [confirmer, setConfirmer] = useState(false);
  const [confirmerLaReprise, setConfirmerLaReprise] = useState(false);
  // Validée, la saisie se replie : la fiche s'affiche en PDF (ADR-0241).
  const [validee, setValidee] = useState(false);
  const transmise = vue.etat === 'transmise';
  // La dernière partie, à remplir tant qu'elle n'est pas partie (ADR-0344).
  const directeur = vue.directeur;
  const aEvaluer = vue.modifiable && directeur !== null && !directeur.envoyee;
  const brouillon = useBrouillonDuDirecteur(
    `${CHEMIN}/directeur`,
    directeur?.niveaux ?? {},
    directeur?.version,
  );
  const manque = [
    ...ceQuiManqueALAutoEvaluation(auto, vue.objectifs, vue.encadreUneEquipe),
    ...(aEvaluer ? ceQuiManqueALEvaluationDuDirecteur(brouillon.niveaux) : []),
  ];
  const total =
    reponsesObligatoiresDeLAuto(vue.objectifs, vue.encadreUneEquipe) +
    (directeur ? COMPETENCES_DU_DIRECTEUR.length : 0);
  const n1 = vue.evaluateur;
  const fin = vue.periode ? (vue.periode.autoAu ?? vue.periode.au) : null;
  /** Valider, ou revenir à la saisie : la page repart de son haut. */
  const basculer = (valider: boolean) => {
    setValidee(valider);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const transmettre = useMutation({
    mutationFn: async () => {
      await brouillon.attendre();
      // La dernière partie part avec elle, de son côté (ADR-0344), chacune
      // sous la version que la page a lue (ADR-0403).
      return sousSaVersion((entetes) =>
        api<MonAutoEvaluation>(`${CHEMIN}/transmission`, {
          method: 'POST',
          body: aEvaluer
            ? {
                auto: contenu(),
                directeur: { niveaux: brouillon.contenu(), version: brouillon.version() },
              }
            : { auto: contenu() },
          entetes,
        }),
      );
    },
    onError: (e) => {
      // La dernière partie a changé dans un autre onglet : elle le dit, et
      // propose de recharger ou de garder ses choix (ADR-0403).
      if (e instanceof ApiError && e.problem.code === 'campagne.brouillon_modifie_ailleurs') {
        brouillon.signalerUnConflit();
      }
    },
    onSuccess: async (v) => {
      qc.setQueryData(CLE_AUTO, v);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });
  // Reprise, l'auto-évaluation redevient un brouillon : la saisie se rouvre
  // avec ses réponses (ADR-0296).
  const reprendre = useMutation({
    mutationFn: () => api<MonAutoEvaluation>(`${CHEMIN}/reprise`, { method: 'POST' }),
    onSuccess: async (v) => {
      qc.setQueryData(CLE_AUTO, v);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil libelle="Accueil" horsCampagne={{ libelle: 'Mon évaluation' }} />
      <BandeauDePage
        titre="Mon auto-évaluation"
        marque={transmise ? <AutoFaite le={vue.transmiseLe} /> : null}
        sousTitre={periodeDeLAuto(vue.periode)}
        action={
          <GestesDuBandeau>
            {/* Transmise, elle se télécharge, d'abord en aperçu (ADR-0303, ADR-0350). */}
            {transmise ? (
              <TelechargerApresApercu
                chemin={`${CHEMIN}/pdf`}
                nom={nomDeLAutoEvaluation(vue.annee, vue.matricule)}
                titre={`Mon auto-évaluation ${vue.annee}`}
              />
            ) : null}
            {/* La fiche affichée, « Modifier » rouvre la saisie depuis le
                bandeau (ADR-0242) ; transmise, il reprend l'auto-évaluation
                (ADR-0296). */}
            {vue.modifiable && validee ? (
              <button type="button" className={BOUTON_DU_BANDEAU} onClick={() => basculer(false)}>
                <Icon name="edit" size={17} />
                Modifier
              </button>
            ) : transmise && vue.reprenable ? (
              <button
                type="button"
                className={BOUTON_DU_BANDEAU}
                onClick={() => setConfirmerLaReprise(true)}
              >
                <Icon name="edit" size={17} />
                Modifier
              </button>
            ) : null}
          </GestesDuBandeau>
        }
        // Quatre repères : quatre colonnes sur un grand écran, deux sur un
        // téléphone, où trois serraient la date limite jusqu'à la couper.
        reperes={[
          <Repere
            key="n1"
            label={superieurHierarchique(n1)}
            valeur={n1 ? `${n1.prenom} ${n1.nom}` : null}
          />,
          <Repere key="fin" label="Date limite" valeur={fin ? dateEnLettres(fin) : null} />,
          <Repere key="objectifs" label="Objectifs" valeur={String(vue.objectifs.length)} />,
          transmise ? (
            <Repere
              key="transmise"
              label="Transmise le"
              valeur={vue.transmiseLe ? dateEnLettres(vue.transmiseLe) : null}
            />
          ) : (
            <Repere
              key="avancement"
              label="Avancement"
              valeur={`${total - manque.length} sur ${total}`}
            >
              réponses obligatoires
            </Repere>
          ),
        ]}
      />

      {vue.modifiable ? (
        <>
          {validee ? (
            // La partie de l'agent, en PDF ; « Modifier » se tient sur le
            // bandeau et dans la barre (ADR-0242).
            <ApercuEnPdf
              chemin={`${CHEMIN}/apercu`}
              corps={{ auto }}
              cle={CLE_AUTO}
              titre={`Mon auto-évaluation ${vue.annee}`}
            />
          ) : (
            <>
              <SaisieDeLAuto
                annee={vue.annee}
                objectifs={vue.objectifs}
                encadreUneEquipe={vue.encadreUneEquipe}
                auto={auto}
                onChange={changer}
              />
              {directeur ? (
                <EvaluationDuDirecteur
                  directeur={directeur}
                  niveaux={aEvaluer ? brouillon.niveaux : directeur.niveaux}
                  onChange={aEvaluer ? brouillon.changer : undefined}
                  erreur={aEvaluer ? brouillon.erreur : null}
                  onGarder={aEvaluer && brouillon.conflit ? brouillon.garder : undefined}
                />
              ) : null}
            </>
          )}
          <BarreDeTransmission
            etat={etat}
            manque={manque}
            libelle="Transmettre à mon N+1"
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
        </>
      ) : (
        <>
          <AutoEvaluationEnLecture
            annee={vue.annee}
            objectifs={vue.objectifs}
            encadreUneEquipe={vue.encadreUneEquipe}
            auto={vue.auto}
          />
          {/* Envoyée, la dernière partie se relit, sans plus changer (ADR-0344). */}
          {directeur?.envoyee ? (
            <EvaluationDuDirecteur directeur={directeur} niveaux={directeur.niveaux} />
          ) : null}
        </>
      )}

      {confirmer ? (
        <Confirmation
          titre="Transmettre votre auto-évaluation ?"
          libelle="Transmettre"
          enCours={transmettre.isPending}
          erreur={transmettre.error ? messageDe(transmettre.error) : null}
          onConfirmer={() => transmettre.mutate()}
          onClose={() => {
            setConfirmer(false);
            transmettre.reset();
          }}
        >
          {/* « Monsieur » ou « Madame » selon le dossier du N+1 (ADR-0248). */}
          Votre auto-évaluation sera transmise à{' '}
          {n1 ? (
            <span className="font-semibold text-ink-strong">{nomAvecCivilite(n1)}</span>
          ) : (
            'votre N+1'
          )}
          . Vous pourrez encore la modifier{fin ? ` jusqu’au ${dateEnLettres(fin)}` : ''}, tant que
          votre N+1 n’aura pas commencé votre évaluation.
          {aEvaluer && directeur ? (
            <span className="mt-2.5 block">
              {`L’${intituleDeLEvaluationDuDirecteur(directeur.genre).replace(/^É/, 'é')} sera automatiquement et uniquement transmise à la DCH de façon anonyme. Elle ne pourra plus être modifiée après transmission.`}
            </span>
          ) : null}
        </Confirmation>
      ) : null}

      {confirmerLaReprise ? (
        <Confirmation
          titre="Modifier votre auto-évaluation ?"
          libelle="Modifier"
          enCours={reprendre.isPending}
          erreur={reprendre.error ? messageDe(reprendre.error) : null}
          onConfirmer={() => reprendre.mutate()}
          onClose={() => {
            setConfirmerLaReprise(false);
            reprendre.reset();
          }}
        >
          Votre N+1 ne la verra plus jusqu’à ce que vous la transmettiez à nouveau
          {fin ? `, au plus tard le ${dateEnLettres(fin)}` : ''}.
        </Confirmation>
      ) : null}
    </div>
  );
}
