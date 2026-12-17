import { z } from 'zod';
import { capaciteSchema } from './acces';

/**
 * Primitives partagées : erreurs, auth, pagination, santé.
 *
 * Ce module n'importe RIEN d'autre du paquet. Il vit à part parce que
 * `index.ts` en dépendait tout en réexportant les modules qui, eux, en
 * dépendaient aussi : le cycle index → employees → index laissait
 * `contractTypeSchema` indéfini dès qu'on chargeait les contrats hors bundle
 * (vitest résout le paquet vers les sources). Rien ne doit plus importer
 * depuis « ./index ».
 */

// ---------- Erreurs (RFC 9457) ----------

/** Corps d'erreur `application/problem+json` renvoyé par l'API. */
export const problemSchema = z.object({
  type: z.string().default('about:blank'),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  /** Code stable, documenté, jamais renommé (ex : `auth.invalid_credentials`). */
  code: z.string().optional(),
});
export type Problem = z.infer<typeof problemSchema>;

// ---------- Auth ----------

export const PASSWORD_MIN_LENGTH = 10;

/**
 * Les mots que l'on essaie en premier pour deviner un mot de passe, ceux du
 * monde entier et ceux d'ici. Une fois retirés les chiffres, les signes et
 * les accents, « Motdepasse2026! » n'est plus que « motdepasse », et
 * « Apix@Dakar2026 » que « apix » puis « dakar » (ADR-0392).
 */
const MOTS_COURANTS = new Set([
  'motdepasse',
  'motdepass',
  'mdp',
  'password',
  'passwd',
  'pass',
  'passe',
  'azerty',
  'azertyuiop',
  'qwerty',
  'qwertyuiop',
  'abc',
  'abcd',
  'abcde',
  'abcdef',
  'bonjour',
  'bonsoir',
  'salut',
  'hello',
  'bienvenue',
  'welcome',
  'soleil',
  'amour',
  'jetaime',
  'iloveyou',
  'secret',
  'admin',
  'administrateur',
  'administration',
  'utilisateur',
  'user',
  'test',
  'changeme',
  'letmein',
  'senegal',
  'dakar',
  'thies',
  'teranga',
  'apix',
  'rh',
  'drh',
  'dch',
  'capitalhumain',
  'evaluation',
  'campagne',
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
]);

/**
 * Le mot de passe n'est fait que de mots courants (trois au plus), une fois
 * retirés chiffres, signes et accents : il se devine.
 */
export function motDePasseCourant(password: string): boolean {
  const lettres = password
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (!lettres) return false;
  // Le nombre de mots courants qu'il faut pour écrire les i premières lettres.
  const mots: number[] = Array.from({ length: lettres.length + 1 }, () => Infinity);
  mots[0] = 0;
  for (let fin = 1; fin <= lettres.length; fin += 1) {
    for (let debut = Math.max(0, fin - 14); debut < fin; debut += 1) {
      if (mots[debut]! + 1 < mots[fin]! && MOTS_COURANTS.has(lettres.slice(debut, fin))) {
        mots[fin] = mots[debut]! + 1;
      }
    }
  }
  return mots[lettres.length]! <= 3;
}

export interface PasswordRule {
  libelle: string;
  ok: (password: string) => boolean;
}

/**
 * La politique de mot de passe — SOURCE UNIQUE.
 *
 * L'écran affiche cette liste et la coche en direct ; le serveur revalide la
 * MÊME liste. Une politique écrite deux fois dérive : la coche verte finirait
 * par promettre ce que l'API refuse, ou l'inverse.
 *
 * Le serveur refuse aussi, sans que l'écran les liste, un mot de passe fait
 * de mots courants et celui qui reprend l'adresse (ADR-0401) : son refus dit
 * alors pourquoi.
 */
export const PASSWORD_RULES: PasswordRule[] = [
  {
    libelle: `${PASSWORD_MIN_LENGTH} caractères minimum`,
    ok: (p) => p.length >= PASSWORD_MIN_LENGTH,
  },
  { libelle: 'Une majuscule', ok: (p) => /[A-Z]/.test(p) },
  { libelle: 'Une minuscule', ok: (p) => /[a-z]/.test(p) },
  { libelle: 'Un chiffre', ok: (p) => /\d/.test(p) },
  { libelle: 'Un caractère spécial', ok: (p) => /[^A-Za-z0-9]/.test(p) },
];

