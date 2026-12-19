import type { Gender } from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import type { Tx } from '../../db/tenant-db';
import { directionDeLUnite, SOMMET, uniteEnVigueur } from '../people/chaine';
import { enActivite } from '../people/en-activite';
import { nonEvalue } from './evaluable';
import { EVALUATEUR } from './evaluateur';

/**
 * Qui un agent évalue dans son auto-évaluation (ADR-0344) : la personne
 * qui dirige sa direction, la plus proche direction au-dessus de
 * l'unité de son affectation, même quand cette personne n'est pas son N+1.
 * Une direction sans responsable en titre se fait évaluer par qui en
 * assure l'intérim (ADR-0362, ADR-0384), qui évalue alors le DG, comme
 * un responsable en titre.
 * Qui dirige une direction évalue le DG, comme le DGA ; à la Direction
 * générale, au sommet, l'agent évalue aussi le DG, qui la dirige. Le DGA,
 * qui ne dirige aucune unité, est évalué par les personnes qu'il évalue :
 * l'agent qui a le DGA pour N+1 l'évalue, lui, à la place de qui dirige sa
 * direction (ADR-0440). Le DG n'évalue personne. Personne non plus dans une
 * direction sans personne à sa tête. La personne évaluée est en activité,
 * et participe à l'évaluation de l'année (ADR-0365).
 *
 * Une seule définition, pour l'auto-évaluation et pour la simulation de la
 * campagne.
 */
export async function directeurDeLaDirection(
  tx: Tx,
  moi: string,
  annee: number,
): Promise<{ id: string; prenom: string; nom: string; genre: Gender | null } | null> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    genre: Gender | null;
  }>(sql`
    WITH direction AS (
      SELECT COALESCE(u.manager_employee_id, u.interim_employee_id) AS chef
        FROM org_units u
       WHERE u.id = ${directionDeLUnite(uniteEnVigueur(sql`${moi}::uuid`), 'id')}
         AND u.deleted_at IS NULL
    ),
    sommet AS (
      SELECT s.manager_employee_id AS dg, s.adjoint_employee_id AS dga
        FROM org_units s WHERE s.id = ${SOMMET}
    ),
    -- Son N+1 de la campagne, celui de sa fiche de l'année (ADR-0440).
    n1 AS (
      SELECT ${EVALUATEUR} AS id
        FROM employees e
        LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
       WHERE e.id = ${moi}
    ),
    evaluee AS (
      SELECT CASE
               WHEN ${moi}::uuid = (SELECT dga FROM sommet) THEN (SELECT dg FROM sommet)
               WHEN ${moi}::uuid = (SELECT chef FROM direction) THEN (SELECT dg FROM sommet)
               WHEN (SELECT id FROM n1) = (SELECT dga FROM sommet) THEN (SELECT dga FROM sommet)
               ELSE (SELECT chef FROM direction)
             END AS id
    )
    SELECT d.id, p.given_name AS prenom, p.family_name AS nom, p.gender AS genre
      FROM evaluee v
      JOIN employees d ON d.id = v.id AND d.status = 'active'
      JOIN persons p ON p.id = d.person_id
     WHERE d.id <> ${moi}
       AND ${enActivite(sql`d.id`)}
       AND NOT ${nonEvalue(sql`d`, annee)}`);
  return rows[0] ?? null;
}

/** Le nom de la personne évaluée, et son sexe, pour relire une évaluation envoyée. */
export async function personneEvaluee(
  tx: Tx,
  employeeId: string,
): Promise<{ prenom: string; nom: string; genre: Gender | null } | null> {
  const { rows } = await tx.execute<{ prenom: string; nom: string; genre: Gender | null }>(sql`
    SELECT p.given_name AS prenom, p.family_name AS nom, p.gender AS genre
      FROM employees e JOIN persons p ON p.id = e.person_id
     WHERE e.id = ${employeeId}`);
  return rows[0] ?? null;
}
