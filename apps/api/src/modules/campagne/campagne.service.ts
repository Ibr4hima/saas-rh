import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import {
  ancienneteEnLettres,
  autoEvaluationSchema,
  autoEvaluationRelue,
  autoEvaluationTransmise,
  autoEvaluationVide,
  avecSonArrondi,
  ceQuiManqueALAutoEvaluation,
  ceQuiManqueAuxObjectifsANoter,
  ceQuiManqueALaValidation,
  ceQuiManqueALaPartieReservee,
  ceQuiManqueALaTransmission,
  ceQuiManqueAuxObjectifs,
  commentairesDeLAgentSchema,
  commentairesDeLAgentVides,
  commentairesValides,
  competencesDe,
  dateEnLettres,
  evaluationDuN1Schema,
  evaluationDuN1Vide,
  formationDuCatalogue,
  intituleComparable,
  intituleDeLEvaluationDuDirecteur,
  reponsesAuDirecteurSchema,
  noteDeLAgent,
  noteObtenue,
  nomDeFamille,
  nomDeLAutoEvaluation,
  nomDeLaFiche,
  objectifAVenirEnBaseSchema,
  objectifEvalueSchema,
  objectifsEcrits,
  partieReserveeSchema,
  partieReserveeVide,
  personnelDeLaFiche,
  litLesEvaluations,
  sansLignesVides,
  type AccueilDeLaCampagne,
  type AdministrationDeLaCampagne,
  type CampagneReinitialisee,
  type AvancementDeLaFiche,
  type AgentACommenter,
  type AgentAObjectifs,
  type AgentDeLaCampagne,
  type AgentDeLEquipe,
  type AutoDeLAgent,
  type AutoEvaluation,
  type CleDeCompetence,
  type CommentairesDeLAgent,
  type CommentairesDuN2,
  type CopieFinale,
  type DatesDeLaCampagne,
  type DirecteurAEvaluer,
  type DirecteurPercu,
  type DatesDesObjectifs,
  type EcritureDeLEvaluation,
  type EtapeDeLaFiche,
  type AvantLaCorrection,
  type FaitsDuParcours,
  type FicheDeLaSynthese,
  type FormationSouhaitee,
  type EvaluateurDeLAgent,
  type PlacementSousLeN1,
  type EtatDeLaTransmission,
  type EtatDeLEvaluation,
  type EtatDeMonEvaluation,
  type EtatDesCommentaires,
  type EtatDesObjectifs,
  type EvaluateurDuSuivi,
  type EvaluationDeLAgent,
  type EvaluationDuN1,
  type EvaluationRecue,
  type FicheComplete,
  type FicheAuDossier,
  type Gender,
  type FichePassee,
  type FichePourLaDCH,
  type FichePourLeN2,
  type MonAutoEvaluation,
  type MonEvaluation,
  type Niveau,
  type ObjectifDeLAnneeAVenir,
  type ObjectifEvalue,
  type ObjectifsDeLAccueil,
  type ObjectifsDeLAgent,
  type PartieReservee,
  type PeriodeDeLaCampagne,
  type ReponsesAuDirecteur,
  type BrouillonDuDirecteur,
  type NiveauxDuDirecteur,
  type PeriodeDesObjectifs,
  type PersonneDeLaCampagne,
  type PersonneDesignee,
  type PersonnelDeLaFiche,
  type PhaseDeLaCampagne,
  type PhaseDesObjectifs,
  type ImportDesObjectifs,
  type SessionUser,
  type SuiviDeLaDCH,
  type SyntheseDesEvaluations,
  type TransmissionDeLEvaluation,
} from '@teranga/contracts';
import { v7 as uuidv7 } from 'uuid';
import { EncryptionService } from '../../common/encryption.service';
import { problem } from '../../common/problem';
import { loadEnv } from '../../config/env';
import { TenantDb, type Tx } from '../../db/tenant-db';
import {
  ficheDEntretienPdf,
  ficheDeLAgentPdf,
  type DonneesDeLaFiche,
} from '../entretiens/fiche-pdf';
import { directeurDeLaDirection, personneEvaluee } from './directeur';
import { dansLaCampagne, evaluable, nonEvalue } from './evaluable';
import {
  enregistrerMonBrouillon,
  envoyerLaReponse,
  lireLesComptes,
  maReponse,
} from './reponses-anonymes';
import { avancementDeLaFiche, ficheCommencee, REMISE_A_ZERO } from './remise-a-zero';
import { EVALUATEUR } from './evaluateur';
import { classeurDeLaSynthese } from './classeur-de-la-synthese';
import { importerLesObjectifsDans, lireLeClasseurDesObjectifs } from './import-des-objectifs';
import { identiteFigeeSchema, type IdentiteFigee } from './identite-figee';
import {
  lireLePlan,
  placementPrevu,
  placementSousLeN1,
  placerSousLeN1,
  uniteDuPlan,
} from './organigramme';
import { unitesDe } from './unites';
import {
  brouillonModifieAilleurs,
  saisieModifieeAilleurs,
  siLaVersion,
  versionSql,
  VERSION_SANS_FICHE,
  type SaisieVersionnee,
} from './versions';
import {
  annoncerALaDCH,
  annoncerLaCopieFinale,
  annoncerLEtape,
  retirerLesAnnonces,
} from './courriels';
import { ExpediteurCourriels } from '../courriels/expediteur';
import { directionDuPersonnel } from '../acces/dch';
import { directionDeLUnite, SOMMET } from '../people/chaine';
import {
  dossierDeLaFiche,
  ecrireLArchive,
  nomDuFichier,
  racineDeLArchive,
  type FicheDeLArchive,
  type SortieDeLArchive,
  type Sommet,
} from './archive-des-fiches';

/* ────────────────────────────────────────────────────────────────
   La campagne d'évaluation annuelle (ADR-0211, ADR-0215).

   À l'accueil, la personne connectée lit sa fiche, comme celle de son
   dossier, l'état de son auto-évaluation, et les agents qu'évalue cette
   personne, avec l'état de chaque auto-évaluation. L'évaluateur d'un agent :
   le choix de l'administration pour la campagne, sinon le N+1 dans
   l'organigramme. Ce choix ne touche pas à l'organigramme.

   L'auto-évaluation s'écrit sur sa propre fiche seulement, pendant sa
   période, et se garde en brouillon jusqu'à sa transmission au N+1 : elle
   ne change plus ensuite. Le N+1 la lit une fois transmise, jamais avant.

   L'évaluation du N+1 s'écrit ensuite, par l'évaluateur de l'agent et par
   personne d'autre, pendant la période de l'année, en brouillon, avec la
   partie réservée à la hiérarchie, que l'agent ne lit jamais (ADR-0216,
   ADR-0422). Complète, partie réservée comprise, elle part à l'agent pour
   signature : la transmission vaut la signature du N+1.

   L'agent lit l'évaluation transmise, puis la valide : elle ne change
   plus (ADR-0217). Le renvoi au N+1 n'existe plus (ADR-0267).

   Validée de l'agent et du N+1, la fiche avance d'elle-même (ADR-0417) :
   au N+2, l'évaluateur du N+1, quand le N+1 l'a choisi en la transmettant
   pour signature, sinon à la DCH. Le N+2 de ce jour-là la reçoit, même si
   l'organigramme change ensuite (ADR-0289) ; il la lit en entier, partie
   réservée comprise, la commente s'il le souhaite et la transmet à la DCH.
   Un N+2 qui tarde ne bloque rien : le N+1 reprend la fiche, pour de bon,
   et elle part à la DCH ; le N+2 en garde la copie finale. Transmise à la
   DCH, la fiche ne change plus, ni d'évaluateur. La DCH, avec
   l'habilitation « Tableau de bord », suit toutes les fiches de l'année et
   lit en entier celles qui lui sont transmises, avec leur PDF (ADR-0221),
   sauf la sienne (ADR-0289).

   Chaque écriture revérifie ses conditions sous le verrou de la ligne :
   deux gestes qui se croisent ne passent pas tous les deux, et le second
   reçoit le même refus que s'il était arrivé après (ADR-0289).

   Les objectifs ont leur propre campagne, en début d'année, après la fin
   de l'évaluation (ADR-0274) : le N+1 de l'organigramme écrit ceux de
   chaque agent de son équipe, en brouillon, puis les transmet à l'agent.
   Transmis, ils deviennent les objectifs de sa fiche de l'année, ceux
   qu'appréciera l'évaluation de fin d'année. Avant l'ouverture de leur
   période, rien ne les annonce.
   ──────────────────────────────────────────────────────────────── */

/**
 * L'état d'une auto-évaluation : transmise, commencée, ou encore à faire ;
 * rendue par une correction des objectifs, à compléter (ADR-0441).
 */
const autoDe = (commencee: boolean, transmiseLe: string | null, rendue = false): AutoDeLAgent => ({
  etat: transmiseLe ? 'transmise' : commencee ? 'en_cours' : 'a_faire',
  transmiseLe,
  aCompleter: rendue && !transmiseLe,
});

@Injectable()
export class CampagneService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(ExpediteurCourriels) private readonly expediteur?: ExpediteurCourriels,
    // Les réponses à l'évaluation des capacités managériales s'y chiffrent,
    // et chaque agent y prend son empreinte (ADR-0328, ADR-0344).
    @Inject(EncryptionService) private readonly chiffrement = new EncryptionService(),
  ) {}

  /** Ce que l'accueil montre à la personne connectée. */
  async accueil(user: SessionUser): Promise<AccueilDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const annee = await anneeDeLaCampagne(tx);
      const { periode, phase } = await periodeDe(tx, annee);
      const moi = await employeDuCompte(tx, user.userId);
      const dch = litLesEvaluations(user) ? await suiviEnBref(tx, annee) : null;
      if (!moi) {
        return {
          annee,
          periode,
          phase,
          moi: null,
          equipe: [],
          monEvaluation: null,
          aCommenter: [],
          copiesFinales: [],
          dch,
          administration: user.role === 'admin',
          objectifs: await objectifsDeLAccueil(tx, null),
          mesFichesPassees: [],
        };
      }
      const fiche = await ficheDe(tx, moi, annee);
      const annuelle = fiche.auto ? await ficheDeLAnnee(tx, moi, annee) : null;
      return {
        annee,
        periode,
        phase,
        moi: fiche,
        equipe: await equipeDe(tx, moi, annee),
        monEvaluation: annuelle ? evaluationRecue(annuelle) : null,
        aCommenter: await aCommenterDe(tx, moi, annee),
        copiesFinales: await copiesFinalesDe(tx, moi, annee),
        dch,
        administration: user.role === 'admin',
        objectifs: await objectifsDeLAccueil(tx, moi),
        mesFichesPassees: await fichesPasseesDe(tx, moi, annee),
      };
    });
  }

  /**
   * Un agent de l'équipe, ouvert par son évaluateur depuis sa carte. Hors de
   * l'équipe de la personne connectée, l'agent reste introuvable : la
   * réponse ne dit pas si ce dossier existe.
   */
  async agentDeLEquipe(user: SessionUser, employeeId: string): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      agentDans(tx, user, employeeId),
    );
  }

  /** Le brouillon de l'évaluation d'un agent de son équipe, gardé tel qu'il est. */
  async enregistrerEvaluation(
    user: SessionUser,
    employeeId: string,
    ecriture: EcritureDeLEvaluation,
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireEvaluation(tx, user, employeeId, ecriture, false, false, attendue);
      return agentDans(tx, user, employeeId);
    });
  }

  /**
   * L'évaluation, complète, transmise à l'agent pour signature, avec la
   * partie réservée, complète elle aussi : ni l'une ni l'autre ne changent
   * plus, et la transmission vaut la signature du N+1 (ADR-0422).
   * Incomplète, elle reste en brouillon et la réponse dit ce qui manque.
   * Avec `envoyerAuN2`, la fiche part au N+2 une fois validée de l'agent,
   * pas avant ; sinon, à la DCH (ADR-0417).
   */
  async transmettreEvaluation(
    user: SessionUser,
    employeeId: string,
    ecriture: TransmissionDeLEvaluation,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const envoyerAuN2 = ecriture.envoyerAuN2 ?? false;
      const ficheId = await ecrireEvaluation(
        tx,
        user,
        employeeId,
        ecriture,
        true,
        envoyerAuN2,
        attendue,
      );
      // L'agent valide (ADR-0299) ; le N+2 l'apprendra à l'arrivée de la
      // fiche, une fois validée de l'agent (ADR-0417, ADR-0422).
      await annoncerLEtape(tx, this.expediteur, user.tenantId, 'evaluation_a_valider', ficheId);
      return agentDans(tx, user, employeeId);
    });
  }

  /**
   * La partie réservée d'une évaluation transmise pour signature avant
   * l'ADR-0422, sans elle : écrite par le N+1 hors de la présence de
   * l'agent, gardée telle qu'elle est, à chaque modification (ADR-0356),
   * jusqu'à sa validation. Depuis, elle s'écrit avec l'évaluation.
   */
  async enregistrerPartieReservee(
    user: SessionUser,
    employeeId: string,
    reservee: PartieReservee,
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrirePartieReservee(tx, user, employeeId, reservee, attendue);
      return agentDans(tx, user, employeeId);
    });
  }

  /**
   * Le N+1 valide la partie réservée d'une fiche transmise avant l'ADR-0422,
   * complète, telle que la page l'affiche : sa signature de la fiche, avant
   * ou après celle de l'agent. Elle ne change plus ; validée des deux, la
   * fiche part au N+2 ou à la DCH (ADR-0417). Depuis l'ADR-0422, la
   * transmission pour signature la valide.
   */
  async validerPartieReservee(
    user: SessionUser,
    employeeId: string,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const { annee } = await validerPartieReserveeDans(tx, user, employeeId, attendue);
      await faireAvancer(tx, this.expediteur, user, employeeId, annee);
      return agentDans(tx, user, employeeId);
    });
  }

  /**
   * La fiche d'un agent dont la personne connectée est le N+2 : à commenter,
   * une fois arrivée chez le N+2, puis sa copie finale (ADR-0218, ADR-0417).
   */
  async ficheDuN2(user: SessionUser, employeeId: string): Promise<FichePourLeN2> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      ficheDuN2Dans(tx, user, employeeId),
    );
  }

  /** Le brouillon des commentaires du N+2, gardé tel qu'il est. */
  async enregistrerCommentaires(
    user: SessionUser,
    employeeId: string,
    commentaires: string,
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<FichePourLeN2> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireCommentaires(tx, user, employeeId, commentaires, false, attendue);
      return ficheDuN2Dans(tx, user, employeeId);
    });
  }

  /**
   * Le N+2 transmet la fiche à la DCH, avec ses commentaires ou sans un mot :
   * elle ne change plus, et le N+1 l'apprend (ADR-0417).
   */
  async transmettreCommentaires(
    user: SessionUser,
    employeeId: string,
    commentaires: string,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<FichePourLeN2> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const ficheId = await ecrireCommentaires(tx, user, employeeId, commentaires, true, attendue);
      await annoncerLEtape(tx, this.expediteur, user.tenantId, 'commentaires_du_n2', ficheId);
      return ficheDuN2Dans(tx, user, employeeId);
    });
  }

  /**
   * Le N+1 reprend la fiche au N+2 qui ne l'a pas encore transmise, ou
   * renonce à la lui envoyer : c'est définitif. Validée de l'agent et du
   * N+1, elle part aussitôt à la DCH ; sinon, dès qu'elle l'est (ADR-0417).
   */
  async reprendreAuN2(user: SessionUser, employeeId: string): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const { annee } = await reprendreAuN2Dans(tx, user, employeeId);
      await faireAvancer(tx, this.expediteur, user, employeeId, annee);
      return agentDans(tx, user, employeeId);
    });
  }

  /**
   * Le N+1 envoie au N+2 la fiche transmise pour signature sans cet envoi
   * (ADR-0448), comme s'il l'avait coché : pas encore validée de l'agent,
   * elle partira chez le N+2 à la validation ; déjà partie à la DCH, elle en
   * revient et arrive aussitôt chez lui, qui la transmettra à son tour.
   */
  async envoyerAuN2(user: SessionUser, employeeId: string): Promise<EvaluationDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const { annee } = await envoyerAuN2Dans(tx, user, employeeId);
      await faireAvancer(tx, this.expediteur, user, employeeId, annee);
      return agentDans(tx, user, employeeId);
    });
  }

  /** Le suivi de la DCH : chaque agent à évaluer cette année, et où en est sa fiche. */
  async suiviDeLaDCH(user: SessionUser): Promise<SuiviDeLaDCH> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      suiviDans(tx, user),
    );
  }

  /**
   * La synthèse des évaluations de l'année, pour la personne qui dirige la
   * DCH (ADR-0332) : les fiches transmises à la DCH, la note que l'agent
   * s'est donnée face à celle du N+1, et ce que les agents pensent de la
   * personne qui dirige leur direction (ADR-0344), dès la première réponse
   * (ADR-0349).
   */
  async syntheseDesEvaluations(user: SessionUser): Promise<SyntheseDesEvaluations> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      syntheseDans(tx, this.chiffrement, user),
    );
  }

  /**
   * La synthèse en classeur Excel (ADR-0386), pour la personne qui dirige
   * la DCH : les mêmes fiches et les mêmes comptes, en tableaux.
   */
  async classeurDeLaSynthese(user: SessionUser): Promise<{ filename: string; xlsx: Buffer }> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) =>
      classeurDeLaSynthese(tx, await syntheseDans(tx, this.chiffrement, user)),
    );
  }

  /**
   * L'archive des fiches transmises à la DCH (ADR-0419) : celles de l'année
   * de la campagne, en PDF complet, rangées par direction et par projet
   * rattaché à la Direction générale. Les droits de la lecture d'une fiche :
   * qui tient le tableau de bord, sans sa propre fiche, sauf la personne qui
   * dirige la DCH (ADR-0311). Les fiches se lisent d'abord, en une
   * transaction ; les PDF se dessinent ensuite, hors de la base, un à un.
   */
  async archiveDesFiches(user: SessionUser): Promise<ArchiveDesFiches> {
    const { annee, fiches } = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      (tx) => fichesDeLArchiveDans(tx, user),
    );
    return {
      nom: `${racineDeLArchive(annee)}.zip`,
      fiches: fiches.length,
      ecrire: (sortie) => ecrireLArchive(annee, fiches, ficheDEntretienPdf, sortie),
    };
  }

  /**
   * La fiche d'un agent, transmise à la DCH, en entier : celle de l'année
   * de la campagne, ou d'une autre année, depuis son dossier (ADR-0313).
   */
  async ficheDeLaDCH(
    user: SessionUser,
    employeeId: string,
    annee?: number,
  ): Promise<FichePourLaDCH> {
    const { fiche } = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      (tx) => ficheDeLaDCHDans(tx, user, employeeId, annee),
    );
    return fiche;
  }

  /**
   * La fiche complète d'un agent de son équipe, en PDF, partie réservée
   * comprise, dès que l'évaluation est transmise à l'agent (ADR-0279).
   */
  async pdfDeLEquipe(
    user: SessionUser,
    employeeId: string,
  ): Promise<{ filename: string; pdf: Buffer }> {
    const d = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      async (tx) => {
        const { annee } = await monAgent(tx, user, employeeId);
        const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
        if (!annuelle.evaluationTransmiseLe) {
          problem(
            409,
            'campagne.evaluation_non_transmise',
            'L’évaluation n’est pas encore transmise à l’agent',
          );
        }
        return pdfCompletDe(tx, employeeId, annee, annuelle);
      },
    );
    return {
      filename: nomDeLaFiche(d.annee, d.agent.matricule, true),
      pdf: await ficheDEntretienPdf(d),
    };
  }

  /**
   * La fiche complète d'un agent dont la personne connectée est le N+2, en
   * PDF, dès son arrivée chez le N+2, et même reprise ; puis sa copie
   * finale, une fois transmise à la DCH (ADR-0279, ADR-0417).
   */
  async pdfDuN2(user: SessionUser, employeeId: string): Promise<{ filename: string; pdf: Buffer }> {
    const d = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      async (tx) => {
        const { annee } = await monN2(tx, user, employeeId);
        const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
        if (!annuelle.envoyeeAuN2Le && !annuelle.transmiseALaDCHLe) {
          problem(409, 'campagne.fiche_non_envoyee', 'La fiche ne vous a pas été envoyée');
        }
        return pdfCompletDe(tx, employeeId, annee, annuelle);
      },
    );
    return {
      filename: nomDeLaFiche(d.annee, d.agent.matricule, true),
      pdf: await ficheDEntretienPdf(d),
    };
  }

  /** Le PDF de la fiche transmise : la version complète, pour le dossier de l'agent. */
  async pdfDeLaDCH(
    user: SessionUser,
    employeeId: string,
    annee?: number,
  ): Promise<{ filename: string; pdf: Buffer }> {
    const lue = await this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      ficheDeLaDCHDans(tx, user, employeeId, annee),
    );
    return {
      filename: nomDeLaFiche(lue.fiche.annee, lue.fiche.agent.matricule, true),
      pdf: await ficheDEntretienPdf(donneesDuPdf(lue)),
    };
  }

  /**
   * Les fiches d'un agent transmises à la DCH, toutes les années, la plus
   * récente d'abord : ses évaluations annuelles, à son dossier (ADR-0313).
   * Les règles du suivi : qui pilote, et pas sa propre fiche, sauf la
   * personne qui dirige la DCH (ADR-0311).
   */
  async fichesAuDossier(user: SessionUser, employeeId: string): Promise<FicheAuDossier[]> {
    reserveALaDCH(user);
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const moi = await employeDuCompte(tx, user.userId);
      if ((await saPropreFiche(tx, user.userId, employeeId)) && !(await dirigeLaDCH(tx, moi))) {
        return [];
      }
      const { rows } = await tx.execute<{ annee: number; transmise_le: string; reservee: unknown }>(
        sql`
          SELECT f.annee, f.transmise_dch_le::date::text AS transmise_le, f.reservee
            FROM fiches_entretien f
           WHERE f.employee_id = ${employeeId} AND f.transmise_dch_le IS NOT NULL
           ORDER BY f.annee DESC`,
      );
      return rows.map((r) => {
        const lue = r.reservee ? partieReserveeSchema.partial().safeParse(r.reservee) : null;
        const reservee = lue?.success ? lue.data : {};
        return {
          annee: r.annee,
          transmiseLe: r.transmise_le,
          comprehension: reservee.comprehension ?? null,
          tenue: reservee.tenue ?? null,
        };
      });
    });
  }

  /** L'administration de la campagne : les dates, et qui évalue qui (ADR-0222). */
  async administration(user: SessionUser): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      administrationDans(tx, user),
    );
  }

  /**
   * Les objectifs de l'année importés d'un classeur de la DCH (ADR-0389) :
   * l'aperçu de chaque ligne, ou l'import. Une fois la campagne terminée,
   * les fiches sont verrouillées (ADR-0273) : il n'y a plus rien à importer.
   */
  async importerLesObjectifs(
    user: SessionUser,
    fichier: Buffer,
    appliquer: boolean,
    /** Les corrections décochées, par ligne du classeur (ADR-0441). */
    separes: ReadonlyMap<number, ReadonlySet<number>> = new Map(),
  ): Promise<ImportDesObjectifs> {
    reserveALAdministration(user);
    // Le classeur se lit d'abord, hors de la base (ADR-0391).
    const feuille = lireLeClasseurDesObjectifs(fichier);
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const annee = await anneeDeLaCampagne(tx);
      await ficheNonVerrouillee(tx, annee);
      return importerLesObjectifsDans(
        tx,
        {
          tenantId: user.tenantId,
          annee,
          soi: await dossiersDuCompte(tx, user.userId),
          separes,
          expediteur: this.expediteur,
        },
        feuille,
        appliquer,
      );
    });
  }

  /** Les dates de l'évaluation de l'année. */
  async fixerLesDates(
    user: SessionUser,
    dates: DatesDeLaCampagne,
  ): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await fixerLesDatesDans(tx, user, dates);
      return administrationDans(tx, user);
    });
  }

  /** Les dates de la fixation des objectifs de l'année suivante (ADR-0274). */
  async fixerLesDatesDesObjectifs(
    user: SessionUser,
    dates: DatesDesObjectifs,
  ): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await fixerLesDatesDesObjectifsDans(tx, user, dates);
      return administrationDans(tx, user);
    });
  }

  /**
   * L'évaluateur d'un agent pour la campagne ; `null` : le N+1 de
   * l'organigramme. Avec `definirCommeN1`, l'évaluateur devient aussi son N+1,
   * et l'agent passe dans son unité (ADR-0310).
   */
  async choisirLEvaluateur(
    user: SessionUser,
    employeeId: string,
    evaluateurId: string | null,
    definirCommeN1 = false,
  ): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await choisirLEvaluateurDans(tx, user, employeeId, evaluateurId, definirCommeN1);
      return administrationDans(tx, user);
    });
  }

  /**
   * Ce que « Définir comme N+1 » ferait de l'unité de l'agent sous ce N+1
   * (ADR-0364) : l'unité rejointe, ou la raison de garder la sienne. Rien ne
   * s'écrit.
   */
  async placementSousLeN1(
    user: SessionUser,
    employeeId: string,
    n1Id: string,
  ): Promise<PlacementSousLeN1> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      reserveALAdministration(user);
      return placementPrevu(tx, employeeId, n1Id);
    });
  }

  /**
   * La fiche de l'année d'un agent, remise à zéro par l'administration
   * (ADR-0271) : ce que la campagne y a écrit s'efface, les objectifs et
   * l'évaluateur choisi restent. Une fiche déjà vierge ne change pas.
   */
  async remettreAZero(user: SessionUser, employeeId: string): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await remettreAZeroDans(tx, user, employeeId);
      return administrationDans(tx, user);
    });
  }

  /**
   * Toute la campagne de l'année réinitialisée par l'administration
   * (ADR-0455) : chaque fiche commencée repart de zéro, comme avec la
   * commande pnpm campagne:reinitialiser (ADR-0270). `annee` : l'année que
   * la page affiche.
   */
  async reinitialiserLaCampagne(user: SessionUser, annee: number): Promise<CampagneReinitialisee> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const fiches = await reinitialiserLaCampagneDans(tx, user, annee);
      return { administration: await administrationDans(tx, user), fiches };
    });
  }

  /**
   * Un agent coché ou décoché dans « Qui évalue qui » (ADR-0365) : décochée,
   * la personne ne participe pas à l'évaluation de l'année.
   */
  async fixerLaParticipation(
    user: SessionUser,
    employeeId: string,
    evalue: boolean,
  ): Promise<AdministrationDeLaCampagne> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await fixerLaParticipationDans(tx, user, employeeId, evalue);
      return administrationDans(tx, user);
    });
  }

  /** Son évaluation par le N+1, pour la lire, puis la valider (ADR-0217). */
  async monEvaluation(user: SessionUser): Promise<MonEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      monEvaluationDans(tx, user),
    );
  }

  /** Le brouillon de ses commentaires, avant la validation (ADR-0294). */
  async enregistrerMesCommentaires(
    user: SessionUser,
    commentaires: CommentairesDeLAgent,
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<MonEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireMesCommentaires(tx, user, commentaires, false, attendue);
      return monEvaluationDans(tx, user);
    });
  }

  /**
   * L'agent valide son évaluation, avec sa réponse sur les commentaires :
   * elle ne change plus. Validée aussi du N+1, la fiche part au N+2 ou à la
   * DCH, et le N+1 l'apprend (ADR-0417).
   */
  async validerMonEvaluation(
    user: SessionUser,
    commentaires: CommentairesDeLAgent,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<MonEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const { ficheId, employeeId, annee } = await validerMonEvaluationDans(
        tx,
        user,
        commentaires,
        attendue,
      );
      // La fiche avance d'abord : le courriel du N+1 dit où elle est partie.
      await faireAvancer(tx, this.expediteur, user, employeeId, annee);
      await annoncerLEtape(tx, this.expediteur, user.tenantId, 'evaluation_validee', ficheId);
      return monEvaluationDans(tx, user);
    });
  }

  /**
   * Son évaluation, en PDF : la version de l'agent, sans la partie réservée
   * à la hiérarchie ni les commentaires du N+2, qui en font partie
   * (ADR-0268). Celle de l'année, une fois validée (ADR-0269) ; celle d'une
   * année passée, une fois transmise à la DCH (ADR-0317).
   */
  async pdfDeMonEvaluation(
    user: SessionUser,
    anneeVoulue?: number,
  ): Promise<{ filename: string; pdf: Buffer }> {
    const d = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      async (tx): Promise<DonneesDeLaFiche> => {
        const courante = await anneeDeLaCampagne(tx);
        const annee = anneeVoulue ?? courante;
        const { id, annuelle } =
          annee === courante
            ? await maFicheValidee(tx, user, annee)
            : await maFichePassee(tx, user, annee);
        const { agent, posteDepuis, aujourdhui } = await identiteDeLaFiche(tx, id, annee, annuelle);
        const n1 = annuelle.signataireN1 ?? agent.evaluateur;
        return {
          annee,
          personnel: personnelDeLaFiche(agent.personnel),
          encadreUneEquipe: await encadreUneEquipeDe(tx, id, annee, annuelle),
          agent: agentDuPdf(agent, posteDepuis, aujourdhui),
          n1: n1 ? { prenom: n1.prenom, nom: n1.nom, fonction: n1.poste } : null,
          dateDeLEntretien: annuelle.evaluation.dateDeLEntretien,
          objectifs: annuelle.objectifs,
          auto: annuelle.auto ?? autoEvaluationVide(),
          evaluation: annuelle.evaluation,
          reservee: null,
          validations: { n1: signatureDuN1(annuelle), agent: annuelle.valideeLe },
          commentairesDeLAgent: annuelle.commentairesAgent,
          n2: null,
        };
      },
    );
    return { filename: nomDeLaFiche(d.annee, d.agent.matricule), pdf: await ficheDEntretienPdf(d) };
  }

  /** Son auto-évaluation, pour son formulaire. */
  async monAuto(user: SessionUser): Promise<MonAutoEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      monAutoDans(tx, this.chiffrement, user),
    );
  }

  /** Le brouillon de son auto-évaluation, gardé tel qu'il est. */
  async enregistrerMonAuto(
    user: SessionUser,
    auto: AutoEvaluation,
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<MonAutoEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireMonAuto(tx, this.chiffrement, user, auto, false, undefined, attendue);
      return monAutoDans(tx, this.chiffrement, user);
    });
  }

  /**
   * Son auto-évaluation transmise, en PDF : la partie de l'agent de sa
   * fiche (ADR-0241). L'agent la consulte en aperçu, puis l'enregistre au
   * besoin (ADR-0303). Avant la transmission, elle ne se montre pas en PDF :
   * « Valider » n'existe plus (ADR-0438).
   */
  async pdfDeMonAuto(user: SessionUser): Promise<{ filename: string; pdf: Buffer }> {
    const d = await this.db.withTenant(
      { tenantId: user.tenantId, userId: user.userId },
      async (tx) => {
        const annee = await anneeDeLaCampagne(tx);
        const { id, auto } = await monDossierEvalue(tx, user, annee);
        if (auto.etat !== 'transmise') {
          problem(409, 'campagne.auto_non_transmise', 'Votre auto-évaluation n’est pas transmise');
        }
        return partieDeLAgent(tx, id, annee);
      },
    );
    return {
      filename: nomDeLAutoEvaluation(d.annee, d.agent.matricule),
      pdf: await ficheDeLAgentPdf(d),
    };
  }

  /**
   * Son auto-évaluation, complète, transmise au N+1 : elle ne change plus.
   * Incomplète, elle reste en brouillon et la réponse dit ce qui manque.
   * L'évaluation de la personne qui dirige sa direction part avec elle, de
   * son côté (ADR-0344).
   */
  async transmettreMonAuto(
    user: SessionUser,
    auto: AutoEvaluation,
    /** Les niveaux de la dernière partie ; sans eux, ceux de son brouillon. */
    niveauxDuDirecteur?: NiveauxDuDirecteur,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
    /** Celle du brouillon de la dernière partie (ADR-0403) ; `null` : sans condition. */
    versionDuDirecteur: string | null = null,
  ): Promise<MonAutoEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      const ficheId = await ecrireMonAuto(
        tx,
        this.chiffrement,
        user,
        auto,
        true,
        niveauxDuDirecteur,
        attendue,
        versionDuDirecteur,
      );
      await annoncerLEtape(tx, this.expediteur, user.tenantId, 'auto_transmise', ficheId);
      return monAutoDans(tx, this.chiffrement, user);
    });
  }

  /**
   * Son auto-évaluation transmise, reprise pour la corriger avant de la
   * transmettre à nouveau (ADR-0296) : elle redevient un brouillon, que le
   * N+1 ne lit plus.
   */
  async reprendreMonAuto(user: SessionUser): Promise<MonAutoEvaluation> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await reprendreMonAutoDans(tx, user);
      return monAutoDans(tx, this.chiffrement, user);
    });
  }

  /**
   * Le brouillon de l'évaluation de la personne qui dirige sa direction, la
   * dernière partie de l'auto-évaluation (ADR-0344), au fil des choix. Il
   * part avec la transmission ; envoyé, il ne change plus.
   */
  async enregistrerMonDirecteur(
    user: SessionUser,
    brouillon: BrouillonDuDirecteur,
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<DirecteurAEvaluer> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      enregistrerMonDirecteurDans(tx, this.chiffrement, user, brouillon.niveaux, attendue),
    );
  }

  /**
   * Les objectifs d'un agent de son équipe dans l'organigramme, pour son
   * N+1, une fois leur fixation ouverte (ADR-0274).
   */
  async objectifsDeLAgent(user: SessionUser, employeeId: string): Promise<ObjectifsDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, (tx) =>
      objectifsDeLAgentDans(tx, user, employeeId),
    );
  }

  /** Le brouillon des objectifs d'un agent, gardé tel qu'il est. */
  async enregistrerLesObjectifs(
    user: SessionUser,
    employeeId: string,
    objectifs: ObjectifDeLAnneeAVenir[],
    /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<ObjectifsDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireLesObjectifs(tx, user, employeeId, objectifs, false, attendue);
      return objectifsDeLAgentDans(tx, user, employeeId);
    });
  }

  /**
   * Les objectifs d'un agent, complets, transmis à l'agent : ils ne changent
   * plus. Incomplets, ils restent en brouillon et la réponse dit ce qui manque.
   */
  async transmettreLesObjectifs(
    user: SessionUser,
    employeeId: string,
    objectifs: ObjectifDeLAnneeAVenir[],
    /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
    attendue: string | null = null,
  ): Promise<ObjectifsDeLAgent> {
    return this.db.withTenant({ tenantId: user.tenantId, userId: user.userId }, async (tx) => {
      await ecrireLesObjectifs(tx, user, employeeId, objectifs, true, attendue);
      return objectifsDeLAgentDans(tx, user, employeeId);
    });
  }
}