export const PASSWORD_GIVEN_NAME_RULE = 'Différent de votre prénom';

/** Sans accents ni capitales : « Élodie » et « elodie » se comparent. */
const sansAccents = (texte: string): string =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Les prénoms du compte, un par un (« Awa Marie », « Marie-Awa ») : ceux de
 * trois lettres au moins. En dessous, trop de mots les contiennent par
 * hasard ; la règle cesse de s'appliquer, comme celle de l'adresse.
 */
export function prenomsDuCompte(prenoms: string): string[] {
  return sansAccents(prenoms)
    .split(/[^a-z]+/)
    .filter((prenom) => prenom.length >= 3);
}

/** Le mot de passe ne reprend aucun des prénoms du compte (ADR-0401). */
export function passwordDiffersFromGivenNames(password: string, prenoms: string): boolean {
  const p = sansAccents(password);
  return prenomsDuCompte(prenoms).every((prenom) => !p.includes(prenom));
}

/**
 * Le mot de passe ne reprend pas l'identifiant.
 *
 * On compare la partie locale de l'adresse par fenêtres de quatre caractères :
 * « diop » dans « diop2026! » se voit, alors qu'une comparaison stricte le
 * laisserait passer. En dessous de trois caractères la règle ne veut rien dire
 * — trop d'homonymies fortuites — et elle cesse alors de s'appliquer.
 */
export function passwordDiffersFromEmail(password: string, email: string): boolean {
  const local = (email.split('@')[0] ?? '').toLowerCase();
  if (local.length < 3) return true;
  const p = password.toLowerCase();
  if (local.length < 4) return !p.includes(local);
  for (let i = 0; i <= local.length - 4; i += 1) {
    if (p.includes(local.slice(i, i + 4))) return false;
  }
  return true;
}

/**
 * Les règles à afficher, celle des prénoms comprise quand le compte en a un.
 * L'adresse et les mots courants restent au serveur (ADR-0401).
 */
export function passwordRulesFor(prenoms: string): PasswordRule[] {
  if (prenomsDuCompte(prenoms).length === 0) return PASSWORD_RULES;
  return [
    ...PASSWORD_RULES,
    { libelle: PASSWORD_GIVEN_NAME_RULE, ok: (p) => passwordDiffersFromGivenNames(p, prenoms) },
  ];
}

/** Ce qui manque encore, en une phrase — c'est ce que le serveur renverra. */
export function passwordShortfall(password: string): string | null {
  const manque = PASSWORD_RULES.filter((r) => !r.ok(password)).map((r) => r.libelle.toLowerCase());
  const phrases: string[] = [];
  if (manque.length > 0) phrases.push(`Le mot de passe doit comporter : ${manque.join(', ')}.`);
  if (motDePasseCourant(password)) {
    phrases.push('Ce mot de passe se devine trop facilement : choisissez-en un autre.');
  }
  return phrases.length > 0 ? phrases.join(' ') : null;
}

export const passwordSchema = z
  .string()
  .max(128)
  .superRefine((valeur, ctx) => {
    const manque = passwordShortfall(valeur);
    if (manque) ctx.addIssue({ code: 'custom', message: manque });
  });

export const registerInputSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(120),
    givenName: z.string().trim().min(1).max(80),
    familyName: z.string().trim().min(1).max(80).toUpperCase(),
    email: z.email().max(254),
    password: passwordSchema,
  })
  // Les règles qui croisent deux champs ne peuvent pas vivre dans
  // `passwordSchema` : elles ont besoin du prénom et de l'adresse.
  .refine((v) => passwordDiffersFromGivenNames(v.password, v.givenName), {
    message: 'Le mot de passe ne doit pas reprendre votre prénom.',
    path: ['password'] as PropertyKey[],
  })
  .refine((v) => passwordDiffersFromEmail(v.password, v.email), {
    message: 'Le mot de passe ne doit pas reprendre votre adresse email.',
    path: ['password'] as PropertyKey[],
  });
