import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type {
  ContractType,
  Espace,
  ExpiringContractView,
  NotificationScope,
  NotificationsPage,
  SessionUser,
} from '@teranga/contracts';
import { NOTIFICATIONS_DE_GESTION, NOTIFICATIONS_PERSONNELLES } from '@teranga/contracts';
import { problem } from '../../common/problem';
import * as t from '../../db/schema';
import { TenantDb, Tx } from '../../db/tenant-db';
import { holidayReminderDate } from '../time/workdays';
import { notifier, notifierChacun, type NotificationDraft } from './notifier';
import { CONTRAT, frDate, PIECE, rappel } from './phrases';
import { alerterLaDCH } from '../acces/dch';
import { dernierContrat } from '../people/en-activite';
import { parLeSysteme } from '../../db/systeme';

export type { NotificationDraft } from './notifier';

/**
 * Clé d'idempotence d'un rappel de férié : le JOUR, pas l'identifiant.
 *
 * `holidays` porte UNIQUE (tenant_id, day) : un jour désigne donc un férié et
 * un seul. Cette clé résiste à la façon dont on corrige un férié — l'API n'a
 * pas de mise à jour, donc rectifier un libellé passe par suppression puis
 * recréation, avec un identifiant NEUF. Clé sur l'identifiant, cela produisait
 * un second rappel pour le même jour ; clé sur le jour, la correction reste
 * silencieuse pour ceux déjà prévenus. Le déplacement d'une fête mobile est
 * traité à part : la suppression du férié retire ses rappels.
 */
export function holidayDedupeKey(dayIso: string): string {
  return `holiday:${dayIso}`;
}

/**
 * Sous-requête d'idempotence des rappels de fériés : « ce férié a-t-il déjà été
 * notifié à cet utilisateur ? ». Corrélée à la table `holidays` de la requête
 * englobante. Exportée UNIQUEMENT pour être testée contre un vrai Postgres.
 *
 * ATTENTION — la colonne de la table externe est qualifiée À LA MAIN.
 * Drizzle rend `${t.holidays.id}` en identifiant NU (`"id"`) ; à l'intérieur de
 * ce sous-SELECT sur `notifications`, la résolution de nom de Postgres consulte
 * d'abord la portée interne, donc `"id"` se lierait à `notifications.id` (qui
 * existe) au lieu de `holidays.id` : le garde-fou serait TOUJOURS faux et cet
 * endpoint, sondé par chaque session, retenterait une écriture à chaque appel.
 * `"day"` ne retomberait sur la table externe que par chance, `notifications`
 * n'ayant pas cette colonne — un hasard sur lequel on ne s'appuie pas.
 * Ne pas remplacer par des interpolations Drizzle. Couvert par
 * tests/holiday-reminders.spec.ts.
 */
export function holidayAlreadySentSql(userId: string) {
  return sql<boolean>`EXISTS (
    SELECT 1 FROM ${t.notifications} n
    WHERE n.recipient_user_id = ${userId}
      AND n.dedupe_key =
        'holiday:' || holidays.day::text
  )`;
}

/**
 * Les trois prédicats qui reviennent partout, nommés une fois pour toutes.
 * Une notification remplacée par une plus récente n'est plus à personne, ni
 * celle que la personne a effacée ; celle qu'on ne veut que par courriel ne
 * se montre pas ici.
 */
const mien = (userId: string) =>
  and(
    eq(t.notifications.recipientUserId, userId),
    isNull(t.notifications.remplaceeLe),
    isNull(t.notifications.effaceeLe),
    eq(t.notifications.dansLaPlateforme, true),
  )!;
const dansLaBoite = () => isNull(t.notifications.archivedAt);

/**
 * En campagne (ADR-0211), un compte qui n'a que l'évaluation annuelle ne voit
 * dans sa cloche que les annonces de la campagne (ADR-0373) : ni rappels, ni
 * avis de la plateforme, dont les pages lui sont fermées.
 */
const enCampagne = (user: SessionUser) =>
  typeof user.campagne === 'number' && user.role !== 'admin';
const deSaCloche = (user: SessionUser) =>
  enCampagne(user) ? eq(t.notifications.sujet, 'campagne') : sql`TRUE`;
const range = () => sql`${t.notifications.archivedAt} IS NOT NULL`;

