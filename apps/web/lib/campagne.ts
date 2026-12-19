'use client';

import { useQuery } from '@tanstack/react-query';
import type { AccueilDeLaCampagne, SessionUser } from '@teranga/contracts';
import { api } from './api';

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
 * L'année de la campagne en cours, pour les écrans d'avant la connexion :
 * `null` hors campagne, `undefined` le temps de la demander.
 */
export function useAnneeDeLaCampagne(): number | null | undefined {
  const q = useQuery({
    queryKey: ['campagne-en-cours'],
    queryFn: () => api<{ annee: number | null }>('/auth/campagne'),
    staleTime: Infinity,
    retry: false,
  });
  return q.isError ? null : q.data?.annee;
}

/** Ce que l'accueil montre : la fiche de la personne, son auto-évaluation, son équipe. */
export function useAccueilDeLaCampagne() {
  return useQuery({
    queryKey: CLE_CAMPAGNE,
    queryFn: () => api<AccueilDeLaCampagne>('/campagne'),
  });
}
