import { sql } from 'drizzle-orm';

/**
 * L'évaluateur de la campagne, sur un agent `e` et sa fiche de l'année `f`.
 * Transmise à la DCH, la fiche reste au N+1 qui l'a transmise : un
 * changement d'organigramme ne la fait plus passer à quelqu'un d'autre
 * (ADR-0222, ADR-0289).
 */
export const EVALUATEUR = sql`CASE WHEN f.transmise_dch_le IS NOT NULL THEN f.transmise_dch_par
  ELSE COALESCE(f.evaluateur_employee_id, e.manager_employee_id) END`;
