import { z } from 'zod';
import type { DocumentDeLaDch, RequestableDoc } from './document-requests';
import type { PieceAVerifier } from './documents';

/**
 * Qui peut quoi — décidé avec l'APIX.
 *
 * Pas de rôles « RH », « Manager » ou « Paie » : tout le monde est AGENT. Ce
 * qu'on peut faire de plus s'acquiert par sa place dans l'organigramme :
 *
 *   — tout agent a son espace (congés, documents, informations, Academy,
 *     organigramme, textes — qu'il lit) ;
 *   — un N+1 vise les congés de son équipe et suit sa formation ;
 *   — le DIRECTEUR DU CAPITAL HUMAIN (le responsable de la direction du
 *     personnel) a TOUTES les habilitations ci-dessous. Il les délègue,
 *     une à une, aux membres de sa direction : il connaît son équipe, et
 *     certaines parties sont sensibles ;
 *   — l'ADMINISTRATEUR est un compte technique, hors organigramme : il
 *     configure et débloque (toutes les habilitations de gestion), mais ne
 *     traite aucune demande.
 *
 * Les délégations appartiennent à la DCH, pas à son directeur : quand il
 * change, elles restent en place pour que rien ne se bloque — le nouveau
 * directeur les trouve, et les modifie s'il le veut. Un membre qui quitte la
 * DCH perd les siennes, et le directeur en est prévenu.
 *
 * Les documents se confient TYPE PAR TYPE, les attestations de travail à
 * l'un, les contrats à l'autre : chaque document demandé est une demande à
 * part, qui va à qui traite ce type-là. Les attestations de travail et de
 * stage se délèguent ensemble (0055).
 */

/**
 * Traiter un type de document : chaque document demandé va à qui le traite.
 * Les documents retirés ne se lisent plus que sur des demandes anciennes :
 * leur traitement reste à qui dirige la DCH (ADR-0045, ADR-0084).
 */
export const CAPACITES_DOCUMENTS = [
  'demandes.documents.contrat_cdd',
  'demandes.documents.contrat_cdi',
  'demandes.documents.contrat_stage',
  'demandes.documents.attestation_conge',
  'demandes.documents.attestation_travail',
  'demandes.documents.attestation_reprise_service',
  'demandes.documents.attestation_reprise_disponibilite',
  'demandes.documents.attestation_depart_retraite',
  'demandes.documents.attestation_stage',
  'demandes.documents.attestation_cessation',
  'demandes.documents.attestation_revenu',
  'demandes.documents.domiciliation_bancaire',
  'demandes.documents.decision_disponibilite',
  'demandes.documents.decision_renouvellement_disponibilite',
  'demandes.documents.declaration_mouvement',
  'demandes.documents.certificat_travail',
  'demandes.documents.contrat_travail',
  'demandes.documents.bulletin_salaire',
  'demandes.documents.attestation_salaire',
  'demandes.documents.autre',
] as const satisfies readonly `demandes.documents.${RequestableDoc}`[];

/**
 * Vérifier un type de document officiel : chaque dépôt va à qui vérifie ce
 * type. `autre` ne se lit plus que sur des dépôts anciens — il reste au
 * directeur, sauf délégation.
 */
export const CAPACITES_PIECES = [
  'demandes.pieces.cni',
  'demandes.pieces.passeport',
  'demandes.pieces.diplome',
  'demandes.pieces.certification',
  'demandes.pieces.attestation_travail',
  'demandes.pieces.attestation_stage',
  'demandes.pieces.cv',
  'demandes.pieces.autre',
] as const satisfies readonly `demandes.pieces.${PieceAVerifier}`[];

/** Traiter un type de demande : les demandes vont directement aux membres choisis. */
export const CAPACITES_DEMANDES = [
  'demandes.conges',
  ...CAPACITES_DOCUMENTS,
  'demandes.informations',
  ...CAPACITES_PIECES,
] as const;

