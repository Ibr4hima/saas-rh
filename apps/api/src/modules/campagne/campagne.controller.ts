import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Logger,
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
  brouillonDuDirecteurSchema,
  choixDeLEvaluateurSchema,
  commentairesDeLAgentSchema,
  datesDeLaCampagneSchema,
  datesDesObjectifsSchema,
  ecritureDeLAutoSchema,
  ecritureDeLEvaluationSchema,
  participationALEvaluationSchema,
  partieReserveeEcriteSchema,
  ecritureDesCommentairesSchema,
  ecritureDesObjectifsSchema,
  transmissionDeLAutoSchema,
  transmissionDeLEvaluationSchema,
  type AnneeDEvaluation,
  type BrouillonDuDirecteur,
  type ChoixDeLEvaluateur,
  type CommentairesDeLAgent,
  type DatesDeLaCampagne,
  type DatesDesObjectifs,
  type EcritureDeLAuto,
  type EcritureDeLEvaluation,
  type ParticipationALEvaluation,
  type PartieReservee,
  type EcritureDesCommentaires,
  type EcritureDesObjectifs,
  type TransmissionDeLAuto,
  type TransmissionDeLEvaluation,
} from '@teranga/contracts';
import { TYPE_XLSX } from '../../common/classeur-xlsx';
import { problem } from '../../common/problem';
import { contentDisposition } from '../../common/telechargement';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { AccesGuard, FermeAuxInactifs } from '../auth/acces.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { CampagneService } from './campagne.service';
import { prendreLeTourDeLArchive } from './archive-des-fiches';
import { LimiteDesArchives, LimiteDesDocuments } from './limite-des-documents.guard';
import { versionAttendue } from './versions';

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
 * s'écrivent par le N+1 de l'organigramme seulement (ADR-0274). Dans son
 * auto-évaluation, chaque agent évalue la personne qui dirige sa direction,
 * une fois, sans y laisser son nom (ADR-0328, ADR-0344).
 */
@Controller('campagne')
@UseGuards(SessionGuard, AccesGuard)
@FermeAuxInactifs()
export class CampagneController {
  private readonly journal = new Logger('Campagne');

  constructor(@Inject(CampagneService) private readonly campagne: CampagneService) {}

  /** L'accueil : la fiche de la personne connectée, son auto-évaluation, son équipe. */
  @Get()
  accueil(@Req() req: AuthenticatedRequest) {
    return this.campagne.accueil(req.sessionUser);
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
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerEvaluation(
      req.sessionUser,
      employeeId,
      body,
      versionAttendue(ifMatch),
    );
  }

