import type { CleDeCompetence, PartDeLaNote, PersonnelDeLaFiche } from './entretien-annuel';
import { POINTS_DU_NIVEAU } from './entretien-annuel';
import type { Gender } from './employees';
import type { CleDeLEvaluationDuDirecteur } from './evaluation-du-directeur';
import { NIVEAUX, type Niveau } from './evaluations';
import { comparable } from './recherche';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0332), pour la personne qui dirige la
   DCH : les fiches de l'année transmises à la DCH, avec, pour chacune, ce
   que l'agent s'est donné et ce que le N+1 a retenu ; puis, une fois
   l'auto-évaluation close, ce que les agents pensent de la personne qui
   dirige leur direction (ADR-0344).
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
  /** L'agent encadre une équipe : ses capacités managériales comptent à part dans la note obtenue. */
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
  /**
   * Les besoins en formation que le N+1 a notés sur la fiche (ADR-0357),
   * dans l'ordre de la fiche, sans les lignes vides (ADR-0367).
   */
  formations: string[];
  /**
   * L'évaluateur de la fiche, figé à sa transmission à la DCH ; sans identité
   * figée, la personne qui l'a transmise (ADR-0368). `null` : inconnu.
   */
  evaluateur: { prenom: string; nom: string } | null;
}

/** Combien de fois chaque niveau a été donné. */
export type ComptesDesNiveaux = Record<Niveau, number>;

/**
 * La personne qui dirige une direction, telle que les agents qui l'ont
 * évaluée la voient, dans leur auto-évaluation (ADR-0344).
 */
export interface DirecteurPercu {
  employeeId: string;
  prenom: string;
  nom: string;
  /** Le sexe inscrit au dossier : « Directeur » ou « Directrice » ; `null` : non renseigné. */
  genre: Gender | null;
  /** L'abrégé de la direction que la personne dirige (« DCH »). */
  direction: string | null;
  /** La direction en toutes lettres. */
  directionNom: string | null;
  /**
   * La personne assure l'intérim de cette direction, sans en être
   * responsable en titre (ADR-0362, ADR-0384).
   */
  interim: boolean;
  /** Le nombre d'agents qui l'ont évaluée. */
  reponses: number;
  /** Les niveaux donnés, compétence par compétence. */
  niveaux: Record<CleDeLEvaluationDuDirecteur, ComptesDesNiveaux>;
}

export interface SyntheseDesEvaluations {
  annee: number;
  /** Les agents à évaluer cette année. */
  agents: number;
  /** Les fiches de l'année transmises à la DCH, par ordre alphabétique. */
  fiches: FicheDeLaSynthese[];
  /**
   * Les personnes qui dirigent une direction, évaluées dans l'année : les
   * résultats se lisent dès la première réponse, pendant l'auto-évaluation
   * aussi (ADR-0344, ADR-0349).
   */
  directeurs: DirecteurPercu[];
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

/** La direction d'une fiche, telle que la synthèse la range : son abrégé, sinon son nom. */
export const directionDeLaSynthese = (f: {
  direction: string | null;
  directionNom: string | null;
}): string => f.direction ?? f.directionNom ?? 'Sans direction';

/** Un besoin en formation, et les agents pour qui un N+1 l'a noté. */
export interface BesoinEnFormation {
  cle: string;
  intitule: string;
  agents: { employeeId: string; prenom: string; nom: string; direction: string }[];
}

/** Un intitulé tel qu'il se compare : sans casse ni accents, sans blancs ni point en trop. */
const cleDuBesoin = (intitule: string) =>
  comparable(intitule)
    .replace(/\s+/g, ' ')
    .replace(/[\s.;:,!]+$/, '')
    .trim();

/**
 * Les besoins en formation exprimés sur les fiches (ADR-0367) : un même
 * intitulé, quelles que soient sa casse et ses accents, réunit ses agents ;
 * les besoins qui réunissent le plus d'agents d'abord, puis l'ordre
 * alphabétique. La page de la synthèse et son classeur (ADR-0386) comptent
 * de la même façon.
 */
export function besoinsEnFormation(fiches: readonly FicheDeLaSynthese[]): BesoinEnFormation[] {
  const besoins = new Map<string, BesoinEnFormation>();
  for (const f of fiches) {
    for (const intitule of f.formations) {
      const cle = cleDuBesoin(intitule);
      if (!cle) continue;
      const besoin = besoins.get(cle) ?? { cle, intitule, agents: [] };
      if (!besoin.agents.some((a) => a.employeeId === f.employeeId)) {
        besoin.agents.push({
          employeeId: f.employeeId,
          prenom: f.prenom,
          nom: f.nom,
          direction: directionDeLaSynthese(f),
        });
      }
      besoins.set(cle, besoin);
    }
  }
  return [...besoins.values()].sort(
    (a, b) => b.agents.length - a.agents.length || a.intitule.localeCompare(b.intitule, 'fr'),
  );
}
