import { z } from 'zod';
import type { Gender } from './employees';
import { autoEvaluationSchema } from './entretien-annuel';
import { niveauSchema, type Niveau } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des capacités managériales de la personne qui dirige la
   direction (ADR-0344), qui remplace l'évaluation des N+1 (ADR-0326).

   C'est la dernière partie de l'auto-évaluation, après « Préoccupations et
   souhaits ». L'agent note la personne qui dirige sa direction, même quand
   cette personne n'est pas son N+1, sur sept compétences, de 4 à 1, comme
   la grille des compétences : une phrase dit ce que veut chaque niveau.
   Le brouillon s'enregistre au fil des choix ; l'évaluation part avec la
   transmission, de façon anonyme, et s'ajoute aux comptes de la personne
   évaluée. Le N+1 ne la voit jamais. L'agent la relit dans son
   auto-évaluation ; la DCH n'en lit que les moyennes, dans la synthèse,
   une fois l'auto-évaluation close.
   ──────────────────────────────────────────────────────────────── */

/**
 * La personne qui dirige la direction de l'agent, à évaluer dans son
 * auto-évaluation, et ce que l'agent en a dit.
 */
export interface DirecteurAEvaluer {
  prenom: string;
  nom: string;
  /** Le sexe inscrit au dossier : « du Directeur » ou « de la Directrice » ; `null` : non renseigné. */
  genre: Gender | null;
  /** Envoyée avec la transmission : elle se relit, mais ne se refait pas dans l'année. */
  envoyee: boolean;
  /** Les niveaux choisis : le brouillon, puis l'évaluation envoyée. */
  niveaux: NiveauxDuDirecteur;
}

/** « du Directeur », « de la Directrice », ou rien quand le dossier ne dit pas le sexe. */
const duDirecteur = (genre: Gender | null): string =>
  genre === 'female' ? ' de la Directrice' : genre === 'male' ? ' du Directeur' : '';

/** « Évaluation des capacités managériales du Directeur » : l'intitulé de la partie, sans le nom. */
export const intituleDeLEvaluationDuDirecteur = (genre: Gender | null): string =>
  `Évaluation des capacités managériales${duDirecteur(genre)}`;

/** « Évaluation des capacités managériales de la Directrice · Prénom Nom » : le titre de la partie. */
export const titreDeLEvaluationDuDirecteur = (
  d: Pick<DirecteurAEvaluer, 'prenom' | 'nom' | 'genre'>,
): string => `${intituleDeLEvaluationDuDirecteur(d.genre)} · ${d.prenom} ${d.nom}`;

/** La phrase sous le titre, à côté du cadenas. */
export const ANONYMAT_DE_L_EVALUATION_DU_DIRECTEUR =
  'Cette partie est totalement anonyme et sera transmise uniquement à la DCH sans lien avec votre identité.';

// ──────────────────────────────────────────────── les compétences (ADR-0328, ADR-0330)

export const CLES_DE_L_EVALUATION_DU_DIRECTEUR = [
  'vision',
  'mobilisation',
  'delegation',
  'developpement',
  'decision',
  'performance',
  'communication',
] as const;
export type CleDeLEvaluationDuDirecteur = (typeof CLES_DE_L_EVALUATION_DU_DIRECTEUR)[number];

/** Les niveaux choisis, compétence par compétence ; une compétence pas encore notée manque. */
export type NiveauxDuDirecteur = Partial<Record<CleDeLEvaluationDuDirecteur, Niveau>>;

export interface CompetenceDuDirecteur {
  cle: CleDeLEvaluationDuDirecteur;
  intitule: string;
  /**
   * Ce que veut dire chaque niveau, dit par l'agent de la personne évaluée.
   * Les niveaux s'appellent comme ceux de la grille des compétences :
   * 4 Excellent, 3 Satisfaisant, 2 À améliorer, 1 Non acceptable.
   */
  niveaux: Record<Niveau, string>;
}

/**
 * Les sept compétences que l'agent note, dans l'ordre de la grille. Elles
 * gardent les mots de l'évaluation des N+1 (ADR-0330) : ce que l'agent vit
 * avec la personne évaluée, à la première personne.
 */
