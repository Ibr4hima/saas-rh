import compression from 'compression';
import type { RequestHandler } from 'express';

/** En deçà, la compression coûte plus qu'elle ne rapporte : la réponse part telle quelle. */
export const SEUIL_DE_COMPRESSION = 1024;

/**
 * Les réponses de plus d'un kilo-octet partent compressées, en brotli ou en
 * gzip selon ce que le navigateur accepte (ADR-0450) : le suivi des
 * évaluations ou la synthèse, des centaines de fiches, arrivent plusieurs
 * fois plus vite sur un réseau mobile. Les PDF, les classeurs et les
 * archives, déjà compressés, partent tels quels, et l'archive des fiches
 * garde son rythme (cf. `ecrireDansLaReponse`).
 *
 * Compresser une réponse qui porte des données n'en laisse rien deviner par
 * sa taille (BREACH) : la session ne part qu'avec un cookie SameSite strict,
 * et l'origine de chaque requête se contrôle. Une page d'un autre site
 * n'obtient jamais une réponse lue sous la session.
 */
export function compressionDesReponses(): RequestHandler {
  return compression({ threshold: SEUIL_DE_COMPRESSION });
}
