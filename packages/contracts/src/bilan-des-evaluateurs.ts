import type { EvaluateurDuSuivi, FicheSuivie } from './campagne';

/**
 * Le bilan d'un évaluateur (ADR-0379) : les fiches de l'année à sa charge,
 * transmises à la DCH (évaluées) ou pas encore, dans l'ordre du suivi, et
 * la part des fiches transmises.
 */
export interface BilanDUnEvaluateur {
  evaluateur: EvaluateurDuSuivi;
  transmises: FicheSuivie[];
  nonTransmises: FicheSuivie[];
  /** La part des fiches transmises à la DCH, de 0 à 1. */
  taux: number;
}

/** Le bilan des évaluateurs de la campagne (ADR-0379). */
export interface BilanDesEvaluateurs {
  /** Dans l'ordre des évaluateurs du suivi : alphabétique. */
  evaluateurs: BilanDUnEvaluateur[];
  /** Les fiches sans évaluateur : elles n'entrent dans aucun bilan. */
  sansEvaluateur: FicheSuivie[];
}

/** La part des fiches transmises à la DCH, de 0 à 1 ; 0 sans fiche. */
export const tauxDeCompletude = (transmises: number, fiches: number): number =>
  fiches === 0 ? 0 : transmises / fiches;

/**
 * Un taux de complétude en pour cent, au dixième près et sans zéro
 * inutile : « 66,7 % », « 50 % », « 100 % ». L'arrondi ne trompe pas : tant
 * qu'une fiche manque, jamais « 100 % » ; dès qu'une fiche est transmise,
 * jamais « 0 % ».
 */
export function tauxEnPourCent(transmises: number, fiches: number): string {
  const brut = tauxDeCompletude(transmises, fiches) * 100;
  const borne = transmises > 0 && transmises < fiches ? Math.min(Math.max(brut, 0.1), 99.9) : brut;
  return `${String(Math.round(borne * 10) / 10).replace('.', ',')}\u202f%`;
}

/**
 * Le bilan des évaluateurs, tiré du suivi de la DCH : les fiches, rangées
 * sous leur évaluateur. Un évaluateur sans fiche n'y figure pas ; une fiche
 * dont l'évaluateur manque au suivi compte parmi les fiches sans évaluateur.
 */
export function bilanDesEvaluateurs(suivi: {
  fiches: readonly FicheSuivie[];
  evaluateurs: readonly EvaluateurDuSuivi[];
}): BilanDesEvaluateurs {
  const connus = new Set(suivi.evaluateurs.map((e) => e.employeeId));
  const parEvaluateur = new Map<string, FicheSuivie[]>();
  const sansEvaluateur: FicheSuivie[] = [];
  for (const f of suivi.fiches) {
    if (f.evaluateurId === null || !connus.has(f.evaluateurId)) {
      sansEvaluateur.push(f);
      continue;
    }
    const fiches = parEvaluateur.get(f.evaluateurId);
    if (fiches) fiches.push(f);
    else parEvaluateur.set(f.evaluateurId, [f]);
  }
  const evaluateurs = suivi.evaluateurs.flatMap((evaluateur) => {
    const fiches = parEvaluateur.get(evaluateur.employeeId) ?? [];
    if (fiches.length === 0) return [];
    const transmises = fiches.filter((f) => f.etape === 'transmise');
    const nonTransmises = fiches.filter((f) => f.etape !== 'transmise');
    return [
      {
        evaluateur,
        transmises,
        nonTransmises,
        taux: tauxDeCompletude(transmises.length, fiches.length),
      },
    ];
  });
  return { evaluateurs, sansEvaluateur };
}
