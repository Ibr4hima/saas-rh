import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type {
  AdjointDuSommet,
  ChangementRattachement,
  ConsequencesHierarchie,
  CreateOrgUnitInput,
  DeleteOrgUnitInput,
  DevenirDeLAncien,
  OrgUnitMember,
  OrgUnitType,
  OrgUnitView,
  SessionUser,
  UpdateOrgUnitInput,
} from '@teranga/contracts';
import {
  nomAbrege,
  ORG_UNIT_PARENT_TYPES,
  ORG_UNIT_ROOT_TYPES,
  ORG_UNIT_TYPE_LABELS,
} from '@teranga/contracts';
import { problem } from '../../common/problem';
import * as t from '../../db/schema';
import { TenantDb, Tx } from '../../db/tenant-db';
import {
  adjointEnPlace,
  alignerLesChefs,
  apresFinDInterim,
  apresNouveauChef,
  apresNouveauDG,
  apresNouveauDirecteur,
  apresNouvelAdjoint,
  DG,
  directeurGeneral,
  directionDeLUnite,
  nPlusUnDuPerimetre,
  perimetre,
  placesDesChefs,
  SOMMET,
  sortDuPerimetre,
  suivreLeNPlusUnDOffice,
  uniteRacine,
  verrouillerLaChaine,
} from './chaine';
import { contratEchu, enActivite, enStage, exigerEnActivite, exigerHorsStage } from './en-activite';
import { pasSurSoi } from '../acces/dch';
import { reconcilierLeCircuit } from '../time/visas';
import { lireLaChaine, nouvellesAnomalies } from './hierarchie.service';
import { inscrireLaPassation } from './passation';

interface TeteHorsPerimetre extends Record<string, unknown> {
  unit_id: string;
  name: string;
  employee_id: string;
  given_name: string;
  family_name: string;
  sommet: boolean;
}

/** Lancée pour annuler la transaction d'un aperçu, une fois tout mesuré. */
class AnnulerLApercu extends Error {}

/** La passation d'une unité dont l'ancien responsable part ailleurs. */
export interface PassationAilleurs {
  uniteId: string;
  ancien: string;
  /** Qui prend la tête ; `null` : on la lui retire sans successeur. */
  nouveau: string | null;
  /** Le jour de la passation. */
  depuis: string;
  devenir: DevenirDeLAncien;
}

/**
 * Ce que devient l'ancien responsable quand il ne reste pas à son poste
 * dans l'unité (ADR-0038) : une autre affectation, la tête d'une autre
 * unité, un départ. Écrit par le service du personnel, dans la transaction
 * de la passation, une fois l'unité et ses cascades écrites.
 */
export type SuiteDeLaPassation = (
  tx: Tx,
  journal: ChangementRattachement[],
  passation: PassationAilleurs,
) => Promise<void>;

/** Drizzle enveloppe l'erreur pg : le code est sur la cause (cf. les autres services). */
function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}

/** Index uniques de 0012 → message métier plutôt qu'une 500 opaque. */
function mapUniqueViolation(err: unknown): never {
  const e = err as { constraint?: string; cause?: { constraint?: string } };
  const detail = e?.constraint ?? e?.cause?.constraint ?? '';
  if (detail.includes('one_unit_per_manager')) {
    problem(
      422,
      'org.manager_already_assigned',
      'Cet employé dirige déjà une autre unité',
      "Un responsable ne peut diriger qu'une seule unité : retirez-le de l'autre d'abord.",
    );
  }
  if (detail.includes('org_units_un_interim_par_personne')) {
    problem(
      422,
      'org.interim_deja_assure',
      'Cette personne assure déjà un intérim',
      'Une personne n’assure qu’un intérim à la fois : mettez d’abord fin à l’autre.',
    );
  }
  if (detail.includes('short_name_unique')) {
    problem(422, 'org.short_name_taken', 'Cet acronyme est déjà utilisé par une autre unité');
  }
  if (detail.includes('org_units_un_seul_sommet')) {
    problem(
      422,
      'org.sommet_unique',
      'L’organigramme a déjà une unité au sommet',
      'Rattachez cette unité à la Direction Générale, qui est la seule unité au sommet.',
    );
  }
  if (detail.includes('sibling_name_unique')) {
    problem(
      422,
      'org.name_taken',
      'Une unité porte déjà ce nom à ce niveau',
      'Choisissez un autre nom pour les distinguer dans l’organigramme.',
    );
  }
  throw err;
}

@Injectable()
export class OrgUnitsService {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  /**
   * Liste enrichie pour l'organigramme : responsable et effectif. L'effectif
   * d'une unité compte tout son périmètre (ses sous-unités, sans les
   * directions qu'elle coiffe) : une direction de huit agents répartis dans
   * deux départements ne se lit pas « 1 personne ».
   */
  async list(user: SessionUser): Promise<OrgUnitView[]> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const managerPersons = t.persons;
      const rows = await tx
        // Les colonnes corrélées des sous-requêtes sont NOMMÉES en toutes
        // lettres — « org_units.id » — plutôt qu'interpolées depuis le schéma.
        // Drizzle n'ajoute le préfixe de table que si la requête extérieure
        // porte une jointure ; sans elle il rend « id » tout court, qui se
        // résout alors sur `assignments`, qui en a un aussi, et la sous-requête
        // compare silencieusement une ligne à elle-même. Le préfixe explicite
        // ne dépend pas de la forme de la requête qui l'entoure.
        .select({
          id: t.orgUnits.id,
          name: t.orgUnits.name,
          unitType: t.orgUnits.unitType,
          parentId: t.orgUnits.parentId,
          shortName: t.orgUnits.shortName,
          managerEmployeeId: t.orgUnits.managerEmployeeId,
          managerGivenName: managerPersons.givenName,
          managerFamilyName: managerPersons.familyName,
          managerGender: managerPersons.gender,
          managerNumber: t.employees.employeeNumber,
          sommet: sql<boolean>`(org_units.id = ${SOMMET})`,
          directionDuPersonnel: t.orgUnits.directionDuPersonnel,
          managerPosition: sql<string | null>`(
            SELECT a.position_title FROM assignments a
            WHERE a.employee_id = org_units.manager_employee_id
              AND a.validity @> CURRENT_DATE
            LIMIT 1)`,
          managerDepuis: sql<string | null>`(
            SELECT lower(a.validity)::text FROM assignments a
            WHERE a.employee_id = org_units.manager_employee_id
              AND a.validity @> CURRENT_DATE
              AND ${enActivite(sql`a.employee_id`)}
            LIMIT 1)`,
          // Qui assure l'intérim (ADR-0362), avec son poste officiel : celui
          // de son affectation en cours, que l'intérim ne change pas.
          interim: sql<{
            id: string;
            prenom: string;
            nom: string;
            genre: string | null;
            matricule: string;
            poste: string | null;
          } | null>`(
            SELECT json_build_object(
                     'id', ie.id, 'prenom', ip.given_name, 'nom', ip.family_name,
                     'genre', ip.gender, 'matricule', ie.employee_number,
                     'poste', (SELECT ia.position_title FROM assignments ia
                                WHERE ia.employee_id = ie.id AND ia.validity @> CURRENT_DATE
                                LIMIT 1))
              FROM employees ie JOIN persons ip ON ip.id = ie.person_id
             WHERE ie.id = org_units.interim_employee_id)`,
          // Qui perdrait son rattachement en cas de dissolution : sans filtre
          // de statut, et affectations futures comprises. On compte les
          // PERSONNES, pas les affectations — c'est ce que l'avertissement
          // annonce, et deux affectations d'un même agent ne font pas deux
          // agents à prévenir.
          attachedEmployees: sql<number>`(
            SELECT count(DISTINCT a.employee_id)::int FROM assignments a
            WHERE a.org_unit_id = org_units.id
              AND (upper_inf(a.validity) OR upper(a.validity) > CURRENT_DATE))`,
        })
        .from(t.orgUnits)
        .leftJoin(t.employees, eq(t.employees.id, t.orgUnits.managerEmployeeId))
        .leftJoin(managerPersons, eq(managerPersons.id, t.employees.personId))
        .where(isNull(t.orgUnits.deletedAt))
        .orderBy(asc(t.orgUnits.unitType), asc(t.orgUnits.name));

