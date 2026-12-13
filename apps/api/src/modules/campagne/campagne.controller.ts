import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  anneeDEvaluationSchema,
  choixDeLEvaluateurSchema,
  commentairesDeLAgentSchema,
  datesDeLaCampagneSchema,
  datesDesObjectifsSchema,
  ecritureDeLAutoSchema,
  ecritureDeLEvaluationSchema,
  ecritureDesCommentairesSchema,
  ecritureDesObjectifsSchema,
  periodeDeLEvaluationDesN1Schema,
  planificationDeLEntretienSchema,
  reponsesAuN1Schema,
  transmissionDeLEvaluationSchema,
  type AnneeDEvaluation,
  type ChoixDeLEvaluateur,
  type CommentairesDeLAgent,
  type DatesDeLaCampagne,
  type DatesDesObjectifs,
  type EcritureDeLAuto,
  type EcritureDeLEvaluation,
  type EcritureDesCommentaires,
  type EcritureDesObjectifs,
  type PeriodeDeLEvaluationDesN1,
  type PlanificationDeLEntretien,
  type ReponsesAuN1,
  type TransmissionDeLEvaluation,
} from '@teranga/contracts';
import { contentDisposition } from '../../common/telechargement';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { AccesGuard, FermeAuxInactifs } from '../auth/acces.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { CampagneService } from './campagne.service';

/**
 * La campagne d'évaluation annuelle (ADR-0211, ADR-0215 à ADR-0218,
 * ADR-0221) : ouverte à tout agent. On n'y lit que sa propre fiche, celles
 * des agents qu'on évalue et celles des équipes de ses N+1 ; on n'y écrit
 * que sa propre auto-évaluation, l'évaluation des agents qu'on évalue et
 * leur transmission à la DCH, la validation de sa propre évaluation, et ses
 * commentaires de N+2. Le suivi de la DCH et les fiches qui lui sont
 * transmises demandent l'habilitation « Tableau de bord » ; les dates de
 * l'évaluation et le choix des évaluateurs, un compte d'administration
 * (ADR-0222). Les objectifs de l'année, une fois leur fixation ouverte,
 * s'écrivent par le N+1 de l'organigramme seulement (ADR-0274). L'évaluation
 * des N+1 s'ouvre et se ferme par la personne qui dirige la DCH (ADR-0326) ;
 * chaque agent y évalue son N+1, une fois, sans y laisser son nom (ADR-0328).
 */
@Controller('campagne')
@UseGuards(SessionGuard, AccesGuard)
@FermeAuxInactifs()
export class CampagneController {
  constructor(@Inject(CampagneService) private readonly campagne: CampagneService) {}

  /** L'accueil : la fiche de la personne connectée, son auto-évaluation, son équipe. */
  @Get()
  accueil(@Req() req: AuthenticatedRequest) {
    return this.campagne.accueil(req.sessionUser);
  }

