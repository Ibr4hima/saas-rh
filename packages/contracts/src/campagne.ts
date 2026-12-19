import { z } from 'zod';
import {
  autoEvaluationEcriteSchema,
  evaluationDuN1EcriteSchema,
  LONGUEURS_DE_LA_FICHE,
  MAXIMUMS_DE_LA_FICHE,
  objectifAVenirSchema,
  partieReserveeEcriteSchema,
  type AutoEvaluation,
  type CommentairesDeLAgent,
  type EvaluationDuN1,
  type ObjectifDeLAnneeAVenir,
  type ObjectifEvalue,
  type PartieReservee,
  type PersonnelDeLaFiche,
} from './entretien-annuel';
import type { Gender, OrgUnitType } from './employees';
import type { DirecteurAEvaluer } from './evaluation-du-directeur';
import type { FaitsDuParcours } from './parcours-de-la-fiche';

/* ────────────────────────────────────────────────────────────────
   La campagne d'évaluation annuelle (ADR-0211) : ce que l'accueil montre
   à qui se connecte. Sa fiche, comme celle de son dossier ; son
   auto-évaluation ; et les agents que cette personne évalue, s'il y en a,
   avec où en est chaque auto-évaluation.
   ──────────────────────────────────────────────────────────────── */

/** Où en est la campagne, ce jour. */
export type PhaseDeLaCampagne =
  /** Aucune période fixée pour l'année. */
  | 'non_fixee'
  /** Avant le début de la période. */
  | 'a_venir'
  /** Du début de la période à la fin de l'auto-évaluation. */
  | 'auto_evaluation'
  /** Ensuite, jusqu'à la fin de la période : le N+1 évalue. */
  | 'evaluation'
  /** Après la fin de la période. */
  | 'terminee';

/** L'auto-évaluation d'un agent. */
export type EtatDeLAuto = 'a_faire' | 'en_cours' | 'transmise';

/** L'évaluation d'un agent par son N+1 (ADR-0216, ADR-0217, ADR-0267). */
export type EtatDeLEvaluation =
  | 'a_faire'
  | 'en_cours'
  /** Transmise à l'agent, qui la lit, puis la valide. */
  | 'transmise'
  /** Validée par l'agent : elle ne change plus. */
  | 'validee';

/**
 * Son évaluation par le N+1, vue par l'agent (ADR-0217) : tant que le N+1
 * ne l'a pas transmise, l'agent n'en sait rien de plus.
 */
export type EtatDeMonEvaluation = 'en_attente' | 'a_valider' | 'validee';

/** Les commentaires du N+2 sur la fiche d'un agent (ADR-0218). */
export type EtatDesCommentaires =
  /**
   * La fiche n'est pas arrivée chez le N+2 : elle attend d'être signée par
   * l'agent et par le N+1, ou le N+1 ne la lui envoie pas (ADR-0417).
   */
  | 'en_attente'
  /**
   * Arrivée chez le N+2, signée par l'agent et par le N+1 : le N+2 la lit, la
   * commente s'il le souhaite, puis la transmet à la DCH (ADR-0417).
   */
  | 'a_commenter'
  /** Le N+2 a commencé d'écrire. */
  | 'en_cours'
  /**
   * Transmis avec la fiche à la DCH, avec ou sans un mot : ils ne changent
   * plus (ADR-0417). Avant l'ADR-0417, ils revenaient au N+1.
   */
  | 'transmis'
  /**
   * Le N+1 a repris la fiche au N+2 avant ses commentaires, ou renoncé à la
   * lui envoyer : elle part à la DCH sans eux, et le N+2 en garde la copie
   * finale (ADR-0221, ADR-0278, ADR-0417).
   */
  | 'reprise';

/**
 * La transmission de la fiche à la DCH : d'elle-même, une fois signée par
 * l'agent et par le N+1, ou par le N+2 après ses commentaires quand le N+1
 * la lui envoie (ADR-0417).
 */
export type EtatDeLaTransmission =
  /** Pas encore : la fiche attend ses deux signatures, puis le N+2 quand elle lui part. */
  | 'en_attente'
  /** Transmise : la fiche ne change plus. */
  | 'transmise';

/** Les commentaires du N+2, une fois transmis au N+1. */
export interface CommentairesDuN2 {
  /** Vide : la fiche est revenue sans commentaire. */
  texte: string;
  /** AAAA-MM-JJ : le jour de leur transmission. */
  le: string;
  /** Le N+2 qui les a écrits. */
  par: PersonneDeLaCampagne | null;
}

/** Son évaluation par le N+1, sur son accueil. */
export interface EvaluationRecue {
  etat: EtatDeMonEvaluation;
  /** AAAA-MM-JJ : le jour où le N+1 l'a transmise. */
  transmiseLe: string | null;
  /** AAAA-MM-JJ : le jour où l'agent l'a validée. */
  valideeLe: string | null;
}

export interface AutoDeLAgent {
  etat: EtatDeLAuto;
  /** AAAA-MM-JJ : le jour de la transmission au N+1. */
  transmiseLe: string | null;
  /**
   * Rendue à l'agent par une correction de ses objectifs (ADR-0441) : les
   * nouveaux objectifs sont à noter, puis l'auto-évaluation repart au N+1,
   * jusqu'à la fin de la campagne.
   */
  aCompleter: boolean;
}

