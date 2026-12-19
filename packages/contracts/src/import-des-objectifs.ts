/* ────────────────────────────────────────────────────────────────
   L'import des objectifs de l'année (ADR-0389) : un classeur de la DCH,
   une ligne par agent. Les colonnes « Évalué », « Matricule de l'évalué »,
   « Fonction de l'évalué » et « Email de l'évalué » relient la ligne à la
   bonne personne ; « Objectif 1 », « Objectif 2 »… deviennent les
   objectifs de sa fiche de l'année. Les autres colonnes sont ignorées.

   Le même envoi sert deux fois : l'aperçu dit ce que deviendra chaque
   ligne, sans rien écrire ; l'import l'applique.

   Un nouvel import en cours de campagne compare chaque fiche objectif par
   objectif (ADR-0441) : un même intitulé garde ses notes, un objectif
   ajouté est à noter, un objectif retiré part avec ses notes. Une fiche
   sans objectif ajouté ni retiré ne change pas.
   ──────────────────────────────────────────────────────────────── */

/** Ce que devient une ligne du classeur. */
export type EtatDUneLigneDObjectifs =
  /** Les objectifs vont sur la fiche de l'agent. */
  | 'a_poser'
  /** La fiche porte déjà ces objectifs, dans cet ordre ou un autre. */
  | 'inchanges'
  /** Ses propres objectifs (ADR-0398), ou une fiche qui a changé pendant l'import. */
  | 'refusee'
  /** Aucun agent de la campagne ne correspond à la ligne. */
  | 'introuvable'
  /** Plusieurs agents correspondent : le matricule départage. */
  | 'ambigue'
  /** La case de l'agent est décochée : hors de l'évaluation de l'année (ADR-0365). */
  | 'hors_evaluation'
  /** La ligne ne porte aucun objectif : la fiche garde les siens. */
  | 'sans_objectif'
  /** L'agent figure déjà sur une ligne plus haut. */
  | 'en_double'
  /** Trop d'objectifs, un intitulé trop long, des repères qui se contredisent. */
  | 'invalide';

export const LIBELLES_DE_L_IMPORT_DES_OBJECTIFS: Record<EtatDUneLigneDObjectifs, string> = {
  a_poser: 'À importer',
  inchanges: 'Déjà à jour',
  refusee: 'Refusée',
  introuvable: 'Introuvable',
  ambigue: 'À préciser',
  hors_evaluation: 'Hors évaluation',
  sans_objectif: 'Sans objectif',
  en_double: 'En double',
  invalide: 'À corriger',
};

/**
 * Ce que l'import fait d'une fiche dont les objectifs changent, selon
 * l'endroit où elle en est (ADR-0441).
 */
export type SuiteDeLImport =
  /** Rien n'est commencé : les objectifs se posent. */
  | 'pose'
  /** L'auto-évaluation est en cours : les nouveaux objectifs s'y ajoutent. */
  | 'brouillon'
  /** Transmise, le N+1 n'a rien écrit : l'auto-évaluation revient à l'agent, ses réponses gardées. */
  | 'auto_rendue'
  /**
   * Le N+1 a commencé, ou la fiche est plus loin : elle revient à l'agent,
   * puis refait son parcours, où chaque personne ne note que les nouveaux
   * objectifs.
   */
  | 'fiche_rouverte'
  /** Rien d'ajouté : la fiche reste où elle en est, sans les objectifs retirés. */
  | 'en_place';

export const LIBELLES_DES_SUITES_DE_L_IMPORT: Record<SuiteDeLImport, string> = {
  pose: 'Objectifs posés',
  brouillon: 'Auto-évaluation en cours',
  auto_rendue: 'Auto-évaluation rendue',
  fiche_rouverte: 'Fiche rouverte',
  en_place: 'Reste en place',
};

/** Un intitulé proche d'un objectif de la fiche (ADR-0441). */
export interface CorrectionDUnObjectif {
  /** Son rang dans la ligne, à partir de 1 : « Objectif 2 ». */
  rang: number;
  /** L'intitulé de la fiche. */
  avant: string;
  /** L'intitulé du classeur. */
  apres: string;
  /**
   * Simple correction, l'objectif garde ses notes : coché d'avance. Décoché,
   * l'ancien part avec ses notes, et le nouveau est à noter.
   */
  gardeLesNotes: boolean;
}

/** Ce que la ligne change sur la fiche, objectif par objectif (ADR-0441). */
export interface ChangementsDesObjectifs {
  /** Les intitulés nouveaux, à noter. */
  ajoutes: string[];
  /** Les intitulés qui quittent la fiche, avec leurs notes. */
  retires: string[];
  /** Les intitulés proches d'un ancien. */
  corrections: CorrectionDUnObjectif[];
}

/** La personne qu'une ligne désigne. */
export interface AgentDUneLigneDObjectifs {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
}

export interface LigneDImportDesObjectifs {
  /** Le numéro de la ligne dans le classeur, celui qu'Excel affiche. */
  ligne: number;
  /** Ce que la ligne dit de la personne. */
  evalue: string | null;
  matricule: string | null;
  email: string | null;
  /** La personne reliée ; `null` quand aucune ne l'est. */
  agent: AgentDUneLigneDObjectifs | null;
  /** Les objectifs de la ligne, dans l'ordre des colonnes. */
  objectifs: string[];
  /** Combien d'objectifs la fiche portait avant. */
  objectifsAvant: number;
  etat: EtatDUneLigneDObjectifs;
  /** La raison d'un refus, ou ce qu'il faut savoir avant d'importer. */
  message: string | null;
  /** Ce qui change sur la fiche ; `null` hors d'une ligne à importer. */
  changements: ChangementsDesObjectifs | null;
  /** Ce que l'import fait de la fiche ; `null` hors d'une ligne à importer. */
  suite: SuiteDeLImport | null;
}

export interface ImportDesObjectifs {
  /** L'année des fiches : celle de la campagne. */
  annee: number;
  /** Le nom de la feuille lue, la première du classeur. */
  feuille: string;
  /** Les colonnes reconnues : celles qui relient, et combien d'objectifs. */
  colonnes: {
    evalue: boolean;
    matricule: boolean;
    fonction: boolean;
    email: boolean;
    objectifs: number;
  };
  lignes: LigneDImportDesObjectifs[];
  /** Vrai une fois l'import appliqué ; faux pour l'aperçu. */
  applique: boolean;
}
