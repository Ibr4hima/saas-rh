'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { nomDeLaFiche, type FicheAuDossier, type FichePourLaDCH } from '@teranga/contracts';
import { Card, EmptyState, Skeleton } from '@teranga/ui';
import {
  CommentairesDuN2Lus,
  FicheDuN1,
} from '../../../../../components/campagne/evaluation-du-n1';
import { CommentairesLus } from '../../../../../components/campagne/commentaires-de-l-agent';
import {
  CarteDEtape,
  Etapes,
  jourCourt,
  RetourALAccueil,
} from '../../../../../components/campagne/fiche';
import { BandeauDeLAgent } from '../../../../../components/campagne/charte';
import { TelechargerLaFiche } from '../../../../../components/campagne/telecharger';
import { Icon } from '../../../../../components/icons';
import { Onglets, OngletsDeLEntete } from '../../../../../components/onglets';
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH, SUIVI_DE_LA_DCH } from '../../../../../lib/campagne';
import { useMe } from '../../../../../lib/hooks';

/* ────────────────────────────────────────────────────────────────
   La fiche d'un agent, transmise à la DCH (ADR-0221) : sa fiche, comme
   sur l'accueil, avec à droite le PDF de la fiche complète ; ses étapes,
   chacune avec son jour, de l'auto-évaluation à la transmission ; puis la
   fiche S1/EN05 entière, en lecture, partie réservée comprise et
   commentaires du N+2. La page demande l'habilitation « Tableau de bord ».

   Toutes les années transmises s'y relisent (ADR-0319) : la plus récente
   d'abord, une autre au choix, « ?annee=2025 » dans l'adresse.
   ──────────────────────────────────────────────────────────────── */

const RETOUR = 'Suivi des évaluations';

export default function FicheDeLaDCHPage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  const router = useRouter();
  const demandee = Number(useSearchParams().get('annee'));
  const me = useMe().data;
  const enCampagne = Boolean(me?.campagne);

  // Les années dont la fiche est transmise, la plus récente d'abord : celles
  // du dossier de l'agent (ADR-0313).
  const dossier = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dossier', employeeId],
    queryFn: () => api<FicheAuDossier[]>(`/campagne/dossiers/${employeeId}`),
    retry: false,
  });
  const annees = dossier.data?.map((f) => f.annee) ?? [];
  const annee = annees.includes(demandee) ? demandee : annees[0];
  // Sans année transmise, la fiche de la campagne est demandée quand même :
  // l'API dit pourquoi elle ne s'ouvre pas.
  const vue = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch', employeeId, annee ?? null],
    queryFn: () =>
      api<FichePourLaDCH>(
        annee ? `/campagne/dch/${employeeId}?annee=${annee}` : `/campagne/dch/${employeeId}`,
      ),
    enabled: dossier.isSuccess,
    retry: false,
  });
  const v = vue.data;
  const erreur = dossier.error ?? vue.error;

  // Le choix de l'année, dès qu'une autre année que celle de la campagne a
  // sa fiche transmise. La plus récente garde l'adresse sans « ?annee= ».
  const anneeDeLaCampagne = me?.campagne ?? new Date().getFullYear();
  const choix =
    annee !== undefined && (annees.length > 1 || annee !== anneeDeLaCampagne)
      ? {
          onglets: annees.map((a) => ({ cle: String(a), label: String(a) })),
          courant: String(annee),
          onChange: (cle: string) =>
            router.replace(
              cle === String(annees[0])
                ? ficheDeLaDCH(employeeId)
                : `${ficheDeLaDCH(employeeId)}?annee=${cle}`,
              { scroll: false },
            ),
          label: 'Année de la fiche',
        }
      : null;

  return (
    <div className="flex flex-col gap-4">
      {enCampagne ? (
        // En campagne, l'année se choisit à droite du retour.
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <RetourALAccueil libelle={RETOUR} href={SUIVI_DE_LA_DCH} />
          {choix ? <Onglets {...choix} className="w-max" /> : null}
        </div>
      ) : (
        // Dans la plateforme, le retour et les années vont dans l'en-tête ;
        // les années reviennent dans la page quand l'en-tête n'a plus la place.
        <>
          <RetourALAccueil libelle={RETOUR} href={SUIVI_DE_LA_DCH} />
          {choix ? (
            <>
              <OngletsDeLEntete {...choix} />
              <Onglets {...choix} className="w-max lg:hidden" />
            </>
          ) : null}
        </>
      )}
      {erreur ? (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="folder_managed" size={22} />}
            title={
              erreur instanceof ApiError
                ? erreur.problem.title
                : 'Impossible d’afficher la fiche de cet agent'
            }
          />
        </Card>
      ) : !v ? (
        <>
          <Skeleton className="mb-4 h-[158px] w-full rounded-bloc" />
          <Skeleton className="h-[86px] w-full rounded-bloc" />
        </>
      ) : (
        <Fiche vue={v} />
      )}
    </div>
  );
}

