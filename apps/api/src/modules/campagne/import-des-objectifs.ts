import {
  comparable,
  intituleComparable,
  LONGUEURS_DE_LA_FICHE,
  MAXIMUMS_DE_LA_FICHE,
  type AgentDUneLigneDObjectifs,
  type AvancementDeLaFiche,
  type ChangementsDesObjectifs,
  type CorrectionDUnObjectif,
  type ImportDesObjectifs,
  type LigneDImportDesObjectifs,
  type ObjectifEvalue,
  type SuiteDeLImport,
} from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { problem } from '../../common/problem';
import {
  lirePremiereFeuille,
  XlsxIllisible,
  type CelluleXlsx,
  type FeuilleXlsx,
} from '../../common/xlsx';
import type { Tx } from '../../db/tenant-db';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import { annoncerLEtape, retirerLesAnnonces } from './courriels';
import { dansLaCampagne, nonEvalue } from './evaluable';
import { avancementDeLaFiche } from './remise-a-zero';

/* ────────────────────────────────────────────────────────────────
   L'import des objectifs de l'année (ADR-0389), depuis un classeur de
   la DCH : une ligne par agent. « Évalué », « Matricule de l'évalué »,
   « Fonction de l'évalué » et « Email de l'évalué » relient la ligne à
   un agent de la campagne ; « Objectif 1 », « Objectif 2 »… deviennent
   les objectifs de sa fiche de l'année. Les autres colonnes sont
   ignorées.

   La ligne se relie d'abord par le matricule, puis par l'email, puis par
   le nom, que la fonction départage. Un matricule ou un email qui
   désigne un agent dont le nom n'est pas celui de la ligne ne relie rien :
   mieux vaut une ligne à corriger que des objectifs sur la fiche d'une
   autre personne.

   Un nouvel import compare chaque fiche objectif par objectif (ADR-0441).
   Un intitulé que la fiche porte déjà, où qu'il soit, reste le même
   objectif : son identifiant, et les notes déjà données le suivent. Un
   intitulé très proche d'un ancien est une simple correction, qui garde
   les notes, sauf si l'administration la décoche. Un nouvel intitulé est
   à noter ; un intitulé qui disparaît part avec ses notes. Sans objectif
   ajouté ni retiré, la fiche ne change pas, où qu'elle en soit.

   Un objectif ajouté sur une fiche dont l'auto-évaluation est transmise la
   rend à l'agent, toutes ses réponses gardées : l'agent note les nouveaux
   objectifs, puis la fiche refait son parcours, où chaque personne
   retrouve ce qu'elle avait écrit. Des objectifs retirés seulement ne
   demandent rien à personne : la fiche reste où elle en est.
   ──────────────────────────────────────────────────────────────── */

/**
 * Les lignes d'agents qu'un classeur peut porter. Bien au-delà d'un effectif
 * réel : un fichier plus long se découpe, chaque partie s'importe à part, et
 * l'aperçu reste lisible (ADR-0391).
 */
export const MAX_LIGNES_D_OBJECTIFS = 5_000;

/**
 * Ce que l'aperçu renvoie d'un nom, d'un matricule ou d'un email lu dans le
 * fichier : de quoi reconnaître la ligne, pas une cellule entière.
 */
const REPERE_EN_APERCU = 200;

/** Un texte coupé à `max` caractères, sans couper un emoji en deux. */
function tronque(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const c = texte.charCodeAt(max - 1);
  return `${texte.slice(0, c >= 0xd800 && c <= 0xdbff ? max - 1 : max)}…`;
}

/** Un intitulé tel qu'il se compare : sans casse ni accents, la ponctuation en espaces. */
const cle = (texte: string): string =>
  comparable(texte)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Les colonnes qui relient une ligne à un agent, sous les intitulés qu'on leur connaît. */
const COLONNES_QUI_RELIENT = {
  evalue: [
    'evalue',
    'nom de l evalue',
    'agent',
    'nom de l agent',
    'nom et prenom',
    'prenom et nom',
    'prenom nom',
    'nom prenom',
    'nom complet',
    'collaborateur',
  ],
  matricule: ['matricule de l evalue', 'matricule', 'matricule de l agent'],
  fonction: [
    'fonction de l evalue',
    'fonction',
    'poste',
    'fonction de l agent',
    'poste de l evalue',
  ],
  email: [
    'email de l evalue',
    'email',
    'e mail',
    'adresse email',
    'adresse e mail',
    'email professionnel',
    'courriel',
    'email de l agent',
  ],
} as const;

type Reliante = keyof typeof COLONNES_QUI_RELIENT;