/**
 * Générer, depuis « Générer des documents », un document que la DCH établit
 * d'elle-même : une habilitation par document (ADR-0114, ADR-0198). Qui en
 * détient une a la page, pour ces documents-là.
 */
export const CAPACITES_GENERATION = [
  'generation.contrat_cdd',
  'generation.contrat_cdi',
  'generation.contrat_stage',
  'generation.declaration_mouvement',
] as const satisfies readonly `generation.${DocumentDeLaDch}`[];

/** Les accès : plusieurs membres peuvent détenir le même. */
export const CAPACITES_GESTION = [
  'personnel.consulter',
  'personnel.gerer',
  'personnel.sensible',
  'personnel.effacer',
  'acces',
  'conges.soldes',
  'conges.parametres',
  'feries',
  'organigramme',
  'recrutement.offres',
  'recrutement.candidatures',
  'academy',
  ...CAPACITES_GENERATION,
  'textes',
  'pilotage',
] as const;

export const CAPACITES = [...CAPACITES_DEMANDES, ...CAPACITES_GESTION] as const;
export const capaciteSchema = z.enum(CAPACITES);
export type Capacite = z.infer<typeof capaciteSchema>;
export type CapaciteDemande = (typeof CAPACITES_DEMANDES)[number];

export const estCapaciteDemande = (c: string): c is CapaciteDemande =>
  (CAPACITES_DEMANDES as readonly string[]).includes(c);

/**
 * Réservées à l'administrateur : ni la direction de la DCH ni une délégation
 * ne les donnent. Les textes de référence (décision APIX) : un seul
 * dépositaire, l'administrateur, qui les dépose, les modifie et les
 * supprime ; les agents les lisent dans leur espace.
 *
 * Le catalogue de l'APIX Academy, lui, se gère aussi à la DCH, et se
 * délègue. Qui le gère en suit les formations et en passe les évaluations
 * comme tout le monde (ADR-0070).
 */
export const CAPACITES_ADMINISTRATEUR = ['textes'] as const satisfies readonly Capacite[];

/**
 * Ce que le rôle d'administrateur ne donne pas (décision APIX) : les dossiers
 * de candidature et la gestion des accès, que la DCH tient et confie ; la
 * génération des contrats, qui produit des actes (ADR-0085, ADR-0114). Un
 * administrateur qui dirige la DCH, ou à qui elle les confie, les a à ce
 * titre-là, jamais en tant qu'administrateur.
 */
export const HORS_ADMINISTRATEUR: readonly Capacite[] = [
  'recrutement.candidatures',
  'acces',
  ...CAPACITES_GENERATION,
];

/** Ce que le rôle d'administrateur donne de lui-même. */
export const CAPACITES_DE_L_ADMINISTRATEUR: readonly Capacite[] = CAPACITES_GESTION.filter(
  (c) => !HORS_ADMINISTRATEUR.includes(c),
);

/** Ce qu'a qui dirige la DCH, et ce qu'il peut confier : tout, sauf ce qui est à l'administrateur. */
export const CAPACITES_DELEGABLES: readonly Capacite[] = CAPACITES.filter(
  (c) => !(CAPACITES_ADMINISTRATEUR as readonly string[]).includes(c),
);

export const estDelegable = (c: Capacite): boolean => CAPACITES_DELEGABLES.includes(c);

/** Qui traite ce document-là : une habilitation par type de document. */
export const capaciteDuDocument = (doc: RequestableDoc): CapaciteDemande =>
  `demandes.documents.${doc}`;

/** Qui vérifie ce document officiel-là : une habilitation par type. */
export const capaciteDeLaPiece = (categorie: PieceAVerifier): CapaciteDemande =>
  `demandes.pieces.${categorie}`;

export interface InfoCapacite {
  libelle: string;
  description: string;
  groupe:
    | 'Demandes'
    | 'Documents'
    | 'Vérification'
    | 'Personnel'
    | 'Congés'
    | 'Recrutement'
    | 'Génération'
    | 'Organisation';
  /** Données sensibles : à confier avec soin. */
  sensible?: boolean;
}