  /**
   * L'évaluation de son N+1, pendant l'évaluation des N+1 : envoyée en une
   * fois, anonyme, une par année (ADR-0328).
   */
  @Post('mon-n1')
  @HttpCode(200)
  evaluerMonN1(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(reponsesAuN1Schema)) body: ReponsesAuN1,
  ) {
    return this.campagne.evaluerMonN1(req.sessionUser, body);
  }

  /** Un agent de l'équipe : la page ne s'ouvre qu'à son évaluateur. */
  @Get('equipe/:employeeId')
  agent(@Req() req: AuthenticatedRequest, @Param('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.campagne.agentDeLEquipe(req.sessionUser, employeeId);
  }

  /** Le brouillon de l'évaluation d'un agent de son équipe. */
  @Put('equipe/:employeeId/evaluation')
  enregistrerEvaluation(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDeLEvaluationSchema)) body: EcritureDeLEvaluation,
  ) {
    return this.campagne.enregistrerEvaluation(req.sessionUser, employeeId, body);
  }

  /** L'évaluation, complète, transmise à l'agent, et au N+2 si le N+1 le choisit (ADR-0278). */
  @Post('equipe/:employeeId/evaluation/transmission')
  @HttpCode(200)
  transmettreEvaluation(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(transmissionDeLEvaluationSchema)) body: TransmissionDeLEvaluation,
  ) {
    return this.campagne.transmettreEvaluation(req.sessionUser, employeeId, body);
  }

  /**
   * La fiche de l'agent, en PDF, telle que l'évaluation en cours la remplit :
   * ce que « Valider » affiche (ADR-0260). En POST, comme l'aperçu de
   * l'auto-évaluation : les réponses restent hors de l'adresse.
   */
  @Post('equipe/:employeeId/apercu')
  async apercuDeLEvaluation(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDeLEvaluationSchema)) body: EcritureDeLEvaluation,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.apercuDeLEvaluation(
      req.sessionUser,
      employeeId,
      body,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('inline', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** La fiche complète d'un agent de son équipe, en PDF, une fois l'évaluation transmise (ADR-0279). */
  @Get('equipe/:employeeId/pdf')
  async pdfDeLEquipe(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.pdfDeLEquipe(req.sessionUser, employeeId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('attachment', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** La fiche, transmise à la DCH par le N+1 : elle ne change plus. */
  @Post('equipe/:employeeId/dch')
  @HttpCode(200)
  transmettreALaDCH(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.transmettreALaDCH(req.sessionUser, employeeId);
  }

  /** La fiche, reprise par le N+1 au N+2 qui ne l'a pas commentée : c'est définitif (ADR-0278). */
  @Post('equipe/:employeeId/reprise-n2')
  @HttpCode(200)
  reprendreAuN2(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.reprendreAuN2(req.sessionUser, employeeId);
  }

  /** L'entretien avec l'agent, fixé ou déplacé par son N+1 (ADR-0301). */
  @Put('equipe/:employeeId/entretien')
  planifierLEntretien(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(planificationDeLEntretienSchema)) body: PlanificationDeLEntretien,
  ) {
    return this.campagne.planifierLEntretien(req.sessionUser, employeeId, body);
  }

  /** L'entretien annulé par le N+1 (ADR-0301). */
  @Delete('equipe/:employeeId/entretien')
  annulerLEntretien(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.annulerLEntretien(req.sessionUser, employeeId);
  }

  /**
   * Les objectifs d'un agent de son équipe dans l'organigramme : la page ne
   * s'ouvre qu'à son N+1, une fois leur fixation ouverte (ADR-0274).
   */
  @Get('objectifs/equipe/:employeeId')
  objectifsDeLAgent(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.objectifsDeLAgent(req.sessionUser, employeeId);
  }

  /** Le brouillon de ses objectifs. */
  @Put('objectifs/equipe/:employeeId')
  enregistrerLesObjectifs(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesObjectifsSchema)) body: EcritureDesObjectifs,
  ) {
    return this.campagne.enregistrerLesObjectifs(req.sessionUser, employeeId, body.objectifs);
  }

  /** Ses objectifs, complets, transmis à l'agent. */
  @Post('objectifs/equipe/:employeeId/transmission')
  @HttpCode(200)
  transmettreLesObjectifs(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesObjectifsSchema)) body: EcritureDesObjectifs,
  ) {
    return this.campagne.transmettreLesObjectifs(req.sessionUser, employeeId, body.objectifs);
  }

  /** L'administration de la campagne : les dates, et qui évalue qui (ADR-0222). */
  @Get('administration')
  administration(@Req() req: AuthenticatedRequest) {
    return this.campagne.administration(req.sessionUser);
  }

  /** Les dates de l'évaluation : le début, la fin de l'auto-évaluation, la fin. */
  @Put('administration/dates')
  fixerLesDates(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(datesDeLaCampagneSchema)) body: DatesDeLaCampagne,
  ) {
    return this.campagne.fixerLesDates(req.sessionUser, body);
  }

  /** Les dates de la fixation des objectifs de l'année suivante (ADR-0274). */
  @Put('administration/dates-des-objectifs')
  fixerLesDatesDesObjectifs(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(datesDesObjectifsSchema)) body: DatesDesObjectifs,
  ) {
    return this.campagne.fixerLesDatesDesObjectifs(req.sessionUser, body);
  }

  /**
   * L'évaluateur d'un agent pour la campagne ; `null` : le N+1 de
   * l'organigramme. Avec `definirCommeN1`, l'évaluateur devient aussi son N+1 (ADR-0310).
   */
  @Put('administration/evaluateurs/:employeeId')
  choisirLEvaluateur(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(choixDeLEvaluateurSchema)) body: ChoixDeLEvaluateur,
  ) {
    return this.campagne.choisirLEvaluateur(
      req.sessionUser,
      employeeId,
      body.evaluateurEmployeeId,
      body.definirCommeN1 ?? false,
    );
  }

  /** La fiche de l'année d'un agent, remise à zéro par l'administration (ADR-0271). */
  @Post('administration/fiches/:employeeId/remise-a-zero')
  @HttpCode(200)
  remettreAZero(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.remettreAZero(req.sessionUser, employeeId);
  }

  /** Le suivi de la DCH : chaque agent à évaluer cette année, et où en est sa fiche. */
  @Get('dch')
  suiviDeLaDCH(@Req() req: AuthenticatedRequest) {
    return this.campagne.suiviDeLaDCH(req.sessionUser);
  }

  /**
   * La synthèse des évaluations de l'année, pour la personne qui dirige la
   * DCH (ADR-0332). Déclarée avant « dch/:employeeId », qu'elle ne doit pas
   * rencontrer.
   */
  @Get('dch/synthese')
  syntheseDesEvaluations(@Req() req: AuthenticatedRequest) {
    return this.campagne.syntheseDesEvaluations(req.sessionUser);
  }

  /**
   * L'évaluation des N+1 de l'année : son ouverture et sa fermeture, au jour
   * et à l'heure de l'organisation (ADR-0326).
   */
  @Put('dch/evaluation-des-n1')
  fixerLEvaluationDesN1(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(periodeDeLEvaluationDesN1Schema)) body: PeriodeDeLEvaluationDesN1,
  ) {
    return this.campagne.fixerLEvaluationDesN1(req.sessionUser, body);
  }

  /** L'évaluation des N+1 fermée tout de suite, ou son ouverture programmée annulée. */
  @Post('dch/evaluation-des-n1/fermeture')
  @HttpCode(200)
  fermerLEvaluationDesN1(@Req() req: AuthenticatedRequest) {
    return this.campagne.fermerLEvaluationDesN1(req.sessionUser);
  }

  /**
   * La fiche d'un agent, une fois transmise à la DCH, en entier ; « ?annee=2026 »
   * pour une autre année que celle de la campagne (ADR-0313).
   */
  @Get('dch/:employeeId')
  ficheDeLaDCH(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Query(new ZodValidationPipe(anneeDEvaluationSchema)) q: AnneeDEvaluation,
  ) {
    return this.campagne.ficheDeLaDCH(req.sessionUser, employeeId, q.annee);
  }

  /**
   * Son PDF, la version complète, à verser au dossier de l'agent ;
   * « inline » l'ouvre dans la visionneuse du navigateur.
   */
  @Get('dch/:employeeId/pdf')
  async pdfDeLaDCH(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Query(new ZodValidationPipe(anneeDEvaluationSchema)) q: AnneeDEvaluation,
    @Query('disposition') disposition: string | undefined,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.pdfDeLaDCH(req.sessionUser, employeeId, q.annee);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      contentDisposition(disposition === 'inline' ? 'inline' : 'attachment', filename),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** Les fiches d'un agent transmises à la DCH, toutes les années : son dossier (ADR-0313). */
  @Get('dossiers/:employeeId')
  fichesAuDossier(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.fichesAuDossier(req.sessionUser, employeeId);
  }

  /** La fiche d'un agent dont on est le N+2 : la page ne s'ouvre qu'au N+2. */
  @Get('n2/:employeeId')
  ficheDuN2(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.ficheDuN2(req.sessionUser, employeeId);
  }

  /** La fiche complète d'un agent dont on est le N+2, en PDF, une fois envoyée par le N+1 (ADR-0279). */
  @Get('n2/:employeeId/pdf')
  async pdfDuN2(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.pdfDuN2(req.sessionUser, employeeId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('attachment', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** Le brouillon de ses commentaires de N+2. */
  @Put('n2/:employeeId/commentaires')
  enregistrerCommentaires(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesCommentairesSchema)) body: EcritureDesCommentaires,
  ) {
    return this.campagne.enregistrerCommentaires(req.sessionUser, employeeId, body.commentaires);
  }

  /** Ses commentaires de N+2, transmis au N+1, avec ou sans un mot. */
  @Post('n2/:employeeId/commentaires/transmission')
  @HttpCode(200)
  transmettreCommentaires(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesCommentairesSchema)) body: EcritureDesCommentaires,
  ) {
    return this.campagne.transmettreCommentaires(req.sessionUser, employeeId, body.commentaires);
  }

  /** Son évaluation par le N+1, une fois transmise, sans la partie réservée. */
  @Get('mon-evaluation')
  monEvaluation(@Req() req: AuthenticatedRequest) {
    return this.campagne.monEvaluation(req.sessionUser);
  }

  /** Le brouillon de ses commentaires sur l'évaluation, avant la validation (ADR-0294). */
  @Put('mon-evaluation/commentaires')
  enregistrerMesCommentaires(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(commentairesDeLAgentSchema)) body: CommentairesDeLAgent,
  ) {
    return this.campagne.enregistrerMesCommentaires(req.sessionUser, body);
  }

  /**
   * Sa validation, avec sa réponse sur les commentaires (ADR-0294) :
   * l'évaluation ne change plus.
   */
  @Post('mon-evaluation/validation')
  @HttpCode(200)
  valider(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(commentairesDeLAgentSchema)) body: CommentairesDeLAgent,
  ) {
    return this.campagne.validerMonEvaluation(req.sessionUser, body);
  }

  /**
   * Son évaluation validée, en PDF, sans la partie réservée à la hiérarchie :
   * ce qu'enregistre « Télécharger » (ADR-0268, ADR-0269). « ?annee=2026 » :
   * celle d'une année passée, transmise à la DCH (ADR-0317) ;
   * « disposition=inline » l'affiche dans la page.
   */
  @Get('mon-evaluation/pdf')
  async pdfDeMonEvaluation(
    @Req() req: AuthenticatedRequest,
    @Query(new ZodValidationPipe(anneeDEvaluationSchema)) q: AnneeDEvaluation,
    @Query('disposition') disposition: string | undefined,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.pdfDeMonEvaluation(req.sessionUser, q.annee);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      contentDisposition(disposition === 'inline' ? 'inline' : 'attachment', filename),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** Son auto-évaluation, pour son formulaire. */
  @Get('auto-evaluation')
  monAuto(@Req() req: AuthenticatedRequest) {
    return this.campagne.monAuto(req.sessionUser);
  }

  /** Le brouillon de son auto-évaluation. */
  @Put('auto-evaluation')
  enregistrer(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(ecritureDeLAutoSchema)) body: EcritureDeLAuto,
  ) {
    return this.campagne.enregistrerMonAuto(req.sessionUser, body.auto);
  }

  /**
   * La partie de l'agent de sa fiche, en PDF, telle que son formulaire la
   * montre : ce que « Valider » affiche (ADR-0241). En POST, comme la
   * génération d'un document : les réponses restent hors de l'adresse.
   */
  @Post('auto-evaluation/apercu')
  async apercu(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(ecritureDeLAutoSchema)) body: EcritureDeLAuto,
    @Res() res: Response,
  ) {
    const { filename, pdf } = await this.campagne.apercuDeMonAuto(req.sessionUser, body.auto);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('inline', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /**
   * Son auto-évaluation transmise, en PDF : l'agent la consulte en aperçu,
   * puis l'enregistre au besoin (ADR-0303).
   */
  @Get('auto-evaluation/pdf')
  async pdfDeMonAuto(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const { filename, pdf } = await this.campagne.pdfDeMonAuto(req.sessionUser);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('inline', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /** Son auto-évaluation, complète, transmise au N+1. */
  @Post('auto-evaluation/transmission')
  @HttpCode(200)
  transmettre(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(ecritureDeLAutoSchema)) body: EcritureDeLAuto,
  ) {
    return this.campagne.transmettreMonAuto(req.sessionUser, body.auto);
  }

  /**
   * Son auto-évaluation transmise, reprise pour la corriger : elle redevient
   * un brouillon (ADR-0296).
   */
  @Post('auto-evaluation/reprise')
  @HttpCode(200)
  reprendre(@Req() req: AuthenticatedRequest) {
    return this.campagne.reprendreMonAuto(req.sessionUser);
  }
}