export const COMPETENCES_DU_DIRECTEUR: readonly CompetenceDuDirecteur[] = [
  {
    cle: 'vision',
    intitule: 'Leadership et vision',
    niveaux: {
      A: 'Donne un cap clair et motivant, et m’explique le sens des décisions.',
      B: 'Fixe des orientations claires et me les explique.',
      C: 'Orientations floues ou changeantes, le sens des décisions m’est rarement expliqué.',
      D: 'Aucun cap donné, je ne sais pas dans quelle direction avancer.',
    },
  },
  {
    cle: 'mobilisation',
    intitule: 'Motivation et mobilisation',
    niveaux: {
      A: 'Me donne envie de m’investir et me mobilise autour d’objectifs partagés.',
      B: 'Entretient régulièrement ma motivation.',
      C: 'Me mobilise peu, ma motivation retombe souvent.',
      D: 'Ne fait rien pour me motiver, je me démobilise.',
    },
  },
  {
    cle: 'delegation',
    intitule: 'Délégation et responsabilisation',
    niveaux: {
      A: 'Me confie de vraies responsabilités selon mes compétences, me fait confiance et assure le suivi.',
      B: 'Me délègue les tâches courantes avec des consignes claires.',
      C: 'Me délègue peu ou sans consignes claires, reprend souvent la main.',
      D: 'Ne me délègue rien, ou se décharge sur moi sans consignes ni suivi.',
    },
  },
  {
    cle: 'developpement',
    intitule: 'Accompagnement et développement des compétences',
    niveaux: {
      A: 'M’aide à progresser : retours réguliers et constructifs, formations et évolution encouragées.',
      B: 'Me donne des retours utiles et soutient mes demandes de formation.',
      C: 'Retours rares ou peu utiles, s’intéresse peu à ma progression.',
      D: 'Aucun retour ni accompagnement, ne se soucie pas de ma progression.',
    },
  },
  {
    cle: 'decision',
    intitule: 'Prise de décision et arbitrage',
    niveaux: {
      A: 'Décide au bon moment et à bon escient, tranche les désaccords avec équité et m’explique ses choix.',
      B: 'Prend les décisions attendues dans les délais et arbitre les désaccords.',
      C: 'Hésite et reporte souvent ses décisions, laisse traîner les désaccords.',
      D: 'Évite de décider ou décide sans tenir compte de la situation, laisse les conflits s’installer.',
    },
  },
  {
    cle: 'performance',
    intitule: 'Gestion de la performance',
    niveaux: {
      A: 'Me fixe des objectifs clairs et réalistes, suit mes résultats avec moi et reconnaît mon travail.',
      B: 'Me fixe des objectifs et fait régulièrement le point avec moi sur leur avancement.',
      C: 'Objectifs peu clairs ou suivi irrégulier, mon travail est rarement reconnu.',
      D: 'Aucun objectif ni suivi, ou des exigences sans moyens ni reconnaissance.',
    },
  },
  {
    cle: 'communication',
    intitule: 'Communication et exemplarité',
    niveaux: {
      A: 'M’informe clairement et à temps, m’écoute, et montre l’exemple.',
      B: 'Me transmet les informations utiles et agit en cohérence avec ce qui m’est demandé.',
      C: 'Informations partielles ou tardives, décalage entre ses paroles et ses actes.',
      D: 'Retient l’information ou ne m’écoute pas, et agit à l’inverse de ce qui m’est demandé.',
    },
  },
];

/** Le brouillon de l'évaluation, enregistré au fil des choix : des niveaux, pas forcément tous. */
export const brouillonDuDirecteurSchema = z.object({
  niveaux: z.partialRecord(z.enum(CLES_DE_L_EVALUATION_DU_DIRECTEUR), niveauSchema),
});
export type BrouillonDuDirecteur = z.infer<typeof brouillonDuDirecteurSchema>;

/**
 * L'évaluation qui part : un niveau pour chacune des sept compétences,
 * toutes obligatoires.
 */
export const reponsesAuDirecteurSchema = z.object({
  niveaux: z.object({
    vision: niveauSchema,
    mobilisation: niveauSchema,
    delegation: niveauSchema,
    developpement: niveauSchema,
    decision: niveauSchema,
    performance: niveauSchema,
    communication: niveauSchema,
  } satisfies Record<CleDeLEvaluationDuDirecteur, typeof niveauSchema>),
});
export type ReponsesAuDirecteur = z.infer<typeof reponsesAuDirecteurSchema>;

/** Ce qui manque à l'évaluation, compétence par compétence : une réponse obligatoire chacune. */
export const ceQuiManqueALEvaluationDuDirecteur = (niveaux: NiveauxDuDirecteur): string[] =>
  COMPETENCES_DU_DIRECTEUR.filter((c) => !niveaux[c.cle]).map(
    (c) => `la capacité managériale « ${c.intitule} »`,
  );

/**
 * La transmission de l'auto-évaluation : l'auto-évaluation, et les niveaux
 * de la dernière partie, qui partent avec elle quand l'agent a une personne
 * à évaluer et ne l'a pas encore fait.
 */
export const transmissionDeLAutoSchema = z.object({
  auto: autoEvaluationSchema,
  directeur: brouillonDuDirecteurSchema.optional(),
});
export type TransmissionDeLAuto = z.infer<typeof transmissionDeLAutoSchema>;