export type RegisterInput = z.infer<typeof registerInputSchema>;

/**
 * La clé des copies que le navigateur garde des saisies (ADR-0404), en
 * base64url : 32 octets, pour AES-GCM. Elle nomme son compte
 * (`organisation:utilisateur`) : un onglet ouvert par un autre compte du
 * même navigateur ne la prend pas pour la sienne.
 */
export interface CleDesCopies {
  cle: string;
  compte: string;
}

export const loginInputSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
  /** Requis si l'utilisateur appartient à plusieurs organisations. */
  organizationSlug: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/)
    .optional(),
  /**
   * Depuis la page de connexion de l'administration (ADR-0210) : seul un
   * compte d'administration y ouvre sa session.
   */
  administration: z.boolean().optional(),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

/** Mot de passe oublié : l'adresse du compte, rien d'autre. */
export const demandeDeLienSchema = z.object({ email: z.email().max(254) });
export type DemandeDeLien = z.infer<typeof demandeDeLienSchema>;

/** Le mot de passe choisi depuis le lien : la politique se vérifie au serveur, avec l'adresse. */
export const nouveauMotDePasseSchema = z.object({ password: z.string().min(1).max(128) });
export type NouveauMotDePasse = z.infer<typeof nouveauMotDePasseSchema>;

/** Ce que la page du lien apprend : l'adresse du compte, pour la règle qui la croise. */
/** Le lien valable : l'adresse qu'il rouvre, et les prénoms du compte, pour ses règles. */
export type LienDeReinitialisation =
  { valide: true; email: string; prenoms: string } | { valide: false };

/**
 * Deux sortes de comptes : l'administrateur (compte technique, hors
 * organigramme) et l'agent. Le reste — viser, traiter, gérer — se lit dans
 * l'organigramme et dans les délégations de la DCH (cf. acces.ts).
 */
export const membershipRoleSchema = z.enum(['admin', 'employee']);
export type MembershipRole = z.infer<typeof membershipRoleSchema>;

