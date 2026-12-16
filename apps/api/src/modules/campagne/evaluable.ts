import { sql, type SQL } from 'drizzle-orm';
import type { Tx } from '../../db/tenant-db';
import { DG } from '../people/chaine';
import { enActivite, enStage } from '../people/en-activite';

/**
 * Un agent que la campagne connaît : un dossier en activité, hors stage,
 * qui n'est pas le DG. C'est la liste de « Qui évalue qui », cochée ou non
 * (ADR-0365). En SQL, sur l'alias d'un agent.
 */
export const dansLaCampagne = (e: SQL) =>
  sql`(${e}.status = 'active' AND ${e}.id IS DISTINCT FROM ${DG}
       AND ${enActivite(sql`${e}.id`)} AND NOT ${enStage(sql`${e}.id`)})`;

/**
 * Un agent que l'administration a retiré de l'évaluation de l'année
 * (ADR-0365) : la personne ne s'auto-évalue pas, personne ne l'évalue, et
 * son compte ne s'ouvre pas pendant la campagne.
 */
export const nonEvalue = (e: SQL, annee: number | SQL) =>
  sql`EXISTS (SELECT 1 FROM agents_non_evalues x
               WHERE x.employee_id = ${e}.id AND x.annee = ${annee})`;

/**
 * Un agent qu'on évalue cette année : dans la campagne, et coché dans « Qui
 * évalue qui ». En SQL, sur l'alias d'un agent.
 */
export const evaluable = (e: SQL, annee: number | SQL) =>
  sql`(${dansLaCampagne(e)} AND NOT ${nonEvalue(e, annee)})`;

/**
 * En campagne, le compte d'un agent décoché ne s'ouvre pas (ADR-0365) : ni
 * code, ni mot de passe, ni clé d'accès, ni session déjà ouverte. Un compte
 * d'administration s'ouvre toujours : la campagne s'administre avec ce
 * compte. En SQL, sur l'alias d'un agent et le compte qui s'y relie, ou `NULL`.
 */
export const horsDeLaCampagne = (e: SQL, userId: SQL, annee: number) =>
  sql`(${nonEvalue(e, annee)} AND NOT EXISTS (
        SELECT 1 FROM user_tenant_memberships m
         WHERE m.user_id = ${userId} AND m.tenant_id = ${e}.tenant_id AND m.role = 'admin'))`;

/** Le compte, hors de la campagne de l'année : son dossier en activité est décoché. */
export async function compteHorsDeLaCampagne(
  tx: Tx,
  userId: string,
  annee: number,
): Promise<boolean> {
  const { rows } = await tx.execute<{ hors: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM employees e JOIN persons p ON p.id = e.person_id
       WHERE p.user_id = ${userId} AND p.deleted_at IS NULL AND e.status = 'active'
         AND ${horsDeLaCampagne(sql`e`, sql`p.user_id`, annee)}) AS hors`);
  return Boolean(rows[0]?.hors);
}