export const CAPACITE_INFOS: Record<Capacite, InfoCapacite> = {
  'demandes.conges': {
    libelle: 'Demandes de congé',
    description: 'Les traiter une fois visées par le N+1.',
    groupe: 'Demandes',
  },
  'demandes.documents.contrat_cdd': {
    libelle: 'Contrats de travail à durée déterminée',
    description: 'Retrouver le contrat au dossier, en remettre une copie.',
    groupe: 'Documents',
  },
  'demandes.documents.contrat_cdi': {
    libelle: 'Contrats de travail à durée indéterminée',
    description: 'Retrouver le contrat au dossier, en remettre une copie.',
    groupe: 'Documents',
  },
  'demandes.documents.contrat_stage': {
    libelle: 'Contrats de stage',
    description: 'Retrouver le contrat au dossier, en remettre une copie.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_conge': {
    libelle: 'Attestations de congé',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_travail': {
    libelle: 'Attestations de travail',
    description: 'L’application les génère : les relire, les faire signer, annoncer leur retrait.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_reprise_service': {
    libelle: 'Attestations de reprise de service',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_reprise_disponibilite': {
    libelle: 'Attestations de reprise après disponibilité',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_depart_retraite': {
    libelle: 'Attestations de départ à la retraite',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_stage': {
    libelle: 'Attestations de stage',
    description: 'Les établir, les faire signer, annoncer leur retrait.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_cessation': {
    libelle: 'Attestations de cessation de paiement et d’activités',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.attestation_revenu': {
    libelle: 'Attestations de revenu',
    description: 'Les établir à partir des éléments de paie, les faire signer.',
    groupe: 'Documents',
    sensible: true,
  },
  'demandes.documents.domiciliation_bancaire': {
    libelle: 'Domiciliations bancaires',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
    sensible: true,
  },
  'demandes.documents.decision_disponibilite': {
    libelle: 'Décisions de mise en disponibilité',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.decision_renouvellement_disponibilite': {
    libelle: 'Décisions de renouvellement de disponibilité',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.declaration_mouvement': {
    libelle: 'Déclarations de mouvement du travailleur',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.certificat_travail': {
    libelle: 'Certificats de travail',
    description: 'Les établir, les faire signer, les remettre.',
    groupe: 'Documents',
  },
  'demandes.documents.contrat_travail': {
    libelle: 'Copies de contrat de travail',
    description: 'Les demandes faites avant la mise en place de la liste de la DCH.',
    groupe: 'Documents',
  },
  'demandes.documents.bulletin_salaire': {
    libelle: 'Bulletins de salaire',
    description: 'Les demandes faites avant la mise en place de la liste de la DCH.',
    groupe: 'Documents',
    sensible: true,
  },
  'demandes.documents.attestation_salaire': {
    libelle: 'Attestations de salaire',
    description: 'Les demandes faites avant la mise en place de la liste de la DCH.',
    groupe: 'Documents',
    sensible: true,
  },
  'demandes.documents.autre': {
    libelle: 'Autres documents',
    description: 'Les anciennes demandes hors de la liste.',
    groupe: 'Documents',
  },
  'demandes.informations': {
    libelle: 'Changements d’informations',
    description:
      'Les signalements des agents (adresse, téléphone…) : les appliquer ou les refuser.',
    groupe: 'Demandes',
  },
  'demandes.pieces.cni': {
    libelle: 'Cartes nationales d’identité',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.passeport': {
    libelle: 'Passeports',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.diplome': {
    libelle: 'Diplômes',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.certification': {
    libelle: 'Certifications',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.attestation_travail': {
    libelle: 'Attestations de travail déposées',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.attestation_stage': {
    libelle: 'Attestations de stage',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.cv': {
    libelle: 'Curriculum vitæ',
    description: 'Les vérifier, puis les ajouter au dossier ou les refuser.',
    groupe: 'Vérification',
    sensible: true,
  },
  'demandes.pieces.autre': {
    libelle: 'Autres documents déposés',
    description: 'Les anciens dépôts hors de la liste.',
    groupe: 'Vérification',
    sensible: true,
  },
  'personnel.consulter': {
    libelle: 'Consulter les dossiers',
    description: 'La liste du personnel, les fiches et leur historique.',
    groupe: 'Personnel',
  },
  'personnel.gerer': {
    libelle: 'Gérer les dossiers',
    description:
      'Créer, modifier, muter, désactiver, importer ; ouvrir le portail d’un agent ; déposer une pièce à son dossier ; recevoir les alertes de fin de CDD et de stage.',
    groupe: 'Personnel',
  },
  'personnel.sensible': {
    libelle: 'Données sensibles',
    description:
      'Le numéro de pièce d’identité, les pièces, les justificatifs et les motifs confidentiels d’absence.',
    groupe: 'Personnel',
    sensible: true,
  },
  'personnel.effacer': {
    libelle: 'Effacer un dossier',
    description: 'Supprimer définitivement un dossier et tout ce qui s’y rattache.',
    groupe: 'Personnel',
    sensible: true,
  },
  acces: {
    libelle: 'Gestion des accès',
    description: 'Voir qui a accès au portail et inviter les agents.',
    groupe: 'Personnel',
  },
  'conges.soldes': {
    libelle: 'Soldes de congés',
    description: 'Ajouter ou retirer des jours sur les soldes des agents.',
    groupe: 'Congés',
  },
  'conges.parametres': {
    libelle: 'Paramètres des absences',
    description: 'Les types d’absence : leurs droits, leur décompte, leurs justificatifs.',
    groupe: 'Congés',
  },
  feries: {
    libelle: 'Jours fériés',
    description: 'Ajouter, déplacer ou retirer les jours fériés de l’année.',
    groupe: 'Congés',
  },
  organigramme: {
    libelle: 'Organigramme',
    description: 'Créer, déplacer, dissoudre les unités ; désigner leurs responsables.',
    groupe: 'Organisation',
  },
  'recrutement.offres': {
    libelle: 'Offres d’emploi',
    description: 'Créer, modifier, publier et clôturer les offres.',
    groupe: 'Recrutement',
  },
  'recrutement.candidatures': {
    libelle: 'Dossiers de candidature',
    description:
      'Lire les dossiers reçus (CV et pièces), les faire avancer, et consulter les candidatures non retenues.',
    groupe: 'Recrutement',
    sensible: true,
  },
  'generation.contrat_cdd': {
    libelle: 'Génération des contrats à durée déterminée',
    description: 'Les générer depuis « Générer des documents », d’après la fiche renseignée.',
    groupe: 'Génération',
  },
  'generation.contrat_cdi': {
    libelle: 'Génération des contrats à durée indéterminée',
    description: 'Les générer depuis « Générer des documents », d’après la fiche renseignée.',
    groupe: 'Génération',
  },
  'generation.contrat_stage': {
    libelle: 'Génération des contrats de stage',
    description: 'Les générer depuis « Générer des documents », d’après la fiche renseignée.',
    groupe: 'Génération',
  },
  'generation.declaration_mouvement': {
    libelle: 'Génération des déclarations de mouvement du travailleur',
    description: 'Les générer depuis « Générer des documents », d’après la fiche renseignée.',
    groupe: 'Génération',
  },
  academy: {
    libelle: 'APIX Academy',
    description: 'Créer, modifier et supprimer les formations, et préparer leurs évaluations.',
    groupe: 'Organisation',
  },
  textes: {
    libelle: 'Textes de référence',
    description: 'Déposer, modifier et supprimer le Code du travail et le règlement intérieur.',
    groupe: 'Organisation',
  },
  pilotage: {
    libelle: 'Tableau de bord',
    description: 'Les indicateurs, le contrôle de la chaîne hiérarchique, les fins de contrat.',
    groupe: 'Organisation',
  },
};

/** Les demandes du personnel, toutes traitées par la DCH. */
export const TYPES_DEMANDE = ['conges', 'documents', 'informations', 'pieces'] as const;
export const typeDemandeSchema = z.enum(TYPES_DEMANDE);
export type TypeDemande = z.infer<typeof typeDemandeSchema>;

/** Les habilitations qui traitent un type de demande — une par document pour les documents. */
export function capacitesDuType(type: TypeDemande): readonly CapaciteDemande[] {
  switch (type) {
    case 'conges':
      return ['demandes.conges'];
    case 'documents':
      return CAPACITES_DOCUMENTS;
    case 'informations':
      return ['demandes.informations'];
    case 'pieces':
      return CAPACITES_PIECES;
  }
}

/** Qui traite une demande, tel que l'écran le montre. */
export interface TraitementView {
  /** Qui la traite maintenant — « Awa Diop ou Moussa Ndiaye » ; null : personne. */
  traitants: string | null;
  /** Confiée à la main à ce membre de la DCH. */
  confiee: { employeeId: string; nom: string } | null;
  /** L'appelant dirige la DCH : il peut la confier, ou la reprendre. */
  peutConfier: boolean;
  /**
   * La propre demande de l'appelant, qui dirige la DCH, que nul n'est
   * habilité à traiter : c'est à l'appelant de la confier. Faux pour tout
   * autre appelant.
   */
  aConfier: boolean;
  /** Elle attend l'appelant : il la traite — ou, directeur, il doit la confier. */
  pourMoi: boolean;
  /**
   * La fenêtre de 48 heures, tant qu'elle court (ADR-0128) : la personne
   * principale traite seule, les backups voient la demande sans pouvoir la
   * traiter. Null : pas de fenêtre, ou elle a pris fin.
   */
  fenetre: FenetreDuPrincipalView | null;
}

/**
 * Les délais d'une demande, en heures ouvrées (ADR-0128) : la personne
 * principale traite seule pendant les 48 premières, et reçoit un rappel 15
 * heures avant leur fin ; toute demande se traite en 72.
 */
export const FENETRE_DU_PRINCIPAL_HEURES = 48;
export const RAPPEL_AVANT_LA_FIN_HEURES = 15;
export const DELAI_DE_TRAITEMENT_HEURES = 72;

/** La fenêtre de 48 heures d'une demande, telle que l'écran la montre. */
export interface FenetreDuPrincipalView {
  /** La personne principale : « Awa Diop ». */
  principal: string;
  /** La fin de la fenêtre (ISO) : les backups reçoivent alors la demande. */
  jusquAu: string;
  /** Vrai pour la personne principale, qui peut confier la demande aux backups. */
  peutOuvrir: boolean;
  /** Vrai pour chaque backup, qui voit la demande sans pouvoir encore la traiter. */
  enAttente: boolean;
}

/** Confier une demande à un membre de la DCH — `null` : la reprendre. */
export const confierSchema = z.object({ employeeId: z.uuid().nullable() });
export type ConfierInput = z.infer<typeof confierSchema>;

/** Ce qui attend l'appelant, par type de demande (badges du menu). */
export type CompteursDemandes = Record<TypeDemande, number>;

/** Un membre de la DCH et ce qui lui est confié. */
export interface MembreHabilite {
  employeeId: string;
  nom: string;
  /** Pour le nommer simplement — « Awa et Khady traiteront… ». */
  prenom: string;
  poste: string | null;
  capacites: Capacite[];
  /** En congé aujourd'hui : ses demandes reviennent au directeur le temps de l'absence. */
  absent: boolean;
  /**
   * A activé son compte. Sans compte, on lui délègue déjà : il trouve ses
   * tâches en l'activant — d'ici là, ses demandes vont au directeur.
   */
  compte: boolean;
  /** Les demandes dont la personne est principale (ADR-0128). */
  principal: Capacite[];
}

/** L'espace du directeur du Capital Humain : ses délégations. */
export interface EtatHabilitations {
  /** L'appelant dirige la direction du personnel. */
  estDirecteur: boolean;
  directeur: { employeeId: string; nom: string } | null;
  direction: { id: string; nom: string } | null;
  /** Les membres actifs de la DCH (hors directeur), et ce qui leur est confié. */
  membres: MembreHabilite[];
}

export const accorderSchema = z.object({
  employeeId: z.uuid(),
  capacite: capaciteSchema,
  /** `false` : retirer. */
  accordee: z.boolean(),
});
export type AccorderInput = z.infer<typeof accorderSchema>;

/**
 * Désigner la personne principale d'une délégation de demandes (ADR-0128),
 * qui traite seule pendant 48 heures ouvrées ; les autres personnes déléguées
 * sont ses backups.
 */
export const designerPrincipalSchema = z.object({
  employeeId: z.uuid(),
  capacite: capaciteSchema,
});
export type DesignerPrincipalInput = z.infer<typeof designerPrincipalSchema>;

/** Ce qu'une habilitation emporte avec elle : on ne gère pas un dossier sans le voir. */
const EMPORTE: Partial<Record<Capacite, readonly Capacite[]>> = {
  'personnel.consulter': ['personnel.gerer', 'personnel.sensible', 'personnel.effacer'],
};

/** Ce qu'un utilisateur peut, dans la session. L'administrateur a toute la gestion, hors les candidatures. */
export function peut(
  user: { role: string; capacites?: readonly string[] } | null | undefined,
  capacite: Capacite,
): boolean {
  if (!user) return false;
  if (user.role === 'admin' && CAPACITES_DE_L_ADMINISTRATEUR.includes(capacite)) return true;
  const detenues = user.capacites ?? [];
  return detenues.includes(capacite) || (EMPORTE[capacite] ?? []).some((c) => detenues.includes(c));
}

/**
 * Ce compte lit-il les évaluations annuelles : le suivi de la DCH, les fiches transmises
 * (partie réservée comprise), leurs PDF, la synthèse ? Le « Tableau de bord »,
 * mais tenu de la DCH (ADR-0398) : le rôle d'administrateur, compte
 * technique, règle la campagne sans en lire le contenu. Un administrateur
 * qui dirige la DCH, ou à qui elle confie le tableau de bord, les lit à ce
 * titre-là.
 */
export function litLesEvaluations(
  user:
    | {
        role: string;
        capacites?: readonly string[];
        dirigeLaDCH?: boolean;
        pilotageDeLaDCH?: boolean;
      }
    | null
    | undefined,
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return Boolean(user.dirigeLaDCH || user.pilotageDeLaDCH);
  return peut(user, 'pilotage');
}

/**
 * Un compte d'administration ou de la DCH : le rôle d'administrateur, la
 * direction de la DCH, ou une habilitation qu'elle confie (un agent n'en a
 * aucune). Sa session s'ouvre avec sa clé d'accès (ADR-0399).
 */
export function compteAPrivileges(
  user: { role: string; capacites?: readonly string[]; dirigeLaDCH?: boolean } | null | undefined,
): boolean {
  if (!user) return false;
  return user.role === 'admin' || Boolean(user.dirigeLaDCH) || (user.capacites?.length ?? 0) > 0;
}

/** A-t-il au moins une habilitation de gestion ? (espace de gestion au menu) */
export function gereQuelqueChose(
  user: { role: string; capacites?: readonly string[] } | null | undefined,
): boolean {
  return CAPACITES_GESTION.some((c) => peut(user, c));
}

/**
 * Peut-il générer ce document depuis « Générer des documents » ? Qui dirige la
 * DCH, tous ; un membre, les contrats dont la génération lui est déléguée
 * (ADR-0085, ADR-0114). L'administrateur, aucun.
 */
export function peutGenerer(
  user: { role: string; dirigeLaDCH?: boolean; capacites?: readonly string[] } | null | undefined,
  doc: string,
): boolean {
  if (!user) return false;
  if (user.dirigeLaDCH) return true;
  const capacite = CAPACITES_GENERATION.find((c) => c === `generation.${doc}`);
  return capacite !== undefined && peut(user, capacite);
}

/** A-t-il « Générer des documents » ? Qui dirige la DCH, ou qui en génère un. */
export function genereQuelqueChose(
  user: { role: string; dirigeLaDCH?: boolean; capacites?: readonly string[] } | null | undefined,
): boolean {
  return Boolean(user?.dirigeLaDCH) || CAPACITES_GENERATION.some((c) => peut(user, c));
}

// ---------- Les deux espaces ----------

/**
 * Un compte, deux espaces : « Mon espace » (agent) et « Gestion RH »
 * (gestion). Qui ne gère rien n'a que le premier ; l'administrateur, que le
 * second.
 */
export type Espace = 'agent' | 'gestion';

/**
 * L'espace auquel une page appartient — `null` : elle est des deux (le
 * calendrier, l'organigramme).
 *
 * Une notification appartient à l'espace de la page où elle mène : c'est ainsi
 * que chaque espace a sa boîte (`espaceDeLaNotification`).
 */
export function espaceDuChemin(chemin: string): Espace | null {
  const path = chemin.split(/[?#]/)[0] ?? '';
  const sous = (p: string) => path === p || path.startsWith(`${p}/`);
  // Traiter pour la DCH, confier : de la gestion, même rangé sous /moi.
  if (sous('/moi/dch') || sous('/moi/delegations')) return 'gestion';
  // L'évaluation annuelle (ADR-0315) : le suivi et l'administration sont de
  // la gestion ; la sienne et celles de son équipe, de Mon espace.
  if (sous('/evaluation-annuelle/dch') || sous('/evaluation-annuelle/administration')) {
    return 'gestion';
  }
  if (sous('/evaluation-annuelle')) return 'agent';
  if (sous('/moi')) return 'agent';
  if (sous('/academy/gerer')) return 'gestion';
  // Apprendre, ses certificats : Mon espace seulement (décision APIX).
  if (sous('/academy')) return 'agent';
  // Ses notifications se règlent d'où qu'on vienne : la page est des deux.
  if (sous('/calendrier') || sous('/organisation') || sous('/notifications')) return null;
  // Les textes se lisent dans Mon espace ; seul l'administrateur les dépose.
  if (sous('/reglementations')) return path.endsWith('/deposer') ? 'gestion' : 'agent';
  return 'gestion';
}

/**
 * Les avis de gestion qui mènent à une page commune — ou nulle part : une
 * habilitation accordée pour l'organigramme, une habilitation retirée, la DCH
 * sans responsable. Ils vont quand même à la boîte de Gestion RH.
 */
export const NOTIFICATIONS_DE_GESTION = ['delegation', 'delegation_rompue', 'dch_vacante'] as const;

/**
 * Les avis personnels qui mènent à une page commune : le rappel d'un jour
 * férié (vers le calendrier). Décision APIX : Mon espace seulement.
 */
export const NOTIFICATIONS_PERSONNELLES = ['holiday_reminder'] as const;

/**
 * La boîte où va une notification : l'espace de la page où elle mène ; à
 * défaut, celui de son type — `null` : les deux boîtes.
 *
 * Le serveur applique la même règle en SQL pour filtrer dans la base
 * (notifications.service.ts, `espaceDeLaNotificationSql`) ; un test les garde
 * d'accord.
 */
export function espaceDeLaNotification(n: { type: string; link: string | null }): Espace | null {
  const espace = n.link ? espaceDuChemin(n.link) : null;
  if (espace) return espace;
  if ((NOTIFICATIONS_DE_GESTION as readonly string[]).includes(n.type)) return 'gestion';
  if ((NOTIFICATIONS_PERSONNELLES as readonly string[]).includes(n.type)) return 'agent';
  return null;
}
