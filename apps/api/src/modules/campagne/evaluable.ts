import { sql, type SQL } from 'drizzle-orm';
import { DG } from '../people/chaine';
import { enActivite, enStage } from '../people/en-activite';

/**
 * Un agent qu'on évalue : un dossier en activité, hors stage, qui n'est pas
 * le DG. En SQL, sur l'alias d'un agent.
 */
export const evaluable = (e: SQL) =>
  sql`(${e}.status = 'active' AND ${e}.id IS DISTINCT FROM ${DG}
       AND ${enActivite(sql`${e}.id`)} AND NOT ${enStage(sql`${e}.id`)})`;
