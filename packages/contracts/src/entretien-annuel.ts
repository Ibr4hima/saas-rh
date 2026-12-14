import { z } from 'zod';
import { NIVEAUX, niveauSchema, type Niveau } from './evaluations';

/* ────────────────────────────────────────────────────────────────
   La fiche d'entretien annuel d'évaluation de l'APIX (réf. S1/EN05),
   ADR-0205.

   Une seule fiche pour tout le personnel, cadre ou non cadre. L'agent la
   commence (son auto-évaluation), le N+1 la complète après l'entretien,
   l'agent la valide, le N+2 la commente. La dernière partie est réservée à
   la hiérarchie : l'agent ne la voit jamais.

   Le texte est celui de la grille de la DCH, corrigé de ses fautes et écrit
   sans accord au masculin ni au féminin. Les écrans et le PDF le lisent
   ici : il n'existe qu'à un endroit.
   ──────────────────────────────────────────────────────────────── */

/** La référence de la fiche dans le système documentaire de la DCH. */
export const REFERENCE_DE_LA_FICHE = {
  reference: 'S1/EN05',
  version: '02',
  /** AAAA-MM-JJ. */
  application: '2018-12-15',
} as const;

export const TITRE_DE_LA_FICHE = 'Fiche d’entretien annuel d’évaluation';

// ──────────────────────────────────────────────── les notes des objectifs (ADR-0275, ADR-0276, ADR-0323, ADR-0324)

/**
 * Les notes d'un objectif, de la meilleure à la plus basse : l'agent et le
 * N+1 notent chaque objectif (ADR-0276), à la place des lettres A à D. La
 * base garde le rang de la note, de 4 à 1 ; elle se dit en points, de 100 à
 * 25 (ADR-0323), comme les niveaux des compétences.
 */
export const NOTES_D_OBJECTIF = [4, 3, 2, 1] as const;
export type NoteDObjectif = (typeof NOTES_D_OBJECTIF)[number];

/** Ce que vaut chaque note, sur 100 : 100, 75, 50, puis 25 (ADR-0323). */
export const POINTS_DE_LA_NOTE: Record<NoteDObjectif, number> = { 4: 100, 3: 75, 2: 50, 1: 25 };

/** Les notes et leurs moyennes se lisent sur 100, celles des compétences comme celles des objectifs. */
export const NOTE_SUR = 100;

/** La moyenne à partir de laquelle l'agent atteint ses objectifs de l'année : 50 sur 100. */
export const MOYENNE_D_ATTEINTE = 50;

/** À partir de cette moyenne, et en dessous de 50, le N+1 peut l'arrondir à 50. */
export const SEUIL_DE_L_ARRONDI = 37.5;

/** Ce que dit chaque note d'un objectif, d'Excellent à Insuffisant (ADR-0324). */
export const NOTES_D_ATTEINTE: Record<NoteDObjectif, string> = {
  4: 'Excellent',
  3: 'Bien',
  2: 'Passable',
  1: 'Insuffisant',
};

/** La note de chaque lettre d'avant les notes : A vaut 4, B 3, C 2, D 1. */
export const NOTE_DE_LA_LETTRE: Record<Niveau, NoteDObjectif> = { A: 4, B: 3, C: 2, D: 1 };

/**
 * Vrai si une moyenne peut s'arrondir à 50 : de 37,5 à moins de 50, comme
 * de 1,5 à moins de 2 avant les points (ADR-0276, ADR-0323).
 */
export const arrondiPossible = (moyenne: number | null): boolean =>
  moyenne !== null && moyenne >= SEUIL_DE_L_ARRONDI && moyenne < MOYENNE_D_ATTEINTE;

const noteDObjectifSchema = z.literal(NOTES_D_OBJECTIF);

/**
 * Une appréciation écrite avant les notes : son niveau, une lettre, se relit
 * en note. La base garde la lettre jusqu'au prochain enregistrement.
 */
function avecSaNote(appreciation: unknown): unknown {
  if (typeof appreciation !== 'object' || appreciation === null) return appreciation;
  if ('note' in appreciation || !('niveau' in appreciation)) return appreciation;
  const { niveau, ...reste } = appreciation as { niveau: unknown };
  const lettre = NIVEAUX.find((n) => n === niveau);
  return { ...reste, note: lettre ? NOTE_DE_LA_LETTRE[lettre] : null };
}

/**
 * La moyenne de notes d'objectifs, en points sur 100 : `null` sans objectif,
 * et tant qu'une note manque.
 */
export function moyenneDesNotes(notes: readonly (NoteDObjectif | null)[]): number | null {
  if (notes.length === 0 || notes.some((n) => n === null)) return null;
  const points = notes.reduce<number>((total, n) => total + (n ? POINTS_DE_LA_NOTE[n] : 0), 0);
  return points / notes.length;
}

/**
 * Une moyenne à la française, au centième près et sans zéro inutile :
 * « 75 », « 62,5 », « 41,67 » (ADR-0277).
 */
export const moyenneEnChiffres = (moyenne: number): string =>
  String(Math.round(moyenne * 100) / 100).replace('.', ',');

/** Les niveaux d'une compétence. */
export const NIVEAUX_DE_COMPETENCE: Record<Niveau, string> = {
  A: 'Excellent',
  B: 'Satisfaisant',
  C: 'À améliorer',
  D: 'Non acceptable',
};

export const CLES_DE_COMPETENCE = [
  'connaissances',
  'qualite',
  'organisation',
  'initiative',
  'engagement',
  'equipe',
  'responsabilite',
  'imprevus',
  'assiduite',
  'resolution',
  // Les compétences managériales (ADR-0295).
  'management',
  'accompagnement',
  'delegation',
  'cohesion',
  'exemplarite',
] as const;
export type CleDeCompetence = (typeof CLES_DE_COMPETENCE)[number];

/** Les coefficients d'une compétence, de 2 à 6 : elles ne se valent pas (ADR-0322). */
export const COEFFICIENTS = [2, 3, 4, 5, 6] as const;
export type Coefficient = (typeof COEFFICIENTS)[number];

export interface Competence {
  cle: CleDeCompetence;
  intitule: string;
  /** Son poids dans la note sur 100 de son groupe (ADR-0322). */
  coefficient: Coefficient;
  /** Ce que veut dire chaque niveau pour cette compétence. */
  niveaux: Record<Niveau, string>;
  /**
   * Les mêmes niveaux, dits par l'agent dans son auto-évaluation, à la
   * première personne (ADR-0297).
   */
  niveauxDeLAgent: Record<Niveau, string>;
  /** Une compétence managériale : seulement quand l'agent encadre une équipe (ADR-0295). */
  manageriale?: true;
}

