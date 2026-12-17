import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import {
  ALGORITHMES_DES_CLES,
  DELAI_DE_LA_CLE_MS,
  compteAPrivileges,
  type ClesDuCompte,
  type OptionsDeConnexion,
  type OptionsDeCreation,
  type ReponseDeConnexion,
  type ReponseDeCreation,
  type RetraitDUneCle,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../../common/encryption.service';
import { problem } from '../../common/problem';
import { loadEnv } from '../../config/env';
import * as t from '../../db/schema';
import { TenantDb } from '../../db/tenant-db';
import { hashToken } from '../portal/invitation';
import { AuthService, type IssuedSession, type RequestMeta } from './auth.service';
import { ConnexionParCodeService } from './connexion-par-code.service';
import { nomDeLAppareil } from './nom-de-l-appareil';
import { CleRefusee, verifierLaConnexion, verifierLaCreation } from './webauthn';

/* ────────────────────────────────────────────────────────────────
   Les clés d'accès (ADR-0247).

   Le mot de passe enregistré après le code (ADR-0321), la personne peut
   créer une clé sur son appareil : Face ID, Touch ID, son empreinte, le
   code de l'appareil. Les fois suivantes, la clé ouvre la session, sans mot
   de passe. La clé privée ne
   quitte jamais l'appareil ; le serveur garde la clé publique, qui ne sert
   qu'à vérifier une signature.

   Chaque création, chaque connexion répond à un défi tiré au hasard, gardé
   cinq minutes derrière un cookie et pris une seule fois : une réponse
   rejouée ne trouve plus son défi. L'appareil doit avoir reconnu la
   personne (biométrie ou code), pas seulement constaté sa présence.

   Une clé ouvre la session de la première organisation où le compte se
   connecte encore, comme le code ; un compte inactif, coupé ou fermé ne
   s'ouvre pas, clé ou non.

   La personne voit ses clés, et retire celle d'un appareil perdu
   (ADR-0405) : juste après une connexion, comme pour en créer une ; les
   autres sessions du compte se ferment avec elle. Un compte qui ne s'ouvre
   qu'avec une clé garde toujours la dernière.
   ──────────────────────────────────────────────────────────────── */

/** Le défi d'une demande vit cinq minutes : le temps de répondre à son appareil. */
export const DEFI_MINUTES = 5;

/** Une clé se crée dans le quart d'heure qui suit la connexion (ADR-0288). */
export const CONNEXION_RECENTE_MS = 15 * 60_000;

/** Les options données à l'appareil, et le jeton du cookie qui garde leur défi. */
export interface Defi<O> {
  jeton: string;
  expiresAt: Date;
  options: O;
}

type Usage = 'creation' | 'connexion';

const demandeExpiree = (): never =>
  problem(410, 'auth.cle_expiree', 'La demande a expiré. Recommencez.');
const cleRefusee = (): never =>
  problem(
    401,
    'auth.cle_refusee',
    'Clé d’accès refusée. Réessayez, ou connectez-vous avec votre mot de passe.',
  );
const cleInconnue = (): never =>
  problem(
    401,
    'auth.cle_inconnue',
    'Cette clé d’accès n’est plus reconnue. Connectez-vous avec votre mot de passe.',
  );

@Injectable()
export class ClesDAccesService {
  private readonly logger = new Logger('Clés d’accès');

  /** Le site des clés : le domaine (RP ID) et l'origine de l'application web. */
  site: () => { rpId: string; origines: string[] } = () => {
    const url = new URL(loadEnv().PUBLIC_WEB_URL);
    return { rpId: url.hostname, origines: [url.origin] };
  };

  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(EncryptionService) private readonly enc: EncryptionService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ConnexionParCodeService) private readonly comptes: ConnexionParCodeService,
  ) {}

  /** La session a été ouverte il y a moins d'un quart d'heure (ADR-0288). */
  async connexionRecente(jeton: string | undefined): Promise<boolean> {
    const [session] = jeton
      ? await this.db.global
          .select({ creeeLe: t.sessions.createdAt })
          .from(t.sessions)
          .where(eq(t.sessions.tokenHash, hashToken(jeton)))
          .limit(1)
      : [];
    return Boolean(session && Date.now() - session.creeeLe.getTime() <= CONNEXION_RECENTE_MS);
  }

  /**
   * Une clé ne se crée que juste après la connexion, quinze minutes au plus
   * après : une session restée ouverte sur un poste ne sert pas à poser une
   * clé qui survivrait à sa fermeture (ADR-0288). Une clé ne se retire de
   * même qu'après une connexion récente (ADR-0405).
   */
  async exigerUneConnexionRecente(
    jeton: string | undefined,
    motif = 'Reconnectez-vous pour créer votre clé d’accès.',
  ): Promise<void> {
    if (!(await this.connexionRecente(jeton))) problem(403, 'auth.connexion_recente', motif);
  }

  /**
   * L'identifiant du compte que l'appareil garde avec la clé : opaque, il ne
   * dit rien de la personne, et le même pour toutes ses clés.
   */
  poignee(userId: string): string {
    return this.enc.indexAveugle(userId, 'cles-d-acces:poignee').toString('base64url');
  }

  private async donnerUnDefi(usage: Usage, userId: string | null) {
    const jeton = randomBytes(32).toString('base64url');
    const defi = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + DEFI_MINUTES * 60_000);
    await this.db.global.transaction(async (tx) => {
      await tx.delete(t.defisDeCle).where(lt(t.defisDeCle.expiresAt, new Date()));
      await tx.insert(t.defisDeCle).values({
        id: uuidv7(),
        jetonHash: hashToken(jeton),
        defi,
        usage,
        userId,
        expiresAt,
      });
    });
    return { jeton, defi, expiresAt };
  }

  /** Le défi de ce navigateur, pris une fois pour toutes : une réponse rejouée ne le trouve plus. */
  private async prendreLeDefi(jeton: string | undefined, usage: Usage) {
    if (!jeton) return null;
    const [pris] = await this.db.global
      .delete(t.defisDeCle)
      .where(
        and(
          eq(t.defisDeCle.jetonHash, hashToken(jeton)),
          eq(t.defisDeCle.usage, usage),
          gt(t.defisDeCle.expiresAt, new Date()),
        ),
      )
      .returning({ defi: t.defisDeCle.defi, userId: t.defisDeCle.userId });
    return pris ?? null;
  }

  /** Les options de la création d'une clé, pour le compte de la session. */
  async optionsDeCreation(user: SessionUser): Promise<Defi<OptionsDeCreation>> {
    const { rpId } = this.site();
    // Une clé déjà sur cet appareil ne s'y crée pas deux fois.
    const cles = await this.db.global
      .select({ identifiant: t.clesDAcces.identifiant, transports: t.clesDAcces.transports })
      .from(t.clesDAcces)
      .where(eq(t.clesDAcces.userId, user.userId));
    const { jeton, defi, expiresAt } = await this.donnerUnDefi('creation', user.userId);
    return {
      jeton,
      expiresAt,
      options: {
        challenge: defi,
        rp: { id: rpId, name: user.organizationName },
        user: {
          id: this.poignee(user.userId),
          name: user.email,
          displayName: `${user.givenName} ${user.familyName}`.trim() || user.email,
        },
        pubKeyCredParams: ALGORITHMES_DES_CLES.map((alg) => ({ type: 'public-key', alg })),
        timeout: DELAI_DE_LA_CLE_MS,
        attestation: 'none',
        authenticatorSelection: {
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'required',
        },
        excludeCredentials: cles.map((c) => ({
          type: 'public-key',
          id: c.identifiant,
          transports: c.transports,
        })),
      },
    };
  }

  /**
   * La clé que l'appareil vient de créer, vérifiée, ajoutée au compte de la
   * session. Une session venue du courriel (code ou lien, puis mot de passe)
   * la porte désormais : la clé tient lieu de preuve, la personne continue
   * sans se reconnecter (ADR-0399).
   */
  async creer(
    jeton: string | undefined,
    user: SessionUser,
    reponse: ReponseDeCreation,
    jetonDeSession?: string,
    navigateur?: string,
  ): Promise<void> {
    const pris = await this.prendreLeDefi(jeton, 'creation');
    if (!pris || pris.userId !== user.userId) return demandeExpiree();
    let cle: ReturnType<typeof verifierLaCreation>;
    try {
      cle = verifierLaCreation(reponse, { ...this.site(), defi: pris.defi });
    } catch (e) {
      if (!(e instanceof CleRefusee)) throw e;
      this.logger.warn(`Création refusée : ${e.message}`);
      return problem(400, 'auth.cle_refusee', 'La clé d’accès n’a pas pu être créée. Réessayez.');
    }
    const [ajoutee] = await this.db.global
      .insert(t.clesDAcces)
      .values({
        id: uuidv7(),
        userId: user.userId,
        identifiant: cle.identifiant,
        clePublique: cle.spki,
        algorithme: cle.algorithme,
        compteur: cle.compteur,
        transports: cle.transports,
        sauvegardee: cle.sauvegardee,
        appareil: nomDeLAppareil(navigateur),
      })
      .onConflictDoNothing({ target: t.clesDAcces.identifiant })
      .returning({ id: t.clesDAcces.id });
    if (!ajoutee)
      problem(409, 'auth.cle_deja_enregistree', 'Cette clé d’accès est déjà enregistrée.');
    if (jetonDeSession) {
      await this.db.global
        .update(t.sessions)
        .set({ preuve: 'cle' })
        .where(
          and(
            eq(t.sessions.tokenHash, hashToken(jetonDeSession)),
            eq(t.sessions.preuve, 'courriel'),
          ),
        );
    }
  }

  /**
   * Les options d'une connexion : un défi, et aucune clé nommée. L'appareil
   * propose les clés qu'il garde pour ce site ; rien ne dit au navigateur
   * quels comptes existent.
   */
  async optionsDeConnexion(): Promise<Defi<OptionsDeConnexion>> {
    const { rpId } = this.site();
    const { jeton, defi, expiresAt } = await this.donnerUnDefi('connexion', null);
    return {
      jeton,
      expiresAt,
      options: {
        challenge: defi,
        rpId,
        timeout: DELAI_DE_LA_CLE_MS,
        userVerification: 'required',
        allowCredentials: [],
      },
    };
  }

  /** La clé présentée : vérifiée, elle ouvre la session de son compte. */
  async seConnecter(
    jeton: string | undefined,
    reponse: ReponseDeConnexion,
    meta: RequestMeta,
  ): Promise<IssuedSession> {
    const pris = await this.prendreLeDefi(jeton, 'connexion');
    if (!pris) return demandeExpiree();
    const identifiant = Buffer.from(reponse.rawId, 'base64url').toString('base64url');
    const [cle] = await this.db.global
      .select()
      .from(t.clesDAcces)
      .where(eq(t.clesDAcces.identifiant, identifiant))
      .limit(1);
    if (!cle) {
      this.logger.log('Connexion refusée : clé inconnue.');
      return cleInconnue();
    }
    // L'appareil rend le compte qu'il garde avec la clé : le même, ou rien.
    const poignee = reponse.response.userHandle;
    if (poignee && poignee !== this.poignee(cle.userId)) {
      this.logger.warn('Connexion refusée : la clé ne porte pas son compte.');
      return cleRefusee();
    }
    let suite: ReturnType<typeof verifierLaConnexion>;
    try {
      suite = verifierLaConnexion(
        reponse,
        { ...this.site(), defi: pris.defi },
        { spki: cle.clePublique, algorithme: cle.algorithme, compteur: cle.compteur },
      );
    } catch (e) {
      if (!(e instanceof CleRefusee)) throw e;
      this.logger.warn(`Connexion refusée : ${e.message}`);
      return cleRefusee();
    }
    // Le compteur ne recule jamais, même entre deux connexions simultanées.
    const [tenue] = await this.db.global
      .update(t.clesDAcces)
      .set({
        compteur: suite.compteur,
        sauvegardee: suite.sauvegardee,
        derniereUtilisation: new Date(),
      })
      .where(
        and(
          eq(t.clesDAcces.id, cle.id),
          suite.compteur > 0 ? lt(t.clesDAcces.compteur, suite.compteur) : sql`TRUE`,
        ),
      )
      .returning({ id: t.clesDAcces.id });
    if (!tenue) {
      this.logger.warn('Connexion refusée : compteur de signatures en arrière.');
      return cleRefusee();
    }
    const ouvert = await this.comptes.premierCompteOuvert(cle.userId);
    if (!ouvert) {
      return problem(
        403,
        'auth.acces_ferme',
        'Accès fermé',
        'Votre accès au portail est fermé : adressez-vous à la Direction du Capital Humain.',
      );
    }
    return this.auth.issueSession(cle.userId, ouvert.tenantId, meta, 'cle');
  }

  /**
   * Les clés du compte de la session, la plus récente d'abord (ADR-0405) :
   * leur appareil, leurs dates, et si elles se synchronisent.
   */
  async lister(user: SessionUser, jetonDeSession: string | undefined): Promise<ClesDuCompte> {
    const cles = await this.db.global
      .select({
        id: t.clesDAcces.id,
        appareil: t.clesDAcces.appareil,
        sauvegardee: t.clesDAcces.sauvegardee,
        creeeLe: t.clesDAcces.createdAt,
        utiliseeLe: t.clesDAcces.derniereUtilisation,
        identifiant: t.clesDAcces.identifiant,
      })
      .from(t.clesDAcces)
      .where(eq(t.clesDAcces.userId, user.userId))
      .orderBy(desc(t.clesDAcces.createdAt), desc(t.clesDAcces.id));
    return {
      cles: cles.map((c) => ({
        id: c.id,
        appareil: c.appareil,
        synchronisee: c.sauvegardee,
        creeeLe: c.creeeLe.toISOString(),
        utiliseeLe: c.utiliseeLe?.toISOString() ?? null,
        identifiant: c.identifiant,
      })),
      obligatoire: compteAPrivileges(user),
      connexionRecente: await this.connexionRecente(jetonDeSession),
      rpId: this.site().rpId,
      poignee: this.poignee(user.userId),
    };
  }

  /**
   * Retirer une clé du compte, celle d'un appareil perdu (ADR-0405) : juste
   * après une connexion, comme pour en créer une. Les autres sessions du
   * compte se ferment avec elle : celle que l'appareil perdu gardait
   * ouverte aussi. Un compte qui ne s'ouvre qu'avec une clé garde la
   * dernière ; « Mot de passe oublié ? » les remplace toutes.
   */
  async retirer(
    user: SessionUser,
    cleId: string,
    jetonDeSession: string | undefined,
  ): Promise<RetraitDUneCle> {
    await this.exigerUneConnexionRecente(
      jetonDeSession,
      'Reconnectez-vous pour retirer une clé d’accès.',
    );
    if (!jetonDeSession) return problem(401, 'auth.session_required', 'Authentification requise');
    const obligatoire = compteAPrivileges(user);
    return this.db.global.transaction(async (tx) => {
      // Les clés du compte, verrouillées : deux retraits à la fois ne
      // laissent pas sans clé un compte qui ne s'ouvre qu'avec elle.
      const cles = await tx
        .select({ id: t.clesDAcces.id })
        .from(t.clesDAcces)
        .where(eq(t.clesDAcces.userId, user.userId))
        .for('update');
      if (!cles.some((c) => c.id === cleId)) {
        return problem(404, 'auth.cle_introuvable', 'Cette clé d’accès n’existe plus.');
      }
      if (obligatoire && cles.length <= 1) {
        return problem(
          409,
          'auth.derniere_cle',
          'Ajoutez d’abord une autre clé : votre compte ne s’ouvre qu’avec une clé d’accès.',
        );
      }
      await tx
        .delete(t.clesDAcces)
        .where(and(eq(t.clesDAcces.id, cleId), eq(t.clesDAcces.userId, user.userId)));
      const fermees = await tx
        .update(t.sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(t.sessions.userId, user.userId),
            isNull(t.sessions.revokedAt),
            ne(t.sessions.tokenHash, hashToken(jetonDeSession)),
          ),
        )
        .returning({ id: t.sessions.id });
      this.logger.log(`Clé retirée ; ${fermees.length} autre(s) session(s) fermée(s).`);
      return { sessionsFermees: fermees.length };
    });
  }
}
