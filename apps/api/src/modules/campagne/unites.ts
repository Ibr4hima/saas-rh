import type { ProjetDeLAgent } from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import type { Tx } from '../../db/tenant-db';

/** La direction, le département, le service et le projet d'une unité. */
export interface Unites {
  direction: string | null;
  departement: string | null;
  service: string | null;
  projet: ProjetDeLAgent | null;
}

/**
 * La direction, le département, le service et le projet d'une unité, en
 * remontant l'organigramme : la fiche d'évaluation les imprime, et l'accueil
 * de la campagne les montre. Le projet garde son acronyme : un agent d'un
 * projet se présente par sa direction et son projet (ADR-0366).
 */
export async function unitesDe(tx: Tx, uniteId: string | null): Promise<Unites> {
  const vide: Unites = { direction: null, departement: null, service: null, projet: null };
  if (!uniteId) return vide;
  const { rows } = await tx.execute<{
    unit_type: string;
    name: string;
    short_name: string | null;
  }>(sql`
    WITH RECURSIVE remontee AS (
      SELECT id, parent_id, unit_type, name, short_name, 0 AS prof
        FROM org_units WHERE id = ${uniteId} AND deleted_at IS NULL
      UNION ALL
      SELECT o.id, o.parent_id, o.unit_type, o.name, o.short_name, r.prof + 1
        FROM remontee r JOIN org_units o ON o.id = r.parent_id AND o.deleted_at IS NULL
       WHERE r.prof < 64 AND r.unit_type <> 'direction')
    SELECT unit_type, name, short_name FROM remontee ORDER BY prof`);
  const premier = (type: string) => rows.find((u) => u.unit_type === type)?.name ?? null;
  const projet = rows.find((u) => u.unit_type === 'project');
  return {
    direction: premier('direction'),
    departement: premier('department'),
    service: premier('service'),
    projet: projet ? { nom: projet.name, sigle: projet.short_name } : null,
  };
}