/** L'évaluation du N+1 s'écrit du début à la fin de la période de l'année. */
const evaluationOuverte = (phase: PhaseDeLaCampagne) =>
  phase === 'auto_evaluation' || phase === 'evaluation';

/**
 * Après la date de fin de la période, la campagne d'évaluation est terminée
 * et la fiche verrouillée : plus personne ne la modifie (ADR-0273).
 */
const evaluationTerminee = (phase: PhaseDeLaCampagne) => phase === 'terminee';

/** Tout geste sur la fiche, refusé une fois la campagne d'évaluation terminée (ADR-0273). */
async function ficheNonVerrouillee(tx: Tx, annee: number): Promise<void> {
  const { phase } = await periodeDe(tx, annee);
  if (evaluationTerminee(phase)) {
    problem(
      409,
      'campagne.evaluation_terminee',
      'La campagne d’évaluation est terminée',
      'La fiche ne change plus.',
    );
  }
}

/** Un agent de l'équipe de la personne connectée ; hors de son équipe, introuvable. */
async function agentDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<EvaluationDeLAgent> {
  const annee = await anneeDeLaCampagne(tx);
  const moi = await employeDuCompte(tx, user.userId);
  if (!moi || !(await dansLEquipe(tx, employeeId, moi, annee))) {
    problem(404, 'campagne.agent_hors_equipe', 'Agent introuvable dans votre équipe');
  }
  const { periode, phase } = await periodeDe(tx, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  const agent = await agentDeLaFiche(tx, employeeId, annee, annuelle);
  const autoTransmise = agent.auto?.etat === 'transmise';
  const etatDeLEvaluation = etatSurLaFiche(annuelle);
  return {
    annee,
    periode,
    phase,
    agent,
    objectifs: annuelle.objectifs,
    // Le brouillon reste à l'agent : le N+1 ne lit que la version transmise.
    autoEvaluation: autoTransmise ? annuelle.auto : null,
    premiereTransmissionDeLAuto: annuelle.premiereTransmissionDeLAuto,
    evaluation: annuelle.evaluation ?? evaluationDuN1Vide(),
    encadreUneEquipe: await encadreUneEquipeDe(tx, employeeId, annee, annuelle),
    reservee: annuelle.reservee ?? partieReserveeVide(),
    commentairesDeLAgent: commentairesValidesDe(annuelle),
    etatDeLEvaluation,
    evaluationTransmiseLe: annuelle.evaluationTransmiseLe,
    valideeLe: annuelle.valideeLe,
    n2: await n2DeLaFiche(tx, employeeId, annee, annuelle),
    n2ApresSignature: annuelle.n2ApresSignature,
    reserveeValideeLe: annuelle.reserveeValideeLe,
    envoyeeAuN2Le: annuelle.envoyeeAuN2Le,
    // Sans envoi au N+2, la fiche n'a pas de commentaires du N+2 (ADR-0278).
    etatDesCommentaires: annuelle.n2ApresSignature ? etatDesCommentaires(annuelle) : null,
    // Le brouillon du N+2 reste au N+2 : le N+1 ne lit que ce qui est transmis.
    commentairesDuN2: annuelle.commentairesDuN2,
    repriseAuN2Le: annuelle.repriseAuN2Le,
    dch: etatDeLaTransmission(annuelle),
    transmiseALaDCHLe: annuelle.transmiseALaDCHLe,
    objectifsCorrigesLe: annuelle.objectifsCorrigesLe,
    modifiable:
      autoTransmise &&
      evaluationOuverte(phase) &&
      etatDeLEvaluation !== 'transmise' &&
      etatDeLEvaluation !== 'validee',
    reserveeModifiable: partieReserveeOuverte(annuelle, phase),
    version: annuelle.versions.evaluation,
  };
}

/**
 * La partie réservée s'écrit à part après la transmission pour signature
 * sur les seules fiches transmises avant l'ADR-0422, sans elle : hors de la
 * présence de l'agent, jusqu'à sa validation par le N+1 (ADR-0417), la
 * campagne en cours (ADR-0356). Commentée par le N+2 avant l'ADR-0417, elle
 * ne change plus non plus. Depuis l'ADR-0422, elle part avec l'évaluation,
 * validée : la transmission la ferme.
 */
const partieReserveeOuverte = (annuelle: FicheDeLAnnee, phase: PhaseDeLaCampagne) =>
  annuelle.evaluationTransmiseLe !== null &&
  annuelle.reserveeValideeLe === null &&
  annuelle.transmiseALaDCHLe === null &&
  annuelle.commentairesDuN2 === null &&
  !evaluationTerminee(phase);

/**
 * L'évaluation d'un agent de son équipe, encore à écrire : son
 * auto-évaluation transmise, la période ouverte, l'évaluation ni transmise
 * ni validée. Sinon, le refus qui dit pourquoi. L'écriture et la
 * transmission passent par là (ADR-0289) ; l'aperçu en PDF de « Valider »
 * n'existe plus (ADR-0445).
 */
async function evaluationEcrivable(tx: Tx, user: SessionUser, employeeId: string) {
  const annee = await anneeDeLaCampagne(tx);
  const moi = await employeDuCompte(tx, user.userId);
  if (!moi || !(await dansLEquipe(tx, employeeId, moi, annee))) {
    problem(404, 'campagne.agent_hors_equipe', 'Agent introuvable dans votre équipe');
  }
  const agent = await ficheDe(tx, employeeId, annee);
  if (agent.auto?.etat !== 'transmise') {
    problem(
      409,
      'campagne.auto_non_transmise',
      'L’auto-évaluation de l’agent n’est pas encore transmise',
    );
  }
  const autoTransmiseLe = agent.auto.transmiseLe;
  const { phase } = await periodeDe(tx, annee);
  if (!evaluationOuverte(phase)) {
    problem(409, 'campagne.evaluation_fermee', 'L’évaluation n’est pas ouverte');
  }
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (annuelle.valideeLe) {
    problem(409, 'campagne.evaluation_validee', 'Évaluation déjà validée par l’agent');
  }
  if (annuelle.evaluationTransmiseLe) {
    problem(409, 'campagne.evaluation_transmise', 'Évaluation déjà transmise');
  }
  return { annee, moi, agent, autoTransmiseLe, annuelle };
}

/**
 * Les besoins en formation se choisissent dans la liste de la DCH
 * (ADR-0385, ADR-0421) : une formation hors de la liste est refusée. Celle
 * qui est déjà sur la fiche, écrite à la main avant le catalogue ou retirée
 * de la liste depuis, se garde telle quelle.
 */
function formationsDuCatalogue(
  formations: readonly FormationSouhaitee[],
  dejaSurLaFiche: readonly FormationSouhaitee[],
): void {
  const avant = new Set(dejaSurLaFiche.map((f) => intituleComparable(f.intitule)));
  const inconnue = formations.find(
    (f) =>
      f.intitule.trim() !== '' &&
      !formationDuCatalogue(f.intitule) &&
      !avant.has(intituleComparable(f.intitule)),
  );
  if (inconnue) {
    problem(
      422,
      'campagne.formation_hors_catalogue',
      'Formation inconnue',
      `« ${inconnue.intitule.trim()} » n’est pas dans la liste des formations.`,
    );
  }
}

/**
 * Écrit l'évaluation d'un agent de son équipe, avec la partie réservée : le
 * brouillon, ou la version transmise, une fois complète, partie réservée
 * comprise (ADR-0422). Transmise, elle part à l'agent pour signature,
 * signée du N+1 ; avec `envoyerAuN2`, la fiche partira au N+2 une fois
 * validée de l'agent (ADR-0417). C'est le seul moment de ce choix
 * (ADR-0278), et le N+2 de ce jour-là la recevra (ADR-0289).
 */
async function ecrireEvaluation(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  { evaluation, reservee }: EcritureDeLEvaluation,
  transmettre: boolean,
  envoyerAuN2 = false,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<string> {
  const { annee, moi, agent, autoTransmiseLe, annuelle } = await evaluationEcrivable(
    tx,
    user,
    employeeId,
  );
  formationsDuCatalogue(evaluation.formations, annuelle.evaluation?.formations ?? []);
  // La grille suit l'équipe d'aujourd'hui ; la transmission la fige (ADR-0295).
  const encadre = await aUneEquipe(tx, employeeId, annee);
  const surLaFiche = evaluationSurLaFiche(evaluation, annuelle.objectifs, encadre);
  // Transmise, l'évaluation part sans les lignes de ses tableaux restées
  // vides, ni un arrondi à 50 que la moyenne ne permet plus (ADR-0276, ADR-0323).
  const propre = transmettre
    ? avecSonArrondi(sansLignesVides(surLaFiche), annuelle.objectifs)
    : surLaFiche;
  const n2 = transmettre && envoyerAuN2 ? await n2De(tx, employeeId, annee) : null;
  if (transmettre && envoyerAuN2 && !n2) {
    problem(409, 'campagne.sans_n2', 'Cet agent n’a pas de N+2');
  }
  if (transmettre) {
    // L'entretien a lieu entre la transmission de l'auto-évaluation et le
    // jour où l'évaluation part à l'agent (ADR-0265).
    const { aujourdhui } = await prisePoste(tx, employeeId);
    // Une reprise de l'auto-évaluation ne repousse pas l'entretien (ADR-0296).
    // La partie réservée part complète avec elle (ADR-0422).
    const manque = ceQuiManqueALaTransmission(
      { evaluation: propre, reservee },
      annuelle.objectifs,
      encadre,
      { du: annuelle.premiereTransmissionDeLAuto ?? autoTransmiseLe, au: aujourdhui },
    );
    if (manque.length > 0) {
      problem(
        422,
        'campagne.evaluation_incomplete',
        'Évaluation incomplète',
        `À compléter : ${manque.join(', ')}.`,
      );
    }
  }
  // La ligne existe : l'auto-évaluation transmise l'a créée. L'écriture
  // revérifie tout ce qui précède sous le verrou de la ligne : transmise
  // entre-temps, remise à zéro, ou passée à un autre évaluateur, la fiche
  // ne prend pas ce texte, et la réponse le dit (ADR-0289). Transmise, elle
  // porte la signature du N+1 : la partie réservée validée du même geste
  // (ADR-0422).
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET evaluation = ${JSON.stringify(propre)}::jsonb,
           reservee = ${JSON.stringify(reservee)}::jsonb,
           evaluation_par_employee_id = ${moi},
           evaluation_transmise_le = ${transmettre ? sql`now()` : sql`NULL`},
           reservee_validee_le = ${transmettre ? sql`now()` : sql`NULL`},
           encadre_une_equipe = ${transmettre ? encadre : null},
           -- Le brouillon garde le choix d'envoi au N+2 : celui d'une fiche
           -- rendue par une correction des objectifs, qui refait son
           -- parcours (ADR-0441) ; la transmission le fixe.
           n2_apres_signature = ${transmettre ? sql`${n2 !== null}` : sql`f.n2_apres_signature`},
           envoyee_n2_le = NULL,
           envoyee_n2_a = ${transmettre ? sql`${n2?.id ?? null}::uuid` : sql`f.envoyee_n2_a`},
           updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.auto_transmise_le IS NOT NULL
       AND f.evaluation_transmise_le IS NULL AND f.validee_le IS NULL
       AND ${EVALUATEUR} = ${moi}
       AND ${siLaVersion('evaluation', 'f', attendue)}
    RETURNING f.id`);
  if (!rows[0]) {
    await evaluationEcrivable(tx, user, employeeId);
    await versionDepassee(tx, 'evaluation', employeeId, annee, attendue);
    ficheModifiee();
  }
  return rows[0].id;
}

/** La saisie est déjà partie : sa date de transmission est écrite sur la fiche. */
async function dejaPartie(tx: Tx, date: SQL, employeeId: string, annee: number): Promise<boolean> {
  const { rows } = await tx.execute<{ partie: boolean }>(sql`
    SELECT ${date} IS NOT NULL AS partie
      FROM fiches_entretien WHERE employee_id = ${employeeId} AND annee = ${annee}`);
  return rows[0]?.partie === true;
}

/**
 * Après une écriture refusée sous le verrou de la ligne : si la page a
 * rappelé sa version et que la saisie n'est plus celle qu'elle a lue, un
 * autre onglet ou un autre appareil l'a écrite entre-temps (ADR-0395).
 */
async function versionDepassee(
  tx: Tx,
  saisie: SaisieVersionnee,
  employeeId: string,
  annee: number,
  attendue: string | null,
): Promise<void> {
  if (attendue === null) return;
  const { rows } = await tx.execute<{ version: string }>(sql`
    SELECT ${versionSql(saisie, 'f')} AS version
      FROM fiches_entretien f WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}`);
  if (rows[0] && rows[0].version !== attendue) saisieModifieeAilleurs();
}

/**
 * La fiche a changé entre la lecture et l'écriture, sans qu'un refus plus
 * précis s'applique : rien ne s'écrit, la page se recharge.
 */
function ficheModifiee(): never {
  return problem(
    409,
    'campagne.fiche_modifiee',
    'La fiche vient de changer',
    'Rechargez la page pour la voir telle qu’elle est.',
  );
}

/**
 * Le N+2 de la fiche : la personne gardée avec la fiche, à qui le N+1
 * l'envoie (ADR-0289), ou qui en reçoit la copie finale (ADR-0417) ;
 * sinon, le N+2 d'aujourd'hui. Partie à la DCH sans N+2, la fiche n'en a
 * pas.
 */
async function n2DeLaFiche(
  tx: Tx,
  employeeId: string,
  annee: number,
  annuelle: FicheDeLAnnee,
): Promise<PersonneDeLaCampagne | null> {
  if (annuelle.destinataireN2) return annuelle.destinataireN2.personne;
  if (annuelle.n2ApresSignature || annuelle.transmiseALaDCHLe) return null;
  return (await n2De(tx, employeeId, annee))?.personne ?? null;
}

/** De ce qu'écrit le N+1, les objectifs de la fiche et les compétences de sa grille seulement. */
function evaluationSurLaFiche(
  e: EvaluationDuN1,
  objectifs: readonly ObjectifEvalue[],
  encadreUneEquipe: boolean,
): EvaluationDuN1 {
  const ids = new Set(objectifs.map((o) => o.id));
  const cles = new Set<string>(competencesDe(encadreUneEquipe).map((c) => c.cle));
  return {
    ...e,
    objectifs: Object.fromEntries(Object.entries(e.objectifs).filter(([id]) => ids.has(id))),
    competences: Object.fromEntries(
      Object.entries(e.competences).filter(([cle]) => cles.has(cle)),
    ) as EvaluationDuN1['competences'],
    // Sans la confirmation de l'entretien, pas de date d'entretien (ADR-0265).
    dateDeLEntretien: e.entretienConfirme ? e.dateDeLEntretien : null,
  };
}

/** Le dossier de la personne connectée, évalué cette année ; sinon, introuvable. */
async function monDossierEvalue(
  tx: Tx,
  user: SessionUser,
  annee: number,
): Promise<{ id: string; fiche: AgentDeLaCampagne; auto: AutoDeLAgent }> {
  const id = await employeDuCompte(tx, user.userId);
  const fiche = id ? await ficheDe(tx, id, annee) : null;
  if (!id || !fiche?.auto) {
    problem(404, 'campagne.sans_auto_evaluation', 'Aucune auto-évaluation pour ce compte');
  }
  return { id, fiche, auto: fiche.auto };
}

/** Une fiche dont l'évaluation du N+1 est écrite. */
type FicheEvaluee = FicheDeLAnnee & { evaluation: EvaluationDuN1 };

/** Sa fiche de l'année, une fois validée (ADR-0269) : validée, elle est forcément transmise. */
async function maFicheValidee(
  tx: Tx,
  user: SessionUser,
  annee: number,
): Promise<{ id: string; annuelle: FicheEvaluee }> {
  const { id } = await monDossierEvalue(tx, user, annee);
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  const { evaluation } = annuelle;
  if (!annuelle.valideeLe || !annuelle.evaluationTransmiseLe || !evaluation) {
    problem(409, 'campagne.evaluation_non_validee', 'Votre évaluation n’est pas encore validée');
  }
  return { id, annuelle: { ...annuelle, evaluation } };
}

/**
 * Sa fiche d'une autre année, une fois transmise à la DCH (ADR-0317). Sans
 * dossier, sans fiche ou sans transmission, une seule réponse : rien à
 * relire.
 */
async function maFichePassee(
  tx: Tx,
  user: SessionUser,
  annee: number,
): Promise<{ id: string; annuelle: FicheEvaluee }> {
  const id = await employeDuCompte(tx, user.userId);
  const annuelle = id ? await ficheDeLAnnee(tx, id, annee) : null;
  const evaluation = annuelle?.evaluation;
  if (!id || !annuelle?.transmiseALaDCHLe || !evaluation) {
    problem(404, 'campagne.fiche_introuvable', 'Aucune fiche à relire pour cette année');
  }
  return { id, annuelle: { ...annuelle, evaluation } };
}

/**
 * Les fiches des années passées d'un agent, transmises à la DCH, la plus
 * récente d'abord (ADR-0317). L'année de la campagne n'en fait pas partie :
 * elle se lit sur ses propres écrans.
 */
async function fichesPasseesDe(tx: Tx, employeeId: string, annee: number): Promise<FichePassee[]> {
  const { rows } = await tx.execute<{
    annee: number;
    validee_le: string | null;
    transmise_le: string;
  }>(sql`
    SELECT f.annee, f.validee_le::date::text AS validee_le,
           f.transmise_dch_le::date::text AS transmise_le
      FROM fiches_entretien f
     WHERE f.employee_id = ${employeeId} AND f.annee < ${annee}
       AND f.transmise_dch_le IS NOT NULL
     ORDER BY f.annee DESC`);
  return rows.map((r) => ({
    annee: r.annee,
    valideeLe: r.validee_le,
    transmiseLe: r.transmise_le,
  }));
}

async function monAutoDans(
  tx: Tx,
  enc: EncryptionService,
  user: SessionUser,
): Promise<MonAutoEvaluation> {
  const annee = await anneeDeLaCampagne(tx);
  const { fiche, auto, id } = await monDossierEvalue(tx, user, annee);
  const { periode, phase } = await periodeDe(tx, annee);
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  const complement = auto.etat === 'transmise' ? null : complementDe(annuelle, phase);
  const directeur = await directeurAEvaluer(tx, enc, user.tenantId, annee, id);
  return {
    annee,
    matricule: fiche.matricule,
    periode,
    phase,
    objectifs: annuelle.objectifs,
    auto: annuelle.auto ?? autoEvaluationVide(),
    etat: auto.etat,
    transmiseLe: auto.transmiseLe,
    evaluateur: fiche.evaluateur,
    encadreUneEquipe: await encadreUneEquipeDe(tx, id, annee, annuelle),
    modifiable: auto.etat !== 'transmise' && autoOuverte(phase, complement),
    objectifsANoter: complement?.aNoter ?? null,
    seulementLesObjectifsANoter: complement?.seulement ?? false,
    objectifsCorrigesLe: annuelle.objectifsCorrigesLe,
    reprenable:
      phase === 'auto_evaluation' && auto.etat === 'transmise' && !annuelle.evaluationCommencee,
    // Le complément ne redemande pas la dernière partie : envoyée, elle se
    // relit ; sinon, elle ne se fait plus (ADR-0441).
    directeur: complement?.seulement && directeur && !directeur.envoyee ? null : directeur,
    version: annuelle.versions.auto,
  };
}

/**
 * Le complément d'une auto-évaluation rendue par une correction des
 * objectifs (ADR-0441) : les objectifs à noter, et si eux seuls
 * s'écrivent. Tant que la période d'auto-évaluation est ouverte et que le
 * N+1 n'a rien écrit, tout se reprend, comme après « Reprendre »
 * (ADR-0296) ; sinon, le reste est gardé tel que le N+1 l'a lu. `null`
 * hors d'un complément.
 */
function complementDe(
  annuelle: FicheDeLAnnee,
  phase: PhaseDeLaCampagne,
): { aNoter: string[]; seulement: boolean } | null {
  if (!annuelle.objectifsANoter) return null;
  return {
    aNoter: annuelle.objectifsANoter,
    seulement: phase !== 'auto_evaluation' || annuelle.evaluationCommencee,
  };
}

/**
 * L'auto-évaluation s'écrit pendant sa période ; rendue par une correction
 * des objectifs, jusqu'à la fin de la campagne (ADR-0441).
 */
const autoOuverte = (phase: PhaseDeLaCampagne, complement: unknown) =>
  phase === 'auto_evaluation' || (complement !== null && phase === 'evaluation');

/**
 * L'agent reprend son auto-évaluation transmise (ADR-0296) : elle redevient
 * un brouillon, ses réponses gardées, et le N+1 ne la lit plus. Seulement
 * pendant la période d'auto-évaluation, pour pouvoir la transmettre à
 * nouveau, et tant que le N+1 n'a rien saisi de son évaluation. La reprise
 * et la première saisie du N+1 écrivent la même ligne, chacune sous sa
 * condition : si elles se croisent, la première passe et l'autre reçoit son
 * refus. Le N+1 n'évalue donc jamais une auto-évaluation reprise.
 */
async function reprendreMonAutoDans(tx: Tx, user: SessionUser): Promise<void> {
  const { annee, id } = await autoReprenable(tx, user);
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET auto_premiere_transmission_le = COALESCE(f.auto_premiere_transmission_le,
                                                    f.auto_transmise_le),
           auto_transmise_le = NULL,
           updated_at = now()
     WHERE f.employee_id = ${id} AND f.annee = ${annee}
       AND f.auto_transmise_le IS NOT NULL
       AND f.evaluation IS NULL AND f.reservee IS NULL
       AND f.evaluation_transmise_le IS NULL AND f.validee_le IS NULL
    RETURNING f.id`);
  if (rows.length === 0) {
    await autoReprenable(tx, user);
    ficheModifiee();
  }
  // Reprise, l'auto-évaluation n'est plus chez le N+1 : son annonce quitte
  // la cloche, comme son courriel encore en file ne part plus (ADR-0373).
  await retirerLesAnnonces(
    tx,
    rows.map((r) => r.id),
    'auto_transmise',
  );
}

