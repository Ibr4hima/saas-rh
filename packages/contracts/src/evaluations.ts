import { z } from 'zod';
import { MOIS_DE_L_ANNEE } from './document-requests';

/* ────────────────────────────────────────────────────────────────
   Ce que l'évaluation annuelle partage avec le reste de la plateforme :
   les quatre niveaux, de A à D, les dates et l'ancienneté en lettres, et
   l'année d'évaluation lue dans l'adresse.

   La fiche de la campagne a ses propres contrats (campagne.ts,
   entretien-annuel.ts). Les grilles de l'ancien modèle sont retirées
   (ADR-0316).
   ──────────────────────────────────────────────────────────────── */

export const NIVEAUX = ['A', 'B', 'C', 'D'] as const;
export type Niveau = (typeof NIVEAUX)[number];
export const niveauSchema = z.enum(NIVEAUX);

// ──────────────────────────────────────────────── dates en lettres

/** « 30 juin », « 1er janvier » : un jour et un mois, « MM-JJ », en lettres. */
export function jourEtMoisEnLettres(jour: string): string {
  const [mois = 1, j = 1] = jour.split('-').map(Number);
  return `${j === 1 ? '1er' : j} ${MOIS_DE_L_ANNEE[mois - 1]}`;
}

/** « 20 mars 2027 », ou « 20 mars » sans l'année : une date ISO en lettres. */
export function dateEnLettres(date: string, avecAnnee = true): string {
  const jour = jourEtMoisEnLettres(date.slice(5, 10));
  return avecAnnee ? `${jour} ${date.slice(0, 4)}` : jour;
}

/**
 * « du 1er au 31 décembre 2026 », « du 15 décembre 2026 au 31 janvier 2027 ».
 * `ecrire` écrit chaque date, en lettres par défaut.
 */
export function periodeDEvaluationEnLettres(
  p: { du: string; au: string },
  ecrire: (date: string, avecAnnee?: boolean) => string = dateEnLettres,
): string {
  if (p.du === p.au) return `le ${ecrire(p.du)}`;
  const memeAnnee = p.du.slice(0, 4) === p.au.slice(0, 4);
  const memeMois = memeAnnee && p.du.slice(5, 7) === p.au.slice(5, 7);
  const debut = memeMois
    ? Number(p.du.slice(8, 10)) === 1
      ? '1er'
      : String(Number(p.du.slice(8, 10)))
    : ecrire(p.du, !memeAnnee);
  return `du ${debut} au ${ecrire(p.au)}`;
}

/**
 * L'ancienneté dans le poste, en lettres : « 3 ans et 2 mois », « 8 mois »,
 * « moins d'un mois ». `depuis` et `au` : AAAA-MM-JJ.
 */
export function ancienneteEnLettres(depuis: string, au: string): string {
  const [a1, m1, j1] = depuis.split('-').map(Number) as [number, number, number];
  const [a2, m2, j2] = au.split('-').map(Number) as [number, number, number];
  let mois = (a2 - a1) * 12 + (m2 - m1) - (j2 < j1 ? 1 : 0);
  if (mois < 1) return 'moins d’un mois';
  const ans = Math.floor(mois / 12);
  mois -= ans * 12;
  const enAns = ans > 0 ? `${ans} an${ans > 1 ? 's' : ''}` : '';
  const enMois = mois > 0 ? `${mois} mois` : '';
  return [enAns, enMois].filter(Boolean).join(' et ');
}

/** L'année dans l'adresse : de 2000 à 2100, comme en base. */
const anneeDansLAdresse = z.coerce.number().int().min(2000).max(2100);

/** L'année d'évaluation, lue dans l'adresse (« ?annee=2026 ») ; absente : l'année en cours. */
export const anneeDEvaluationSchema = z.object({ annee: anneeDansLAdresse.optional() });
export type AnneeDEvaluation = z.infer<typeof anneeDEvaluationSchema>;