/**
 * Les quinze compétences, dans l'ordre de la grille : les dix de tout le
 * personnel, puis les cinq compétences managériales (ADR-0295).
 *
 * Le coefficient suit ce que la compétence pèse dans les résultats
 * (ADR-0322) : 6 pour le cœur du poste, ce que l'agent sait et produit ; 5
 * pour ce qui rend ces résultats fiables ; 4 pour la manière de travailler ;
 * 3 pour ce que l'agent apporte au-delà de son poste ; 2 pour le socle
 * attendu de tout le personnel, ou ce qui ne se présente qu'à l'occasion.
 * Deux compétences par coefficient, 40 en tout. Côté management, un
 * coefficient chacune, 20 en tout : l'exemplarité pèse le moins, la grille
 * de tout le personnel en note déjà une part (engagement, responsabilités,
 * assiduité).
 */
export const COMPETENCES: readonly Competence[] = [
  {
    cle: 'connaissances',
    intitule: 'Connaissances techniques et pratiques',
    coefficient: 6,
    niveaux: {
      A: 'Maîtrise parfaitement son travail.',
      B: 'Maîtrise ses tâches avec compétence.',
      C: 'Lacunes techniques, maîtrise limitée.',
      D: 'Lacunes graves, ne maîtrise pas son travail.',
    },
    niveauxDeLAgent: {
      A: 'Je maîtrise parfaitement mon travail.',
      B: 'Je maîtrise mes tâches avec compétence.',
      C: 'J’ai des lacunes techniques, ma maîtrise est limitée.',
      D: 'J’ai de graves lacunes, je ne maîtrise pas mon travail.',
    },
  },
  {
    cle: 'qualite',
    intitule: 'Qualité du travail',
    coefficient: 6,
    niveaux: {
      A: 'Travail irréprochable et constant.',
      B: 'Travail satisfaisant et de qualité.',
      C: 'Travail à peine satisfaisant, souvent repris.',
      D: 'Travail à reprendre constamment.',
    },
    niveauxDeLAgent: {
      A: 'Mon travail est irréprochable et constant.',
      B: 'Mon travail est satisfaisant et de qualité.',
      C: 'Mon travail est à peine satisfaisant et souvent repris.',
      D: 'Mon travail est constamment à reprendre.',
    },
  },
  {
    cle: 'organisation',
    intitule: 'Organisation et planification',
    coefficient: 4,
    niveaux: {
      A: 'Organise parfaitement son travail et anticipe.',
      B: 'Organise son travail et respecte les délais.',
      C: 'Difficultés à respecter les délais.',
      D: 'N’organise pas son travail, se laisse vite déborder.',
    },
    niveauxDeLAgent: {
      A: 'J’organise parfaitement mon travail et j’anticipe.',
      B: 'J’organise mon travail et je respecte les délais.',
      C: 'J’ai des difficultés à respecter les délais.',
      D: 'Je n’organise pas mon travail, je me laisse vite déborder.',
    },
  },
  {
    cle: 'initiative',
    intitule: 'Sens de l’initiative',
    coefficient: 3,
    niveaux: {
      A: 'Prend des initiatives et des décisions judicieuses.',
      B: 'Prend souvent de bonnes initiatives.',
      C: 'Prend peu d’initiatives, a besoin d’aide.',
      D: 'Ne prend aucune initiative.',
    },
    niveauxDeLAgent: {
      A: 'Je prends des initiatives et des décisions judicieuses.',
      B: 'Je prends souvent de bonnes initiatives.',
      C: 'Je prends peu d’initiatives, j’ai besoin d’aide.',
      D: 'Je ne prends aucune initiative.',
    },
  },
  {
    cle: 'engagement',
    intitule: 'Engagement et motivation',
    coefficient: 4,
    niveaux: {
      A: 'Ne ménage ni son temps ni ses efforts.',
      B: 'Fait des efforts pour mener à bien ses tâches.',
      C: 'A besoin d’encouragements pour travailler.',
      D: 'Doit faire l’objet de rappels à l’ordre constants.',
    },
    niveauxDeLAgent: {
      A: 'Je ne ménage ni mon temps ni mes efforts.',
      B: 'Je fais des efforts pour mener à bien mes tâches.',
      C: 'J’ai besoin d’encouragements pour travailler.',
      D: 'Je fais l’objet de rappels à l’ordre constants.',
    },
  },
  {
    cle: 'equipe',
    intitule: 'Esprit d’équipe',
    coefficient: 3,
    niveaux: {
      A: 'Excellent esprit d’équipe, collaboration sans faille.',
      B: 'Collabore bien avec ses collègues et sa hiérarchie.',
      C: 'Collabore peu, tend à travailler en solitaire.',
      D: 'Rejette toute collaboration.',
    },
    niveauxDeLAgent: {
      A: 'J’ai un excellent esprit d’équipe, ma collaboration est sans faille.',
      B: 'Je collabore bien avec mes collègues et ma hiérarchie.',
      C: 'Je collabore peu, j’ai tendance à travailler en solitaire.',
      D: 'Je rejette toute collaboration.',
    },
  },
  {
    cle: 'responsabilite',
    intitule: 'Sens des responsabilités et fiabilité',
    coefficient: 5,
    niveaux: {
      A: 'Assume pleinement ses responsabilités, grande fiabilité.',
      B: 'Assume correctement ses responsabilités.',
      C: 'N’assume qu’après rappel, a besoin d’un suivi.',
      D: 'N’assume pas ses responsabilités, demande un contrôle systématique.',
    },
    niveauxDeLAgent: {
      A: 'J’assume pleinement mes responsabilités, avec une grande fiabilité.',
      B: 'J’assume correctement mes responsabilités.',
      C: 'Je n’assume mes responsabilités qu’après un rappel, j’ai besoin d’un suivi.',
      D: 'Je n’assume pas mes responsabilités, mon travail demande un contrôle systématique.',
    },
  },
  {
    cle: 'imprevus',
    intitule: 'Capacité à faire face aux imprévus',
    coefficient: 2,
    niveaux: {
      A: 'Anticipe les imprévus avant qu’ils ne surviennent.',
      B: 'Gère efficacement les imprévus lorsqu’ils se présentent.',
      C: 'Perd pied face à une crise complexe ou à l’accumulation de problèmes.',
      D: 'Ignore le problème ou prend des décisions qui aggravent la situation initiale.',
    },
    niveauxDeLAgent: {
      A: 'J’anticipe les imprévus avant qu’ils ne surviennent.',
      B: 'Je gère efficacement les imprévus lorsqu’ils se présentent.',
      C: 'Je perds pied face à une crise complexe ou à l’accumulation de problèmes.',
      D: 'J’ignore le problème ou je prends des décisions qui aggravent la situation initiale.',
    },
  },
  {
    cle: 'assiduite',
    intitule: 'Ponctualité, absentéisme et assiduité',
    coefficient: 2,
    niveaux: {
      A: 'Assiduité et ponctualité remarquables, ne quitte son lieu de travail qu’exceptionnellement.',
      B: 'Absences et retards rares, assiduité et ponctualité constantes.',
      C: 'Quelques absences et retards, perd parfois son temps dans la journée.',
      D: 'Beaucoup d’absences et de retards, ne se consacre jamais à son travail.',
    },
    niveauxDeLAgent: {
      A: 'Mon assiduité et ma ponctualité sont remarquables, je ne quitte mon lieu de travail qu’exceptionnellement.',
      B: 'Mes absences et mes retards sont rares, mon assiduité et ma ponctualité constantes.',
      C: 'J’ai quelques absences et retards, je perds parfois mon temps dans la journée.',
      D: 'J’ai beaucoup d’absences et de retards, je ne me consacre jamais à mon travail.',
    },
  },
  {
    cle: 'resolution',
    intitule: 'Capacité de résolution de problèmes',
    coefficient: 5,
    niveaux: {
      A: 'Identifie la cause profonde du problème, propose des solutions innovantes.',
      B: 'Autonome dans la résolution de la plupart des problèmes de son domaine d’expertise.',
      C: 'A souvent besoin d’un appui pour structurer son approche de résolution.',
      D: 'Évite de prendre en charge les problèmes ou réagit tardivement.',
    },
    niveauxDeLAgent: {
      A: 'J’identifie la cause profonde des problèmes et je propose des solutions innovantes.',
      B: 'Je suis autonome dans la résolution de la plupart des problèmes de mon domaine d’expertise.',
      C: 'J’ai souvent besoin d’un appui pour structurer mon approche de résolution.',
      D: 'J’évite de prendre en charge les problèmes ou je réagis tardivement.',
    },
  },
  // « Management et prise de décision » garde la clé de l'ancien critère
  // « Management », qui ne valait que pour le personnel cadre (ADR-0295).
  {
    cle: 'management',
    intitule: 'Management et prise de décision',
    coefficient: 6,
    niveaux: {
      A: 'Très fort ascendant, aptitude naturelle à diriger. Décide rapidement et à bon escient, assume ses décisions.',
      B: 'Son autorité est acceptée, se fait obéir. Prend les décisions nécessaires dans les délais.',
      C: 'Son autorité est souvent contestée. Hésite et reporte souvent ses décisions.',
      D: 'Aucune autorité, pratique le laisser-faire. Évite de décider ou prend des décisions inadaptées.',
    },
    niveauxDeLAgent: {
      A: 'J’ai un très fort ascendant et une aptitude naturelle à diriger. Je décide rapidement et à bon escient, j’assume mes décisions.',
      B: 'Mon autorité est acceptée, je me fais obéir. Je prends les décisions nécessaires dans les délais.',
      C: 'Mon autorité est souvent contestée. J’hésite et je reporte souvent mes décisions.',
      D: 'Je n’ai aucune autorité, je pratique le laisser-faire. J’évite de décider ou je prends des décisions inadaptées.',
    },
    manageriale: true,
  },
  {
    cle: 'accompagnement',
    intitule: 'Développement professionnel – Accompagnement et feedback',
    coefficient: 5,
    niveaux: {
      A: 'Accompagne activement chaque collaborateur, donne des retours réguliers, constructifs et justes.',
      B: 'Accompagne ses collaborateurs et donne des retours lorsque c’est nécessaire.',
      C: 'Accompagnement limité, retours rares ou peu utiles.',
      D: 'Aucun accompagnement ni retour, ne se soucie pas de la progression de son équipe.',
    },
    niveauxDeLAgent: {
      A: 'J’accompagne activement chaque collaborateur, je donne des retours réguliers, constructifs et justes.',
      B: 'J’accompagne mes collaborateurs et je donne des retours lorsque c’est nécessaire.',
      C: 'Mon accompagnement est limité, mes retours sont rares ou peu utiles.',
      D: 'Je n’apporte ni accompagnement ni retour, je ne me soucie pas de la progression de mon équipe.',
    },
    manageriale: true,
  },
  {
    cle: 'delegation',
    intitule: 'Délégation',
    coefficient: 3,
    niveaux: {
      A: 'Délègue judicieusement selon les compétences de chaque personne et assure le suivi.',
      B: 'Délègue correctement les tâches courantes.',
      C: 'Délègue peu ou mal, tendance à tout faire soi-même.',
      D: 'Ne délègue pas, ou se décharge sans suivi.',
    },
    niveauxDeLAgent: {
      A: 'Je délègue judicieusement selon les compétences de chaque personne et j’assure le suivi.',
      B: 'Je délègue correctement les tâches courantes.',
      C: 'Je délègue peu ou mal, j’ai tendance à tout faire moi-même.',
      D: 'Je ne délègue pas, ou je me décharge sans suivi.',
    },
    manageriale: true,
  },
  {
    cle: 'cohesion',
    intitule: 'Motivation et cohésion d’équipe',
    coefficient: 4,
    niveaux: {
      A: 'Crée une forte dynamique collective, l’équipe est soudée et engagée.',
      B: 'Maintient un bon climat de travail.',
      C: 'Climat d’équipe tendu ou démotivé par moments.',
      D: 'Équipe démotivée et divisée, climat dégradé.',
    },
    niveauxDeLAgent: {
      A: 'Je crée une forte dynamique collective, mon équipe est soudée et engagée.',
      B: 'Je maintiens un bon climat de travail.',
      C: 'Par moments, le climat de mon équipe est tendu ou l’équipe démotivée.',
      D: 'Mon équipe est démotivée et divisée, le climat est dégradé.',
    },
    manageriale: true,
  },
  {
    cle: 'exemplarite',
    intitule: 'Exemplarité',
    coefficient: 2,
    niveaux: {
      A: 'Modèle pour son équipe dans son comportement et son engagement.',
      B: 'Adopte un comportement cohérent avec ce qui est demandé à son équipe.',
      C: 'Exemplarité inégale, décalage entre ses paroles et ses actes.',
      D: 'Comportement contraire à ce qui est exigé de son équipe.',
    },
    niveauxDeLAgent: {
      A: 'Mon comportement et mon engagement sont un modèle pour mon équipe.',
      B: 'J’adopte un comportement cohérent avec ce que je demande à mon équipe.',
      C: 'Mon exemplarité est inégale, il y a un décalage entre mes paroles et mes actes.',
      D: 'Mon comportement est contraire à ce que j’exige de mon équipe.',
    },
    manageriale: true,
  },
];