/**
 * La boîte d'une notification : `espaceDeLaNotification` (contrats), écrite en
 * SQL pour filtrer dans la base — l'espace de la page où elle mène, à défaut
 * celui de son type ; NULL : les deux boîtes. Un test les garde d'accord.
 */
export const espaceDeLaNotificationSql = (
  lien: SQL | typeof t.notifications.link,
  type: SQL | typeof t.notifications.type,
) => sql`(CASE
  WHEN ${lien} ~ '^/moi/(dch|delegations)([/?#]|$)' THEN 'gestion'
  WHEN ${lien} ~ '^/moi([/?#]|$)' THEN 'agent'
  WHEN ${lien} ~ '^/evaluation-annuelle/(dch|administration)([/?#]|$)' THEN 'gestion'
  WHEN ${lien} ~ '^/evaluation-annuelle([/?#]|$)' THEN 'agent'
  WHEN ${lien} ~ '^/academy/gerer([/?#]|$)' THEN 'gestion'
  WHEN ${lien} ~ '^/academy([/?#]|$)' THEN 'agent'
  WHEN ${lien} ~ '^/reglementations/([^?#]*/)?deposer([?#]|$)' THEN 'gestion'
  WHEN ${lien} ~ '^/reglementations([/?#]|$)' THEN 'agent'
  WHEN ${lien} <> ''
   AND ${lien} !~ '^/(calendrier|organisation)([/?#]|$)' THEN 'gestion'
  WHEN ${type} IN (${sql.join(
    NOTIFICATIONS_DE_GESTION.map((x) => sql`${x}`),
    sql`, `,
  )}) THEN 'gestion'
  WHEN ${type} IN (${sql.join(
    NOTIFICATIONS_PERSONNELLES.map((x) => sql`${x}`),
    sql`, `,
  )}) THEN 'agent'
  END)`;

/**
 * La boîte d'un espace : ce qui y va, et ce qui va aux deux. Sans espace (qui
 * n'en a qu'un), toute la boîte.
 */
