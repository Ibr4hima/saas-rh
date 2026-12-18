import {
  comparable,
  intituleComparable,
  LONGUEURS_DE_LA_FICHE,
  MAXIMUMS_DE_LA_FICHE,
  type AgentDUneLigneDObjectifs,
  type AvancementDeLaFiche,
  type ImportDesObjectifs,
  type LigneDImportDesObjectifs,
  type ObjectifEvalue,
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

   Une fiche reçoit ses objectifs tant que son évaluation n'est pas
   transmise à l'agent. Un objectif dont l'intitulé ne change pas garde
   son identifiant, et les notes déjà données le suivent.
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
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           e.work_email AS email, a.position_title AS poste,
           ${nonEvalue(sql`e`, annee)} AS non_evalue,
           ${sql.raw(avancementDeLaFiche('f'))} AS avancement,
           f.objectifs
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

/** Une fiche que l'import ne change plus : l'évaluation est transmise à l'agent, ou plus loin. */
const FIGEES: Partial<Record<AvancementDeLaFiche, string>> = {
  transmise_a_l_agent: 'L’évaluation est déjà transmise à l’agent : la fiche garde ses objectifs.',
  validee: 'L’évaluation est validée par l’agent : la fiche garde ses objectifs.',
  transmise_a_la_dch: 'La fiche est transmise à la DCH : elle ne change plus.',
};

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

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

/** Ce qu'il faut savoir avant de poser les objectifs sur une fiche déjà commencée. */
function avertissement(a: AgentDeLaCampagne): string | null {
  const avant = a.objectifsDeLaFiche.length;
  const remplace = avant > 0 ? `Remplace les ${pluriel(avant, 'objectif')} de la fiche. ` : '';
  switch (a.avancement) {
    case 'auto_commencee':
      return `${remplace}L’auto-évaluation est commencée : l’agent notera les nouveaux objectifs.`;
    case 'auto_transmise':
      return `${remplace}L’auto-évaluation est déjà transmise : l’agent n’a pas noté ces objectifs, le N+1 les notera.`;
    case 'evaluation_commencee':
      return `${remplace}L’évaluation du N+1 a commencé : la note d’un objectif remplacé ne compte plus.`;
    default:
      return remplace ? remplace.trim() : null;
  }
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
  }: {
    tenantId: string;
    annee: number;
    /** Les dossiers du compte qui importe : ses propres objectifs ne s'importent pas (ADR-0398). */
    soi?: ReadonlySet<string>;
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
    // Autant qu'une cellule d'Excel (ADR-0435) : la lecture du classeur
    // refuse déjà plus long. La garde reste : la fiche relit ses objectifs
    // avec cette limite, et n'en garderait aucun au-delà.
    const long = objectifs.findIndex((o) => o.length > LONGUEURS_DE_LA_FICHE.intitule);
    if (long >= 0) {
      rendre(
        'invalide',
        `L’objectif ${long + 1} dépasse ${LONGUEURS_DE_LA_FICHE.intitule.toLocaleString('fr-FR')} caractères.`,
        agent,
      );
      return;
    }
    const figee = agent.avancement ? FIGEES[agent.avancement] : undefined;
    if (figee) {
      rendre('refusee', figee, agent);
      return;
    }
    const memes =
      agent.objectifsDeLaFiche.length === objectifs.length &&
      agent.objectifsDeLaFiche.every(
        (o, k) => intituleComparable(o.intitule) === intituleComparable(objectifs[k]!),
      );
    if (memes) {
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
    rendre('a_poser', [reperes, avertissement(agent)].filter(Boolean).join(' ') || null, agent);
  });

  if (appliquer) {
    const parId = new Map(agents.map((a) => [a.employeeId, a]));
    for (const l of lignes) {
      if (l.etat !== 'a_poser' || !l.agent) continue;
      const anciens = [...(parId.get(l.agent.employeeId)?.objectifsDeLaFiche ?? [])];
      // Un intitulé qui ne change pas garde son identifiant : ses notes le suivent.
      const surLaFiche: ObjectifEvalue[] = l.objectifs.map((intitule) => {
        const k = anciens.findIndex(
          (o) => intituleComparable(o.intitule) === intituleComparable(intitule),
        );
        const ancien = k >= 0 ? anciens.splice(k, 1)[0] : undefined;
        return { id: ancien?.id ?? uuidv7(), intitule, echeance: ancien?.echeance ?? null };
      });
      const { rows } = await tx.execute(sql`
        INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs)
        VALUES (${uuidv7()}, ${tenantId}, ${l.agent.employeeId}, ${annee},
                ${JSON.stringify(surLaFiche)}::jsonb)
        ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
           SET objectifs = EXCLUDED.objectifs, updated_at = now()
         WHERE fiches_entretien.evaluation_transmise_le IS NULL
           AND fiches_entretien.validee_le IS NULL
           AND fiches_entretien.transmise_dch_le IS NULL
        RETURNING id`);
      // La fiche a avancé entre l'aperçu et l'import : elle garde ses objectifs.
      if (rows.length === 0) {
        l.etat = 'refusee';
        l.message = 'L’évaluation a été transmise entre-temps : la fiche garde ses objectifs.';
      }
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