/**
 * Les compétences de la fiche d'un agent : les dix de tout le personnel,
 * et les cinq compétences managériales quand l'agent encadre une équipe
 * (ADR-0295).
 */
export const competencesDe = (encadreUneEquipe: boolean): readonly Competence[] =>
  COMPETENCES.filter((c) => !c.manageriale || encadreUneEquipe);

/** Les points forts et les points faibles du bilan global. */
export interface PointsDuBilan {
  forts: string[];
  faibles: string[];
}

/**
 * Le bilan global se lit dans la grille des compétences (ADR-0292) : une
 * compétence notée A donne un point fort, une compétence notée C ou D un
 * point faible, avec la phrase de son niveau, dans l'ordre de la grille. Le
 * niveau B n'en donne pas. Les compétences managériales comptent quand
 * l'agent encadre une équipe (ADR-0295).
 */
export function pointsDuBilan(
  competences: Partial<Record<CleDeCompetence, Niveau | null>>,
  encadreUneEquipe: boolean,
): PointsDuBilan {
  const points: PointsDuBilan = { forts: [], faibles: [] };
  for (const c of competencesDe(encadreUneEquipe)) {
    const niveau = competences[c.cle];
    if (niveau === 'A') points.forts.push(c.niveaux.A);
    else if (niveau === 'C' || niveau === 'D') points.faibles.push(c.niveaux[niveau]);
  }
  return points;
}

