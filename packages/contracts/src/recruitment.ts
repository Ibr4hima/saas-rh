import { z } from 'zod';
import { contractTypeSchema } from './employees';

// ---------- Offres d'emploi ----------

export const jobStatusSchema = z.enum(['draft', 'published', 'closed']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

const trimmed = (max: number) => z.string().trim().min(1).max(max);

/* ---------- Le profil recherché ----------
   Tout se choisit dans une liste, rien ne se tape : une offre se lit d'un
   coup d'œil, se compare à la suivante, et ne porte pas « Bac +3 » ici et
   « BAC+3 » là. */

export const NIVEAUX_ETUDES = ['bac1', 'bac2', 'bac3', 'bac4', 'bac5', 'bac5plus'] as const;
export const niveauEtudesSchema = z.enum(NIVEAUX_ETUDES);
export type NiveauEtudes = z.infer<typeof niveauEtudesSchema>;
export const NIVEAU_ETUDES_LABELS: Record<NiveauEtudes, string> = {
  bac1: 'Bac+1',
  bac2: 'Bac+2',
  bac3: 'Bac+3',
  bac4: 'Bac+4',
  bac5: 'Bac+5',
  bac5plus: 'Au-delà de Bac+5',
};

/** Années d'expérience minimum, par paliers ; 10 vaut « 10 ans et plus ». */
export const EXPERIENCES_MIN = [0, 1, 2, 3, 5, 7, 10] as const;
export function libelleExperience(ans: number): string {
  if (ans === 0) return 'Aucune';
  if (ans >= 10) return '10 ans et plus';
  return ans === 1 ? '1 an' : `${ans} ans`;
}

/** Les langues qu'une offre peut exiger, dans l'ordre où on les propose. */
export const LANGUES = ['en', 'zh', 'es', 'ar', 'it'] as const;
export const langueSchema = z.enum(LANGUES);
export type Langue = z.infer<typeof langueSchema>;
export const LANGUE_LABELS: Record<Langue, string> = {
  en: 'Anglais',
  zh: 'Mandarin',
  es: 'Espagnol',
  ar: 'Arabe',
  it: 'Italien',
};

/**
 * Le français, exigé sur toute offre (ADR-0182) : il ouvre la liste, coché,
 * et ne s'enregistre pas.
 */
export const FRANCAIS = 'Français';

/** Le niveau exigé dans une langue, du plus simple au plus exigeant (ADR-0184). */
export const NIVEAUX_LANGUE = ['intermediaire', 'courant', 'bilingue'] as const;
export const niveauLangueSchema = z.enum(NIVEAUX_LANGUE);
export type NiveauLangue = z.infer<typeof niveauLangueSchema>;
export const NIVEAU_LANGUE_LABELS: Record<NiveauLangue, string> = {
  intermediaire: 'Intermédiaire',
  courant: 'Courant',
  bilingue: 'Bilingue',
};

/** Ce qu'on exige dans une langue : l'oral, l'écrit, la compréhension. */
export const COMPETENCES_LANGUE = ['oral', 'ecrit', 'comprehension'] as const;
export type CompetenceLangue = (typeof COMPETENCES_LANGUE)[number];
export const COMPETENCE_LANGUE_LABELS: Record<CompetenceLangue, string> = {
  oral: 'Oral',
  ecrit: 'Écrit',
  comprehension: 'Compréhension',
};

/** Les niveaux d'une langue : chacun se précise, ou non (ADR-0184). */
export const niveauxLangueSchema = z.object({
  oral: niveauLangueSchema.optional(),
  ecrit: niveauLangueSchema.optional(),
  comprehension: niveauLangueSchema.optional(),
});
export type NiveauxLangue = z.infer<typeof niveauxLangueSchema>;

/** Une langue exigée en plus du français, et les niveaux qu'on en précise. */
export const langueExigeeSchema = z.object({
  langue: langueSchema,
  niveaux: niveauxLangueSchema.default({}),
});
export type LangueExigee = z.infer<typeof langueExigeeSchema>;

/** Une langue de l'offre, et les niveaux précisés ; une offre ancienne n'en a pas. */
export interface LangueDeLOffre {
  langue: Langue;
  niveaux: NiveauxLangue;
}

/**
 * Les langues d'une offre telles que la base les garde : les codes, puis les
 * niveaux. Un niveau qui n'est plus proposé (« Notions », ADR-0184) se lit
 * comme non précisé.
 */
export function languesDeLOffre(
  codes: readonly string[],
  niveaux: Partial<Record<string, unknown>>,
): LangueDeLOffre[] {
  return codes.map((code) => {
    const lus = (niveaux[code] ?? {}) as Record<string, unknown>;
    const precises: NiveauxLangue = {};
    for (const c of COMPETENCES_LANGUE) {
      const n = niveauLangueSchema.safeParse(lus[c]);
      if (n.success) precises[c] = n.data;
    }
    return { langue: code as Langue, niveaux: precises };
  });
}

/**
 * Les contrats qu'une offre propose. Le consultant et le détachement restent
 * des contrats d'agent, mais ne se recrutent pas par une offre publiée.
 */
export const jobContractTypeSchema = z.enum(['cdi', 'cdd', 'stage']);

/** La durée ne se demande qu'aux contrats qui en ont une. */
export const CONTRATS_A_DUREE: readonly string[] = ['cdd', 'stage'];
export const DUREES_MOIS = [3, 6, 12, 18, 24] as const;

/** Une langue par entrée, dans l'ordre de la liste, quel que soit l'ordre des clics. */
const languesSchema = z
  .array(langueExigeeSchema)
  .max(LANGUES.length)
  .transform((l) =>
    LANGUES.map((code) => l.find((x) => x.langue === code)).filter(
      (x): x is LangueExigee => x !== undefined,
    ),
  );

/** L'expérience pour le poste ne dépasse pas l'expérience minimum (ADR-0182). */
export function experiencePosteAdmise(experienceMin: number | null, poste: number | null): boolean {
  return experienceMin === null || poste === null || poste <= experienceMin;
}

export const createJobPostingSchema = z.object({
  title: trimmed(140),
  description: trimmed(20_000),
  orgUnitId: z
    .uuid()
    .nullish()
    .or(z.literal('').transform(() => undefined)),
  contractType: jobContractTypeSchema,
  location: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === '' ? undefined : v))
    .optional(),
  deadline: z.iso
    .date()
    .or(z.literal('').transform(() => undefined))
    .optional(),
  requiredDocuments: z.array(trimmed(60)).max(5).default([]),
  niveauEtudes: niveauEtudesSchema,
  experienceMin: z.literal(EXPERIENCES_MIN),
  experiencePoste: z.literal(EXPERIENCES_MIN),
  langues: languesSchema.default([]),
  /** Exigée pour un CDD ou un stage, ignorée pour les autres contrats. */
  dureeMois: z.literal(DUREES_MOIS).nullish(),
});
export type CreateJobPostingInput = z.infer<typeof createJobPostingSchema>;

