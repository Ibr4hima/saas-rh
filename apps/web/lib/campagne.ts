'use client';

import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import {
  peut,
  type AccueilDeLaCampagne,
  type EvaluationDeLAgent,
  type FicheAuDossier,
  type FichePourLaDCH,
  type FichePourLeN2,
  type MonAutoEvaluation,
  type MonEvaluation,
  type ObjectifsDeLAgent,
  type SessionUser,
  type SuiviDeLaDCH,
  type SyntheseDesEvaluations,
} from '@teranga/contracts';
import { anticiper, relireALOuverture } from './anticipation';
import { api } from './api';
import { ANNEE_COMPILEE } from './campagne-compilee';

/** L'accueil de la campagne d'évaluation annuelle (ADR-0211). */
export const ACCUEIL_DE_LA_CAMPAGNE = '/evaluation-annuelle';

/** Son auto-évaluation (ADR-0214). */
export const AUTO_EVALUATION = `${ACCUEIL_DE_LA_CAMPAGNE}/auto-evaluation`;

/** Son évaluation par le N+1, à lire et à valider (ADR-0217). */
export const MON_EVALUATION = `${ACCUEIL_DE_LA_CAMPAGNE}/mon-evaluation`;

/** La question des commentaires, au bas de son évaluation, juste avant sa validation (ADR-0437). */
export const ANCRE_DES_COMMENTAIRES = 'commentaires';

/** Son évaluation, ouverte à la question des commentaires : « Valider mon évaluation » (ADR-0437). */
export const VALIDER_MON_EVALUATION = `${MON_EVALUATION}#${ANCRE_DES_COMMENTAIRES}`;

/** La fiche d'un agent dont on est le N+2, à commenter (ADR-0218). */
export const ficheDuN2 = (employeeId: string) => `${ACCUEIL_DE_LA_CAMPAGNE}/n2/${employeeId}`;

/** Le suivi des évaluations : toutes les fiches de l'année (ADR-0221, ADR-0256). */
export const SUIVI_DE_LA_DCH = `${ACCUEIL_DE_LA_CAMPAGNE}/dch`;

/** « Mon équipe › Évaluations », dans la plateforme complète (ADR-0315). */
export const EQUIPE_DE_LA_CAMPAGNE = `${ACCUEIL_DE_LA_CAMPAGNE}/equipe`;

/** La fiche d'un agent, transmise à la DCH. */
export const ficheDeLaDCH = (employeeId: string) => `${SUIVI_DE_LA_DCH}/${employeeId}`;

/** La synthèse des évaluations, pour la personne qui dirige la DCH (ADR-0326). */
export const SYNTHESE_DES_EVALUATIONS = `${SUIVI_DE_LA_DCH}/synthese`;

/** Le bilan des évaluateurs, depuis le suivi des évaluations (ADR-0379). */
export const BILAN_DES_EVALUATEURS = `${SUIVI_DE_LA_DCH}/evaluateurs`;

/** Les objectifs d'un agent de son équipe, que fixe son N+1 (ADR-0274). */
export const objectifsDeLAgent = (employeeId: string) =>
  `${ACCUEIL_DE_LA_CAMPAGNE}/objectifs/${employeeId}`;

/** L'administration de la campagne : les dates, qui évalue qui, le personnel (ADR-0222). */
export const ADMINISTRATION_DE_LA_CAMPAGNE = `${ACCUEIL_DE_LA_CAMPAGNE}/administration`;

export const CLE_CAMPAGNE = ['campagne'] as const;

/**
 * En campagne, un agent ne voit que l'évaluation annuelle ; l'administration
 * garde la plateforme complète.
 */
export const enCampagne = (me: SessionUser | undefined): boolean =>
  Boolean(me?.campagne) && me?.role !== 'admin';

/**
 * La page où arrive un compte : en campagne (ADR-0211), l'évaluation
 * annuelle pour tout le monde, l'administration comprise, qui y trouve ses
 * pages (ADR-0222) ; sinon, le tableau de bord pour qui pilote, son espace
 * pour un agent.
 */