// ──────────────────────────────────────────────── les notes sur 100 (ADR-0322)

/** Ce que vaut chaque lettre, sur 100. */
export const POINTS_DU_NIVEAU: Record<Niveau, number> = { A: 100, B: 75, C: 50, D: 25 };

/**
 * Les deux notes de la grille : celle des dix compétences de tout le
 * personnel, et, à part, celle des capacités managériales, quand l'agent
 * encadre une équipe.
 */
export const NOTES_DE_LA_GRILLE = ['competences', 'manageriales'] as const;
export type NoteDeLaGrille = (typeof NOTES_DE_LA_GRILLE)[number];

export const LIBELLES_DES_NOTES: Record<NoteDeLaGrille, string> = {
  competences: 'Note des compétences tech. et soft skills',
  manageriales: 'Note des capacités managériales',
};

type NiveauxDesCompetences = Partial<Record<CleDeCompetence, Niveau | null>>;

/**
 * La note sur 100 d'un groupe de compétences : la moyenne des points de
 * leurs niveaux, chacun compté autant de fois que son coefficient. `null`
 * tant qu'une compétence du groupe n'est pas notée.
 */
export function noteSur100(
  groupe: readonly Competence[],
  niveaux: NiveauxDesCompetences,
): number | null {
  let points = 0;
  let coefficients = 0;
  for (const c of groupe) {
    const niveau = niveaux[c.cle];
    if (!niveau) return null;
    points += POINTS_DU_NIVEAU[niveau] * c.coefficient;
    coefficients += c.coefficient;
  }
  return coefficients > 0 ? points / coefficients : null;
}

/**
 * Le poids d'une compétence, tel que la fiche l'affiche (ADR-0336) : son
 * coefficient en pour cent, 6 devenant 60 %. Les notes se calculent
 * toujours avec les coefficients : les multiplier tous par dix ne change
 * aucune moyenne.
 */
export const poidsDeLaCompetence = (c: Pick<Competence, 'coefficient'>): number =>
  c.coefficient * 10;

/** Une ligne du relevé des compétences : les points de l'agent et du N+1. */
export interface LigneDesCompetences {
  competence: Competence;
  /** Son numéro dans la grille : 11 à 15 pour les compétences managériales. */
  rang: number;
  agent: number | null;
  n1: number | null;
}

/** Un groupe du relevé, ses lignes, et sa note sur 100 chez l'agent et chez le N+1. */
export interface GroupeDuReleve {
  note: NoteDeLaGrille;
  lignes: LigneDesCompetences[];
  notes: { agent: number | null; n1: number | null };
}

/**
 * Le relevé des notes des compétences (ADR-0322) : les points de chaque
 * compétence, puis la note sur 100 de son groupe, chez l'agent et, avec
 * `n1`, chez le N+1. Les capacités managériales font leur propre groupe,
 * quand l'agent encadre une équipe.
 */
export function releveDesCompetences(
  agent: NiveauxDesCompetences,
  n1: NiveauxDesCompetences | null,
  encadreUneEquipe: boolean,
): GroupeDuReleve[] {
  const liste = competencesDe(encadreUneEquipe);
  const points = (niveau: Niveau | null | undefined) => (niveau ? POINTS_DU_NIVEAU[niveau] : null);
  return NOTES_DE_LA_GRILLE.map((note) => {
    const groupe = liste.filter((c) => (note === 'manageriales') === Boolean(c.manageriale));
    return {
      note,
      lignes: groupe.map((competence) => ({
        competence,
        rang: liste.indexOf(competence) + 1,
        agent: points(agent[competence.cle]),
        n1: n1 ? points(n1[competence.cle]) : null,
      })),
      notes: { agent: noteSur100(groupe, agent), n1: n1 ? noteSur100(groupe, n1) : null },
    };
  }).filter((g) => g.lignes.length > 0);
}

export const PERSONNELS_DE_LA_FICHE = ['cadre', 'non_cadre'] as const;
export type PersonnelDeLaFiche = (typeof PERSONNELS_DE_LA_FICHE)[number];

/** Le personnel de la fiche d'un agent : cadre, sinon non cadre, statut inconnu compris. */
export const personnelDeLaFiche = (statut: PersonnelDeLaFiche | null): PersonnelDeLaFiche =>
  statut === 'cadre' ? 'cadre' : 'non_cadre';

export const LIBELLES_DU_PERSONNEL: Record<PersonnelDeLaFiche, string> = {
  cadre: 'Cadre',
  non_cadre: 'Non-cadre',
};

/** La synthèse générale du N+1, dans la partie réservée à la hiérarchie. */
export const SYNTHESE_GENERALE: readonly {
  cle: 'comprehension' | 'tenue';
  intitule: string;
  niveaux: Record<Niveau, string>;
}[] = [
  {
    cle: 'comprehension',
    intitule: 'Compréhension du poste',
    niveaux: {
      A: 'Connaît parfaitement le poste de travail.',
      B: 'Connaît assez bien le poste de travail.',
      C: 'Connaît à peine le poste de travail.',
      D: 'Ne connaît pas le poste de travail.',
    },
  },
  {
    cle: 'tenue',
    intitule: 'Tenue du poste',
    niveaux: {
      A: 'Tient parfaitement le poste.',
      B: 'Tient correctement le poste.',
      C: 'A besoin d’un suivi pour tenir le poste.',
      D: 'N’est pas à l’aise dans le poste.',
    },
  },
];

/*
   Une question peut se répondre en puces, une par ligne (`puces`), ou
   d'abord par oui ou par non, puis, si oui, en puces (`ouiNon`, la clé du
   choix) (ADR-0238). Une question en texte libre peut demander une phrase
   au moins (`unePhrase`, ADR-0320).
*/

/** Le récapitulatif de l'année, rempli par l'agent. */
export const QUESTIONS_DU_BILAN = [
  { cle: 'vecu', question: 'Comment avez-vous vécu l’année ?', unePhrase: true },
  {
    cle: 'difficultes',
    question: 'Avez-vous rencontré des difficultés dans vos tâches ? Si oui, lesquelles ?',
    ouiNon: 'aDesDifficultes',
  },
] as const;

/** Les préoccupations et les souhaits de l'agent. */
export const QUESTIONS_DES_SOUHAITS = [
  {
    cle: 'avenir',
    question: 'Comment envisagez-vous votre avenir professionnel ?',
    precision: 'Évolution, mobilité…',
    unePhrase: true,
  },
  {
    cle: 'missions',
    question:
      'Quelles missions vous conviennent le mieux, et lesquelles souhaiteriez-vous développer ?',
    puces: true,
  },
  {
    cle: 'contraintes',
    question:
      'Quelles sont les principales difficultés ou contraintes que vous rencontrez dans votre travail ?',
    puces: true,
  },
  {
    cle: 'competencesInexploitees',
    question:
      'Y a-t-il des compétences ou des qualités qui ne sont pas assez exploitées dans votre poste ?',
    ouiNon: 'aDesCompetencesInexploitees',
  },
] as const;

