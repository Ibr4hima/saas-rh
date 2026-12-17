import {
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  NIVEAUX,
  type CleDeLEvaluationDuDirecteur,
  type Niveau,
  type NiveauxDuDirecteur,
  type ReponsesAuDirecteur,
} from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import type { EncryptionService } from '../../common/encryption.service';
import type { Tx } from '../../db/tenant-db';

/* ────────────────────────────────────────────────────────────────
   Les réponses à l'évaluation de la personne qui dirige la direction,
   anonymes (ADR-0328, ADR-0344).

   Pour la DCH, des comptes, pas des réponses : une réponse envoyée
   s'ajoute aux comptes de la personne évaluée, niveau par niveau et
   compétence par compétence, et se perd dans le total. Ces comptes sont
   chiffrés pour leur place : qui lit la base n'y voit ni les niveaux ni le
   nombre de réponses.

   Pour l'agent, sa réponse : le brouillon, puis la réponse envoyée, que
   l'agent relit dans son auto-évaluation. Elle se range sous une empreinte
   à clé de l'agent, que seule l'application sait recalculer, et se chiffre
   pour sa ligne, avec la personne évaluée. Aucune requête ne la cherche
   par un autre chemin que l'agent connecté.

   L'envoi marque la réponse et l'ajoute aux comptes dans la même
   transaction : elle compte une fois, ou pas du tout. Aucune des deux
   tables n'a de journal d'audit, ni d'heure.
   ──────────────────────────────────────────────────────────────── */

/** Les comptes d'une personne évaluée : ses réponses, et combien de chaque niveau par compétence. */
export interface ComptesDuDirecteur {
  reponses: number;
  niveaux: Record<CleDeLEvaluationDuDirecteur, Record<Niveau, number>>;
}

const aucunNiveau = (): Record<Niveau, number> => ({ A: 0, B: 0, C: 0, D: 0 });

export const comptesVides = (): ComptesDuDirecteur => ({
  reponses: 0,
  niveaux: Object.fromEntries(
    CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, aucunNiveau()]),
  ) as ComptesDuDirecteur['niveaux'],
});

/**
 * Le clair d'un chiffré, complété par des espaces à une taille fixe : sa
 * longueur ne dit ni combien de réponses comptent, ni combien de niveaux
 * sont choisis.
 */
const TAILLE_DU_CLAIR = 512;

/**
 * La forme des chiffrés : 2 depuis les cinq capacités managériales de la
 * grille (ADR-0346). Ceux de la forme 1, sur les sept compétences de
 * l'ADR-0344, ne se relisent plus : leurs niveaux ne disent plus rien.
 */
const FORME = 2;

function chiffrer(enc: EncryptionService, place: string, contenu: object): Buffer {
  const json = Buffer.from(JSON.stringify({ v: FORME, ...contenu }), 'utf8');
  const clair = Buffer.alloc(Math.ceil(json.length / TAILLE_DU_CLAIR) * TAILLE_DU_CLAIR, ' ');
  json.copy(clair);
  return enc.chiffrerOctets(clair, place, 'evaluation-des-directeurs');
}

const dechiffrer = (enc: EncryptionService, place: string, stocke: Buffer): unknown =>
  JSON.parse(enc.dechiffrerOctets(stocke, place, 'evaluation-des-directeurs').toString('utf8'));

// ──────────────────────────────────────────────── les comptes, pour la DCH

/**
 * Les comptes d'une personne évaluée ne se déchiffrent qu'à leur place :
 * l'organisation, l'année, la personne.
 */
export const placeDesComptes = (tenantId: string, annee: number, directeur: string) =>
  `${tenantId}:evaluation_des_directeurs_resultats:${annee}:${directeur}:comptes`;

export const chiffrerLesComptes = (enc: EncryptionService, place: string, c: ComptesDuDirecteur) =>
  chiffrer(enc, place, c);