/** « Objectif 1 », « Objectif n°2 », « OBJECTIF 3 ». */
const OBJECTIF = /^objectif(?: n| no| numero)? ?(\d{1,2})$/;

/** Les colonnes d'une ligne d'intitulés : celles qui relient, et celles des objectifs. */
interface Colonnes {
  reliantes: Partial<Record<Reliante, number>>;
  /** Les colonnes des objectifs, dans l'ordre de leur numéro. */
  objectifs: number[];
}

function colonnesDe(entetes: readonly CelluleXlsx[]): Colonnes {
  const reliantes: Partial<Record<Reliante, number>> = {};
  const objectifs: { numero: number; colonne: number }[] = [];
  entetes.forEach((cellule, colonne) => {
    const c = cle(texteDe(cellule));
    if (!c) return;
    const o = OBJECTIF.exec(c);
    if (o) {
      objectifs.push({ numero: Number(o[1]), colonne });
      return;
    }
    for (const [role, noms] of Object.entries(COLONNES_QUI_RELIENT) as [
      Reliante,
      readonly string[],
    ][]) {
      if (reliantes[role] === undefined && noms.includes(c)) reliantes[role] = colonne;
    }
  });
  objectifs.sort((a, b) => a.numero - b.numero || a.colonne - b.colonne);
  return { reliantes, objectifs: objectifs.map((o) => o.colonne) };
}

/** Le texte d'une cellule, ses blancs resserrés. */
function texteDe(c: CelluleXlsx | undefined): string {
  if (c === null || c === undefined) return '';
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).replace(/\s+/g, ' ').trim();
}

