import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
  Inject,
  Logger,
  Param,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  demandeDeLienSchema,
  loginInputSchema,
  nouveauMotDePasseSchema,
  registerInputSchema,
  type DemandeDeLien,
  type LienDeReinitialisation,
  type LoginInput,
  type NouveauMotDePasse,
  type RegisterInput,
  type SessionUser,
  type CleDesCopies,
} from '@teranga/contracts';
import { EncryptionService } from '../../common/encryption.service';
import {
  ECHECS_PAR_ADRESSE,
  ECHECS_PAR_APPAREIL,
  ECHECS_PAR_COMPTE,
  INSCRIPTIONS_PAR_ADRESSE,
  Limiteur,
  OUBLIS_PAR_ADRESSE,
  OUBLIS_PAR_COMPTE,
  adresseDuClient,
  empreinte,
} from '../../common/limiteur';
import { ProblemException, pourLeJournal, problem } from '../../common/problem';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { loadEnv } from '../../config/env';
import { APPAREIL_COOKIE, appareilDuCompte, reconnaitreLAppareil } from './appareil';
import { SESSION_COOKIE, optionsDuCookie } from './auth.constants';
import { AuthService, type IssuedSession } from './auth.service';
import { ReinitialisationService } from './reinitialisation.service';
import { AuthenticatedRequest, SessionGuard } from './session.guard';

function meta(req: Request): { ip?: string; userAgent?: string } {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}

const cookieDe = (req: Request, nom: string): string | undefined =>
  (req.cookies as Record<string, string> | undefined)?.[nom];

/** Un jeton de lien tel qu'on les fabrique (32 octets en base64url). */
const JETON = /^[A-Za-z0-9_-]{20,64}$/;