export function dechiffrerLesComptes(
  enc: EncryptionService,
  place: string,
  stocke: Buffer,
): ComptesDuDirecteur {
  const lu = dechiffrer(enc, place, stocke) as ComptesDuDirecteur & { v?: number };
  // Des comptes de la forme 1 ne comptent plus : la première réponse de
  // la forme 2 repart de zéro, et les remplace (ADR-0346).
  if (lu.v !== FORME) return comptesVides();
  // Une compétence ajoutée après les premières réponses part de zéro.
  const niveaux = { ...comptesVides().niveaux, ...lu.niveaux };
  return { reponses: lu.reponses, niveaux };
}

/**
 * Les comptes de chaque personne évaluée dans l'année, pour la synthèse de
 * la DCH : chacun déchiffré à sa place, jamais rapproché d'un agent.
 */
export async function lireLesComptes(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
): Promise<Map<string, ComptesDuDirecteur>> {
  const { rows } = await tx.execute<{ directeur_employee_id: string; comptes: Buffer }>(sql`
    SELECT directeur_employee_id, comptes
      FROM evaluation_des_directeurs_resultats WHERE annee = ${annee}`);
  return new Map(
    rows.map((r) => [
      r.directeur_employee_id,
      dechiffrerLesComptes(
        enc,
        placeDesComptes(tenantId, annee, r.directeur_employee_id),
        r.comptes,
      ),
    ]),
  );
}

// ──────────────────────────────────────────────── la réponse, pour l'agent

/** L'agent, sous sa réponse de l'année : une empreinte à clé, jamais son identifiant. */
export const empreinteDeLAgent = (
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  employeeId: string,
) => enc.indexAveugle(employeeId, `evaluation-des-directeurs:reponse:${tenantId}:${annee}`);

/** La réponse d'un agent ne se déchiffre que sur sa ligne : l'organisation, l'année, l'empreinte. */
export const placeDeLaReponse = (tenantId: string, annee: number, empreinte: Buffer) =>
  `${tenantId}:evaluation_des_directeurs_reponses:${annee}:${empreinte.toString('hex')}:reponse`;

/** Sa réponse de l'année : la personne évaluée, les niveaux choisis, et si la réponse est partie. */
export interface MaReponse {
  directeur: string;
  niveaux: NiveauxDuDirecteur;
  envoyee: boolean;
  /**
   * La version de la réponse : l'empreinte de son chiffré, qui change à
   * chaque écriture (ADR-0403). Elle ne dit rien des niveaux.
   */
  version: string;
}

/** Des niveaux relus : seulement des compétences et des niveaux connus. */
function niveauxRelus(lus: unknown): NiveauxDuDirecteur {
  const niveaux: NiveauxDuDirecteur = {};
  if (!lus || typeof lus !== 'object') return niveaux;
  for (const cle of CLES_DE_L_EVALUATION_DU_DIRECTEUR) {
    const n = NIVEAUX.find((x) => x === (lus as Record<string, unknown>)[cle]);
    if (n) niveaux[cle] = n;
  }
  return niveaux;
}

/** Sa réponse de l'année, brouillon ou envoyée ; `null` tant que rien n'est choisi. */
export async function maReponse(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  moi: string,
): Promise<MaReponse | null> {
  const empreinte = empreinteDeLAgent(enc, tenantId, annee, moi);
  const { rows } = await tx.execute<{ reponse: Buffer; envoyee: boolean; version: string }>(sql`
    SELECT reponse, envoyee, md5(reponse) AS version FROM evaluation_des_directeurs_reponses
     WHERE annee = ${annee} AND empreinte = ${empreinte}`);
  const r = rows[0];
  if (!r) return null;
  const lue = dechiffrer(enc, placeDeLaReponse(tenantId, annee, empreinte), r.reponse) as {
    v?: number;
    directeur: string;
    niveaux: unknown;
  };
  // Une réponse de la forme 1 n'a plus de niveau à relire (ADR-0346).
  const niveaux = lue.v === FORME ? niveauxRelus(lue.niveaux) : {};
  return { directeur: lue.directeur, niveaux, envoyee: r.envoyee, version: r.version };
}

/**
 * Écrit sa réponse : le brouillon, ou la réponse qui part, et rend sa
 * nouvelle version. `null`, sans rien écrire, quand elle est déjà partie :
 * envoyée, elle ne change plus ; ou quand la page rappelle une version
 * (`attendue`) que la réponse n'a plus : un autre onglet l'a écrite
 * entre-temps (ADR-0403).
 */