  /** L'évaluation, complète, transmise à l'agent, et au N+2 si le N+1 le choisit (ADR-0278). */
  @Post('equipe/:employeeId/evaluation/transmission')
  @HttpCode(200)
  transmettreEvaluation(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(transmissionDeLEvaluationSchema)) body: TransmissionDeLEvaluation,
    // La version que la page a lue : la transmission ne part que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.transmettreEvaluation(
      req.sessionUser,
      employeeId,
      body,
      versionAttendue(ifMatch),
    );
  }

  /**
   * La partie réservée, écrite par le N+1 après la transmission pour
   * signature, hors de la présence de l'agent (ADR-0356).
   */
  @Put('equipe/:employeeId/reservee')
  enregistrerPartieReservee(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(partieReserveeEcriteSchema)) body: PartieReservee,
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerPartieReservee(
      req.sessionUser,
      employeeId,
      body,
      versionAttendue(ifMatch),
    );
  }

  /**
   * La fiche de l'agent, en PDF, telle que l'évaluation en cours la remplit :
   * ce que « Valider » affiche (ADR-0260). En POST, comme l'aperçu de
   * l'auto-évaluation : les réponses restent hors de l'adresse.
   */
  @UseGuards(LimiteDesDocuments)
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
  @UseGuards(LimiteDesDocuments)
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

  /**
   * La partie réservée, validée par le N+1 : sa signature de la fiche. Validée
   * aussi de l'agent, la fiche part au N+2 ou à la DCH (ADR-0417).
   */
  @Post('equipe/:employeeId/reservee/validation')
  @HttpCode(200)
  validerPartieReservee(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    // La version que la page a lue : la validation ne porte que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.validerPartieReservee(
      req.sessionUser,
      employeeId,
      versionAttendue(ifMatch),
    );
  }

  /**
   * La fiche, reprise par le N+1 au N+2 qui ne l'a pas transmise, ou gardée
   * de lui : c'est définitif, et elle part à la DCH (ADR-0278, ADR-0417).
   */
  @Post('equipe/:employeeId/reprise-n2')
  @HttpCode(200)
  reprendreAuN2(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.campagne.reprendreAuN2(req.sessionUser, employeeId);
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
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerLesObjectifs(
      req.sessionUser,
      employeeId,
      body.objectifs,
      versionAttendue(ifMatch),
    );
  }

  /** Ses objectifs, complets, transmis à l'agent. */
  @Post('objectifs/equipe/:employeeId/transmission')
  @HttpCode(200)
  transmettreLesObjectifs(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesObjectifsSchema)) body: EcritureDesObjectifs,
    // La version que la page a lue : la transmission ne part que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.transmettreLesObjectifs(
      req.sessionUser,
      employeeId,
      body.objectifs,
      versionAttendue(ifMatch),
    );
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

  /**
   * Ce que « Définir comme N+1 » ferait de l'unité de l'agent sous ce N+1
   * (ADR-0364) : l'unité rejointe, ou la raison de garder la sienne.
   */
  @Get('administration/evaluateurs/:employeeId/placement')
  placementSousLeN1(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Query('n1', ParseUUIDPipe) n1: string,
  ) {
    return this.campagne.placementSousLeN1(req.sessionUser, employeeId, n1);
  }

  /**
   * Un agent coché ou décoché dans « Qui évalue qui » (ADR-0365) : décochée,
   * la personne ne participe pas à l'évaluation de l'année.
   */
  @Put('administration/agents/:employeeId/participation')
  fixerLaParticipation(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(participationALEvaluationSchema)) body: ParticipationALEvaluation,
  ) {
    return this.campagne.fixerLaParticipation(req.sessionUser, employeeId, body.evalue);
  }

  /**
   * Les objectifs de l'année, importés d'un classeur de la DCH (ADR-0389).
   * Le classeur arrive en BINAIRE, et le même envoi sert deux fois :
   * `?apercu=1` lit et dit ce que deviendra chaque ligne, sans rien écrire ;
   * sans le paramètre, l'import s'applique.
   */
  @Post('administration/objectifs/import')
  @HttpCode(200)
  importerLesObjectifs(
    @Req() req: AuthenticatedRequest,
    @Query('apercu') apercu: string | undefined,
  ) {
    // L'aperçu se demande tel quel : « ?apercu=oui » ou « ?apercu=1&apercu=1 »
    // n'appliquent pas l'import par mégarde (ADR-0391).
    if (apercu !== undefined && apercu !== '1') {
      problem(400, 'import.apercu_invalide', 'Paramètre « apercu » invalide : 1 ou rien');
    }
    const fichier = (req as unknown as { body?: unknown }).body;
    if (!Buffer.isBuffer(fichier) || fichier.length === 0) {
      problem(415, 'import.corps_absent', 'Envoyez le classeur .xlsx en corps de requête');
    }
    return this.campagne.importerLesObjectifs(req.sessionUser, fichier, apercu === undefined);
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
   * La synthèse en classeur Excel, à télécharger (ADR-0386) : mêmes
   * droits que la synthèse. Déclarée avant « dch/:employeeId » aussi.
   */
  @UseGuards(LimiteDesDocuments)
  @Get('dch/synthese/classeur')
  async classeurDeLaSynthese(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const { filename, xlsx } = await this.campagne.classeurDeLaSynthese(req.sessionUser);
    res.setHeader('Content-Type', TYPE_XLSX);
    res.setHeader('Content-Disposition', contentDisposition('attachment', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(xlsx);
  }

  /**
   * L'archive zip des fiches transmises à la DCH (ADR-0419), écrite au fil
   * de l'eau : chaque PDF part dès qu'il est dessiné, et le serveur répond
   * aux autres entre deux PDF. Une archive à la fois sur le serveur ; un
   * départ en route l'arrête. Déclarée avant « dch/:employeeId ».
   */
  @UseGuards(LimiteDesArchives)
  @Get('dch/archive')
  async archiveDesFiches(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const liberer = prendreLeTourDeLArchive();
    if (!liberer) {
      res.setHeader('Retry-After', '60');
      problem(
        429,
        'campagne.archive_en_preparation',
        'Une archive des fiches est déjà en préparation',
        'Réessayez dans une minute.',
      );
    }
    try {
      const archive = await this.campagne.archiveDesFiches(req.sessionUser);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', contentDisposition('attachment', archive.nom));
      res.setHeader('Cache-Control', 'no-store');
      let partie = false;
      res.on('close', () => {
        partie = true;
      });
      const complete = await archive.ecrire({
        ecrire: (morceau) => ecrireDansLaReponse(res, morceau),
        abandonnee: () => partie || res.destroyed,
      });
      if (complete) res.end();
    } catch (e) {
      // Commencée, l'archive ne se change plus en message : la coupure dit
      // au navigateur que le téléchargement a échoué.
      if (!res.headersSent) throw e;
      this.journal.error(`Archive des fiches interrompue : ${e instanceof Error ? e.message : e}`);
      res.destroy();
    } finally {
      liberer();
    }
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
  @UseGuards(LimiteDesDocuments)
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
  @UseGuards(LimiteDesDocuments)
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
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerCommentaires(
      req.sessionUser,
      employeeId,
      body.commentaires,
      versionAttendue(ifMatch),
    );
  }

  /** Ses commentaires de N+2, transmis avec la fiche à la DCH, avec ou sans un mot (ADR-0417). */
  @Post('n2/:employeeId/commentaires/transmission')
  @HttpCode(200)
  transmettreCommentaires(
    @Req() req: AuthenticatedRequest,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body(new ZodValidationPipe(ecritureDesCommentairesSchema)) body: EcritureDesCommentaires,
    // La version que la page a lue : la transmission ne part que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.transmettreCommentaires(
      req.sessionUser,
      employeeId,
      body.commentaires,
      versionAttendue(ifMatch),
    );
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
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerMesCommentaires(
      req.sessionUser,
      body,
      versionAttendue(ifMatch),
    );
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
    // La version que la page a lue : la transmission ne part que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.validerMonEvaluation(req.sessionUser, body, versionAttendue(ifMatch));
  }

  /**
   * Son évaluation validée, en PDF, sans la partie réservée à la hiérarchie :
   * ce qu'enregistre « Télécharger » (ADR-0268, ADR-0269). « ?annee=2026 » :
   * celle d'une année passée, transmise à la DCH (ADR-0317) ;
   * « disposition=inline » l'affiche dans la page.
   */
  @UseGuards(LimiteDesDocuments)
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
    // La version que la page a lue : la fiche refuse le texte si la saisie
    // a changé ailleurs depuis (ADR-0395).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerMonAuto(req.sessionUser, body.auto, versionAttendue(ifMatch));
  }

  /**
   * La partie de l'agent de sa fiche, en PDF, telle que son formulaire la
   * montre : ce que « Valider » affiche (ADR-0241). En POST, comme la
   * génération d'un document : les réponses restent hors de l'adresse.
   */
  @UseGuards(LimiteDesDocuments)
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
  @UseGuards(LimiteDesDocuments)
  @Get('auto-evaluation/pdf')
  async pdfDeMonAuto(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const { filename, pdf } = await this.campagne.pdfDeMonAuto(req.sessionUser);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition('inline', filename));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  }

  /**
   * Le brouillon de l'évaluation de la personne qui dirige sa direction, la
   * dernière partie de l'auto-évaluation, au fil des choix (ADR-0344).
   */
  @Put('auto-evaluation/directeur')
  enregistrerMonDirecteur(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(brouillonDuDirecteurSchema)) body: BrouillonDuDirecteur,
    // La version du brouillon que la page a lue : un choix fait dans un autre
    // onglet n'est plus écrasé en silence (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.enregistrerMonDirecteur(req.sessionUser, body, versionAttendue(ifMatch));
  }

  /**
   * Son auto-évaluation, complète, transmise au N+1 ; l'évaluation de la
   * personne qui dirige sa direction part avec elle, de façon anonyme
   * (ADR-0344).
   */
  @Post('auto-evaluation/transmission')
  @HttpCode(200)
  transmettre(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(transmissionDeLAutoSchema)) body: TransmissionDeLAuto,
    // La version que la page a lue : la transmission ne part que sur la
    // saisie affichée (ADR-0403).
    @Headers('if-match') ifMatch: string | undefined,
  ) {
    return this.campagne.transmettreMonAuto(
      req.sessionUser,
      body.auto,
      body.directeur?.niveaux,
      versionAttendue(ifMatch),
      body.directeur?.version ?? null,
    );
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

/**
 * Écrit dans la réponse, en attendant qu'elle se vide quand elle est
 * pleine : l'archive n'avance pas plus vite que le réseau du demandeur.
 * Un départ en route ne fait pas attendre.
 */
function ecrireDansLaReponse(res: Response, morceau: Buffer): Promise<void> {
  if (res.destroyed || res.write(morceau)) return Promise.resolve();
  return new Promise((resolve) => {
    const suite = () => {
      res.off('drain', suite);
      res.off('close', suite);
      resolve();
    };
    res.on('drain', suite);
    res.on('close', suite);
  });
}