export const accueilDuCompte = (u: SessionUser): string =>
  u.campagne ? ACCUEIL_DE_LA_CAMPAGNE : peut(u, 'pilotage') ? '/dashboard' : '/moi';

/**
 * L'année de la campagne en cours, pour les écrans d'avant la connexion :
 * `null` hors campagne. Celle de la compilation, dès le premier affichage,
 * sans rien attendre (ADR-0451) ; l'API la confirme une fois, et sa réponse
 * l'emporte si le réglage a changé sans nouvelle version. Sans réponse, la
 * valeur compilée reste.
 */
export function useAnneeDeLaCampagne(): number | null {
  const q = useQuery({
    queryKey: ['campagne-en-cours'],
    queryFn: () => api<{ annee: number | null }>('/auth/campagne'),
    initialData: { annee: ANNEE_COMPILEE },
    initialDataUpdatedAt: 0,
    // La valeur compilée se fait confirmer ; la réponse de l'API, une fois
    // arrivée, ne se redemande plus.
    staleTime: (requete) => (requete.state.dataUpdatedAt === 0 ? 0 : Infinity),
    retry: false,
  });
  return q.data.annee;
}

/* ────────────────────────────────────────────────────────────────
   Les lectures des pages de la campagne : une seule définition, que la page
   et la lecture anticipée par le geste qui l'ouvre partagent, à la clé près
   (ADR-0450). Lue d'avance, la donnée ne se relit pas à l'ouverture.
   ──────────────────────────────────────────────────────────────── */

/** Ce que l'accueil montre : la fiche de la personne, son auto-évaluation, son équipe. */
export const lectureDeLAccueil = () =>
  queryOptions({
    queryKey: CLE_CAMPAGNE,
    queryFn: () => api<AccueilDeLaCampagne>('/campagne'),
    refetchOnMount: relireALOuverture,
  });

export function useAccueilDeLaCampagne() {
  return useQuery(lectureDeLAccueil());
}

export const CLE_DE_MON_AUTO = [...CLE_CAMPAGNE, 'auto-evaluation'] as const;

