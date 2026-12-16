/* ────────────────────────────────────────────────────────────────
   L'import des objectifs de l'année (ADR-0389) : un classeur de la DCH,
   une ligne par agent. Les colonnes « Évalué », « Matricule de l'évalué »,
   « Fonction de l'évalué » et « Email de l'évalué » relient la ligne à la
   bonne personne ; « Objectif 1 », « Objectif 2 »… deviennent les
   objectifs de sa fiche de l'année. Les autres colonnes sont ignorées.

   Le même envoi sert deux fois : l'aperçu dit ce que deviendra chaque
   ligne, sans rien écrire ; l'import l'applique.
   ──────────────────────────────────────────────────────────────── */

/** Ce que devient une ligne du classeur. */
export type EtatDUneLigneDObjectifs =
  /** Les objectifs vont sur la fiche de l'agent. */
  | 'a_poser'
  /** La fiche porte déjà exactement ces objectifs. */
  | 'inchanges'
  /** La fiche est trop avancée pour changer d'objectifs. */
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