/** La période de l'année, AAAA-MM-JJ. */
export interface PeriodeDeLaCampagne {
  du: string;
  /** La fin de l'auto-évaluation ; `null` : la période entière. */
  autoAu: string | null;
  au: string;
}

/** Une personne citée : son nom et son poste. */
export interface PersonneDeLaCampagne {
  prenom: string;
  nom: string;
  poste: string | null;
  /** Le sexe inscrit au dossier, qui accorde le libellé du repère ; `null` : non renseigné (ADR-0224). */
  genre?: Gender | null;
}

/** Le projet d'un agent (ADR-0366) : son nom, et son acronyme s'il en a un. */
export interface ProjetDeLAgent {
  nom: string;
  sigle: string | null;
}

/** La personne connectée, telle que la fiche de son dossier la présente. */
export interface AgentDeLaCampagne {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** Le statut : cadre ou non cadre. */
  personnel: PersonnelDeLaFiche | null;
  direction: string | null;
  /** L'abrégé de la direction (« DCH »), comme sur la fiche du dossier. */
  directionAbregee: string | null;
  departement: string | null;
  service: string | null;
  /**
   * Son projet ; `null` hors d'un projet. Un agent d'un projet se présente
   * par sa direction et son projet, sans département ni service (ADR-0366).
   */
  projet: ProjetDeLAgent | null;
  /** L'adresse professionnelle (ADR-0224). */
  email: string | null;
  /** L'évaluateur de la campagne : le N+1. */
  evaluateur: PersonneDeLaCampagne | null;
  /** `null` : cette personne n'est pas évaluée (le sommet de l'organigramme, un stage). */
  auto: AutoDeLAgent | null;
}

/** Un agent de l'équipe, tel que sa carte le présente. */
export interface AgentDeLEquipe {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** L'adresse professionnelle, sur la carte de l'agent (ADR-0234). */
  email: string | null;
  /** Le statut : cadre ou non cadre, à droite de l'adresse sur la carte (ADR-0235). */
  personnel: PersonnelDeLaFiche | null;
  auto: AutoDeLAgent;
  /** Où en est son évaluation par la personne connectée (ADR-0216). */
  evaluation: EtatDeLEvaluation;
  /**
   * AAAA-MM-JJ : le jour où l'évaluation est partie à l'agent pour
   * signature ; `null` avant. Sur la carte d'un évalué, avec le jour de
   * l'auto-évaluation (ADR-0453).
   */
  evaluationTransmiseLe: string | null;
  /**
   * Où en sont les commentaires du N+2 ; `null` : le N+1 n'envoie pas la
   * fiche au N+2 (ADR-0218, ADR-0417).
   */
  commentaires: EtatDesCommentaires | null;
  /** Où en est sa transmission à la DCH (ADR-0221). */
  dch: EtatDeLaTransmission;
}

/**
 * Un agent dont la personne connectée est le N+2, tel que sa carte le
 * présente : l'agent, son N+1, et où en sont les commentaires sur sa fiche,
 * arrivée chez le N+2 une fois signée par l'agent et par le N+1 (ADR-0218,
 * ADR-0417).
 */
export interface AgentACommenter {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** L'adresse professionnelle, sur la carte de l'agent (ADR-0234). */
  email: string | null;
  /** Son N+1, l'évaluateur de la campagne. */
  n1: PersonneDeLaCampagne;
  auto: AutoDeLAgent;
  evaluation: EtatDeLEvaluation;
  commentaires: EtatDesCommentaires;
}

/**
 * Une fiche transmise à la DCH dont la personne connectée est le N+2 : sa
 * copie finale, complète, qu'elle soit passée par le N+2 ou non (ADR-0417).
 */
export interface CopieFinale {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** Son N+1, l'évaluateur de la campagne. */
  n1: PersonneDeLaCampagne;
  /** AAAA-MM-JJ : le jour de la transmission à la DCH. */
  transmiseLe: string;
}

export interface AccueilDeLaCampagne {
  annee: number;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /** `null` : le compte n'a pas de dossier d'agent en activité. */
  moi: AgentDeLaCampagne | null;
  /** Les agents qu'évalue la personne connectée ; vide s'il n'y en a pas. */
  equipe: AgentDeLEquipe[];
  /** Son évaluation par le N+1 ; `null` : cette personne n'est pas évaluée (ADR-0217). */
  monEvaluation: EvaluationRecue | null;
  /**
   * Les fiches arrivées chez la personne connectée, N+2 de leurs agents,
   * pas encore transmises à la DCH : celles que le N+1 a choisi de lui
   * envoyer, une fois signées par l'agent et par le N+1 (ADR-0255, ADR-0417) ;
   * vide s'il n'y en a pas.
   */
  aCommenter: AgentACommenter[];
  /**
   * Les copies finales de la personne connectée, N+2 de leurs agents : les
   * fiches transmises à la DCH, passées par le N+2 ou non (ADR-0417) ; vide
   * s'il n'y en a pas.
   */
  copiesFinales: CopieFinale[];
  /**
   * Le suivi des évaluations, en deux nombres, pour qui a l'habilitation
   * « Tableau de bord » ; `null` sinon (ADR-0221). Non nul, la barre porte
   * le bouton « Suivi des évaluations » (ADR-0256).
   */
  dch: { fiches: number; transmises: number } | null;
  /** Un compte d'administration : l'accueil ouvre l'administration de la campagne (ADR-0222). */
  administration: boolean;
  /**
   * La fixation des objectifs, une fois ouverte ; `null` avant : rien ne
   * l'annonce (ADR-0274).
   */
  objectifs: ObjectifsDeLAccueil | null;
  /**
   * Ses fiches des années passées, transmises à la DCH, la plus récente
   * d'abord : elles se relisent en PDF, sans la partie réservée (ADR-0317).
   * Vide s'il n'y en a pas.
   */
  mesFichesPassees: FichePassee[];
}

