import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UsePipes } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  demandeDeCodeSchema,
  nouveauMotDePasseSchema,
  saisieDuCodeSchema,
  type AttenteDuCode,
  type CodeValide,
  type DemandeDeCode,
  type EtatDeLAttente,
  type InfoDuCode,
  type NouveauMotDePasse,
  type SaisieDuCode,
  type SessionUser,
} from '@teranga/contracts';
import {
  DEMANDES_DE_CODE,
  ECHECS_PAR_COMPTE,
  ESSAIS_DE_CODE,
  Limiteur,
  RENVOIS_DE_CODE,
  adresseDuClient,
  empreinte,
  type Regle,
} from '../../common/limiteur';
import { EncryptionService } from '../../common/encryption.service';
import { problem } from '../../common/problem';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { reconnaitreLAppareil } from './appareil';
import { ATTENTE_COOKIE, SESSION_COOKIE, optionsDuCookie } from './auth.constants';
import { ConnexionParCodeService } from './connexion-par-code.service';

/** Le jeton de la connexion en cours, porté par le cookie de ce navigateur. */
const jetonDe = (req: Request): string | undefined =>
  (req.cookies as Record<string, string> | undefined)?.[ATTENTE_COOKIE];

/**
 * La connexion par code (ADR-0204) : la demande, l'écran du code, le code
 * saisi, le code redemandé, puis le mot de passe qu'il permet d'enregistrer
 * (ADR-0321).
 */
@Controller('auth/code')
export class ConnexionParCodeController {
  constructor(
    @Inject(ConnexionParCodeService) private readonly service: ConnexionParCodeService,
    @Inject(Limiteur) private readonly limiteur: Limiteur,
    @Inject(EncryptionService) private readonly enc: EncryptionService,
  ) {}

  /** Chaque geste se compte, par adresse réseau, avant tout travail. */
  private async limiter(regle: Regle, req: Request, res: Response): Promise<void> {
    const verdict = await this.limiteur.compter(regle, adresseDuClient(req));
    if (!verdict.bloque) return;
    res.setHeader('Retry-After', String(verdict.reessayerDans));
    problem(
      429,
      'auth.trop_de_demandes',
      'Trop de demandes',
      `Réessayez dans ${Math.ceil(verdict.reessayerDans / 60)} min.`,
    );
  }

  /**
   * La même réponse, tout de suite, que le nom et l'adresse correspondent à
   * un compte ou non : le code part ensuite, s'il doit partir.
   */
  @Post('demande')
  @HttpCode(200)
  @UsePipes(new ZodValidationPipe(demandeDeCodeSchema))
  async demander(
    @Body() body: DemandeDeCode,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AttenteDuCode> {
    await this.limiter(DEMANDES_DE_CODE, req, res);
    const demande = await this.service.demander(body, jetonDe(req));
    void demande.enFond;
    // Sans date : le cookie part avec le navigateur, la connexion en attente
    // expire de son côté au serveur (ADR-0392).
    res.cookie(ATTENTE_COOKIE, demande.jeton, optionsDuCookie());
    return demande.attente;
  }

  @Get()
  etat(@Req() req: Request): Promise<EtatDeLAttente> {
    return this.service.etat(jetonDe(req));
  }

  /** Le code juste mène au mot de passe : la session attend qu'il soit enregistré. */
  @Post()
  @HttpCode(200)
  @UsePipes(new ZodValidationPipe(saisieDuCodeSchema))
  async valider(
    @Body() body: SaisieDuCode,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CodeValide> {
    await this.limiter(ESSAIS_DE_CODE, req, res);
    return this.service.verifier(jetonDe(req), body.code);
  }

  /**
   * Le mot de passe, à créer ou à changer, après le code juste (ADR-0321) :
   * la session s'ouvre.
   */
  @Post('mot-de-passe')
  @HttpCode(200)
  @UsePipes(new ZodValidationPipe(nouveauMotDePasseSchema))
  async enregistrerLeMotDePasse(
    @Body() body: NouveauMotDePasse,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    await this.limiter(ESSAIS_DE_CODE, req, res);
    const { session, email } = await this.service.enregistrerLeMotDePasse(
      jetonDe(req),
      body.password,
      { ip: req.ip, userAgent: req.headers['user-agent'] },
    );
    // Un nouveau mot de passe efface les essais manqués avec l'ancien.
    await this.limiteur.oublier(ECHECS_PAR_COMPTE, empreinte(email));
    res.cookie(SESSION_COOKIE, session.token, optionsDuCookie(session.expiresAt));
    res.clearCookie(ATTENTE_COOKIE, optionsDuCookie());
    // L'appareil de la première connexion est reconnu dès la suivante (ADR-0392).
    reconnaitreLAppareil(res, this.enc, empreinte(email));
    return { user: session.user };
  }

  @Post('renvoi')
  @HttpCode(200)
  async renvoyer(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ info: InfoDuCode }> {
    await this.limiter(RENVOIS_DE_CODE, req, res);
    const { info, enFond } = await this.service.renvoyer(jetonDe(req));
    void enFond;
    return { info };
  }
}
