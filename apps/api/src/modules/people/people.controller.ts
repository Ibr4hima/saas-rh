import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  choixDImportSchema,
  nomsDUnitesSchema,
  placementsDImportSchema,
  rattachementsDImportSchema,
  responsablesDImportSchema,
  interimsDImportSchema,
  archiveEmployeesSchema,
  corrigerAffectationSchema,
  corrigerContratSchema,
  createEmployeeSchema,
  createOrgUnitSchema,
  deleteEmployeesSchema,
  deleteOrgUnitSchema,
  listEmployeesQuerySchema,
  newAssignmentSchema,
  newContractSchema,
  updateEmployeeSchema,
  updateOrgUnitSchema,
  type ArchiveEmployeesInput,
  type CorrigerAffectationInput,
  type CorrigerContratInput,
  type CreateEmployeeInput,
  type DeleteEmployeesInput,
  type ListEmployeesQuery,
  type CreateOrgUnitInput,
  type DeleteOrgUnitInput,
  type NewAssignmentInput,
  type NewContractInput,
  type UpdateEmployeeInput,
  type UpdateOrgUnitInput,
} from '@teranga/contracts';
import { problem } from '../../common/problem';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { AccesGuard, FermeAuxInactifs, Peut } from '../auth/acces.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { HierarchieService } from './hierarchie.service';
import { ImportEmployesService } from './import.service';
import { OrgUnitsService } from './org-units.service';
import { PeopleService } from './people.service';

@Controller()
@UseGuards(SessionGuard, AccesGuard)
export class PeopleController {
  constructor(
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(OrgUnitsService) private readonly orgUnits: OrgUnitsService,
    @Inject(ImportEmployesService) private readonly imports: ImportEmployesService,
    @Inject(HierarchieService) private readonly hierarchie: HierarchieService,
  ) {}

  // ---------- Chaîne hiérarchique ----------

  /**
   * Le contrôle de la chaîne : qui n'a pas de n+1, qui en a un hors de sa
   * direction, quelles boucles existent.
   *
   * En lecture seule, et volontairement : il SIGNALE, il ne corrige rien
   * d'office. Les dossiers déjà créés sans responsable restent en place — on
   * leur en désigne un, dossier par dossier.
   */
  @Get('hierarchie/controle')
  @Peut('organigramme', 'personnel.gerer', 'pilotage')
  controleHierarchie(@Req() req: AuthenticatedRequest) {
    return this.hierarchie.controle(req.sessionUser);
  }

  // ---------- Employés ----------

  @Get('employees')
  @Peut('personnel.consulter')
  listEmployees(
    @Req() req: AuthenticatedRequest,
    @Query(new ZodValidationPipe(listEmployeesQuerySchema)) query: ListEmployeesQuery,
  ) {
    return this.people.list(req.sessionUser, query);
  }

  /**
   * L'import d'un fichier d'effectif.
   *
   * Le classeur arrive en BINAIRE (un .xlsx est une archive), et le même
   * envoi sert deux fois : `?apercu=1` lit et rend le compte rendu sans rien
   * écrire, sans le paramètre il applique. Déclarée AVANT « employees/:id »,
   * comme les autres routes nommées : Nest apparie dans l'ordre.
   */
  @Post('employees/import')
  @Peut('personnel.gerer')
  importerEmployes(
    @Req() req: AuthenticatedRequest,
    @Query('apercu') apercu: string | undefined,
    @Query('choix') choix: string | undefined,
    @Query('noms') noms: string | undefined,
    @Query('rattachements') rattachements: string | undefined,
    @Query('placements') placements: string | undefined,
    @Query('responsables') responsables: string | undefined,
    @Query('interims') interims: string | undefined,
  ) {
    const fichier = (req as unknown as { body?: unknown }).body;
    if (!Buffer.isBuffer(fichier) || fichier.length === 0) {
      problem(415, 'import.corps_absent', 'Envoyez le classeur .xlsx en corps de requête');
    }
    return this.imports.importer(
      req.sessionUser,
      fichier,
      apercu !== '1',
      lireLesChoix(choix),
      lireLesNoms(noms),
      lireLesRattachements(rattachements),
      {
        placements: lireLeJson(placements, placementsDImportSchema, 'Les affectations choisies'),
        responsables: lireLeJson(
          responsables,
          responsablesDImportSchema,
          'Les responsables choisis',
        ),
        interims: lireLeJson(interims, interimsDImportSchema, 'Les intérims choisis'),
      },
    );
  }

  /**
   * « Vider l'import » (ADR-0165) : le bilan de ce qui partirait, puis le
   * vidage. L'administrateur seul : le service le vérifie.
   */
  @Get('employees/vidage')
  @Peut('personnel.gerer')
  bilanDuVidage(@Req() req: AuthenticatedRequest) {
    return this.imports.vider(req.sessionUser, false);
  }