/** Un agent de l'équipe, tel que son évaluateur l'ouvre depuis sa carte. */
export interface EvaluationDeLAgent {
  annee: number;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  agent: AgentDeLaCampagne;
  /** Les objectifs fixés à l'agent pour l'année, dans l'ordre de la fiche. */
  objectifs: ObjectifEvalue[];
  /** Son auto-évaluation, une fois transmise ; `null` avant (ADR-0215). */
  autoEvaluation: AutoEvaluation | null;
  /**
   * AAAA-MM-JJ : la première transmission de l'auto-évaluation, qu'une
   * reprise ne repousse pas (ADR-0296) ; la date de l'entretien ne tombe pas
   * avant (ADR-0265). `null` : pas encore transmise.
   */
  premiereTransmissionDeLAuto: string | null;
  /** L'évaluation du N+1, telle qu'elle est écrite ; vide tant que rien ne l'est (ADR-0216). */
  evaluation: EvaluationDuN1;
  /**
   * L'agent encadre une équipe : sa grille compte alors les cinq compétences
   * managériales. Figé quand le N+1 transmet l'évaluation ; avant, l'équipe
   * d'aujourd'hui (ADR-0295).
   */
  encadreUneEquipe: boolean;
  /** La partie réservée à la hiérarchie : jamais lue par l'agent. */
  reservee: PartieReservee;
  /** Les commentaires de l'agent, une fois l'évaluation validée ; `null` avant (ADR-0294). */
  commentairesDeLAgent: CommentairesDeLAgent | null;
  etatDeLEvaluation: EtatDeLEvaluation;
  /** AAAA-MM-JJ : le jour où le N+1 l'a transmise à l'agent. */
  evaluationTransmiseLe: string | null;
  /** AAAA-MM-JJ : le jour où l'agent l'a validée (ADR-0217). */
  valideeLe: string | null;
  /** Le N+2 de l'agent : l'évaluateur du N+1 ; `null` s'il n'y en a pas (ADR-0218). */
  n2: PersonneDeLaCampagne | null;
  /**
   * Le N+1 a choisi, en la transmettant pour signature, d'envoyer la fiche
   * au N+2 une fois signée par l'agent et par le N+1 (ADR-0417).
   */
  n2ApresSignature: boolean;
  /**
   * AAAA-MM-JJ : la validation de la partie réservée par le N+1, sa
   * signature de la fiche (ADR-0417) ; `null` : pas encore.
   */
  reserveeValideeLe: string | null;
  /**
   * AAAA-MM-JJ : le jour où la fiche est arrivée chez le N+2, signée par
   * l'agent et par le N+1 ; `null` : elle n'y est pas arrivée (ADR-0417).
   */
  envoyeeAuN2Le: string | null;
  /** `null` : le N+1 n'envoie pas la fiche au N+2 (ADR-0278, ADR-0417). */
  etatDesCommentaires: EtatDesCommentaires | null;
  /** Les commentaires du N+2, une fois transmis. */
  commentairesDuN2: CommentairesDuN2 | null;
  /** AAAA-MM-JJ : le jour où le N+1 a repris la fiche au N+2, pour de bon (ADR-0278). */
  repriseAuN2Le: string | null;
  /** Où en est sa transmission à la DCH (ADR-0221). */
  dch: EtatDeLaTransmission;
  /** AAAA-MM-JJ : le jour de sa transmission à la DCH. */
  transmiseALaDCHLe: string | null;
  /**
   * AAAA-MM-JJ : le jour où un import de la DCH a corrigé les objectifs de
   * la fiche déjà commencée (ADR-0441) ; `null` sans correction. Les
   * objectifs encore sans note sont les nouveaux : le reste est gardé.
   */
  objectifsCorrigesLe: string | null;
  /**
   * Ouverte à l'écriture du N+1 : l'auto-évaluation transmise, pendant la
   * période de l'année, tant que l'évaluation n'est pas transmise.
   */
  modifiable: boolean;
  /**
   * La partie réservée, ouverte à l'écriture du N+1 après la transmission
   * pour signature : hors de la présence de l'agent, aussitôt l'évaluation
   * partie, et jusqu'à sa validation par le N+1, la campagne en cours
   * (ADR-0356, ADR-0417).
   */
  reserveeModifiable: boolean;
  /**
   * La version de la saisie, lue avec la page : chaque enregistrement la
   * rappelle (`If-Match`), et la fiche refuse le texte si un autre onglet ou
   * un autre appareil l'a changée entre-temps (ADR-0395).
   */
  version: string;
}