function Fiche({ vue: v }: { vue: FichePourLaDCH }) {
  // Le N+1 qui a transmis l'évaluation à l'agent signe la fiche (ADR-0289).
  const n1 = v.evaluePar ?? v.agent.evaluateur;
  const recus = v.commentairesDuN2;
  const etape = (titre: string, etat: string, qui: string) => (
    <CarteDEtape titre={titre} etat={etat} periode={qui} />
  );
  // Hors de l'année en cours, le jour porte son année : « 20 nov. 2025 »,
  // sur la fiche d'une année passée (ADR-0319).
  const jour = (iso: string) =>
    iso.startsWith(String(new Date().getFullYear()))
      ? jourCourt(iso)
      : `${jourCourt(iso)} ${iso.slice(0, 4)}`;
  const le = (iso: string | null) => (iso ? ` le ${jour(iso)}` : '');
  const nom = (p: { prenom: string; nom: string } | null) => (p ? `${p.prenom} ${p.nom}` : '');

  return (
    <>
      <BandeauDeLAgent
        agent={v.agent}
        action={
          // La fiche complète, partie réservée comprise, pour le dossier de l'agent.
          <TelechargerLaFiche
            chemin={`/campagne/dch/${v.agent.employeeId}/pdf?annee=${v.annee}`}
            nom={nomDeLaFiche(v.annee, v.agent.matricule, true)}
            libelle="Télécharger"
          />
        }
      />
      {/* Les étapes, chacune avec son jour : qui l'a franchie, et quand. */}
      <Etapes nombre={v.n2 ? 4 : 3}>
        {etape('Auto-évaluation', `Faite${le(v.autoTransmiseLe)}`, nom(v.agent))}
        {etape('Évaluation par le N+1', `Validée${le(v.valideeLe)}`, nom(n1))}
        {/* Transmise à la DCH, une fiche envoyée au N+2 en revient commentée,
            ou reprise ; sinon, elle n'a pas été envoyée au N+2 (ADR-0278). */}
        {v.n2
          ? recus
            ? etape('Commentaires du N+2', `Reçus${le(recus.le)}`, nom(recus.par ?? v.n2))
            : v.repriseAuN2Le
              ? etape('Commentaires du N+2', `Fiche reprise${le(v.repriseAuN2Le)}`, nom(v.n2))
              : etape('Commentaires du N+2', 'Fiche non envoyée', nom(v.n2))
          : null}
        {etape(
          'Transmission à la DCH',
          `Transmise${le(v.transmiseLe)}`,
          v.transmisePar ? `Par ${nom(v.transmisePar)}` : 'Direction du Capital Humain',
        )}
      </Etapes>
      <FicheDuN1
        annee={v.annee}
        objectifs={v.objectifs}
        encadreUneEquipe={v.fiche.encadreUneEquipe}
        auto={v.fiche.auto}
        evaluation={v.fiche.evaluation}
        reservee={v.fiche.reservee}
        commentairesDuN2={
          recus ? (
            <CommentairesDuN2Lus texte={recus.texte} par={recus.par} le={recus.le} />
          ) : undefined
        }
        commentairesDeLAgent={
          v.fiche.commentairesDeLAgent ? (
            <CommentairesLus commentaires={v.fiche.commentairesDeLAgent} />
          ) : undefined
        }
      />
    </>
  );
}