/** Son auto-évaluation (ADR-0214). */
export const lectureDeMonAuto = () =>
  queryOptions({
    queryKey: CLE_DE_MON_AUTO,
    queryFn: () => api<MonAutoEvaluation>('/campagne/auto-evaluation'),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

export const CLE_DE_MON_EVALUATION = [...CLE_CAMPAGNE, 'mon-evaluation'] as const;

/** Son évaluation par le N+1, à lire et à valider (ADR-0217). */
export const lectureDeMonEvaluation = () =>
  queryOptions({
    queryKey: CLE_DE_MON_EVALUATION,
    queryFn: () => api<MonEvaluation>('/campagne/mon-evaluation'),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

export const cleDeLAgent = (employeeId: string) => [...CLE_CAMPAGNE, 'equipe', employeeId] as const;

/** La fiche d'un agent de son équipe, à évaluer. */
export const lectureDeLAgent = (employeeId: string) =>
  queryOptions({
    queryKey: cleDeLAgent(employeeId),
    queryFn: () => api<EvaluationDeLAgent>(`/campagne/equipe/${employeeId}`),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

export const cleDuN2 = (employeeId: string) => [...CLE_CAMPAGNE, 'n2', employeeId] as const;

/** La fiche d'un agent dont on est le N+2 (ADR-0218). */
export const lectureDuN2 = (employeeId: string) =>
  queryOptions({
    queryKey: cleDuN2(employeeId),
    queryFn: () => api<FichePourLeN2>(`/campagne/n2/${employeeId}`),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

export const cleDesObjectifs = (employeeId: string) =>
  [...CLE_CAMPAGNE, 'objectifs', employeeId] as const;

/** Les objectifs d'un agent de son équipe (ADR-0274). */
export const lectureDesObjectifs = (employeeId: string) =>
  queryOptions({
    queryKey: cleDesObjectifs(employeeId),
    queryFn: () => api<ObjectifsDeLAgent>(`/campagne/objectifs/equipe/${employeeId}`),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

/** Le suivi des évaluations, que lit aussi le bilan des évaluateurs (ADR-0221, ADR-0379). */
export const lectureDuSuivi = () =>
  queryOptions({
    queryKey: [...CLE_CAMPAGNE, 'dch'] as const,
    queryFn: () => api<SuiviDeLaDCH>('/campagne/dch'),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

/** La synthèse des évaluations (ADR-0326). */
export const lectureDeLaSynthese = () =>
  queryOptions({
    queryKey: [...CLE_CAMPAGNE, 'dch', 'synthese'] as const,
    queryFn: () => api<SyntheseDesEvaluations>('/campagne/dch/synthese'),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

/** Les années dont la fiche de l'agent est transmise, la plus récente d'abord (ADR-0313). */
export const lectureDuDossier = (employeeId: string) =>
  queryOptions({
    queryKey: [...CLE_CAMPAGNE, 'dossier', employeeId] as const,
    queryFn: () => api<FicheAuDossier[]>(`/campagne/dossiers/${employeeId}`),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

/**
 * La fiche transmise d'une année, la plus récente sans `annee` : sans année
 * transmise, la fiche de la campagne est demandée quand même, l'API dit
 * pourquoi elle ne s'ouvre pas.
 */
export const lectureDeLaFicheDeLaDCH = (employeeId: string, annee: number | undefined) =>
  queryOptions({
    queryKey: [...CLE_CAMPAGNE, 'dch', employeeId, annee ?? null] as const,
    queryFn: () =>
      api<FichePourLaDCH>(
        annee ? `/campagne/dch/${employeeId}?annee=${annee}` : `/campagne/dch/${employeeId}`,
      ),
    retry: false,
    refetchOnMount: relireALOuverture,
  });

/** L'adresse d'une fiche de la campagne : son genre et l'agent. */
const FICHE = new RegExp(
  `^${ACCUEIL_DE_LA_CAMPAGNE}/(equipe|n2|objectifs|dch)/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$`,
);

/**
 * Lit d'avance les données d'une page de la campagne, celles qu'elle
 * demandera à son ouverture (ADR-0450). Une autre adresse : rien.
 */
export function anticiperLaPage(client: QueryClient, chemin: string): void {
  const adresse = new URL(chemin, window.location.origin);
  switch (adresse.pathname) {
    case ACCUEIL_DE_LA_CAMPAGNE:
      return void anticiper(client, lectureDeLAccueil());
    case AUTO_EVALUATION:
      return void anticiper(client, lectureDeMonAuto());
    case MON_EVALUATION:
      return void anticiper(client, lectureDeMonEvaluation());
    case SUIVI_DE_LA_DCH:
    case BILAN_DES_EVALUATEURS:
      return void anticiper(client, lectureDuSuivi());
    case SYNTHESE_DES_EVALUATIONS:
      return void anticiper(client, lectureDeLaSynthese());
  }
  const fiche = FICHE.exec(adresse.pathname);
  if (!fiche) return;
  const [, genre, employeeId] = fiche as unknown as [string, string, string];
  if (genre === 'equipe') return void anticiper(client, lectureDeLAgent(employeeId));
  if (genre === 'n2') return void anticiper(client, lectureDuN2(employeeId));
  if (genre === 'objectifs') return void anticiper(client, lectureDesObjectifs(employeeId));
  // Le dossier, puis la fiche de l'année que la page ouvrira : celle de
  // l'adresse si le dossier l'a, sinon la plus récente.
  const dossier = lectureDuDossier(employeeId);
  const demandee = Number(adresse.searchParams.get('annee'));
  void (anticiper(client, dossier) ?? Promise.resolve()).then(() => {
    const annees = client.getQueryData(dossier.queryKey)?.map((f) => f.annee);
    if (!annees) return;
    const annee = annees.includes(demandee) ? demandee : annees[0];
    anticiper(client, lectureDeLaFicheDeLaDCH(employeeId, annee));
  });
}
