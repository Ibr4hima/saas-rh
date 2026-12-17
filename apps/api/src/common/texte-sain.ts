import { parse } from 'node:querystring';
import type { NextFunction, Request, Response } from 'express';
import { ProblemException } from './problem';

/**
 * Ce qu'aucun texte enregistré ne porte : le caractère nul et les caractères
 * de contrôle (hors tabulation et retours à la ligne), qu'une colonne jsonb
 * refuse, et les demi-caractères isolés (un emoji coupé en deux par un
 * collage à la limite d'un champ), remplacés par « � ».
 *
 * Sans ce nettoyage, l'enregistrement d'une auto-évaluation qui en contenait
 * un échouait en erreur 500 à chaque essai, et l'agent ne pouvait plus rien
 * transmettre (ADR-0391).
 */
const A_NETTOYER = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF]/;

export function texteSain(texte: string): string {
  // Le cas courant, en un seul passage : rien à retirer.
  if (!A_NETTOYER.test(texte)) return texte;
  return texte
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
}

/** Le `reviver` des corps JSON : chaque texte reçu passe par `texteSain`. */
export const texteSainDansLeJson = (_cle: string, valeur: unknown): unknown =>
  typeof valeur === 'string' ? texteSain(valeur) : valeur;

/**
 * Le « query parser » d'Express (le « simple » de Node), chaque valeur
 * passée par `texteSain` : `?q=%00` arrivait tel quel jusqu'à la base, qui
 * répondait par une erreur 500 (ADR-0391).
 */
export function requeteSaine(texte: string): Record<string, string | string[]> {
  const lue = parse(texte);
  const saine: Record<string, string | string[]> = Object.create(null);
  for (const [cle, valeur] of Object.entries(lue)) {
    if (valeur === undefined) continue;
    saine[texteSain(cle)] = Array.isArray(valeur) ? valeur.map(texteSain) : texteSain(valeur);
  }
  return saine;
}

/** Un octet de contrôle encodé dans le chemin : `%00` à `%1F`, et `%7F`. */
const CONTROLE_ENCODE = /%(?:[01][0-9a-f]|7f)/i;

/**
 * Un chemin qui porte un caractère de contrôle ne désigne aucune ressource :
 * refusé d'emblée, avant qu'un paramètre de route ne l'emmène jusqu'à la base
 * (`/reference-texts/%00` finissait en erreur 500, ADR-0391).
 */
export function cheminSansControle(req: Request, _res: Response, next: NextFunction): void {
  const brut = req.originalUrl.split('?', 1)[0] ?? '';
  if (CONTROLE_ENCODE.test(brut)) {
    next(
      new ProblemException({
        status: 400,
        code: 'requete.chemin_invalide',
        title: 'Adresse invalide',
      }),
    );
    return;
  }
  next();
}