  @Post('employees/vidage')
  @Peut('personnel.gerer')
  viderLImport(@Req() req: AuthenticatedRequest) {
    return this.imports.vider(req.sessionUser, true);
  }

  @Post('employees')
  @Peut('personnel.gerer')
  createEmployee(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createEmployeeSchema)) body: CreateEmployeeInput,
  ) {
    return this.people.create(req.sessionUser, body);
  }

  /**
   * Archiver ou réactiver, toujours par lot — même pour un seul dossier. Deux
   * chemins pour un même geste finiraient par diverger.
   *
   * Déclarées AVANT « employees/:id » : Nest apparie dans l'ordre, et une route
   * paramétrée placée plus haut capterait « archive » comme un identifiant.
   */
  @Post('employees/archive')
  @Peut('personnel.gerer')
  archiveEmployees(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(archiveEmployeesSchema)) body: ArchiveEmployeesInput,
  ) {
    return this.people.archive(req.sessionUser, body);
  }

  /** Suppression définitive — une habilitation à part, sensible. */
  @Post('employees/delete')
  @Peut('personnel.effacer')
  deleteEmployees(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(deleteEmployeesSchema)) body: DeleteEmployeesInput,
  ) {
    return this.people.remove(req.sessionUser, body);
  }

  @Get('employees/:id')
  employeeDetail(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.people.detail(req.sessionUser, id);
  }

  @Patch('employees/:id')
  @Peut('personnel.gerer')
  @HttpCode(204)
  async updateEmployee(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateEmployeeSchema)) body: UpdateEmployeeInput,
  ) {
    await this.people.update(req.sessionUser, id, body);
  }

  /** Rend les rattachements changés au passage (reprise de son équipe). */
  @Post('employees/:id/assignments')
  @Peut('personnel.gerer')
  @HttpCode(200)
  newAssignment(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(newAssignmentSchema)) body: NewAssignmentInput,
  ) {
    return this.people.newAssignment(req.sessionUser, id, body);
  }

  /** Un nouveau contrat — renouvellement, changement de type. */
  @Post('employees/:id/contracts')
  @Peut('personnel.gerer')
  newContract(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(newContractSchema)) body: NewContractInput,
  ) {
    return this.people.newContract(req.sessionUser, id, body);
  }

  /** Corriger la dernière affectation, saisie par erreur : son poste, sa date. */
  @Patch('employees/:id/assignments/:affectationId')
  @Peut('personnel.gerer')
  @HttpCode(204)
  async corrigerAffectation(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('affectationId', ParseUUIDPipe) affectationId: string,
    @Body(new ZodValidationPipe(corrigerAffectationSchema)) body: CorrigerAffectationInput,
  ) {
    await this.people.corrigerAffectation(req.sessionUser, id, affectationId, body);
  }

  /** Annuler la dernière affectation, saisie par erreur : la précédente reprend. */
  @Delete('employees/:id/assignments/:affectationId')
  @Peut('personnel.gerer')
  annulerAffectation(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('affectationId', ParseUUIDPipe) affectationId: string,
  ) {
    return this.people.annulerAffectation(req.sessionUser, id, affectationId);
  }

  /** Corriger le dernier contrat, saisi par erreur. */
  @Patch('employees/:id/contracts/:contratId')
  @Peut('personnel.gerer')
  corrigerContrat(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contratId', ParseUUIDPipe) contratId: string,
    @Body(new ZodValidationPipe(corrigerContratSchema)) body: CorrigerContratInput,
  ) {
    return this.people.corrigerContrat(req.sessionUser, id, contratId, body);
  }

  /** Annuler le dernier contrat, s'il n'a pas commencé. */
  @Delete('employees/:id/contracts/:contratId')
  @HttpCode(204)
  @Peut('personnel.gerer')
  async annulerContrat(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('contratId', ParseUUIDPipe) contratId: string,
  ) {
    await this.people.annulerContrat(req.sessionUser, id, contratId);
  }

  @Get('employees/:id/history')
  @Peut('personnel.consulter')
  history(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.people.history(req.sessionUser, id);
  }

  // ---------- Organisation ----------

  @Get('org-units')
  @FermeAuxInactifs()
  listOrgUnits(@Req() req: AuthenticatedRequest) {
    return this.orgUnits.list(req.sessionUser);
  }

  @Post('org-units')
  @Peut('organigramme')
  createOrgUnit(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createOrgUnitSchema)) body: CreateOrgUnitInput,
  ) {
    return this.orgUnits.create(req.sessionUser, body);
  }

  /** Rend ce que l'opération a fait à la chaîne hiérarchique (cascades, rattachements à revoir). */
  @Patch('org-units/:id')
  @Peut('organigramme')
  updateOrgUnit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrgUnitSchema)) body: UpdateOrgUnitInput,
  ) {
    // Ce que devient l'ancien responsable, quand il part ailleurs, relève du
    // personnel : il l'écrit dans la même transaction (ADR-0038).
    return this.orgUnits.update(
      req.sessionUser,
      id,
      body,
      this.people.suiteDeLaPassation(req.sessionUser),
    );
  }

  /** Ce que FERAIT la modification — jouée puis annulée, rien n'est écrit. */
  @Post('org-units/:id/apercu')
  @Peut('organigramme')
  @HttpCode(200)
  apercuOrgUnit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrgUnitSchema)) body: UpdateOrgUnitInput,
  ) {
    return this.orgUnits.apercu(
      req.sessionUser,
      id,
      body,
      this.people.suiteDeLaPassation(req.sessionUser),
    );
  }

  /** Ce que FERAIT la dissolution — jouée puis annulée. */
  @Post('org-units/:id/apercu-suppression')
  @Peut('organigramme')
  @HttpCode(200)
  apercuSuppressionOrgUnit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(deleteOrgUnitSchema)) query: DeleteOrgUnitInput,
  ) {
    return this.orgUnits.apercuSuppression(req.sessionUser, id, query);
  }

  /**
   * Dissolution d'une unité (effacement doux). Ses membres sont réaffectés à
   * l'unité désignée : personne ne se retrouve sans rattachement.
   */
  @Delete('org-units/:id')
  @Peut('organigramme')
  deleteOrgUnit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(deleteOrgUnitSchema)) query: DeleteOrgUnitInput,
  ) {
    return this.orgUnits.remove(req.sessionUser, id, query);
  }

  /** Qui peut diriger cette unité : le sous-arbre actif, rien de plus. */
  @Get('org-units/:id/eligible-managers')
  @Peut('organigramme')
  eligibleManagers(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.orgUnits.eligibleManagers(req.sessionUser, id);
  }

  /** Qui peut assurer l'intérim de cette unité (ADR-0362) : tout le personnel en activité. */
  @Get('org-units/:id/interimaires-possibles')
  @Peut('organigramme')
  interimairesPossibles(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.orgUnits.interimairesPossibles(req.sessionUser, id);
  }

  /** Annuaire interne : visible par tous les rôles (« qui se référer »). */
  @Get('org-units/:id/members')
  @FermeAuxInactifs()
  orgUnitMembers(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.orgUnits.members(req.sessionUser, id);
  }
}