      // Chaque agent compte pour son unité et pour celles qui la coiffent,
      // jusqu'à la première direction comprise : c'est le périmètre.
      const { rows: effectifs } = await tx.execute<{ unite: string; n: number }>(sql`
        WITH RECURSIVE montee AS (
          SELECT id AS depart, id AS unite, unit_type, parent_id, 0 AS prof
            FROM org_units WHERE deleted_at IS NULL
          UNION ALL
          SELECT m.depart, o.id, o.unit_type, o.parent_id, m.prof + 1
            FROM montee m JOIN org_units o ON o.id = m.parent_id AND o.deleted_at IS NULL
           WHERE m.unit_type <> 'direction' AND m.prof < 64
        )
        SELECT m.unite, count(DISTINCT a.employee_id)::int AS n
          FROM montee m
          JOIN assignments a ON a.org_unit_id = m.depart AND a.validity @> CURRENT_DATE
          JOIN employees e ON e.id = a.employee_id AND e.status = 'active'
         GROUP BY m.unite`);
      const effectif = new Map(effectifs.map((x) => [x.unite, x.n]));
      const adjoint = await this.adjointDuSommet(tx);

      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        unitType: r.unitType as OrgUnitView['unitType'],
        parentId: r.parentId,
        shortName: r.shortName,
        managerEmployeeId: r.managerEmployeeId,
        managerName: r.managerGivenName ? `${r.managerGivenName} ${r.managerFamilyName}` : null,
        managerShortName: r.managerGivenName
          ? nomAbrege(r.managerGivenName, r.managerFamilyName ?? '')
          : null,
        managerGender:
          r.managerGender === 'female' || r.managerGender === 'male' ? r.managerGender : null,
        managerNumber: r.managerNumber,
        managerPosition: r.managerPosition,
        managerDepuis: r.managerDepuis,
        adjoint: r.sommet ? adjoint : null,
        interim: r.interim
          ? {
              employeeId: r.interim.id,
              nomAbrege: nomAbrege(r.interim.prenom, r.interim.nom),
              genre:
                r.interim.genre === 'female' || r.interim.genre === 'male' ? r.interim.genre : null,
              matricule: r.interim.matricule,
              poste: r.interim.poste,
            }
          : null,
        sommet: Boolean(r.sommet),
        directionDuPersonnel: r.directionDuPersonnel,
        headcount: effectif.get(r.id) ?? 0,
        attachedEmployees: r.attachedEmployees,
      }));
    });
  }

  /** Le DGA en place, pour la fiche du sommet (ADR-0126). */
  private async adjointDuSommet(tx: Tx): Promise<AdjointDuSommet | null> {
    const id = await adjointEnPlace(tx);
    if (!id) return null;
    const { rows } = await tx.execute<{
      given_name: string;
      family_name: string;
      gender: string | null;
      employee_number: string;
      depuis: string;
    }>(sql`
      SELECT p.given_name, p.family_name, p.gender, e.employee_number,
             (SELECT lower(a.validity)::text FROM assignments a
               WHERE a.employee_id = e.id AND a.validity @> CURRENT_DATE LIMIT 1) AS depuis
        FROM employees e JOIN persons p ON p.id = e.person_id
       WHERE e.id = ${id}`);
    const r = rows[0];
    if (!r) return null;
    return {
      employeeId: id,
      nomAbrege: nomAbrege(r.given_name, r.family_name),
      genre: r.gender === 'female' || r.gender === 'male' ? r.gender : null,
      matricule: r.employee_number,
      depuis: r.depuis,
    };
  }

  async create(user: SessionUser, input: CreateOrgUnitInput): Promise<{ id: string }> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      this.creerDansLaTransaction(tx, user, input),
    );
  }

  /**
   * La création, dans la transaction de l'appelant : l'import qui crée un
   * département (ADR-0159), et y pose sa marque (ADR-0165).
   */
  async creerDansLaTransaction(
    tx: Tx,
    user: SessionUser,
    input: CreateOrgUnitInput,
    marques: { creeParLImport?: boolean } = {},
  ): Promise<{ id: string }> {
    const id = uuidv7();
    this.assertShortNameAllowed(input.unitType, input.shortName ?? null);
    try {
      await verrouillerLaChaine(tx);
      await this.assertParentAllowed(tx, input.unitType, input.parentId ?? null);
      if (!input.parentId) await this.assertSommetLibre(tx, null);
      await tx.insert(t.orgUnits).values({
        id,
        tenantId: user.tenantId,
        name: input.name,
        unitType: input.unitType,
        parentId: input.parentId || null,
        shortName: input.shortName ?? null,
        creeParLImport: marques.creeParLImport ?? false,
      });
    } catch (err) {
      if (pgCode(err) === '23505') mapUniqueViolation(err);
      throw err;
    }
    return { id };
  }

  /**
   * Suppression d'une unité (effacement doux : l'historique des affectations
   * continue de la référencer). Ses membres ne peuvent pas rester en l'air —
   * l'appelant désigne l'unité d'accueil, et le transfert est daté du jour
   * comme n'importe quelle mutation.
   */
  async remove(
    user: SessionUser,
    id: string,
    input: DeleteOrgUnitInput,
  ): Promise<ConsequencesHierarchie> {
    return this.executer(user, (tx) => this.dissoudre(tx, user, id, input), false);
  }

  private async dissoudre(
    tx: Tx,
    user: SessionUser,
    id: string,
    input: DeleteOrgUnitInput,
  ): Promise<void> {
    await this.requireUnit(tx, id, 'org.unit_not_found');
    const tetesAvant = await this.tetesHorsPerimetre(tx);

    // ——— Le sommet ne se dissout pas : sans lui, plus de directeur général,
    // et toute la chaîne perd son point d'arrivée. On le renomme au besoin.
    if ((await uniteRacine(tx))?.id === id) {
      problem(
        422,
        'org.sommet_indissoluble',
        'La Direction Générale ne peut pas être supprimée',
        'Elle est au sommet de l’organigramme. Vous pouvez la renommer si besoin.',
      );
    }

    // ——— La direction du personnel traite les demandes des agents : sans
    // elle, plus personne pour les congés. On en désigne une autre d'abord.
    const [unite] = await tx
      .select({ dch: t.orgUnits.directionDuPersonnel })
      .from(t.orgUnits)
      .where(eq(t.orgUnits.id, id))
      .limit(1);
    if (unite?.dch) {
      problem(
        422,
        'org.dch_indissoluble',
        'La direction du personnel ne peut pas être supprimée',
        'Elle traite les demandes des agents : désignez d’abord une autre direction du personnel.',
      );
    }

    // Une unité parente emporterait ses descendants dans sa chute : on exige
    // qu'ils soient rattachés ailleurs d'abord, décision par décision.
    const children = await tx
      .select({ name: t.orgUnits.name })
      .from(t.orgUnits)
      .where(and(eq(t.orgUnits.parentId, id), isNull(t.orgUnits.deletedAt)));
    if (children.length > 0) {
      problem(
        422,
        'org.unit_has_children',
        'Cette unité en contient d’autres',
        `Rattachez d’abord ces unités ailleurs : ${children.map((c) => c.name).join(', ')}.`,
      );
    }

    // Une offre de recrutement ouverte annoncerait une direction disparue —
    // y compris sur la page publique de candidature.
    const postings = await tx
      .select({ title: t.jobPostings.title })
      .from(t.jobPostings)
      .where(and(eq(t.jobPostings.orgUnitId, id), sql`${t.jobPostings.status} <> 'closed'`));
    if (postings.length > 0) {
      problem(
        422,
        'org.unit_has_job_postings',
        'Des offres d’emploi sont rattachées à cette unité',
        `Archivez-les ou rattachez-les à une autre unité : ${postings.map((j) => j.title).join(', ')}.`,
      );
    }

    // TOUTES les affectations qui n'ont pas pris fin, quel que soit le statut
    // de l'employé : une personne suspendue ou une affectation qui démarre le
    // mois prochain resterait sinon rattachée à une unité fantôme.
    const openAssignments = await tx
      .select({
        id: t.assignments.id,
        employeeId: t.assignments.employeeId,
        positionTitle: t.assignments.positionTitle,
        // Rien à historiser tant que l'affectation n'a pas duré un jour.
        // Le seuil est bien « aujourd'hui ou plus tard » et non « plus
        // tard » : clore aujourd'hui une affectation commencée aujourd'hui
        // donne un intervalle VIDE, que la contrainte de la table refuse.
        sansHistorique: sql<boolean>`lower(${t.assignments.validity}) >= CURRENT_DATE`,
        fin: sql<string | null>`upper(${t.assignments.validity})::text`,
      })
      .from(t.assignments)
      .where(
        and(
          eq(t.assignments.orgUnitId, id),
          // Parenthèses OBLIGATOIRES : AND lie plus fort que OR, et sans
          // elles la condition capturait les affectations des AUTRES unités
          // dont la validité court encore.
          sql`(upper_inf(${t.assignments.validity}) OR upper(${t.assignments.validity}) > CURRENT_DATE)`,
        ),
      );

    if (openAssignments.length > 0) {
      // Sans unité d'accueil, on DÉTACHE au lieu de refuser. Exiger une
      // réaffectation bloquait la dissolution d'une direction vidée de sa
      // substance dès qu'un seul agent — fût-il suspendu — y pendait encore,
      // et obligeait à inventer un rattachement faux pour s'en sortir.
      // Détachée, la personne garde son poste, son dossier et son historique ;
      // elle n'a simplement plus d'unité, ce que l'écran annonce avant.
      const accueil = input.reassignTo ?? null;
      if (accueil !== null) {
        if (accueil === id) {
          problem(422, 'org.reassign_to_self', 'Impossible de réaffecter vers l’unité supprimée');
        }
        await this.requireUnit(tx, accueil, 'org.reassign_target_not_found');
      }

      for (const a of openAssignments) {
        if (a.sansHistorique) {
          // Pas encore vécue : on la redirige telle quelle.
          await tx
            .update(t.assignments)
            .set({ orgUnitId: accueil })
            .where(eq(t.assignments.id, a.id));
          continue;
        }
        // Affectation en cours : on la CLÔT aujourd'hui et on en ouvre une
        // nouvelle — sur l'unité d'accueil, ou sans unité. Réécrire
        // org_unit_id ferait dire au dossier que l'employé n'a jamais mis les
        // pieds ici : l'historique mentirait.
        //
        // La nouvelle garde l'ÉCHÉANCE de l'ancienne : un agent dont la
        // mutation est déjà programmée ailleurs la garde, au lieu de la
        // chevaucher. Et « aujourd'hui » est celui de la base, le même que
        // celui des contrôles — pas celui de l'horloge du serveur.
        await tx
          .update(t.assignments)
          .set({ validity: sql`daterange(lower(${t.assignments.validity}), CURRENT_DATE)` })
          .where(eq(t.assignments.id, a.id));
        await tx.execute(sql`
          INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
          VALUES (${uuidv7()}, ${user.tenantId}, ${a.employeeId}, ${accueil}, ${a.positionTitle},
                  daterange(CURRENT_DATE, ${a.fin}::date))`);
      }
    }

    // Les affectations closes gardent leur unité : l'historique doit rester
    // lisible (« était au Service X, dissous depuis »).
    await tx
      .update(t.orgUnits)
      .set({
        deletedAt: new Date(),
        managerEmployeeId: null,
        interimEmployeeId: null,
        updatedAt: new Date(),
      })
      .where(eq(t.orgUnits.id, id));

    // Invariant relu sur l'état final : dissoudre l'unité d'un chef pour le
    // faire atterrir ailleurs est exactement ce que la mutation refuse.
    await this.assertAucuneTeteSortie(tx, tetesAvant);
  }

  /**
   * Renommage, re-rattachement (anti-cycle) ou changement de responsable —
   * avec les cascades que la règle impose, et le compte de ce qu'elles ont
   * fait.
   */
  async update(
    user: SessionUser,
    id: string,
    input: UpdateOrgUnitInput,
    suite?: SuiteDeLaPassation,
  ): Promise<ConsequencesHierarchie> {
    return this.executer(
      user,
      (tx, journal) => this.modifier(tx, user, journal, id, input, suite),
      false,
    );
  }

  /** La même opération, jouée puis annulée : ce qu'elle FERAIT, avant de valider. */
  async apercu(
    user: SessionUser,
    id: string,
    input: UpdateOrgUnitInput,
    suite?: SuiteDeLaPassation,
  ): Promise<ConsequencesHierarchie> {
    return this.executer(
      user,
      (tx, journal) => this.modifier(tx, user, journal, id, input, suite),
      true,
    );
  }

  /**
   * La désignation, dans la transaction d'une mutation qui met l'agent à la
   * tête de l'unité : les mêmes règles et les mêmes cascades que depuis
   * l'organigramme. L'appelant tient le verrou de la chaîne et relit le
   * circuit ensuite.
   */
  async designerDansLaTransaction(
    tx: Tx,
    user: SessionUser,
    journal: ChangementRattachement[],
    id: string,
    input: UpdateOrgUnitInput,
    suite?: SuiteDeLaPassation,
  ): Promise<void> {
    await this.modifier(tx, user, journal, id, input, suite);
  }

  /** La dissolution, jouée puis annulée. */
  async apercuSuppression(
    user: SessionUser,
    id: string,
    input: DeleteOrgUnitInput,
  ): Promise<ConsequencesHierarchie> {
    return this.executer(user, (tx) => this.dissoudre(tx, user, id, input), true);
  }

  /**
   * Joue une opération sur l'organigramme et mesure ce qu'elle fait à la
   * chaîne hiérarchique : les rattachements changés par cascade (le
   * journal), et les anomalies qu'elle fait APPARAÎTRE — celles d'avant ne
   * sont pas les siennes. En aperçu, tout est annulé une fois mesuré :
   * l'aperçu dit exactement ce que ferait l'opération, puisque c'est elle.
   */
  private async executer(
    user: SessionUser,
    operation: (tx: Tx, journal: ChangementRattachement[]) => Promise<void>,
    apercu: boolean,
  ): Promise<ConsequencesHierarchie> {
    let resultat: ConsequencesHierarchie = { changements: [], aRevoir: [] };
    try {
      await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
        await verrouillerLaChaine(tx);
        const avant = await lireLaChaine(tx);
        const journal: ChangementRattachement[] = [];
        await operation(tx, journal);
        const apres = await lireLaChaine(tx);
        resultat = { changements: journal, aRevoir: nouvellesAnomalies(avant, apres) };
        if (apercu) throw new AnnulerLApercu();
        // L'organigramme a bougé — des n+1, le directeur du Capital Humain,
        // les membres de sa direction : les demandes de congé vont à qui les
        // attend désormais, qui est prévenu.
        await reconcilierLeCircuit(tx, user.tenantId);
      });
    } catch (err) {
      if (err instanceof AnnulerLApercu) return resultat;
      if (pgCode(err) === '23505') mapUniqueViolation(err);
      if (pgCode(err) === '23P01') {
        problem(
          409,
          'org.affectations_chevauchantes',
          'Deux affectations d’un même agent se chevaucheraient',
          'Un agent concerné a déjà une affectation programmée sur la même période : ajustez-la d’abord.',
        );
      }
      throw err;
    }
    return resultat;
  }

  private async modifier(
    tx: Tx,
    user: SessionUser,
    journal: ChangementRattachement[],
    id: string,
    input: UpdateOrgUnitInput,
    suite?: SuiteDeLaPassation,
  ): Promise<void> {
    await this.requireUnit(tx, id, 'org.unit_not_found');

    // Le DGA se désigne seul (ADR-0126) : la date et le devenir de la
    // personne remplacée ne valent que pour cette désignation.
    if (input.adjointEmployeeId !== undefined) {
      const { adjointEmployeeId, depuis, devenirDeLAncien, posteDeLAncien, ...reste } = input;
      if (Object.values(reste).some((v) => v !== undefined)) {
        problem(
          422,
          'org.adjoint_seul',
          'Le DGA doit être désigné séparément',
          'Enregistrez d’abord les autres changements de l’unité, puis désignez le DGA.',
        );
      }
      await this.designerLAdjoint(
        tx,
        user,
        journal,
        id,
        { adjointEmployeeId, depuis, devenirDeLAncien, posteDeLAncien },
        suite,
      );
      return;
    }

    // L'intérim se confie à part (ADR-0362), comme la désignation du DGA.
    if (input.interimEmployeeId !== undefined) {
      const { interimEmployeeId, ...reste } = input;
      if (Object.values(reste).some((v) => v !== undefined)) {
        problem(
          422,
          'org.interim_seul',
          'L’intérim se confie séparément',
          'Enregistrez d’abord les autres changements de l’unité, puis confiez l’intérim.',
        );
      }
      await this.confierLInterim(tx, user, journal, id, interimEmployeeId);
      return;
    }

    const [before] = await tx
      .select({
        unitType: t.orgUnits.unitType,
        parentId: t.orgUnits.parentId,
        managerEmployeeId: t.orgUnits.managerEmployeeId,
        adjointEmployeeId: t.orgUnits.adjointEmployeeId,
        interimEmployeeId: t.orgUnits.interimEmployeeId,
        dch: t.orgUnits.directionDuPersonnel,
        shortName: t.orgUnits.shortName,
      })
      .from(t.orgUnits)
      .where(eq(t.orgUnits.id, id))
      .limit(1);

    // ——— Personne ne se désigne lui-même responsable : il deviendrait le
    // N+1 de toute l'unité, sans que personne l'ait décidé.
    if (input.managerEmployeeId && input.managerEmployeeId !== before!.managerEmployeeId) {
      await pasSurSoi(tx, user.userId, [input.managerEmployeeId], 'vous désigner responsable');
    }
    // ——— Qui dirige la DCH a TOUTES les habilitations. Le désigner — ou
    // désigner la direction du personnel — revient à l'administrateur, hors
    // de l'organigramme : un membre habilité à l'organigramme ne peut pas se
    // donner, ni donner à un proche, toutes les habilitations.
    const touchesALaDCH =
      (input.directionDuPersonnel !== undefined && input.directionDuPersonnel !== before!.dch) ||
      (before!.dch &&
        input.managerEmployeeId !== undefined &&
        input.managerEmployeeId !== before!.managerEmployeeId);
    if (touchesALaDCH && user.role !== 'admin') {
      problem(
        403,
        'org.dch_reservee_admin',
        'Seul l’administrateur peut désigner la DCH et la personne qui la dirige',
        'La personne qui dirige la DCH a toutes les habilitations : ce choix revient à l’administrateur.',
      );
    }
    const nextType = (input.unitType ?? before!.unitType) as OrgUnitType;
    const nextParent = input.parentId !== undefined ? input.parentId : before!.parentId;
    const sommet = (await uniteRacine(tx))?.id ?? null;

    // ——— Un seul sommet, et il reste au sommet. Le ranger sous une autre
    // unité ferait d'elle — ou d'un vestige d'avant la règle — le sommet, et
    // de son responsable le directeur général, sans que personne l'ait
    // décidé.
    if (id === sommet && nextParent !== null) {
      problem(
        422,
        'org.sommet_fixe',
        'La Direction Générale doit rester au sommet de l’organigramme',
        'Toutes les directions lui sont rattachées.',
      );
    }
    if (nextParent === null && before!.parentId !== null) {
      await this.assertSommetLibre(tx, id);
    }

    if (input.parentId !== undefined && input.parentId !== null) {
      if (input.parentId === id) {
        problem(422, 'org.cycle', 'Une unité ne peut pas être rattachée à elle-même');
      }
      // Anti-cycle : le nouveau parent ne doit pas être un descendant de
      // l'unité. UNION : une boucle déjà présente arrête la remontée.
      const cycle = await tx.execute(sql`
          WITH RECURSIVE ancestors AS (
            SELECT id, parent_id FROM org_units WHERE id = ${input.parentId}
            UNION
            SELECT o.id, o.parent_id FROM org_units o
            JOIN ancestors anc ON o.id = anc.parent_id
          )
          SELECT 1 FROM ancestors WHERE id = ${id} LIMIT 1`);
      if (cycle.rows.length > 0) {
        problem(
          422,
          'org.cycle',
          'Rattachement impossible : cela créerait une boucle dans la structure',
        );
      }
    }

    // Le type et le rattachement se valident ENSEMBLE : changer l'un peut
    // rendre l'autre absurde (une direction rangée sous un service).
    if (input.unitType !== undefined || input.parentId !== undefined) {
      await this.assertParentAllowed(tx, nextType, nextParent, id);
      await this.assertChildrenAllowed(tx, id, nextType);
    }

    // ——— La direction du personnel est une direction, et il n'y en a qu'une.
    const seraDCH = input.directionDuPersonnel ?? before!.dch;
    if (seraDCH && nextType !== 'direction') {
      problem(
        422,
        'org.dch_est_une_direction',
        'La direction du personnel doit rester une direction',
        'Désignez d’abord une autre direction du personnel, puis changez le type de celle-ci.',
      );
    }
    if (input.directionDuPersonnel) {
      await tx
        .update(t.orgUnits)
        .set({ directionDuPersonnel: false, updatedAt: new Date() })
        .where(and(eq(t.orgUnits.directionDuPersonnel, true), sql`${t.orgUnits.id} <> ${id}`));
    }

    if (input.shortName !== undefined) {
      this.assertShortNameAllowed(nextType, input.shortName);
    } else if (input.unitType === 'direction' && !before!.shortName) {
      // Une unité qui devient direction prend son acronyme du même geste.
      this.assertShortNameAllowed(nextType, null);
    } else if (input.unitType !== undefined && nextType !== 'direction' && nextType !== 'project') {
      // Un département ou un service n'a pas d'acronyme : le changement de
      // type l'efface. Un projet garde le sien (ADR-0363).
      input = { ...input, shortName: null };
    }

    const ancien = before!.managerEmployeeId;
    const prochain = input.managerEmployeeId !== undefined ? input.managerEmployeeId : ancien;
    const responsableChange = input.managerEmployeeId !== undefined && prochain !== ancien;
    // Le sommet, après l'écriture : l'unité qui l'est déjà, ou celle qui le
    // devient faute d'autre. Un vestige d'avant la règle — une seconde unité
    // sans parent — n'est PAS le sommet : son responsable est un directeur.
    const estSommet = nextParent === null && (sommet ?? id) === id;
    const devientSommet = estSommet && before!.parentId !== null;
    const devientDirection =
      nextType === 'direction' && (input.unitType !== undefined || input.parentId !== undefined);
    // Diriger le sommet, c'est être le directeur général.
    const nouveauDG = estSommet && prochain !== null && (responsableChange || devientSommet);
    const nouveauDirecteur =
      !estSommet &&
      nextType === 'direction' &&
      prochain !== null &&
      (responsableChange || devientDirection);

    if (estSommet && responsableChange && prochain === null) {
      problem(
        422,
        'org.dg_requis',
        'La Direction Générale doit toujours avoir un DG',
        'Pour remplacer le DG, désignez la personne qui prend sa suite.',
      );
    }
    if (nouveauDG) {
      // Il siège à la Direction Générale — aujourd'hui, et sans mutation
      // programmée ailleurs : c'est là que ses collaborateurs directs relèvent
      // de lui, dans la même direction.
      await this.assertEmployeActif(tx, prochain);
      await exigerHorsStage(tx, prochain);
      if (await sortDuPerimetre(tx, prochain, id)) {
        problem(
          422,
          'org.dg_hors_direction_generale',
          'Affectez d’abord le futur DG à la Direction Générale',
          'La personne doit être affectée à la Direction Générale avant d’en prendre la tête.',
        );
      }
    } else if (input.managerEmployeeId) {
      await this.assertManagerEligible(tx, id, input.managerEmployeeId);
    }
    if (nouveauDirecteur && !(await directeurGeneral(tx))) {
      // ——— Un directeur relève du directeur général : il en faut un.
      problem(
        422,
        'org.aucun_directeur_general',
        'Désignez d’abord le DG',
        'Les responsables de direction ont le DG pour N+1 : le DG doit être désigné en premier.',
      );
    }

    // Ce que devient l'ancien (ADR-0038) : rester à un poste dans
    // l'unité, comme avant, ou autre chose, que la suite écrit une fois
    // l'unité et ses cascades en place. Parti de l'APIX, il n'a rien à
    // recevoir.
    const devenir: DevenirDeLAncien | undefined =
      input.devenirDeLAncien ??
      (input.posteDeLAncien
        ? { choix: 'affectation', orgUnitId: id, positionTitle: input.posteDeLAncien }
        : undefined);
    const resteIci =
      devenir?.choix === 'affectation' && devenir.orgUnitId === id && !devenir.responsable;
    if (devenir?.choix === 'affectation' && devenir.orgUnitId === id && devenir.responsable) {
      problem(
        422,
        'org.devenir_meme_unite',
        'Choisissez une autre unité à diriger',
        'Cette unité change de responsable : choisissez une autre unité à diriger, ou un poste dans celle-ci.',
      );
    }
    const { rows: etat } = await tx.execute<{ actif: boolean; aujourdhui: string }>(sql`
      SELECT COALESCE(${ancien ? enActivite(sql`${ancien}::uuid`) : sql`false`}, false) AS actif,
             CURRENT_DATE::text AS aujourdhui`);
    const devenirAilleurs = Boolean(
      responsableChange && ancien && etat[0]?.actif && devenir && !resteIci,
    );
    if (devenirAilleurs && !suite) {
      problem(
        422,
        'org.devenir_hors_service',
        'Indiquez ce que devient la personne remplacée depuis l’organigramme ou sa fiche',
      );
    }

    // La place des chefs de département et de service avant l'opération :
    // ceux dont le supérieur change en dépendent ensuite (règle 3 bis).
    const chefsAvant = await placesDesChefs(tx);
    // Le n+1 d'office des agents de l'unité, avant : qui le suivait suit le
    // nouveau (ADR-0178). Un responsable retiré sans successeur garde son
    // équipe.
    const dOfficeAvant =
      (responsableChange && prochain !== null) ||
      input.parentId !== undefined ||
      input.unitType !== undefined
        ? await nPlusUnDuPerimetre(tx, id)
        : null;

    // Re-rattacher une unité, ou en changer le type, déplace des PÉRIMÈTRES :
    // un responsable affecté dedans peut se retrouver hors de l'unité qu'il
    // dirige sans qu'aucune mutation d'employé n'ait eu lieu. Même invariant,
    // autre porte : relevé avant, vérifié après, sur l'arbre réel.
    const tetesAvant = await this.tetesHorsPerimetre(tx);

    const changes: Partial<typeof t.orgUnits.$inferInsert> = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.unitType !== undefined) changes.unitType = input.unitType;
    if (input.parentId !== undefined) changes.parentId = input.parentId;
    if (input.shortName !== undefined) changes.shortName = input.shortName;
    if (input.managerEmployeeId !== undefined) {
      changes.managerEmployeeId = input.managerEmployeeId;
      // Un responsable désigné met fin à l'intérim (ADR-0362) : ses agents
      // suivent d'office le responsable, comme les chefs des unités dessous.
      if (prochain !== null && before!.interimEmployeeId) changes.interimEmployeeId = null;
      // Le DGA qui prend la tête du sommet quitte sa place : elle est
      // vacante (ADR-0126).
      if (estSommet && prochain !== null && prochain === before!.adjointEmployeeId) {
        changes.adjointEmployeeId = null;
      }
    }
    if (input.directionDuPersonnel !== undefined) {
      changes.directionDuPersonnel = input.directionDuPersonnel;
    }
    if (Object.keys(changes).length === 0) return;
    changes.updatedAt = new Date();
    await tx.update(t.orgUnits).set(changes).where(eq(t.orgUnits.id, id));
    // La passation s'écrit dans les affectations : le nouveau prend le
    // poste de responsable, l'ancien celui qu'on lui donne.
    if (responsableChange) {
      await inscrireLaPassation(tx, user, {
        uniteId: id,
        nouveau: prochain,
        ancien,
        depuis: input.depuis,
        posteDeLAncien:
          resteIci && devenir?.choix === 'affectation' ? devenir.positionTitle : undefined,
        devenirAilleurs,
      });
    }
    await this.assertAucuneTeteSortie(tx, tetesAvant);

    // ——— Les cascades : ce que la règle impose, une fois l'unité écrite.
    if (nouveauDG) {
      await apresNouveauDG(
        tx,
        journal,
        estSommet && !devientSommet ? ancien : null,
        prochain,
        !devenirAilleurs,
      );
    } else if (nouveauDirecteur) {
      await apresNouveauDirecteur(
        tx,
        journal,
        id,
        responsableChange ? ancien : null,
        prochain,
        !devenirAilleurs,
      );
    }
    await alignerLesChefs(tx, journal, chefsAvant);
    // Une fois les chefs à leur place : pris dans l'équipe de l'ancien, le
    // nouveau ne relève déjà plus de lui.
    if (responsableChange && prochain !== null && nextType !== 'direction') {
      await apresNouveauChef(tx, journal, id, ancien, prochain, !devenirAilleurs);
    }
    if (dOfficeAvant) await suivreLeNPlusUnDOffice(tx, journal, id, dOfficeAvant);
    // Son équipe passée au nouveau, l'ancien part là où on l'envoie.
    if (devenirAilleurs && devenir) {
      await suite!(tx, journal, {
        uniteId: id,
        ancien: ancien!,
        nouveau: prochain,
        depuis: input.depuis ?? etat[0]!.aujourdhui,
        devenir,
      });
    }
  }

  /**
   * L'intérim d'une unité sans responsable (ADR-0362). Une personne en
   * activité, hors stage, venue de n'importe quelle unité et qui peut déjà
   * diriger la sienne, couvre l'unité sans en prendre le poste : les agents
   * qui relevaient d'office de la tête de l'unité, ou du DG en attendant,
   * relèvent de cette personne, comme les chefs des unités dessous (règle
   * 3 bis). Son poste, ses documents et son propre n+1 ne changent pas.
   * `null` met fin à l'intérim : qui en relevait d'office suit le n+1
   * d'office d'après, le DG à défaut.
   */
  private async confierLInterim(
    tx: Tx,
    user: SessionUser,
    journal: ChangementRattachement[],
    id: string,
    interimId: string | null,
  ): Promise<void> {
    const [u] = await tx
      .select({
        responsable: t.orgUnits.managerEmployeeId,
        interim: t.orgUnits.interimEmployeeId,
      })
      .from(t.orgUnits)
      .where(eq(t.orgUnits.id, id))
      .limit(1);
    if (id === (await uniteRacine(tx))?.id) {
      problem(
        422,
        'org.interim_au_sommet',
        'La Direction Générale ne se confie pas par intérim',
        'Au sommet, désignez le DG.',
      );
    }
    const ancien = u!.interim;
    if (interimId === ancien) return;
    if (interimId !== null) {
      if (u!.responsable) {
        problem(
          422,
          'org.interim_unite_pourvue',
          'Cette unité a un responsable',
          'L’intérim ne se confie qu’à la tête d’une unité sans responsable.',
        );
      }
      await pasSurSoi(tx, user.userId, [interimId], 'vous confier un intérim');
      await this.assertEmployeActif(tx, interimId);
      await exigerHorsStage(tx, interimId);
      if (interimId === (await directeurGeneral(tx))) {
        problem(
          422,
          'org.interim_dg',
          'Le DG n’assure pas d’intérim',
          'Le DG couvre déjà les directions sans responsable.',
        );
      }
    }
    const chefsAvant = await placesDesChefs(tx);
    const dOfficeAvant = await nPlusUnDuPerimetre(tx, id);
    await tx
      .update(t.orgUnits)
      .set({ interimEmployeeId: interimId, updatedAt: new Date() })
      .where(eq(t.orgUnits.id, id));
    await alignerLesChefs(tx, journal, chefsAvant);
    await suivreLeNPlusUnDOffice(tx, journal, id, dOfficeAvant, interimId ? 'interim' : undefined);
    if (ancien && interimId === null) {
      await apresFinDInterim(tx, journal, id, ancien, dOfficeAvant);
    }
  }

  /**
   * Qui peut assurer l'intérim d'une unité (ADR-0362) : exactement ce
   * qu'accepte `confierLInterim`. Le personnel actif, hors stage et hors
   * DG, quelle que soit la direction, responsables compris ; sans la
   * personne qui assure déjà un autre intérim.
   */
  async interimairesPossibles(user: SessionUser, id: string): Promise<OrgUnitMember[]> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await this.requireUnit(tx, id, 'org.unit_not_found');
      const { rows } = await tx.execute<{
        employee_id: string;
        employee_number: string;
        given_name: string;
        family_name: string;
        position_title: string | null;
        unite: string | null;
      }>(sql`
        SELECT e.id AS employee_id, e.employee_number, p.given_name, p.family_name,
               a.position_title,
               COALESCE(${directionDeLUnite(sql`a.org_unit_id`, 'short_name')}, o.name) AS unite
          FROM employees e
          JOIN persons p ON p.id = e.person_id
          JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
          LEFT JOIN org_units o ON o.id = a.org_unit_id
         WHERE e.status = 'active'
           AND NOT ${contratEchu(sql`e.id`)}
           AND NOT ${enStage(sql`e.id`)}
           AND e.id IS DISTINCT FROM ${DG}
           AND NOT EXISTS (
             SELECT 1 FROM org_units i
              WHERE i.interim_employee_id = e.id AND i.deleted_at IS NULL AND i.id <> ${id})
         ORDER BY p.family_name, p.given_name, e.id`);
      return rows.map((r) => ({
        employeeId: r.employee_id,
        employeeNumber: r.employee_number,
        givenName: r.given_name,
        familyName: r.family_name,
        positionTitle: r.position_title,
        unite: r.unite,
      }));
    });
  }

  /**
   * La direction générale adjointe change de main (ADR-0126). Elle n'existe
   * qu'au sommet ; s'y désigne un agent en activité, hors stage, affecté à la
   * Direction Générale, qui n'est pas le DG et ne dirige aucune unité. La
   * désignation s'écrit dans les affectations, comme celle d'un responsable :
   * le poste de DGA, au genre, à compter de la prise de fonction ; la
   * personne remplacée reçoit son nouveau poste, ou part ailleurs
   * (ADR-0038). Le DGA relève du DG, et reprend l'équipe de la personne
   * remplacée.
   */
  private async designerLAdjoint(
    tx: Tx,
    user: SessionUser,
    journal: ChangementRattachement[],
    id: string,
    input: Pick<
      UpdateOrgUnitInput,
      'adjointEmployeeId' | 'depuis' | 'devenirDeLAncien' | 'posteDeLAncien'
    >,
    suite?: SuiteDeLaPassation,
  ): Promise<void> {
    if (id !== (await uniteRacine(tx))?.id) {
      problem(
        422,
        'org.adjoint_au_sommet',
        'La direction générale adjointe n’existe qu’au sommet',
        'Seule la Direction Générale a un DGA.',
      );
    }
    const [unite] = await tx
      .select({ dg: t.orgUnits.managerEmployeeId, ecrit: t.orgUnits.adjointEmployeeId })
      .from(t.orgUnits)
      .where(eq(t.orgUnits.id, id))
      .limit(1);
    // La personne remplacée est le DGA EN PLACE : un DGA parti, ou muté
    // ailleurs, n'a plus de poste à recevoir.
    const ancien = await adjointEnPlace(tx);
    const prochain = input.adjointEmployeeId ?? null;
    if (prochain === ancien && prochain === (unite!.ecrit ?? null)) return;

    if (prochain && prochain !== ancien) {
      await pasSurSoi(
        tx,
        user.userId,
        [prochain],
        'vous désigner à la direction générale adjointe',
      );
      if (!unite!.dg) {
        problem(
          422,
          'org.aucun_directeur_general',
          'Désignez d’abord le DG',
          'Le DGA a le DG pour N+1 : désignez d’abord le DG.',
        );
      }
      if (prochain === unite!.dg) {
        problem(
          422,
          'org.adjoint_est_le_dg',
          'Le DG et le DGA doivent être deux personnes différentes',
          'Choisissez une autre personne que le DG.',
        );
      }
      await this.assertEmployeActif(tx, prochain);
      await exigerHorsStage(tx, prochain);
      if (await sortDuPerimetre(tx, prochain, id)) {
        problem(
          422,
          'org.adjoint_hors_direction_generale',
          'Affectez d’abord cette personne à la Direction Générale',
          'Le DGA doit être affecté à la Direction Générale avant d’être désigné.',
        );
      }
      const [tete] = await tx
        .select({ nom: t.orgUnits.name })
        .from(t.orgUnits)
        .where(and(eq(t.orgUnits.managerEmployeeId, prochain), isNull(t.orgUnits.deletedAt)))
        .limit(1);
      if (tete) {
        problem(
          422,
          'org.adjoint_dirige_une_unite',
          `Cette personne dirige « ${tete.nom} »`,
          'Désignez d’abord quelqu’un d’autre à sa tête, puis reprenez la désignation.',
        );
      }
    }

    // Ce que devient la personne remplacée (ADR-0038) : rester à la
    // Direction Générale, à un poste qu'on dit, ou autre chose, que la suite
    // écrit ensuite.
    const devenir: DevenirDeLAncien | undefined =
      input.devenirDeLAncien ??
      (input.posteDeLAncien
        ? { choix: 'affectation', orgUnitId: id, positionTitle: input.posteDeLAncien }
        : undefined);
    if (devenir?.choix === 'affectation' && devenir.orgUnitId === id && devenir.responsable) {
      problem(
        422,
        'org.devenir_meme_unite',
        'Choisissez une autre unité à diriger',
        'Un nouveau DGA est désigné : choisissez une autre unité à diriger, ou un poste à la Direction Générale.',
      );
    }
    const resteIci = devenir?.choix === 'affectation' && devenir.orgUnitId === id;
    const changeDeMain = prochain !== ancien;
    const devenirAilleurs = Boolean(changeDeMain && ancien && devenir && !resteIci);
    if (devenirAilleurs && !suite) {
      problem(
        422,
        'org.devenir_hors_service',
        'Indiquez ce que devient la personne remplacée depuis l’organigramme ou sa fiche',
      );
    }

    await tx
      .update(t.orgUnits)
      .set({ adjointEmployeeId: prochain, updatedAt: new Date() })
      .where(eq(t.orgUnits.id, id));
    if (!changeDeMain) return;
    await inscrireLaPassation(tx, user, {
      uniteId: id,
      nouveau: prochain,
      ancien,
      depuis: input.depuis,
      posteDeLAncien:
        resteIci && devenir?.choix === 'affectation' ? devenir.positionTitle : undefined,
      devenirAilleurs,
      place: 'adjoint',
    });
    if (prochain) await apresNouvelAdjoint(tx, journal, ancien, prochain);
    if (devenirAilleurs && devenir) {
      const { rows } = await tx.execute<{ aujourdhui: string }>(
        sql`SELECT CURRENT_DATE::text AS aujourdhui`,
      );
      await suite!(tx, journal, {
        uniteId: id,
        ancien: ancien!,
        nouveau: prochain,
        depuis: input.depuis ?? rows[0]!.aujourdhui,
        devenir,
      });
    }
  }

  /**
   * Une direction a son acronyme (« DCH ») ; un projet peut avoir le sien
   * (« PDT/SL », ADR-0363) ; un département ou un service n'en a pas
   * (contrainte CHECK en 0167). Les directions d'avant la règle gardent le
   * leur vide tant qu'on ne touche ni à leur type ni à leur acronyme.
   */
  private assertShortNameAllowed(unitType: OrgUnitType, shortName: string | null): void {
    if (!shortName && unitType === 'direction') {
      problem(
        422,
        'org.acronyme_requis',
        'Indiquez l’acronyme de la direction',
        'Par exemple « DCH » pour Direction du Capital Humain.',
      );
    }
    if (shortName && unitType !== 'direction' && unitType !== 'project') {
      problem(
        422,
        'org.short_name_direction_only',
        'Seuls les directions et les projets ont un acronyme',
        'Un département ou un service est désigné par son nom complet.',
      );
    }
  }

  /**
   * Hiérarchie des types : une direction relève d'une autre direction ou de
   * rien, un département d'une direction, un service d'un département ou
   * d'une direction. La boucle, elle, se refuse dans `update` — seul un
   * re-rattachement peut en créer une.
   */
  private async assertParentAllowed(
    tx: Tx,
    unitType: OrgUnitType,
    parentId: string | null,
    selfId?: string,
  ): Promise<void> {
    const allowed = ORG_UNIT_PARENT_TYPES[unitType];
    if (!parentId) {
      // Sans parent : seul un type qui peut tenir le sommet est recevable.
      if (!ORG_UNIT_ROOT_TYPES.includes(unitType)) {
        problem(
          422,
          'org.parent_required',
          `Un ${ORG_UNIT_TYPE_LABELS[unitType].toLowerCase()} doit être rattaché`,
          `Rattachez-le à : ${allowed.map((a) => ORG_UNIT_TYPE_LABELS[a].toLowerCase()).join(' ou ')}.`,
        );
      }
      return;
    }
    if (selfId && parentId === selfId) {
      problem(422, 'org.cycle', 'Une unité ne peut pas être rattachée à elle-même');
    }
    const [parent] = await tx
      .select({ unitType: t.orgUnits.unitType, name: t.orgUnits.name })
      .from(t.orgUnits)
      .where(and(eq(t.orgUnits.id, parentId), isNull(t.orgUnits.deletedAt)))
      .limit(1);
    if (!parent) {
      problem(422, 'org.parent_not_found', 'Unité introuvable');
    }
    if (!allowed.includes(parent.unitType as OrgUnitType)) {
      problem(
        422,
        'org.parent_type_invalid',
        `Un ${ORG_UNIT_TYPE_LABELS[unitType].toLowerCase()} ne peut pas relever d’un ${ORG_UNIT_TYPE_LABELS[parent.unitType as OrgUnitType].toLowerCase()}`,
        `« ${parent.name} » n’est pas un rattachement valide.`,
      );
    }
  }

  /** Changer le type d'une unité ne doit pas rendre ses enfants illégitimes. */
  private async assertChildrenAllowed(tx: Tx, id: string, nextType: OrgUnitType): Promise<void> {
    const children = await tx
      .select({ unitType: t.orgUnits.unitType, name: t.orgUnits.name })
      .from(t.orgUnits)
      .where(and(eq(t.orgUnits.parentId, id), isNull(t.orgUnits.deletedAt)));
    const faulty = children.filter(
      (c) => !ORG_UNIT_PARENT_TYPES[c.unitType as OrgUnitType].includes(nextType),
    );
    if (faulty.length > 0) {
      problem(
        422,
        'org.children_type_invalid',
        'Ce changement de type n’est pas compatible avec les unités rattachées',
        `Rattachez d’abord ailleurs : ${faulty.map((c) => c.name).join(', ')}.`,
      );
    }
  }

  /**
   * Les responsables qui ne travaillent pas dans le PÉRIMÈTRE de l'unité
   * qu'ils dirigent — elle et ce qui en descend, sans ses sous-directions —,
   * aujourd'hui ou d'après une affectation déjà programmée.
   *
   * Contrôle d'INVARIANT, relevé avant l'écriture et relu APRÈS : vérifier
   * seulement avant demandait de simuler l'arbre futur, et c'est précisément
   * ce qui laissait passer un re-rattachement. On écrit, on relit l'état
   * réel, et l'on annule si l'opération a fait sortir quelqu'un. Seuls les
   * NOUVEAUX écarts arrêtent : une anomalie d'avant la règle ne bloque pas
   * une opération qui n'y est pour rien — le contrôle la signale ailleurs.
   */
  private async tetesHorsPerimetre(tx: Tx): Promise<TeteHorsPerimetre[]> {
    const { rows } = await tx.execute<TeteHorsPerimetre>(sql`
      WITH RECURSIVE perim AS (
        SELECT o.id AS tete, o.id FROM org_units o
         WHERE o.manager_employee_id IS NOT NULL AND o.deleted_at IS NULL
        UNION
        SELECT p.tete, c.id FROM org_units c JOIN perim p ON c.parent_id = p.id
         WHERE c.deleted_at IS NULL AND c.unit_type <> 'direction'
      )
      SELECT o.id AS unit_id, o.name, o.manager_employee_id AS employee_id,
             pe.given_name, pe.family_name, (o.id = ${SOMMET}) AS sommet
        FROM org_units o
        JOIN employees e ON e.id = o.manager_employee_id
        JOIN persons pe ON pe.id = e.person_id
       WHERE o.deleted_at IS NULL
         AND (
           NOT EXISTS (
             SELECT 1 FROM assignments a
              WHERE a.employee_id = o.manager_employee_id
                AND a.validity @> CURRENT_DATE
                AND a.org_unit_id IN (SELECT id FROM perim WHERE tete = o.id))
           OR EXISTS (
             SELECT 1 FROM assignments a
              WHERE a.employee_id = o.manager_employee_id
                AND (upper_inf(a.validity) OR upper(a.validity) > CURRENT_DATE)
                AND (a.org_unit_id IS NULL
                     OR a.org_unit_id NOT IN (SELECT id FROM perim WHERE tete = o.id)))
         )
       ORDER BY o.name`);
    return rows;
  }

  private async assertAucuneTeteSortie(tx: Tx, avant: TeteHorsPerimetre[]): Promise<void> {
    const connus = new Set(avant.map((r) => `${r.unit_id}:${r.employee_id}`));
    const rompu = (await this.tetesHorsPerimetre(tx)).find(
      (r) => !connus.has(`${r.unit_id}:${r.employee_id}`),
    );
    if (!rompu) return;
    if (rompu.sommet) {
      problem(
        422,
        'org.dg_hors_direction_generale',
        'Le DG sortirait de la Direction Générale',
        'Sa place est à la Direction Générale : ce changement l’en ferait sortir. Désignez d’abord la personne qui prendra sa suite.',
      );
    }
    problem(
      422,
      'org.manager_would_leave_unit',
      `${rompu.given_name} ${rompu.family_name} dirige « ${rompu.name} »`,
      'Ce changement retirerait cette personne de son unité. Désignez d’abord un successeur.',
    );
  }

  /**
   * Un seul sommet : la Direction Générale. Un second ferait deux « DG », et
   * toute la chaîne remonterait vers l'un ou l'autre au hasard.
   */
  private async assertSommetLibre(tx: Tx, sauf: string | null): Promise<void> {
    const [sommet] = await tx
      .select({ id: t.orgUnits.id, name: t.orgUnits.name })
      .from(t.orgUnits)
      .where(
        and(
          isNull(t.orgUnits.parentId),
          isNull(t.orgUnits.deletedAt),
          sauf ? sql`${t.orgUnits.id} <> ${sauf}` : sql`TRUE`,
        ),
      )
      .limit(1);
    if (sommet) {
      problem(
        422,
        'org.sommet_unique',
        `L’organigramme a déjà une unité au sommet : « ${sommet.name} »`,
        'Rattachez cette unité à la Direction Générale, qui est la seule unité au sommet.',
      );
    }
  }

  private async assertEmployeActif(tx: Tx, employeeId: string): Promise<void> {
    const [emp] = await tx
      .select({ id: t.employees.id, status: t.employees.status })
      .from(t.employees)
      .where(eq(t.employees.id, employeeId))
      .limit(1);
    if (!emp) {
      problem(422, 'org.manager_not_found', 'Employé introuvable');
    }
    if (emp.status !== 'active') {
      problem(
        422,
        'org.manager_not_active',
        'Seul un employé actif peut diriger une unité',
        'Ce dossier est inactif.',
      );
    }
    // Son contrat arrivé à terme, il n'est plus de l'APIX — même si son
    // dossier n'est pas encore passé dans les inactifs.
    await exigerEnActivite(tx, employeeId, 'diriger une unité');
  }

  /**
   * Où se choisit le responsable d'une unité : dans sa direction, sans les
   * sous-directions, qui ont leur propre tête. Le chef d'un département ou
   * d'un service vient de n'importe quelle unité de la direction, et sa
   * désignation l'affecte à celle qu'il dirige (cf. `inscrireLaPassation`) ;
   * un directeur vient de sa direction, le DG de la Direction Générale.
   */
  private async directionDuChoix(tx: Tx, unitId: string): Promise<{ id: string; nom: string }> {
    const { rows } = await tx.execute<{ id: string | null; nom: string | null }>(sql`
      SELECT ${directionDeLUnite(sql`${unitId}::uuid`, 'id')} AS id,
             ${directionDeLUnite(sql`${unitId}::uuid`, 'name')} AS nom`);
    if (rows[0]?.id) return { id: rows[0].id, nom: rows[0].nom ?? '' };
    // Une unité d'avant la règle, sans direction au-dessus : la sienne.
    const [u] = await tx
      .select({ nom: t.orgUnits.name })
      .from(t.orgUnits)
      .where(eq(t.orgUnits.id, unitId))
      .limit(1);
    return { id: unitId, nom: u?.nom ?? '' };
  }

  /**
   * Un responsable doit être un employé ACTIF, hors stage, et travailler dans
   * la direction de l'unité qu'il dirige, sans mutation déjà programmée
   * ailleurs. Sans quoi l'organigramme affiche un chef parti ailleurs, et ses
   * agents relèvent d'une autre direction que la leur.
   */
  private async assertManagerEligible(tx: Tx, unitId: string, employeeId: string): Promise<void> {
    await this.assertEmployeActif(tx, employeeId);
    await exigerHorsStage(tx, employeeId);
    const direction = await this.directionDuChoix(tx, unitId);
    if (await sortDuPerimetre(tx, employeeId, direction.id)) {
      problem(
        422,
        'org.manager_outside_unit',
        'Le responsable doit faire partie de la direction de l’unité',
        `Choisissez le responsable parmi les agents de « ${direction.nom} », ou affectez d’abord cette personne à cette direction, sans mutation programmée ailleurs.`,
      );
    }
  }

  /** Les personnes actuellement affectées à l'unité (annuaire interne). */
  /**
   * Les membres d'une unité : ceux que son effectif compte, tout son
   * périmètre. Qui travaille dans une sous-unité la nomme.
   */
  async members(user: SessionUser, id: string): Promise<OrgUnitMember[]> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await this.requireUnit(tx, id, 'org.unit_not_found');
      const { rows } = await tx.execute<{
        employee_id: string;
        employee_number: string;
        given_name: string;
        family_name: string;
        position_title: string | null;
        unite: string | null;
      }>(sql`
        ${perimetre(id)}
        SELECT DISTINCT ON (p.family_name, p.given_name, e.id)
               e.id AS employee_id, e.employee_number, p.given_name, p.family_name,
               a.position_title,
               CASE WHEN a.org_unit_id = ${id} THEN NULL ELSE o.name END AS unite
          FROM assignments a
          JOIN employees e ON e.id = a.employee_id AND e.status = 'active'
          JOIN persons p ON p.id = e.person_id
          JOIN org_units o ON o.id = a.org_unit_id
         WHERE a.org_unit_id IN (SELECT id FROM perimetre)
           AND a.validity @> CURRENT_DATE
         ORDER BY p.family_name, p.given_name, e.id`);
      return rows.map((r) => ({
        employeeId: r.employee_id,
        employeeNumber: r.employee_number,
        givenName: r.given_name,
        familyName: r.family_name,
        positionTitle: r.position_title,
        unite: r.unite,
      }));
    });
  }

  /**
   * Qui peut diriger cette unité : exactement l'ensemble qu'accepte
   * `assertManagerEligible`, le formulaire ne doit pas proposer ce que le
   * serveur refusera. Actifs, hors stage, affectés dans la direction de
   * l'unité, sans mutation programmée ailleurs, et qui ne dirigent pas déjà
   * une autre unité : le directeur ne dirige pas aussi un département.
   */
  async eligibleManagers(user: SessionUser, id: string): Promise<OrgUnitMember[]> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await this.requireUnit(tx, id, 'org.unit_not_found');
      const direction = await this.directionDuChoix(tx, id);
      const rows = await tx.execute<{
        employee_id: string;
        employee_number: string;
        given_name: string;
        family_name: string;
        position_title: string | null;
        depuis: string;
      }>(sql`
        ${perimetre(direction.id)}
        SELECT e.id AS employee_id, e.employee_number, p.given_name, p.family_name,
               a.position_title, lower(a.validity)::text AS depuis
        FROM assignments a
        JOIN employees e ON e.id = a.employee_id
        JOIN persons p ON p.id = e.person_id
        WHERE a.org_unit_id IN (SELECT id FROM perimetre)
          AND a.validity @> CURRENT_DATE
          AND e.status = 'active'
          AND NOT ${contratEchu(sql`e.id`)}
          AND NOT ${enStage(sql`e.id`)}
          AND NOT EXISTS (
            SELECT 1 FROM assignments ai
             WHERE ai.employee_id = e.id
               AND (upper_inf(ai.validity) OR upper(ai.validity) > CURRENT_DATE)
               AND (ai.org_unit_id IS NULL OR ai.org_unit_id NOT IN (SELECT id FROM perimetre)))
          AND NOT EXISTS (
            SELECT 1 FROM org_units h
             WHERE h.manager_employee_id = e.id AND h.deleted_at IS NULL AND h.id <> ${id})
        ORDER BY p.family_name, p.given_name`);
      return rows.rows.map((r) => ({
        employeeId: r.employee_id,
        employeeNumber: r.employee_number,
        givenName: r.given_name,
        familyName: r.family_name,
        positionTitle: r.position_title,
        depuis: r.depuis,
      }));
    });
  }

  private async requireUnit(tx: Tx, id: string, code: string) {
    const [unit] = await tx
      .select({ id: t.orgUnits.id })
      .from(t.orgUnits)
      .where(and(eq(t.orgUnits.id, id), isNull(t.orgUnits.deletedAt)))
      .limit(1);
    if (!unit) {
      problem(code === 'org.parent_not_found' ? 422 : 404, code, 'Unité introuvable');
    }
    return unit;
  }
}