/** L'écriture de l'évaluation du N+1 : le brouillon, ou la version transmise. */
export const ecritureDeLEvaluationSchema = z.object({
  evaluation: evaluationDuN1EcriteSchema,
  reservee: partieReserveeEcriteSchema,
});
export type EcritureDeLEvaluation = z.infer<typeof ecritureDeLEvaluationSchema>;

/**
 * La transmission de l'évaluation à l'agent, pour signature. Avec
 * `envoyerAuN2`, la fiche part ensuite au N+2, une fois signée par l'agent
 * et par le N+1 (ADR-0417). Le choix se fait là : plus tard, il ne se fait
 * plus (ADR-0278).
 */
export const transmissionDeLEvaluationSchema = ecritureDeLEvaluationSchema.extend({
  envoyerAuN2: z.boolean().default(false),
});
/** Sans `envoyerAuN2`, la fiche signée part à la DCH. */
export type TransmissionDeLEvaluation = EcritureDeLEvaluation & { envoyerAuN2?: boolean };

/** Son auto-évaluation, telle que son formulaire la lit (ADR-0215). */
export interface MonAutoEvaluation {
  annee: number;
  /** Son matricule : le nom du PDF qu'enregistre « Télécharger » (ADR-0303). */
  matricule: string;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /** Les objectifs fixés pour l'année, dans l'ordre de la fiche. */
  objectifs: ObjectifEvalue[];
  /** Ce qui est écrit ; vide tant que rien ne l'est. */
  auto: AutoEvaluation;
  etat: EtatDeLAuto;
  /** AAAA-MM-JJ : le jour de la transmission au N+1. */
  transmiseLe: string | null;
  /** Le N+1 qui la reçoit. */
  evaluateur: PersonneDeLaCampagne | null;
  /**
   * L'agent encadre une équipe : sa grille des compétences compte les cinq
   * compétences managériales (ADR-0295, ADR-0297).
   */
  encadreUneEquipe: boolean;
  /**
   * Ouverte à l'écriture : pendant l'auto-évaluation, tant qu'elle n'est pas
   * transmise ; rendue par une correction des objectifs, jusqu'à la fin de
   * la campagne (ADR-0441).
   */
  modifiable: boolean;
  /**
   * Les objectifs ajoutés par une correction de la DCH, à noter avant de
   * transmettre à nouveau (ADR-0441) ; `null` hors de ce complément.
   */
  objectifsANoter: string[] | null;
  /**
   * Seuls les objectifs à noter s'écrivent : le reste de l'auto-évaluation,
   * déjà lu par le N+1 ou sa période passée, est gardé tel quel (ADR-0441).
   * Faux : tout se reprend, comme après « Reprendre » (ADR-0296).
   */
  seulementLesObjectifsANoter: boolean;
  /** AAAA-MM-JJ : le jour de la dernière correction des objectifs (ADR-0441) ; `null` sans. */
  objectifsCorrigesLe: string | null;
  /**
   * Transmise, l'agent peut encore la reprendre pour la corriger : pendant
   * la période d'auto-évaluation, tant que le N+1 n'a rien saisi de son
   * évaluation (ADR-0296).
   */
  reprenable: boolean;
  /**
   * La personne qui dirige sa direction, que l'agent évalue dans la
   * dernière partie de son auto-évaluation, de façon anonyme (ADR-0344) ;
   * `null` sans direction, quand elle n'a personne à sa tête, ou quand
   * l'agent la dirige.
   */
  directeur: DirecteurAEvaluer | null;
  /**
   * La version de la saisie, lue avec la page : chaque enregistrement la
   * rappelle (`If-Match`), et la fiche refuse le texte si un autre onglet ou
   * un autre appareil l'a changée entre-temps (ADR-0395).
   */
  version: string;
}

/** L'écriture de son auto-évaluation : le brouillon, ou la version transmise. */
export const ecritureDeLAutoSchema = z.object({ auto: autoEvaluationEcriteSchema });
export type EcritureDeLAuto = z.infer<typeof ecritureDeLAutoSchema>;

/** Son évaluation par le N+1, telle que l'agent la lit (ADR-0217) : jamais la partie réservée. */
export interface MonEvaluation extends EvaluationRecue {
  annee: number;
  /** Son matricule : le nom du PDF qu'enregistre « Télécharger » (ADR-0268). */
  matricule: string;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /**
   * L'agent encadre une équipe : sa grille compte alors les cinq compétences
   * managériales. Figé quand le N+1 transmet l'évaluation ; avant, l'équipe
   * d'aujourd'hui (ADR-0295).
   */
  encadreUneEquipe: boolean;
  objectifs: ObjectifEvalue[];
  /** Son auto-évaluation. */
  auto: AutoEvaluation;
  /** L'évaluation transmise par le N+1 ; `null` tant qu'elle ne l'est pas. */
  evaluation: EvaluationDuN1 | null;
  /** Le N+1 qui l'évalue. */
  evaluateur: PersonneDeLaCampagne | null;
  /** À valider : transmise, pas encore validée. */
  validable: boolean;
  /**
   * AAAA-MM-JJ : le jour où un import de la DCH a corrigé les objectifs de
   * la fiche déjà commencée (ADR-0441) ; `null` sans correction.
   */
  objectifsCorrigesLe: string | null;
  /**
   * Ses commentaires sur l'évaluation (ADR-0294) : le brouillon tant
   * qu'elle n'est pas validée, puis la réponse donnée à la validation.
   */
  commentaires: CommentairesDeLAgent;
  /**
   * La version de la saisie, lue avec la page : chaque enregistrement la
   * rappelle (`If-Match`), et la fiche refuse le texte si un autre onglet ou
   * un autre appareil l'a changée entre-temps (ADR-0395).
   */
  version: string;
}

