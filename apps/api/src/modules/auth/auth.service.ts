import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { argonHash, argonVerify } from '../../common/argon';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import {
  compteAPrivileges,
  type LoginInput,
  type RegisterInput,
  type SessionUser,
} from '@teranga/contracts';
import { loadEnv } from '../../config/env';
import { TenantDb } from '../../db/tenant-db';
import * as t from '../../db/schema';
import { problem } from '../../common/problem';
import { capacitesDe } from '../acces/dch';
import { compteHorsDeLaCampagne } from '../campagne/evaluable';
import { accesDuCompte, dateLisible } from '../people/en-activite';

export interface IssuedSession {
  token: string;
  expiresAt: Date;
  user: SessionUser;
}

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

/**
 * Ce qui a ouvert une session (ADR-0399) : la clé d'accès ; le courriel (le
 * code ou le lien reçu, puis le mot de passe) ; le mot de passe seul.
 */
export type PreuveDeSession = 'cle' | 'courriel' | 'mot_de_passe';

/**
 * La clé que la session doit encore apporter : un compte d'administration
 * ou de la DCH n'ouvre ses pages qu'avec sa clé d'accès (ADR-0399).
 */
export function cleDAccesExigee(
  privilegie: boolean,
  preuve: PreuveDeSession | null,
): SessionUser['cleDAcces'] {
  if (!privilegie || preuve === 'cle') return null;
  return preuve === 'courriel' ? 'a_creer' : 'a_presenter';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** Les inscriptions de ce processus, l'une après l'autre (ADR-0392). */
let inscriptionsEnFile: Promise<unknown> = Promise.resolve();

@Injectable()
export class AuthService {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  /**
   * L'inscription publique crée une organisation : ouverte seulement sur une
   * base vide (la première organisation) ou si le serveur l'autorise.
   */
  async inscriptionOuverte(): Promise<boolean> {
    if (loadEnv().INSCRIPTION_OUVERTE) return true;
    const [compte] = await this.db.global.select({ id: t.users.id }).from(t.users).limit(1);
    return !compte;
  }

  async register(input: RegisterInput, meta: RequestMeta): Promise<IssuedSession> {
    // Fermée, la réponse part aussitôt : ni verrou, ni connexion retenue. Le
    // verrou passait avant cette question, et dix inscriptions simultanées
    // prenaient toutes les connexions à la base, pour tout le monde (ADR-0392).
    await this.refuserSiFermee();
    // Deux premières inscriptions simultanées ne font pas deux organisations :
    // le verrou tient jusqu'à ce que la première soit écrite. Dans ce
    // processus, elles passent l'une après l'autre : une seule attend le
    // verrou, les autres n'occupent pas de connexion pendant ce temps.
    const tour = inscriptionsEnFile.then(() =>
      this.db.global.transaction(async (verrou) => {
        await verrou.execute(sql`SELECT pg_advisory_xact_lock(hashtext('inscription'))`);
        return this.inscrire(input, meta);
      }),
    );
    inscriptionsEnFile = tour.catch(() => undefined);
    return tour;
  }

  private async refuserSiFermee(): Promise<void> {
    if (!(await this.inscriptionOuverte())) {
      problem(
        403,
        'auth.inscription_fermee',
        'Les inscriptions sont fermées',
        'Les comptes sont créés sur invitation de la Direction du Capital Humain.',
      );
    }
  }

  private async inscrire(input: RegisterInput, meta: RequestMeta): Promise<IssuedSession> {
    // Sous le verrou, la question se repose : une autre inscription a pu
    // passer entre-temps.
    await this.refuserSiFermee();
    const existing = await this.db.global
      .select({ id: t.users.id })
      .from(t.users)
      .where(sql`lower(${t.users.email}) = lower(${input.email})`)
      .limit(1);
    if (existing.length > 0) {
      problem(409, 'auth.email_taken', 'Un compte existe déjà avec cet email');
    }

    const tenantId = uuidv7();
    const userId = uuidv7();
    const passwordHash = await argonHash(input.password); // Argon2id par défaut
    const baseSlug = slugify(input.organizationName) || 'organisation';
    const slug = `${baseSlug}-${randomBytes(2).toString('hex')}`;

    await this.db.withTenant({ tenantId, userId }, async (tx) => {
      await tx.insert(t.users).values({
        id: userId,
        email: input.email,
        passwordHash,
        givenName: input.givenName,
        familyName: input.familyName,
      });
      await tx.insert(t.tenants).values({ id: tenantId, name: input.organizationName, slug });
      await tx.insert(t.userTenantMemberships).values({
        id: uuidv7(),
        tenantId,
        userId,
        role: 'admin',
      });
    });

    // Le compte d'administration ainsi créé passe ensuite par le lien de
    // « Mot de passe oublié » pour créer sa clé d'accès (ADR-0399).
    return this.issueSession(userId, tenantId, meta, 'mot_de_passe');
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<IssuedSession> {
    const [user] = await this.db.global
      .select()
      .from(t.users)
      .where(sql`lower(${t.users.email}) = lower(${input.email})`)
      .limit(1);

    // Vérification systématique pour ne pas révéler l'existence du compte par le timing.
    // Un compte sans mot de passe (parti depuis plus de trente jours) ne
    // s'ouvre pas, et ne se distingue pas d'un compte inconnu.
    const validPassword = user?.passwordHash
      ? await argonVerify(user.passwordHash, input.password)
      : (await argonHash(input.password), false);
    if (!user || !validPassword || user.status !== 'active') {
      problem(401, 'auth.invalid_credentials', 'Email ou mot de passe incorrect');
    }

    const orgs = await this.db.withUser(user.id, (tx) =>
      tx
        .select({
          tenantId: t.userTenantMemberships.tenantId,
          slug: t.tenants.slug,
          role: t.userTenantMemberships.role,
          accesCoupeLe: t.userTenantMemberships.accesCoupeLe,
        })
        .from(t.userTenantMemberships)
        .innerJoin(t.tenants, eq(t.tenants.id, t.userTenantMemberships.tenantId))
        .where(eq(t.userTenantMemberships.userId, user.id)),
    );

    if (orgs.length === 0) {
      problem(403, 'auth.no_membership', "Ce compte n'appartient à aucune organisation");
    }
    const selected = input.organizationSlug
      ? orgs.find((o) => o.slug === input.organizationSlug)
      : orgs.length === 1
        ? orgs[0]
        : undefined;
    if (!selected) {
      problem(
        409,
        'auth.organization_required',
        'Plusieurs organisations pour ce compte',
        `Préciser organizationSlug parmi : ${orgs.map((o) => o.slug).join(', ')}`,
      );
    }

    // La page de connexion de l'administration n'ouvre que les comptes
    // d'administration (ADR-0210) ; un agent se connecte par son code.
    if (input.administration && selected.role !== 'admin') {
      problem(
        403,
        'auth.reserve_a_l_administration',
        'Accès réservé à l’administration',
        'Ce compte n’a pas accès à l’administration de la plateforme.',
      );
    }

    if (selected.accesCoupeLe) {
      problem(
        403,
        'auth.acces_coupe',
        'Votre accès est suspendu',
        'Votre accès au portail est suspendu : adressez-vous à la Direction du Capital Humain.',
      );
    }

    // La question se pose par tenant, pas globalement : le compte peut être
    // employé ailleurs, et la fin d'un contrat ici ne referme pas cette
    // porte-là. C'est aussi pourquoi on ne touche pas à `users.status`, qui,
    // lui, vaut pour toutes les organisations à la fois.
    const campagne = loadEnv().CAMPAGNE_D_EVALUATION;
    const { acces, horsDeLaCampagne } = await this.db.withTenant(
      { tenantId: selected.tenantId, userId: user.id },
      async (tx) => ({
        acces: await accesDuCompte(tx, user.id),
        horsDeLaCampagne:
          campagne !== null && (await compteHorsDeLaCampagne(tx, user.id, campagne)),
      }),
    );
    if (acces.ferme && acces.finDAcces) {
      problem(
        403,
        'auth.employee_archived',
        'Votre accès a pris fin',
        // Le client affiche le DÉTAIL quand il existe : il doit donc se lire
        // seul, sans le titre au-dessus.
        `Votre accès au portail a pris fin le ${dateLisible(acces.finDAcces)}. Il sera rouvert à la signature d’un nouveau contrat.`,
      );
    }
    // Décochée dans « Qui évalue qui », la personne ne participe pas à
    // l'évaluation de l'année : son compte reste fermé pendant la campagne
    // (ADR-0365).
    if (horsDeLaCampagne) {
      problem(
        403,
        'auth.hors_de_l_evaluation',
        'Vous ne participez pas à l’évaluation de cette année',
        'Vous ne participez pas à l’évaluation de cette année : votre compte reste fermé pendant la campagne. Pour toute question, adressez-vous à la Direction du Capital Humain.',
      );
    }

    // Un compte d'administration ou de la DCH s'ouvre avec sa clé d'accès,
    // jamais avec son seul mot de passe (ADR-0399) : le mot de passe juste
    // n'ouvre rien, il dit seulement quoi faire.
    // Pendant le mois qui suit un départ, le compte n'est plus que l'agent qui
    // s'en va (cf. resolveSession) : rien de plus à exiger.
    if (!acces.finDAcces && (await this.privilegie(user.id, selected.tenantId, selected.role))) {
      const [cle] = await this.db.global
        .select({ id: t.clesDAcces.id })
        .from(t.clesDAcces)
        .where(eq(t.clesDAcces.userId, user.id))
        .limit(1);
      const lien =
        selected.role === 'admin'
          ? 'le lien reçu par email vous mène à sa création'
          : 'le code reçu par email vous mène à sa création';
      problem(
        403,
        'auth.cle_exigee',
        cle ? 'Connectez-vous avec votre clé d’accès' : 'Créez d’abord votre clé d’accès',
        cle
          ? 'Votre compte a des droits d’administration ou de la DCH : il s’ouvre avec sa clé d’accès, sans mot de passe.'
          : `Votre compte a des droits d’administration ou de la DCH : il s’ouvre avec une clé d’accès. Passez par « Mot de passe oublié ? » : ${lien}.`,
      );
    }

    return this.issueSession(user.id, selected.tenantId, meta, 'mot_de_passe');
  }

  /** Un compte d'administration ou de la DCH, dans cette organisation (ADR-0399). */
  private async privilegie(userId: string, tenantId: string, role: string): Promise<boolean> {
    return this.db.withTenant({ tenantId, userId }, async (tx) =>
      compteAPrivileges({ role, ...(await capacitesDe(tx, userId, role)) }),
    );
  }

  /**
   * Après le lien de « Mot de passe oublié », reçu par email (ADR-0399) : un
   * compte d'administration ou de la DCH, dont le mot de passe seul n'ouvre
   * plus rien, reçoit une session le temps de créer sa clé d'accès. Les
   * autres comptes se connectent ensuite comme avant : `null`.
   */
  async sessionPourLaCle(
    userId: string,
    tenantId: string,
    meta: RequestMeta,
  ): Promise<IssuedSession | null> {
    const [membre] = await this.db.withUser(userId, (tx) =>
      tx
        .select({ role: t.userTenantMemberships.role })
        .from(t.userTenantMemberships)
        .where(
          and(
            eq(t.userTenantMemberships.userId, userId),
            eq(t.userTenantMemberships.tenantId, tenantId),
          ),
        )
        .limit(1),
    );
    if (!membre || !(await this.privilegie(userId, tenantId, membre.role))) return null;
    return this.issueSession(userId, tenantId, meta, 'courriel');
  }

  async logout(token: string): Promise<void> {
    await this.db.global
      .update(t.sessions)
      .set({ revokedAt: new Date() })
      .where(eq(t.sessions.tokenHash, hashToken(token)));
  }

  /**
   * Toutes les sessions d'un compte se ferment : chaque appareil devra se
   * reconnecter. Dans une organisation seulement, quand on la précise.
   * La coupure d'un accès s'en sert ; on ne le déclenche plus soi-même
   * (ADR-0047).
   */
  async deconnecterPartout(userId: string, tenantId?: string): Promise<void> {
    await this.db.global
      .update(t.sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(t.sessions.userId, userId),
          isNull(t.sessions.revokedAt),
          tenantId ? eq(t.sessions.tenantId, tenantId) : undefined,
        ),
      );
  }

  /**
   * Résout une session active et reconstruit le SessionUser courant.
   *
   * Une session vit tant qu'on s'en sert : trois jours sans activité la
   * ferment (SESSION_INACTIVITE_HEURES), et elle ne dépasse jamais sa durée
   * maximale (`expires_at`). `activite` : la requête est un geste de
   * l'agent, qui la prolonge ; un relevé automatique de la page ne la
   * prolonge pas.
   */
  async resolveSession(token: string, o: { activite?: boolean } = {}): Promise<SessionUser | null> {
    const maintenant = new Date();
    const inactiveDepuis = new Date(
      maintenant.getTime() - loadEnv().SESSION_INACTIVITE_HEURES * 3600_000,
    );
    const [session] = await this.db.global
      .select()
      .from(t.sessions)
      .where(
        and(
          eq(t.sessions.tokenHash, hashToken(token)),
          isNull(t.sessions.revokedAt),
          gt(t.sessions.expiresAt, maintenant),
          gt(t.sessions.lastSeenAt, inactiveDepuis),
        ),
      )
      .limit(1);
    if (!session) return null;
    // Au plus une écriture par minute : un geste suffit à prolonger.
    if (o.activite && maintenant.getTime() - session.lastSeenAt.getTime() > 60_000) {
      await this.db.global
        .update(t.sessions)
        .set({ lastSeenAt: maintenant })
        .where(eq(t.sessions.id, session.id));
    }

    return this.db.withTenant(
      { tenantId: session.tenantId, userId: session.userId },
      async (tx) => {
        const [row] = await tx
          .select({
            email: t.users.email,
            givenName: t.users.givenName,
            familyName: t.users.familyName,
            organizationName: t.tenants.name,
            organizationSlug: t.tenants.slug,
            role: t.userTenantMemberships.role,
            accesCoupeLe: t.userTenantMemberships.accesCoupeLe,
            statut: t.users.status,
          })
          .from(t.userTenantMemberships)
          .innerJoin(t.tenants, eq(t.tenants.id, t.userTenantMemberships.tenantId))
          .innerJoin(t.users, eq(t.users.id, t.userTenantMemberships.userId))
          .where(
            and(
              eq(t.userTenantMemberships.userId, session.userId),
              eq(t.userTenantMemberships.tenantId, session.tenantId),
            ),
          )
          .limit(1);
        // Un accès coupé ferme aussi les sessions qui auraient survécu ; un
        // compte désactivé aussi, comme à la connexion (ADR-0392).
        if (!row || row.accesCoupeLe || row.statut !== 'active') return null;
        // Plus en activité : le portail reste ouvert, restreint, un mois
        // après son dernier jour ; ce délai passé, le cookie encore valide
        // n'ouvre plus rien. C'est ici que la porte se referme.
        const { finDAcces, ferme } = await accesDuCompte(tx, session.userId);
        if (ferme) return null;
        // En campagne, décocher un agent dans « Qui évalue qui » ferme aussi
        // ses sessions ouvertes (ADR-0365).
        const campagne = loadEnv().CAMPAGNE_D_EVALUATION;
        if (campagne !== null && (await compteHorsDeLaCampagne(tx, session.userId, campagne))) {
          return null;
        }
        const [personne] = await tx
          .select({ gender: t.persons.gender })
          .from(t.persons)
          .where(and(eq(t.persons.userId, session.userId), isNull(t.persons.deletedAt)))
          .limit(1);
        // Pendant ce mois, il n'est plus agent de l'APIX : aucune
        // habilitation, même si la liste ne l'a pas encore rangé.
        const { capacites, estAgent, dirigeLaDCH, estDG, pilotageDeLaDCH } = finDAcces
          ? {
              capacites: [],
              estAgent: false,
              dirigeLaDCH: false,
              estDG: false,
              pilotageDeLaDCH: false,
            }
          : await capacitesDe(tx, session.userId, row.role);
        return {
          userId: session.userId,
          tenantId: session.tenantId,
          email: row.email,
          givenName: row.givenName,
          familyName: row.familyName,
          organizationName: row.organizationName,
          organizationSlug: row.organizationSlug,
          // Plus en activité, il n'est plus que l'agent qui s'en va : le rôle
          // d'administrateur ne lui donne plus rien pendant ce mois-là.
          role: (finDAcces ? 'employee' : row.role) as SessionUser['role'],
          capacites,
          estAgent,
          dirigeLaDCH,
          pilotageDeLaDCH,
          estDG,
          cleDAcces: cleDAccesExigee(
            compteAPrivileges({
              role: finDAcces ? 'employee' : row.role,
              capacites,
              dirigeLaDCH,
            }),
            session.preuve ?? null,
          ),
          finDAcces,
          gender:
            personne?.gender === 'female' || personne?.gender === 'male' ? personne.gender : null,
          campagne,
        };
      },
    );
  }

  async issueSession(
    userId: string,
    tenantId: string,
    meta: RequestMeta,
    preuve: PreuveDeSession,
  ): Promise<IssuedSession> {
    const env = loadEnv();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + env.SESSION_DUREE_MAX_JOURS * 24 * 3600 * 1000);

    await this.db.global.insert(t.sessions).values({
      id: uuidv7(),
      userId,
      tenantId,
      tokenHash: hashToken(token),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 512),
      expiresAt,
      preuve,
    });

    const user = await this.resolveSession(token);
    if (!user) {
      problem(500, 'auth.session_resolution_failed', 'Session créée mais irrésolvable');
    }
    return { token, expiresAt, user };
  }
}