/** Les longueurs que chaque champ accepte, en caractères. */
export const LONGUEURS_DE_LA_FICHE = {
  intitule: 600,
  /** Une réponse ou un commentaire. */
  texte: 2000,
  /** Une cellule d'un tableau : une formation, sa justification. */
  ligne: 300,
} as const;

/**
 * Une réponse en une phrase au moins (ADR-0320) : le vécu de l'année,
 * l'avenir professionnel et le bilan général du N+1 demandent 30
 * caractères. « RAS » ou un tiret ne suffisent plus.
 */
export const UNE_PHRASE = 30;

/**
 * La longueur d'une réponse, comptée comme la règle d'une phrase la compte :
 * sans les blancs du début et de la fin, une suite de blancs pour un seul.
 */
export const longueurDUneReponse = (texte: string): number =>
  texte.normalize('NFC').trim().replace(/\s+/g, ' ').length;

/** La réponse tient en une phrase au moins (ADR-0320). */
export const faitUnePhrase = (texte: string): boolean => longueurDUneReponse(texte) >= UNE_PHRASE;

/** La partie 8.2 de la fiche : le texte libre du N+1 (ADR-0320). */
export const BILAN_GENERAL_DU_N1 = 'Bilan général du N+1';

/** Au plus, dans les tableaux de la fiche. */
export const MAXIMUMS_DE_LA_FICHE = {
  objectifs: 12,
  objectifsAVenir: 10,
  formations: 6,
} as const;

/**
 * Les objectifs de l'année que fixe le N+1, pendant la campagne des
 * objectifs : trois au moins, cinq au plus (ADR-0239, ADR-0274). La fiche en
 * garde jusqu'à dix, la limite d'avant la règle.
 */
export const NOMBRE_D_OBJECTIFS_A_VENIR = { min: 3, max: 5 } as const;

const texte = z.string().max(LONGUEURS_DE_LA_FICHE.texte);
const ligne = z.string().max(LONGUEURS_DE_LA_FICHE.ligne);

/**
 * Un objectif de l'année évaluée, tel que la DCH l'a donné, ou que le N+1
 * l'a fixé pendant la campagne des objectifs, avec son échéance (ADR-0274).
 * Les objectifs n'ont plus d'indicateurs (ADR-0325) : ceux écrits avant
 * restent en base, et la lecture les laisse de côté.
 */
export const objectifEvalueSchema = z.object({
  id: z.uuid(),
  intitule: z.string().trim().min(1).max(LONGUEURS_DE_LA_FICHE.intitule),
  /** AAAA-MM-JJ. */
  echeance: z.iso.date().nullable().optional(),
});
export type ObjectifEvalue = z.infer<typeof objectifEvalueSchema>;

/** Ce que l'agent dit d'un objectif : sa note, de 4 à 1, dite de 100 à 25 (ADR-0323), ses résultats. */
export const appreciationDeLAgentSchema = z.preprocess(
  avecSaNote,
  z.object({
    note: noteDObjectifSchema.nullable(),
    resultats: texte,
    commentaire: texte,
  }),
);
export type AppreciationDeLAgent = z.infer<typeof appreciationDeLAgentSchema>;

/** Ce que le N+1 retient d'un objectif, après l'entretien : sa note, de 4 à 1, dite de 100 à 25 (ADR-0323). */
export const appreciationDuN1Schema = z.preprocess(
  avecSaNote,
  z.object({
    note: noteDObjectifSchema.nullable(),
    commentaire: texte,
  }),
);
export type AppreciationDuN1 = z.infer<typeof appreciationDuN1Schema>;

/**
 * L'auto-évaluation : tout ce que l'agent écrit. Une réponse en puces garde
 * une puce par ligne. Un choix oui ou non vaut `null` tant que l'agent n'a
 * pas choisi (ADR-0238).
 */
export const autoEvaluationSchema = z.object({
  vecu: texte,
  aDesDifficultes: z.boolean().nullable(),
  /** En puces, si oui. */
  difficultes: texte,
  /** Par objectif, sous son identifiant. */
  objectifs: z.record(z.uuid(), appreciationDeLAgentSchema),
  autresRealisations: texte,
  /**
   * Le niveau que l'agent se donne pour chaque compétence de sa grille
   * (ADR-0297). Absent d'une auto-évaluation écrite avant : vide.
   */
  competences: z.partialRecord(z.enum(CLES_DE_COMPETENCE), niveauSchema.nullable()).default({}),
  avenir: texte,
  /** En puces. */
  missions: texte,
  /** En puces. */
  contraintes: texte,
  aDesCompetencesInexploitees: z.boolean().nullable(),
  /** En puces, si oui. */
  competencesInexploitees: texte,
  autresCommentaires: texte,
});
export type AutoEvaluation = z.infer<typeof autoEvaluationSchema>;

/** Les choix oui ou non de l'auto-évaluation. */
export type ChoixDeLAuto = 'aDesDifficultes' | 'aDesCompetencesInexploitees';

/**
 * Les puces d'une réponse : ses lignes écrites, sans le tiret ou la puce
 * qu'un texte collé ou écrit avant les puces mettait en tête (ADR-0238).
 */
export const pucesDe = (texte: string): string[] =>
  texte
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*–]\s+/, '').trim())
    .filter(Boolean);

/**
 * Un objectif que fixe le N+1 (ADR-0274) : son intitulé, qui dit aussi le
 * résultat attendu, et son échéance, sans indicateur de réussite
 * (ADR-0325). Un brouillon écrit avant se relit sans le sien.
 */
export const objectifAVenirSchema = z.object({
  objectif: z.string().max(LONGUEURS_DE_LA_FICHE.intitule),
  /** AAAA-MM-JJ. */
  echeance: z.iso.date().nullable(),
});
export type ObjectifDeLAnneeAVenir = z.infer<typeof objectifAVenirSchema>;

/**
 * Les objectifs de l'année sans leurs lignes restées vides : une ligne
 * ajoutée puis laissée blanche ne part pas avec eux (ADR-0274).
 */
export const objectifsEcrits = (objectifs: readonly ObjectifDeLAnneeAVenir[]) =>
  objectifs.filter((o) => ecrite(o.objectif, o.echeance));

/**
 * Ce qui manque aux objectifs de l'année pour partir à l'agent (ADR-0274) :
 * de trois à cinq, chacun avec son intitulé et son échéance, dans l'année
 * (ADR-0325). Vide : ils peuvent partir.
 */