/** La fiche complète d'un agent : son auto-évaluation, l'évaluation du N+1, la partie réservée. */
export interface FicheComplete {
  auto: AutoEvaluation;
  evaluation: EvaluationDuN1;
  reservee: PartieReservee;
  /** Les commentaires de l'agent, une fois l'évaluation validée ; `null` avant (ADR-0294). */
  commentairesDeLAgent: CommentairesDeLAgent | null;
  /**
   * L'agent encadre une équipe : sa grille compte alors les cinq compétences
   * managériales. Figé quand le N+1 transmet l'évaluation ; avant, l'équipe
   * d'aujourd'hui (ADR-0295).
   */
  encadreUneEquipe: boolean;
}

/** La fiche d'un agent, telle que son N+2 l'ouvre pour la commenter (ADR-0218, ADR-0278). */
export interface FichePourLeN2 {
  annee: number;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /** L'agent, et son N+1 en évaluateur. */
  agent: AgentDeLaCampagne;
  objectifs: ObjectifEvalue[];
  /**
   * La fiche, une fois arrivée chez le N+2, reprise ou non, puis sa copie
   * finale une fois transmise à la DCH, passée par le N+2 ou non ; `null`
   * avant (ADR-0278, ADR-0417).
   */
  fiche: FicheComplete | null;
  /** AAAA-MM-JJ. */
  autoTransmiseLe: string | null;
  evaluationTransmiseLe: string | null;
  valideeLe: string | null;
  /** Ses commentaires, tels qu'ils sont écrits. */
  commentaires: string;
  etat: EtatDesCommentaires;
  /**
   * Le N+1 envoie la fiche au N+2, qui la recevra une fois signée par
   * l'agent et par le N+1, ou l'a reçue (ADR-0417).
   */
  envoiPrevu: boolean;
  /** AAAA-MM-JJ : le jour où la fiche est arrivée chez le N+2 (ADR-0417). */
  envoyeeLe: string | null;
  /** AAAA-MM-JJ : le jour où le N+2 a transmis la fiche à la DCH, avec ses commentaires. */
  transmisLe: string | null;
  /** AAAA-MM-JJ : le jour où le N+1 a repris la fiche ; le N+2 la lit sans la commenter. */
  repriseLe: string | null;
  /** AAAA-MM-JJ : le jour de la transmission à la DCH : la fiche est la copie finale (ADR-0417). */
  transmiseALaDCHLe: string | null;
  /**
   * AAAA-MM-JJ : le jour où un import de la DCH a corrigé les objectifs de
   * la fiche déjà commencée (ADR-0441) ; `null` sans correction.
   */
  objectifsCorrigesLe: string | null;
  /**
   * Ouverts à l'écriture : la fiche arrivée chez le N+2, tant qu'elle n'est
   * ni transmise à la DCH ni reprise.
   */
  modifiable: boolean;
  /**
   * La version de la saisie, lue avec la page : chaque enregistrement la
   * rappelle (`If-Match`), et la fiche refuse le texte si un autre onglet ou
   * un autre appareil l'a changée entre-temps (ADR-0395).
   */
  version: string;
}

/** L'écriture des commentaires du N+2 : le brouillon, ou la version transmise. */
export const ecritureDesCommentairesSchema = z.object({
  commentaires: z.string().max(LONGUEURS_DE_LA_FICHE.texte),
});
export type EcritureDesCommentaires = z.infer<typeof ecritureDesCommentairesSchema>;

/** Où en est la fiche d'un agent, pour la DCH (ADR-0221). */
export type EtapeDeLaFiche =
  /** L'auto-évaluation n'est pas faite : pas encore transmise au N+1, brouillon ou pas (ADR-0226). */
  | 'auto_non_faite'
  /** Le N+1 l'évalue. */
  | 'chez_le_n1'
  /**
   * Transmise à l'agent pour signature : elle attend la validation de
   * l'agent, et celle de la partie réservée par le N+1 (ADR-0417).
   */
  | 'en_signature'
  /** Signée, arrivée chez le N+2, qui ne l'a pas encore transmise à la DCH (ADR-0417). */
  | 'chez_le_n2'
  /** Transmise à la DCH. */
  | 'transmise';

