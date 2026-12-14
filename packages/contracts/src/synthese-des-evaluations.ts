import type { CleDeCompetence, PartDeLaNote, PersonnelDeLaFiche } from './entretien-annuel';
import { POINTS_DU_NIVEAU } from './entretien-annuel';
import type { CleDeLEvaluationDesN1, EvaluationDesN1 } from './evaluation-des-n1';
import { NIVEAUX, type Niveau } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0332), pour la personne qui dirige la
   DCH : les fiches de l'année transmises à la DCH, avec, pour chacune, ce
   que l'agent s'est donné et ce que le N+1 a retenu ; puis, une fois
   l'évaluation des N+1 fermée, ce que les agents pensent de leur N+1.
   ──────────────────────────────────────────────────────────────── */

/** Une note vue des deux côtés : par l'agent, dans son auto-évaluation, et par le N+1. */
export interface NotesComparees {
  agent: number | null;
  n1: number | null;
}

/** Une fiche transmise à la DCH, telle que la synthèse la lit. */
export interface FicheDeLaSynthese {
  employeeId: string;
  prenom: string;
  nom: string;
  poste: string | null;
  /** L'abrégé de la direction (« DCH »), figé à la transmission. */
  direction: string | null;
  /** La direction en toutes lettres. */
  directionNom: string | null;
  personnel: PersonnelDeLaFiche;
  /** L'agent encadre une équipe : ses capacités managériales comptent dans la note des compétences. */
  encadre: boolean;
  /** La note obtenue, sur 4 : celle du N+1, et la même calculée sur l'auto-évaluation. */
  note: NotesComparees;
  /** Les parts de la note qui comptent pour cette fiche, sur 4. */
  parts: Partial<Record<PartDeLaNote, NotesComparees>>;
  /** Le niveau de chaque compétence de la grille, chez l'agent et chez le N+1. */
  niveaux: {
    agent: Partial<Record<CleDeCompetence, Niveau>>;
    n1: Partial<Record<CleDeCompetence, Niveau>>;
  };
}

/** Combien de fois chaque niveau a été donné. */
export type ComptesDesNiveaux = Record<Niveau, number>;

/** Un N+1, tel que les agents qui l'ont évalué le voient (évaluation des N+1). */
export interface ManagerPercu {
  employeeId: string;
  prenom: string;
  nom: string;
  poste: string | null;
  direction: string | null;
  /** Le nombre d'agents qui l'ont évalué. */
  reponses: number;
  /** Les niveaux donnés, compétence par compétence. */
  niveaux: Record<CleDeLEvaluationDesN1, ComptesDesNiveaux>;
}

export interface SyntheseDesEvaluations {
  annee: number;
  /** Les agents à évaluer cette année. */
  agents: number;
  /** Les fiches de l'année transmises à la DCH, par ordre alphabétique. */
  fiches: FicheDeLaSynthese[];
  evaluationDesN1: EvaluationDesN1;
  /**
   * Les N+1 évalués, une fois l'évaluation des N+1 fermée ; `null` avant :
   * pendant l'ouverture, deux lectures diraient ce qu'une réponse contient
   * (ADR-0330).
   */
  managers: ManagerPercu[] | null;
}

/** La moyenne sur 4 de niveaux comptés : A vaut 4, B 3, C 2, D 1 ; `null` sans niveau. */
export function moyenneDesComptes(comptes: ComptesDesNiveaux): number | null {
  const total = NIVEAUX.reduce((n, niveau) => n + comptes[niveau], 0);
  if (total === 0) return null;
  return NIVEAUX.reduce((p, niveau) => p + comptes[niveau] * POINTS_DU_NIVEAU[niveau], 0) / total;
}

/** Les comptes de plusieurs listes de niveaux, additionnés. */
export function additionDesComptes(listes: readonly ComptesDesNiveaux[]): ComptesDesNiveaux {
  const somme: ComptesDesNiveaux = { A: 0, B: 0, C: 0, D: 0 };
  for (const comptes of listes) for (const n of NIVEAUX) somme[n] += comptes[n];
  return somme;
}
