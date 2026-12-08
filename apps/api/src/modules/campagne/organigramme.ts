import { sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { problem } from '../../common/problem';
import type { Tx } from '../../db/tenant-db';
import { perimetre, verrouillerLaChaine } from '../people/chaine';
import { faireSuivreLesDemandes, reconcilierLeCircuit } from '../time/visas';

/* ────────────────────────────────────────────────────────────────
   « Définir comme N+1 » : la campagne construit l'organigramme (ADR-0310).

   Librement : les règles de la fiche agent (le N+1 dans la même direction,
   le responsable qui ne quitte pas son unité, l'équipe qui doit suivre…)
   ne s'appliquent pas ici. L'APIX a des directions sans responsable nommé,
   et c'est justement en corrigeant qui évalue qui qu'on remet
   l'organigramme d'aplomb. Une seule garde : pas de boucle, sans quoi une
   personne deviendrait le N+2 de sa propre fiche, et en lirait la partie
   réservée.
   ──────────────────────────────────────────────────────────────── */

/** L'affectation qui fait foi : celle en cours, sinon la prochaine. */
async function affectation(tx: Tx, employeeId: string) {
  const { rows } = await tx.execute<{
    id: string;
    unite: string | null;
    poste: string;
    commencee: boolean;
  }>(sql`
    SELECT a.id, a.org_unit_id AS unite, a.position_title AS poste,
           lower(a.validity) < CURRENT_DATE AS commencee
      FROM assignments a
     WHERE a.employee_id = ${employeeId}
       AND (a.validity @> CURRENT_DATE OR lower(a.validity) > CURRENT_DATE)
     ORDER BY lower(a.validity) LIMIT 1`);
  return rows[0] ?? null;
}

/**
 * Place l'agent sous ce N+1, et dans son unité.
 *
 * Le N+1 change toujours. L'agent rejoint ensuite l'unité de son N+1 ; déjà
 * dans cette unité, ou dans une unité qui en dépend (un service du
 * département de son N+1), l'agent ne bouge pas. Le responsable d'une unité
 * reste à sa tête : son N+1 est souvent dans l'unité au-dessus. Un N+1 sans
 * unité ne déplace personne.
 *
 * Le déplacement est une mutation du jour : l'affectation d'avant s'arrête
 * la veille et reste dans l'historique, la nouvelle garde le poste. Une
 * affectation qui commence aujourd'hui, ou plus tard, change simplement
 * d'unité.
 */
export async function placerSousLeN1(
  tx: Tx,
  tenantId: string,
  agentId: string,
  n1Id: string,
): Promise<void> {
  await verrouillerLaChaine(tx);
  const { rows: boucle } = await tx.execute(sql`
    WITH RECURSIVE chaine AS (
      SELECT id, manager_employee_id FROM employees WHERE id = ${n1Id}
      UNION
      SELECT e.id, e.manager_employee_id
        FROM employees e JOIN chaine c ON e.id = c.manager_employee_id
    )
    SELECT 1 FROM chaine WHERE id = ${agentId} LIMIT 1`);
  if (boucle.length > 0) {
    const { rows } = await tx.execute<{ agent: string; n1: string }>(sql`
      SELECT (SELECT p.given_name || ' ' || p.family_name FROM employees e
                JOIN persons p ON p.id = e.person_id WHERE e.id = ${agentId}) AS agent,
             (SELECT p.given_name || ' ' || p.family_name FROM employees e
                JOIN persons p ON p.id = e.person_id WHERE e.id = ${n1Id}) AS n1`);
    const { agent, n1 } = rows[0]!;
    problem(
      422,
      'campagne.n1_boucle',
      `${n1} relève déjà de ${agent}`,
      `Changez d’abord le N+1 de ${n1}.`,
    );
  }

  await tx.execute(sql`
    UPDATE employees SET manager_employee_id = ${n1Id}, updated_at = now()
     WHERE id = ${agentId} AND manager_employee_id IS DISTINCT FROM ${n1Id}`);
  // Les demandes de congé qui attendaient le N+1 d'avant passent au N+1 choisi.
  await faireSuivreLesDemandes(tx, agentId);

  const { rows: tete } = await tx.execute(sql`
    SELECT 1 FROM org_units WHERE manager_employee_id = ${agentId} AND deleted_at IS NULL LIMIT 1`);
  if (tete.length > 0) return;
  const unite = (await affectation(tx, n1Id))?.unite;
  if (!unite) return;
  const avant = await affectation(tx, agentId);
  if (avant?.unite) {
    const { rows: dedans } = await tx.execute(sql`
      ${perimetre(unite)}
      SELECT 1 FROM perimetre WHERE id = ${avant.unite} LIMIT 1`);
    if (dedans.length > 0) return;
  }

  if (!avant) {
    // Sans affectation, l'agent en reçoit une, sans poste : la fiche le complétera.
    await tx.execute(sql`
      INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
      VALUES (${uuidv7()}, ${tenantId}, ${agentId}, ${unite}, '', daterange(CURRENT_DATE, NULL))`);
  } else if (!avant.commencee) {
    await tx.execute(sql`UPDATE assignments SET org_unit_id = ${unite} WHERE id = ${avant.id}`);
  } else {
    const { rows: fin } = await tx.execute<{ fin: string | null }>(sql`
      UPDATE assignments a SET validity = daterange(lower(a.validity), CURRENT_DATE)
        FROM (SELECT upper(validity) AS fin FROM assignments WHERE id = ${avant.id}) x
       WHERE a.id = ${avant.id}
      RETURNING x.fin::text AS fin`);
    await tx.execute(sql`
      INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
      VALUES (${uuidv7()}, ${tenantId}, ${agentId}, ${unite}, ${avant.poste},
              daterange(CURRENT_DATE, ${fin[0]?.fin ?? null}::date))`);
  }
  // Les circuits de validation suivent la nouvelle place.
  await reconcilierLeCircuit(tx, tenantId);
}
