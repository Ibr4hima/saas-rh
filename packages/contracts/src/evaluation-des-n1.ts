import { z } from 'zod';
import { heureEnLettres } from './absences';
import type { PersonneDeLaCampagne } from './campagne';
import { dateEnLettres, niveauSchema, type Niveau } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des N+1 (ADR-0326, ADR-0328).

   La personne qui dirige la DCH l'ouvre depuis le suivi des évaluations,
   au jour et à l'heure de son choix, jusqu'au jour et à l'heure de sa
   fermeture, et peut la fermer à tout moment. Pendant ce temps, chaque
   agent de la campagne qui a un N+1 dans l'organigramme l'évalue, de façon
   anonyme : ni la DCH ni le N+1 ne savent qui a répondu quoi. Le DG, qui
   n'a pas de N+1, n'évalue personne.

   L'agent note sept compétences de son N+1, de A à D, comme la grille des
   compétences de la fiche : une phrase dit ce que veut chaque niveau.
   ──────────────────────────────────────────────────────────────── */

/** Un moment, à l'heure de l'organisation : le jour, et l'heure à la minute près. */
export const momentSchema = z.object({
  /** AAAA-MM-JJ. */
  date: z.iso.date(),
  /** HH:MM. */
  heure: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});
export type Moment = z.infer<typeof momentSchema>;

/** Pour comparer deux moments : « 2026-12-15T08:30 ». */
const enClair = (m: Moment) => `${m.date}T${m.heure}`;

/**
 * Les heures qu'on choisit pour ouvrir ou fermer : de demi-heure en
 * demi-heure, puis 23 h 59 pour fermer en fin de journée.
 */