async function ecrireMaReponse(
  tx: Tx,
  enc: EncryptionService,
  r: { tenantId: string; annee: number; moi: string; directeur: string; niveaux: object },
  envoyee: boolean,
  attendue: string | null,
): Promise<string | null> {
  const empreinte = empreinteDeLAgent(enc, r.tenantId, r.annee, r.moi);
  const chiffree = chiffrer(enc, placeDeLaReponse(r.tenantId, r.annee, empreinte), {
    directeur: r.directeur,
    niveaux: r.niveaux,
  });
  const condition =
    attendue === null
      ? sql`TRUE`
      : sql`md5(evaluation_des_directeurs_reponses.reponse) = ${attendue}`;
  const { rows } = await tx.execute<{ version: string }>(sql`
    INSERT INTO evaluation_des_directeurs_reponses (tenant_id, annee, empreinte, reponse, envoyee)
    VALUES (${r.tenantId}, ${r.annee}, ${empreinte}, ${chiffree}, ${envoyee})
    ON CONFLICT (tenant_id, annee, empreinte) DO UPDATE
       SET reponse = EXCLUDED.reponse, envoyee = EXCLUDED.envoyee
     WHERE evaluation_des_directeurs_reponses.envoyee = false AND ${condition}
    RETURNING md5(reponse) AS version`);
  return rows[0]?.version ?? null;
}

/**
 * Le brouillon de sa réponse, au fil des choix, et sa nouvelle version.
 * `null` quand elle est déjà partie, ou changée ailleurs depuis la version
 * que la page rappelle (ADR-0403).
 */
export const enregistrerMonBrouillon = (
  tx: Tx,
  enc: EncryptionService,
  r: {
    tenantId: string;
    annee: number;
    moi: string;
    directeur: string;
    niveaux: NiveauxDuDirecteur;
  },
  attendue: string | null = null,
): Promise<string | null> => ecrireMaReponse(tx, enc, r, false, attendue);

/**
 * Sa réponse, complète, qui part : elle se marque envoyée et s'ajoute aux
 * comptes de la personne évaluée. Faux, sans rien écrire, quand elle est
 * déjà partie cette année, ou changée ailleurs depuis la version que la
 * page rappelle (ADR-0403).
 */
export async function envoyerLaReponse(
  tx: Tx,
  enc: EncryptionService,
  r: {
    tenantId: string;
    annee: number;
    moi: string;
    directeur: string;
    reponses: ReponsesAuDirecteur;
  },
  attendue: string | null = null,
): Promise<boolean> {
  const partie = await ecrireMaReponse(
    tx,
    enc,
    { ...r, niveaux: r.reponses.niveaux },
    true,
    attendue,
  );
  if (partie === null) return false;

  // La première réponse trouve les comptes à zéro ; deux réponses sur la
  // même personne s'ajoutent l'une après l'autre, la ligne verrouillée.
  const place = placeDesComptes(r.tenantId, r.annee, r.directeur);
  await tx.execute(sql`
    INSERT INTO evaluation_des_directeurs_resultats
           (tenant_id, annee, directeur_employee_id, comptes)
    VALUES (${r.tenantId}, ${r.annee}, ${r.directeur},
            ${chiffrerLesComptes(enc, place, comptesVides())})
    ON CONFLICT DO NOTHING`);
  const { rows } = await tx.execute<{ comptes: Buffer }>(sql`
    SELECT comptes FROM evaluation_des_directeurs_resultats
     WHERE annee = ${r.annee} AND directeur_employee_id = ${r.directeur}
       FOR UPDATE`);
  const comptes = dechiffrerLesComptes(enc, place, rows[0]!.comptes);
  comptes.reponses += 1;
  for (const cle of CLES_DE_L_EVALUATION_DU_DIRECTEUR) {
    comptes.niveaux[cle][r.reponses.niveaux[cle]] += 1;
  }
  await tx.execute(sql`
    UPDATE evaluation_des_directeurs_resultats
       SET comptes = ${chiffrerLesComptes(enc, place, comptes)}
     WHERE annee = ${r.annee} AND directeur_employee_id = ${r.directeur}`);
  return true;
}