/** Son auto-évaluation, transmise et encore reprenable ; sinon, le refus qui dit pourquoi. */
async function autoReprenable(tx: Tx, user: SessionUser): Promise<{ annee: number; id: string }> {
  const annee = await anneeDeLaCampagne(tx);
  const { id, auto } = await monDossierEvalue(tx, user, annee);
  const { phase } = await periodeDe(tx, annee);
  if (phase !== 'auto_evaluation') {
    problem(409, 'campagne.auto_fermee', 'L’auto-évaluation n’est pas ouverte');
  }
  if (auto.etat !== 'transmise') {
    problem(409, 'campagne.auto_non_transmise', 'Votre auto-évaluation n’est pas transmise');
  }
  if ((await ficheDeLAnnee(tx, id, annee)).evaluationCommencee) {
    problem(
      409,
      'campagne.evaluation_commencee',
      'Votre N+1 a commencé votre évaluation',
      'Votre auto-évaluation ne peut plus être modifiée.',
    );
  }
  return { annee, id };
}

/**
 * Écrit son auto-évaluation : le brouillon, ou la version transmise, une
 * fois complète. Seulement pendant l'auto-évaluation, et tant qu'elle n'est
 * pas transmise. Rendue par une correction des objectifs, elle prend, selon
 * le complément, tout ce que l'agent écrit, ou les seuls objectifs à noter
 * (ADR-0441) ; transmise, elle n'a plus rien à compléter.
 */
async function ecrireMonAuto(
  tx: Tx,
  enc: EncryptionService,
  user: SessionUser,
  auto: AutoEvaluation,
  transmettre: boolean,
  /** Les niveaux de la dernière partie, à la transmission ; sans eux, ceux de son brouillon. */
  niveauxDuDirecteur?: NiveauxDuDirecteur,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
  /** La version du brouillon de la dernière partie (ADR-0403) ; `null` : sans condition. */
  versionDuDirecteur: string | null = null,
): Promise<string> {
  const { annee, id, phase } = await autoEcrivable(tx, user);
  // Sous le verrou de la ligne : une correction des objectifs ne se glisse
  // pas entre la lecture de la fiche et son écriture (ADR-0441).
  await verrouillerLaFiche(tx, id, annee);
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  const { objectifs } = annuelle;
  const complement = complementDe(annuelle, phase);
  // La grille des compétences suit l'équipe d'aujourd'hui (ADR-0295, ADR-0297).
  const encadre = await aUneEquipe(tx, id, annee);
  const seulement = complement?.seulement ? complement.aNoter : null;
  const propre = seulement
    ? avecLesObjectifsANoter(annuelle.auto ?? autoEvaluationVide(), auto, objectifs, seulement)
    : autoSurLaFiche(auto, objectifs, encadre);
  let envoi: { directeur: string; reponses: ReponsesAuDirecteur } | null = null;
  if (transmettre) {
    // Le complément ne vérifie que les objectifs à noter, et ne redemande
    // pas la dernière partie (ADR-0441).
    const manque = seulement
      ? ceQuiManqueAuxObjectifsANoter(propre, objectifs, seulement)
      : ceQuiManqueALAutoEvaluation(propre, objectifs, encadre);
    const partie = seulement
      ? { manque: null, envoi: null }
      : await dernierePartieAEnvoyer(tx, enc, user.tenantId, annee, id, niveauxDuDirecteur);
    if (partie.manque) manque.push(partie.manque);
    envoi = partie.envoi;
    if (manque.length > 0) {
      problem(
        422,
        'campagne.auto_incomplete',
        'Auto-évaluation incomplète',
        `À compléter : ${manque.join(', ')}.`,
      );
    }
  }
  // Transmise, elle part sans ses puces vides ni la liste d'un non (ADR-0238).
  const ecrite = transmettre ? autoEvaluationTransmise(propre) : propre;
  // La ligne de l'année se crée au premier enregistrement. Transmise, elle
  // ne se réécrit plus, même par deux envois qui se croisent : le second
  // reçoit le refus du premier (ADR-0289).
  const { rows } = await tx.execute<{ id: string }>(sql`
    INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, auto, auto_transmise_le,
                                  auto_premiere_transmission_le)
    VALUES (${uuidv7()}, ${user.tenantId}, ${id}, ${annee}, ${JSON.stringify(ecrite)}::jsonb,
            ${transmettre ? sql`now()` : sql`NULL`}, ${transmettre ? sql`now()` : sql`NULL`})
    ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
       SET auto = EXCLUDED.auto,
           auto_transmise_le = EXCLUDED.auto_transmise_le,
           -- Après une reprise, la première transmission reste (ADR-0296).
           auto_premiere_transmission_le = COALESCE(
             fiches_entretien.auto_premiere_transmission_le,
             EXCLUDED.auto_premiere_transmission_le),
           -- Transmise, l'auto-évaluation rendue n'a plus rien à compléter (ADR-0441).
           objectifs_a_noter = ${transmettre ? sql`NULL` : sql`fiches_entretien.objectifs_a_noter`},
           updated_at = now()
     WHERE fiches_entretien.auto_transmise_le IS NULL
       AND ${siLaVersion('auto', 'fiches_entretien', attendue)}
    RETURNING id`);
  const ligne = rows[0];
  if (!ligne) {
    // Transmise entre-temps, ou écrite d'ailleurs depuis la lecture de la page.
    if (!(await dejaPartie(tx, sql`auto_transmise_le`, id, annee))) {
      await versionDepassee(tx, 'auto', id, annee, attendue);
    }
    return autoDejaTransmise();
  }
  // La dernière partie part avec la transmission, dans la même transaction :
  // l'une ne va pas sans l'autre (ADR-0344). Changée dans un autre onglet
  // depuis la lecture de la page, rien ne part, l'auto-évaluation non plus
  // (ADR-0403).
  if (envoi) {
    const partie = await envoyerLaReponse(
      tx,
      enc,
      { tenantId: user.tenantId, annee, moi: id, ...envoi },
      versionDuDirecteur,
    );
    if (!partie && versionDuDirecteur !== null) {
      const lue = await maReponse(tx, enc, user.tenantId, annee, id);
      if (lue && !lue.envoyee) brouillonModifieAilleurs();
    }
  }
  return ligne.id;
}

const autoDejaTransmise = (): never =>
  problem(409, 'campagne.auto_transmise', 'Auto-évaluation déjà transmise');

/**
 * Son auto-évaluation, encore à écrire : pendant sa période, et tant
 * qu'elle n'est pas transmise ; rendue par une correction des objectifs,
 * jusqu'à la fin de la campagne (ADR-0441). Son écriture et celle de la
 * dernière partie passent par là.
 */
async function autoEcrivable(
  tx: Tx,
  user: SessionUser,
): Promise<{ annee: number; id: string; phase: PhaseDeLaCampagne }> {
  const annee = await anneeDeLaCampagne(tx);
  const { id, auto } = await monDossierEvalue(tx, user, annee);
  const { phase } = await periodeDe(tx, annee);
  if (!autoOuverte(phase, auto.aCompleter ? true : null)) {
    problem(409, 'campagne.auto_fermee', 'L’auto-évaluation n’est pas ouverte');
  }
  if (auto.etat === 'transmise') autoDejaTransmise();
  return { annee, id, phase };
}

/**
 * La partie de l'agent de sa fiche de l'année, pour le PDF : l'auto-évaluation
 * enregistrée (ADR-0241, ADR-0303).
 */
async function partieDeLAgent(tx: Tx, id: string, annee: number): Promise<DonneesDeLaFiche> {
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  const { objectifs } = annuelle;
  const { agent, posteDepuis, aujourdhui } = await identiteDeLaFiche(tx, id, annee, annuelle);
  const encadre = await encadreUneEquipeDe(tx, id, annee, annuelle);
  return {
    annee,
    personnel: personnelDeLaFiche(agent.personnel),
    encadreUneEquipe: encadre,
    agent: agentDuPdf(agent, posteDepuis, aujourdhui),
    n1: agent.evaluateur
      ? {
          prenom: agent.evaluateur.prenom,
          nom: agent.evaluateur.nom,
          fonction: agent.evaluateur.poste,
        }
      : null,
    dateDeLEntretien: null,
    objectifs,
    auto: autoSurLaFiche(annuelle.auto ?? autoEvaluationVide(), objectifs, encadre),
    evaluation: evaluationDuN1Vide(),
    reservee: null,
    validations: { n1: null, agent: null },
    commentairesDeLAgent: null,
    n2: null,
  };
}

/**
 * L'auto-évaluation gardée, et ce que l'agent écrit des seuls objectifs à
 * noter (ADR-0441) : le reste ne change pas. Les appréciations des
 * objectifs que la fiche n'a plus partent.
 */
function avecLesObjectifsANoter(
  gardee: AutoEvaluation,
  ecrite: AutoEvaluation,
  objectifs: readonly ObjectifEvalue[],
  aNoter: readonly string[],
): AutoEvaluation {
  const aEcrire = new Set(aNoter);
  return {
    ...gardee,
    objectifs: Object.fromEntries(
      objectifs.flatMap((o) => {
        const a = aEcrire.has(o.id) ? ecrite.objectifs[o.id] : gardee.objectifs[o.id];
        return a ? [[o.id, a] as const] : [];
      }),
    ),
  };
}

/**
 * De ce qu'écrit l'agent, les appréciations des objectifs de sa fiche et les
 * compétences de sa grille seulement (ADR-0297).
 */
function autoSurLaFiche(
  auto: AutoEvaluation,
  objectifs: readonly ObjectifEvalue[],
  encadreUneEquipe: boolean,
): AutoEvaluation {
  const ids = new Set(objectifs.map((o) => o.id));
  const cles = new Set<string>(competencesDe(encadreUneEquipe).map((c) => c.cle));
  return {
    ...auto,
    objectifs: Object.fromEntries(Object.entries(auto.objectifs).filter(([id]) => ids.has(id))),
    competences: Object.fromEntries(
      Object.entries(auto.competences).filter(([cle]) => cles.has(cle)),
    ) as AutoEvaluation['competences'],
  };
}

/** La fiche de l'année d'un agent, telle qu'elle est écrite. */
interface FicheDeLAnnee {
  objectifs: ObjectifEvalue[];
  /** `null` tant que rien n'est écrit. */
  auto: AutoEvaluation | null;
  /**
   * AAAA-MM-JJ : la première transmission de l'auto-évaluation, qu'une
   * reprise ne repousse pas (ADR-0296) ; `null` tant qu'elle n'est pas partie.
   */
  premiereTransmissionDeLAuto: string | null;
  evaluation: EvaluationDuN1 | null;
  reservee: PartieReservee | null;
  /**
   * Le N+1 a enregistré quelque chose de son évaluation, ou de la partie
   * réservée : l'auto-évaluation ne se reprend plus (ADR-0296).
   */
  evaluationCommencee: boolean;
  /** AAAA-MM-JJ. */
  evaluationTransmiseLe: string | null;
  /**
   * L'agent encadre une équipe, figé à la transmission de l'évaluation
   * (ADR-0295) ; `null` avant, et sur une évaluation transmise plus tôt.
   */
  encadreUneEquipe: boolean | null;
  /** AAAA-MM-JJ : la validation par l'agent. */
  valideeLe: string | null;
  /**
   * Les commentaires de l'agent : son brouillon, puis sa réponse à la
   * validation (ADR-0294) ; `null` tant que rien n'est écrit.
   */
  commentairesAgent: CommentairesDeLAgent | null;
  /**
   * Le N+1 envoie la fiche au N+2 une fois validée de l'agent et du N+1 :
   * son choix, à la transmission pour signature (ADR-0417).
   */
  n2ApresSignature: boolean;
  /** AAAA-MM-JJ : la validation de la partie réservée par le N+1, sa signature (ADR-0417). */
  reserveeValideeLe: string | null;
  /**
   * AAAA-MM-JJ : l'arrivée de la fiche chez le N+2, validée de l'agent et du
   * N+1 (ADR-0417) ; `null` tant qu'elle n'y est pas arrivée.
   */
  envoyeeAuN2Le: string | null;
  /**
   * Le N+2 gardé avec la fiche : la personne à qui le N+1 l'envoie, fixée à
   * la transmission pour signature (ADR-0289), ou qui en reçoit la copie
   * finale, fixée au départ à la DCH (ADR-0417) ; `null` avant, sans N+2,
   * ou si son dossier n'existe plus.
   */
  destinataireN2: { id: string; personne: PersonneDeLaCampagne } | null;
  /** Le N+1 qui a transmis l'évaluation à l'agent, et qui la signe (ADR-0289). */
  signataireN1: PersonneDeLaCampagne | null;
  /** Le brouillon des commentaires du N+2 ; `null` tant que rien n'est écrit. */
  commentairesN2: string | null;
  /** La version de chaque saisie, telle que la page la lit avec la fiche (ADR-0395). */
  versions: Record<Exclude<SaisieVersionnee, 'objectifs'>, string>;
  /** Les commentaires du N+2, une fois transmis au N+1. */
  commentairesDuN2: CommentairesDuN2 | null;
  /** AAAA-MM-JJ : la reprise au N+2, définitive (ADR-0278). */
  repriseAuN2Le: string | null;
  /** AAAA-MM-JJ : la transmission à la DCH. */
  transmiseALaDCHLe: string | null;
  /**
   * Qui l'a transmise : le N+2, avec ses commentaires (ADR-0417) ; sinon le
   * N+1, en son nom, même partie d'elle-même une fois validée des deux.
   */
  transmisePar: PersonneDeLaCampagne | null;
  /** L'identité de l'agent, figée à la transmission à la DCH (ADR-0314) ; `null` avant. */
  identiteFigee: IdentiteFigee | null;
  /**
   * AAAA-MM-JJ : la dernière correction des objectifs par un import, la
   * fiche déjà commencée (ADR-0441) ; `null` sans correction.
   */
  objectifsCorrigesLe: string | null;
  /**
   * Les objectifs ajoutés que l'agent note, son auto-évaluation rendue par
   * la correction, jusqu'à sa nouvelle transmission (ADR-0441) ; `null`
   * hors de ce complément.
   */
  objectifsANoter: string[] | null;
}

/**
 * La fiche de l'année d'un agent : ses objectifs, son auto-évaluation,
 * l'évaluation du N+1 et la partie réservée. Ce que la base garde se relit
 * au contrat ; un champ qui manque reprend sa valeur vide.
 */
/**
 * La ligne de la fiche, verrouillée jusqu'à la fin de la transaction : ce qui
 * se vérifie ensuite (une partie réservée complète) ne change plus avant
 * l'écriture. Sans lui, le N+1 qui vidait un champ de la partie réservée
 * pendant que le N+2 transmettait ses commentaires laissait une fiche
 * commentée à la partie réservée incomplète, que plus personne ne pouvait
 * transmettre (ADR-0393).
 */
async function verrouillerLaFiche(tx: Tx, employeeId: string, annee: number): Promise<void> {
  await tx.execute(sql`
    SELECT 1 FROM fiches_entretien
     WHERE employee_id = ${employeeId} AND annee = ${annee}
       FOR UPDATE`);
}

/**
 * La fiche demandée est-elle celle de la personne connectée ? Par la
 * personne, pas par le dossier : une personne réembauchée a deux dossiers,
 * et l'ancien porte aussi sa fiche, partie réservée comprise (ADR-0393).
 */