/**
 * Les homonymes départagés à l'aperçu, en JSON dans l'adresse : la clé du
 * choix vers le candidat retenu (ADR-0159).
 */
function lireLesChoix(brut: string | undefined): Record<string, string> {
  if (!brut) return {};
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    problem(400, 'import.choix_illisibles', 'Les choix envoyés ne se lisent pas');
  }
  const r = choixDImportSchema.safeParse(valeur);
  if (!r.success) problem(400, 'import.choix_illisibles', 'Les choix envoyés ne se lisent pas');
  return r.data;
}

/**
 * Un choix de l'aperçu, en JSON dans l'adresse (ADR-0179) : `quoi` le nomme
 * dans le refus, s'il ne se lit pas.
 */
function lireLeJson<T>(
  brut: string | undefined,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
  quoi: string,
): T | undefined {
  if (!brut) return undefined;
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    problem(400, 'import.choix_illisibles', `${quoi} ne se lisent pas`);
  }
  const r = schema.safeParse(valeur);
  if (!r.success) problem(400, 'import.choix_illisibles', `${quoi} ne se lisent pas`);
  return r.data;
}

/**
 * Les services rangés à l'aperçu, en JSON dans l'adresse : la clé du service
 * vers celle du département retenu (ADR-0178).
 */
function lireLesRattachements(brut: string | undefined): Record<string, string> {
  if (!brut) return {};
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    problem(400, 'import.rattachements_illisibles', 'Les départements choisis ne se lisent pas');
  }
  const r = rattachementsDImportSchema.safeParse(valeur);
  if (!r.success) {
    problem(400, 'import.rattachements_illisibles', 'Les départements choisis ne se lisent pas');
  }
  return r.data;
}

/** Les noms d'unités corrigés à l'aperçu, en JSON dans l'adresse : la clé de l'unité vers son nom. */
function lireLesNoms(brut: string | undefined): Record<string, string> {
  if (!brut) return {};
  let valeur: unknown;
  try {
    valeur = JSON.parse(brut);
  } catch {
    problem(400, 'import.noms_illisibles', 'Les noms d’unités envoyés ne se lisent pas');
  }
  const r = nomsDUnitesSchema.safeParse(valeur);
  if (!r.success) {
    problem(400, 'import.noms_illisibles', 'Les noms d’unités envoyés ne se lisent pas');
  }
  return r.data;
}