export function ceQuiManqueAuxObjectifs(
  objectifs: readonly ObjectifDeLAnneeAVenir[],
  annee: number,
): string[] {
  const manque: string[] = [];
  const ecrits = objectifsEcrits(objectifs);
  ecrits.forEach((o, i) => {
    const n = i + 1;
    if (!o.objectif.trim()) manque.push(`l’intitulé de l’objectif ${n}`);
    if (!o.echeance) manque.push(`l’échéance de l’objectif ${n}`);
    else if (!o.echeance.startsWith(`${annee}-`)) {
      manque.push(`l’échéance de l’objectif ${n} (en ${annee})`);
    }
  });
  if (ecrits.length < NOMBRE_D_OBJECTIFS_A_VENIR.min) {
    manque.push(`les objectifs (${NOMBRE_D_OBJECTIFS_A_VENIR.min} au moins)`);
  } else if (ecrits.length > NOMBRE_D_OBJECTIFS_A_VENIR.max) {
    manque.push(`les objectifs (${NOMBRE_D_OBJECTIFS_A_VENIR.max} au plus)`);
  }
  return manque;
}

export const formationSouhaiteeSchema = z.object({
  intitule: ligne,
  justification: ligne,
});
export type FormationSouhaitee = z.infer<typeof formationSouhaiteeSchema>;

/**
 * L'évaluation du N+1 : ce que l'agent lit aussi. Les points forts et les
 * points faibles du bilan global ne s'écrivent pas : ils se lisent dans la
 * grille des compétences (`pointsDuBilan`, ADR-0292). Une évaluation écrite
 * avant garde en base ses points forts, ses axes de développement et son
 * plan d'action : la lecture les laisse de côté.
 */
export const evaluationDuN1Schema = z.object({
  objectifs: z.record(z.uuid(), appreciationDuN1Schema),
  competences: z.partialRecord(z.enum(CLES_DE_COMPETENCE), niveauSchema.nullable()),
  formations: z.array(formationSouhaiteeSchema).max(MAXIMUMS_DE_LA_FICHE.formations),
  /** Le N+1 confirme avoir reçu l'agent en entretien (ADR-0265). */
  entretienConfirme: z.boolean().default(false),
  /**
   * AAAA-MM-JJ : le jour de l'entretien, entre la transmission de
   * l'auto-évaluation et le jour où l'évaluation part à l'agent (ADR-0265).
   */
  dateDeLEntretien: z.iso.date().nullable().default(null),
  /**
   * La moyenne des objectifs arrondie à 50 par le N+1, quand elle va de 37,5
   * à moins de 50, et pourquoi : la justification est obligatoire (ADR-0276,
   * ADR-0323).
   */
  arrondi: z.boolean().default(false),
  justificationDeLArrondi: texte.default(''),
});
export type EvaluationDuN1 = z.infer<typeof evaluationDuN1Schema>;

/** La partie strictement réservée à la hiérarchie : jamais lue par l'agent. */
export const partieReserveeSchema = z.object({
  comprehension: niveauSchema.nullable(),
  tenue: niveauSchema.nullable(),
  observations: texte,
});
export type PartieReservee = z.infer<typeof partieReserveeSchema>;

/** La question posée à l'agent au bas de son évaluation, avant de la valider (ADR-0294). */
export const QUESTION_DES_COMMENTAIRES =
  'Souhaitez-vous ajouter des commentaires à votre évaluation ?';

/**
 * Les commentaires de l'agent sur son évaluation, à la validation
 * (ADR-0294) : oui ou non, obligatoirement, puis, sur un oui, le texte. Le
 * N+1, le N+2 et la DCH les lisent une fois l'évaluation validée.
 */
export const commentairesDeLAgentSchema = z.object({
  aDesCommentaires: z.boolean().nullable(),
  commentaires: texte,
});
export type CommentairesDeLAgent = z.infer<typeof commentairesDeLAgentSchema>;

export const commentairesDeLAgentVides = (): CommentairesDeLAgent => ({
  aDesCommentaires: null,
  commentaires: '',
});

/**
 * Ce qui manque pour valider l'évaluation (ADR-0294) : la réponse à la
 * question, puis, sur un oui, les commentaires. Vide : elle peut se valider.
 */
export function ceQuiManqueALaValidation(c: CommentairesDeLAgent): string[] {
  if (c.aDesCommentaires === null) return ['la réponse sur les commentaires'];
  if (c.aDesCommentaires && !c.commentaires.trim()) return ['vos commentaires'];
  return [];
}

/** Les commentaires tels qu'ils se gardent à la validation : sur un non, pas de texte. */
export const commentairesValides = (c: CommentairesDeLAgent): CommentairesDeLAgent => ({
  aDesCommentaires: c.aDesCommentaires,
  commentaires: c.aDesCommentaires ? c.commentaires.trim() : '',
});

/**
 * Ce qui manque à une auto-évaluation pour partir au N+1 (ADR-0215,
 * ADR-0238), dans l'ordre de la fiche : les deux questions du
 * récapitulatif, le vécu de l'année en une phrase au moins (ADR-0320),
 * pour chaque objectif sa note et ses résultats obtenus, le
 * niveau de chaque compétence de sa grille, les managériales comprises quand
 * l'agent encadre une équipe (ADR-0297), puis les quatre questions des
 * préoccupations et des souhaits. Une question à choix demande oui ou non,
 * et, si oui, une puce au moins. Les commentaires, les autres réalisations
 * et les autres commentaires se remplissent s'il y a lieu. L'écran et l'API
 * appliquent la même règle.
 */
export function ceQuiManqueALAutoEvaluation(
  auto: AutoEvaluation,
  objectifs: readonly ObjectifEvalue[],
  encadreUneEquipe: boolean,
): string[] {
  const manque: string[] = [];
  const choix = (oui: boolean | null, texte: string, quoi: string) => {
    if (oui === null || (oui && pucesDe(texte).length === 0)) manque.push(quoi);
  };
  if (!faitUnePhrase(auto.vecu)) manque.push('le vécu de l’année');
  choix(auto.aDesDifficultes, auto.difficultes, 'les difficultés rencontrées');
  objectifs.forEach((o, i) => {
    const a = auto.objectifs[o.id];
    if ((a?.note ?? null) === null) manque.push(`la note de l’objectif ${i + 1}`);
    if (!a?.resultats.trim()) manque.push(`les résultats de l’objectif ${i + 1}`);
  });
  for (const c of competencesDe(encadreUneEquipe)) {
    if (!auto.competences[c.cle]) manque.push(`la compétence « ${c.intitule} »`);
  }
  if (!faitUnePhrase(auto.avenir)) manque.push('l’avenir professionnel');
  if (pucesDe(auto.missions).length === 0) manque.push('les missions');
  if (pucesDe(auto.contraintes).length === 0) manque.push('les contraintes du travail');
  choix(
    auto.aDesCompetencesInexploitees,
    auto.competencesInexploitees,
    'les compétences peu exploitées',
  );
  return manque;
}

/**
 * Les réponses obligatoires d'une auto-évaluation : six questions, deux par
 * objectif (ADR-0238), et une par compétence de la grille (ADR-0297).
 */