async function saPropreFiche(tx: Tx, userId: string, employeeId: string): Promise<boolean> {
  const { rows } = await tx.execute<{ sienne: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM employees e JOIN persons p ON p.id = e.person_id
       WHERE e.id = ${employeeId} AND p.user_id = ${userId}) AS sienne`);
  return rows[0]?.sienne ?? false;
}

async function ficheDeLAnnee(tx: Tx, employeeId: string, annee: number): Promise<FicheDeLAnnee> {
  const { rows } = await tx.execute<{
    objectifs: unknown;
    auto: unknown;
    premiere_transmission: string | null;
    evaluation: unknown;
    reservee: unknown;
    evaluation_commencee: boolean;
    evaluation_transmise_le: string | null;
    encadre_une_equipe: boolean | null;
    validee_le: string | null;
    commentaires_agent: unknown;
    n2_apres_signature: boolean;
    reservee_validee_le: string | null;
    envoyee_n2_le: string | null;
    d_id: string | null;
    d_prenom: string | null;
    d_nom: string | null;
    d_poste: string | null;
    s_prenom: string | null;
    s_nom: string | null;
    s_poste: string | null;
    commentaires_n2: string | null;
    commentaires_n2_le: string | null;
    n2_prenom: string | null;
    n2_nom: string | null;
    n2_poste: string | null;
    reprise_n2_le: string | null;
    transmise_dch_le: string | null;
    t_prenom: string | null;
    t_nom: string | null;
    t_poste: string | null;
    identite_figee: unknown;
    objectifs_corriges_le: string | null;
    objectifs_a_noter: unknown;
    v_auto: string;
    v_evaluation: string;
    v_n2: string;
    v_agent: string;
  }>(sql`
    SELECT f.objectifs, f.auto, f.evaluation, f.reservee,
           ${versionSql('auto', 'f')} AS v_auto,
           ${versionSql('evaluation', 'f')} AS v_evaluation,
           ${versionSql('n2', 'f')} AS v_n2,
           ${versionSql('agent', 'f')} AS v_agent,
           COALESCE(f.auto_premiere_transmission_le, f.auto_transmise_le)::date::text
             AS premiere_transmission,
           f.evaluation IS NOT NULL OR f.reservee IS NOT NULL AS evaluation_commencee,
           f.evaluation_transmise_le::date::text AS evaluation_transmise_le,
           f.encadre_une_equipe,
           f.validee_le::date::text AS validee_le, f.commentaires_agent,
           f.n2_apres_signature,
           f.reservee_validee_le::date::text AS reservee_validee_le,
           f.envoyee_n2_le::date::text AS envoyee_n2_le,
           d.id AS d_id, pd.given_name AS d_prenom, pd.family_name AS d_nom,
           ad.position_title AS d_poste,
           ps.given_name AS s_prenom, ps.family_name AS s_nom, asg.position_title AS s_poste,
           f.commentaires_n2,
           f.commentaires_n2_transmis_le::date::text AS commentaires_n2_le,
           pc.given_name AS n2_prenom, pc.family_name AS n2_nom, ac.position_title AS n2_poste,
           f.reprise_n2_le::date::text AS reprise_n2_le,
           f.transmise_dch_le::date::text AS transmise_dch_le,
           pt.given_name AS t_prenom, pt.family_name AS t_nom, atr.position_title AS t_poste,
           f.identite_figee,
           f.objectifs_corriges_le::date::text AS objectifs_corriges_le, f.objectifs_a_noter
      FROM fiches_entretien f
      -- Chaque signature avec le poste du jour de son geste : elle ne
      -- change plus quand la personne change de poste ou part.
      LEFT JOIN employees d ON d.id = f.envoyee_n2_a
      LEFT JOIN persons pd ON pd.id = d.person_id
      LEFT JOIN assignments ad ON ad.employee_id = d.id
                               AND ad.validity @> COALESCE(f.envoyee_n2_le::date,
                                                           f.transmise_dch_le::date, CURRENT_DATE)
      LEFT JOIN employees sg ON sg.id = f.evaluation_par_employee_id
                             AND f.evaluation_transmise_le IS NOT NULL
      LEFT JOIN persons ps ON ps.id = sg.person_id
      LEFT JOIN assignments asg ON asg.employee_id = sg.id
                                AND asg.validity @> f.evaluation_transmise_le::date
      LEFT JOIN employees c ON c.id = f.commentaires_n2_par
      LEFT JOIN persons pc ON pc.id = c.person_id
      LEFT JOIN assignments ac ON ac.employee_id = c.id
                               AND ac.validity @> COALESCE(f.commentaires_n2_transmis_le::date,
                                                           CURRENT_DATE)
      -- Transmise par le N+2, la fiche l'est dans le même geste que ses
      -- commentaires, au même instant (ADR-0417).
      LEFT JOIN employees t
             ON t.id = CASE WHEN f.commentaires_n2_transmis_le = f.transmise_dch_le
                            THEN f.commentaires_n2_par ELSE f.transmise_dch_par END
      LEFT JOIN persons pt ON pt.id = t.person_id
      LEFT JOIN assignments atr ON atr.employee_id = t.id
                                AND atr.validity @> COALESCE(f.transmise_dch_le::date, CURRENT_DATE)
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}
     LIMIT 1`);
  const r = rows[0];
  const objectifs = objectifEvalueSchema.array().safeParse(r?.objectifs ?? []);
  const auto = r?.auto ? autoEvaluationSchema.partial().safeParse(r.auto) : null;
  const evaluation = r?.evaluation ? evaluationDuN1Schema.partial().safeParse(r.evaluation) : null;
  const reservee = r?.reservee ? partieReserveeSchema.partial().safeParse(r.reservee) : null;
  const commentairesAgent = r?.commentaires_agent
    ? commentairesDeLAgentSchema.safeParse(r.commentaires_agent)
    : null;
  const figee = r?.identite_figee ? identiteFigeeSchema.safeParse(r.identite_figee) : null;
  const aNoter: unknown = r?.objectifs_a_noter;
  return {
    objectifs: objectifs.success ? objectifs.data : [],
    auto: auto?.success ? autoEvaluationRelue(auto.data) : null,
    premiereTransmissionDeLAuto: r?.premiere_transmission ?? null,
    evaluation: evaluation?.success ? { ...evaluationDuN1Vide(), ...evaluation.data } : null,
    reservee: reservee?.success ? { ...partieReserveeVide(), ...reservee.data } : null,
    evaluationCommencee: r?.evaluation_commencee === true,
    evaluationTransmiseLe: r?.evaluation_transmise_le ?? null,
    encadreUneEquipe: r?.encadre_une_equipe ?? null,
    valideeLe: r?.validee_le ?? null,
    commentairesAgent: commentairesAgent?.success ? commentairesAgent.data : null,
    n2ApresSignature: r?.n2_apres_signature === true,
    reserveeValideeLe: r?.reservee_validee_le ?? null,
    envoyeeAuN2Le: r?.envoyee_n2_le ?? null,
    destinataireN2:
      r?.d_id && r.d_nom
        ? { id: r.d_id, personne: { prenom: r.d_prenom!, nom: r.d_nom, poste: r.d_poste } }
        : null,
    signataireN1: r?.s_nom ? { prenom: r.s_prenom!, nom: r.s_nom, poste: r.s_poste } : null,
    commentairesN2: r?.commentaires_n2 ?? null,
    commentairesDuN2: r?.commentaires_n2_le
      ? {
          texte: r.commentaires_n2 ?? '',
          le: r.commentaires_n2_le,
          par: r.n2_nom ? { prenom: r.n2_prenom!, nom: r.n2_nom, poste: r.n2_poste } : null,
        }
      : null,
    repriseAuN2Le: r?.reprise_n2_le ?? null,
    transmiseALaDCHLe: r?.transmise_dch_le ?? null,
    transmisePar: r?.t_nom ? { prenom: r.t_prenom!, nom: r.t_nom, poste: r.t_poste } : null,
    identiteFigee: figee?.success ? figee.data : null,
    objectifsCorrigesLe: r?.objectifs_corriges_le ?? null,
    objectifsANoter: Array.isArray(aNoter)
      ? aNoter.filter((id): id is string => typeof id === 'string')
      : null,
    versions: {
      auto: r?.v_auto ?? VERSION_SANS_FICHE,
      evaluation: r?.v_evaluation ?? VERSION_SANS_FICHE,
      n2: r?.v_n2 ?? VERSION_SANS_FICHE,
      agent: r?.v_agent ?? VERSION_SANS_FICHE,
    },
  };
}

/**
 * Les commentaires de l'agent, tels que le N+1, le N+2 et la DCH les lisent :
 * une fois l'évaluation validée, jamais le brouillon (ADR-0294). Validée
 * avant la question, la fiche n'en a pas.
 */
const commentairesValidesDe = (f: FicheDeLAnnee): CommentairesDeLAgent | null =>
  f.valideeLe ? f.commentairesAgent : null;

/**
 * L'agent encadre une équipe aujourd'hui : au moins une personne à évaluer
 * cette année l'a pour évaluateur, comme sur sa liste « Mon équipe »
 * (ADR-0295).
 */
async function aUneEquipe(tx: Tx, employeeId: string, annee: number): Promise<boolean> {
  const { rows } = await tx.execute<{ oui: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1
        FROM employees e
        JOIN persons p ON p.id = e.person_id
        LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
       WHERE ${evaluable(sql`e`, annee)} AND ${EVALUATEUR} = ${employeeId}
    ) AS oui`);
  return rows[0]?.oui === true;
}

/**
 * La grille de la fiche compte les compétences managériales : l'agent
 * encadre une équipe (ADR-0295). La transmission de l'évaluation fige la
 * réponse ; avant, elle suit l'équipe d'aujourd'hui. Une évaluation
 * transmise avant l'ADR-0295 garde la grille commune.
 */
async function encadreUneEquipeDe(
  tx: Tx,
  employeeId: string,
  annee: number,
  f: FicheDeLAnnee,
): Promise<boolean> {
  if (f.evaluationTransmiseLe) return f.encadreUneEquipe ?? false;
  return aUneEquipe(tx, employeeId, annee);
}

/** La fiche complète, telle que le N+2 et la DCH la lisent, et que son PDF l'imprime. */
async function ficheCompleteDe(
  tx: Tx,
  employeeId: string,
  annee: number,
  f: FicheDeLAnnee,
): Promise<FicheComplete> {
  return {
    auto: f.auto ?? autoEvaluationVide(),
    evaluation: f.evaluation ?? evaluationDuN1Vide(),
    reservee: f.reservee ?? partieReserveeVide(),
    commentairesDeLAgent: commentairesValidesDe(f),
    encadreUneEquipe: await encadreUneEquipeDe(tx, employeeId, annee, f),
  };
}

/** Où en sont les commentaires du N+2, sur ce que garde la fiche de l'année. */
function etatDesCommentaires(f: FicheDeLAnnee): EtatDesCommentaires {
  return etatDesCommentairesDe({
    envoyee: f.envoyeeAuN2Le !== null,
    commences: f.commentairesN2 !== null,
    transmis: f.commentairesDuN2 !== null,
    reprise: f.repriseAuN2Le !== null,
  });
}

/**
 * Où en est la transmission de la fiche à la DCH : transmise, ou en
 * attente. Elle part d'elle-même, une fois validée de l'agent et du N+1, ou
 * par le N+2 quand le N+1 la lui envoie (ADR-0417) : le N+1 n'a plus de
 * geste pour cela.
 */
const etatDeLaTransmission = (f: FicheDeLAnnee): EtatDeLaTransmission =>
  f.transmiseALaDCHLe ? 'transmise' : 'en_attente';

/**
 * L'état de l'évaluation, sur ce que garde la fiche de l'année : validée,
 * transmise, commencée, ou encore à faire. Une évaluation renvoyée par
 * l'agent avant l'ADR-0267 se lit comme un brouillon du N+1 : commencée.
 */
function etatDeLEvaluation(f: {
  commencee: boolean;
  transmise: boolean;
  validee: boolean;
}): EtatDeLEvaluation {
  if (f.validee) return 'validee';
  if (f.transmise) return 'transmise';
  return f.commencee ? 'en_cours' : 'a_faire';
}

const etatSurLaFiche = (f: FicheDeLAnnee) =>
  etatDeLEvaluation({
    commencee: f.evaluation !== null,
    transmise: f.evaluationTransmiseLe !== null,
    validee: f.valideeLe !== null,
  });

/** Ce que l'agent sait de son évaluation : rien du brouillon du N+1. */
const POUR_L_AGENT: Record<EtatDeLEvaluation, EtatDeMonEvaluation> = {
  a_faire: 'en_attente',
  en_cours: 'en_attente',
  transmise: 'a_valider',
  validee: 'validee',
};

/** Son évaluation par le N+1, vue par l'agent. */
function evaluationRecue(f: FicheDeLAnnee): EvaluationRecue {
  const etat = POUR_L_AGENT[etatSurLaFiche(f)];
  return {
    etat,
    transmiseLe: f.evaluationTransmiseLe,
    valideeLe: f.valideeLe,
  };
}

/**
 * Son évaluation, telle que l'agent la lit : la version transmise par le
 * N+1, jamais son brouillon, jamais la partie réservée à la hiérarchie.
 */
async function monEvaluationDans(tx: Tx, user: SessionUser): Promise<MonEvaluation> {
  const annee = await anneeDeLaCampagne(tx);
  const { id, fiche } = await monDossierEvalue(tx, user, annee);
  const { periode, phase } = await periodeDe(tx, annee);
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  const recue = evaluationRecue(annuelle);
  return {
    annee,
    matricule: fiche.matricule,
    periode,
    phase,
    encadreUneEquipe: await encadreUneEquipeDe(tx, id, annee, annuelle),
    objectifs: annuelle.objectifs,
    auto: annuelle.auto ?? autoEvaluationVide(),
    evaluation:
      recue.etat === 'a_valider' || recue.etat === 'validee'
        ? (annuelle.evaluation ?? evaluationDuN1Vide())
        : null,
    evaluateur: fiche.evaluateur,
    ...recue,
    validable: recue.etat === 'a_valider' && !evaluationTerminee(phase),
    objectifsCorrigesLe: annuelle.objectifsCorrigesLe,
    commentaires:
      recue.etat === 'en_attente'
        ? commentairesDeLAgentVides()
        : (annuelle.commentairesAgent ?? commentairesDeLAgentVides()),
    version: annuelle.versions.agent,
  };
}

/** Son évaluation, transmise et pas encore validée ; sinon, 409. */
async function aValider(tx: Tx, user: SessionUser): Promise<{ id: string; annee: number }> {
  const annee = await anneeDeLaCampagne(tx);
  const { id } = await monDossierEvalue(tx, user, annee);
  const annuelle = await ficheDeLAnnee(tx, id, annee);
  if (annuelle.valideeLe) {
    problem(409, 'campagne.evaluation_validee', 'Évaluation déjà validée');
  }
  if (!annuelle.evaluationTransmiseLe) {
    problem(
      409,
      'campagne.evaluation_non_transmise',
      'L’évaluation de votre N+1 n’est pas encore transmise',
    );
  }
  return { id, annee };
}

/**
 * L'agent valide son évaluation une fois transmise, jusqu'à la fin de la
 * période (ADR-0273) : la fiche n'est valable qu'une fois validée. La
 * validation porte sa réponse à « Souhaitez-vous ajouter des commentaires à
 * votre évaluation ? » : oui ou non, et sur un oui, ses commentaires
 * (ADR-0294). Elle ne change plus ensuite, même par deux gestes qui se
 * croisent.
 */
async function validerMonEvaluationDans(
  tx: Tx,
  user: SessionUser,
  commentaires: CommentairesDeLAgent,
  /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<{ ficheId: string; employeeId: string; annee: number }> {
  // L'état d'abord : déjà validée ou hors période, la réponse ne change rien.
  const { id, annee } = await aValider(tx, user);
  await ficheNonVerrouillee(tx, annee);
  const manque = ceQuiManqueALaValidation(commentaires);
  if (manque.length > 0) {
    problem(
      422,
      'campagne.validation_incomplete',
      'Validation incomplète',
      `À compléter : ${manque.join(', ')}.`,
    );
  }
  const ficheId = await ecrireMesCommentaires(
    tx,
    user,
    commentairesValides(commentaires),
    true,
    attendue,
  );
  return { ficheId, employeeId: id, annee };
}

/**
 * Ses commentaires sur l'évaluation (ADR-0294) : le brouillon, ou la réponse
 * qui accompagne la validation. Seulement une évaluation transmise et pas
 * encore validée, pendant la période ; revérifié sous le verrou de la ligne.
 */
async function ecrireMesCommentaires(
  tx: Tx,
  user: SessionUser,
  commentaires: CommentairesDeLAgent,
  valider: boolean,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<string> {
  const { id, annee } = await aValider(tx, user);
  await ficheNonVerrouillee(tx, annee);
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien
       SET commentaires_agent = ${JSON.stringify(commentaires)}::jsonb,
           validee_le = ${valider ? sql`now()` : sql`NULL`}, updated_at = now()
     WHERE employee_id = ${id} AND annee = ${annee}
       AND evaluation_transmise_le IS NOT NULL AND validee_le IS NULL
       AND ${siLaVersion('agent', 'fiches_entretien', attendue)}
    RETURNING id`);
  if (!rows[0]) {
    await aValider(tx, user);
    await versionDepassee(tx, 'agent', id, annee, attendue);
    ficheModifiee();
  }
  return rows[0].id;
}

/** L'année de la campagne : celle du mode campagne, sinon l'année en cours. */
async function anneeDeLaCampagne(tx: Tx): Promise<number> {
  const campagne = loadEnv().CAMPAGNE_D_EVALUATION;
  if (campagne) return campagne;
  const { rows } = await tx.execute<{ annee: number }>(
    sql`SELECT extract(year FROM CURRENT_DATE)::int AS annee`,
  );
  return rows[0]!.annee;
}

/** La période de l'année, et la phase du jour (le jour de Dakar). */
async function periodeDe(
  tx: Tx,
  annee: number,
): Promise<{ periode: PeriodeDeLaCampagne | null; phase: PhaseDeLaCampagne }> {
  const { rows } = await tx.execute<{
    du: string;
    au: string;
    auto_au: string | null;
    phase: PhaseDeLaCampagne;
  }>(sql`
    SELECT du::text, au::text, auto_au::text,
           CASE WHEN CURRENT_DATE < du THEN 'a_venir'
                WHEN CURRENT_DATE <= COALESCE(auto_au, au) THEN 'auto_evaluation'
                WHEN CURRENT_DATE <= au THEN 'evaluation'
                ELSE 'terminee' END AS phase
      FROM evaluation_periodes WHERE annee = ${annee}`);
  const r = rows[0];
  if (!r) return { periode: null, phase: 'non_fixee' };
  return { periode: { du: r.du, autoAu: r.auto_au, au: r.au }, phase: r.phase };
}

/** Le dossier d'agent actif relié au compte. */
async function employeDuCompte(tx: Tx, userId: string): Promise<string | null> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT e.id FROM employees e JOIN persons p ON p.id = e.person_id
     WHERE p.user_id = ${userId} AND p.deleted_at IS NULL AND e.status = 'active'
     LIMIT 1`);
  return rows[0]?.id ?? null;
}

/** La fiche de la personne connectée, et son évaluateur. */
async function ficheDe(tx: Tx, id: string, annee: number): Promise<AgentDeLaCampagne> {
  const { rows } = await tx.execute<{
    prenom: string;
    nom: string;
    matricule: string;
    personnel: PersonnelDeLaFiche | null;
    email: string | null;
    poste: string | null;
    unite_id: string | null;
    direction_abregee: string | null;
    evalue: boolean;
    commencee: boolean;
    transmise_le: string | null;
    rendue: boolean;
    ev_prenom: string | null;
    ev_nom: string | null;
    ev_poste: string | null;
    ev_genre: string | null;
  }>(sql`
    SELECT p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           e.personnel, e.work_email AS email, a.position_title AS poste,
           a.org_unit_id AS unite_id,
           ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')} AS direction_abregee,
           ${evaluable(sql`e`, annee)} AS evalue,
           f.auto IS NOT NULL AS commencee, f.auto_transmise_le::date::text AS transmise_le,
           f.objectifs_a_noter IS NOT NULL AS rendue,
           pv.given_name AS ev_prenom, pv.family_name AS ev_nom, av.position_title AS ev_poste,
           pv.gender AS ev_genre
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      LEFT JOIN employees v ON v.id = ${EVALUATEUR} AND v.status = 'active'
                           AND NOT ${nonEvalue(sql`v`, annee)}
      LEFT JOIN persons pv ON pv.id = v.person_id
      LEFT JOIN assignments av ON av.employee_id = v.id AND av.validity @> CURRENT_DATE
     WHERE e.id = ${id}
     LIMIT 1`);
  const r = rows[0]!;
  return {
    employeeId: id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    personnel: r.personnel,
    ...(await unitesDe(tx, r.unite_id)),
    directionAbregee: r.direction_abregee,
    email: r.email,
    evaluateur: r.ev_nom
      ? {
          prenom: r.ev_prenom!,
          nom: r.ev_nom,
          poste: r.ev_poste,
          genre: r.ev_genre === 'female' || r.ev_genre === 'male' ? r.ev_genre : null,
        }
      : null,
    auto: r.evalue ? autoDe(r.commencee, r.transmise_le, r.rendue) : null,
  };
}

/** Vrai si `evaluateur` évalue cet agent cette année. */
async function dansLEquipe(
  tx: Tx,
  employeeId: string,
  evaluateur: string,
  annee: number,
): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM employees e
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE e.id = ${employeeId} AND ${evaluable(sql`e`, annee)} AND ${EVALUATEUR} = ${evaluateur}`);
  return rows.length > 0;
}

/** Les agents qu'évalue la personne connectée, par ordre alphabétique. */
async function equipeDe(tx: Tx, id: string, annee: number): Promise<AgentDeLEquipe[]> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    email: string | null;
    personnel: PersonnelDeLaFiche | null;
    commencee: boolean;
    transmise_le: string | null;
    evaluation_commencee: boolean;
    evaluation_transmise_le: string | null;
    evaluation_validee: boolean;
    n2_apres_signature: boolean;
    envoyee_n2: boolean;
    commentaires_commences: boolean;
    commentaires_transmis: boolean;
    reprise: boolean;
    transmise_dch: boolean;
    rendue: boolean;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste, e.work_email AS email, e.personnel,
           f.n2_apres_signature IS TRUE AS n2_apres_signature,
           f.envoyee_n2_le IS NOT NULL AS envoyee_n2,
           f.commentaires_n2 IS NOT NULL AS commentaires_commences,
           f.commentaires_n2_transmis_le IS NOT NULL AS commentaires_transmis,
           f.reprise_n2_le IS NOT NULL AS reprise,
           f.transmise_dch_le IS NOT NULL AS transmise_dch,
           f.auto IS NOT NULL AS commencee, f.auto_transmise_le::date::text AS transmise_le,
           f.objectifs_a_noter IS NOT NULL AS rendue,
           f.evaluation IS NOT NULL AS evaluation_commencee,
           f.evaluation_transmise_le::date::text AS evaluation_transmise_le,
           f.validee_le IS NOT NULL AS evaluation_validee
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE ${evaluable(sql`e`, annee)} AND ${EVALUATEUR} = ${id}
     ORDER BY p.family_name, p.given_name`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    email: r.email,
    personnel: r.personnel,
    auto: autoDe(r.commencee, r.transmise_le, r.rendue),
    evaluation: etatDeLEvaluation({
      commencee: r.evaluation_commencee,
      transmise: r.evaluation_transmise_le !== null,
      validee: r.evaluation_validee,
    }),
    evaluationTransmiseLe: r.evaluation_transmise_le,
    // Sans envoi au N+2, la fiche n'a pas de commentaires du N+2 (ADR-0278).
    commentaires: r.n2_apres_signature
      ? etatDesCommentairesDe({
          envoyee: r.envoyee_n2,
          commences: r.commentaires_commences,
          transmis: r.commentaires_transmis,
          reprise: r.reprise,
        })
      : null,
    dch: r.transmise_dch ? 'transmise' : 'en_attente',
  }));
}