export const HEURES_DE_L_EVALUATION_DES_N1: readonly string[] = [
  ...Array.from(
    { length: 48 },
    (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
  ),
  '23:59',
];

/** L'ouverture et la fermeture de l'évaluation des N+1, la fermeture après l'ouverture. */
export const periodeDeLEvaluationDesN1Schema = z
  .object({ ouverture: momentSchema, fermeture: momentSchema })
  .refine((p) => enClair(p.ouverture) < enClair(p.fermeture), {
    message: 'La fermeture doit venir après l’ouverture',
    path: ['fermeture'],
  });
export type PeriodeDeLEvaluationDesN1 = z.infer<typeof periodeDeLEvaluationDesN1Schema>;

/**
 * Où en est l'évaluation des N+1 de l'année : pas encore ouverte (ou son
 * ouverture annulée), programmée, ouverte, fermée.
 */
export const ETATS_DE_L_EVALUATION_DES_N1 = [
  'non_ouverte',
  'programmee',
  'ouverte',
  'fermee',
] as const;
export type EtatDeLEvaluationDesN1 = (typeof ETATS_DE_L_EVALUATION_DES_N1)[number];

/** L'évaluation des N+1 de l'année, telle que la personne qui dirige la DCH la règle. */
export interface EvaluationDesN1 {
  annee: number;
  etat: EtatDeLEvaluationDesN1;
  /** `null` tant qu'elle n'est ni programmée ni ouverte. */
  periode: PeriodeDeLEvaluationDesN1 | null;
}

/** L'évaluation de son N+1, pendant qu'elle est ouverte : qui évaluer, et jusqu'à quand. */
export interface MonN1AEvaluer {
  n1: PersonneDeLaCampagne;
  fermeture: Moment;
  /** L'agent a envoyé son évaluation : elle ne se refait pas (ADR-0328). */
  repondu: boolean;
}

// ──────────────────────────────────────────────── les compétences (ADR-0328)

export const CLES_DE_L_EVALUATION_DES_N1 = [
  'vision',
  'mobilisation',
  'delegation',
  'developpement',
  'decision',
  'performance',
  'communication',
] as const;
export type CleDeLEvaluationDesN1 = (typeof CLES_DE_L_EVALUATION_DES_N1)[number];

export interface CompetenceDuN1 {
  cle: CleDeLEvaluationDesN1;
  intitule: string;
  /**
   * Ce que veut dire chaque niveau, dit du N+1 par l'agent. Les niveaux
   * s'appellent comme ceux de la grille des compétences : A Excellent,
   * B Satisfaisant, C À améliorer, D Non acceptable.
   */
  niveaux: Record<Niveau, string>;
}

/**
 * Les sept compétences que l'agent note chez son N+1, dans l'ordre de la
 * grille. Elles parlent de ce que l'agent vit avec son N+1, à la première
 * personne, et non d'une équipe : un N+1 peut n'encadrer qu'une ou deux
 * personnes (ADR-0330).
 */
export const COMPETENCES_DU_N1: readonly CompetenceDuN1[] = [
  {
    cle: 'vision',
    intitule: 'Leadership et vision',
    niveaux: {
      A: 'Donne un cap clair et motivant, et m’explique le sens des décisions.',
      B: 'Fixe des orientations claires et me les explique.',
      C: 'Orientations floues ou changeantes, le sens des décisions m’est rarement expliqué.',
      D: 'Aucun cap donné, je ne sais pas dans quelle direction avancer.',
    },
  },
  {
    cle: 'mobilisation',
    intitule: 'Motivation et mobilisation',
    niveaux: {
      A: 'Me donne envie de m’investir et me mobilise autour d’objectifs partagés.',
      B: 'Entretient régulièrement ma motivation.',
      C: 'Me mobilise peu, ma motivation retombe souvent.',
      D: 'Ne fait rien pour me motiver, je me démobilise.',
    },
  },
  {
    cle: 'delegation',
    intitule: 'Délégation et responsabilisation',
    niveaux: {
      A: 'Me confie de vraies responsabilités selon mes compétences, me fait confiance et assure le suivi.',
      B: 'Me délègue les tâches courantes avec des consignes claires.',
      C: 'Me délègue peu ou sans consignes claires, reprend souvent la main.',
      D: 'Ne me délègue rien, ou se décharge sur moi sans consignes ni suivi.',
    },
  },
  {
    cle: 'developpement',
    intitule: 'Accompagnement et développement des compétences',
    niveaux: {
      A: 'M’aide à progresser : retours réguliers et constructifs, formations et évolution encouragées.',
      B: 'Me donne des retours utiles et soutient mes demandes de formation.',
      C: 'Retours rares ou peu utiles, s’intéresse peu à ma progression.',
      D: 'Aucun retour ni accompagnement, ne se soucie pas de ma progression.',
    },
  },
  {
    cle: 'decision',
    intitule: 'Prise de décision et arbitrage',
    niveaux: {
      A: 'Décide au bon moment et à bon escient, tranche les désaccords avec équité et m’explique ses choix.',
      B: 'Prend les décisions attendues dans les délais et arbitre les désaccords.',
      C: 'Hésite et reporte souvent ses décisions, laisse traîner les désaccords.',
      D: 'Évite de décider ou décide sans tenir compte de la situation, laisse les conflits s’installer.',
    },
  },
  {
    cle: 'performance',
    intitule: 'Gestion de la performance',
    niveaux: {
      A: 'Me fixe des objectifs clairs et réalistes, suit mes résultats avec moi et reconnaît mon travail.',
      B: 'Me fixe des objectifs et fait régulièrement le point avec moi sur leur avancement.',
      C: 'Objectifs peu clairs ou suivi irrégulier, mon travail est rarement reconnu.',
      D: 'Aucun objectif ni suivi, ou des exigences sans moyens ni reconnaissance.',
    },
  },
  {
    cle: 'communication',
    intitule: 'Communication et exemplarité',
    niveaux: {
      A: 'M’informe clairement et à temps, m’écoute, et montre l’exemple.',
      B: 'Me transmet les informations utiles et agit en cohérence avec ce qui m’est demandé.',
      C: 'Informations partielles ou tardives, décalage entre ses paroles et ses actes.',
      D: 'Retient l’information ou ne m’écoute pas, et agit à l’inverse de ce qui m’est demandé.',
    },
  },
];

/**
 * L'évaluation qu'un agent envoie : un niveau pour chacune des sept
 * compétences, toutes obligatoires. Elle part en une fois ; aucun brouillon
 * ne s'enregistre (ADR-0326).
 */
export const reponsesAuN1Schema = z.object({
  niveaux: z.object({
    vision: niveauSchema,
    mobilisation: niveauSchema,
    delegation: niveauSchema,
    developpement: niveauSchema,
    decision: niveauSchema,
    performance: niveauSchema,
    communication: niveauSchema,
  } satisfies Record<CleDeLEvaluationDesN1, typeof niveauSchema>),
});
export type ReponsesAuN1 = z.infer<typeof reponsesAuN1Schema>;

/** « 15 décembre 2026 à 8 h 30 » : un moment en lettres. */
export const momentEnLettres = (m: Moment): string =>
  `${dateEnLettres(m.date)} à ${heureEnLettres(m.heure)}`;
