/**
 * Schéma Drizzle : miroir typé des tables créées par les migrations SQL
 * (src/db/sql). La source de vérité du DDL est le SQL — ce fichier ne sert
 * qu'au typage des requêtes. Toute divergence est un bug.
 */
import type { NiveauxLangue } from '@teranga/contracts';
import {
  bigint,
  boolean,
  char,
  customType,
  date,
  doublePrecision,
  inet,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** daterange Postgres, manipulé sous forme textuelle `[start,end)`. */
export const daterange = customType<{ data: string }>({
  dataType() {
    return 'daterange';
  },
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  /** `null` : effacé, trente jours après un départ (0084). Le compte ne s'ouvre plus. */
  passwordHash: text('password_hash'),
  givenName: text('given_name').notNull(),
  familyName: text('family_name').notNull(),
  status: text('status').notNull().default('active'),
  mfaTotpSecret: text('mfa_totp_secret'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  ip: inet('ip'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  /** Le dernier geste de l'agent (migration 0091) : trois jours sans, la session se ferme. */
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  /** Ce qui a ouvert la session (migration 0170, ADR-0399) ; `null` : avant, le mot de passe. */
  preuve: text('preuve').$type<'cle' | 'courriel' | 'mot_de_passe'>(),
});

/** Les liens « mot de passe oublié » : globaux, comme les sessions (migration 0089). */
export const passwordResets = pgTable('password_resets', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** La connexion par code en cours : globale, comme les sessions (migration 0136). */
export const connexionsEnAttente = pgTable('connexions_en_attente', {
  id: uuid('id').primaryKey(),
  jetonHash: text('jeton_hash').notNull(),
  compteur: text('compteur').notNull(),
  emailMasque: text('email_masque').notNull(),
  userId: uuid('user_id'),
  tenantId: uuid('tenant_id'),
  /** En campagne, le dossier dont le compte s'ouvrira au premier code juste (migration 0143). */
  employeeId: uuid('employee_id'),
  essais: integer('essais').notNull().default(0),
  /** Le code juste : la connexion attend le mot de passe (migration 0160, ADR-0321). */
  codeVerifieLe: timestamp('code_verifie_le', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Les codes de connexion envoyés, en empreinte seulement (migration 0136). */
export const codesDeConnexion = pgTable('codes_de_connexion', {
  id: uuid('id').primaryKey(),
  compteur: text('compteur').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  countryCode: char('country_code', { length: 2 }).notNull().default('SN'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userTenantMemberships = pgTable('user_tenant_memberships', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  role: text('role').notNull(),
  /** L'accès à cette organisation est coupé : le compte ne s'y connecte plus. */
  accesCoupeLe: timestamp('acces_coupe_le', { withTimezone: true }),
  accesCoupeParUserId: uuid('acces_coupe_par_user_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const orgUnits = pgTable('org_units', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  parentId: uuid('parent_id'),
  unitType: text('unit_type').notNull(),
  name: text('name').notNull(),
  /** Abrégé d'une direction (« DCH ») — NULL pour les autres types. */
  shortName: text('short_name'),
  managerEmployeeId: uuid('manager_employee_id'),
  /** Au sommet seulement : le DGA (ADR-0126). */
  adjointEmployeeId: uuid('adjoint_employee_id'),
  /**
   * Sans responsable, qui en assure l'intérim (ADR-0362) : les agents de
   * l'unité en relèvent, et la personne garde son poste officiel, ailleurs.
   */
  interimEmployeeId: uuid('interim_employee_id'),
  /** La direction qui traite les demandes du personnel (la DCH) — une seule. */
  directionDuPersonnel: boolean('direction_du_personnel').notNull().default(false),
  /** Créée par l'import : « Vider l'import » la retire (0127). */
  creeParLImport: boolean('cree_par_l_import').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

/**
 * Ce que le directeur du Capital Humain confie aux membres de la DCH. Close
 * (fin_at) quand elle est retirée ou que le membre quitte la direction —
 * jamais effacée.
 */
export const habilitations = pgTable('habilitations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  capacite: text('capacite').notNull(),
  employeeId: uuid('employee_id').notNull(),
  accordeeParEmployeeId: uuid('accordee_par_employee_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  finAt: timestamp('fin_at', { withTimezone: true }),
  finMotif: text('fin_motif'),
  /** La personne principale d'une délégation de demandes à plusieurs (ADR-0128). */
  principal: boolean('principal').notNull().default(false),
});

export const profileChangeRequests = pgTable('profile_change_requests', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  changes: jsonb('changes').notNull(),
  previous: jsonb('previous').notNull(),
  note: text('note'),
  status: text('status').notNull(),
  requestedByUserId: uuid('requested_by_user_id').notNull(),
  handledByUserId: uuid('handled_by_user_id'),
  hrMessage: text('hr_message'),
  handledAt: timestamp('handled_at', { withTimezone: true }),
  confieeAEmployeeId: uuid('confiee_a_employee_id'),
  /** Confiée aux backups avant la fin de la fenêtre de 48 heures (ADR-0128). */
  ouverteAuxBackupsLe: timestamp('ouverte_aux_backups_le', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const persons = pgTable('persons', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id'),
  givenName: text('given_name').notNull(),
  familyName: text('family_name').notNull(),
  gender: text('gender'),
  birthDate: date('birth_date'),
  personalEmail: text('personal_email'),
  phone: text('phone'),
  addressLine: text('address_line'),
  countryCode: char('country_code', { length: 2 }).notNull().default('SN'),
  maritalStatus: text('marital_status'),
  birthPlace: text('birth_place'),
  /** NULL = pas encore renseignée (cf. migration 0015), jamais un défaut. */
  nationality: char('nationality', { length: 2 }),
  nationalIdEncrypted: text('national_id_encrypted'),
  idDocumentType: text('id_document_type'),
  idDocumentIssuedOn: date('id_document_issued_on'),
  idDocumentExpiresOn: date('id_document_expires_on'),
  emergencyContactName: text('emergency_contact_name'),
  emergencyContactPhone: text('emergency_contact_phone'),
  /* Ce que la DCH tient en plus sur chaque agent (0126, ADR-0158). */
  /** La ville de naissance ; birthPlace est le pays. */
  lieuDeNaissance: text('lieu_de_naissance'),
  prenomDuPere: text('prenom_du_pere'),
  prenomDeLaMere: text('prenom_de_la_mere'),
  nomDeLaMere: text('nom_de_la_mere'),
  /** Quatre au plus, pour un homme marié seulement. */
  epouses: text('epouses').array().notNull().default([]),
  nombreEnfants: smallint('nombre_enfants'),
  ville: text('ville'),
  region: text('region'),
  lienContactUrgence: text('lien_contact_urgence'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const employees = pgTable('employees', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  personId: uuid('person_id').notNull(),
  employeeNumber: text('employee_number').notNull(),
  hiredOn: date('hired_on').notNull(),
  status: text('status').notNull().default('active'),
  /** Quand le dossier a été archivé : il est devenu inactif ce jour-là. */
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  /** Pourquoi il est inactif — `fin_de_contrat` se pose d'elle-même. */
  inactiviteMotif: text('inactivite_motif'),
  /** Inactif : son dernier jour d'activité — sa dernière affectation s'arrête là. */
  finActivite: date('fin_activite'),
  workEmail: text('work_email'),
  workPhone: text('work_phone'),
  customFields: jsonb('custom_fields').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** À qui l'agent rend compte — distinct du responsable d'unité. */
  managerEmployeeId: uuid('manager_employee_id'),
  /** Cadre ou non cadre (0123) : la grille d'évaluation de l'agent en dépend. */
  personnel: text('personnel'),
  lieuDeTravail: text('lieu_de_travail'),
  projet: text('projet'),
  categorie: text('categorie'),
  /** Pour information : seul le N+1 valide (0126). */
  responsableFonctionnelId: uuid('responsable_fonctionnel_id'),
  /** 50A, 50B : un matricule en double à l'import, à corriger sans délai (0126, 0131). */
  matriculeProvisoire: boolean('matricule_provisoire').notNull().default(false),
  /** L'entrée n'est connue qu'au mois : hiredOn en est le 1er (0126). */
  entreeAuMois: boolean('entree_au_mois').notNull().default(false),
  /** Créé par l'import : « Vider l'import » l'efface (0127). */
  creeParLImport: boolean('cree_par_l_import').notNull().default(false),
});

/**
 * La rémunération, la banque et l'IPRES d'un agent (0126) : réservées à
 * l'accès aux données sensibles. Montants en francs CFA ; le RIB est chiffré.
 */
export const remunerations = pgTable('remunerations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  salaireDeBase: integer('salaire_de_base'),
  sursalaire: integer('sursalaire'),
  primeAnciennete: integer('prime_anciennete'),
  brutSocial: integer('brut_social'),
  primeTransport: integer('prime_transport'),
  salaireBrut: integer('salaire_brut'),
  carburant: integer('carburant'),
  forfaitTelephone: integer('forfait_telephone'),
  indemniteSujetion: integer('indemnite_sujetion'),
  autresAvantages: text('autres_avantages'),
  nombreDeParts: numeric('nombre_de_parts', { precision: 2, scale: 1 }),
  banque: text('banque'),
  ribChiffre: text('rib_chiffre'),
  /** Le salaire domicilié à la banque (0135) ; l'ancienne colonne texte n'est plus lue. */
  domiciliation: boolean('salaire_domicilie'),
  numeroIpres: text('numero_ipres'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assignments = pgTable('assignments', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  orgUnitId: uuid('org_unit_id'),
  positionTitle: text('position_title').notNull(),
  validity: daterange('validity').notNull(),
  /** Écrite par sa désignation à la tête de l'unité (migration 0097). */
  responsable: boolean('responsable').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const contracts = pgTable('contracts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  contractType: text('contract_type').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date'),
  trialPeriodEnd: date('trial_period_end'),
  notes: text('notes'),
  /** La place d'un contrat qui n'a pas commencé : elle s'applique le jour venu (migration 0085). */
  plannedPositionTitle: text('planned_position_title'),
  plannedOrgUnitId: uuid('planned_org_unit_id'),
  /** Il a arrêté le précédent la veille de son début : sa fin d'origine, pour l'annuler (migration 0086). */
  previousEndReplaced: boolean('previous_end_replaced').notNull().default(false),
  previousEndDate: date('previous_end_date'),
  /** Un retour : les unités et l'équipe qu'il reprend le jour venu, au choix de la RH (migration 0087). */
  resumeUnitIds: uuid('resume_unit_ids').array().notNull().default([]),
  resumeTeam: boolean('resume_team').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const absenceTypes = pgTable('absence_types', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  deductsBalance: boolean('deducts_balance').notNull().default(false),
  allowanceDays: numeric('allowance_days', { precision: 5, scale: 2 }),
  /** 'annual' : un quota par an ; 'none' : pas de quota (migration 0075). */
  frequency: text('frequency').notNull().default('none'),
  requiresDocument: boolean('requires_document').notNull().default(false),
  /** L'agent reste joignable (une mission) : il vise encore ce qui l'attend. */
  resteJoignable: boolean('reste_joignable').notNull().default(false),
  /** Le motif ne regarde que l'agent et la DCH : le N+1 voit une absence (migration 0076). */
  motifConfidentiel: boolean('motif_confidentiel').notNull().default(false),
  /** Se demande aussi à l'heure, sur un jour (migration 0096). */
  allowsHours: boolean('allows_hours').notNull().default(false),
  /** Au plus tant de jours ouvrés par demande ; null : pas de plafond. */
  maxDaysPerRequest: integer('max_days_per_request'),
  /** Ou au plus tant d'années (la disponibilité, migration 0120) ; l'un ou l'autre. */
  maxYearsPerRequest: integer('max_years_per_request'),
  /** Une durée max en années qui se renouvelle : l'agent demande la période suivante. */
  renouvelable: boolean('renouvelable').notNull().default(false),
  /** La continuité du service (ADR-0129) : 'toujours', 'au_dela_d_un_jour' ou 'jamais'. */
  continuite: text('continuite').notNull().default('jamais'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const holidays = pgTable('holidays', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  /** L'année de rattachement : elle tient même quand la date manque encore. */
  year: integer('year').notNull(),
  /** Null tant que la fête n'est pas datée (Korité, Tabaski… avant l'annonce). */
  day: date('day'),
  label: text('label').notNull(),
  /** Férié à date civile (Nouvel an, Noël…) : sa date ne se déplace pas. */
  fixedDate: boolean('fixed_date').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Années dont le socle de quatorze fériés a déjà été posé (cf. 0020). */
export const holidaySeeds = pgTable('holiday_seeds', {
  tenantId: uuid('tenant_id').notNull(),
  year: integer('year').notNull(),
  seededAt: timestamp('seeded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const absenceBalances = pgTable('absence_balances', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  absenceTypeId: uuid('absence_type_id').notNull(),
  year: integer('year').notNull(),
  entitledDays: numeric('entitled_days', { precision: 5, scale: 2 }).notNull().default('0'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const absenceRequests = pgTable('absence_requests', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  absenceTypeId: uuid('absence_type_id').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  /** À l'heure : de telle heure à telle heure, le même jour (null : journées entières). */
  startTime: time('start_time'),
  endTime: time('end_time'),
  daysCount: numeric('days_count', { precision: 5, scale: 2 }).notNull(),
  reason: text('reason'),
  status: text('status').notNull().default('pending'),
  currentLevel: integer('current_level').notNull().default(0),
  requestedByUserId: uuid('requested_by_user_id'),
  /** Confiée à la main à un membre de la DCH ; NULL : la règle s'applique. */
  confieeAEmployeeId: uuid('confiee_a_employee_id'),
  /** Arrivée à la DCH : la fenêtre de 48 heures court depuis (ADR-0128). */
  aLaDCHLe: timestamp('a_la_dch_le', { withTimezone: true }),
  /** Confiée aux backups avant la fin de la fenêtre de 48 heures (ADR-0128). */
  ouverteAuxBackupsLe: timestamp('ouverte_aux_backups_le', { withTimezone: true }),
  /** La fin validée au départ, quand le congé a été écourté. */
  finInitiale: date('fin_initiale'),
  /** Le jour de reprise que l'agent demande, en attente de confirmation. */
  repriseDemandee: date('reprise_demandee'),
  /** La demande que celle-ci renouvelle (migration 0120) ; null : une demande comme une autre. */
  renouvelleId: uuid('renouvelle_id'),
  ecourteNature: text('ecourte_nature'),
  ecourteParUserId: uuid('ecourte_par_user_id'),
  ecourteLe: timestamp('ecourte_le', { withTimezone: true }),
  ecourteMotif: text('ecourte_motif'),
  annuleParUserId: uuid('annule_par_user_id'),
  annuleMotif: text('annule_motif'),
  /** Passée à la DCH faute de visa du N+1 dans le délai. */
  n1SansReponse: boolean('n1_sans_reponse').notNull().default(false),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const absenceApprovals = pgTable('absence_approvals', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  requestId: uuid('request_id').notNull(),
  level: integer('level').notNull(),
  decision: text('decision').notNull(),
  decidedByUserId: uuid('decided_by_user_id').notNull(),
  comment: text('comment'),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
  /** Visé pour le compte du directeur du Capital Humain, par délégation. */
  parDelegationDe: uuid('par_delegation_de'),
});

export const invitations = pgTable('invitations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  personId: uuid('person_id').notNull(),
  email: text('email').notNull(),
  role: text('role').notNull(),
  tokenHash: text('token_hash').notNull(),
  /** Null : partie d'elle-même, le jour où son contrat commence (migration 0085). */
  invitedByUserId: uuid('invited_by_user_id'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id'),
  tableName: text('table_name').notNull(),
  rowId: uuid('row_id'),
  action: text('action').notNull(),
  actorUserId: uuid('actor_user_id'),
  oldData: jsonb('old_data'),
  newData: jsonb('new_data'),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Recrutement ----------

export const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const jobPostings = pgTable('job_postings', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  /** OFF-AAAA-NNN — numéroté par organisation et par année (cf. 0016). */
  reference: text('reference').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  orgUnitId: uuid('org_unit_id'),
  contractType: text('contract_type').notNull(),
  location: text('location'),
  deadline: date('deadline'),
  requiredDocuments: text('required_documents').array().notNull(),
  /** Le profil recherché (cf. 0056) : des listes fermées, rien de saisi. */
  niveauEtudes: text('niveau_etudes'),
  experienceMin: smallint('experience_min'),
  /** Jamais au-dessus de l'expérience minimum (cf. 0132). */
  experiencePoste: smallint('experience_poste'),
  /** Les langues exigées en plus du français ; leurs niveaux à part (cf. 0132). */
  langues: text('langues').array().notNull().default([]),
  niveauxLangues: jsonb('niveaux_langues')
    .$type<Partial<Record<string, NiveauxLangue>>>()
    .notNull()
    .default({}),
  dureeMois: smallint('duree_mois'),
  status: text('status').notNull().default('draft'),
  publicSlug: text('public_slug').notNull(),
  createdByUserId: uuid('created_by_user_id').notNull(),
  /** Le jour où l'offre a été rendue publique (la dernière fois). */
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Numérotation des offres — à part de la table, et jamais décrémentée.
 *
 * Déduire le prochain numéro des offres présentes le rendrait à la suppression
 * d'une offre : deux campagnes porteraient alors la même référence dans les
 * archives (cf. migration 0017).
 */
export const jobPostingCounters = pgTable(
  'job_posting_counters',
  {
    tenantId: uuid('tenant_id').notNull(),
    year: integer('year').notNull(),
    lastNumber: integer('last_number').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.year] })],
);

export const applications = pgTable('applications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  jobPostingId: uuid('job_posting_id').notNull(),
  givenName: text('given_name').notNull(),
  familyName: text('family_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  message: text('message'),
  stage: text('stage').notNull().default('received'),
  /** Chiffrée au repos (migration 0079) : vide, la ligne date d'avant. */
  cleVersion: smallint('cle_version'),
  /** L'empreinte à clé de l'adresse : une candidature par adresse et par offre. */
  emailIndex: bytea('email_index'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const applicationDocuments = pgTable('application_documents', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  applicationId: uuid('application_id').notNull(),
  label: text('label').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  cleVersion: smallint('cle_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const absenceDocuments = pgTable('absence_documents', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  requestId: uuid('request_id').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull().default('application/pdf'),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  /** NULL : déposé avant le chiffrement (migration 0090), en clair. */
  cleVersion: smallint('cle_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Pièces justificatives & notifications ----------

export const employeeDocuments = pgTable('employee_documents', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  category: text('category').notNull(),
  label: text('label').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  /** NULL : déposé avant le chiffrement (migration 0090), en clair. */
  cleVersion: smallint('cle_version'),
  status: text('status').notNull().default('pending'),
  uploadedByUserId: uuid('uploaded_by_user_id').notNull(),
  uploadedBySide: text('uploaded_by_side').notNull(),
  reviewedByUserId: uuid('reviewed_by_user_id'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewComment: text('review_comment'),
  confieeAEmployeeId: uuid('confiee_a_employee_id'),
  /** Confiée aux backups avant la fin de la fenêtre de 48 heures (ADR-0128). */
  ouverteAuxBackupsLe: timestamp('ouverte_aux_backups_le', { withTimezone: true }),
  /** CNI et passeport : la date d'expiration, que l'agent donne au dépôt. */
  expiresOn: date('expires_on'),
  /** CNI et passeport : une nouvelle pièce, qui remplace celle de la fiche. */
  renouvellement: boolean('renouvellement').notNull().default(false),
  /** Avance à chaque fichier remplacé : qui vérifie dit lequel il a ouvert. */
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  recipientUserId: uuid('recipient_user_id').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  dedupeKey: text('dedupe_key'),
  readAt: timestamp('read_at', { withTimezone: true }),
  /** Rangée hors de la boîte, jamais perdue : voir 0021. */
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  /** Remplacée par une plus récente sur le même sujet : hors de la boîte. Voir 0054. */
  remplaceeLe: timestamp('remplacee_le', { withTimezone: true }),
  /** Effacée par qui l'a reçue (boîte ou archives vidées) : nulle part. Voir 0106. */
  effaceeLe: timestamp('effacee_le', { withTimezone: true }),
  /** Le sujet que la personne règle (catalogue des contrats). Voir 0093. */
  sujet: text('sujet'),
  /** Faux : voulue par courriel seulement, elle ne se montre pas. */
  dansLaPlateforme: boolean('dans_la_plateforme').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Un sujet réglé par une personne : où ses notifications la trouvent. Voir 0093. */
export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  sujet: text('sujet').notNull(),
  plateforme: boolean('plateforme').notNull(),
  courriel: boolean('courriel').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Ce qui vaut pour tous ses sujets : la pause pendant ses congés. */
export const notificationReglages = pgTable('notification_reglages', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  pauseConges: boolean('pause_conges').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const documentRequests = pgTable('document_requests', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  docTypes: text('doc_types').array().notNull(),
  /** Bulletin de salaire : le premier et le dernier mois demandés, au 1er du mois (0098). */
  payslipFrom: date('payslip_from'),
  payslipTo: date('payslip_to'),
  /** Bulletin de salaire : les N derniers mois. */
  payslipLastMonths: smallint('payslip_last_months'),
  note: text('note'),
  status: text('status').notNull().default('received'),
  requestedByUserId: uuid('requested_by_user_id').notNull(),
  handledByUserId: uuid('handled_by_user_id'),
  pickupContact: text('pickup_contact'),
  hrMessage: text('hr_message'),
  processingAt: timestamp('processing_at', { withTimezone: true }),
  readyAt: timestamp('ready_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  confieeAEmployeeId: uuid('confiee_a_employee_id'),
  /** Confiée aux backups avant la fin de la fenêtre de 48 heures (ADR-0128). */
  ouverteAuxBackupsLe: timestamp('ouverte_aux_backups_le', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Le document remis en ligne : déposé par qui traite la demande, chiffré au repos (0099). */
export const documentRequestFiles = pgTable('document_request_files', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  requestId: uuid('request_id').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  cleVersion: smallint('cle_version').notNull(),
  uploadedByUserId: uuid('uploaded_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * La lettre de demande jointe par l'agent à une demande de mise en
 * disponibilité, de renouvellement ou de domiciliation, chiffrée au repos ;
 * pour une décision, avec la date écrite sur la lettre (0133).
 */
export const documentRequestLettres = pgTable('document_request_lettres', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  requestId: uuid('request_id').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  cleVersion: smallint('cle_version').notNull(),
  datee: date('datee'),
  uploadedByUserId: uuid('uploaded_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Le certificat de mariage joint à une demande de mise à jour, le temps de
 * sa décision : validée, il rejoint les pièces du dossier (0114).
 */
export const profileChangeDocuments = pgTable('profile_change_documents', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  requestId: uuid('request_id').notNull(),
  category: text('category').notNull(),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  cleVersion: smallint('cle_version').notNull(),
  uploadedByUserId: uuid('uploaded_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Textes de référence (0023) ----------

export const referenceTexts = pgTable('reference_texts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  reference: text('reference'),
  effectiveOn: date('effective_on'),
  pdfFilename: text('pdf_filename'),
  pdfData: bytea('pdf_data'),
  pdfSize: integer('pdf_size'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const referenceChapters = pgTable('reference_chapters', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  textId: uuid('text_id').notNull(),
  number: integer('number').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const referenceSections = pgTable('reference_sections', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  chapterId: uuid('chapter_id').notNull(),
  number: integer('number').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const referenceArticles = pgTable('reference_articles', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  textId: uuid('text_id').notNull(),
  chapterId: uuid('chapter_id').notNull(),
  sectionId: uuid('section_id'),
  number: integer('number').notNull(),
  label: text('label'),
  title: text('title'),
  body: text('body').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- APIX Academy (0025) ----------

export const academyCourses = pgTable('academy_courses', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  title: text('title').notNull(),
  summary: text('summary'),
  category: text('category').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdByUserId: uuid('created_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  quizQuestionCount: integer('quiz_question_count').notNull().default(10),
  /** La durée de l'évaluation, en minutes, réglée par qui gère le catalogue (ADR-0073). */
  quizDurationMinutes: integer('quiz_duration_minutes').notNull().default(20),
  certificateValidityMonths: integer('certificate_validity_months'),
  /** Le formateur : un agent de l'APIX (son dossier), ou une personne extérieure (son nom). */
  formateurEmployeeId: uuid('formateur_employee_id'),
  formateurNom: text('formateur_nom'),
});

export const academyModules = pgTable('academy_modules', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  courseId: uuid('course_id').notNull(),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const academyLessons = pgTable('academy_lessons', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  courseId: uuid('course_id').notNull(),
  moduleId: uuid('module_id').notNull(),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  videoProvider: text('video_provider'),
  videoUid: text('video_uid'),
  videoStatus: text('video_status').notNull().default('absente'),
  videoError: text('video_error'),
  durationSeconds: doublePrecision('duration_seconds'),
  /** L'envoi qui remplacera la vidéo prête, et si la leçon sera à revoir. */
  remplacementUid: text('remplacement_uid'),
  remplacementARevoir: boolean('remplacement_a_revoir'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const academyLessonSupports = pgTable('academy_lesson_supports', {
  lessonId: uuid('lesson_id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  filename: text('filename').notNull(),
  data: bytea('data').notNull(),
  size: integer('size').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const academyLessonProgress = pgTable(
  'academy_lesson_progress',
  {
    tenantId: uuid('tenant_id').notNull(),
    employeeId: uuid('employee_id').notNull(),
    lessonId: uuid('lesson_id').notNull(),
    watched: jsonb('watched').$type<Array<[number, number]>>().notNull(),
    watchedSeconds: doublePrecision('watched_seconds').notNull().default(0),
    positionSeconds: doublePrecision('position_seconds').notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.lessonId] })],
);

export const academyViewers = pgTable('academy_viewers', {
  employeeId: uuid('employee_id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  sessionId: uuid('session_id').notNull(),
  lessonId: uuid('lesson_id').notNull(),
  tokens: doublePrecision('tokens').notNull(),
  tokensAt: timestamp('tokens_at', { withTimezone: true }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- APIX Academy — « Ma liste » (0028) ----------

export const academyBookmarks = pgTable('academy_bookmarks', {
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  courseId: uuid('course_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Qui a vu les bonnes réponses d'une formation : son évaluation lui reste fermée (0092). */
export const academyReponsesVues = pgTable('academy_reponses_vues', {
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  courseId: uuid('course_id').notNull(),
  vuesLe: timestamp('vues_le', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- APIX Academy — évaluation et certificats (0027) ----------

/** Un choix de réponse, tel que la banque le garde. */
export interface OptionQuestion {
  id: string;
  text: string;
  correct: boolean;
}

export const academyQuestions = pgTable('academy_questions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  courseId: uuid('course_id').notNull(),
  position: integer('position').notNull(),
  prompt: text('prompt').notNull(),
  kind: text('kind').notNull(),
  options: jsonb('options').$type<OptionQuestion[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Une question telle qu'elle a été POSÉE : ordre des choix et bonnes réponses figés. */
export interface QuestionPosee {
  id: string;
  prompt: string;
  kind: 'unique' | 'multiple';
  options: Array<{ id: string; text: string }>;
  correct: string[];
}

export const academyQuizAttempts = pgTable('academy_quiz_attempts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  courseId: uuid('course_id').notNull(),
  questions: jsonb('questions').$type<QuestionPosee[]>().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  /** L'ancienne heure limite : vide depuis que l'évaluation n'en a plus (ADR-0049). */
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  answers: jsonb('answers').$type<Record<string, string[]>>(),
  score: doublePrecision('score'),
  passed: boolean('passed'),
});

export const academyCertificates = pgTable('academy_certificates', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  courseId: uuid('course_id'),
  attemptId: uuid('attempt_id'),
  number: text('number').notNull(),
  holderName: text('holder_name').notNull(),
  holderNumber: text('holder_number').notNull(),
  courseTitle: text('course_title').notNull(),
  courseCategory: text('course_category').notNull(),
  organizationName: text('organization_name').notNull(),
  /** Vide pour une formation sans évaluation, suivie en entier (ADR-0049). */
  score: doublePrecision('score'),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  /** Pourquoi il a été révoqué (une réémission le dit par `reemisSous`). */
  revocationMotif: text('revocation_motif'),
  revoqueParUserId: uuid('revoque_par_user_id'),
  /** Réémis : le numéro du certificat qui le remplace. */
  reemisSous: text('reemis_sous'),
});

// ---------- Objectifs (0042), inutilisés depuis l'ADR-0149 ----------

export const objectifs = pgTable('objectifs', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  niveau: text('niveau').notNull(),
  annee: integer('annee').notNull(),
  diffusion: text('diffusion'),
  directionId: uuid('direction_id'),
  employeeId: uuid('employee_id'),
  nature: text('nature').notNull().default('libre'),
  courseId: uuid('course_id'),
  titre: text('titre').notNull(),
  description: text('description'),
  echeance: date('echeance'),
  evaluation: text('evaluation'),
  evalueLe: timestamp('evalue_le', { withTimezone: true }),
  commentaire: text('commentaire'),
  auteurEmployeeId: uuid('auteur_employee_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Fiches d'objectifs (0043, une par année depuis 0111) ----------

export const objectifsFiches = pgTable('objectifs_fiches', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  annee: integer('annee').notNull(),
  contenu: jsonb('contenu').notNull().default([]),
  auteurEmployeeId: uuid('auteur_employee_id'),
  // 0045 : ce que l'agent commente, ce que le n+1 en dit ; 0046 : où l'agent
  // dit en être de chaque objectif (atteint, partiel, non_atteint).
  statuts: jsonb('statuts').notNull().default({}),
  commentairesAgent: jsonb('commentaires_agent').notNull().default({}),
  commentairesEnvoyesLe: timestamp('commentaires_envoyes_le', { withTimezone: true }),
  commentairesN1: jsonb('commentaires_n1').notNull().default({}),
  evaluationNote: text('evaluation_note'),
  evaluationValideeLe: timestamp('evaluation_validee_le', { withTimezone: true }),
  evaluateurEmployeeId: uuid('evaluateur_employee_id'),
  // 0112 : l'atteinte de chaque objectif selon le n+1, et les objectifs
  // reportés à l'année suivante.
  atteintesN1: jsonb('atteintes_n1').notNull().default({}),
  reportsN1: jsonb('reports_n1').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Le jour de l'évaluation annuelle (0111) : un jour et un mois qui reviennent
 * chaque année ; une ligne par organisation. Sans ligne, le 15 décembre.
 */
export const objectiveReviewSchedule = pgTable('objective_review_schedule', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  reviewMonth: smallint('review_month').notNull().default(12),
  reviewDay: smallint('review_day').notNull().default(15),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Évaluation annuelle sur la grille de l'APIX (0123, ADR-0149) ----------

/** La période de la fixation des objectifs d'une année (0145, ADR-0274). */
export const objectifsPeriodes = pgTable('objectifs_periodes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  annee: smallint('annee').notNull(),
  du: date('du').notNull(),
  au: date('au').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * La période de l'évaluation des N+1 d'une année, à la minute près, que
 * la personne qui dirige la DCH ouvrait et fermait (0161, ADR-0326). Sans
 * usage depuis l'ADR-0344, comme les deux tables suivantes : une prochaine
 * migration les retirera.
 */
export const evaluationDesN1Periodes = pgTable('evaluation_des_n1_periodes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  annee: smallint('annee').notNull(),
  ouverture: timestamp('ouverture', { withTimezone: true }).notNull(),
  fermeture: timestamp('fermeture', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Les réponses à l'évaluation des N+1 : pour chaque N+1 évalué, les comptes
 * de ses niveaux, chiffrés, sans rien qui dise qui a répondu (0162, ADR-0328).
 */
export const evaluationDesN1Resultats = pgTable(
  'evaluation_des_n1_resultats',
  {
    tenantId: uuid('tenant_id').notNull(),
    annee: smallint('annee').notNull(),
    n1EmployeeId: uuid('n1_employee_id').notNull(),
    comptes: bytea('comptes').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.annee, table.n1EmployeeId] })],
);

/** Qui a déjà évalué son N+1 dans l'année, par une empreinte à clé (0162, ADR-0328). */
export const evaluationDesN1Participations = pgTable(
  'evaluation_des_n1_participations',
  {
    tenantId: uuid('tenant_id').notNull(),
    annee: smallint('annee').notNull(),
    empreinte: bytea('empreinte').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.annee, table.empreinte] })],
);

/**
 * Les réponses à l'évaluation de la personne qui dirige la direction : pour
 * chaque personne évaluée, les comptes de ses niveaux, chiffrés, sans rien
 * qui dise qui a répondu (0163, ADR-0344).
 */
export const evaluationDesDirecteursResultats = pgTable(
  'evaluation_des_directeurs_resultats',
  {
    tenantId: uuid('tenant_id').notNull(),
    annee: smallint('annee').notNull(),
    directeurEmployeeId: uuid('directeur_employee_id').notNull(),
    comptes: bytea('comptes').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.annee, table.directeurEmployeeId] })],
);

/**
 * La réponse de chaque agent, brouillon puis envoyée, chiffrée sous une
 * empreinte à clé de l'agent, qui la relit dans son auto-évaluation (0163,
 * ADR-0344).
 */
export const evaluationDesDirecteursReponses = pgTable(
  'evaluation_des_directeurs_reponses',
  {
    tenantId: uuid('tenant_id').notNull(),
    annee: smallint('annee').notNull(),
    empreinte: bytea('empreinte').notNull(),
    reponse: bytea('reponse').notNull(),
    envoyee: boolean('envoyee').notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.tenantId, table.annee, table.empreinte] })],
);

/** La période d'évaluation d'une année : la campagne y lit ses dates (ADR-0211). */
export const evaluationPeriodes = pgTable('evaluation_periodes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  annee: smallint('annee').notNull(),
  du: date('du').notNull(),
  au: date('au').notNull(),
  /** La fin de l'auto-évaluation, dans la période (0137, ADR-0211). */
  autoAu: date('auto_au'),
  /** L'avis d'ouverture des grilles (0123) : plus écrit depuis l'ADR-0316. */
  ouvertureAnnonceeLe: timestamp('ouverture_annoncee_le', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * La fiche d'entretien d'un agent pour une année (0137, ADR-0211) : son
 * auto-évaluation, et l'évaluateur de la campagne quand l'administration le
 * choisit (sinon, le N+1 de l'organigramme).
 */
export const fichesEntretien = pgTable('fiches_entretien', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  annee: smallint('annee').notNull(),
  evaluateurEmployeeId: uuid('evaluateur_employee_id'),
  /** Les objectifs fixés pour l'année, dans l'ordre de la fiche (0138, ADR-0215). */
  objectifs: jsonb('objectifs').notNull().default([]),
  auto: jsonb('auto'),
  autoTransmiseLe: timestamp('auto_transmise_le', { withTimezone: true }),
  /** La première transmission, qu'une reprise ne repousse pas (0153, ADR-0296). */
  autoPremiereTransmissionLe: timestamp('auto_premiere_transmission_le', { withTimezone: true }),
  /** L'évaluation du N+1 et la partie réservée, à part (0139, ADR-0216). */
  evaluation: jsonb('evaluation'),
  reservee: jsonb('reservee'),
  evaluationParEmployeeId: uuid('evaluation_par_employee_id'),
  evaluationTransmiseLe: timestamp('evaluation_transmise_le', { withTimezone: true }),
  /** L'agent encadre une équipe : figé à la transmission de l'évaluation (0152, ADR-0295). */
  encadreUneEquipe: boolean('encadre_une_equipe'),
  /** La validation par l'agent, ou son dernier renvoi au N+1, avec son mot (0140, ADR-0217). */
  valideeLe: timestamp('validee_le', { withTimezone: true }),
  /** Le renvoi n'existe plus (ADR-0267) : ces deux colonnes ne s'écrivent ni ne se lisent. */
  renvoyeeLe: timestamp('renvoyee_le', { withTimezone: true }),
  renvoiMot: text('renvoi_mot'),
  /** Les commentaires du N+2, qui les a écrits, leur transmission au N+1 (0141, ADR-0218). */
  commentairesN2: text('commentaires_n2'),
  commentairesN2Par: uuid('commentaires_n2_par'),
  commentairesN2TransmisLe: timestamp('commentaires_n2_transmis_le', { withTimezone: true }),
  /** La reprise au N+2, la transmission à la DCH et qui l'a faite (0142, ADR-0221). */
  repriseN2Le: timestamp('reprise_n2_le', { withTimezone: true }),
  transmiseDchLe: timestamp('transmise_dch_le', { withTimezone: true }),
  transmiseDchPar: uuid('transmise_dch_par'),
  /** L'identité de l'agent sur sa fiche, figée à la transmission à la DCH (ADR-0314). */
  identiteFigee: jsonb('identite_figee'),
  /** L'envoi au N+2 avec l'évaluation (0147, ADR-0278), et à qui, gardé à l'envoi (0149, ADR-0289). */
  envoyeeN2Le: timestamp('envoyee_n2_le', { withTimezone: true }),
  envoyeeN2A: uuid('envoyee_n2_a'),
  /**
   * Le parcours de signature (0172, ADR-0417) : la fiche passe ensuite par le
   * N+2, au choix du N+1 ; la signature du N+1, la partie réservée validée.
   */
  n2ApresSignature: boolean('n2_apres_signature').notNull().default(false),
  reserveeValideeLe: timestamp('reservee_validee_le', { withTimezone: true }),
  /** Les objectifs de l'année fixés par le N+1 : son brouillon, puis leur transmission (0145, ADR-0274). */
  objectifsBrouillon: jsonb('objectifs_brouillon'),
  objectifsParEmployeeId: uuid('objectifs_par_employee_id'),
  objectifsTransmisLe: timestamp('objectifs_transmis_le', { withTimezone: true }),
  /** Les commentaires de l'agent à la validation : le brouillon, puis sa réponse (0151, ADR-0294). */
  commentairesAgent: jsonb('commentaires_agent'),
  /**
   * Les objectifs corrigés par un import en cours de campagne (0173,
   * ADR-0441) : le jour de la correction ; les objectifs ajoutés que
   * l'agent note seuls, l'auto-évaluation rendue, jusqu'à sa transmission ;
   * les dates du parcours d'avant la correction, pour l'historique.
   */
  objectifsCorrigesLe: timestamp('objectifs_corriges_le', { withTimezone: true }),
  objectifsANoter: jsonb('objectifs_a_noter'),
  avantLaCorrection: jsonb('avant_la_correction'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * La grille d'un agent pour une année (0123), inutilisée depuis l'ADR-0316 :
 * la table part avec une migration destructive, à une version suivante.
 */
export const evaluationGrilles = pgTable('evaluation_grilles', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  annee: smallint('annee').notNull(),
  modele: text('modele').notNull(),
  etat: text('etat').notNull().default('brouillon'),
  contenu: jsonb('contenu').notNull().default({}),
  identification: jsonb('identification'),
  evaluateurEmployeeId: uuid('evaluateur_employee_id'),
  envoyeeLe: timestamp('envoyee_le', { withTimezone: true }),
  renvoiMot: text('renvoi_mot'),
  renvoyeeLe: timestamp('renvoyee_le', { withTimezone: true }),
  commentairesAgent: text('commentaires_agent'),
  valideeAgentLe: timestamp('validee_agent_le', { withTimezone: true }),
  n2EmployeeId: uuid('n2_employee_id'),
  n2Identite: jsonb('n2_identite'),
  envoyeeN2Le: timestamp('envoyee_n2_le', { withTimezone: true }),
  /** Le N+1 a repris la grille au N+2, qui ne l'avait pas validée (0125). */
  repriseN2Le: timestamp('reprise_n2_le', { withTimezone: true }),
  commentairesN2: text('commentaires_n2'),
  valideeN2Le: timestamp('validee_n2_le', { withTimezone: true }),
  termineeLe: timestamp('terminee_le', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Les courriels qui partent : mis en file avec le geste, envoyés après (0083). */
export const outboundEmails = pgTable('outbound_emails', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  kind: text('kind').notNull(),
  subjectId: uuid('subject_id'),
  // Vide pour un candidat : son adresse se lit, chiffrée, au départ (0094, 0095).
  recipient: text('recipient'),
  subject: text('subject').notNull(),
  // Chiffré, et effacé dès que le courriel est parti ou abandonné.
  bodyEncrypted: text('body_encrypted'),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});

/** Les clés d'accès : globales, comme les sessions (migration 0144, ADR-0247). */
export const clesDAcces = pgTable('cles_d_acces', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  identifiant: text('identifiant').notNull(),
  clePublique: bytea('cle_publique').notNull(),
  algorithme: integer('algorithme').notNull(),
  compteur: bigint('compteur', { mode: 'number' }).notNull().default(0),
  transports: text('transports').array().notNull().default([]),
  sauvegardee: boolean('sauvegardee').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  derniereUtilisation: timestamp('derniere_utilisation', { withTimezone: true }),
  /** Le système et le navigateur de sa création (migration 0171, ADR-0405) ; `null` : avant. */
  appareil: text('appareil'),
});

/** Le défi d'une création ou d'une connexion par clé d'accès (migration 0144). */
export const defisDeCle = pgTable('defis_de_cle', {
  id: uuid('id').primaryKey(),
  jetonHash: text('jeton_hash').notNull(),
  defi: text('defi').notNull(),
  usage: text('usage').$type<'creation' | 'connexion'>().notNull(),
  userId: uuid('user_id'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