/** La fiche d'un agent, sur une ligne du suivi de la DCH. */
export interface FicheSuivie {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** L'abrégé de la direction (« DCH »), celui du tableau (ADR-0309). */
  direction: string | null;
  /** La direction en toutes lettres (« Direction du Capital Humain »), pour l'infobulle. */
  directionNom: string | null;
  /** Son N+1, l'évaluateur de la campagne. */
  n1: PersonneDeLaCampagne | null;
  /**
   * L'identifiant de ce N+1, parmi les `evaluateurs` du suivi, d'où le
   * bilan des évaluateurs (ADR-0379) ; `null` sans N+1.
   */
  evaluateurId: string | null;
  /**
   * Son N+2 : la personne qui a reçu la fiche ; sans envoi, le N+2
   * d'aujourd'hui, qui la recevrait. `null` : sans N+2, comme les personnes
   * qui dirigent une direction (ADR-0347).
   */
  n2: PersonneDeLaCampagne | null;
  etape: EtapeDeLaFiche;
  /** Les jours de son parcours, d'où la fiche de suivi (ADR-0347). */
  parcours: FaitsDuParcours;
  /** AAAA-MM-JJ : le jour de sa transmission à la DCH. */
  transmiseLe: string | null;
  /**
   * La DCH peut ouvrir la page de l'agent : une de ses fiches est transmise,
   * celle de l'année ou d'une année passée (ADR-0319), et ce n'est pas la
   * fiche de qui consulte le suivi (ADR-0289), sauf pour la personne qui
   * dirige la DCH (ADR-0311).
   */
  ouvrable: boolean;
}

/**
 * Un évaluateur de la campagne, au suivi de la DCH (ADR-0379) : son nom, son
 * poste et sa direction d'aujourd'hui.
 */
export interface EvaluateurDuSuivi extends PersonneDeLaCampagne {
  employeeId: string;
  /** L'abrégé de sa direction (« DCH »). */
  direction: string | null;
  /** Sa direction en toutes lettres. */
  directionNom: string | null;
}

/** Le suivi de la DCH : chaque agent à évaluer cette année, et où en est sa fiche. */
export interface SuiviDeLaDCH {
  annee: number;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /** Par ordre alphabétique. */
  fiches: FicheSuivie[];
  /** Les évaluateurs de ces fiches, par ordre alphabétique (ADR-0379). */
  evaluateurs: EvaluateurDuSuivi[];
}

/**
 * Une fiche d'évaluation annuelle au dossier de l'agent, une fois transmise
 * à la DCH (ADR-0313) : l'année, le jour de la transmission, et les deux
 * notes de la synthèse générale du N+1.
 */
export interface FicheAuDossier {
  annee: number;
  /** AAAA-MM-JJ : le jour où la fiche a été transmise à la DCH. */
  transmiseLe: string;
  comprehension: PartieReservee['comprehension'];
  tenue: PartieReservee['tenue'];
}

/**
 * Une fiche d'une année passée, telle que l'agent la retrouve sur son
 * accueil (ADR-0317) : l'année, et les jours de sa validation et de sa
 * transmission à la DCH.
 */
export interface FichePassee {
  annee: number;
  /** AAAA-MM-JJ : le jour où l'agent a validé son évaluation. */
  valideeLe: string | null;
  /** AAAA-MM-JJ : le jour où la fiche a été transmise à la DCH. */
  transmiseLe: string;
}

/** La fiche d'un agent, telle que la DCH la lit une fois transmise : en entier. */
export interface FichePourLaDCH {
  annee: number;
  /** L'agent, et son N+1 en évaluateur. */
  agent: AgentDeLaCampagne;
  objectifs: ObjectifEvalue[];
  fiche: FicheComplete;
  /** AAAA-MM-JJ. */
  autoTransmiseLe: string | null;
  evaluationTransmiseLe: string | null;
  valideeLe: string | null;
  /** Le N+1 qui a transmis l'évaluation à l'agent, et qui la signe (ADR-0289). */
  evaluePar: PersonneDeLaCampagne | null;
  /**
   * Le N+2 à qui la fiche a été envoyée ; sans envoi, le N+2 de l'agent ;
   * `null` s'il n'y en a pas.
   */
  n2: PersonneDeLaCampagne | null;
  commentairesDuN2: CommentairesDuN2 | null;
  /** AAAA-MM-JJ : le jour où le N+1 l'a reprise au N+2, sans ses commentaires. */
  repriseAuN2Le: string | null;
  /** AAAA-MM-JJ. */
  transmiseLe: string;
  /**
   * Qui l'a transmise : le N+1, ou le N+2 après ses commentaires (ADR-0417).
   * Partie d'elle-même une fois signée, elle l'est au nom du N+1.
   */
  transmisePar: PersonneDeLaCampagne | null;
}

/* ────────────────────────────────────────────────────────────────
   L'administration de la campagne (ADR-0222) : les dates de l'évaluation
   et qui évalue qui, réservées aux comptes d'administration.
   ──────────────────────────────────────────────────────────────── */

/** Une personne désignée : son dossier, son nom, son poste. */
export interface PersonneDesignee extends PersonneDeLaCampagne {
  employeeId: string;
  matricule: string;
}

/** Jusqu'où est allée la fiche d'un agent, pour l'administration (ADR-0271). */
export type AvancementDeLaFiche =
  | 'auto_commencee'
  | 'auto_transmise'
  | 'evaluation_commencee'
  | 'transmise_a_l_agent'
  | 'validee'
  | 'transmise_a_la_dch';