export const updateJobPostingSchema = z.object({
  title: trimmed(140).optional(),
  description: trimmed(20_000).optional(),
  orgUnitId: z.uuid().nullable().optional(),
  contractType: jobContractTypeSchema.optional(),
  location: z.string().trim().max(120).nullable().optional(),
  deadline: z.iso.date().nullable().optional(),
  requiredDocuments: z.array(trimmed(60)).max(5).optional(),
  niveauEtudes: niveauEtudesSchema.optional(),
  experienceMin: z.literal(EXPERIENCES_MIN).optional(),
  experiencePoste: z.literal(EXPERIENCES_MIN).optional(),
  langues: languesSchema.optional(),
  dureeMois: z.literal(DUREES_MOIS).nullable().optional(),
  status: jobStatusSchema.optional(),
});
export type UpdateJobPostingInput = z.infer<typeof updateJobPostingSchema>;

export interface JobPostingView {
  id: string;
  /** OFF-AAAA-NNN : ce qu'on cite dans un courrier ou une relance. */
  reference: string;
  title: string;
  description: string;
  orgUnitId: string | null;
  orgUnitName: string | null;
  contractType: string;
  location: string | null;
  deadline: string | null;
  requiredDocuments: string[];
  /** Null sur une offre antérieure au profil recherché. */
  niveauEtudes: NiveauEtudes | null;
  experienceMin: number | null;
  /** Null sur une offre antérieure à l'ADR-0182. */
  experiencePoste: number | null;
  /** Les langues exigées en plus du français. */
  langues: LangueDeLOffre[];
  dureeMois: number | null;
  status: JobStatus;
  publicSlug: string;
  createdAt: string;
  /** Null tant qu'elle n'a jamais été publiée. */
  publishedAt: string | null;
  /** Nombre de candidatures par étape (pour la liste des offres). */
  applicationCounts: Record<string, number>;
}

// ---------- Pipeline de candidatures ----------

export const applicationStageSchema = z.enum([
  'received',
  'screening',
  'interview',
  'offer',
  'hired',
  'rejected',
]);
export type ApplicationStage = z.infer<typeof applicationStageSchema>;

export const APPLICATION_STAGES: ApplicationStage[] = [
  'received',
  'screening',
  'interview',
  'offer',
  'hired',
  'rejected',
];

/**
 * Suppression d'offres, une ou plusieurs.
 *
 * Une offre qui a reçu des candidatures n'est PAS supprimable : les dossiers
 * déposés appartiennent à des personnes, et les effacer par ricochet en
 * fermant une campagne serait une perte silencieuse. Ces offres-là se ferment.
 */
export const deleteJobPostingsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(50),
});
export type DeleteJobPostingsInput = z.infer<typeof deleteJobPostingsSchema>;

