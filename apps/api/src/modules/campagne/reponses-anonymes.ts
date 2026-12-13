import {
  CLES_DE_L_EVALUATION_DES_N1,
  type CleDeLEvaluationDesN1,
  type Niveau,
  type ReponsesAuN1,
} from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import type { EncryptionService } from '../../common/encryption.service';
import type { Tx } from '../../db/tenant-db';

/* ────────────────────────────────────────────────────────────────
   Les réponses à l'évaluation des N+1, anonymes (ADR-0326, ADR-0328).

   Une réponse ne s'écrit nulle part telle quelle : elle s'ajoute aux
   comptes de son N+1, niveau par niveau et compétence par compétence. Ces
   comptes sont chiffrés pour leur place : qui lit la base n'y voit ni les
   niveaux ni le nombre de réponses.

   Qui a répondu se note à part, pour ne pas répondre deux fois : par une
   empreinte à clé de l'agent, que seule l'application sait recalculer.
   L'empreinte ne dit rien du N+1 évalué ni de la réponse.

   Les deux s'écrivent dans la même transaction : une réponse compte une
   fois, ou pas du tout. Aucune des deux tables n'a de journal d'audit.
   ──────────────────────────────────────────────────────────────── */

/** Les comptes d'un N+1 : ses réponses, et combien de chaque niveau par compétence. */
export interface ComptesDuN1 {
  reponses: number;
  niveaux: Record<CleDeLEvaluationDesN1, Record<Niveau, number>>;
}

const aucunNiveau = (): Record<Niveau, number> => ({ A: 0, B: 0, C: 0, D: 0 });

export const comptesVides = (): ComptesDuN1 => ({
  reponses: 0,
  niveaux: Object.fromEntries(
    CLES_DE_L_EVALUATION_DES_N1.map((cle) => [cle, aucunNiveau()]),
  ) as ComptesDuN1['niveaux'],
});

/** Les comptes d'un N+1 ne se déchiffrent qu'à leur place : l'organisation, l'année, le N+1. */
export const placeDesComptes = (tenantId: string, annee: number, n1: string) =>
  `${tenantId}:evaluation_des_n1_resultats:${annee}:${n1}:comptes`;

/**
 * Le clair des comptes, complété par des espaces à une taille fixe : la
 * longueur du chiffré ne dit pas combien de réponses il compte.
 */
const TAILLE_DU_CLAIR = 512;

export function chiffrerLesComptes(
  enc: EncryptionService,
  place: string,
  comptes: ComptesDuN1,
): Buffer {
  const json = Buffer.from(JSON.stringify({ v: 1, ...comptes }), 'utf8');
  const clair = Buffer.alloc(Math.ceil(json.length / TAILLE_DU_CLAIR) * TAILLE_DU_CLAIR, ' ');
  json.copy(clair);
  return enc.chiffrerOctets(clair, place, 'evaluation-des-n1');
}

export function dechiffrerLesComptes(
  enc: EncryptionService,
  place: string,
  stocke: Buffer,
): ComptesDuN1 {
  const lu = JSON.parse(
    enc.dechiffrerOctets(stocke, place, 'evaluation-des-n1').toString('utf8'),
  ) as ComptesDuN1;
  // Une compétence ajoutée à la grille après les premières réponses part de zéro.
  const niveaux = { ...comptesVides().niveaux, ...lu.niveaux };
  return { reponses: lu.reponses, niveaux };
}

/** L'agent, dans les participations de l'année : une empreinte à clé, jamais son identifiant. */
export const empreinteDeLaParticipation = (
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  employeeId: string,
) => enc.indexAveugle(employeeId, `evaluation-des-n1:participation:${tenantId}:${annee}`);

/** Vrai quand l'agent a déjà évalué son N+1 cette année. */
export async function aDejaRepondu(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  moi: string,
): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM evaluation_des_n1_participations
     WHERE annee = ${annee}
       AND empreinte = ${empreinteDeLaParticipation(enc, tenantId, annee, moi)}`);
  return rows.length > 0;
}

/**
 * L'évaluation d'un agent, ajoutée aux comptes de son N+1. Faux, sans rien
 * écrire, si l'agent a déjà répondu cette année.
 */
export async function ajouterLaReponse(
  tx: Tx,
  enc: EncryptionService,
  r: { tenantId: string; annee: number; moi: string; n1: string; reponses: ReponsesAuN1 },
): Promise<boolean> {
  const participation = await tx.execute(sql`
    INSERT INTO evaluation_des_n1_participations (tenant_id, annee, empreinte)
    VALUES (${r.tenantId}, ${r.annee},
            ${empreinteDeLaParticipation(enc, r.tenantId, r.annee, r.moi)})
    ON CONFLICT DO NOTHING
    RETURNING 1`);
  if (participation.rows.length === 0) return false;

  // La première réponse d'un N+1 trouve ses comptes à zéro ; deux réponses
  // au même N+1 s'ajoutent l'une après l'autre, la ligne verrouillée.
  const place = placeDesComptes(r.tenantId, r.annee, r.n1);
  await tx.execute(sql`
    INSERT INTO evaluation_des_n1_resultats (tenant_id, annee, n1_employee_id, comptes)
    VALUES (${r.tenantId}, ${r.annee}, ${r.n1}, ${chiffrerLesComptes(enc, place, comptesVides())})
    ON CONFLICT DO NOTHING`);
  const { rows } = await tx.execute<{ comptes: Buffer }>(sql`
    SELECT comptes FROM evaluation_des_n1_resultats
     WHERE annee = ${r.annee} AND n1_employee_id = ${r.n1}
       FOR UPDATE`);
  const comptes = dechiffrerLesComptes(enc, place, rows[0]!.comptes);
  comptes.reponses += 1;
  for (const cle of CLES_DE_L_EVALUATION_DES_N1) {
    comptes.niveaux[cle][r.reponses.niveaux[cle]] += 1;
  }
  await tx.execute(sql`
    UPDATE evaluation_des_n1_resultats
       SET comptes = ${chiffrerLesComptes(enc, place, comptes)}
     WHERE annee = ${r.annee} AND n1_employee_id = ${r.n1}`);
  return true;
}

/**
 * Les comptes de chaque N+1 évalué dans l'année, pour la synthèse de la
 * DCH : chacun déchiffré à sa place, jamais rapproché d'un agent.
 */
export async function lireLesComptes(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
): Promise<Map<string, ComptesDuN1>> {
  const { rows } = await tx.execute<{ n1_employee_id: string; comptes: Buffer }>(sql`
    SELECT n1_employee_id, comptes FROM evaluation_des_n1_resultats WHERE annee = ${annee}`);
  return new Map(
    rows.map((r) => [
      r.n1_employee_id,
      dechiffrerLesComptes(enc, placeDesComptes(tenantId, annee, r.n1_employee_id), r.comptes),
    ]),
  );
}