/** Un objectif tel que la cellule le donne : ses lignes gardées, chacune sans blancs en trop. */
function objectifDe(c: CelluleXlsx | undefined): string {
  if (c === null || c === undefined) return '';
  return String(c)
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Un matricule tel qu'il se compare ; un matricule de chiffres, sans les zéros qu'Excel retire. */
const matriculeCle = (m: string): string[] => {
  const brut = m.trim().toUpperCase();
  return /^\d+$/.test(brut) ? [brut, brut.replace(/^0+(?=\d)/, '')] : [brut];
};

interface AgentDeLaCampagne extends AgentDUneLigneDObjectifs {
  email: string | null;
  nonEvalue: boolean;
  avancement: AvancementDeLaFiche | null;
  objectifsDeLaFiche: ObjectifEvalue[];
  /** Les objectifs à noter d'une auto-évaluation déjà rendue par une correction (ADR-0441). */
  objectifsANoter: string[] | null;
}

/** Les agents de la campagne, avec leur fiche de l'année. */
async function agentsDeLaCampagne(tx: Tx, annee: number): Promise<AgentDeLaCampagne[]> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    email: string | null;
    poste: string | null;
    non_evalue: boolean;
    avancement: AvancementDeLaFiche | null;
    objectifs: ObjectifEvalue[] | null;
    objectifs_a_noter: unknown;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           e.work_email AS email, a.position_title AS poste,
           ${nonEvalue(sql`e`, annee)} AS non_evalue,
           ${sql.raw(avancementDeLaFiche('f'))} AS avancement,
           f.objectifs, f.objectifs_a_noter
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE ${dansLaCampagne(sql`e`)}`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    email: r.email,
    nonEvalue: r.non_evalue,
    avancement: r.avancement,
    objectifsDeLaFiche: Array.isArray(r.objectifs) ? r.objectifs : [],
    objectifsANoter: Array.isArray(r.objectifs_a_noter)
      ? r.objectifs_a_noter.filter((id): id is string => typeof id === 'string')
      : null,
  }));
}

/** Ce qui relie une ligne : un index des agents, par matricule, par email, par nom. */
function annuaire(agents: readonly AgentDeLaCampagne[]) {
  const parMatricule = new Map<string, AgentDeLaCampagne[]>();
  const parEmail = new Map<string, AgentDeLaCampagne[]>();
  const parNom = new Map<string, AgentDeLaCampagne[]>();
  const ranger = (index: Map<string, AgentDeLaCampagne[]>, k: string, a: AgentDeLaCampagne) => {
    if (!k) return;
    const deja = index.get(k) ?? [];
    if (!deja.includes(a)) index.set(k, [...deja, a]);
  };
  for (const a of agents) {
    for (const k of matriculeCle(a.matricule)) ranger(parMatricule, k, a);
    if (a.email) {
      const email = a.email.trim().toLowerCase();
      ranger(parEmail, email, a);
      ranger(parEmail, email.split('@')[0] ?? '', a);
    }
    ranger(parNom, cle(`${a.prenom} ${a.nom}`), a);
    ranger(parNom, cle(`${a.nom} ${a.prenom}`), a);
  }
  const seul = (liste: AgentDeLaCampagne[] | undefined) =>
    liste && liste.length === 1 ? liste[0]! : null;
  return {
    matricule: (m: string) => {
      for (const k of matriculeCle(m)) {
        const a = seul(parMatricule.get(k));
        if (a) return a;
      }
      return null;
    },
    email: (e: string) => seul(parEmail.get(e.trim().toLowerCase())),
    nom: (n: string) => parNom.get(cle(n)) ?? [],
  };
}

/** Le nom de famille de l'agent se lit dans ce que la ligne écrit de la personne. */
const nomPresent = (evalue: string, a: AgentDeLaCampagne): boolean => {
  const mots = new Set(cle(evalue).split(' '));
  return cle(a.nom)
    .split(' ')
    .every((m) => mots.has(m));
};

/**
 * La proximité de deux intitulés au-delà de laquelle l'un corrige l'autre
 * (ADR-0441) : une faute de frappe, un mot de plus ou de moins sur un long
 * intitulé. En deçà, ce sont deux objectifs.
 */
export const SEUIL_DE_CORRECTION = 0.9;

/**
 * La distance d'édition de deux textes, quand elle ne dépasse pas `borne` ;
 * sinon `borne + 1`. Seule la bande des écarts permis se calcule, et le
 * calcul s'arrête dès qu'elle est dépassée : deux longs intitulés très
 * différents ne coûtent presque rien.
 */
export function distanceBornee(a: string, b: string, borne: number): number {
  const n = a.length;
  const m = b.length;
  const trop = borne + 1;
  if (Math.abs(n - m) > borne) return trop;
  let avant = Array.from({ length: m + 1 }, (_, j) => (j <= borne ? j : trop));
  let ligne = new Array<number>(m + 1).fill(trop);
  for (let i = 1; i <= n; i++) {
    const de = Math.max(1, i - borne);
    const jusqua = Math.min(m, i + borne);
    ligne[de - 1] = de === 1 && i <= borne ? i : trop;
    let mini = ligne[de - 1]!;
    for (let j = de; j <= jusqua; j++) {
      const v = Math.min(
        avant[j - 1]! + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1),
        avant[j]! + 1,
        ligne[j - 1]! + 1,
        trop,
      );
      ligne[j] = v;
      if (v < mini) mini = v;
    }
    if (jusqua < m) ligne[jusqua + 1] = trop;
    if (mini > borne) return trop;
    [avant, ligne] = [ligne, avant];
  }
  return Math.min(avant[m]!, trop);
}

/** Vrai quand l'intitulé `b` corrige l'intitulé `a`, comparés sans casse, accents ni ponctuation. */
export function corrige(a: string, b: string): boolean {
  const x = cle(a);
  const y = cle(b);
  const long = Math.max(x.length, y.length);
  if (long === 0) return false;
  const borne = Math.floor((1 - SEUIL_DE_CORRECTION) * long);
  return distanceBornee(x, y, borne) <= borne;
}

/**
 * Ce que chaque objectif de la ligne continue sur la fiche : le même
 * intitulé d'abord, où qu'il soit ; puis, parmi les autres, un intitulé
 * très proche, une correction. Rien : un nouvel objectif. Les objectifs de
 * la fiche que rien ne continue sont retirés.
 */
function apparier(
  anciens: readonly ObjectifEvalue[],
  nouveaux: readonly string[],
): {
  paires: ({ ancien: ObjectifEvalue; proche: boolean } | null)[];
  perdus: ObjectifEvalue[];
} {
  const libres = new Set(anciens.map((_, k) => k));
  const paires: ({ ancien: ObjectifEvalue; proche: boolean } | null)[] = nouveaux.map(() => null);
  nouveaux.forEach((intitule, i) => {
    const c = intituleComparable(intitule);
    const k = anciens.findIndex((o, k) => libres.has(k) && intituleComparable(o.intitule) === c);
    if (k < 0) return;
    libres.delete(k);
    paires[i] = { ancien: anciens[k]!, proche: false };
  });
  // Chaque intitulé corrige au plus un ancien, dans l'ordre de la ligne.
  nouveaux.forEach((intitule, i) => {
    if (paires[i]) return;
    const k = [...libres].find((k) => corrige(anciens[k]!.intitule, intitule));
    if (k === undefined) return;
    libres.delete(k);
    paires[i] = { ancien: anciens[k]!, proche: true };
  });
  return { paires, perdus: anciens.filter((_, k) => libres.has(k)) };
}

/** Ce qu'une ligne à importer fait de la fiche : ses objectifs, et ce qui change. */
interface Pose {
  surLaFiche: ObjectifEvalue[];
  /** Les identifiants des objectifs retirés, avec leurs notes. */
  retires: string[];
  /** Les identifiants des objectifs nouveaux, à noter. */
  ajoutes: string[];
  changements: ChangementsDesObjectifs;
}

/**
 * Les objectifs de la ligne, sur la fiche : chacun avec l'identifiant de
 * l'objectif qu'il continue, ou un nouveau. Une correction décochée
 * (`separes`, le rang dans la ligne à partir de 1) devient un nouvel
 * objectif, et l'ancien part.
 */
function poser(
  anciens: readonly ObjectifEvalue[],
  nouveaux: readonly string[],
  separes: ReadonlySet<number>,
): Pose {
  const { paires, perdus } = apparier(anciens, nouveaux);
  const corrections: CorrectionDUnObjectif[] = [];
  const quittent = new Set(perdus.map((o) => o.id));
  const surLaFiche = nouveaux.map((intitule, i): ObjectifEvalue => {
    const p = paires[i];
    if (p?.proche) {
      const gardeLesNotes = !separes.has(i + 1);
      corrections.push({ rang: i + 1, avant: p.ancien.intitule, apres: intitule, gardeLesNotes });
      if (!gardeLesNotes) {
        quittent.add(p.ancien.id);
        return { id: uuidv7(), intitule, echeance: null };
      }
    }
    return p
      ? { id: p.ancien.id, intitule, echeance: p.ancien.echeance ?? null }
      : { id: uuidv7(), intitule, echeance: null };
  });
  const gardes = new Set(anciens.map((o) => o.id));
  const ajoutes = surLaFiche.filter((o) => !gardes.has(o.id));
  const retires = anciens.filter((o) => quittent.has(o.id));
  return {
    surLaFiche,
    retires: retires.map((o) => o.id),
    ajoutes: ajoutes.map((o) => o.id),
    changements: {
      ajoutes: ajoutes.map((o) => tronque(o.intitule, LONGUEURS_DE_LA_FICHE.intitule)),
      retires: retires.map((o) => o.intitule),
      corrections,
    },
  };
}

/** Une fiche sans objectif ajouté, retiré ni corrigé ne change pas, même dans un autre ordre. */
const sansChangement = (c: ChangementsDesObjectifs) =>
  c.ajoutes.length === 0 && c.retires.length === 0 && c.corrections.length === 0;

/**
 * Ce que l'import fait de la fiche, selon où elle en est : rien de commencé,
 * l'auto-évaluation en cours, transmise, ou le N+1 déjà au travail.
 */
function suiteDe(avancement: AvancementDeLaFiche | null, ajout: boolean): SuiteDeLImport {
  if (avancement === null) return 'pose';
  if (avancement === 'auto_commencee') return 'brouillon';
  if (!ajout) return 'en_place';
  return avancement === 'auto_transmise' ? 'auto_rendue' : 'fiche_rouverte';
}

/** Où en était la fiche que l'import rouvre. */
const OU_EN_EST: Partial<Record<AvancementDeLaFiche, string>> = {
  evaluation_commencee: 'Le N+1 a commencé l’évaluation.',
  transmise_a_l_agent: 'L’évaluation est transmise à l’agent.',
  validee: 'L’évaluation est validée par l’agent.',
  transmise_a_la_dch: 'La fiche est transmise à la DCH.',
};

/** Ce qu'il faut savoir avant de poser les objectifs sur une fiche déjà commencée. */
function ceQuiSePasse(
  a: AgentDeLaCampagne,
  suite: SuiteDeLImport,
  c: ChangementsDesObjectifs,
): string | null {
  const n = c.ajoutes.length;
  const nouveaux = n > 1 ? `les ${n} nouveaux objectifs` : 'le nouvel objectif';
  switch (suite) {
    case 'pose':
      return null;
    case 'brouillon':
      return n > 0
        ? `L’auto-évaluation est en cours : ${nouveaux} ${n > 1 ? 's’y ajoutent' : 's’y ajoute'}, à noter.`
        : 'L’auto-évaluation est en cours : elle suit les objectifs du classeur.';
    case 'auto_rendue':
      return `L’auto-évaluation déjà transmise revient à l’agent, toutes ses réponses gardées : ${nouveaux} à noter, puis une nouvelle transmission au N+1.`;
    case 'fiche_rouverte':
      return [
        a.avancement ? OU_EN_EST[a.avancement] : undefined,
        `La fiche revient à l’agent pour ${nouveaux}, puis refait son parcours jusqu’à la DCH, tout le reste gardé : le N+1 note à son tour ${n > 1 ? 'les nouveaux objectifs' : 'le nouvel objectif'}.`,
      ]
        .filter(Boolean)
        .join(' ');
    case 'en_place':
      // Une simple correction garde ses notes : la moyenne ne change pas.
      if (c.retires.length === 0) {
        return c.corrections.length > 1
          ? 'Intitulés corrigés, leurs notes gardées : la fiche reste où elle en est.'
          : 'Intitulé corrigé, ses notes gardées : la fiche reste où elle en est.';
      }
      return 'Rien d’ajouté : la fiche reste où elle en est, et ses moyennes suivent les objectifs du classeur.';
  }
}

/** Entre guillemets, espaces insécables : « » ne se retrouve jamais seul en début de ligne. */
const cite = (texte: string) => `«\u00a0${texte}\u00a0»`;

/** Ce que la ligne donne pour trouver l'agent : « ce matricule, cet email ni ce nom ». */
function ceQueDitLaLigne(l: {
  evalue: string | null;
  matricule: string | null;
  email: string | null;
}) {
  const reperes = [
    l.matricule ? 'ce matricule' : null,
    l.email ? 'cet email' : null,
    l.evalue ? 'ce nom' : null,
  ].filter((x): x is string => x !== null);
  if (reperes.length === 1) return reperes[0]!;
  return `${reperes.slice(0, -1).join(', ')} ni ${reperes[reperes.length - 1]}`;
}

/**
 * Les corrections que l'administration décoche, du paramètre `separes` :
 * « 12-2,15-1 », la ligne du classeur puis le rang de l'objectif dans la
 * ligne. Par ligne, les rangs. Un paramètre mal formé est refusé : mieux
 * vaut une erreur qu'une correction gardée par mégarde.
 */
export function lireLesSepares(texte: string | undefined): Map<number, Set<number>> {
  const separes = new Map<number, Set<number>>();
  if (texte === undefined || texte === '') return separes;
  const paires = texte.split(',');
  if (paires.length > MAX_LIGNES_D_OBJECTIFS || !paires.every((p) => /^\d{1,5}-\d{1,2}$/.test(p))) {
    problem(
      400,
      'import.separes_invalide',
      'Paramètre « separes » invalide : ligne-rang, séparés par des virgules',
    );
  }
  for (const p of paires) {
    const [ligne, rang] = p.split('-').map(Number) as [number, number];
    separes.set(ligne, (separes.get(ligne) ?? new Set()).add(rang));
  }
  return separes;
}

/** Les identifiants, en `text[]` : du JSON, jamais un littéral de tableau assemblé à la main. */
const identifiants = (ids: readonly string[]) =>
  sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;

/** La saisie `colonne`, sans les notes des objectifs `retires`. */
const sansLesNotes = (colonne: 'auto' | 'evaluation', retires: readonly string[]) =>
  sql`CASE WHEN jsonb_typeof(f.${sql.raw(colonne)} -> 'objectifs') = 'object'
           THEN jsonb_set(f.${sql.raw(colonne)}, '{objectifs}',
                          (f.${sql.raw(colonne)} -> 'objectifs') - ${identifiants(retires)})
           ELSE f.${sql.raw(colonne)} END`;

/**
 * Les dates du parcours que la fiche rendue quitte, pour l'historique du
 * suivi (ADR-0441), sous les noms des faits du parcours. Les dates déjà
 * gardées par une correction précédente restent : la plus ancienne de
 * chaque étape.
 */
const AVANT_LA_CORRECTION = sql`jsonb_strip_nulls(jsonb_build_object(
    'autoTransmiseLe', f.auto_transmise_le::date::text,
    'evaluationTransmiseLe', f.evaluation_transmise_le::date::text,
    'valideeLe', f.validee_le::date::text,
    'commentairesDuN2Le', f.commentaires_n2_transmis_le::date::text,
    'transmiseALaDCHLe', f.transmise_dch_le::date::text))`;

/**
 * Pose les objectifs d'une ligne sur la fiche, et ce qui s'ensuit (ADR-0441),
 * à la condition qu'elle n'ait pas bougé depuis sa lecture : le même
 * avancement, les mêmes objectifs. L'identifiant de la fiche ; `null` si
 * elle a bougé.
 *
 * Rendue à l'agent, la fiche perd ses transmissions et ses validations,
 * jamais ce qui est écrit : l'auto-évaluation, l'évaluation du N+1 et
 * la partie réservée, ses choix d'envoi au N+2, les commentaires de l'agent
 * et ceux du N+2, la reprise au N+2. La première transmission de
 * l'auto-évaluation reste (ADR-0296) ; l'identité se figera de nouveau à
 * l'arrivée à la DCH (ADR-0314).
 */
async function appliquerLaPose(
  tx: Tx,
  tenantId: string,
  annee: number,
  agent: AgentDeLaCampagne,
  pose: Pose,
  suite: SuiteDeLImport,
): Promise<string | null> {
  const objectifs = JSON.stringify(pose.surLaFiche);
  const anciens = JSON.stringify(agent.objectifsDeLaFiche);
  if (suite === 'pose') {
    const { rows } = await tx.execute<{ id: string }>(sql`
      INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs)
      VALUES (${uuidv7()}, ${tenantId}, ${agent.employeeId}, ${annee}, ${objectifs}::jsonb)
      ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
         SET objectifs = EXCLUDED.objectifs, updated_at = now()
       WHERE (${sql.raw(avancementDeLaFiche('fiches_entretien'))}) IS NULL
         AND fiches_entretien.objectifs = ${anciens}::jsonb
      RETURNING id`);
    return rows[0]?.id ?? null;
  }
  const rendue = suite === 'auto_rendue' || suite === 'fiche_rouverte';
  // Les objectifs à noter : ceux qui s'ajoutent, et ceux d'une auto-évaluation
  // déjà rendue que la fiche garde.
  const surLaFiche = new Set(pose.surLaFiche.map((o) => o.id));
  const aNoter = rendue
    ? pose.ajoutes
    : agent.objectifsANoter && [
        ...agent.objectifsANoter.filter((id) => surLaFiche.has(id)),
        ...pose.ajoutes,
      ];
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET objectifs = ${objectifs}::jsonb,
           auto = ${sansLesNotes('auto', pose.retires)},
           evaluation = ${sansLesNotes('evaluation', pose.retires)},
           ${
             rendue
               ? sql`auto_premiere_transmission_le = COALESCE(f.auto_premiere_transmission_le,
                                                              f.auto_transmise_le),
                     avant_la_correction = ${AVANT_LA_CORRECTION}
                                           || COALESCE(f.avant_la_correction, '{}'::jsonb),
                     auto_transmise_le = NULL, evaluation_transmise_le = NULL,
                     reservee_validee_le = NULL, validee_le = NULL, envoyee_n2_le = NULL,
                     commentaires_n2_transmis_le = NULL, transmise_dch_le = NULL,
                     transmise_dch_par = NULL, identite_figee = NULL,`
               : sql``
           }
           objectifs_a_noter = ${aNoter ? sql`${JSON.stringify(aNoter)}::jsonb` : sql`NULL`},
           objectifs_corriges_le = now(),
           updated_at = now()
     WHERE f.employee_id = ${agent.employeeId} AND f.annee = ${annee}
       AND (${sql.raw(avancementDeLaFiche('f'))}) IS NOT DISTINCT FROM ${agent.avancement}
       AND f.objectifs = ${anciens}::jsonb
    RETURNING f.id`);
  return rows[0]?.id ?? null;
}