/** L'avancement d'une fiche, en toutes lettres. */
export const LIBELLES_DE_L_AVANCEMENT: Record<AvancementDeLaFiche, string> = {
  auto_commencee: 'Auto-évaluation commencée',
  auto_transmise: 'Auto-évaluation transmise',
  evaluation_commencee: 'Évaluation du N+1 commencée',
  transmise_a_l_agent: 'Transmise à l’agent',
  validee: 'Validée par l’agent',
  transmise_a_la_dch: 'Transmise à la DCH',
};

/** Un agent de la campagne, et qui l'évalue. */
export interface EvaluateurDeLAgent {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  /** L'abrégé de la direction (« DCH »). */
  direction: string | null;
  /** Son unité : sa direction, son département, son service ou son projet (ADR-0364). */
  unite: UniteDeLAgent | null;
  /** Le N+1 de l'organigramme ; `null` : l'agent n'en a pas. */
  organigramme: PersonneDesignee | null;
  /**
   * L'unité de son N+1 de l'organigramme, quand l'agent n'y est pas et la
   * rejoindrait (ADR-0364) ; `null` : l'agent est à sa place.
   */
  uniteDuN1: UniteDeLAgent | null;
  /** Le choix de l'administration pour la campagne ; `null` : le N+1 de l'organigramme. */
  choisi: PersonneDesignee | null;
  /** Transmise à la DCH, la fiche garde son évaluateur. */
  transmise: boolean;
  /** Jusqu'où la fiche est allée ; `null` : la campagne n'y a encore rien écrit (ADR-0271). */
  avancement: AvancementDeLaFiche | null;
  /**
   * Coché dans « Qui évalue qui » (ADR-0365) : l'agent participe à
   * l'évaluation de l'année. Décochée, la personne ne s'auto-évalue pas,
   * personne ne l'évalue, et son compte reste fermé pendant la campagne.
   */
  evalue: boolean;
  /**
   * La personne qui évalue l'agent (le choix de l'administration, à défaut le
   * N+1 de l'organigramme) est décochée cette année : à remplacer (ADR-0365).
   */
  evaluateurDecoche: boolean;
}

/** Une unité de l'organigramme, telle que « Qui évalue qui » la nomme (ADR-0364). */
export interface UniteDeLAgent {
  nom: string;
  type: OrgUnitType;
  sigle: string | null;
}

/**
 * Pourquoi l'agent garde son unité sous son N+1 (ADR-0364) : l'agent dirige
 * son unité ; l'agent est déjà dans l'unité du N+1 ; son unité relève déjà
 * d'office de ce N+1 (un service sans chef de son département, une unité
 * dont le N+1 assure l'intérim) ; le N+1 n'a pas d'unité.
 */
export type RaisonDeRester = 'tete' | 'meme_unite' | 'releve' | 'sans_unite';

/**
 * Ce que « Définir comme N+1 » fait de l'unité de l'agent (ADR-0364) :
 * l'unité que l'agent rejoint, ou la raison de garder la sienne.
 */
export interface PlacementSousLeN1 {
  /** L'unité que l'agent rejoint ; `null` : l'agent garde la sienne. */
  rejoint: UniteDeLAgent | null;
  /** Pourquoi l'agent garde son unité ; `null` quand l'agent en change. */
  reste: RaisonDeRester | null;
  /** L'unité de l'agent aujourd'hui ; pour la tête d'une unité, l'unité dirigée. */
  unite: UniteDeLAgent | null;
}

export interface AdministrationDeLaCampagne {
  annee: number;
  periode: PeriodeDeLaCampagne | null;
  phase: PhaseDeLaCampagne;
  /**
   * Les agents de la campagne, par ordre alphabétique : cochés, à évaluer
   * cette année ; décochés, hors de l'évaluation de l'année (ADR-0365).
   */
  agents: EvaluateurDeLAgent[];
  /** La fixation des objectifs de l'année suivante, ses dates (ADR-0274). */
  objectifs: { annee: number; periode: PeriodeDesObjectifs | null; phase: PhaseDesObjectifs };
}

/** Les dates de l'évaluation : le début, la fin de l'auto-évaluation, la fin. */
export const datesDeLaCampagneSchema = z
  .object({ du: z.iso.date(), autoAu: z.iso.date(), au: z.iso.date() })
  .refine((p) => p.du <= p.autoAu, {
    message: 'La fin de l’auto-évaluation doit suivre le début de la période',
    path: ['autoAu'],
  })
  .refine((p) => p.autoAu <= p.au, {
    message: 'La fin de la période doit suivre la fin de l’auto-évaluation',
    path: ['au'],
  });
export type DatesDeLaCampagne = z.infer<typeof datesDeLaCampagneSchema>;

/**
 * L'évaluateur d'un agent pour la campagne ; `null` : le N+1 de
 * l'organigramme. `definirCommeN1` : l'évaluateur devient aussi le N+1 de
 * l'organigramme, et l'agent passe dans son unité (ADR-0310, ADR-0364) ;
 * déjà son N+1, l'évaluateur garde ce rôle et l'agent rejoint son unité.
 */
