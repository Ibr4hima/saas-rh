import { z } from 'zod';
import type { Gender } from './employees';
import { autoEvaluationEcriteSchema, COMPETENCES, type CleDeCompetence } from './entretien-annuel';
import { niveauSchema, type Niveau } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des capacités managériales de la personne qui dirige la
   direction (ADR-0344), qui remplace l'évaluation des N+1 (ADR-0326).

   C'est la dernière partie de l'auto-évaluation, après « Préoccupations et
   souhaits ». L'agent note la personne qui dirige sa direction, même quand
   cette personne n'est pas son N+1, sur les cinq capacités managériales de
   la grille des compétences (ADR-0346), de 4 à 1, avec les phrases de la
   grille.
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
  /**
   * La version du brouillon, lue avec la page : chaque choix la rappelle
   * (`If-Match`), et la transmission aussi ; un autre onglet l'a changée
   * entre-temps, le brouillon refuse (ADR-0403).
   */
  version: string;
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

// ──────────────────────────────────────────────── les capacités managériales (ADR-0346)

/**
 * Les cinq capacités managériales de la grille des compétences, de 11 à 15
 * (ADR-0295), dans leur ordre : l'agent y note la personne qui dirige sa
 * direction (ADR-0346).
 */
export const CLES_DE_L_EVALUATION_DU_DIRECTEUR = [
  'management',
  'accompagnement',
  'delegation',
  'cohesion',
  'exemplarite',
] as const satisfies readonly CleDeCompetence[];
export type CleDeLEvaluationDuDirecteur = (typeof CLES_DE_L_EVALUATION_DU_DIRECTEUR)[number];

/** Les niveaux choisis, compétence par compétence ; une compétence pas encore notée manque. */
export type NiveauxDuDirecteur = Partial<Record<CleDeLEvaluationDuDirecteur, Niveau>>;

export interface CompetenceDuDirecteur {
  cle: CleDeLEvaluationDuDirecteur;
  intitule: string;
  /**
   * Ce que veut dire chaque niveau : les phrases de la grille, celles que
   * le N+1 lit pour évaluer son équipe. Les niveaux s'appellent comme ceux
   * de la grille : 4 Excellent, 3 Satisfaisant, 2 À améliorer, 1 Non
   * acceptable.
   */
  niveaux: Record<Niveau, string>;
}

/**
 * Les cinq capacités managériales, reprises de la grille mot pour mot :
 * leur intitulé et leurs phrases ne s'écrivent qu'à un endroit.
 */
export const COMPETENCES_DU_DIRECTEUR: readonly CompetenceDuDirecteur[] =
  CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => {
    const c = COMPETENCES.find((x) => x.cle === cle);
    if (!c?.manageriale) throw new Error(`Capacité managériale inconnue : ${cle}`);
    return { cle, intitule: c.intitule, niveaux: c.niveaux };
  });

/** Le brouillon de l'évaluation, enregistré au fil des choix : des niveaux, pas forcément tous. */
export const brouillonDuDirecteurSchema = z.object({
  niveaux: z.partialRecord(z.enum(CLES_DE_L_EVALUATION_DU_DIRECTEUR), niveauSchema),
});
export type BrouillonDuDirecteur = z.infer<typeof brouillonDuDirecteurSchema>;

/**
 * L'évaluation qui part : un niveau pour chacune des cinq capacités
 * managériales, toutes obligatoires.
 */
export const reponsesAuDirecteurSchema = z.object({
  niveaux: z.object({
    management: niveauSchema,
    accompagnement: niveauSchema,
    delegation: niveauSchema,
    cohesion: niveauSchema,
    exemplarite: niveauSchema,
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
  auto: autoEvaluationEcriteSchema,
  directeur: brouillonDuDirecteurSchema
    .extend({
      /** La version du brouillon que la page a lue (ADR-0403) ; sans elle, aucune condition. */
      version: z
        .string()
        .regex(/^[0-9a-f]{32}$/)
        .optional(),
    })
    .optional(),
});
export type TransmissionDeLAuto = z.infer<typeof transmissionDeLAutoSchema>;