/**
 * Lit le classeur, AVANT la transaction : une lecture longue ne retient pas
 * une connexion à la base que d'autres attendent (ADR-0391).
 */
export function lireLeClasseurDesObjectifs(fichier: Buffer): FeuilleXlsx {
  try {
    return lirePremiereFeuille(fichier);
  } catch (err) {
    if (err instanceof XlsxIllisible) problem(422, 'import.illisible', err.message);
    throw err;
  }
}

/**
 * Dit ce que devient chaque ligne de la feuille ; avec `appliquer`, pose les
 * objectifs sur les fiches, dans la même transaction.
 */
export async function importerLesObjectifsDans(
  tx: Tx,
  {
    tenantId,
    annee,
    soi = new Set<string>(),
    separes = new Map<number, Set<number>>(),
    expediteur = null,
  }: {
    tenantId: string;
    annee: number;
    /** Les dossiers du compte qui importe : ses propres objectifs ne s'importent pas (ADR-0398). */
    soi?: ReadonlySet<string>;
    /** Les corrections décochées, par ligne du classeur : leurs rangs (cf. lireLesSepares). */
    separes?: ReadonlyMap<number, ReadonlySet<number>>;
    /** Qui prévient l'agent dont les objectifs changent : sans lui, la cloche seule. */
    expediteur?: ExpediteurCourriels | null;
  },
  feuille: FeuilleXlsx,
  appliquer: boolean,
): Promise<ImportDesObjectifs> {
  // La ligne des intitulés : la première, parmi les vingt premières, qui
  // porte une colonne d'objectif et une colonne qui relie.
  const rang = feuille.lignes.slice(0, 20).findIndex((l) => {
    const c = colonnesDe(l);
    return c.objectifs.length > 0 && Object.keys(c.reliantes).some((r) => r !== 'fonction');
  });
  if (rang < 0) {
    problem(
      422,
      'campagne.objectifs_colonnes',
      'Colonnes introuvables',
      `La première feuille doit porter les colonnes ${cite('Objectif 1')}, ${cite('Objectif 2')}… et au moins ${cite('Matricule de l’évalué')}, ${cite('Email de l’évalué')} ou ${cite('Évalué')}.`,
    );
  }
  const colonnes = colonnesDe(feuille.lignes[rang]!);
  const agents = await agentsDeLaCampagne(tx, annee);
  const trouver = annuaire(agents);
  const vus = new Map<string, number>();
  const lignes: LigneDImportDesObjectifs[] = [];
  /** Ce que chaque ligne à importer pose sur la fiche, par numéro de ligne. */
  const poses = new Map<number, { agent: AgentDeLaCampagne; pose: Pose }>();

  feuille.lignes.slice(rang + 1).forEach((cellules, i) => {
    const ligne = rang + 2 + i;
    const lire = (role: Reliante) => {
      const k = colonnes.reliantes[role];
      return k === undefined ? '' : texteDe(cellules[k]);
    };
    const evalue = lire('evalue');
    const matricule = lire('matricule');
    const email = lire('email');
    const fonction = lire('fonction');
    const objectifs = colonnes.objectifs.map((k) => objectifDe(cellules[k])).filter(Boolean);
    // Une ligne vide, ou de simples notes sous le tableau : rien à dire.
    if (!evalue && !matricule && !email && objectifs.length === 0) return;
    if (lignes.length >= MAX_LIGNES_D_OBJECTIFS) {
      problem(
        422,
        'campagne.objectifs_trop_de_lignes',
        'Classeur trop long',
        `Le classeur dépasse ${MAX_LIGNES_D_OBJECTIFS.toLocaleString('fr-FR')} lignes : répartissez-les dans plusieurs fichiers, importés l’un après l’autre.`,
      );
    }

    // Ce que la ligne dit, tel que l'aperçu le montre : un objectif trop long
    // reste reconnaissable sans revenir en entier ; une ligne à poser n'en
    // porte aucun de trop long, ses objectifs restent intacts.
    const base = {
      ligne,
      evalue: evalue ? tronque(evalue, REPERE_EN_APERCU) : null,
      matricule: matricule ? tronque(matricule, REPERE_EN_APERCU) : null,
      email: email ? tronque(email, REPERE_EN_APERCU) : null,
      objectifs: objectifs.map((o) => tronque(o, LONGUEURS_DE_LA_FICHE.intitule)),
    };
    const rendre = (
      etat: LigneDImportDesObjectifs['etat'],
      message: string | null,
      agent: AgentDeLaCampagne | null = null,
      suite: { changements: ChangementsDesObjectifs; suite: SuiteDeLImport } | null = null,
    ) =>
      lignes.push({
        ...base,
        agent: agent
          ? {
              employeeId: agent.employeeId,
              prenom: agent.prenom,
              nom: agent.nom,
              matricule: agent.matricule,
              poste: agent.poste,
            }
          : null,
        objectifsAvant: agent?.objectifsDeLaFiche.length ?? 0,
        etat,
        message,
        changements: suite?.changements ?? null,
        suite: suite?.suite ?? null,
      });

    // Qui est-ce ? Le matricule, puis l'email, puis le nom.
    const parMatricule = matricule ? trouver.matricule(matricule) : null;
    const parEmail = email ? trouver.email(email) : null;
    if (parMatricule && parEmail && parMatricule !== parEmail) {
      rendre('invalide', 'Le matricule et l’email ne désignent pas le même agent.');
      return;
    }
    let agent = parMatricule ?? parEmail;
    if (agent && evalue && !nomPresent(evalue, agent)) {
      rendre(
        'invalide',
        `${parMatricule ? 'Ce matricule' : 'Cet email'} est celui de ${agent.prenom} ${agent.nom}, pas de ${cite(base.evalue ?? '')}.`,
      );
      return;
    }
    if (!agent && evalue) {
      let candidats = trouver.nom(evalue);
      if (candidats.length > 1 && fonction) {
        const memeFonction = candidats.filter((a) => a.poste && cle(a.poste) === cle(fonction));
        if (memeFonction.length > 0) candidats = memeFonction;
      }
      if (candidats.length > 1) {
        rendre(
          'ambigue',
          `${candidats.length} agents portent ce nom : le matricule les départage.`,
        );
        return;
      }
      agent = candidats[0] ?? null;
    }
    if (!agent) {
      rendre(
        'introuvable',
        evalue || matricule || email
          ? `Aucun agent de la campagne ne porte ${ceQueDitLaLigne(base)}.`
          : 'Ni nom, ni matricule, ni email : la ligne ne désigne personne.',
      );
      return;
    }

    const avant = vus.get(agent.employeeId);
    if (avant !== undefined) {
      rendre('en_double', `L’agent figure déjà à la ligne ${avant}.`, agent);
      return;
    }
    vus.set(agent.employeeId, ligne);

    if (soi.has(agent.employeeId)) {
      rendre(
        'refusee',
        'Vos propres objectifs ne s’importent pas depuis votre compte : un autre compte d’administration peut le faire.',
        agent,
      );
      return;
    }
    if (agent.nonEvalue) {
      rendre(
        'hors_evaluation',
        `La case de l’agent est décochée dans ${cite('Qui évalue qui')}.`,
        agent,
      );
      return;
    }
    if (objectifs.length === 0) {
      rendre('sans_objectif', 'Aucun objectif sur la ligne : la fiche garde les siens.', agent);
      return;
    }
    if (objectifs.length > MAXIMUMS_DE_LA_FICHE.objectifs) {
      rendre(
        'invalide',
        `${objectifs.length} objectifs : la fiche en porte ${MAXIMUMS_DE_LA_FICHE.objectifs} au plus.`,
        agent,
      );
      return;
    }
    // 1 000 caractères au plus (ADR-0436) : la fiche en PDF écrit l'objectif
    // en entier, sous son numéro comme au relevé des notes.
    const long = objectifs.findIndex((o) => o.length > LONGUEURS_DE_LA_FICHE.intitule);
    if (long >= 0) {
      rendre(
        'invalide',
        `L’objectif ${long + 1} dépasse ${LONGUEURS_DE_LA_FICHE.intitule.toLocaleString('fr-FR')} caractères.`,
        agent,
      );
      return;
    }
    // Objectif par objectif (ADR-0441) : sans objectif ajouté, retiré ni
    // corrigé, la fiche ne change pas, où qu'elle en soit.
    const pose = poser(agent.objectifsDeLaFiche, objectifs, separes.get(ligne) ?? new Set());
    if (sansChangement(pose.changements)) {
      rendre('inchanges', null, agent);
      return;
    }
    // Un matricule ou un email que personne ne porte, quand le reste relie la ligne : à dire.
    const inconnus = [
      matricule && !parMatricule ? 'Matricule' : null,
      email && !parEmail ? 'Email' : null,
    ].filter((x): x is string => x !== null);
    const reperes = inconnus.length
      ? `${inconnus.join(' et ')} ${inconnus.length > 1 ? 'inconnus' : 'inconnu'} : ligne reliée par ${parMatricule ? 'le matricule' : parEmail ? 'l’email' : 'le nom'}.`
      : null;
    const suite = suiteDe(agent.avancement, pose.ajoutes.length > 0);
    rendre(
      'a_poser',
      [reperes, ceQuiSePasse(agent, suite, pose.changements)].filter(Boolean).join(' ') || null,
      agent,
      { changements: pose.changements, suite },
    );
    poses.set(ligne, { agent, pose });
  });

  if (appliquer) {
    for (const l of lignes) {
      const p = l.etat === 'a_poser' ? poses.get(l.ligne) : undefined;
      if (!p || !l.suite) continue;
      const ficheId = await appliquerLaPose(tx, tenantId, annee, p.agent, p.pose, l.suite);
      // La fiche a bougé entre sa lecture et l'écriture : elle garde ses objectifs.
      if (!ficheId) {
        l.etat = 'refusee';
        l.message =
          'La fiche a changé pendant l’import : elle garde ses objectifs. Importez à nouveau le classeur pour la reprendre.';
        l.changements = null;
        l.suite = null;
        continue;
      }
      // De nouveaux objectifs l'attendent : l'agent l'apprend. Rendue, la
      // fiche n'est plus chez le N+1, ni chez le N+2, ni à la DCH : leurs
      // annonces quittent les cloches, comme leurs courriels encore en file
      // ne partent plus.
      if (p.pose.ajoutes.length === 0 || l.suite === 'pose') continue;
      if (l.suite === 'auto_rendue' || l.suite === 'fiche_rouverte') {
        await retirerLesAnnonces(tx, [ficheId]);
      }
      await annoncerLEtape(tx, expediteur, tenantId, 'objectifs_corriges', ficheId);
    }
  }

  return {
    annee,
    feuille: feuille.nom,
    colonnes: {
      evalue: colonnes.reliantes.evalue !== undefined,
      matricule: colonnes.reliantes.matricule !== undefined,
      fonction: colonnes.reliantes.fonction !== undefined,
      email: colonnes.reliantes.email !== undefined,
      objectifs: colonnes.objectifs.length,
    },
    lignes,
    applique: appliquer,
  };
}