export const reponsesObligatoiresDeLAuto = (
  objectifs: readonly ObjectifEvalue[],
  encadreUneEquipe: boolean,
): number => 6 + 2 * objectifs.length + competencesDe(encadreUneEquipe).length;

/**
 * Le choix que donnait une réponse écrite avant les choix oui ou non
 * (ADR-0238) : rien d'écrit, pas de choix ; une réponse courte qui commence
 * par « Non », « Aucune », « Néant » ou « Rien », non ; une autre, oui.
 */
function choixDUneReponseEcrite(texte: string): boolean | null {
  const mots = texte
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z]+/)
    .filter(Boolean);
  if (mots.length === 0) return null;
  return !(mots.length <= 3 && ['non', 'aucun', 'aucune', 'neant', 'rien'].includes(mots[0]!));
}

/**
 * Une auto-évaluation relue depuis la base : un champ absent reprend sa
 * valeur vide, et un choix absent se déduit de la réponse écrite avant les
 * choix oui ou non (ADR-0238).
 */
export function autoEvaluationRelue(lue: Partial<AutoEvaluation>): AutoEvaluation {
  const auto = { ...autoEvaluationVide(), ...lue };
  return {
    ...auto,
    aDesDifficultes: auto.aDesDifficultes ?? choixDUneReponseEcrite(auto.difficultes),
    aDesCompetencesInexploitees:
      auto.aDesCompetencesInexploitees ?? choixDUneReponseEcrite(auto.competencesInexploitees),
  };
}

/**
 * L'auto-évaluation telle qu'elle part au N+1 : une réponse en puces sans
 * ses lignes vides, et, sur un non, sans la liste écrite avant de changer
 * d'avis (ADR-0238).
 */
export function autoEvaluationTransmise(auto: AutoEvaluation): AutoEvaluation {
  const enPuces = (texte: string) => pucesDe(texte).join('\n');
  return {
    ...auto,
    difficultes: auto.aDesDifficultes ? enPuces(auto.difficultes) : '',
    missions: enPuces(auto.missions),
    contraintes: enPuces(auto.contraintes),
    competencesInexploitees: auto.aDesCompetencesInexploitees
      ? enPuces(auto.competencesInexploitees)
      : '',
  };
}

/**
 * Ce qui manque à l'évaluation du N+1 pour partir à l'agent (ADR-0216), dans
 * l'ordre de la fiche : la note de chaque objectif (ADR-0275), la
 * justification d'une moyenne arrondie à 50 (ADR-0276), chaque compétence
 * (les compétences managériales comprises quand l'agent encadre une équipe,
 * ADR-0295), la synthèse générale de la partie réservée et son bilan
 * général, en une phrase au moins (ADR-0320), puis l'entretien : sa
 * confirmation et sa date (ADR-0265). Avec `entretien`, la date doit tomber
 * entre la transmission de l'auto-évaluation (`du`) et le jour même (`au`).
 * Les points forts et les points faibles suivent la grille (ADR-0292) ; les
 * formations se remplissent s'il y a lieu.
 */
export function ceQuiManqueALEvaluationDuN1(
  evaluation: EvaluationDuN1,
  reservee: PartieReservee,
  objectifs: readonly ObjectifEvalue[],
  encadreUneEquipe: boolean,
  entretien?: { du: string | null; au: string },
): string[] {
  const manque: string[] = [];
  objectifs.forEach((o, i) => {
    if ((evaluation.objectifs[o.id]?.note ?? null) === null) {
      manque.push(`la note de l’objectif ${i + 1}`);
    }
  });
  // Arrondie à 50, la moyenne demande pourquoi (ADR-0276).
  if (arrondiDeLEvaluation(evaluation, objectifs) && !evaluation.justificationDeLArrondi.trim()) {
    manque.push('la justification de l’arrondi');
  }
  for (const c of competencesDe(encadreUneEquipe)) {
    if (!evaluation.competences[c.cle]) {
      manque.push(`la compétence « ${c.intitule} »`);
    }
  }
  for (const c of SYNTHESE_GENERALE) {
    if (!reservee[c.cle]) manque.push(`la ${c.intitule.toLocaleLowerCase('fr')}`);
  }
  if (!faitUnePhrase(reservee.observations)) manque.push('le bilan général');
  const le = evaluation.dateDeLEntretien;
  if (!evaluation.entretienConfirme) {
    manque.push('la confirmation de l’entretien');
  } else if (
    !le ||
    (entretien && ((entretien.du !== null && le < entretien.du) || le > entretien.au))
  ) {
    manque.push('la date de l’entretien');
  }
  return manque;
}

/** Une case écrite : un texte qui n'est pas que des blancs, une date. */
const ecrite = (...cases: (string | null)[]) => cases.some((c) => c !== null && c.trim() !== '');

/**
 * Le tableau des formations sans ses lignes restées vides : une ligne
 * ajoutée puis laissée blanche ne part pas avec l'évaluation transmise.
 */
export function sansLignesVides(e: EvaluationDuN1): EvaluationDuN1 {
  return {
    ...e,
    formations: e.formations.filter((f) => ecrite(f.intitule, f.justification)),
  };
}

export const autoEvaluationVide = (): AutoEvaluation => ({
  vecu: '',
  aDesDifficultes: null,
  difficultes: '',
  objectifs: {},
  autresRealisations: '',
  competences: {},
  avenir: '',
  missions: '',
  contraintes: '',
  aDesCompetencesInexploitees: null,
  competencesInexploitees: '',
  autresCommentaires: '',
});

export const evaluationDuN1Vide = (): EvaluationDuN1 => ({
  objectifs: {},
  competences: {},
  formations: [],
  entretienConfirme: false,
  dateDeLEntretien: null,
  arrondi: false,
  justificationDeLArrondi: '',
});

export const partieReserveeVide = (): PartieReservee => ({
  comprehension: null,
  tenue: null,
  observations: '',
});