@Controller()
export class AuthController {
  private readonly logger = new Logger('Auth');

  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Limiteur) private readonly limiteur: Limiteur,
    @Inject(ReinitialisationService) private readonly reinitialisation: ReinitialisationService,
    @Inject(EncryptionService) private readonly enc: EncryptionService,
  ) {}

  private setCookie(res: Response, session: IssuedSession): void {
    res.cookie(SESSION_COOKIE, session.token, optionsDuCookie(session.expiresAt));
  }

  /** La page d'inscription demande d'abord si elle peut s'afficher. */
  @Get('auth/inscription')
  async inscription(): Promise<{ ouverte: boolean }> {
    return { ouverte: await this.auth.inscriptionOuverte() };
  }

  /**
   * Les écrans d'avant la connexion demandent si une campagne d'évaluation
   * est en cours (ADR-0211) : ils se présentent alors comme la plateforme
   * de l'évaluation annuelle.
   */
  @Get('auth/campagne')
  campagne(): { annee: number | null } {
    return { annee: loadEnv().CAMPAGNE_D_EVALUATION };
  }

  @Post('auth/register')
  @UsePipes(new ZodValidationPipe(registerInputSchema))
  async register(
    @Body() body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    // Dix par heure et par adresse, comptées avant tout travail (ADR-0392).
    const verdict = await this.limiteur.compter(INSCRIPTIONS_PAR_ADRESSE, adresseDuClient(req));
    if (verdict.bloque) {
      res.setHeader('Retry-After', String(verdict.reessayerDans));
      problem(429, 'auth.trop_de_demandes', 'Trop de demandes, réessayez plus tard');
    }
    const session = await this.auth.register(body, meta(req));
    this.setCookie(res, session);
    return { user: session.user };
  }

  @Post('auth/login')
  @HttpCode(200)
  @UsePipes(new ZodValidationPipe(loginInputSchema))
  async login(
    @Body() body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    // Chaque essai coûte un calcul de mot de passe volontairement lent : les
    // échecs se comptent, par adresse et par compte, avant d'en lancer un.
    // Le compte : chaque essai se compte AVANT la vérification, d'un seul
    // geste ; des essais simultanés ne passent pas tous sous la limite. Une
    // réussite efface le compte. L'adresse : seuls les échecs comptent (un
    // bureau entier se connecte depuis la même).
    const bloquer = (verdict: { bloque: boolean; reessayerDans: number }) => {
      if (!verdict.bloque) return;
      res.setHeader('Retry-After', String(verdict.reessayerDans));
      problem(
        429,
        'auth.too_many_attempts',
        'Trop de tentatives de connexion',
        `Réessayez dans ${Math.ceil(verdict.reessayerDans / 60)} min.`,
      );
    };
    const adresse = adresseDuClient(req);
    const compte = empreinte(body.email);
    // Un appareil où le compte s'est déjà connecté a ses propres essais : les
    // mauvais mots de passe tapés ailleurs ne le bloquent pas (ADR-0392).
    const graine = appareilDuCompte(this.enc, compte, cookieDe(req, APPAREIL_COOKIE));
    const [regle, sujet] = graine
      ? [ECHECS_PAR_APPAREIL, `${compte}|${graine}`]
      : [ECHECS_PAR_COMPTE, compte];
    bloquer(await this.limiteur.consulter(ECHECS_PAR_ADRESSE, adresse));
    bloquer(await this.limiteur.compter(regle, sujet));
    let session: IssuedSession;
    try {
      session = await this.auth.login(body, meta(req));
    } catch (err) {
      if (err instanceof ProblemException && err.problem.code === 'auth.invalid_credentials') {
        await this.limiteur.compter(ECHECS_PAR_ADRESSE, adresse);
      }
      throw err;
    }
    await this.limiteur.oublier(regle, sujet);
    this.setCookie(res, session);
    if (!graine) reconnaitreLAppareil(res, this.enc, compte);
    return { user: session.user };
  }

  /**
   * Mot de passe oublié : la même réponse, tout de suite, que l'adresse ait
   * un compte ou non. Le lien part ensuite, s'il doit partir.
   */
  @Post('auth/mot-de-passe-oublie')
  @HttpCode(204)
  @UsePipes(new ZodValidationPipe(demandeDeLienSchema))
  async motDePasseOublie(
    @Body() body: DemandeDeLien,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const demandes = [
      [OUBLIS_PAR_ADRESSE, adresseDuClient(req)],
      [OUBLIS_PAR_COMPTE, empreinte(body.email)],
    ] as const;
    for (const [regle, sujet] of demandes) {
      const verdict = await this.limiteur.compter(regle, sujet);
      if (verdict.bloque) {
        res.setHeader('Retry-After', String(verdict.reessayerDans));
        problem(
          429,
          'auth.trop_de_demandes',
          'Trop de demandes',
          `Réessayez dans ${Math.ceil(verdict.reessayerDans / 60)} min.`,
        );
      }
    }
    void this.reinitialisation
      .demander(body.email)
      .catch((e: unknown) => this.logger.error('Lien de réinitialisation', pourLeJournal(e)));
  }

  @Get('auth/reinitialisation/:token')
  async lienDeReinitialisation(@Param('token') token: string): Promise<LienDeReinitialisation> {
    if (!JETON.test(token)) return { valide: false };
    return this.reinitialisation.lien(token);
  }

  /**
   * Le nouveau mot de passe, par le lien reçu. Un compte d'administration ou
   * de la DCH, dont le mot de passe seul n'ouvre plus rien, reçoit aussitôt
   * sa session pour créer sa clé d'accès (ADR-0399) ; les autres, 204, puis
   * la connexion.
   */
  @Post('auth/reinitialisation/:token')
  async reinitialiser(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(nouveauMotDePasseSchema)) body: NouveauMotDePasse,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser } | undefined> {
    if (!JETON.test(token)) {
      problem(410, 'auth.lien_invalide', 'Ce lien n’est plus valable', 'Demandez un nouveau lien.');
    }
    const { email, userId, tenantId } = await this.reinitialisation.enregistrer(
      token,
      body.password,
    );
    // Un nouveau mot de passe efface les essais manqués avec l'ancien.
    await this.limiteur.oublier(ECHECS_PAR_COMPTE, empreinte(email));
    const session = tenantId ? await this.auth.sessionPourLaCle(userId, tenantId, meta(req)) : null;
    if (!session) {
      res.status(204);
      return undefined;
    }
    this.setCookie(res, session);
    res.status(200);
    return { user: session.user };
  }

  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(req.sessionToken);
    res.clearCookie(SESSION_COOKIE, optionsDuCookie());
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthenticatedRequest): SessionUser {
    return req.sessionUser;
  }

  /**
   * La clé des copies que le navigateur garde des saisies (ADR-0404) :
   * propre au compte, rendue à sa session seulement, jamais mise en cache.
   */
  @Get('auth/cle-des-copies')
  @UseGuards(SessionGuard)
  cleDesCopies(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): CleDesCopies {
    res.setHeader('Cache-Control', 'no-store');
    const { tenantId, userId } = req.sessionUser;
    return {
      cle: this.enc.cleDesCopies(tenantId, userId).toString('base64url'),
      compte: `${tenantId}:${userId}`,
    };
  }
}