const deLEspace = (espace: Espace | undefined) =>
  espace
    ? sql`${espaceDeLaNotificationSql(t.notifications.link, t.notifications.type)} IS DISTINCT FROM ${espace === 'agent' ? 'gestion' : 'agent'}`
    : sql`TRUE`;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  /** Notifie un utilisateur précis (dans la transaction appelante). */
  async notifyUser(
    tx: Tx,
    tenantId: string,
    userId: string,
    draft: NotificationDraft,
  ): Promise<void> {
    await notifier(tx, tenantId, userId, draft);
  }

  /**
   * Boîte de réception : les rappels de la personne qui relève d'abord
   * (fériés, titres qui expirent ; idempotents). Ce qui vaut pour toute
   * l'organisation (échéances de contrat, fins de contrat, circuit des
   * congés) passe par la veille, en tâche de fond (ADR-0067).
   */
  async list(
    user: SessionUser,
    scope: NotificationScope = 'inbox',
    espace?: Espace,
    limite = 30,
  ): Promise<NotificationsPage> {
    const ctx = { tenantId: user.tenantId, userId: user.userId };

    // Génération dans sa PROPRE transaction, et jamais bloquante : une écriture
    // qui échoue (contrainte, verrou) ne doit pas priver l'utilisateur de sa
    // boîte de réception. Dans une transaction commune, l'échec d'un INSERT
    // avorte tout le reste, la lecture comprise. En campagne, rien à
    // générer : la cloche ne montre que la campagne.
    if (!enCampagne(user)) {
      try {
        // Au nom du système : rien de tout cela n'est le geste de qui relève.
        await this.db.withTenant(ctx, (tx) =>
          parLeSysteme(tx, async () => {
            // Les fériés concernent tout le monde : le rappel est créé pour
            // l'utilisateur qui consulte (une ligne, idempotente par férié).
            await this.generateHolidayReminders(tx, user.tenantId, user.userId);
            // L'expiration de ses titres d'identité : à leur titulaire seul.
            await this.generateExpiryReminders(tx, user.tenantId, user.userId);
          }),
        );
      } catch (err) {
        this.logger.error(
          `Génération des notifications impossible (tenant ${user.tenantId}) : la boîte est servie sans elle.`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    return this.db.withTenant(ctx, async (tx) => {
      const items = await tx
        .select()
        .from(t.notifications)
        .where(
          and(
            mien(user.userId),
            deSaCloche(user),
            deLEspace(espace),
            scope === 'archive' ? range() : dansLaBoite(),
          ),
        )
        // Les archives se lisent par date de RANGEMENT : la dernière rangée est
        // celle qu'on vient de ranger, donc celle qu'on cherche à ressortir.
        .orderBy(
          scope === 'archive' ? desc(t.notifications.archivedAt) : desc(t.notifications.createdAt),
          // Départage stable : « Voir plus » relit une page plus longue, les
          // lignes déjà vues doivent garder leur place.
          desc(t.notifications.id),
        )
        .limit(limite);
      const [compte] = await tx
        .select({
          // Le compteur de la cloche ne parle que de la BOÎTE : une ligne
          // rangée sort du décompte sans qu'on ait eu à la déclarer lue.
          nonLues: sql<number>`count(*) FILTER (
            WHERE read_at IS NULL AND archived_at IS NULL)::int`,
          archivees: sql<number>`count(*) FILTER (WHERE archived_at IS NOT NULL)::int`,
          dansLaBoite: sql<number>`count(*) FILTER (WHERE archived_at IS NULL)::int`,
        })
        .from(t.notifications)
        .where(and(mien(user.userId), deSaCloche(user), deLEspace(espace)));
      return {
        unreadCount: compte?.nonLues ?? 0,
        archivedCount: compte?.archivees ?? 0,
        total: (scope === 'archive' ? compte?.archivees : compte?.dansLaBoite) ?? 0,
        items: items.map((i) => ({
          id: i.id,
          type: i.type,
          title: i.title,
          body: i.body,
          link: i.link,
          readAt: i.readAt?.toISOString() ?? null,
          archivedAt: i.archivedAt?.toISOString() ?? null,
          createdAt: i.createdAt.toISOString(),
        })),
      };
    });
  }

  /**
   * Ranger : la ligne quitte la boîte, rien n'est effacé.
   *
   * On ne touche PAS à `read_at`. Ranger n'est pas lire — une échéance rangée
   * pour dégager la vue reste une échéance qu'on n'a pas ouverte, et les
   * archives le montrent encore. Le compteur de la cloche, lui, ne compte que
   * la boîte : ranger le fait bien descendre.
   *
   * L'idempotence des rappels générés (dedupeKey) survit au rangement :
   * l'index unique couvre la table entière, donc un rappel de férié rangé ne
   * revient PAS à la prochaine ouverture du panneau.
   */
  async archive(user: SessionUser, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const rangees = await tx
        .update(t.notifications)
        .set({ archivedAt: new Date() })
        .where(
          and(mien(user.userId), deSaCloche(user), inArray(t.notifications.id, ids), dansLaBoite()),
        )
        .returning({ id: t.notifications.id });
      // Ranger deux fois n'est pas une erreur ; ranger une ligne qui n'existe
      // pas en est une — on ne laisse pas l'interface croire à un succès.
      if (rangees.length === 0) await this.exigerExistence(tx, user, ids);
    });
  }

  /** Ressortir une ligne des archives : elle retrouve sa place dans la boîte. */
  async unarchive(user: SessionUser, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const sorties = await tx
        .update(t.notifications)
        .set({ archivedAt: null })
        .where(and(mien(user.userId), deSaCloche(user), inArray(t.notifications.id, ids), range()))
        .returning({ id: t.notifications.id });
      if (sorties.length === 0) await this.exigerExistence(tx, user, ids);
    });
  }

  /**
   * Vider la boîte d'un geste — le cas courant du « faire de la place ».
   *
   * Tout part, lues comme non lues, parce que le bouton s'appelle « Tout
   * archiver » et qu'un bouton doit faire ce qu'il dit. Épargner les non-lues
   * serait plus prudent mais mentirait sur son intitulé, et le geste n'est de
   * toute façon pas destructeur : rien n'est effacé, rien n'est marqué lu,
   * tout est repris d'un clic depuis les archives.
   */
  async archiveAll(user: SessionUser, espace?: Espace): Promise<void> {
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      tx
        .update(t.notifications)
        .set({ archivedAt: new Date() })
        .where(and(mien(user.userId), deSaCloche(user), deLEspace(espace), dansLaBoite())),
    );
  }

  /**
   * Vider une vue d'un geste : la boîte, ou les archives, de l'espace où
   * l'on est. Effacer, pour la personne, c'est pour de bon : lues comme non
   * lues, les notifications ne se montrent plus nulle part, et leur
   * courriel, s'il attend encore, ne part pas.
   *
   * Les lignes restent pourtant dans la table, marquées effacées : leur clé
   * reste prise, sans quoi un rappel généré (férié, échéance de contrat,
   * pièce qui expire) reviendrait à la prochaine ouverture du panneau.
   */
  async vider(user: SessionUser, scope: NotificationScope, espace?: Espace): Promise<void> {
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      tx
        .update(t.notifications)
        .set({ effaceeLe: new Date() })
        .where(
          and(
            mien(user.userId),
            deSaCloche(user),
            deLEspace(espace),
            scope === 'archive' ? range() : dansLaBoite(),
          ),
        ),
    );
  }

  /** 404 si l'un des identifiants n'est pas une notification de cet utilisateur. */
  private async exigerExistence(tx: Tx, user: SessionUser, ids: string[]): Promise<void> {
    const connues = await tx
      .select({ id: t.notifications.id })
      .from(t.notifications)
      .where(and(mien(user.userId), deSaCloche(user), inArray(t.notifications.id, ids)));
    if (connues.length !== ids.length) {
      problem(404, 'notifications.not_found', 'Notification introuvable');
    }
  }

  async markRead(user: SessionUser, id: string): Promise<void> {
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const updated = await tx
        .update(t.notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(t.notifications.id, id),
            eq(t.notifications.recipientUserId, user.userId),
            deSaCloche(user),
            isNull(t.notifications.readAt),
          ),
        )
        .returning({ id: t.notifications.id });
      if (updated.length === 0) {
        const [exists] = await tx
          .select({ id: t.notifications.id })
          .from(t.notifications)
          .where(
            and(
              eq(t.notifications.id, id),
              eq(t.notifications.recipientUserId, user.userId),
              deSaCloche(user),
            ),
          )
          .limit(1);
        if (!exists) {
          problem(404, 'notifications.not_found', 'Notification introuvable');
        }
      }
    });
  }

  async markAllRead(user: SessionUser, espace?: Espace): Promise<void> {
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      tx
        .update(t.notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            mien(user.userId),
            deSaCloche(user),
            deLEspace(espace),
            isNull(t.notifications.readAt),
          ),
        ),
    );
  }

  /**
   * Lus, les avis d'un compte dont la clé commence par l'un de ces préfixes :
   * ce qu'ils annonçaient a été vu ailleurs que dans la cloche (ADR-0048).
   * Ceux partis par courriel seulement comme les autres ; le courriel
   * encore en attente ne part plus.
   */
  async marquerLusParCle(user: SessionUser, prefixes: string[]): Promise<void> {
    if (prefixes.length === 0) return;
    // Le préfixe est pris à la lettre : `^@` (commence par) n'a pas de joker,
    // et sous la RLS il descend dans l'index des clés (cf. migration 0107).
    await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      tx
        .update(t.notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(t.notifications.recipientUserId, user.userId),
            isNull(t.notifications.readAt),
            or(...prefixes.map((p) => sql`${t.notifications.dedupeKey} ^@ ${p}`)),
          ),
        ),
    );
  }

  /** Contrats à échéance — la carte permanente du tableau de bord RH. */
  async expiringContracts(user: SessionUser): Promise<ExpiringContractView[]> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const rows = await this.selectExpiring(tx);
      return rows.map((r) => ({
        contractId: r.contractId,
        employeeId: r.employeeId,
        employeeName: `${r.givenName} ${r.familyName}`,
        contractType: r.contractType,
        endDate: r.endDate,
        daysLeft: r.daysLeft,
      }));
    });
  }

  /**
   * Rappel avant chaque jour férié : envoyé deux jours avant, reculé au
   * dernier jour ouvré si J−2 tombe un week-end ou un autre férié (un férié le
   * lundi prévient donc le vendredi). Créé pour l'utilisateur qui consulte ses
   * notifications, une seule fois par férié (dedupeKey).
   */
  private async generateHolidayReminders(tx: Tx, tenantId: string, userId: string): Promise<void> {
    // Une seule requête : les fériés de la quinzaine à venir, ceux qui les
    // précèdent (pour reculer un rappel tombant un jour chômé), la date du jour
    // LUE EN BASE (même horloge que le CURRENT_DATE du filtre) et le rappel
    // éventuellement déjà envoyé. Cet endpoint est pollé par chaque session
    // ouverte : en régime établi il ne doit produire AUCUNE écriture.
    const alreadySent = holidayAlreadySentSql(userId);
    const rows = await tx
      .select({
        id: t.holidays.id,
        day: sql<string>`${t.holidays.day}::text`,
        label: t.holidays.label,
        today: sql<string>`CURRENT_DATE::text`,
        /** false = simple voisin chargé pour le calcul de recul. */
        upcoming: sql<boolean>`${t.holidays.day} > CURRENT_DATE`,
        /** un férié tombant un week-end ne mérite pas de rappel. */
        onWeekend: sql<boolean>`EXTRACT(ISODOW FROM ${t.holidays.day}) >= 6`,
        alreadySent,
      })
      .from(t.holidays)
      // Bornée des deux côtés : le volume ne dépend pas de l'historique du
      // tenant. La borne basse couvre largement le recul (9 jours au pire).
      .where(
        and(
          sql`${t.holidays.day} > CURRENT_DATE - 14`,
          sql`${t.holidays.day} <= CURRENT_DATE + 14`,
        ),
      );
    if (rows.length === 0) return;

    const today = rows[0]!.today;
    const holidaySet = new Set(rows.map((h) => h.day));

    const due = rows.filter((h) => {
      if (!h.upcoming || h.alreadySent || h.onWeekend) return false;
      const remindOn = holidayReminderDate(h.day, holidaySet);
      return remindOn !== null && remindOn <= today;
    });
    if (due.length === 0) return; // cas courant : rien à écrire

    await notifierChacun(
      tx,
      tenantId,
      due.map((h) => ({
        userId,
        type: 'holiday_reminder',
        sujet: 'feries',
        title: `${h.label}, férié le ${frDate(h.day, true)}`,
        link: '/calendrier',
        dedupeKey: holidayDedupeKey(h.day),
      })),
    );
  }

  /**
   * L'expiration d'un titre d'identité — CNI, passeport : son titulaire est
   * prévenu quinze jours avant, puis le jour même (ou dès qu'il revient, s'il
   * a manqué le jour). Seul compte le dernier déposé de chaque type, en
   * vérification ou au dossier : celui qu'un nouveau dépôt remplace ne
   * rappelle plus rien. Pollé comme les fériés : en régime établi, aucune
   * écriture — les rappels déjà envoyés sont écartés dans la requête.
   *
   * La date qui fait foi est celle de la fiche, pour le titre qu'elle porte :
   * la DCH a pu corriger à la validation la date tapée par l'agent, ou la
   * reprendre d'un import, sans document. Un dépôt encore en vérification,
   * plus récent, porte la date à venir : c'est la sienne.
   */
  private async generateExpiryReminders(tx: Tx, tenantId: string, userId: string): Promise<void> {
    const { rows } = await tx.execute<{
      id: string;
      category: 'cni' | 'passeport';
      expires_on: string;
      jours: number;
      etape: 'j15' | 'j0';
    }>(sql`
      WITH fiche AS (
        SELECT CASE p.id_document_type WHEN 'cni' THEN 'cni' WHEN 'passport' THEN 'passeport' END
                 AS category,
               p.id_document_expires_on AS expires_on
          FROM persons p
         WHERE p.user_id = ${userId} AND p.id_document_expires_on IS NOT NULL
      ), dernier AS (
        SELECT DISTINCT ON (d.category) d.category, d.status, d.expires_on
          FROM employee_documents d
          JOIN employees e ON e.id = d.employee_id
          JOIN persons p ON p.id = e.person_id
         WHERE p.user_id = ${userId} AND d.category IN ('cni', 'passeport')
           AND d.status <> 'rejected'
         ORDER BY d.category, d.created_at DESC
      ), titres AS (
        SELECT COALESCE(d.category, f.category) AS category,
               CASE WHEN f.category IS NULL OR d.status = 'pending' THEN d.expires_on
                    ELSE f.expires_on END AS expires_on
          FROM dernier d FULL JOIN fiche f ON f.category = d.category
      ), du AS (
        SELECT category, category || ':' || expires_on::text AS id,
               expires_on::text AS expires_on, (expires_on - CURRENT_DATE)::int AS jours,
               CASE WHEN expires_on <= CURRENT_DATE THEN 'j0' ELSE 'j15' END AS etape
          FROM titres WHERE expires_on IS NOT NULL AND expires_on - CURRENT_DATE <= 15
      )
      SELECT * FROM du
       WHERE NOT EXISTS (
         SELECT 1 FROM notifications n
          WHERE n.recipient_user_id = ${userId}
            AND n.dedupe_key = 'expiration:' || du.id || ':' || du.etape)`);
    for (const r of rows) {
      const piece = PIECE[r.category];
      const title =
        r.etape === 'j15'
          ? `Votre ${piece.nom} expire le ${frDate(r.expires_on)}`
          : r.jours === 0
            ? `Votre ${piece.nom} expire aujourd’hui`
            : `Votre ${piece.nom} a expiré le ${frDate(r.expires_on)}`;
      // Le jour venu, l'avis du jour prend la place de celui des quinze jours ;
      // une date corrigée, celle de l'avis donné sur l'ancienne.
      await notifier(tx, tenantId, userId, {
        type: 'document_expiry',
        sujet: 'pieces.expiration',
        title,
        link: '/moi/documents/justificatifs',
        dedupeKey: `expiration:${r.id}:${r.etape}`,
        remplace: `expiration:${r.category}:`,
      });
    }
  }

  /**
   * Échéances : contrat AVEC date de fin, employé actif, fin dans ≤ 30 jours
   * (≤ 10 jours pour les contrats d'environ un mois) : alerte à qui gère les
   * dossiers du personnel pour la DCH (sinon son directeur), jamais à l'agent
   * dont c'est le contrat. Elle revient à quinze jours, puis à sept : chaque
   * rappel prend la place du précédent. Elle mène à son dossier, où l'on
   * renouvelle ou l'on clôt.
   */
  /**
   * Les alertes d'échéance de contrat, pour toute l'organisation : à qui gère
   * le personnel. Idempotentes ; la veille les tient à jour (ADR-0067).
   */
  async genererLesEcheances(tx: Tx, tenantId: string): Promise<void> {
    const rows = await this.selectExpiring(tx);
    for (const { daysLeft, ...r } of rows) {
      const etape = daysLeft <= 7 ? ':j7' : daysLeft <= 15 ? ':j15' : '';
      const echeance = `Le ${CONTRAT[r.contractType as ContractType] ?? 'contrat'} de ${r.givenName} ${r.familyName} prend fin ${
        daysLeft === 0 ? 'aujourd’hui' : `le ${frDate(r.endDate)}`
      }`;
      await alerterLaDCH(
        tx,
        tenantId,
        'personnel.gerer',
        {
          type: 'contract_deadline',
          sujet: 'dch.contrats',
          title: etape ? rappel(echeance) : echeance,
          link: `/employees/${r.employeeId}`,
          dedupeKey: `contract_deadline:${r.contractId}${etape}`,
          remplace: `contract_deadline:${r.contractId}`,
        },
        r.employeeId,
      );
    }
  }

  private async selectExpiring(tx: Tx) {
    // Seuil : 30 j en général, 10 j pour les contrats courts (≤ 45 j de durée).
    // daysLeft se calcule EN SQL : le filtre utilise CURRENT_DATE (horloge du
    // serveur Postgres), un décompte fait en JS s'en écarterait d'un jour dès
    // que les deux processus ne sont pas sur le même fuseau.
    return tx
      .select({
        contractId: t.contracts.id,
        employeeId: t.contracts.employeeId,
        contractType: t.contracts.contractType,
        endDate: sql<string>`${t.contracts.endDate}::text`,
        daysLeft: sql<number>`(${t.contracts.endDate} - CURRENT_DATE)::int`,
        givenName: t.persons.givenName,
        familyName: t.persons.familyName,
      })
      .from(t.contracts)
      .innerJoin(t.employees, eq(t.employees.id, t.contracts.employeeId))
      .innerJoin(t.persons, eq(t.persons.id, t.employees.personId))
      .where(
        and(
          // Son DERNIER contrat seulement : un CDD déjà renouvelé ne prend
          // pas fin, son successeur est enregistré.
          sql`${t.contracts.id} = ${dernierContrat(sql`${t.employees.id}`)}`,
          sql`${t.contracts.endDate} IS NOT NULL`,
          gte(t.contracts.endDate, sql`CURRENT_DATE`),
          eq(t.employees.status, 'active'),
          sql`${t.contracts.endDate} - CURRENT_DATE <=
            CASE WHEN ${t.contracts.endDate} - ${t.contracts.startDate} <= 45 THEN 10 ELSE 30 END`,
        ),
      )
      .orderBy(t.contracts.endDate);
  }
}