export const choixDeLEvaluateurSchema = z
  .object({ evaluateurEmployeeId: z.uuid().nullable(), definirCommeN1: z.boolean().optional() })
  .refine((c) => !c.definirCommeN1 || c.evaluateurEmployeeId !== null, {
    message: 'Choisissez l’évaluateur à définir comme N+1',
    path: ['definirCommeN1'],
  });
export type ChoixDeLEvaluateur = z.infer<typeof choixDeLEvaluateurSchema>;

/**
 * Un agent coché ou décoché dans « Qui évalue qui » (ADR-0365) : décochée,
 * la personne ne participe pas à l'évaluation de l'année.
 */
export const participationALEvaluationSchema = z.object({ evalue: z.boolean() });
export type ParticipationALEvaluation = z.infer<typeof participationALEvaluationSchema>;

/**
 * La campagne de l'année réinitialisée par l'administration (ADR-0455) :
 * l'année que la page affiche. Si la campagne a changé d'année entre-temps,
 * l'API refuse, et rien ne s'efface.
 */
export const reinitialisationDeLaCampagneSchema = z.object({ annee: z.number().int() });
export type ReinitialisationDeLaCampagne = z.infer<typeof reinitialisationDeLaCampagneSchema>;

/** Ce que la réinitialisation a fait (ADR-0455) : la vue d'après, et le compte des fiches. */
export interface CampagneReinitialisee {
  administration: AdministrationDeLaCampagne;
  /**
   * Les fiches de l'année remises à zéro : toutes celles que la campagne
   * avait commencées, y compris d'agents que la liste ne montre plus.
   */
  fiches: number;
}

// ──────────────────────────────────────────────── la fixation des objectifs (ADR-0274)

/**
 * La période de la fixation des objectifs, AAAA-MM-JJ : en début d'année,
 * après la fin de l'évaluation de l'année d'avant.
 */
export interface PeriodeDesObjectifs {
  du: string;
  au: string;
}

/** Où en est la fixation des objectifs, le jour même. */
export type PhaseDesObjectifs = 'non_fixee' | 'a_venir' | 'ouverte' | 'terminee';

/** Les objectifs d'un agent : à fixer, en cours d'écriture par le N+1, transmis. */
export type EtatDesObjectifs = 'a_fixer' | 'en_cours' | 'transmis';

/** Un agent de l'équipe du N+1, dans l'organigramme, et où en sont ses objectifs. */
export interface AgentAObjectifs {
  employeeId: string;
  prenom: string;
  nom: string;
  matricule: string;
  poste: string | null;
  email: string | null;
  etat: EtatDesObjectifs;
  /** AAAA-MM-JJ : leur transmission à l'agent. */
  transmisLe: string | null;
}

/** Ses objectifs, tels que son N+1 les a transmis. */
export interface ObjectifsTransmis {
  objectifs: ObjectifDeLAnneeAVenir[];
  /** AAAA-MM-JJ. */
  le: string;
  par: PersonneDeLaCampagne | null;
}

/** La fixation des objectifs sur l'accueil, une fois ouverte. */
export interface ObjectifsDeLAccueil {
  /** L'année des objectifs : celle qui suit l'évaluation. */
  annee: number;
  periode: PeriodeDesObjectifs;
  phase: 'ouverte' | 'terminee';
  /**
   * Ses propres objectifs : `null` sans N+1 dans l'organigramme ; `transmis`
   * à `null` tant que le N+1 ne les a pas transmis.
   */
  miens: { transmis: ObjectifsTransmis | null } | null;
  /** Son équipe dans l'organigramme ; vide s'il n'y en a pas. */
  equipe: AgentAObjectifs[];
}

/** Les objectifs d'un agent, tels que son N+1 les fixe. */
export interface ObjectifsDeLAgent {
  annee: number;
  periode: PeriodeDesObjectifs;
  phase: 'ouverte' | 'terminee';
  agent: AgentDeLaCampagne;
  /** Le brouillon du N+1, ou les objectifs transmis ; vide tant que rien n'est écrit. */
  objectifs: ObjectifDeLAnneeAVenir[];
  etat: EtatDesObjectifs;
  /** AAAA-MM-JJ. */
  transmisLe: string | null;
  /** Ouverts à l'écriture : pendant la période, tant qu'ils ne sont pas transmis. */
  modifiable: boolean;
  /**
   * La version de la saisie, lue avec la page : chaque enregistrement la
   * rappelle (`If-Match`), et la fiche refuse le texte si un autre onglet ou
   * un autre appareil l'a changée entre-temps (ADR-0395).
   */
  version: string;
}

/** L'écriture des objectifs d'un agent : le brouillon, ou la version transmise. */
export const ecritureDesObjectifsSchema = z.object({
  objectifs: z.array(objectifAVenirSchema).max(MAXIMUMS_DE_LA_FICHE.objectifsAVenir),
});
export type EcritureDesObjectifs = z.infer<typeof ecritureDesObjectifsSchema>;

/** Les dates de la fixation des objectifs : le début, la fin. */
export const datesDesObjectifsSchema = z
  .object({ du: z.iso.date(), au: z.iso.date() })
  .refine((p) => p.du <= p.au, {
    message: 'La fin de la période doit suivre son début',
    path: ['au'],
  });
export type DatesDesObjectifs = z.infer<typeof datesDesObjectifsSchema>;