export interface DeleteJobPostingsResult {
  deleted: number;
  skipped: { id: string; title: string; reason: string }[];
}

export const updateApplicationSchema = z.object({
  stage: applicationStageSchema,
});
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;

/**
 * Des candidatures non retenues, une ou plusieurs : les reconsidérer, ou les
 * supprimer définitivement. Toujours par lot, même pour une seule.
 */
export const rejectedApplicationsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(50),
});
export type RejectedApplicationsInput = z.infer<typeof rejectedApplicationsSchema>;

/** Combien ont retrouvé leur offre ; une candidature qui n'était plus non retenue est laissée. */
export interface ReconsiderApplicationsResult {
  reconsidered: number;
}

/** Combien ont été effacées ; une candidature reconsidérée entre-temps est laissée. */
export interface DeleteApplicationsResult {
  deleted: number;
}

export interface ApplicationView {
  id: string;
  jobPostingId: string;
  givenName: string;
  familyName: string;
  email: string;
  phone: string | null;
  message: string | null;
  stage: ApplicationStage;
  createdAt: string;
  documents: ApplicationDocumentMeta[];
  /** Le courriel de refus est déjà parti : un nouveau rejet n'en renvoie pas. */
  refusalSent: boolean;
}

/** Une candidature rejetée, avec l'offre à laquelle elle répondait. */
export interface RejectedApplicationView extends ApplicationView {
  jobTitle: string;
  jobReference: string;
  /** La date de l'offre, comme dans « Dossiers de candidature ». */
  jobCreatedAt: string;
  /** Le moment du rejet : la plus récente d'abord. */
  rejectedAt: string;
}

/**
 * Les candidatures non retenues, une page à la fois (ADR-0068). La recherche
 * porte sur le nom du candidat, l'intitulé et la référence de l'offre, avec
 * la règle de l'écran (cf. `correspond`) : les noms sont chiffrés au repos,
 * c'est l'API qui les déchiffre pour chercher, et seule la page affichée
 * repart vers l'écran.
 */
export const rejectedApplicationsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});
export type RejectedApplicationsQuery = z.infer<typeof rejectedApplicationsQuerySchema>;

export interface RejectedApplicationsPage {
  items: RejectedApplicationView[];
  /** Combien répondent à la recherche, en tout : le nombre de pages. */
  total: number;
}

export interface ApplicationDocumentMeta {
  id: string;
  label: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

// ---------- Face publique (page de candidature) ----------

/** Ce que voit un candidat qui suit le lien : l'offre, rien d'autre. */
export type PublicJobInfo =
  | { valid: false; reason: 'not_found' }
  | {
      valid: true;
      organizationName: string;
      /** OFF-AAAA-NNN — ce que le candidat cite quand il relance. */
      reference: string;
      /** Mise en ligne de l'offre : « publiée il y a trois jours ». */
      publishedAt: string;
      title: string;
      description: string;
      contractType: string;
      location: string | null;
      deadline: string | null;
      requiredDocuments: string[];
      niveauEtudes: NiveauEtudes | null;
      experienceMin: number | null;
      experiencePoste: number | null;
      langues: LangueDeLOffre[];
      dureeMois: number | null;
    };

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_APPLICATION = 5;

/**
 * Le PDF, et lui seul.
 *
 * Un dossier de candidature est lu, annoté et archivé : un .docx s'ouvre
 * différemment d'un poste à l'autre, une photo de CV ne se lit pas à l'écran,
 * et ni l'un ni l'autre ne s'affiche dans la visionneuse du produit. Exiger le
 * PDF, c'est garantir au recruteur que tous les dossiers s'ouvrent pareil — et
 * au candidat que son document arrive tel qu'il l'a mis en page.
 */
export const ALLOWED_DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': '.pdf',
};

export const applyDocumentSchema = z.object({
  label: trimmed(60),
  filename: trimmed(200),
  contentType: z.enum(Object.keys(ALLOWED_DOCUMENT_TYPES) as [string, ...string[]]),
  /** Contenu encodé base64 (standard, sans data-URI). */
  contentBase64: z
    .string()
    .min(1)
    // 4/3 du binaire + marge : borne dure avant même le décodage.
    .max(Math.ceil((MAX_DOCUMENT_BYTES * 4) / 3) + 4),
});

export const applySchema = z.object({
  givenName: trimmed(80),
  /** En capitales, comme partout (ADR-0360). */
  familyName: trimmed(80).toUpperCase(),
  email: z.email(),
  phone: z
    .string()
    .trim()
    .max(30)
    .transform((v) => (v === '' ? undefined : v))
    .optional(),
  message: z
    .string()
    .trim()
    .max(4000)
    .transform((v) => (v === '' ? undefined : v))
    .optional(),
  documents: z.array(applyDocumentSchema).max(MAX_DOCUMENTS_PER_APPLICATION).default([]),
});
export type ApplyInput = z.infer<typeof applySchema>;