/** Le nom du PDF d'une fiche : « fiche-entretien-2026-EMP-002.pdf ». */
export function nomDeLaFiche(annee: number, matricule: string | null, complete = false): string {
  const sans = (matricule ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const net = sans.replace(/[^A-Za-z0-9-]/g, '_');
  return `fiche-entretien-${annee}${net ? `-${net}` : ''}${complete ? '-complete' : ''}.pdf`;
}

/** Le nom du PDF de l'auto-évaluation : « auto-evaluation-2026-EMP-002.pdf » (ADR-0303). */
export function nomDeLAutoEvaluation(annee: number, matricule: string | null): string {
  return nomDeLaFiche(annee, matricule).replace(/^fiche-entretien-/, 'auto-evaluation-');
}

// ──────────────────────────────────────────────── le relevé des notes (ADR-0275)

/** La moyenne des notes du N+1, sur les objectifs de la fiche. */
export const moyenneDuN1 = (
  evaluation: EvaluationDuN1,
  objectifs: readonly ObjectifEvalue[],
): number | null => moyenneDesNotes(objectifs.map((o) => evaluation.objectifs[o.id]?.note ?? null));

/**
 * Vrai si la moyenne du N+1 est arrondie à 50 : le N+1 l'a demandé, et la
 * moyenne va de 37,5 à moins de 50. Hors de là, la demande reste sans effet.
 */
export const arrondiDeLEvaluation = (
  evaluation: EvaluationDuN1,
  objectifs: readonly ObjectifEvalue[],
): boolean => evaluation.arrondi && arrondiPossible(moyenneDuN1(evaluation, objectifs));

/**
 * L'évaluation telle qu'elle part à l'agent, pour l'arrondi (ADR-0276) : un
 * arrondi que la moyenne ne permet plus tombe, avec sa justification.
 */
export function avecSonArrondi(
  evaluation: EvaluationDuN1,
  objectifs: readonly ObjectifEvalue[],
): EvaluationDuN1 {
  return arrondiDeLEvaluation(evaluation, objectifs)
    ? evaluation
    : { ...evaluation, arrondi: false, justificationDeLArrondi: '' };
}

/** Un objectif dans le relevé : sa note à l'auto-évaluation, et chez le N+1. */
export interface LigneDuReleve {
  objectif: ObjectifEvalue;
  agent: NoteDObjectif | null;
  n1: NoteDObjectif | null;
}

/**
 * Le relevé des notes obtenues, comme celui de l'ancienne grille du
 * personnel non cadre : la note de chaque objectif, à l'auto-évaluation et
 * chez le N+1, puis la moyenne de chaque colonne, sur 100 (ADR-0323). Celle
 * du N+1, arrondie à 50, devient la moyenne retenue (ADR-0276). Sans
 * `evaluation`, la partie de l'agent seule.
 */
export function releveDesObjectifs(
  objectifs: readonly ObjectifEvalue[],
  auto: AutoEvaluation,
  evaluation: EvaluationDuN1 | null,
): {
  lignes: LigneDuReleve[];
  moyennes: { agent: number | null; n1: number | null };
  /** La moyenne du N+1 arrondie à 50 ; `false` sans arrondi. */
  arrondi: boolean;
} {
  const lignes = objectifs.map((objectif) => ({
    objectif,
    agent: auto.objectifs[objectif.id]?.note ?? null,
    n1: evaluation?.objectifs[objectif.id]?.note ?? null,
  }));
  return {
    lignes,
    moyennes: {
      agent: moyenneDesNotes(lignes.map((l) => l.agent)),
      n1: evaluation ? moyenneDesNotes(lignes.map((l) => l.n1)) : null,
    },
    arrondi: evaluation ? arrondiDeLEvaluation(evaluation, objectifs) : false,
  };
}

// ──────────────────────────────────────────────── la note obtenue (ADR-0323)

/** Les parts de la note obtenue, dans l'ordre de la fiche. */
export const PARTS_DE_LA_NOTE = ['objectifs', 'competences', 'manageriales'] as const;
export type PartDeLaNote = (typeof PARTS_DE_LA_NOTE)[number];

export const LIBELLES_DES_PARTS: Record<PartDeLaNote, string> = {
  objectifs: 'Objectifs',
  competences: 'Compétences techniques et soft skills',
  manageriales: 'Capacités managériales',
};

/**
 * Le poids de chaque part dans la note obtenue, en pour cent (ADR-0323) :
 * avec des objectifs, 40 pour les objectifs et 60 pour les compétences, ou
 * 45 et 15 pour les capacités managériales quand l'agent encadre une équipe ;
 * sans objectif, 100 pour les compétences, ou 75 et 25.
 */
export function poidsDeLaNote(
  avecObjectifs: boolean,
  encadreUneEquipe: boolean,
): Partial<Record<PartDeLaNote, number>> {
  if (avecObjectifs) {
    return encadreUneEquipe
      ? { objectifs: 40, competences: 45, manageriales: 15 }
      : { objectifs: 40, competences: 60 };
  }
  return encadreUneEquipe ? { competences: 75, manageriales: 25 } : { competences: 100 };
}

/** Une part de la note obtenue : sa note sur 100, et son poids en pour cent. */
export interface PartObtenue {
  part: PartDeLaNote;
  note: number | null;
  poids: number;
}

/**
 * La note obtenue, sur 100, dans la synthèse de l'évaluation (ADR-0323) : la
 * moyenne des objectifs chez le N+1, la moyenne retenue quand elle est
 * arrondie à 50 ; la note des compétences ; celle des capacités managériales
 * quand l'agent encadre une équipe. Chacune compte selon son poids. `null`
 * tant qu'une part attend sa note.
 */
export function noteObtenue(
  objectifs: readonly ObjectifEvalue[],
  evaluation: EvaluationDuN1,
  encadreUneEquipe: boolean,
): { parts: PartObtenue[]; note: number | null } {
  return noteDesParts(
    {
      objectifs: arrondiDeLEvaluation(evaluation, objectifs)
        ? MOYENNE_D_ATTEINTE
        : moyenneDuN1(evaluation, objectifs),
      competences: noteSur100(
        COMPETENCES.filter((c) => !c.manageriale),
        evaluation.competences,
      ),
      manageriales: noteSur100(
        COMPETENCES.filter((c) => c.manageriale),
        evaluation.competences,
      ),
    },
    objectifs.length > 0,
    encadreUneEquipe,
  );
}

/**
 * La même note, calculée sur l'auto-évaluation : les mêmes parts et les
 * mêmes poids, avec les notes que l'agent s'est données (ADR-0332). La
 * synthèse des évaluations la compare à celle du N+1.
 */
export function noteDeLAgent(
  objectifs: readonly ObjectifEvalue[],
  auto: AutoEvaluation,
  encadreUneEquipe: boolean,
): { parts: PartObtenue[]; note: number | null } {
  return noteDesParts(
    {
      objectifs: moyenneDesNotes(objectifs.map((o) => auto.objectifs[o.id]?.note ?? null)),
      competences: noteSur100(
        COMPETENCES.filter((c) => !c.manageriale),
        auto.competences,
      ),
      manageriales: noteSur100(
        COMPETENCES.filter((c) => c.manageriale),
        auto.competences,
      ),
    },
    objectifs.length > 0,
    encadreUneEquipe,
  );
}

/** Les parts d'une note, chacune selon son poids ; `null` tant qu'une part attend sa note. */
function noteDesParts(
  notes: Record<PartDeLaNote, number | null>,
  avecObjectifs: boolean,
  encadreUneEquipe: boolean,
): { parts: PartObtenue[]; note: number | null } {
  const poids = poidsDeLaNote(avecObjectifs, encadreUneEquipe);
  const parts = PARTS_DE_LA_NOTE.flatMap((part) => {
    const p = poids[part];
    return p === undefined ? [] : [{ part, note: notes[part], poids: p }];
  });
  const complete = parts.every((p) => p.note !== null);
  return {
    parts,
    note: complete ? parts.reduce((total, p) => total + (p.note ?? 0) * p.poids, 0) / 100 : null,
  };
}

/** Un poids à la française : « 40 % », l'espace insécable. */
export const poidsEnChiffres = (poids: number): string => `${poids} %`;
