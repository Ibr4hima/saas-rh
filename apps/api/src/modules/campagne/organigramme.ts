import { sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type {
  OrgUnitType,
  PlacementSousLeN1,
  RaisonDeRester,
  UniteDeLAgent,
} from '@teranga/contracts';
import { problem } from '../../common/problem';
import type { Tx } from '../../db/tenant-db';
import { verrouillerLaChaine } from '../people/chaine';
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

/** Une unité de l'organigramme, pour décider de la place d'un agent sous son N+1. */
interface UniteDuPlan {
  id: string;
  parent: string | null;
  nom: string;
  type: OrgUnitType;
  sigle: string | null;
  /** Qui dirige ses agents : son responsable, sinon qui en assure l'intérim (ADR-0362). */
  tete: string | null;
}

/** L'organigramme du jour : les unités, et l'unité que dirige chaque responsable en titre. */
export interface PlanDesUnites {
  unites: Map<string, UniteDuPlan>;
  dirigees: Map<string, string>;
}

export async function lireLePlan(tx: Tx): Promise<PlanDesUnites> {
  const { rows } = await tx.execute<{
    id: string;
    parent_id: string | null;
    name: string;
    unit_type: OrgUnitType;
    short_name: string | null;
    manager_employee_id: string | null;
    interim_employee_id: string | null;
  }>(sql`
    SELECT id, parent_id, name, unit_type, short_name, manager_employee_id, interim_employee_id
      FROM org_units WHERE deleted_at IS NULL`);
  return {
    unites: new Map(
      rows.map((r) => [
        r.id,
        {
          id: r.id,
          parent: r.parent_id,
          nom: r.name,
          type: r.unit_type,
          sigle: r.short_name,
          tete: r.manager_employee_id ?? r.interim_employee_id,
        },
      ]),
    ),
    dirigees: new Map(
      rows.filter((r) => r.manager_employee_id).map((r) => [r.manager_employee_id!, r.id]),
    ),
  };
}

const vue = (u: UniteDuPlan): UniteDeLAgent => ({ nom: u.nom, type: u.type, sigle: u.sigle });

/** Une unité du plan, telle que « Qui évalue qui » la nomme. */
export function uniteDuPlan(plan: PlanDesUnites, id: string | null): UniteDeLAgent | null {
  const u = id ? plan.unites.get(id) : undefined;
  return u ? vue(u) : null;
}

/**
 * Qui dirige d'office les agents d'une unité : sa tête, sinon la tête de la
 * première unité au-dessus qui en a une (ADR-0034).
 */
function teteDOffice(plan: PlanDesUnites, depart: UniteDuPlan): string | null {
  const vues = new Set<string>();
  for (let u: UniteDuPlan | undefined = depart; u && !vues.has(u.id);) {
    vues.add(u.id);
    if (u.tete) return u.tete;
    u = u.parent ? plan.unites.get(u.parent) : undefined;
  }
  return null;
}

/**
 * Ce que « Définir comme N+1 » fait de l'unité de l'agent (ADR-0364).
 * L'agent rejoint l'unité de son N+1 : sa direction, son département, son
 * service ou son projet. L'agent garde la sienne dans quatre cas : à la
 * tête d'une unité, que l'agent continue de diriger ; déjà dans l'unité du
 * N+1 ; dans une unité qui relève déjà d'office de ce N+1 (un service sans
 * chef du département de son N+1) ; sous un N+1 sans unité.
 */
export function placementSousLeN1(
  plan: PlanDesUnites,
  p: { agentId: string; uniteDeLAgent: string | null; n1Id: string; uniteDuN1: string | null },
): PlacementSousLeN1 & { vers: string | null } {
  const mienne = p.uniteDeLAgent ? (plan.unites.get(p.uniteDeLAgent) ?? null) : null;
  const sienne = p.uniteDuN1 ? (plan.unites.get(p.uniteDuN1) ?? null) : null;
  const reste = (raison: RaisonDeRester, unite: UniteDuPlan | null = mienne) => ({
    rejoint: null,
    reste: raison,
    unite: unite ? vue(unite) : null,
    vers: null,
  });
  const dirigee = plan.dirigees.get(p.agentId);
  if (dirigee) return reste('tete', plan.unites.get(dirigee) ?? mienne);
  if (!sienne) return reste('sans_unite');
  if (mienne?.id === sienne.id) return reste('meme_unite');
  if (mienne && teteDOffice(plan, mienne) === p.n1Id) return reste('releve');
  return { rejoint: vue(sienne), reste: null, unite: mienne ? vue(mienne) : null, vers: sienne.id };
}

/** Ce que « Définir comme N+1 » ferait de l'unité de l'agent, sous ce N+1 : rien ne s'écrit. */
export async function placementPrevu(
  tx: Tx,
  agentId: string,
  n1Id: string,
): Promise<PlacementSousLeN1> {
  const plan = await lireLePlan(tx);
  const r = placementSousLeN1(plan, {
    agentId,
    uniteDeLAgent: (await affectation(tx, agentId))?.unite ?? null,
    n1Id,
    uniteDuN1: (await affectation(tx, n1Id))?.unite ?? null,
  });
  return { rejoint: r.rejoint, reste: r.reste, unite: r.unite };
}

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
 * Le N+1 change toujours. L'agent rejoint ensuite l'unité de son N+1, sauf
 * dans les cas de `placementSousLeN1` (ADR-0364) : la tête d'une unité y
 * reste, comme l'agent déjà dans l'unité de son N+1 ou dans une unité qui
 * relève d'office de ce N+1 ; un N+1 sans unité ne déplace personne.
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

  const avant = await affectation(tx, agentId);
  const { vers: unite } = placementSousLeN1(await lireLePlan(tx), {
    agentId,
    uniteDeLAgent: avant?.unite ?? null,
    n1Id,
    uniteDuN1: (await affectation(tx, n1Id))?.unite ?? null,
  });
  if (!unite) return;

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
