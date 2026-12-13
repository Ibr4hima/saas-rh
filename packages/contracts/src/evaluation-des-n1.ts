import { z } from 'zod';
import { heureEnLettres } from './absences';
import type { PersonneDeLaCampagne } from './campagne';
import { dateEnLettres } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des N+1 (ADR-0326).

   La personne qui dirige la DCH l'ouvre depuis le suivi des évaluations,
   au jour et à l'heure de son choix, jusqu'au jour et à l'heure de sa
   fermeture, et peut la fermer à tout moment. Pendant ce temps, chaque
   agent de la campagne qui a un N+1 dans l'organigramme l'évalue, de façon
   anonyme : ni la DCH ni le N+1 ne savent qui a répondu quoi. Le DG, qui
   n'a pas de N+1, n'évalue personne. Les questions viendront plus tard.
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
}

/** « 15 décembre 2026 à 8 h 30 » : un moment en lettres. */
export const momentEnLettres = (m: Moment): string =>
  `${dateEnLettres(m.date)} à ${heureEnLettres(m.heure)}`;