/**
 * Où en sont les commentaires du N+2 : rien avant l'arrivée de la fiche
 * chez le N+2 (ADR-0417), sauf la reprise, qui la retient avant comme
 * après.
 */
const etatDesCommentairesDe = (f: {
  envoyee: boolean;
  commences: boolean;
  transmis: boolean;
  reprise: boolean;
}): EtatDesCommentaires =>
  f.transmis
    ? 'transmis'
    : f.reprise
      ? 'reprise'
      : !f.envoyee
        ? 'en_attente'
        : f.commences
          ? 'en_cours'
          : 'a_commenter';

/**
 * Le N+2 de la campagne, sur un agent `e` et sa fiche `f`, son N+1 `n1` et
 * la fiche de l'année du N+1 `f1` : l'évaluateur de l'évaluateur, choisi
 * pour la campagne, sinon le N+1 de l'organigramme.
 */
const N2 = sql`COALESCE(f1.evaluateur_employee_id, n1.manager_employee_id)`;

/** Le N+2 d'un agent, pour la campagne de l'année ; `null` s'il n'y en a pas (le N+1 au sommet). */
async function n2De(
  tx: Tx,
  employeeId: string,
  annee: number,
): Promise<{ id: string; personne: PersonneDeLaCampagne } | null> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    poste: string | null;
  }>(sql`
    SELECT n2.id, p2.given_name AS prenom, p2.family_name AS nom, a2.position_title AS poste
      FROM employees e
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      JOIN employees n1 ON n1.id = ${EVALUATEUR}
      LEFT JOIN fiches_entretien f1 ON f1.employee_id = n1.id AND f1.annee = ${annee}
      JOIN employees n2 ON n2.id = ${N2} AND n2.status = 'active'
                       AND NOT ${nonEvalue(sql`n2`, annee)}
      JOIN persons p2 ON p2.id = n2.person_id
      LEFT JOIN assignments a2 ON a2.employee_id = n2.id AND a2.validity @> CURRENT_DATE
     WHERE e.id = ${employeeId} AND ${evaluable(sql`e`, annee)} AND n2.id <> e.id
     LIMIT 1`);
  const r = rows[0];
  return r ? { id: r.id, personne: { prenom: r.prenom, nom: r.nom, poste: r.poste } } : null;
}

/**
 * Les fiches arrivées chez le N+2 qu'est la personne connectée, pas encore
 * transmises à la DCH : celles que le N+1 a choisi de lui envoyer, arrivées
 * une fois validées de l'agent et du N+1 (ADR-0417), rangées par N+1, puis
 * par ordre alphabétique (ADR-0255). Le destinataire se fixe le jour de la
 * transmission pour signature : un changement d'organigramme ne la fait ni
 * partir ni arriver ailleurs (ADR-0289). Transmise à la DCH, la fiche passe
 * aux copies finales.
 */
async function aCommenterDe(tx: Tx, id: string, annee: number): Promise<AgentACommenter[]> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    email: string | null;
    commencee: boolean;
    transmise_le: string | null;
    evaluation_commencee: boolean;
    evaluation_transmise: boolean;
    evaluation_validee: boolean;
    commentaires_commences: boolean;
    commentaires_transmis: boolean;
    reprise: boolean;
    n1_prenom: string;
    n1_nom: string;
    n1_poste: string | null;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste, e.work_email AS email,
           f.auto IS NOT NULL AS commencee, f.auto_transmise_le::date::text AS transmise_le,
           f.evaluation IS NOT NULL AS evaluation_commencee,
           f.evaluation_transmise_le IS NOT NULL AS evaluation_transmise,
           f.validee_le IS NOT NULL AS evaluation_validee,
           f.commentaires_n2 IS NOT NULL AS commentaires_commences,
           f.commentaires_n2_transmis_le IS NOT NULL AS commentaires_transmis,
           f.reprise_n2_le IS NOT NULL AS reprise,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, a1.position_title AS n1_poste
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      JOIN employees n1 ON n1.id = ${EVALUATEUR}
      JOIN persons p1 ON p1.id = n1.person_id
      LEFT JOIN assignments a1 ON a1.employee_id = n1.id AND a1.validity @> CURRENT_DATE
     WHERE ${evaluable(sql`e`, annee)} AND e.id <> ${id}
       AND f.envoyee_n2_le IS NOT NULL AND f.envoyee_n2_a = ${id}
       AND f.transmise_dch_le IS NULL
     ORDER BY p1.family_name, p1.given_name, p.family_name, p.given_name`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    email: r.email,
    n1: { prenom: r.n1_prenom, nom: r.n1_nom, poste: r.n1_poste },
    auto: autoDe(r.commencee, r.transmise_le),
    evaluation: etatDeLEvaluation({
      commencee: r.evaluation_commencee,
      transmise: r.evaluation_transmise,
      validee: r.evaluation_validee,
    }),
    commentaires: etatDesCommentairesDe({
      envoyee: true,
      commences: r.commentaires_commences,
      transmis: r.commentaires_transmis,
      reprise: r.reprise,
    }),
  }));
}

/**
 * Les copies finales du N+2 qu'est la personne connectée : les fiches de
 * ses agents transmises à la DCH, passées par le N+2 ou non (ADR-0417),
 * rangées par N+1, puis par ordre alphabétique.
 */
async function copiesFinalesDe(tx: Tx, id: string, annee: number): Promise<CopieFinale[]> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    transmise_le: string;
    n1_prenom: string;
    n1_nom: string;
    n1_poste: string | null;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste, f.transmise_dch_le::date::text AS transmise_le,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, a1.position_title AS n1_poste
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      JOIN employees n1 ON n1.id = ${EVALUATEUR}
      JOIN persons p1 ON p1.id = n1.person_id
      LEFT JOIN assignments a1 ON a1.employee_id = n1.id AND a1.validity @> CURRENT_DATE
     WHERE ${evaluable(sql`e`, annee)} AND e.id <> ${id}
       AND f.transmise_dch_le IS NOT NULL AND f.envoyee_n2_a = ${id}
     ORDER BY p1.family_name, p1.given_name, p.family_name, p.given_name`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    n1: { prenom: r.n1_prenom, nom: r.n1_nom, poste: r.n1_poste },
    transmiseLe: r.transmise_le,
  }));
}

/**
 * Un agent dont la personne connectée est le N+2 ; sinon, introuvable. La
 * fiche est à la personne gardée avec elle : son destinataire, fixé à la
 * transmission pour signature, ou qui en reçoit la copie finale, fixée au
 * départ à la DCH (ADR-0289, ADR-0417). Sans personne gardée, le N+2
 * d'aujourd'hui voit seulement où elle en est ; partie à la DCH sans N+2,
 * la fiche n'en a pas.
 */
async function monN2(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number }> {
  const annee = await anneeDeLaCampagne(tx);
  const moi = await employeDuCompte(tx, user.userId);
  if (moi) {
    const { rows } = await tx.execute<{ a: string | null; transmise: boolean }>(sql`
      SELECT f.envoyee_n2_a AS a, f.transmise_dch_le IS NOT NULL AS transmise
        FROM employees e
        LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
       WHERE e.id = ${employeeId} AND ${evaluable(sql`e`, annee)} AND e.id <> ${moi}`);
    const r = rows[0];
    if (
      r &&
      (r.a ? r.a === moi : !r.transmise && (await n2De(tx, employeeId, annee))?.id === moi)
    ) {
      return { moi, annee };
    }
  }
  return problem(
    404,
    'campagne.agent_hors_perimetre',
    'Agent introuvable parmi les équipes de vos N+1',
  );
}

/**
 * La fiche d'un agent, telle que son N+2 l'ouvre : en entier, partie
 * réservée comprise, une fois arrivée chez le N+2, validée de l'agent et du
 * N+1 ; puis sa copie finale, une fois transmise à la DCH, passée par le
 * N+2 ou non (ADR-0417). Avant, seulement où elle en est. Reprise par le
 * N+1, le N+2 la lit toujours, sans plus la commenter (ADR-0278).
 */
async function ficheDuN2Dans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<FichePourLeN2> {
  const { annee } = await monN2(tx, user, employeeId);
  const { periode, phase } = await periodeDe(tx, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  const agent = await agentDeLaFiche(tx, employeeId, annee, annuelle);
  const etat = etatDesCommentaires(annuelle);
  return {
    annee,
    periode,
    phase,
    agent,
    objectifs: annuelle.objectifs,
    fiche:
      annuelle.envoyeeAuN2Le || annuelle.transmiseALaDCHLe
        ? await ficheCompleteDe(tx, employeeId, annee, annuelle)
        : null,
    autoTransmiseLe: agent.auto?.transmiseLe ?? null,
    evaluationTransmiseLe: annuelle.evaluationTransmiseLe,
    valideeLe: annuelle.valideeLe,
    commentaires: annuelle.commentairesDuN2?.texte ?? annuelle.commentairesN2 ?? '',
    etat,
    envoiPrevu: annuelle.n2ApresSignature,
    envoyeeLe: annuelle.envoyeeAuN2Le,
    transmisLe: annuelle.commentairesDuN2?.le ?? null,
    repriseLe: annuelle.repriseAuN2Le,
    transmiseALaDCHLe: annuelle.transmiseALaDCHLe,
    objectifsCorrigesLe: annuelle.objectifsCorrigesLe,
    modifiable:
      (etat === 'a_commenter' || etat === 'en_cours') &&
      !annuelle.transmiseALaDCHLe &&
      !evaluationTerminee(phase),
    version: annuelle.versions.n2,
  };
}

/**
 * Écrit les commentaires du N+2 : le brouillon, ou la version transmise
 * avec la fiche à la DCH, avec ou sans un mot (ADR-0417). Seulement la
 * fiche arrivée chez le N+2, validée de l'agent et du N+1, tant qu'elle
 * n'est ni transmise ni reprise ; transmis, ils ne se réécrivent plus.
 * Transmise, la fiche l'est au nom du N+1, qui en reste l'évaluateur
 * (ADR-0289) : le N+2 n'en fait que le geste.
 */
async function ecrireCommentaires(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  commentaires: string,
  transmettre: boolean,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<string> {
  const { moi, annee, annuelle } = await commentairesEcrivables(tx, user, employeeId);
  // La fiche arrive chez le N+2 validée des deux, la partie réservée
  // complète (ADR-0356, ADR-0417) : revérifié sous le verrou de la ligne,
  // contre toute écriture qui se serait glissée entre-temps.
  if (transmettre && (!annuelle.valideeLe || !annuelle.reserveeValideeLe)) {
    problem(
      409,
      'campagne.fiche_non_validee',
      'La fiche n’est pas encore validée par l’agent et par le N+1',
    );
  }
  if (
    transmettre &&
    ceQuiManqueALaPartieReservee(annuelle.reservee ?? partieReserveeVide()).length > 0
  ) {
    problem(409, 'campagne.partie_reservee_incomplete', 'La partie réservée n’est pas complète');
  }
  // Revérifié sous le verrou de la ligne : reprise ou transmise entre-temps,
  // la fiche ne prend pas ces commentaires, et la réponse dit pourquoi.
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET commentaires_n2 = ${commentaires}, commentaires_n2_par = ${moi},
           commentaires_n2_transmis_le = ${transmettre ? sql`now()` : sql`NULL`},
           transmise_dch_le = ${transmettre ? sql`now()` : sql`NULL`},
           transmise_dch_par = ${transmettre ? EVALUATEUR : sql`NULL`},
           updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.envoyee_n2_le IS NOT NULL AND f.envoyee_n2_a = ${moi}
       AND f.commentaires_n2_transmis_le IS NULL AND f.reprise_n2_le IS NULL
       AND f.transmise_dch_le IS NULL
       AND (${!transmettre} OR (f.validee_le IS NOT NULL AND f.reservee_validee_le IS NOT NULL))
       AND ${siLaVersion('n2', 'f', attendue)}
    RETURNING f.id`);
  if (!rows[0]) {
    await commentairesEcrivables(tx, user, employeeId);
    await versionDepassee(tx, 'n2', employeeId, annee, attendue);
    ficheModifiee();
  }
  if (transmettre) await partieALaDCH(tx, user, employeeId, annee, rows[0].id);
  return rows[0].id;
}

/**
 * Les commentaires du N+2, encore à écrire : la fiche arrivée chez la
 * personne connectée, ni commentée, ni reprise, ni transmise à la DCH, la
 * campagne en cours. Sinon, le refus qui dit pourquoi.
 */
async function commentairesEcrivables(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number; annuelle: FicheDeLAnnee }> {
  const { moi, annee } = await monN2(tx, user, employeeId);
  await ficheNonVerrouillee(tx, annee);
  await verrouillerLaFiche(tx, employeeId, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (!annuelle.envoyeeAuN2Le) {
    problem(409, 'campagne.fiche_non_envoyee', 'La fiche ne vous a pas été envoyée');
  }
  if (annuelle.commentairesDuN2) {
    problem(409, 'campagne.commentaires_transmis', 'Commentaires déjà transmis');
  }
  if (annuelle.repriseAuN2Le) repriseParLeN1();
  if (annuelle.transmiseALaDCHLe) ficheTransmise();
  return { moi, annee, annuelle };
}

/** La fiche reprise par le N+1 : le N+2 la lit, sans plus la commenter (ADR-0278). */
function repriseParLeN1(): never {
  problem(409, 'campagne.fiche_reprise', 'La fiche a été reprise par le N+1');
}

// ──────────────────────────────────────────────── la transmission à la DCH (ADR-0221)

/** Un agent de l'équipe de la personne connectée, son évaluateur ; hors de son équipe, introuvable. */
async function monAgent(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number }> {
  const annee = await anneeDeLaCampagne(tx);
  const moi = await employeDuCompte(tx, user.userId);
  if (!moi || !(await dansLEquipe(tx, employeeId, moi, annee))) {
    problem(404, 'campagne.agent_hors_equipe', 'Agent introuvable dans votre équipe');
  }
  return { moi, annee };
}

const ficheTransmise = () =>
  problem(409, 'campagne.fiche_transmise', 'Fiche déjà transmise à la DCH');

/**
 * La fiche avance d'elle-même une fois validée de l'agent et du N+1
 * (ADR-0417) : au N+2, quand le N+1 l'a choisi à la transmission pour
 * signature et ne l'a pas reprise ; sinon, à la DCH. Rien avant les deux
 * validations, rien une fois à la DCH. Après chaque geste qui peut la
 * compléter : la validation de l'agent, celle de la partie réservée, la
 * reprise au N+2.
 */
async function faireAvancer(
  tx: Tx,
  expediteur: ExpediteurCourriels | null | undefined,
  user: SessionUser,
  employeeId: string,
  annee: number,
): Promise<void> {
  const { rows } = await tx.execute<{ id: string; vers: 'n2' | 'dch' | null; arrivee: boolean }>(
    sql`
    SELECT f.id, f.envoyee_n2_le IS NOT NULL AS arrivee,
           CASE WHEN f.transmise_dch_le IS NOT NULL OR f.validee_le IS NULL
                     OR f.reservee_validee_le IS NULL THEN NULL
                WHEN f.n2_apres_signature AND f.envoyee_n2_a IS NOT NULL
                     AND f.reprise_n2_le IS NULL AND f.commentaires_n2_transmis_le IS NULL
                  THEN 'n2'
                ELSE 'dch' END AS vers
      FROM fiches_entretien f
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}
       FOR UPDATE`,
  );
  const f = rows[0];
  if (!f?.vers) return;
  if (f.vers === 'n2') {
    // Arrivée une fois pour toutes : le N+2 l'apprend.
    if (f.arrivee) return;
    await tx.execute(sql`
      UPDATE fiches_entretien SET envoyee_n2_le = now(), updated_at = now()
       WHERE id = ${f.id} AND envoyee_n2_le IS NULL`);
    await annoncerLEtape(tx, expediteur, user.tenantId, 'fiche_au_n2', f.id);
    return;
  }
  // Le N+2 d'aujourd'hui en garde la copie finale, quand le N+1 ne la lui
  // envoyait pas (ADR-0417).
  const n2 = await n2De(tx, employeeId, annee);
  const { rows: parties } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET transmise_dch_le = now(), transmise_dch_par = ${EVALUATEUR},
           envoyee_n2_a = COALESCE(f.envoyee_n2_a, ${n2?.id ?? null}::uuid), updated_at = now()
      FROM employees e
     WHERE f.id = ${f.id} AND e.id = f.employee_id AND f.transmise_dch_le IS NULL
    RETURNING f.id`);
  if (parties[0]) await partieALaDCH(tx, user, employeeId, annee, f.id);
}

/**
 * La fiche vient de partir à la DCH, d'elle-même ou par le N+2 : elle fige
 * l'identité de l'agent de ce jour (ADR-0314) ; la personne qui dirige la
 * DCH l'apprend dans sa cloche (ADR-0373), le N+2 aussi, qui en garde la
 * copie finale (ADR-0417), sauf de leur propre geste. L'annonce de la fiche
 * à commenter quitte la cloche du N+2 : elle ne se commente plus.
 */
async function partieALaDCH(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  annee: number,
  ficheId: string,
): Promise<void> {
  await figerLIdentite(tx, employeeId, annee);
  await retirerLesAnnonces(tx, [ficheId], 'fiche_au_n2');
  await annoncerALaDCH(tx, user.tenantId, ficheId, user.userId);
  await annoncerLaCopieFinale(tx, user.tenantId, ficheId, user.userId);
}

// ──────────────────────────────────────────────── la partie réservée (ADR-0356)

/**
 * Écrit la partie réservée d'une évaluation transmise pour signature avant
 * l'ADR-0422, sans elle : par son évaluateur seulement, hors de la présence
 * de l'agent, jusqu'à sa validation par le N+1 (ADR-0417), la campagne en
 * cours. Avant la transmission, elle s'écrit avec le brouillon de
 * l'évaluation, et part validée avec elle (ADR-0422).
 */