export const sessionUserSchema = z.object({
  userId: z.uuid(),
  email: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  tenantId: z.uuid(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  role: membershipRoleSchema,
  /**
   * Ce qu'il peut faire de plus qu'un agent — calculé à chaque requête depuis
   * l'organigramme et les délégations de la DCH.
   */
  capacites: z.array(capaciteSchema).default([]),
  /** Il a un dossier d'agent (l'administrateur technique peut ne pas en avoir). */
  estAgent: z.boolean().default(false),
  /** Dirige la Direction du Capital Humain : toutes les habilitations, et les délégations. */
  dirigeLaDCH: z.boolean().default(false),
  /**
   * Le « Tableau de bord » tenu de la DCH : la personne qui la dirige, ou à
   * qui elle le confie. Pas celui que le rôle d'administrateur donne aussi :
   * seul ce pilotage-là ouvre les évaluations annuelles (ADR-0398).
   */
  pilotageDeLaDCH: z.boolean().default(false),
  /** Directeur général : la tête de l'organigramme, que personne n'évalue. */
  estDG: z.boolean().default(false),
  /**
   * La clé d'accès que la session doit encore apporter (ADR-0399) : un compte
   * d'administration ou de la DCH n'ouvre ses pages qu'avec elle.
   * `a_creer` : la session vient du courriel (code ou lien), la clé se crée
   * maintenant ; `a_presenter` : la session ne vient que du mot de passe,
   * il faut se reconnecter avec la clé. `null` : rien n'est exigé.
   */
  cleDAcces: z.enum(['a_creer', 'a_presenter']).nullable().default(null),
  /**
   * Il n'est plus en activité : son portail est restreint jusqu'à ce jour
   * (AAAA-MM-JJ), un mois après sa fin d'activité. `null` : en activité.
   */
  finDAcces: z.string().nullable().default(null),
  /** Le sexe à son dossier, pour l'icône de son compte. `null` : inconnu, ou pas de dossier. */
  gender: z.enum(['female', 'male']).nullable().default(null),
  /**
   * Le mode campagne (ADR-0211) : l'année de l'évaluation annuelle que la
   * plateforme montre seule à ses agents. `null` : la plateforme complète.
   */
  campagne: z.number().int().nullable().default(null),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

// ---------- Pagination (curseur opaque, ADR-0006) ----------

export const cursorPageQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type CursorPageQuery = z.infer<typeof cursorPageQuerySchema>;

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

// ---------- Santé ----------

export const healthSchema = z.object({
  /** `degraded` : l'API tourne, la base ne répond pas (réponse 503). */
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'down']),
  version: z.string(),
});
export type Health = z.infer<typeof healthSchema>;

// ---------- Noms de personnes ----------

/**
 * Le nom d'affichage d'une personne, quand la place manque.
 *
 * Au Sénégal, deux ou trois prénoms sont la règle plutôt que l'exception —
 * « Mouhamadou Moustapha Habib Kane ». Écrit en entier dans une carte ou une
 * colonne de tableau, le nom déborde ou se fait couper au milieu, et c'est
 * justement le NOM DE FAMILLE, à la fin, qui disparaît. On garde donc le
 * premier prénom en entier et on réduit les suivants à leur initiale :
 * « Mouhamadou M. H. Kane ».
 *
 * Les prénoms composés ne se coupent PAS sur leur trait d'union : « Jean-
 * Baptiste » est un seul prénom, « Jean B. » en ferait deux. Seule l'espace
 * sépare deux prénoms.
 */
/**
 * Le premier prénom, seul.
 *
 * « Mouhamadou Moustapha Salih » est un état civil ; « Mouhamadou » est la
 * façon dont on s'adresse à quelqu'un. Un message de remerciement qui récite
 * les trois prénoms sonne comme un formulaire administratif.
 */
export function premierPrenom(givenName: string): string {
  return givenName.trim().split(/\s+/)[0] ?? '';
}

/**
 * « de » ou « d' », selon ce qui suit.
 *
 * « le poste de Chargé d'affaires », mais « le poste d'Analyste marketing ».
 * L'élision se fait devant une voyelle et devant un h muet — et les intitulés
 * de poste qui commencent par un h en portent presque toujours un muet
 * (hôtesse, horticulteur, hydraulicien). Les rares h aspirés — « héros » — ne
 * sont pas des métiers.
 */
export function deElide(mot: string): string {
  const premier = mot.trim()[0]?.toLocaleLowerCase('fr') ?? '';
  return /[aeiouyàâäéèêëîïôöùûüh]/.test(premier) ? "d'" : 'de ';
}

/** La civilité d'une personne, selon son genre : « M. », « Mme », ou rien si on l'ignore. */
export function civilite(gender: string | null | undefined): 'M.' | 'Mme' | null {
  if (gender === 'male') return 'M.';
  if (gender === 'female') return 'Mme';
  return null;
}

/**
 * Un nom de famille s'écrit en capitales, partout (ADR-0360) : « Dia » donne
 * DIA, « Cissé » CISSÉ, accents gardés. Les espaces en trop s'effacent.
 */
export function nomDeFamille(texte: string): string {
  return texte.replace(/\s+/g, ' ').trim().toLocaleUpperCase('fr-FR');
}

export function nomAbrege(givenName: string, familyName: string): string {
  const nom = familyName.trim();
  const prenoms = givenName.trim().split(/\s+/).filter(Boolean);
  if (prenoms.length === 0) return nom;
  const [premier, ...suivants] = prenoms;
  const initiales = suivants.map((p) => `${[...p][0]!.toLocaleUpperCase('fr')}.`);
  return [premier, ...initiales, nom].filter(Boolean).join(' ');
}

/**
 * Plus court encore, pour la carte du compte : le premier prénom, l'initiale
 * du deuxième seulement, le nom — « Mouhamadou Moustapha Amine Ba » devient
 * « Mouhamadou M. Ba ».
 */
export function nomCourt(givenName: string, familyName: string): string {
  const nom = familyName.trim();
  const [premier, second] = givenName.trim().split(/\s+/).filter(Boolean);
  if (!premier) return nom;
  const initiale = second ? `${[...second][0]!.toLocaleUpperCase('fr')}.` : null;
  return [premier, initiale, nom].filter(Boolean).join(' ');
}
