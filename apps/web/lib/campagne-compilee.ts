/**
 * L'année de la campagne d'évaluation (ADR-0211), telle que la compilation
 * du site l'a lue dans les réglages : `CAMPAGNE_D_EVALUATION`, celle de
 * l'API. `null` hors campagne.
 *
 * Connue dès le premier affichage, sans rien demander à l'API : l'écran de
 * connexion porte sa signature, et la coque de la campagne paraît avec son
 * logo et son titre, avant toute réponse (ADR-0451). L'API garde le dernier
 * mot : un réglage changé sans nouvelle version se corrige à sa réponse.
 *
 * Un module ordinaire, sans 'use client' : le serveur le lit comme une
 * valeur, pas comme une référence à charger (ADR-0450).
 */
export const ANNEE_COMPILEE: number | null = /^20\d\d$/.test(
  process.env.CAMPAGNE_D_EVALUATION ?? '',
)
  ? Number(process.env.CAMPAGNE_D_EVALUATION)
  : null;