async function ecrirePartieReservee(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  reservee: PartieReservee,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<void> {
  const { moi, annee } = await partieReserveeEcrivable(tx, user, employeeId);
  // Revérifié sous le verrou de la ligne, comme l'évaluation (ADR-0289).
  const { rows } = await tx.execute(sql`
    UPDATE fiches_entretien f
       SET reservee = ${JSON.stringify(reservee)}::jsonb, updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.evaluation_transmise_le IS NOT NULL AND f.transmise_dch_le IS NULL
       AND f.commentaires_n2_transmis_le IS NULL AND f.reservee_validee_le IS NULL
       AND ${EVALUATEUR} = ${moi}
       AND ${siLaVersion('evaluation', 'f', attendue)}
    RETURNING f.id`);
  if (rows.length === 0) {
    await partieReserveeEcrivable(tx, user, employeeId);
    await versionDepassee(tx, 'evaluation', employeeId, annee, attendue);
    ficheModifiee();
  }
}

/**
 * Le N+1 valide la partie réservée d'une fiche transmise avant l'ADR-0422,
 * complète, telle que la page l'affiche (ADR-0403) : sa signature de la
 * fiche, avant ou après celle de l'agent (ADR-0417). Commentée par le N+2
 * avant l'ADR-0417, elle se valide telle qu'elle est. Validée, elle ne
 * change plus.
 */
async function validerPartieReserveeDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<{ annee: number }> {
  const { moi, annee } = await partieReserveeValidable(tx, user, employeeId);
  // Revérifié sous le verrou de la ligne, comme l'évaluation (ADR-0289).
  const { rows } = await tx.execute(sql`
    UPDATE fiches_entretien f SET reservee_validee_le = now(), updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.evaluation_transmise_le IS NOT NULL AND f.transmise_dch_le IS NULL
       AND f.reservee_validee_le IS NULL
       AND ${EVALUATEUR} = ${moi}
       AND ${siLaVersion('evaluation', 'f', attendue)}
    RETURNING f.id`);
  if (rows.length === 0) {
    await partieReserveeValidable(tx, user, employeeId);
    await versionDepassee(tx, 'evaluation', employeeId, annee, attendue);
    ficheModifiee();
  }
  return { annee };
}

/** La partie réservée, à valider par la personne connectée ; sinon, le refus qui dit pourquoi. */
async function partieReserveeValidable(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number }> {
  const { moi, annee } = await monAgent(tx, user, employeeId);
  await ficheNonVerrouillee(tx, annee);
  await verrouillerLaFiche(tx, employeeId, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (!annuelle.evaluationTransmiseLe) {
    problem(
      409,
      'campagne.evaluation_non_transmise',
      'L’évaluation n’est pas encore transmise',
      'La partie réservée se valide en transmettant l’évaluation pour signature.',
    );
  }
  if (annuelle.transmiseALaDCHLe) ficheTransmise();
  if (annuelle.reserveeValideeLe) partieReserveeValidee();
  const manque = ceQuiManqueALaPartieReservee(annuelle.reservee ?? partieReserveeVide());
  if (manque.length > 0) {
    problem(
      422,
      'campagne.partie_reservee_incomplete',
      'Partie réservée à la hiérarchie incomplète',
      `À compléter : ${manque.join(', ')}.`,
    );
  }
  return { moi, annee };
}

/** La partie réservée, validée par le N+1 : elle ne change plus (ADR-0417). */
function partieReserveeValidee(): never {
  problem(409, 'campagne.reservee_validee', 'Partie réservée déjà validée', 'Elle ne change plus.');
}

/** La partie réservée, à écrire par la personne connectée ; sinon, le refus qui dit pourquoi. */
async function partieReserveeEcrivable(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number }> {
  const { moi, annee } = await monAgent(tx, user, employeeId);
  await ficheNonVerrouillee(tx, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (!annuelle.evaluationTransmiseLe) {
    problem(
      409,
      'campagne.evaluation_non_transmise',
      'L’évaluation n’est pas encore transmise',
      'Avant la transmission pour signature, la partie réservée s’écrit avec l’évaluation.',
    );
  }
  if (annuelle.transmiseALaDCHLe) ficheTransmise();
  if (annuelle.reserveeValideeLe) partieReserveeValidee();
  if (annuelle.commentairesDuN2) {
    problem(
      409,
      'campagne.partie_reservee_commentee',
      'Le N+2 a commenté la fiche',
      'La partie réservée ne change plus.',
    );
  }
  return { moi, annee };
}

/**
 * Le N+1 reprend la fiche au N+2 qui ne l'a pas encore transmise, arrivée
 * chez lui ou pas encore : le N+1 renonce alors à la lui envoyer. Arrivée,
 * le N+2 la lit toujours, sans plus la commenter. La reprise est
 * définitive : la fiche ne repart plus au N+2 (ADR-0278), et part à la DCH
 * une fois validée de l'agent et du N+1 (ADR-0417).
 */
async function reprendreAuN2Dans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ annee: number }> {
  const { moi, annee } = await reprenableAuN2(tx, user, employeeId);
  const { rows } = await tx.execute(sql`
    UPDATE fiches_entretien f SET reprise_n2_le = now(), updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.n2_apres_signature AND f.commentaires_n2_transmis_le IS NULL
       AND f.reprise_n2_le IS NULL AND f.transmise_dch_le IS NULL
       AND ${EVALUATEUR} = ${moi}
    RETURNING f.id`);
  if (rows.length === 0) {
    await reprenableAuN2(tx, user, employeeId);
    ficheModifiee();
  }
  return { annee };
}

/** La fiche promise au N+2, qui ne l'a pas encore transmise, que la personne connectée peut reprendre. */
async function reprenableAuN2(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ moi: string; annee: number }> {
  const { moi, annee } = await monAgent(tx, user, employeeId);
  await ficheNonVerrouillee(tx, annee);
  await verrouillerLaFiche(tx, employeeId, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (annuelle.transmiseALaDCHLe) ficheTransmise();
  if (!annuelle.n2ApresSignature || annuelle.repriseAuN2Le) {
    problem(409, 'campagne.fiche_pas_chez_le_n2', 'La fiche ne part pas au N+2');
  }
  if (annuelle.commentairesDuN2) {
    problem(409, 'campagne.commentaires_transmis', 'Commentaires déjà transmis');
  }
  return { moi, annee };
}

/**
 * La fiche transmise pour signature sans envoi au N+2 part au N+2 après
 * coup, comme si le N+1 l'avait coché (ADR-0448) : au N+2 de la fiche,
 * celui qui en garde la copie finale, sinon celui d'aujourd'hui. Pas encore
 * validée de l'agent, elle attend sa validation. Déjà partie à la DCH, elle
 * en revient : ses annonces de départ quittent les cloches, et l'identité de
 * l'agent se figera de nouveau à son retour (ADR-0314). Une fiche reprise
 * au N+2, ou déjà commentée, ne lui repart pas (ADR-0278).
 */
async function envoyerAuN2Dans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<{ annee: number }> {
  const { moi, annee } = await monAgent(tx, user, employeeId);
  await ficheNonVerrouillee(tx, annee);
  await verrouillerLaFiche(tx, employeeId, annee);
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (!annuelle.evaluationTransmiseLe) {
    problem(
      409,
      'campagne.evaluation_non_transmise',
      'L’évaluation n’est pas encore transmise pour signature',
    );
  }
  if (annuelle.n2ApresSignature || annuelle.repriseAuN2Le || annuelle.commentairesDuN2) {
    problem(409, 'campagne.envoi_au_n2_decide', 'L’envoi au N+2 est déjà décidé');
  }
  // Partie à la DCH sans les deux validations, avant l'ADR-0417, la fiche y
  // reste : revenue, elle n'arriverait pas chez le N+2.
  if (annuelle.transmiseALaDCHLe && (!annuelle.valideeLe || !annuelle.reserveeValideeLe)) {
    ficheTransmise();
  }
  // Revenue de la DCH, la fiche retourne à l'évaluateur d'aujourd'hui : il
  // doit être celui qui l'y a vue partir, sans quoi elle changerait de main.
  if (annuelle.transmiseALaDCHLe) {
    const { rows } = await tx.execute<{ meme: boolean | null }>(sql`
      SELECT COALESCE(f.evaluateur_employee_id, e.manager_employee_id) = ${moi} AS meme
        FROM fiches_entretien f JOIN employees e ON e.id = f.employee_id
       WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}`);
    if (!rows[0]?.meme) {
      problem(
        409,
        'campagne.evaluateur_change',
        'L’agent a changé d’évaluateur depuis le départ de sa fiche à la DCH',
        'La fiche reste à la DCH.',
      );
    }
  }
  const vers =
    annuelle.destinataireN2 ??
    (annuelle.transmiseALaDCHLe ? null : await n2De(tx, employeeId, annee));
  if (!vers) problem(409, 'campagne.sans_n2', 'Cet agent n’a pas de N+2');
  // Revérifié sous le verrou de la ligne, comme la reprise (ADR-0289).
  const { rows } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET n2_apres_signature = true, envoyee_n2_a = ${vers.id}::uuid,
           transmise_dch_le = NULL, transmise_dch_par = NULL, identite_figee = NULL,
           updated_at = now()
      FROM employees e
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee} AND e.id = f.employee_id
       AND f.evaluation_transmise_le IS NOT NULL AND f.n2_apres_signature IS NOT TRUE
       AND f.reprise_n2_le IS NULL AND f.commentaires_n2_transmis_le IS NULL
       AND (f.transmise_dch_le IS NULL
            OR (f.validee_le IS NOT NULL AND f.reservee_validee_le IS NOT NULL))
       AND ${EVALUATEUR} = ${moi}
       AND COALESCE(f.evaluateur_employee_id, e.manager_employee_id) = ${moi}
    RETURNING f.id`);
  const fiche = rows[0];
  if (!fiche) ficheModifiee();
  if (annuelle.transmiseALaDCHLe) {
    // Revenue de la DCH : la personne qui la dirige et le N+2 n'ont plus à
    // l'apprendre partie ; le N+2 l'apprendra arrivée chez lui.
    await retirerLesAnnonces(tx, [fiche.id], 'transmise_dch');
    await retirerLesAnnonces(tx, [fiche.id], 'copie_finale');
  }
  return { annee };
}

/**
 * Le suivi de la DCH et la lecture des fiches : l'habilitation « Tableau de
 * bord », tenue de la DCH. Le rôle d'administrateur règle la campagne sans en
 * lire le contenu (ADR-0398).
 */
function reserveALaDCH(user: SessionUser): void {
  if (!litLesEvaluations(user)) {
    problem(403, 'auth.forbidden', 'Vous n’avez pas les droits nécessaires pour cette action');
  }
}

/** Le suivi en deux nombres, pour l'accueil : les fiches de l'année, celles transmises. */
async function suiviEnBref(tx: Tx, annee: number): Promise<{ fiches: number; transmises: number }> {
  const { rows } = await tx.execute<{ fiches: number; transmises: number }>(sql`
    SELECT count(*)::int AS fiches, count(f.transmise_dch_le)::int AS transmises
      FROM employees e
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE ${evaluable(sql`e`, annee)}`);
  return rows[0] ?? { fiches: 0, transmises: 0 };
}

/** Chaque agent à évaluer cette année, par ordre alphabétique, et où en est sa fiche. */
async function suiviDans(tx: Tx, user: SessionUser): Promise<SuiviDeLaDCH> {
  reserveALaDCH(user);
  const annee = await anneeDeLaCampagne(tx);
  const { periode, phase } = await periodeDe(tx, annee);
  const moi = await employeDuCompte(tx, user.userId);
  const dirige = await dirigeLaDCH(tx, moi);
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    direction: string | null;
    direction_nom: string | null;
    auto_transmise_le: string | null;
    evaluation_commencee: boolean;
    evaluation_transmise_le: string | null;
    envoyee_n2_le: string | null;
    validee_le: string | null;
    reservee_validee_le: string | null;
    n2_apres_signature: boolean;
    commentaires_n2_le: string | null;
    reprise_n2_le: string | null;
    transmise_le: string | null;
    n1_id: string | null;
    n1_prenom: string | null;
    n1_nom: string | null;
    n1_poste: string | null;
    n2_prenom: string | null;
    n2_nom: string | null;
    n2_poste: string | null;
    identite_figee: unknown;
    une_fiche_transmise: boolean;
    objectifs_corriges_le: string | null;
    avant_la_correction: unknown;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste,
           ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')} AS direction,
           ${directionDeLUnite(sql`a.org_unit_id`, 'name')} AS direction_nom,
           f.auto_transmise_le::date::text AS auto_transmise_le,
           -- Le N+1 a écrit : l'évaluation, ou la partie réservée seule.
           (f.evaluation IS NOT NULL OR f.reservee IS NOT NULL) IS TRUE AS evaluation_commencee,
           f.evaluation_transmise_le::date::text AS evaluation_transmise_le,
           f.envoyee_n2_le::date::text AS envoyee_n2_le,
           f.validee_le::date::text AS validee_le,
           f.reservee_validee_le::date::text AS reservee_validee_le,
           f.n2_apres_signature IS TRUE AS n2_apres_signature,
           f.commentaires_n2_transmis_le::date::text AS commentaires_n2_le,
           f.reprise_n2_le::date::text AS reprise_n2_le,
           f.transmise_dch_le::date::text AS transmise_le,
           n1.id AS n1_id,
           p1.given_name AS n1_prenom, p1.family_name AS n1_nom, a1.position_title AS n1_poste,
           p2.given_name AS n2_prenom, p2.family_name AS n2_nom, a2.position_title AS n2_poste,
           f.identite_figee,
           f.objectifs_corriges_le::date::text AS objectifs_corriges_le,
           f.avant_la_correction,
           EXISTS (SELECT 1 FROM fiches_entretien t
                    WHERE t.employee_id = e.id AND t.transmise_dch_le IS NOT NULL)
             AS une_fiche_transmise
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      LEFT JOIN employees n1 ON n1.id = ${EVALUATEUR}
      LEFT JOIN persons p1 ON p1.id = n1.person_id
      LEFT JOIN assignments a1 ON a1.employee_id = n1.id AND a1.validity @> CURRENT_DATE
      -- Le N+2 : la personne gardée avec la fiche, à qui le N+1 l'envoie,
      -- ou qui en a la copie finale, au poste du jour de son arrivée ou de
      -- la transmission à la DCH ; sinon le N+2 d'aujourd'hui, en activité
      -- (ADR-0347, ADR-0417). Partie à la DCH sans N+2, la fiche n'en a pas.
      LEFT JOIN fiches_entretien f1 ON f1.employee_id = n1.id AND f1.annee = ${annee}
      LEFT JOIN employees n2
             ON n2.id = CASE WHEN f.envoyee_n2_a IS NOT NULL THEN f.envoyee_n2_a
                             WHEN f.transmise_dch_le IS NULL THEN ${N2} END
            AND n2.id <> e.id
            AND (f.envoyee_n2_a IS NOT NULL
                 OR (n2.status = 'active' AND NOT ${nonEvalue(sql`n2`, annee)}))
      LEFT JOIN persons p2 ON p2.id = n2.person_id
      LEFT JOIN assignments a2 ON a2.employee_id = n2.id
                              AND a2.validity @> COALESCE(f.envoyee_n2_le::date,
                                                          f.transmise_dch_le::date, CURRENT_DATE)
     WHERE ${evaluable(sql`e`, annee)}
     ORDER BY p.family_name, p.given_name`);
  return {
    annee,
    periode,
    phase,
    // Le bilan des évaluateurs (ADR-0379) : les N+1 des fiches, sans
    // doublon, avec leur direction d'aujourd'hui.
    evaluateurs: await evaluateursDuSuivi(
      tx,
      rows.flatMap((r) => (r.n1_id && r.n1_nom ? [r.n1_id] : [])),
    ),
    fiches: rows.map((r) => {
      // Transmise, la fiche garde le poste, la direction et l'évaluateur du
      // jour de sa transmission, même si l'unité change de nom ou disparaît
      // ensuite (ADR-0314, ADR-0318). Avant, la ligne suit l'organigramme du
      // jour.
      const lue =
        r.transmise_le && r.identite_figee ? identiteFigeeSchema.safeParse(r.identite_figee) : null;
      const figee = lue?.success ? lue.data.agent : null;
      const n1 = figee
        ? figee.evaluateur
        : r.n1_nom
          ? { prenom: r.n1_prenom!, nom: r.n1_nom, poste: r.n1_poste }
          : null;
      const parcours: FaitsDuParcours = {
        autoTransmiseLe: r.auto_transmise_le,
        evaluationCommencee: r.evaluation_commencee,
        evaluationTransmiseLe: r.evaluation_transmise_le,
        valideeLe: r.validee_le,
        reserveeValideeLe: r.reservee_validee_le,
        n2ApresSignature: r.n2_apres_signature,
        envoyeeAuN2Le: r.envoyee_n2_le,
        commentairesDuN2Le: r.commentaires_n2_le,
        repriseAuN2Le: r.reprise_n2_le,
        transmiseALaDCHLe: r.transmise_le,
        objectifsCorrigesLe: r.objectifs_corriges_le,
        avantLaCorrection: avantLaCorrectionDe(r.avant_la_correction),
      };
      return {
        employeeId: r.id,
        prenom: r.prenom,
        nom: r.nom,
        matricule: r.matricule,
        poste: figee ? figee.poste : r.poste,
        direction: figee ? figee.directionAbregee : r.direction,
        directionNom: figee ? figee.direction : r.direction_nom,
        n1: n1 ? { prenom: n1.prenom, nom: n1.nom, poste: n1.poste } : null,
        evaluateurId: r.n1_id && r.n1_nom ? r.n1_id : null,
        n2: r.n2_nom ? { prenom: r.n2_prenom!, nom: r.n2_nom, poste: r.n2_poste } : null,
        etape: etapeDe(parcours),
        parcours,
        transmiseLe: r.transmise_le,
        // La page d'un agent s'ouvre dès qu'une de ses fiches est transmise,
        // celle de l'année ou d'une année passée (ADR-0319). Sa propre fiche
        // ne s'ouvre pas depuis le suivi (ADR-0289), sauf pour la personne
        // qui dirige la DCH (ADR-0311).
        ouvrable: r.une_fiche_transmise && (r.id !== moi || dirige),
      };
    }),
  };
}

/**
 * Les évaluateurs du suivi (ADR-0379), sans doublon, par ordre
 * alphabétique : leur nom, leur poste et leur direction d'aujourd'hui. Une
 * requête à part : la direction se cherche par évaluateur, non par fiche.
 */
async function evaluateursDuSuivi(tx: Tx, ids: readonly string[]): Promise<EvaluateurDuSuivi[]> {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return [];
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    poste: string | null;
    direction: string | null;
    direction_nom: string | null;
  }>(sql`
    SELECT v.id, p.given_name AS prenom, p.family_name AS nom, a.position_title AS poste,
           ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')} AS direction,
           ${directionDeLUnite(sql`a.org_unit_id`, 'name')} AS direction_nom
      FROM employees v
      JOIN persons p ON p.id = v.person_id
      LEFT JOIN assignments a ON a.employee_id = v.id AND a.validity @> CURRENT_DATE
     WHERE v.id = ANY(${`{${uniques.join(',')}}`}::uuid[])
     ORDER BY p.family_name, p.given_name`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    poste: r.poste,
    direction: r.direction,
    directionNom: r.direction_nom,
  }));
}

/**
 * La synthèse des évaluations de l'année (ADR-0332), réservée à la personne
 * qui dirige la DCH : chaque fiche de l'année transmise à la DCH, avec ce
 * que l'agent s'est donné à l'auto-évaluation et ce que le N+1 a retenu,
 * puis les comptes de l'évaluation des personnes qui dirigent une
 * direction, dès la première réponse (ADR-0344, ADR-0349).
 */
export async function syntheseDans(
  tx: Tx,
  enc: EncryptionService,
  user: SessionUser,
): Promise<SyntheseDesEvaluations> {
  reserveALaDCH(user);
  if (!(await dirigeLaDCH(tx, await employeDuCompte(tx, user.userId)))) {
    problem(
      403,
      'campagne.synthese_reservee',
      'La synthèse des évaluations est réservée à la personne qui dirige la DCH',
    );
  }
  const annee = await anneeDeLaCampagne(tx);
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    personnel: PersonnelDeLaFiche | null;
    poste: string | null;
    direction: string | null;
    direction_nom: string | null;
    objectifs: unknown;
    auto: unknown;
    evaluation: unknown;
    encadre_une_equipe: boolean | null;
    identite_figee: unknown;
    evaluateur_prenom: string | null;
    evaluateur_nom: string | null;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.personnel,
           a.position_title AS poste,
           ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')} AS direction,
           ${directionDeLUnite(sql`a.org_unit_id`, 'name')} AS direction_nom,
           f.objectifs, f.auto, f.evaluation, f.encadre_une_equipe, f.identite_figee,
           pv.given_name AS evaluateur_prenom, pv.family_name AS evaluateur_nom
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      -- Transmise à la DCH, la fiche reste à qui l'a transmise (ADR-0289).
      LEFT JOIN employees v ON v.id = ${EVALUATEUR}
      LEFT JOIN persons pv ON pv.id = v.person_id
     WHERE ${evaluable(sql`e`, annee)} AND f.transmise_dch_le IS NOT NULL
     ORDER BY p.family_name, p.given_name`);
  return {
    annee,
    agents: (await suiviEnBref(tx, annee)).fiches,
    fiches: rows.map(ficheDeLaSynthese),
    // Dès la première réponse, pendant l'auto-évaluation aussi (ADR-0349).
    directeurs: await directeursPercus(tx, enc, user.tenantId, annee),
  };
}

/** Une fiche transmise, lue pour la synthèse : l'identité du jour de sa transmission. */
function ficheDeLaSynthese(r: {
  id: string;
  prenom: string;
  nom: string;
  personnel: PersonnelDeLaFiche | null;
  poste: string | null;
  direction: string | null;
  direction_nom: string | null;
  objectifs: unknown;
  auto: unknown;
  evaluation: unknown;
  encadre_une_equipe: boolean | null;
  identite_figee: unknown;
  evaluateur_prenom: string | null;
  evaluateur_nom: string | null;
}): FicheDeLaSynthese {
  const lue = r.identite_figee ? identiteFigeeSchema.safeParse(r.identite_figee) : null;
  const figee = lue?.success ? lue.data.agent : null;
  const lus = objectifEvalueSchema.array().safeParse(r.objectifs ?? []);
  const objectifs = lus.success ? lus.data : [];
  const autoLue = r.auto ? autoEvaluationSchema.partial().safeParse(r.auto) : null;
  const auto = autoLue?.success ? autoEvaluationRelue(autoLue.data) : autoEvaluationVide();
  const evaluationLue = r.evaluation
    ? evaluationDuN1Schema.partial().safeParse(r.evaluation)
    : null;
  const evaluation = evaluationLue?.success
    ? { ...evaluationDuN1Vide(), ...evaluationLue.data }
    : evaluationDuN1Vide();
  // La grille de la fiche est figée à la transmission de l'évaluation.
  const encadre = r.encadre_une_equipe ?? false;
  const deLAgent = noteDeLAgent(objectifs, auto, encadre);
  const duN1 = noteObtenue(objectifs, evaluation, encadre);
  const grille = competencesDe(encadre);
  const niveauxDe = (niveaux: Partial<Record<CleDeCompetence, Niveau | null>>) =>
    Object.fromEntries(
      grille.flatMap((c) => {
        const niveau = niveaux[c.cle];
        return niveau ? [[c.cle, niveau]] : [];
      }),
    ) as Partial<Record<CleDeCompetence, Niveau>>;
  return {
    employeeId: r.id,
    prenom: figee ? figee.prenom : r.prenom,
    nom: figee ? figee.nom : r.nom,
    poste: figee ? figee.poste : r.poste,
    direction: figee ? figee.directionAbregee : r.direction,
    directionNom: figee ? figee.direction : r.direction_nom,
    personnel: personnelDeLaFiche(figee ? figee.personnel : r.personnel),
    encadre,
    note: { agent: deLAgent.note, n1: duN1.note },
    parts: Object.fromEntries(
      duN1.parts.map((p) => [
        p.part,
        { agent: deLAgent.parts.find((a) => a.part === p.part)?.note ?? null, n1: p.note },
      ]),
    ),
    niveaux: { agent: niveauxDe(auto.competences), n1: niveauxDe(evaluation.competences) },
    // Les besoins en formation du N+1, sans les lignes vides (ADR-0367).
    formations: evaluation.formations
      .map((f) => f.intitule.replace(/\s+/g, ' ').trim())
      .filter((intitule) => intitule !== ''),
    // L'évaluateur du jour de la transmission, comme au suivi ; sans
    // identité figée, la personne qui a transmis la fiche (ADR-0368).
    evaluateur: figee
      ? figee.evaluateur && { prenom: figee.evaluateur.prenom, nom: figee.evaluateur.nom }
      : r.evaluateur_nom
        ? { prenom: r.evaluateur_prenom ?? '', nom: nomDeFamille(r.evaluateur_nom) }
        : null,
  };
}

/**
 * Les personnes évaluées dans l'année, par ordre alphabétique, et les
 * comptes de leurs réponses (ADR-0344). La direction : celle que chaque
 * personne dirige aujourd'hui (une seule par responsable), la Direction
 * générale pour le DG ; sinon celle dont elle assure l'intérim (ADR-0384) ;
 * sinon celle de son affectation.
 */
async function directeursPercus(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
): Promise<DirecteurPercu[]> {
  const comptes = await lireLesComptes(tx, enc, tenantId, annee);
  if (comptes.size === 0) return [];
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    genre: Gender | null;
    direction: string | null;
    direction_nom: string | null;
    interim: boolean;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, p.gender AS genre,
           COALESCE(dirigee.short_name,
                    ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')}) AS direction,
           COALESCE(dirigee.name, ${directionDeLUnite(sql`a.org_unit_id`, 'name')}) AS direction_nom,
           COALESCE(dirigee.interim, false) AS interim
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      -- La direction dirigée en titre d'abord, sinon celle de l'intérim :
      -- l'intérim ne vaut que sans responsable (ADR-0362).
      LEFT JOIN LATERAL (
        SELECT u.short_name, u.name, u.manager_employee_id IS NULL AS interim
          FROM org_units u
         WHERE (u.manager_employee_id = e.id OR u.interim_employee_id = e.id)
           AND u.unit_type = 'direction' AND u.deleted_at IS NULL
         ORDER BY u.manager_employee_id IS NULL
         LIMIT 1
      ) dirigee ON true
     WHERE e.id = ANY(${`{${[...comptes.keys()].join(',')}}`}::uuid[])
       -- Décochée dans « Qui évalue qui », la personne n'est pas évaluée
       -- cette année : ses réponses ne s'affichent pas (ADR-0365).
       AND NOT ${nonEvalue(sql`e`, annee)}
     ORDER BY p.family_name, p.given_name`);
  return rows.flatMap((r) => {
    const c = comptes.get(r.id);
    return c && c.reponses > 0
      ? [
          {
            employeeId: r.id,
            prenom: r.prenom,
            nom: r.nom,
            genre: r.genre,
            direction: r.direction,
            directionNom: r.direction_nom,
            interim: r.interim,
            reponses: c.reponses,
            niveaux: c.niveaux,
          },
        ]
      : [];
  });
}

/**
 * L'étape d'une fiche, pour les nombres du suivi de la DCH. L'auto-évaluation
 * est faite ou ne l'est pas : un brouillon ne compte pas (ADR-0226). Le
 * statut de la fiche de suivi se lit des mêmes faits (ADR-0347).
 */
/** L'historique d'une fiche rendue par une correction des objectifs (ADR-0441), tel que la base le garde. */
function avantLaCorrectionDe(lu: unknown): AvantLaCorrection | null {
  if (!lu || typeof lu !== 'object' || Array.isArray(lu)) return null;
  const jours = Object.entries(lu).filter(
    (e): e is [keyof AvantLaCorrection, string] =>
      JOURS_AVANT_LA_CORRECTION.has(e[0]) &&
      typeof e[1] === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(e[1]),
  );
  return jours.length > 0 ? Object.fromEntries(jours) : null;
}

const JOURS_AVANT_LA_CORRECTION: ReadonlySet<string> = new Set([
  'autoTransmiseLe',
  'evaluationTransmiseLe',
  'valideeLe',
  'commentairesDuN2Le',
  'transmiseALaDCHLe',
] satisfies (keyof AvantLaCorrection)[]);

function etapeDe(f: FaitsDuParcours): EtapeDeLaFiche {
  if (f.transmiseALaDCHLe) return 'transmise';
  if (!f.autoTransmiseLe) return 'auto_non_faite';
  if (!f.evaluationTransmiseLe) return 'chez_le_n1';
  // Validée des deux, la fiche arrive chez le N+2 quand le N+1 le lui
  // envoie ; sinon, elle part à la DCH (ADR-0417).
  return f.envoyeeAuN2Le && !f.commentairesDuN2Le && !f.repriseAuN2Le
    ? 'chez_le_n2'
    : 'en_signature';
}

/**
 * Une fiche transmise, et ce que le PDF imprime en plus : le jour de la
 * signature du N+1, la prise du poste, le jour.
 */
interface FicheLueParLaDCH {
  fiche: FichePourLaDCH;
  /** AAAA-MM-JJ : cf. signatureDuN1. */
  signatureDuN1: string | null;
  /** AAAA-MM-JJ. */
  posteDepuis: string | null;
  aujourdhui: string;
}

/** Ce que le PDF complet imprime d'une fiche, partie réservée comprise. */
interface FicheDuPdfComplet {
  fiche: Pick<
    FichePourLaDCH,
    | 'annee'
    | 'agent'
    | 'objectifs'
    | 'fiche'
    | 'evaluationTransmiseLe'
    | 'valideeLe'
    | 'evaluePar'
    | 'n2'
    | 'commentairesDuN2'
  >;
  /** AAAA-MM-JJ : cf. signatureDuN1. */
  signatureDuN1: string | null;
  /** AAAA-MM-JJ. */
  posteDepuis: string | null;
  aujourdhui: string;
}

/**
 * Le jour de la signature du N+1 sur la fiche (ADR-0417) : sa validation de
 * la partie réservée, qui vient clore la fiche validée par l'agent ;
 * donnée avant celle de l'agent, la signature prend le jour de l'agent.
 * Partie à la DCH avant l'ADR-0417, la fiche était signée du N+1 à la
 * transmission de l'évaluation (ADR-0289). `null` : pas encore.
 */
function signatureDuN1(
  f: Pick<
    FicheDeLAnnee,
    'evaluationTransmiseLe' | 'valideeLe' | 'reserveeValideeLe' | 'transmiseALaDCHLe'
  >,
): string | null {
  if (f.reserveeValideeLe) {
    if (!f.valideeLe) return null;
    return f.valideeLe > f.reserveeValideeLe ? f.valideeLe : f.reserveeValideeLe;
  }
  return f.transmiseALaDCHLe ? f.evaluationTransmiseLe : null;
}

/**
 * La personne qui dirige la DCH lit sa propre fiche depuis le suivi, en
 * entier, partie réservée comprise : le suivi relève de sa responsabilité
 * (ADR-0311).
 */
async function dirigeLaDCH(tx: Tx, moi: string | null): Promise<boolean> {
  return moi !== null && (await directionDuPersonnel(tx))?.directeurEmployeeId === moi;
}

/**
 * La fiche d'un agent, transmise à la DCH, en entier ; avant, la DCH ne la
 * lit pas. Sa propre fiche non plus : la partie réservée à la hiérarchie et
 * les commentaires du N+2 ne sont pas pour l'agent, membre de la DCH ou non
 * (ADR-0268, ADR-0289). Seule exception, la personne qui dirige la DCH
 * (ADR-0311). L'année de la campagne, ou celle que le dossier de l'agent
 * demande (ADR-0313).
 */
async function ficheDeLaDCHDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  anneeVoulue?: number,
): Promise<FicheLueParLaDCH> {
  reserveALaDCH(user);
  const annee = anneeVoulue ?? (await anneeDeLaCampagne(tx));
  const moi = await employeDuCompte(tx, user.userId);
  if ((await saPropreFiche(tx, user.userId, employeeId)) && !(await dirigeLaDCH(tx, moi))) {
    problem(403, 'campagne.sa_propre_fiche', 'Votre propre fiche ne s’ouvre pas depuis le suivi');
  }
  const annuelle = await ficheDeLAnnee(tx, employeeId, annee);
  if (!annuelle.transmiseALaDCHLe) {
    problem(409, 'campagne.fiche_non_transmise', 'La fiche n’est pas encore transmise à la DCH');
  }
  return lectureDeLaDCH(tx, employeeId, annee, annuelle, annuelle.transmiseALaDCHLe);
}

/**
 * Ce que la DCH lit d'une fiche transmise : la fiche entière, et de quoi la
 * signer. `transmiseLe` : le jour de sa transmission à la DCH.
 */
async function lectureDeLaDCH(
  tx: Tx,
  employeeId: string,
  annee: number,
  annuelle: FicheDeLAnnee,
  transmiseLe: string,
): Promise<FicheLueParLaDCH> {
  const { agent, posteDepuis, aujourdhui } = await identiteDeLaFiche(
    tx,
    employeeId,
    annee,
    annuelle,
  );
  return {
    fiche: {
      annee,
      agent,
      objectifs: annuelle.objectifs,
      fiche: await ficheCompleteDe(tx, employeeId, annee, annuelle),
      autoTransmiseLe: agent.auto?.transmiseLe ?? null,
      evaluationTransmiseLe: annuelle.evaluationTransmiseLe,
      valideeLe: annuelle.valideeLe,
      evaluePar: annuelle.signataireN1,
      n2: await n2DeLaFiche(tx, employeeId, annee, annuelle),
      commentairesDuN2: annuelle.commentairesDuN2,
      repriseAuN2Le: annuelle.commentairesDuN2 ? null : annuelle.repriseAuN2Le,
      transmiseLe,
      transmisePar: annuelle.transmisePar,
    },
    signatureDuN1: signatureDuN1(annuelle),
    posteDepuis,
    aujourdhui,
  };
}

/** L'archive des fiches, prête à s'écrire (ADR-0419). */
export interface ArchiveDesFiches {
  /** « Évaluation annuelle 2026.zip ». */
  nom: string;
  /** Le nombre de fiches qu'elle porte. */
  fiches: number;
  /** Écrit l'archive ; faux si le demandeur est parti en route. */
  ecrire(sortie: SortieDeLArchive): Promise<boolean>;
}

/**
 * Les fiches de l'année transmises à la DCH, lues pour l'archive (ADR-0419) :
 * chacune avec son dossier et son nom de fichier, tirés de l'identité figée
 * à sa transmission (ADR-0314). Sa propre fiche n'y est pas, par la
 * personne et non par le dossier (ADR-0393), sauf pour la personne qui
 * dirige la DCH (ADR-0311).
 */
async function fichesDeLArchiveDans(
  tx: Tx,
  user: SessionUser,
): Promise<{ annee: number; fiches: FicheDeLArchive<DonneesDeLaFiche>[] }> {
  reserveALaDCH(user);
  const annee = await anneeDeLaCampagne(tx);
  const moi = await employeDuCompte(tx, user.userId);
  const soi = (await dirigeLaDCH(tx, moi))
    ? new Set<string>()
    : await dossiersDuCompte(tx, user.userId);
  const { rows } = await tx.execute<{ employee_id: string }>(sql`
    SELECT employee_id FROM fiches_entretien
     WHERE annee = ${annee} AND transmise_dch_le IS NOT NULL`);
  const sommet = await sommetDeLOrganigramme(tx);
  const fiches: FicheDeLArchive<DonneesDeLaFiche>[] = [];
  for (const { employee_id: id } of rows) {
    if (soi.has(id)) continue;
    const annuelle = await ficheDeLAnnee(tx, id, annee);
    // Remise à zéro entre-temps, la fiche n'est plus à la DCH.
    if (!annuelle.transmiseALaDCHLe) continue;
    const lue = await lectureDeLaDCH(tx, id, annee, annuelle, annuelle.transmiseALaDCHLe);
    const a = lue.fiche.agent;
    fiches.push({
      dossier: dossierDeLaFiche(a, sommet),
      fichier: nomDuFichier(a),
      donnees: donneesDuPdf(lue),
    });
  }
  return { annee, fiches };
}

/** Le sommet de l'organigramme, la Direction générale : son nom et son sigle. */
async function sommetDeLOrganigramme(tx: Tx): Promise<Sommet | null> {
  const { rows } = await tx.execute<{ name: string; short_name: string | null }>(sql`
    SELECT name, short_name FROM org_units WHERE id = ${SOMMET}`);
  const r = rows[0];
  return r ? { nom: r.name, sigle: r.short_name } : null;
}

/** Le jour où l'agent a pris son poste actuel, et celui d'aujourd'hui : son ancienneté. */
async function prisePoste(
  tx: Tx,
  employeeId: string,
): Promise<{ posteDepuis: string | null; aujourdhui: string }> {
  const { rows } = await tx.execute<{ poste_depuis: string | null; aujourdhui: string }>(sql`
    SELECT (SELECT lower(a.validity)::text FROM assignments a
             WHERE a.employee_id = ${employeeId} AND a.validity @> CURRENT_DATE
             LIMIT 1) AS poste_depuis,
           CURRENT_DATE::text AS aujourdhui`);
  return { posteDepuis: rows[0]?.poste_depuis ?? null, aujourdhui: rows[0]!.aujourdhui };
}

// ──────────────────────────────────────────────── l'identité figée (ADR-0314)

/**
 * L'agent tel que sa fiche le présente : son identité figée le jour où la
 * fiche est partie à la DCH ; avant, celle du jour.
 */
async function agentDeLaFiche(
  tx: Tx,
  employeeId: string,
  annee: number,
  annuelle: FicheDeLAnnee,
): Promise<AgentDeLaCampagne> {
  const agent = await ficheDe(tx, employeeId, annee);
  return annuelle.identiteFigee ? { ...agent, ...annuelle.identiteFigee.agent } : agent;
}

/** L'agent, et le début de son poste et le jour qui arrêtent son ancienneté, sur sa fiche. */
async function identiteDeLaFiche(
  tx: Tx,
  employeeId: string,
  annee: number,
  annuelle: FicheDeLAnnee,
): Promise<{ agent: AgentDeLaCampagne; posteDepuis: string | null; aujourdhui: string }> {
  const agent = await agentDeLaFiche(tx, employeeId, annee, annuelle);
  const figee = annuelle.identiteFigee;
  return {
    agent,
    ...(figee
      ? { posteDepuis: figee.posteDepuis, aujourdhui: figee.aujourdhui }
      : await prisePoste(tx, employeeId)),
  };
}

/**
 * Fige l'identité de l'agent sur sa fiche, telle que la fiche la présente
 * ce jour : son nom, son poste, sa catégorie, sa direction, son N+1, son
 * ancienneté. Une fiche déjà figée ne change plus.
 */
async function figerLIdentite(tx: Tx, employeeId: string, annee: number): Promise<void> {
  const a = await ficheDe(tx, employeeId, annee);
  const { posteDepuis, aujourdhui } = await prisePoste(tx, employeeId);
  const figee: IdentiteFigee = {
    agent: {
      prenom: a.prenom,
      nom: a.nom,
      matricule: a.matricule,
      poste: a.poste,
      personnel: a.personnel,
      direction: a.direction,
      directionAbregee: a.directionAbregee,
      departement: a.departement,
      service: a.service,
      projet: a.projet,
      email: a.email,
      evaluateur: a.evaluateur,
    },
    posteDepuis,
    aujourdhui,
  };
  await tx.execute(sql`
    UPDATE fiches_entretien SET identite_figee = ${JSON.stringify(figee)}::jsonb
     WHERE employee_id = ${employeeId} AND annee = ${annee} AND identite_figee IS NULL`);
}

/**
 * Les fiches transmises à la DCH avant que l'identité ne se fige à la
 * transmission : la veille les fige, avec les données du jour de son
 * passage. Les suivantes se figent en partant à la DCH.
 */
export async function figerLesFichesTransmises(tx: Tx, tenantId: string): Promise<number> {
  const { rows } = await tx.execute<{ employee_id: string; annee: number }>(sql`
    SELECT employee_id, annee FROM fiches_entretien
     WHERE tenant_id = ${tenantId} AND transmise_dch_le IS NOT NULL AND identite_figee IS NULL
     ORDER BY transmise_dch_le
     LIMIT 200`);
  for (const r of rows) await figerLIdentite(tx, r.employee_id, r.annee);
  return rows.length;
}

/** L'agent tel que le PDF de sa fiche le présente. */
function agentDuPdf(
  a: AgentDeLaCampagne,
  posteDepuis: string | null,
  aujourdhui: string,
): DonneesDeLaFiche['agent'] {
  return {
    prenom: a.prenom,
    nom: a.nom,
    fonction: a.poste,
    matricule: a.matricule,
    direction: a.direction,
    departement: a.departement,
    service: a.service,
    // L'acronyme du projet, sinon son nom (ADR-0366).
    projet: a.projet ? (a.projet.sigle ?? a.projet.nom) : null,
    anciennete: posteDepuis ? ancienneteEnLettres(posteDepuis, aujourdhui) : null,
    posteDepuis,
  };
}

/**
 * Ce que le PDF imprime d'une fiche transmise : la version complète, partie
 * réservée comprise, avec les validations en ligne. La date de l'entretien
 * est celle que le N+1 a confirmée (ADR-0265) ; sur une fiche transmise
 * avant, le PDF la laisse à fixer.
 */
function donneesDuPdf({
  fiche: f,
  signatureDuN1: n1Le,
  posteDepuis,
  aujourdhui,
}: FicheDuPdfComplet): DonneesDeLaFiche {
  const a = f.agent;
  // La personne qui a transmis l'évaluation la signe, même après un
  // changement de poste ou un départ de l'APIX (ADR-0289).
  const n1 = f.evaluePar ?? a.evaluateur;
  const c = f.commentairesDuN2;
  const n2 = c?.par ?? f.n2;
  return {
    annee: f.annee,
    personnel: personnelDeLaFiche(a.personnel),
    encadreUneEquipe: f.fiche.encadreUneEquipe,
    agent: agentDuPdf(a, posteDepuis, aujourdhui),
    n1: n1 ? { prenom: n1.prenom, nom: n1.nom, fonction: n1.poste } : null,
    dateDeLEntretien: f.fiche.evaluation.dateDeLEntretien,
    objectifs: f.objectifs,
    auto: f.fiche.auto,
    evaluation: f.fiche.evaluation,
    reservee: f.fiche.reservee,
    validations: { n1: n1Le, agent: f.valideeLe },
    commentairesDeLAgent: f.fiche.commentairesDeLAgent,
    n2:
      c && n2
        ? { prenom: n2.prenom, nom: n2.nom, fonction: n2.poste, le: c.le, commentaires: c.texte }
        : null,
  };
}

/**
 * La fiche complète d'un agent, en PDF, pour qui la lit en entier, partie
 * réservée comprise : son N+1 et son N+2 (ADR-0279), comme la DCH. Les
 * commentaires du N+2 n'y figurent qu'une fois transmis, jamais leur
 * brouillon.
 */
async function pdfCompletDe(
  tx: Tx,
  employeeId: string,
  annee: number,
  annuelle: FicheDeLAnnee,
): Promise<DonneesDeLaFiche> {
  const { agent, posteDepuis, aujourdhui } = await identiteDeLaFiche(
    tx,
    employeeId,
    annee,
    annuelle,
  );
  const n2 = await n2DeLaFiche(tx, employeeId, annee, annuelle);
  return donneesDuPdf({
    fiche: {
      annee,
      agent,
      objectifs: annuelle.objectifs,
      fiche: await ficheCompleteDe(tx, employeeId, annee, annuelle),
      evaluationTransmiseLe: annuelle.evaluationTransmiseLe,
      valideeLe: annuelle.valideeLe,
      evaluePar: annuelle.signataireN1,
      n2,
      commentairesDuN2: annuelle.commentairesDuN2,
    },
    signatureDuN1: signatureDuN1(annuelle),
    posteDepuis,
    aujourdhui,
  });
}

// ──────────────────────────────────────────────── l'administration (ADR-0222)

/** Les dates de l'évaluation et qui évalue qui : les comptes d'administration seulement. */
function reserveALAdministration(user: SessionUser): void {
  if (user.role !== 'admin') {
    problem(
      403,
      'campagne.administration_reservee',
      'L’administration de la campagne est réservée aux comptes d’administration',
    );
  }
}

/**
 * L'administration ne règle pas ce qui touche à sa propre évaluation
 * (ADR-0398) : un compte d'administration relié à un dossier d'agent ne
 * remet pas sa fiche à zéro, ne choisit ni ne retire sa participation, ne
 * choisit pas son évaluateur, ne se désigne évaluateur de personne. Il le
 * laisse à un autre compte d'administration.
 */
async function pasPourSoi(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  titre = 'Votre propre évaluation ne se règle pas depuis votre compte',
): Promise<void> {
  if (await saPropreFiche(tx, user.userId, employeeId)) {
    problem(
      403,
      'campagne.administration_de_soi',
      titre,
      'Un autre compte d’administration peut le faire.',
    );
  }
}

/** Les dossiers de la personne du compte : celui d'aujourd'hui, et ceux d'avant (ADR-0393). */
async function dossiersDuCompte(tx: Tx, userId: string): Promise<Set<string>> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT e.id FROM employees e JOIN persons p ON p.id = e.person_id
     WHERE p.user_id = ${userId}`);
  return new Set(rows.map((r) => r.id));
}

/** Une personne désignée, lue sous un préfixe de colonnes (`m_`, `c_`). */
const designee = (
  id: string | null,
  prenom: string | null,
  nom: string | null,
  matricule: string | null,
  poste: string | null,
): PersonneDesignee | null =>
  id && nom
    ? { employeeId: id, prenom: prenom ?? '', nom, matricule: matricule ?? '', poste }
    : null;

/**
 * Les agents à évaluer cette année, par ordre alphabétique : leur N+1 dans
 * l'organigramme, et le choix de l'administration pour la campagne, s'il y
 * en a un.
 */
async function administrationDans(tx: Tx, user: SessionUser): Promise<AdministrationDeLaCampagne> {
  reserveALAdministration(user);
  const annee = await anneeDeLaCampagne(tx);
  const { periode, phase } = await periodeDe(tx, annee);
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    direction: string | null;
    unite_id: string | null;
    m_id: string | null;
    m_prenom: string | null;
    m_nom: string | null;
    m_matricule: string | null;
    m_poste: string | null;
    m_unite_id: string | null;
    c_id: string | null;
    c_prenom: string | null;
    c_nom: string | null;
    c_matricule: string | null;
    c_poste: string | null;
    transmise: boolean;
    avancement: AvancementDeLaFiche | null;
    non_evalue: boolean;
    evaluateur_decoche: boolean;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste,
           ${directionDeLUnite(sql`a.org_unit_id`, 'short_name')} AS direction,
           a.org_unit_id AS unite_id,
           m.id AS m_id, pm.given_name AS m_prenom, pm.family_name AS m_nom,
           m.employee_number AS m_matricule, am.position_title AS m_poste,
           am.org_unit_id AS m_unite_id,
           c.id AS c_id, pc.given_name AS c_prenom, pc.family_name AS c_nom,
           c.employee_number AS c_matricule, ac.position_title AS c_poste,
           f.transmise_dch_le IS NOT NULL AS transmise,
           ${sql.raw(avancementDeLaFiche('f'))} AS avancement,
           ${nonEvalue(sql`e`, annee)} AS non_evalue,
           -- Son évaluateur décoché cette année : à remplacer (ADR-0365).
           (f.transmise_dch_le IS NULL AND EXISTS (
              SELECT 1 FROM agents_non_evalues x
               WHERE x.employee_id = ${EVALUATEUR} AND x.annee = ${annee})) AS evaluateur_decoche
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      LEFT JOIN employees m ON m.id = e.manager_employee_id
      LEFT JOIN persons pm ON pm.id = m.person_id
      LEFT JOIN assignments am ON am.employee_id = m.id AND am.validity @> CURRENT_DATE
      LEFT JOIN employees c ON c.id = f.evaluateur_employee_id
      LEFT JOIN persons pc ON pc.id = c.person_id
      LEFT JOIN assignments ac ON ac.employee_id = c.id AND ac.validity @> CURRENT_DATE
     WHERE ${dansLaCampagne(sql`e`)}
     ORDER BY p.family_name, p.given_name`);
  const suivante = annee + 1;
  const plan = await lireLePlan(tx);
  return {
    annee,
    periode,
    phase,
    objectifs: { annee: suivante, ...(await periodeDesObjectifsDe(tx, suivante)) },
    agents: rows.map((r): EvaluateurDeLAgent => ({
      employeeId: r.id,
      prenom: r.prenom,
      nom: r.nom,
      matricule: r.matricule,
      poste: r.poste,
      direction: r.direction,
      unite: uniteDuPlan(plan, r.unite_id),
      uniteDuN1: r.m_id
        ? placementSousLeN1(plan, {
            agentId: r.id,
            uniteDeLAgent: r.unite_id,
            n1Id: r.m_id,
            uniteDuN1: r.m_unite_id,
          }).rejoint
        : null,
      organigramme: designee(r.m_id, r.m_prenom, r.m_nom, r.m_matricule, r.m_poste),
      choisi: designee(r.c_id, r.c_prenom, r.c_nom, r.c_matricule, r.c_poste),
      transmise: r.transmise,
      avancement: r.avancement,
      evalue: !r.non_evalue,
      evaluateurDecoche: r.evaluateur_decoche,
    })),
  };
}

/**
 * Les dates de l'évaluation de l'année : le début, la fin de
 * l'auto-évaluation, la fin. La période commence dans l'année évaluée ou
 * la suivante, comme sur la plateforme de base, et finit avant la fixation
 * des objectifs de l'année suivante (ADR-0274).
 */
async function fixerLesDatesDans(tx: Tx, user: SessionUser, d: DatesDeLaCampagne): Promise<void> {
  reserveALAdministration(user);
  const annee = await anneeDeLaCampagne(tx);
  const debut = Number(d.du.slice(0, 4));
  if (debut < annee || debut > annee + 1) {
    problem(
      422,
      'campagne.dates_hors_annee',
      `La période de l’évaluation ${annee} doit commencer en ${annee} ou en ${annee + 1}`,
    );
  }
  const { periode: objectifs } = await periodeDesObjectifsDe(tx, annee + 1);
  if (objectifs && d.au >= objectifs.du) {
    problem(
      422,
      'campagne.evaluation_apres_les_objectifs',
      `L’évaluation ${annee} doit finir avant le début de la fixation des objectifs ${annee + 1} (${dateEnLettres(objectifs.du)})`,
    );
  }
  await tx.execute(sql`
    INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
    VALUES (${uuidv7()}, ${user.tenantId}, ${annee}, ${d.du}, ${d.autoAu}, ${d.au})
    ON CONFLICT (tenant_id, annee) DO UPDATE
       SET du = EXCLUDED.du, auto_au = EXCLUDED.auto_au, au = EXCLUDED.au, updated_at = now()`);
}

/**
 * La remise à zéro d'une fiche par l'administration (ADR-0271), sur un agent
 * de la campagne : ce que la campagne y a écrit s'efface, comme avec la
 * commande pnpm campagne:reinitialiser (ADR-0270).
 */
async function remettreAZeroDans(tx: Tx, user: SessionUser, employeeId: string): Promise<void> {
  reserveALAdministration(user);
  await pasPourSoi(tx, user, employeeId);
  const annee = await anneeDeLaCampagne(tx);
  const { rows } = await tx.execute(
    sql`SELECT 1 FROM employees e WHERE e.id = ${employeeId} AND ${evaluable(sql`e`, annee)}`,
  );
  if (rows.length === 0) {
    problem(404, 'campagne.agent_introuvable', 'Agent introuvable parmi les agents de la campagne');
  }
  const { rows: remises } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET ${sql.raw(REMISE_A_ZERO)}, updated_at = now()
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}
       AND ${sql.raw(ficheCommencee('f'))}
    RETURNING f.id`);
  // Ses annonces quittent les cloches (ADR-0373).
  await retirerLesAnnonces(
    tx,
    remises.map((r) => r.id),
  );
}

/**
 * Toute la campagne de l'année réinitialisée par l'administration
 * (ADR-0455), comme avec la commande pnpm campagne:reinitialiser sans
 * --agent (ADR-0270) : chaque fiche commencée repart de zéro, ses annonces
 * quittent les cloches, et l'évaluation des capacités managériales de
 * l'année s'efface, brouillons et comptes compris (ADR-0344). Restent les
 * objectifs, les évaluateurs, la participation, les dates et les comptes ;
 * le journal d'audit garde ce que chaque fiche contenait.
 *
 * Deux refus, avant tout effacement : la page affichait une autre année
 * que celle de la campagne ; le compte est relié à un dossier dont la fiche
 * est commencée, que la réinitialisation effacerait (ADR-0398). Rend le
 * nombre de fiches remises à zéro.
 */
async function reinitialiserLaCampagneDans(
  tx: Tx,
  user: SessionUser,
  anneeAffichee: number,
): Promise<number> {
  reserveALAdministration(user);
  const annee = await anneeDeLaCampagne(tx);
  if (anneeAffichee !== annee) {
    problem(
      409,
      'campagne.autre_annee',
      `La campagne en cours est celle de ${annee}`,
      'Rechargez la page : rien n’a été effacé.',
    );
  }
  // Pas d'attente derrière un verrou : une fiche qui s'écrit à cet instant
  // le dit vite (503, à refaire), et rien ne s'efface.
  await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
  const soi = [...(await dossiersDuCompte(tx, user.userId))];
  if (soi.length > 0) {
    const { rows } = await tx.execute(sql`
      SELECT 1 FROM fiches_entretien f
       WHERE f.employee_id = ANY(${`{${soi.join(',')}}`}::uuid[]) AND f.annee = ${annee}
         AND ${sql.raw(ficheCommencee('f'))}`);
    if (rows.length > 0) {
      problem(
        403,
        'campagne.administration_de_soi',
        'Votre propre fiche est commencée : la réinitialisation l’effacerait',
        'Un autre compte d’administration peut réinitialiser la campagne.',
      );
    }
  }
  const { rows: remises } = await tx.execute<{ id: string }>(sql`
    UPDATE fiches_entretien f
       SET ${sql.raw(REMISE_A_ZERO)}, updated_at = now()
     WHERE f.tenant_id = ${user.tenantId} AND f.annee = ${annee}
       AND ${sql.raw(ficheCommencee('f'))}
    RETURNING f.id`);
  // Leurs annonces quittent les cloches (ADR-0373) ; leurs courriels encore
  // en file ne partent plus (ADR-0299).
  await retirerLesAnnonces(
    tx,
    remises.map((r) => r.id),
  );
  await tx.execute(sql`
    DELETE FROM evaluation_des_directeurs_reponses
     WHERE tenant_id = ${user.tenantId} AND annee = ${annee}`);
  await tx.execute(sql`
    DELETE FROM evaluation_des_directeurs_resultats
     WHERE tenant_id = ${user.tenantId} AND annee = ${annee}`);
  return remises.length;
}

/**
 * Un agent coché ou décoché dans « Qui évalue qui » (ADR-0365). Décochée,
 * la personne sort de l'évaluation de l'année : pas d'auto-évaluation,
 * personne pour l'évaluer, et un compte fermé pendant la campagne. Ce que
 * sa fiche contient déjà reste, et revient quand la case est recochée. Une
 * fiche transmise à la DCH ne sort plus de l'évaluation.
 */
async function fixerLaParticipationDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  evalue: boolean,
): Promise<void> {
  reserveALAdministration(user);
  await pasPourSoi(tx, user, employeeId);
  const annee = await anneeDeLaCampagne(tx);
  const { rows } = await tx.execute<{ transmise: boolean }>(sql`
    SELECT f.transmise_dch_le IS NOT NULL AS transmise
      FROM employees e
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE e.id = ${employeeId} AND ${dansLaCampagne(sql`e`)}`);
  const agent = rows[0];
  if (!agent) {
    problem(404, 'campagne.agent_introuvable', 'Agent introuvable parmi les agents de la campagne');
  }
  if (evalue) {
    await tx.execute(sql`
      DELETE FROM agents_non_evalues WHERE employee_id = ${employeeId} AND annee = ${annee}`);
    return;
  }
  if (agent.transmise) ficheTransmise();
  await tx.execute(sql`
    INSERT INTO agents_non_evalues (id, tenant_id, annee, employee_id)
    VALUES (${uuidv7()}, ${user.tenantId}, ${annee}, ${employeeId})
    ON CONFLICT (tenant_id, annee, employee_id) DO NOTHING`);
}

/**
 * L'évaluateur d'un agent pour la campagne, au choix de l'administration :
 * tout agent en activité, sans les règles de l'organigramme. `null`, ou le
 * choix du N+1 de l'organigramme : la fiche suit l'organigramme. Après un
 * changement d'évaluateur, la fiche reprend où elle en est ; transmise à la
 * DCH, elle ne change plus d'évaluateur.
 *
 * « Définir comme N+1 » (ADR-0310) : l'évaluateur devient le N+1 de
 * l'organigramme, et l'agent passe dans son unité, librement.
 */
async function choisirLEvaluateurDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  evaluateurId: string | null,
  definirCommeN1: boolean,
): Promise<void> {
  reserveALAdministration(user);
  await pasPourSoi(tx, user, employeeId);
  // Se désigner évaluateur ouvrirait la fiche de l'agent à ce compte.
  if (evaluateurId) {
    await pasPourSoi(
      tx,
      user,
      evaluateurId,
      'Vous désigner pour évaluer un agent ne se fait pas depuis votre compte',
    );
  }
  const annee = await anneeDeLaCampagne(tx);
  const lire = async () => {
    const { rows } = await tx.execute<{
      manager: string | null;
      transmise: boolean;
      evaluateur: string | null;
    }>(sql`
      SELECT e.manager_employee_id AS manager, f.transmise_dch_le IS NOT NULL AS transmise,
             ${EVALUATEUR} AS evaluateur
        FROM employees e
        LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
       WHERE e.id = ${employeeId} AND ${evaluable(sql`e`, annee)}`);
    return rows[0];
  };
  const agent = await lire();
  if (!agent) {
    problem(404, 'campagne.agent_introuvable', 'Agent introuvable parmi les agents de la campagne');
  }
  if (agent.transmise) ficheTransmise();
  if (evaluateurId) {
    if (evaluateurId === employeeId) {
      problem(
        422,
        'campagne.evaluateur_soi_meme',
        'L’agent ne peut pas être son propre évaluateur',
      );
    }
    const { rows: actifs } = await tx.execute(
      sql`SELECT 1 FROM employees WHERE id = ${evaluateurId} AND status = 'active'`,
    );
    if (actifs.length === 0) {
      problem(
        422,
        'campagne.evaluateur_introuvable',
        'Évaluateur introuvable parmi les agents en activité',
      );
    }
    const { rows: retires } = await tx.execute(
      sql`SELECT 1 FROM employees e WHERE e.id = ${evaluateurId} AND ${nonEvalue(sql`e`, annee)}`,
    );
    if (retires.length > 0) {
      problem(
        422,
        'campagne.evaluateur_non_evalue',
        'Cette personne ne participe pas à l’évaluation de cette année',
        'Recochez-la dans « Qui évalue qui », ou choisissez une autre personne.',
      );
    }
  }
  // Déjà son N+1, la case place l'agent dans l'unité de son N+1 (ADR-0364).
  if (definirCommeN1 && evaluateurId) {
    await placerSousLeN1(tx, user.tenantId, employeeId, evaluateurId);
  }
  const manager = definirCommeN1 && evaluateurId ? evaluateurId : agent.manager;
  const choisi = evaluateurId && evaluateurId !== manager ? evaluateurId : null;
  const { rows: ecrits } = await tx.execute(sql`
    INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, evaluateur_employee_id)
    VALUES (${uuidv7()}, ${user.tenantId}, ${employeeId}, ${annee}, ${choisi})
    ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
       SET evaluateur_employee_id = EXCLUDED.evaluateur_employee_id, updated_at = now()
     WHERE fiches_entretien.transmise_dch_le IS NULL
    RETURNING id`);
  // Transmise à la DCH pendant ce choix : elle garde son évaluateur.
  if (ecrits.length === 0) ficheTransmise();
}

// ──────────────────────────────────────────────── la fixation des objectifs (ADR-0274)

/**
 * L'année des objectifs : celle qui suit l'évaluation de la campagne. Avec
 * CAMPAGNE_D_EVALUATION=2026, la fixation des objectifs de 2027.
 */
async function anneeDesObjectifs(tx: Tx): Promise<number> {
  return (await anneeDeLaCampagne(tx)) + 1;
}

/** La période de la fixation des objectifs d'une année, et la phase du jour. */
async function periodeDesObjectifsDe(
  tx: Tx,
  annee: number,
): Promise<{ periode: PeriodeDesObjectifs | null; phase: PhaseDesObjectifs }> {
  const { rows } = await tx.execute<{ du: string; au: string; phase: PhaseDesObjectifs }>(sql`
    SELECT du::text, au::text,
           CASE WHEN CURRENT_DATE < du THEN 'a_venir'
                WHEN CURRENT_DATE <= au THEN 'ouverte'
                ELSE 'terminee' END AS phase
      FROM objectifs_periodes WHERE annee = ${annee}`);
  const r = rows[0];
  if (!r) return { periode: null, phase: 'non_fixee' };
  return { periode: { du: r.du, au: r.au }, phase: r.phase };
}

/** La fixation des objectifs, une fois ouverte ; avant, `null` : rien ne l'annonce. */
async function fixationOuverte(
  tx: Tx,
): Promise<{ annee: number; periode: PeriodeDesObjectifs; phase: 'ouverte' | 'terminee' } | null> {
  const annee = await anneeDesObjectifs(tx);
  const { periode, phase } = await periodeDesObjectifsDe(tx, annee);
  if (!periode || (phase !== 'ouverte' && phase !== 'terminee')) return null;
  return { annee, periode, phase };
}

/** Transmis à l'agent, les objectifs ne changent plus. */
const objectifsDejaTransmis = () =>
  problem(409, 'campagne.objectifs_transmis', 'Objectifs déjà transmis à l’agent');

/** Les objectifs relus sur la fiche de l'année : ceux transmis à l'agent, sinon le brouillon du N+1. */
interface ObjectifsSurLaFiche {
  objectifs: ObjectifDeLAnneeAVenir[];
  etat: EtatDesObjectifs;
  /** AAAA-MM-JJ. */
  transmisLe: string | null;
  /** Le N+1 qui les a écrits. */
  par: PersonneDeLaCampagne | null;
  /** La version de la saisie (ADR-0395). */
  version: string;
}

async function objectifsSurLaFiche(
  tx: Tx,
  employeeId: string,
  annee: number,
): Promise<ObjectifsSurLaFiche> {
  const { rows } = await tx.execute<{
    objectifs: unknown;
    brouillon: unknown;
    transmis_le: string | null;
    par_prenom: string | null;
    par_nom: string | null;
    par_poste: string | null;
    version: string;
  }>(sql`
    SELECT f.objectifs, f.objectifs_brouillon AS brouillon,
           ${versionSql('objectifs', 'f')} AS version,
           f.objectifs_transmis_le::date::text AS transmis_le,
           pp.given_name AS par_prenom, pp.family_name AS par_nom, ap.position_title AS par_poste
      FROM fiches_entretien f
      LEFT JOIN employees par ON par.id = f.objectifs_par_employee_id
      LEFT JOIN persons pp ON pp.id = par.person_id
      LEFT JOIN assignments ap ON ap.employee_id = par.id AND ap.validity @> CURRENT_DATE
     WHERE f.employee_id = ${employeeId} AND f.annee = ${annee}`);
  const r = rows[0];
  const par = r?.par_nom
    ? { prenom: r.par_prenom ?? '', nom: r.par_nom, poste: r.par_poste }
    : null;
  if (r?.transmis_le) {
    // Transmis, ils sont les objectifs de la fiche.
    const transmis = objectifEvalueSchema.array().safeParse(r.objectifs);
    return {
      objectifs: transmis.success
        ? transmis.data.map((o) => ({
            objectif: o.intitule,
            echeance: o.echeance ?? null,
          }))
        : [],
      etat: 'transmis',
      transmisLe: r.transmis_le,
      par,
      version: r.version,
    };
  }
  // Avec la limite d'avant (ADR-0436) : un objectif plus long revient entier.
  const brouillon = r?.brouillon ? objectifAVenirEnBaseSchema.array().safeParse(r.brouillon) : null;
  return {
    objectifs: brouillon?.success ? brouillon.data : [],
    etat: brouillon?.success ? 'en_cours' : 'a_fixer',
    transmisLe: null,
    par,
    version: r?.version ?? VERSION_SANS_FICHE,
  };
}

/** Vrai si l'agent, parmi les agents de la campagne, a `n1` pour N+1 dans l'organigramme. */
async function dansSonEquipe(tx: Tx, employeeId: string, n1: string): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM employees e
     WHERE e.id = ${employeeId} AND ${dansLaCampagne(sql`e`)} AND e.manager_employee_id = ${n1}`);
  return rows.length > 0;
}

/**
 * La fixation des objectifs ouverte, et l'agent dans l'équipe de la personne
 * connectée, dans l'organigramme. Sinon, introuvables : la réponse ne dit
 * pas si ce dossier existe.
 */
async function agentAObjectifs(tx: Tx, user: SessionUser, employeeId: string) {
  const fixation = await fixationOuverte(tx);
  if (!fixation) problem(404, 'campagne.objectifs_introuvables', 'Objectifs introuvables');
  const moi = await employeDuCompte(tx, user.userId);
  if (!moi || !(await dansSonEquipe(tx, employeeId, moi))) {
    problem(404, 'campagne.agent_hors_equipe', 'Agent introuvable dans votre équipe');
  }
  return { ...fixation, moi };
}

async function objectifsDeLAgentDans(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
): Promise<ObjectifsDeLAgent> {
  const { annee, periode, phase } = await agentAObjectifs(tx, user, employeeId);
  const { objectifs, etat, transmisLe, version } = await objectifsSurLaFiche(tx, employeeId, annee);
  return {
    annee,
    periode,
    phase,
    agent: await ficheDe(tx, employeeId, annee),
    objectifs,
    etat,
    transmisLe,
    modifiable: phase === 'ouverte' && etat !== 'transmis',
    version,
  };
}

/**
 * Écrit les objectifs d'un agent de son équipe : le brouillon, ou la
 * version transmise, une fois complète. Pendant la période seulement, et
 * tant qu'ils ne sont pas transmis. Transmis, ils partent sans leurs lignes
 * restées vides, et deviennent les objectifs de sa fiche de l'année.
 */
async function ecrireLesObjectifs(
  tx: Tx,
  user: SessionUser,
  employeeId: string,
  objectifs: ObjectifDeLAnneeAVenir[],
  transmettre: boolean,
  /** La version que la page a lue (ADR-0395) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<void> {
  const { annee, phase, moi } = await agentAObjectifs(tx, user, employeeId);
  if (phase !== 'ouverte') {
    problem(409, 'campagne.objectifs_fermes', 'La fixation des objectifs est terminée');
  }
  if ((await objectifsSurLaFiche(tx, employeeId, annee)).etat === 'transmis') {
    objectifsDejaTransmis();
  }
  const ecrits = objectifsEcrits(objectifs).map((o) => ({
    objectif: o.objectif.trim(),
    echeance: o.echeance,
  }));
  if (transmettre) {
    const manque = ceQuiManqueAuxObjectifs(ecrits, annee);
    if (manque.length > 0) {
      problem(
        422,
        'campagne.objectifs_incomplets',
        'Objectifs incomplets',
        `À compléter : ${manque.join(', ')}.`,
      );
    }
  }
  const surLaFiche: ObjectifEvalue[] = ecrits.map((o) => ({
    id: uuidv7(),
    intitule: o.objectif,
    echeance: o.echeance,
  }));
  // Le brouillon garde ses lignes telles qu'elles sont ; rien d'écrit, rien à garder.
  const brouillon = transmettre ? ecrits : ecrits.length > 0 ? objectifs : null;
  const { rows } = await tx.execute(sql`
    INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs,
           objectifs_brouillon, objectifs_par_employee_id, objectifs_transmis_le)
    VALUES (${uuidv7()}, ${user.tenantId}, ${employeeId}, ${annee},
            ${JSON.stringify(transmettre ? surLaFiche : [])}::jsonb,
            ${brouillon ? JSON.stringify(brouillon) : null}::jsonb, ${moi},
            ${transmettre ? sql`now()` : sql`NULL`})
    ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
       SET objectifs_brouillon = EXCLUDED.objectifs_brouillon,
           objectifs_par_employee_id = EXCLUDED.objectifs_par_employee_id,
           objectifs_transmis_le = EXCLUDED.objectifs_transmis_le,
           ${transmettre ? sql`objectifs = EXCLUDED.objectifs,` : sql``}
           updated_at = now()
     WHERE fiches_entretien.objectifs_transmis_le IS NULL
       AND ${siLaVersion('objectifs', 'fiches_entretien', attendue)}
    RETURNING id`);
  // Deux envois qui se croisent : le second trouve les objectifs transmis,
  // ou écrits d'ailleurs depuis la lecture de la page.
  if (rows.length === 0) {
    if (!(await dejaPartie(tx, sql`objectifs_transmis_le`, employeeId, annee))) {
      await versionDepassee(tx, 'objectifs', employeeId, annee, attendue);
    }
    objectifsDejaTransmis();
  }
}

/**
 * La fixation des objectifs sur l'accueil, une fois ouverte : ses propres
 * objectifs, et ceux de son équipe dans l'organigramme. Avant, `null`.
 */
async function objectifsDeLAccueil(
  tx: Tx,
  moi: string | null,
): Promise<ObjectifsDeLAccueil | null> {
  const fixation = await fixationOuverte(tx);
  if (!fixation) return null;
  if (!moi) return { ...fixation, miens: null, equipe: [] };
  return {
    ...fixation,
    miens: await mesObjectifs(tx, moi, fixation.annee),
    equipe: await equipeAObjectifs(tx, moi, fixation.annee),
  };
}

/**
 * Ses propres objectifs, tels que son N+1 les a transmis, jamais le
 * brouillon. Sans N+1 dans l'organigramme, ou hors des agents de la campagne,
 * `null`, à moins d'en avoir déjà reçu.
 */
async function mesObjectifs(
  tx: Tx,
  moi: string,
  annee: number,
): Promise<ObjectifsDeLAccueil['miens']> {
  const lus = await objectifsSurLaFiche(tx, moi, annee);
  if (lus.transmisLe) {
    return { transmis: { objectifs: lus.objectifs, le: lus.transmisLe, par: lus.par } };
  }
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM employees e
      JOIN employees n1 ON n1.id = e.manager_employee_id AND n1.status = 'active'
     WHERE e.id = ${moi} AND ${dansLaCampagne(sql`e`)}`);
  return rows.length > 0 ? { transmis: null } : null;
}

/** Son équipe dans l'organigramme, parmi les agents de la campagne, et où en sont leurs objectifs. */
async function equipeAObjectifs(tx: Tx, moi: string, annee: number): Promise<AgentAObjectifs[]> {
  const { rows } = await tx.execute<{
    id: string;
    prenom: string;
    nom: string;
    matricule: string;
    poste: string | null;
    email: string | null;
    commences: boolean;
    transmis_le: string | null;
  }>(sql`
    SELECT e.id, p.given_name AS prenom, p.family_name AS nom, e.employee_number AS matricule,
           a.position_title AS poste, e.work_email AS email,
           f.objectifs_brouillon IS NOT NULL AS commences,
           f.objectifs_transmis_le::date::text AS transmis_le
      FROM employees e
      JOIN persons p ON p.id = e.person_id
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
      LEFT JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
     WHERE ${dansLaCampagne(sql`e`)} AND e.manager_employee_id = ${moi}
     ORDER BY p.family_name, p.given_name`);
  return rows.map((r) => ({
    employeeId: r.id,
    prenom: r.prenom,
    nom: r.nom,
    matricule: r.matricule,
    poste: r.poste,
    email: r.email,
    etat: r.transmis_le ? 'transmis' : r.commences ? 'en_cours' : 'a_fixer',
    transmisLe: r.transmis_le,
  }));
}

/**
 * Les dates de la fixation des objectifs : elle commence dans l'année des
 * objectifs, après la fin de l'évaluation de l'année d'avant.
 */
async function fixerLesDatesDesObjectifsDans(
  tx: Tx,
  user: SessionUser,
  d: DatesDesObjectifs,
): Promise<void> {
  reserveALAdministration(user);
  const annee = await anneeDesObjectifs(tx);
  if (Number(d.du.slice(0, 4)) !== annee) {
    problem(
      422,
      'campagne.dates_hors_annee',
      `La fixation des objectifs ${annee} doit commencer en ${annee}`,
    );
  }
  const { periode: evaluation } = await periodeDe(tx, annee - 1);
  if (evaluation && d.du <= evaluation.au) {
    problem(
      422,
      'campagne.objectifs_avant_la_fin',
      `La fixation des objectifs ${annee} doit commencer après la fin de l’évaluation ${annee - 1} (${dateEnLettres(evaluation.au)})`,
    );
  }
  await tx.execute(sql`
    INSERT INTO objectifs_periodes (id, tenant_id, annee, du, au)
    VALUES (${uuidv7()}, ${user.tenantId}, ${annee}, ${d.du}, ${d.au})
    ON CONFLICT (tenant_id, annee) DO UPDATE
       SET du = EXCLUDED.du, au = EXCLUDED.au, updated_at = now()`);
}

// ──────────────────────────────────────────────── la personne qui dirige la direction (ADR-0344)

/**
 * La dernière partie de l'auto-évaluation (ADR-0344), telle que l'agent la
 * lit : la personne qui dirige sa direction et son brouillon ; une fois
 * envoyée, la personne évaluée ce jour-là et sa réponse, qui ne change
 * plus. Un brouillon commencé pour une autre personne, partie entre-temps,
 * ne se reprend pas.
 */
async function directeurAEvaluer(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  moi: string,
): Promise<DirecteurAEvaluer | null> {
  const reponse = await maReponse(tx, enc, tenantId, annee, moi);
  if (reponse?.envoyee) {
    // Envoyée sur les sept compétences de l'ADR-0344, elle n'a plus de
    // niveau à relire : la partie ne s'affiche plus (ADR-0346).
    if (Object.keys(reponse.niveaux).length === 0) return null;
    const evaluee = await personneEvaluee(tx, reponse.directeur);
    return evaluee
      ? { ...evaluee, envoyee: true, niveaux: reponse.niveaux, version: reponse.version }
      : null;
  }
  const d = await directeurDeLaDirection(tx, moi, annee);
  if (!d) return null;
  return {
    prenom: d.prenom,
    nom: d.nom,
    genre: d.genre,
    envoyee: false,
    niveaux: reponse && reponse.directeur === d.id ? reponse.niveaux : {},
    // La version du brouillon, que chaque choix rappelle (ADR-0403).
    version: reponse?.version ?? VERSION_SANS_FICHE,
  };
}

/**
 * Ce que la transmission fait de la dernière partie : rien sans personne à
 * évaluer, ni une fois l'évaluation partie ; sinon, la réponse complète qui
 * part avec elle, ou ce qui manque.
 */
async function dernierePartieAEnvoyer(
  tx: Tx,
  enc: EncryptionService,
  tenantId: string,
  annee: number,
  moi: string,
  niveaux: NiveauxDuDirecteur | undefined,
): Promise<{
  manque: string | null;
  envoi: { directeur: string; reponses: ReponsesAuDirecteur } | null;
}> {
  const rien = { manque: null, envoi: null };
  const d = await directeurDeLaDirection(tx, moi, annee);
  if (!d) return rien;
  const reponse = await maReponse(tx, enc, tenantId, annee, moi);
  if (reponse?.envoyee) return rien;
  const brouillon = reponse && reponse.directeur === d.id ? reponse.niveaux : {};
  const lues = reponsesAuDirecteurSchema.safeParse({ niveaux: niveaux ?? brouillon });
  if (!lues.success) {
    return {
      manque: `l’${intituleDeLEvaluationDuDirecteur(d.genre).replace(/^É/, 'é')}`,
      envoi: null,
    };
  }
  return { manque: null, envoi: { directeur: d.id, reponses: lues.data } };
}

/**
 * Le brouillon de la dernière partie, au fil des choix : pendant
 * l'auto-évaluation, tant qu'elle n'est pas transmise, et tant que
 * l'évaluation n'est pas partie (ADR-0344).
 */
async function enregistrerMonDirecteurDans(
  tx: Tx,
  enc: EncryptionService,
  user: SessionUser,
  niveaux: NiveauxDuDirecteur,
  /** La version que la page a lue (ADR-0403) ; `null` : sans condition. */
  attendue: string | null = null,
): Promise<DirecteurAEvaluer> {
  const { annee, id } = await autoEcrivable(tx, user);
  const d = await directeurDeLaDirection(tx, id, annee);
  if (!d) {
    problem(403, 'campagne.pas_de_directeur_a_evaluer', 'Votre direction n’a personne à évaluer');
  }
  const version = await enregistrerMonBrouillon(
    tx,
    enc,
    { tenantId: user.tenantId, annee, moi: id, directeur: d.id, niveaux },
    attendue,
  );
  if (version === null) {
    // Partie, ou changée dans un autre onglet depuis la lecture de la page.
    const lue = await maReponse(tx, enc, user.tenantId, annee, id);
    if (lue && !lue.envoyee) brouillonModifieAilleurs();
    problem(
      409,
      'campagne.directeur_deja_evalue',
      'Cette évaluation est déjà envoyée',
      'Elle ne se modifie plus.',
    );
  }
  return { prenom: d.prenom, nom: d.nom, genre: d.genre, envoyee: false, niveaux, version };
}
