/**
 * L'accueil de la campagne d'évaluation annuelle (ADR-0211).
 *
 * Ce qui compte : toute personne y lit sa fiche comme celle de son dossier
 * (poste, direction, département, service, N+1, statut) et l'état de son
 * auto-évaluation ; un N+1 y voit les agents à évaluer, avec l'état de
 * chaque auto-évaluation. L'évaluateur choisi pour la campagne remplace le
 * N+1 de l'organigramme, sans toucher à l'organigramme. Ni le sommet de
 * l'organigramme ni un stage ne sont évalués.
 */
import { randomUUID } from 'node:crypto';
import PDFDocument from 'pdfkit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  autoEvaluationRelue,
  autoEvaluationVide,
  bilanDesEvaluateurs,
  ceQuiManqueALEvaluationDuN1,
  additionDesComptes,
  brouillonDuDirecteurSchema,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  COMPETENCES,
  COMPETENCES_DU_DIRECTEUR,
  competencesDe,
  dateEnLettres,
  datesDeLaCampagneSchema,
  datesDesObjectifsSchema,
  ecritureDesObjectifsSchema,
  evaluationDuN1Schema,
  evaluationDuN1Vide,
  LONGUEURS_DE_LA_FICHE,
  moyenneDesComptes,
  parcoursDeLaFiche,
  partieReserveeVide,
  reponsesAuDirecteurSchema,
  titreDeLEvaluationDuDirecteur,
  type AutoEvaluation,
  type CleDeCompetence,
  type CommentairesDeLAgent,
  type EcritureDeLEvaluation,
  type EvaluationDuN1,
  type Niveau,
  type PartieReservee,
  type ReponsesAuDirecteur,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { lirePremiereFeuille } from '../src/common/xlsx';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import {
  CampagneService,
  figerLesFichesTransmises,
} from '../src/modules/campagne/campagne.service';
import { feuillesDeLaSynthese } from '../src/modules/campagne/classeur-de-la-synthese';
import { REMISE_A_ZERO } from '../src/modules/campagne/remise-a-zero';
import {
  dechiffrerLesComptes,
  empreinteDeLAgent,
  envoyerLaReponse,
  placeDeLaReponse,
  placeDesComptes,
} from '../src/modules/campagne/reponses-anonymes';
import { lireLeZip } from './lecture-zip';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const AUJOURD_HUI = jour(0);
const ANNEE = Number(AUJOURD_HUI.slice(0, 4));

type Nom = 'dg' | 'awa' | 'moussa' | 'fatou' | 'ibou' | 'ousmane' | 'lamine';
const NOMS: Nom[] = ['dg', 'awa', 'moussa', 'fatou', 'ibou', 'ousmane', 'lamine'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const unites = {
  generale: randomUUID(),
  dch: randomUUID(),
  developpement: randomUUID(),
  administration: randomUUID(),
};

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;
const ADMIN = randomUUID();

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function agent(
  qui: Nom,
  prenom: string,
  nom: string,
  n1: Nom | null,
  unite: string,
  poste: string,
  o: { personnel?: 'cadre' | 'non_cadre' } = {},
) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `camp-${qui}-${comptes[qui]}@test.local`, prenom, nom],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,$5)`,
    [personId, tenantId, comptes[qui], prenom, nom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                            manager_employee_id, personnel)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5,$6)`,
    [
      agents[qui],
      tenantId,
      personId,
      `CAMP-${qui.toUpperCase()}`,
      n1 ? agents[n1] : null,
      o.personnel ?? null,
    ],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
     VALUES ($1,$2,$3,$4,$5,daterange('2020-01-01'::date, NULL))`,
    [randomUUID(), tenantId, agents[qui], unite, poste],
  );
}

/** Une partie réservée complète (ADR-0320, ADR-0356). */
const RESERVEE_COMPLETE: PartieReservee = {
  comprehension: 'B',
  tenue: 'A',
  observations: 'Un agent fiable, à faire progresser sur les dossiers.',
};

/** La fiche d'un agent pour l'année : son évaluateur choisi, son auto-évaluation. */
async function fiche(
  qui: Nom,
  o: { evaluateur?: Nom; commencee?: boolean; transmise?: boolean } = {},
) {
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, evaluateur_employee_id,
                                   auto, auto_transmise_le)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      randomUUID(),
      tenantId,
      agents[qui],
      ANNEE,
      o.evaluateur ? agents[o.evaluateur] : null,
      o.commencee || o.transmise ? '{}' : null,
      o.transmise ? new Date() : null,
    ],
  );
}

/** La période de l'année, du … à la fin de l'auto-évaluation … au …. */
async function periode(du: number, autoAu: number | null, au: number) {
  await raw(`DELETE FROM evaluation_periodes WHERE tenant_id = $1`, [tenantId]);
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(du), autoAu === null ? null : jour(autoAu), jour(au)],
  );
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  campagne = new CampagneService(db);

  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Campagne',$2)`, [
    tenantId,
    `campagne-${tenantId.slice(0, 8)}`,
  ]);
  const unite = (
    id: string,
    type: string,
    nom: string,
    parent: string | null,
    abrege: string | null = null,
  ) =>
    raw(
      `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, tenantId, type, nom, parent, abrege],
    );
  await unite(unites.generale, 'direction', 'Direction Générale', null, 'DG');
  await unite(unites.dch, 'direction', 'Direction du Capital Humain', unites.generale, 'DCH');
  await unite(
    unites.developpement,
    'department',
    'Département Développement du personnel',
    unites.dch,
  );
  await unite(
    unites.administration,
    'service',
    'Service Administration du personnel',
    unites.developpement,
  );

  await agent('dg', 'Cheikh', 'Mbaye', null, unites.generale, 'Direction générale');
  await agent('awa', 'Awa', 'Diop', 'dg', unites.developpement, 'Responsable du département', {
    personnel: 'cadre',
  });
  await agent(
    'moussa',
    'Moussa',
    'Sarr',
    'awa',
    unites.administration,
    'Gestionnaire de l’administration du personnel',
    { personnel: 'cadre' },
  );
  await agent('fatou', 'Fatou', 'Sall', 'awa', unites.administration, 'Secrétaire', {
    personnel: 'non_cadre',
  });
  // N+1 dans l'organigramme : Cheikh Mbaye ; évaluation de la campagne : Awa Diop.
  await agent('ibou', 'Ibou', 'Ndiaye', 'dg', unites.administration, 'Comptable');
  // N+1 dans l'organigramme : Awa Diop ; évaluation de la campagne : Cheikh Mbaye.
  await agent('ousmane', 'Ousmane', 'Fall', 'awa', unites.administration, 'Analyste');
  await agent('lamine', 'Lamine', 'Ba', 'awa', unites.administration, 'Stagiaire');
  await raw(
    `INSERT INTO contracts (id, tenant_id, employee_id, contract_type, start_date, end_date)
     VALUES ($1,$2,$3,'stage',$4,$5)`,
    [randomUUID(), tenantId, agents.lamine, jour(-30), jour(60)],
  );
  for (const [id, responsable] of [
    [unites.generale, agents.dg],
    [unites.developpement, agents.awa],
  ] as const) {
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [responsable, id]);
  }

  await fiche('moussa', { transmise: true });
  await fiche('fatou', { commencee: true });
  await fiche('ibou', { evaluateur: 'awa' });
  await fiche('ousmane', { evaluateur: 'dg' });

  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `camp-admin-${ADMIN}@test.local`],
  );
  await periode(-2, 3, 10);
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('la fiche de qui se connecte', () => {
  it('comme son dossier : poste, direction, département, service, N+1, statut', async () => {
    // L'adresse professionnelle de l'agent, et le sexe inscrit au dossier du N+1 (ADR-0224).
    await raw(`UPDATE employees SET work_email = 'moussa.sarr@camp.test' WHERE id = $1`, [
      agents.moussa,
    ]);
    await raw(
      `UPDATE persons SET gender = 'female' WHERE id = (SELECT person_id FROM employees WHERE id = $1)`,
      [agents.awa],
    );
    const { annee, moi, equipe } = await campagne.accueil(session('moussa'));
    expect(annee).toBe(ANNEE);
    expect(moi).toEqual({
      employeeId: agents.moussa,
      prenom: 'Moussa',
      nom: 'SARR',
      matricule: 'CAMP-MOUSSA',
      poste: 'Gestionnaire de l’administration du personnel',
      personnel: 'cadre',
      direction: 'Direction du Capital Humain',
      directionAbregee: 'DCH',
      departement: 'Département Développement du personnel',
      service: 'Service Administration du personnel',
      projet: null,
      email: 'moussa.sarr@camp.test',
      evaluateur: {
        prenom: 'Awa',
        nom: 'DIOP',
        poste: 'Responsable du département',
        genre: 'female',
      },
      auto: { etat: 'transmise', transmiseLe: AUJOURD_HUI, aCompleter: false },
    });
    expect(equipe).toEqual([]);
  });

  it('l’auto-évaluation : commencée, puis à faire sans fiche', async () => {
    expect((await campagne.accueil(session('fatou'))).moi?.auto).toEqual({
      etat: 'en_cours',
      transmiseLe: null,
      aCompleter: false,
    });
    expect((await campagne.accueil(session('awa'))).moi?.auto).toEqual({
      etat: 'a_faire',
      transmiseLe: null,
      aCompleter: false,
    });
  });

  it('ni le sommet de l’organigramme ni un stage ne sont évalués', async () => {
    expect((await campagne.accueil(session('dg'))).moi?.auto).toBeNull();
    expect((await campagne.accueil(session('lamine'))).moi?.auto).toBeNull();
  });

  it('un compte sans dossier d’agent n’a ni fiche ni équipe', async () => {
    const { moi, equipe } = await campagne.accueil(session('admin'));
    expect(moi).toBeNull();
    expect(equipe).toEqual([]);
  });
});

describe('l’équipe d’un N+1', () => {
  it('les agents à évaluer, par ordre alphabétique, avec leur auto-évaluation', async () => {
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.map((a) => [a.nom, a.auto.etat])).toEqual([
      ['NDIAYE', 'a_faire'],
      ['SALL', 'en_cours'],
      ['SARR', 'transmise'],
    ]);
    expect(equipe[2]).toMatchObject({
      employeeId: agents.moussa,
      prenom: 'Moussa',
      matricule: 'CAMP-MOUSSA',
      poste: 'Gestionnaire de l’administration du personnel',
      email: 'moussa.sarr@camp.test',
      auto: { transmiseLe: AUJOURD_HUI },
    });
    // Sans adresse professionnelle au dossier, la carte n'en a pas (ADR-0234).
    expect(equipe[0]!.email).toBeNull();
    // Le statut de chaque agent, à droite de l'adresse ; inconnu, il reste vide (ADR-0235).
    expect(equipe.map((a) => a.personnel)).toEqual([null, 'non_cadre', 'cadre']);
  });

  it('l’évaluateur choisi pour la campagne remplace le N+1, sans toucher à l’organigramme', async () => {
    expect((await campagne.accueil(session('ibou'))).moi?.evaluateur).toEqual({
      prenom: 'Awa',
      nom: 'DIOP',
      poste: 'Responsable du département',
      genre: 'female',
    });
    const dg = await campagne.accueil(session('dg'));
    expect(dg.equipe.map((a) => a.nom)).toEqual(['DIOP', 'FALL']);
    const { rows } = await raw(
      `SELECT employee_number, manager_employee_id FROM employees WHERE id = ANY($1::uuid[])`,
      [[agents.ibou, agents.ousmane]],
    );
    expect(Object.fromEntries(rows.map((r) => [r.employee_number, r.manager_employee_id]))).toEqual(
      { 'CAMP-IBOU': agents.dg, 'CAMP-OUSMANE': agents.awa },
    );
  });
});

describe('la fiche d’un agent, ouverte depuis sa carte', () => {
  it('la fiche s’ouvre à l’évaluateur, de l’organigramme comme de la campagne', async () => {
    const moussa = await campagne.agentDeLEquipe(session('awa'), agents.moussa);
    expect(moussa.annee).toBe(ANNEE);
    expect(moussa.agent).toMatchObject({
      employeeId: agents.moussa,
      prenom: 'Moussa',
      service: 'Service Administration du personnel',
      evaluateur: { prenom: 'Awa', nom: 'DIOP' },
      auto: { etat: 'transmise', transmiseLe: AUJOURD_HUI },
    });
    const ibou = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(ibou.agent.nom).toBe('NDIAYE');
  });

  it('hors de son équipe, l’agent reste introuvable', async () => {
    const introuvable = { problem: { status: 404, code: 'campagne.agent_hors_equipe' } };
    // Ousmane Fall : N+1 Awa Diop dans l'organigramme, évaluation confiée ailleurs.
    await expect(campagne.agentDeLEquipe(session('awa'), agents.ousmane)).rejects.toMatchObject(
      introuvable,
    );
    await expect(campagne.agentDeLEquipe(session('fatou'), agents.moussa)).rejects.toMatchObject(
      introuvable,
    );
    // Un dossier en stage n'est pas évalué, même par son N+1.
    await expect(campagne.agentDeLEquipe(session('awa'), agents.lamine)).rejects.toMatchObject(
      introuvable,
    );
    await expect(campagne.agentDeLEquipe(session('admin'), agents.moussa)).rejects.toMatchObject(
      introuvable,
    );
  });
});

/** Le commentaire du N+1 sur un objectif, en une phrase au moins (ADR-0339). */
const COMMENTAIRE_DU_N1 = 'Objectif tenu, dans les délais fixés en début d’année.';

describe('l’auto-évaluation (ADR-0215)', () => {
  const OBJ1 = randomUUID();
  const OBJ2 = randomUUID();
  const brouillon: AutoEvaluation = {
    ...autoEvaluationVide(),
    vecu: 'Une année chargée, avec la reprise des dossiers.',
    objectifs: {
      [OBJ1]: { note: 3, resultats: '' },
      // Un objectif qui n'est pas sur la fiche : il ne s'enregistre pas.
      [randomUUID()]: { note: 4, resultats: 'Hors fiche.' },
    },
  };
  const complete: AutoEvaluation = {
    ...brouillon,
    // Un non, après une liste écrite sur un oui : elle ne part pas (ADR-0238).
    aDesDifficultes: false,
    difficultes: 'Une liste écrite avant le non.',
    objectifs: {
      [OBJ1]: { note: 3, resultats: 'Délai de 48 heures tenu.' },
      [OBJ2]: { note: 2, resultats: 'Deux tiers des dossiers à jour, archives comprises.' },
    },
    avenir: 'Rester au service du personnel.',
    // Une puce vide et un tiret collé : la liste part sans eux.
    missions: 'L’accueil des agents\n\n- La tenue des dossiers',
    competencesADevelopper: 'La rédaction',
    contraintes: 'Des archives à reprendre.',
    // Ibou Ndiaye n'encadre personne : dix compétences (ADR-0297).
    competences: Object.fromEntries(
      competencesDe(false).map((c) => [c.cle, 'B']),
    ) as AutoEvaluation['competences'],
  };

  beforeAll(async () => {
    await raw(`UPDATE fiches_entretien SET objectifs = $1::jsonb WHERE employee_id = $2`, [
      JSON.stringify([
        { id: OBJ1, intitule: 'Délivrer les attestations sous 48 heures', indicateurs: 'Délai' },
        { id: OBJ2, intitule: 'Tenir à jour les dossiers du personnel', indicateurs: '' },
      ]),
      agents.ibou,
    ]);
    await periode(-2, 3, 10);
  });

  it('se lit vide, avec les objectifs de la fiche, ouverte à l’écriture', async () => {
    const v = await campagne.monAuto(session('ibou'));
    expect(v.objectifs.map((o) => o.id)).toEqual([OBJ1, OBJ2]);
    expect(v.auto).toEqual(autoEvaluationVide());
    expect([v.etat, v.modifiable, v.evaluateur?.nom]).toEqual(['a_faire', true, 'DIOP']);
  });

  it('garde le brouillon, que le N+1 ne lit pas', async () => {
    const v = await campagne.enregistrerMonAuto(session('ibou'), {
      ...brouillon,
      // Sans équipe, les compétences managériales ne s'enregistrent pas (ADR-0297).
      competences: { qualite: 'A', management: 'B' },
    });
    expect(v.etat).toBe('en_cours');
    expect(v.encadreUneEquipe).toBe(false);
    expect(v.auto.vecu).toBe(brouillon.vecu);
    expect(Object.keys(v.auto.objectifs)).toEqual([OBJ1]);
    expect(v.auto.competences).toEqual({ qualite: 'A' });
    const vu = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(vu.objectifs).toHaveLength(2);
    expect(vu.autoEvaluation).toBeNull();
  });

  it('ne part pas incomplète, et dit ce qui manque', async () => {
    await expect(campagne.transmettreMonAuto(session('ibou'), brouillon)).rejects.toMatchObject({
      problem: {
        status: 422,
        code: 'campagne.auto_incomplete',
        detail:
          'À compléter : les difficultés rencontrées, les résultats de l’objectif 1, ' +
          'la note de l’objectif 2, les résultats de l’objectif 2, ' +
          // Chaque compétence de sa grille, dans l'ordre de la fiche (ADR-0297).
          competencesDe(false)
            .map((c) => `la compétence « ${c.intitule} », `)
            .join('') +
          'l’avenir professionnel, les missions, les compétences à développer, ' +
          'les contraintes du travail.',
      },
    });
    // Un oui demande une puce au moins (ADR-0238).
    await expect(
      campagne.transmettreMonAuto(session('ibou'), {
        ...complete,
        aDesDifficultes: true,
        difficultes: '\n  \n',
      }),
    ).rejects.toMatchObject({
      problem: { status: 422, detail: 'À compléter : les difficultés rencontrées.' },
    });
    // Le vécu de l'année et l'avenir professionnel : une phrase au moins (ADR-0320).
    await expect(
      campagne.transmettreMonAuto(session('ibou'), { ...complete, vecu: 'RAS', avenir: '  -  ' }),
    ).rejects.toMatchObject({
      problem: { status: 422, detail: 'À compléter : le vécu de l’année, l’avenir professionnel.' },
    });
    expect((await campagne.monAuto(session('ibou'))).etat).toBe('en_cours');
  });

  it('ne se montre en PDF qu’une fois transmise (ADR-0303, ADR-0438)', async () => {
    // « Télécharger » attend la transmission ; l'aperçu de « Valider » n'existe plus.
    await expect(campagne.pdfDeMonAuto(session('ibou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.auto_non_transmise' },
    });
  });

  it('écrite avant les choix oui ou non, une réponse se relit en oui ou en non (ADR-0238)', () => {
    const lue = autoEvaluationRelue({ vecu: 'Une année.', difficultes: 'Des retards.' });
    expect(lue.aDesDifficultes).toBe(true);
    expect(lue.missions).toBe('');
    // Écrite avant la question, la réponse sur les compétences à développer
    // se relit vide (ADR-0382).
    expect(lue.competencesADevelopper).toBe('');
    for (const non of ['Non.', 'Aucune difficulté.', 'Néant', 'Rien à signaler']) {
      expect(autoEvaluationRelue({ difficultes: non }).aDesDifficultes).toBe(false);
    }
    expect(
      autoEvaluationRelue({ difficultes: 'Non, mais des retards de livraison.' }),
    ).toMatchObject({ aDesDifficultes: true });
  });

  it('complète, part au N+1, qui la lit ; elle ne change plus', async () => {
    // Deux envois qui se croisent : un seul part, l'autre reçoit le refus (ADR-0289).
    const envois = await Promise.allSettled([
      campagne.transmettreMonAuto(session('ibou'), complete),
      campagne.transmettreMonAuto(session('ibou'), complete),
    ]);
    expect(envois.filter((e) => e.status === 'fulfilled')).toHaveLength(1);
    expect(envois.find((e) => e.status === 'rejected')).toMatchObject({
      reason: { problem: { status: 409, code: 'campagne.auto_transmise' } },
    });
    const v = await campagne.monAuto(session('ibou'));
    expect([v.etat, v.modifiable, v.transmiseLe]).toEqual(['transmise', false, AUJOURD_HUI]);
    const vu = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(vu.autoEvaluation).toMatchObject({
      aDesDifficultes: false,
      difficultes: '',
      missions: 'L’accueil des agents\nLa tenue des dossiers',
      competencesADevelopper: 'La rédaction',
    });
    expect(vu.autoEvaluation?.objectifs[OBJ2]?.note).toBe(2);
    // Le N+1 lit le niveau que l'agent s'est donné pour chaque compétence (ADR-0297).
    expect(vu.autoEvaluation?.competences).toEqual(complete.competences);
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.auto.etat).toBe('transmise');
    await expect(campagne.enregistrerMonAuto(session('ibou'), complete)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.auto_transmise' },
    });
    // Elle se télécharge, telle qu'elle est partie (ADR-0303).
    const { filename, pdf } = await campagne.pdfDeMonAuto(session('ibou'));
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(filename).toBe(`auto-evaluation-${ANNEE}-CAMP-IBOU.pdf`);
    expect(v.matricule).toBe('CAMP-IBOU');
  });

  /** Un brouillon du N+1 : une compétence notée suffit à commencer l'évaluation. */
  const saisieDuN1 = {
    evaluation: { ...evaluationDuN1Vide(), competences: { qualite: 'B' as const } },
    reservee: partieReserveeVide(),
  };

  it('transmise, l’agent la reprend tant que le N+1 n’a rien saisi, puis la transmet à nouveau (ADR-0296)', async () => {
    // Partie il y a trois jours.
    await raw(
      `UPDATE fiches_entretien
          SET auto_transmise_le = now() - interval '3 days',
              auto_premiere_transmission_le = now() - interval '3 days'
        WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
    expect((await campagne.monAuto(session('ibou'))).reprenable).toBe(true);
    const v = await campagne.reprendreMonAuto(session('ibou'));
    expect([v.etat, v.modifiable, v.reprenable, v.transmiseLe]).toEqual([
      'en_cours',
      true,
      false,
      null,
    ]);
    // Ses réponses restent ; le N+1 ne la lit plus et ne peut pas l'évaluer.
    expect(v.auto.avenir).toBe(complete.avenir);
    const vu = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([vu.autoEvaluation, vu.modifiable]).toEqual([null, false]);
    await expect(
      campagne.enregistrerEvaluation(session('awa'), agents.ibou, saisieDuN1),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_non_transmise' } });
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.auto.etat).toBe('en_cours');
    // Reprise, elle ne se reprend pas une seconde fois.
    await expect(campagne.reprendreMonAuto(session('ibou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.auto_non_transmise' },
    });
    // Le journal d'audit garde la reprise, et qui l'a faite.
    const trace = await raw(
      `SELECT actor_user_id AS auteur FROM audit_log
        WHERE table_name = 'fiches_entretien' AND action = 'UPDATE'
          AND row_id = (SELECT id FROM fiches_entretien WHERE employee_id = $1 AND annee = $2)
          AND old_data->>'auto_transmise_le' IS NOT NULL
          AND new_data->>'auto_transmise_le' IS NULL`,
      [agents.ibou, ANNEE],
    );
    expect(trace.rows).toEqual([{ auteur: comptes.ibou }]);

    // Corrigée, elle repart au N+1, qui lit la nouvelle version.
    const avenir = 'Rester au service du personnel, puis encadrer une équipe.';
    const t = await campagne.transmettreMonAuto(session('ibou'), { ...v.auto, avenir });
    expect([t.etat, t.reprenable, t.transmiseLe]).toEqual(['transmise', true, AUJOURD_HUI]);
    const relue = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(relue.autoEvaluation?.avenir).toBe(avenir);

    // La reprise ne repousse pas l'entretien : il peut dater d'avant la
    // nouvelle transmission, pas d'avant la première (ADR-0265).
    expect([relue.agent.auto?.transmiseLe, relue.premiereTransmissionDeLAuto]).toEqual([
      AUJOURD_HUI,
      jour(-3),
    ]);
    const dateRefusee = async (dateDeLEntretien: string) => {
      const detail = await campagne
        .transmettreEvaluation(session('awa'), agents.ibou, {
          evaluation: { ...evaluationDuN1Vide(), entretienConfirme: true, dateDeLEntretien },
          reservee: partieReserveeVide(),
        })
        .then(
          () => '',
          (e: { problem: { detail: string } }) => e.problem.detail,
        );
      return detail.includes('la date de l’entretien');
    };
    expect(await dateRefusee(jour(-2))).toBe(false);
    expect(await dateRefusee(jour(-4))).toBe(true);
    // La suite part d'une auto-évaluation partie aujourd'hui.
    await raw(
      `UPDATE fiches_entretien SET auto_premiere_transmission_le = NULL
        WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
  });

  it('la reprise et la première saisie du N+1, croisées : une seule passe (ADR-0296)', async () => {
    const [reprise, saisie] = await Promise.allSettled([
      campagne.reprendreMonAuto(session('ibou')),
      campagne.enregistrerEvaluation(session('awa'), agents.ibou, saisieDuN1),
    ]);
    const repriseAboutie = reprise.status === 'fulfilled';
    expect(saisie.status === 'fulfilled').toBe(!repriseAboutie);
    expect(repriseAboutie ? saisie : reprise).toMatchObject({
      reason: {
        problem: {
          status: 409,
          code: repriseAboutie ? 'campagne.auto_non_transmise' : 'campagne.evaluation_commencee',
        },
      },
    });
    // Jamais une évaluation commencée sur une auto-évaluation reprise.
    const fiche = await raw(
      `SELECT auto_transmise_le IS NOT NULL AS transmise, evaluation IS NOT NULL AS commencee
         FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
    expect(fiche.rows).toEqual([{ transmise: !repriseAboutie, commencee: !repriseAboutie }]);
    // La suite part d'une auto-évaluation transmise, que le N+1 a commencé à évaluer.
    if (reprise.status === 'fulfilled') {
      await campagne.transmettreMonAuto(session('ibou'), reprise.value.auto);
      await campagne.enregistrerEvaluation(session('awa'), agents.ibou, saisieDuN1);
    }
  });

  it('ne se reprend plus dès que le N+1 a saisi quelque chose (ADR-0296)', async () => {
    const v = await campagne.monAuto(session('ibou'));
    expect([v.etat, v.reprenable]).toEqual(['transmise', false]);
    await expect(campagne.reprendreMonAuto(session('ibou'))).rejects.toMatchObject({
      problem: {
        status: 409,
        code: 'campagne.evaluation_commencee',
        title: 'Votre N+1 a commencé votre évaluation',
      },
    });
    expect(
      (await campagne.agentDeLEquipe(session('awa'), agents.ibou)).autoEvaluation,
    ).not.toBeNull();
    // Sans transmission, rien à reprendre.
    await expect(campagne.reprendreMonAuto(session('fatou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.auto_non_transmise' },
    });
    // L'évaluation du N+1 repart de rien pour la suite.
    await raw(
      `UPDATE fiches_entretien
          SET evaluation = NULL, reservee = NULL, evaluation_par_employee_id = NULL
        WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
  });

  it('se ferme quand la période de l’auto-évaluation est passée', async () => {
    await periode(-8, -3, 10);
    expect((await campagne.monAuto(session('fatou'))).modifiable).toBe(false);
    await expect(
      campagne.enregistrerMonAuto(session('fatou'), autoEvaluationVide()),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_fermee' } });
    // Transmise, elle ne se reprend plus : elle ne pourrait plus repartir (ADR-0296).
    expect((await campagne.monAuto(session('ibou'))).reprenable).toBe(false);
    await expect(campagne.reprendreMonAuto(session('ibou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.auto_fermee' },
    });
    expect((await campagne.monAuto(session('ibou'))).etat).toBe('transmise');
    await periode(-2, 3, 10);
  });

  it('avec une équipe, l’agent note aussi les cinq compétences managériales (ADR-0297)', async () => {
    // Awa Diop évalue trois agents : sa grille compte quinze compétences.
    await fiche('awa', { commencee: true });
    try {
      expect((await campagne.monAuto(session('awa'))).encadreUneEquipe).toBe(true);
      const dix = { ...complete, objectifs: {} };
      const erreur = await campagne.transmettreMonAuto(session('awa'), dix).then(
        () => null,
        (e: { problem: { status: number; detail: string } }) => e.problem,
      );
      expect(erreur?.status).toBe(422);
      expect(erreur?.detail).toBe(
        `À compléter : ${competencesDe(true)
          .filter((c) => c.manageriale)
          .map((c) => `la compétence « ${c.intitule} »`)
          .join(', ')}.`,
      );
      const quinze = {
        ...dix,
        competences: Object.fromEntries(
          competencesDe(true).map((c) => [c.cle, 'A']),
        ) as AutoEvaluation['competences'],
      };
      expect((await campagne.transmettreMonAuto(session('awa'), quinze)).etat).toBe('transmise');
      const vu = await campagne.agentDeLEquipe(session('dg'), agents.awa);
      expect(Object.keys(vu.autoEvaluation?.competences ?? {})).toHaveLength(15);
    } finally {
      await raw(`DELETE FROM fiches_entretien WHERE employee_id = $1`, [agents.awa]);
    }
  });

  it('n’existe ni au sommet de l’organigramme, ni pour un stage, ni sans dossier', async () => {
    for (const qui of ['dg', 'lamine', 'admin'] as const) {
      await expect(campagne.monAuto(session(qui))).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.sans_auto_evaluation' },
      });
      await expect(campagne.reprendreMonAuto(session(qui))).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.sans_auto_evaluation' },
      });
    }
  });
});

describe('l’évaluation du N+1 (ADR-0216)', () => {
  /** Toutes les compétences d'une grille au niveau B : dix, ou quinze avec une équipe (ADR-0295). */
  const competencesB = (encadreUneEquipe: boolean) =>
    Object.fromEntries(competencesDe(encadreUneEquipe).map((c) => [c.cle, 'B' as const]));

  it('s’ouvre au N+1 une fois l’auto-évaluation transmise, vide', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.moussa);
    expect([v.etatDeLEvaluation, v.modifiable]).toEqual(['a_faire', true]);
    expect(v.evaluation).toEqual(evaluationDuN1Vide());
    expect(v.reservee).toEqual(partieReserveeVide());
    // Fatou Sall n'a pas transmis : pas d'évaluation.
    expect((await campagne.agentDeLEquipe(session('awa'), agents.fatou)).modifiable).toBe(false);
    await expect(
      campagne.enregistrerEvaluation(session('awa'), agents.fatou, {
        evaluation: evaluationDuN1Vide(),
        reservee: partieReserveeVide(),
      }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_non_transmise' } });
  });

  it('garde le brouillon : les objectifs de la fiche, les compétences de l’agent', async () => {
    const { objectifs } = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const [o1] = objectifs;
    const v = await campagne.enregistrerEvaluation(session('awa'), agents.ibou, {
      evaluation: {
        ...evaluationDuN1Vide(),
        objectifs: {
          [o1!.id]: { note: 3, commentaire: 'Délai tenu.' },
          [randomUUID()]: { note: 4, commentaire: 'Hors fiche.' },
        },
        // Ibou Ndiaye n'encadre personne : le management ne s'enregistre pas (ADR-0295).
        competences: { connaissances: 'B', management: 'A' },
      },
      reservee: { comprehension: 'B', tenue: null, observations: 'Bonne année.' },
    });
    expect(v.etatDeLEvaluation).toBe('en_cours');
    expect(Object.keys(v.evaluation.objectifs)).toEqual([o1!.id]);
    expect(v.evaluation.competences).toEqual({ connaissances: 'B' });
    expect(v.reservee.comprehension).toBe('B');
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.evaluation).toBe('en_cours');
  });

  it('ne part pas incomplète, et dit ce qui manque', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const erreur = await campagne
      .transmettreEvaluation(session('awa'), agents.ibou, {
        evaluation: v.evaluation,
        reservee: v.reservee,
      })
      .then(
        () => null,
        (e: { problem: { status: number; code: string; detail: string } }) => e.problem,
      );
    expect(erreur).toMatchObject({ status: 422, code: 'campagne.evaluation_incomplete' });
    expect(erreur?.detail).toContain('la note de l’objectif 2');
    expect(erreur?.detail).toContain('la compétence « Qualité du travail »');
    // La partie réservée part avec l'évaluation, complète (ADR-0422) : la
    // compréhension du poste est donnée, la tenue et le bilan manquent,
    // avant l'entretien, dans l'ordre de la fiche (ADR-0424).
    expect(erreur?.detail).not.toContain('la compréhension du poste');
    expect(erreur?.detail).toMatch(
      /la tenue du poste, le bilan général, la confirmation de l’entretien\.$/,
    );
    // Les points forts et les points faibles suivent la grille : rien à écrire (ADR-0292).
    expect(erreur?.detail).not.toContain('points');
    expect(erreur?.detail).not.toContain('axes');
    // L'évaluation ne fixe plus les objectifs de l'année à venir (ADR-0272).
    expect(erreur?.detail).not.toContain('année à venir');
    expect(erreur?.detail).not.toContain('Management');
  });

  it('« Valider » montre la fiche en PDF, telle que l’évaluation la remplit, sans l’enregistrer (ADR-0260)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const ecriture: EcritureDeLEvaluation = {
      evaluation: { ...v.evaluation, competences: { ...v.evaluation.competences, qualite: 'A' } },
      reservee: v.reservee,
    };
    const { filename, pdf } = await campagne.apercuDeLEvaluation(
      session('awa'),
      agents.ibou,
      ecriture,
    );
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // La fiche que l'agent signera, sans la partie réservée (ADR-0356).
    expect(filename).toBe(`fiche-entretien-${ANNEE}-CAMP-IBOU.pdf`);
    // Rien ne s'enregistre : le brouillon reste celui d'avant.
    const apres = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(apres.evaluation.competences).toEqual(v.evaluation.competences);
    expect(apres.etatDeLEvaluation).toBe('en_cours');
    // Hors de son équipe, l'agent est introuvable ; sans auto-évaluation transmise, pas de fiche.
    await expect(
      campagne.apercuDeLEvaluation(session('fatou'), agents.ibou, ecriture),
    ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.agent_hors_equipe' } });
    await expect(
      campagne.apercuDeLEvaluation(session('awa'), agents.fatou, ecriture),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_non_transmise' } });
  });

  it('ne part qu’avec l’entretien confirmé et daté, entre l’auto-évaluation et le jour même (ADR-0265)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const ecriture = (entretien: Partial<EvaluationDuN1>): EcritureDeLEvaluation => ({
      evaluation: {
        ...v.evaluation,
        // Un commentaire d'une phrase au moins sur chaque objectif (ADR-0339).
        objectifs: Object.fromEntries(
          v.objectifs.map((o) => [o.id, { note: 3 as const, commentaire: COMMENTAIRE_DU_N1 }]),
        ),
        competences: competencesB(false),
        ...entretien,
      },
      reservee: {
        comprehension: 'B',
        tenue: 'A',
        observations: 'Un agent fiable, à faire progresser sur les dossiers.',
      },
    });
    const refus = (entretien: Partial<EvaluationDuN1>) =>
      campagne.transmettreEvaluation(session('awa'), agents.ibou, ecriture(entretien)).then(
        () => null,
        (e: { problem: { status: number; detail: string } }) => e.problem,
      );
    expect(await refus({ entretienConfirme: false, dateDeLEntretien: null })).toMatchObject({
      status: 422,
      detail: 'À compléter : la confirmation de l’entretien.',
    });
    // L'auto-évaluation d'Ibou Ndiaye est partie aujourd'hui : ni la veille, ni demain.
    for (const dateDeLEntretien of [null, jour(-1), jour(1)]) {
      expect(await refus({ entretienConfirme: true, dateDeLEntretien })).toMatchObject({
        status: 422,
        detail: 'À compléter : la date de l’entretien.',
      });
    }
    // Sans la confirmation, le brouillon ne garde pas de date.
    const brouillon = await campagne.enregistrerEvaluation(
      session('awa'),
      agents.ibou,
      ecriture({ entretienConfirme: false, dateDeLEntretien: AUJOURD_HUI }),
    );
    expect(brouillon.evaluation.dateDeLEntretien).toBeNull();
    // Le PDF de « Valider » imprime la date confirmée, au lieu de « À fixer ».
    const textes = async (entretien: Partial<EvaluationDuN1>) => {
      const espion = vi.spyOn(PDFDocument.prototype, 'text');
      try {
        await campagne.apercuDeLEvaluation(session('awa'), agents.ibou, ecriture(entretien));
        // Les espaces insécables du PDF lus comme des espaces.
        return espion.mock.calls
          .map((appel) => String(appel[0]).replace(/[\u00a0\u202f]/g, ' '))
          .join('\n');
      } finally {
        espion.mockRestore();
      }
    };
    const date = await textes({ entretienConfirme: true, dateDeLEntretien: AUJOURD_HUI });
    expect(date).toContain(dateEnLettres(AUJOURD_HUI));
    // Devant l'agent, l'aperçu s'arrête avant la partie réservée (ADR-0356).
    expect(date.toLowerCase()).not.toContain('réservée à la hiérarchie');
    expect(date).not.toContain('À fixer');
    expect(await textes({ entretienConfirme: false, dateDeLEntretien: null })).toContain('À fixer');
  });

  it('ne part qu’avec la partie réservée complète, remplie avec elle (ADR-0422)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const evaluation: EvaluationDuN1 = {
      ...v.evaluation,
      objectifs: Object.fromEntries(
        v.objectifs.map((o) => [o.id, { note: 3 as const, commentaire: COMMENTAIRE_DU_N1 }]),
      ),
      competences: competencesB(false),
      entretienConfirme: true,
      dateDeLEntretien: AUJOURD_HUI,
    };
    const refus = (reservee: PartieReservee) =>
      campagne.transmettreEvaluation(session('awa'), agents.ibou, { evaluation, reservee }).then(
        () => null,
        (e: { problem: { status: number; code: string; detail: string } }) => e.problem,
      );
    expect(await refus(partieReserveeVide())).toMatchObject({
      status: 422,
      code: 'campagne.evaluation_incomplete',
      detail: 'À compléter : la compréhension du poste, la tenue du poste, le bilan général.',
    });
    // Le bilan général tient en une phrase au moins (ADR-0320).
    expect(await refus({ ...RESERVEE_COMPLETE, observations: 'RAS.' })).toMatchObject({
      status: 422,
      detail: 'À compléter : le bilan général.',
    });
    // Rien n'est parti : l'évaluation reste au brouillon, ouverte au N+1.
    const apres = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([
      apres.etatDeLEvaluation,
      apres.modifiable,
      apres.evaluationTransmiseLe,
      apres.reserveeValideeLe,
    ]).toEqual(['en_cours', true, null, null]);
  });

  it('ne fixe plus les objectifs de l’année à venir (ADR-0272)', async () => {
    const complete = {
      ...evaluationDuN1Vide(),
      competences: competencesB(false),
      entretienConfirme: true,
      dateDeLEntretien: AUJOURD_HUI,
    };
    expect(ceQuiManqueALEvaluationDuN1(complete, [], false)).toEqual([]);
    // Ceux d'une évaluation écrite avant restent en base, mais ne se relisent plus.
    const avant = {
      ...complete,
      objectifsAVenir: [{ objectif: 'Un objectif', indicateur: '', echeance: null }],
    };
    expect(evaluationDuN1Schema.parse(avant)).not.toHaveProperty('objectifsAVenir');
    // Le PDF de « Valider » : la partie 5 ne garde que les formations.
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const espion = vi.spyOn(PDFDocument.prototype, 'text');
    try {
      await campagne.apercuDeLEvaluation(session('awa'), agents.ibou, {
        evaluation: v.evaluation,
        reservee: v.reservee,
      });
      const textes = espion.mock.calls.map((appel) => String(appel[0])).join('\n');
      expect(textes).toContain('BESOINS EN FORMATION');
      expect(textes).not.toContain('OBJECTIFS ET PERSPECTIVES');
      expect(textes).not.toContain(String(ANNEE + 1));
    } finally {
      espion.mockRestore();
    }
  });

  it('ne part pas sans le commentaire du N+1 sur chaque objectif, en une phrase au moins (ADR-0339)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const [o1, o2] = v.objectifs;
    const erreur = await campagne
      .transmettreEvaluation(session('awa'), agents.ibou, {
        evaluation: {
          ...v.evaluation,
          objectifs: {
            [o1!.id]: { note: 3, commentaire: 'Délai tenu.' },
            [o2!.id]: { note: 3, commentaire: COMMENTAIRE_DU_N1 },
          },
        },
        reservee: v.reservee,
      })
      .then(
        () => null,
        (e: { problem: { detail: string } }) => e.problem,
      );
    expect(erreur?.detail).toContain('le commentaire de l’objectif 1');
    expect(erreur?.detail).not.toContain('le commentaire de l’objectif 2');
  });

  it('arrondie à 2, de 1,5 à moins de 2, la moyenne ne part pas sans sa justification (ADR-0276, ADR-0338)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const [o1, o2] = v.objectifs;
    const erreur = await campagne
      .transmettreEvaluation(session('awa'), agents.ibou, {
        evaluation: {
          ...v.evaluation,
          // 3 et 1 : 2, rien à arrondir ; 2 et 1 : 1,5, à justifier.
          objectifs: {
            [o1!.id]: { note: 2, commentaire: '' },
            [o2!.id]: { note: 1, commentaire: '' },
          },
          arrondi: true,
          justificationDeLArrondi: ' ',
        },
        reservee: v.reservee,
      })
      .then(
        () => null,
        (e: { problem: { detail: string } }) => e.problem,
      );
    expect(erreur?.detail).toContain('la justification de l’arrondi');
  });

  it('les besoins en formation se choisissent dans la liste (ADR-0385, ADR-0421)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const avec = (intitules: string[]): EcritureDeLEvaluation => ({
      evaluation: { ...v.evaluation, formations: intitules.map((intitule) => ({ intitule })) },
      reservee: v.reservee,
    });
    // De la liste : l'intitulé se garde tel qu'il est choisi.
    const lue = await campagne.enregistrerEvaluation(
      session('awa'),
      agents.ibou,
      avec(['Anglais professionnel', 'Suivi et contrôle des travaux']),
    );
    expect(lue.evaluation.formations.map((f) => f.intitule)).toEqual([
      'Anglais professionnel',
      'Suivi et contrôle des travaux',
    ]);
    // Hors de la liste, écrite à la main ou retirée de la liste (ADR-0421) : refusée.
    for (const intitule of ['Formation maison', 'Arabe professionnel']) {
      await expect(
        campagne.enregistrerEvaluation(session('awa'), agents.ibou, avec([intitule])),
      ).rejects.toMatchObject({
        problem: {
          status: 422,
          code: 'campagne.formation_hors_catalogue',
          detail: `« ${intitule} » n’est pas dans la liste des formations.`,
        },
      });
    }
    // Écrite à la main avant le catalogue, déjà sur la fiche : elle se garde.
    await raw(
      `UPDATE fiches_entretien
          SET evaluation = jsonb_set(evaluation, '{formations}', '[{"intitule": "Formation maison"}]')
        WHERE tenant_id = $1 AND annee = $2 AND employee_id = $3`,
      [tenantId, ANNEE, agents.ibou],
    );
    const gardee = await campagne.enregistrerEvaluation(
      session('awa'),
      agents.ibou,
      avec(['Formation maison', 'Prise de parole en public']),
    );
    expect(gardee.evaluation.formations.map((f) => f.intitule)).toEqual([
      'Formation maison',
      'Prise de parole en public',
    ]);
    await campagne.enregistrerEvaluation(session('awa'), agents.ibou, avec([]));
  });

  it('complète, part à l’agent ; elle ne change plus', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    const complete: EcritureDeLEvaluation = {
      evaluation: {
        ...v.evaluation,
        // Un commentaire d'une phrase au moins sur chaque objectif (ADR-0339).
        objectifs: Object.fromEntries(
          v.objectifs.map((o) => [o.id, { note: 3 as const, commentaire: COMMENTAIRE_DU_N1 }]),
        ),
        competences: competencesB(false),
        // Une ligne ajoutée puis laissée vide ne part pas.
        formations: [{ intitule: 'Gestion de projet' }, { intitule: ' ' }],
        // L'entretien, confirmé le jour même de l'auto-évaluation (ADR-0265).
        entretienConfirme: true,
        dateDeLEntretien: AUJOURD_HUI,
        // Un arrondi à 2 demandé sur une moyenne de 3 : il ne part pas (ADR-0276).
        arrondi: true,
        justificationDeLArrondi: 'Sans objet.',
      },
      reservee: {
        comprehension: 'B',
        tenue: 'A',
        observations: 'Un agent fiable, à faire progresser sur les dossiers.',
      },
    };
    // Promise au N+2, Cheikh Mbaye, une fois validée de l'agent (ADR-0417,
    // ADR-0422). Deux envois qui se croisent : un seul part, l'autre reçoit
    // le refus (ADR-0289).
    const envois = await Promise.allSettled([
      campagne.transmettreEvaluation(session('awa'), agents.ibou, {
        ...complete,
        envoyerAuN2: true,
      }),
      campagne.transmettreEvaluation(session('awa'), agents.ibou, {
        ...complete,
        envoyerAuN2: true,
      }),
    ]);
    expect(envois.filter((e) => e.status === 'fulfilled')).toHaveLength(1);
    expect(envois.find((e) => e.status === 'rejected')).toMatchObject({
      reason: { problem: { status: 409, code: 'campagne.evaluation_transmise' } },
    });
    const t = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([t.evaluation.arrondi, t.evaluation.justificationDeLArrondi]).toEqual([false, '']);
    // Signée du N+1 : la partie réservée part validée avec elle, et ne
    // s'écrit plus à part (ADR-0422).
    expect([t.reserveeValideeLe, t.reserveeModifiable, t.reservee]).toEqual([
      AUJOURD_HUI,
      false,
      complete.reservee,
    ]);
    await expect(
      campagne.enregistrerPartieReservee(session('awa'), agents.ibou, RESERVEE_COMPLETE),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.reservee_validee' } });
    expect([t.n2ApresSignature, t.envoyeeAuN2Le, t.etatDesCommentaires, t.dch]).toEqual([
      true,
      null,
      'en_attente',
      'en_attente',
    ]);
    // Le N+2 ne la reçoit qu'une fois validée de l'agent (ADR-0417).
    const n2 = await campagne.ficheDuN2(session('dg'), agents.ibou);
    expect([n2.etat, n2.envoiPrevu, n2.envoyeeLe, n2.fiche, n2.modifiable]).toEqual([
      'en_attente',
      true,
      null,
      null,
      false,
    ]);
    expect((await campagne.accueil(session('dg'))).aCommenter).toEqual([]);
    expect([t.etatDeLEvaluation, t.modifiable, t.evaluationTransmiseLe]).toEqual([
      'transmise',
      false,
      AUJOURD_HUI,
    ]);
    expect(t.evaluation.formations).toEqual([{ intitule: 'Gestion de projet' }]);
    // Une justification écrite avant la règle reste en base ; la lecture la
    // laisse de côté (ADR-0357).
    await raw(
      `UPDATE fiches_entretien
          SET evaluation = jsonb_set(evaluation, '{formations,0,justification}', '"Écrite avant."')
        WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
    const relue = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(relue.evaluation.formations).toEqual([{ intitule: 'Gestion de projet' }]);
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.evaluation).toBe('transmise');
    await expect(
      campagne.enregistrerEvaluation(session('awa'), agents.ibou, complete),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_transmise' } });
    // Transmise, elle ne se prévisualise plus : le PDF est celui qui se télécharge.
    await expect(
      campagne.apercuDeLEvaluation(session('awa'), agents.ibou, complete),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_transmise' } });
  });

  it('sans équipe, dix compétences, même quand une équipe arrive après la transmission (ADR-0295)', async () => {
    // Moussa Sarr, cadre, n'encadre personne.
    expect((await campagne.agentDeLEquipe(session('awa'), agents.moussa)).encadreUneEquipe).toBe(
      false,
    );
    const t = await campagne.transmettreEvaluation(session('awa'), agents.moussa, {
      envoyerAuN2: true,
      evaluation: {
        ...evaluationDuN1Vide(),
        // Des compétences managériales envoyées quand même ne s'enregistrent pas.
        competences: { ...competencesB(false), management: 'A', exemplarite: 'C' },
        entretienConfirme: true,
        dateDeLEntretien: AUJOURD_HUI,
      },
      reservee: {
        comprehension: 'A',
        tenue: 'B',
        observations: 'Un agent fiable, à faire progresser sur les dossiers.',
      },
    });
    expect([t.etatDeLEvaluation, t.encadreUneEquipe]).toEqual(['transmise', false]);
    expect(t.evaluation.competences).toEqual(competencesB(false));

    // Fatou Sall passe à Moussa Sarr après la transmission : la grille ne bouge plus.
    await raw(`UPDATE fiches_entretien SET evaluateur_employee_id = $1 WHERE employee_id = $2`, [
      agents.moussa,
      agents.fatou,
    ]);
    try {
      const { equipe } = await campagne.accueil(session('moussa'));
      expect(equipe.map((a) => a.employeeId)).toEqual([agents.fatou]);
      const n1 = await campagne.agentDeLEquipe(session('awa'), agents.moussa);
      expect(n1.encadreUneEquipe).toBe(false);
      expect((await campagne.monEvaluation(session('moussa'))).encadreUneEquipe).toBe(false);
    } finally {
      await raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = NULL WHERE employee_id = $1`,
        [agents.fatou],
      );
    }
  });

  it('avec une équipe, quinze compétences ; la transmission fige la grille (ADR-0295)', async () => {
    // Awa Diop évalue Moussa Sarr, Fatou Sall et Ibou Ndiaye ; Cheikh Mbaye évalue Awa Diop.
    await fiche('awa', { transmise: true });
    try {
      const v = await campagne.agentDeLEquipe(session('dg'), agents.awa);
      expect([v.modifiable, v.encadreUneEquipe]).toEqual([true, true]);
      const ecriture = (competences: Record<string, 'B'>) => ({
        envoyerAuN2: false,
        evaluation: {
          ...evaluationDuN1Vide(),
          competences,
          entretienConfirme: true,
          dateDeLEntretien: AUJOURD_HUI,
        },
        reservee: {
          comprehension: 'A' as const,
          tenue: 'B' as const,
          observations: 'Un agent fiable, à faire progresser sur les dossiers.',
        },
      });
      // Les dix compétences de tout le personnel ne suffisent plus.
      const erreur = await campagne
        .transmettreEvaluation(session('dg'), agents.awa, ecriture(competencesB(false)))
        .then(
          () => null,
          (e: { problem: { status: number; code: string; detail: string } }) => e.problem,
        );
      expect(erreur).toMatchObject({ status: 422, code: 'campagne.evaluation_incomplete' });
      expect(erreur?.detail).toContain('la compétence « Management et prise de décision »');
      expect(erreur?.detail).toContain('la compétence « Exemplarité »');
      expect(erreur?.detail).not.toContain('Qualité du travail');

      const t = await campagne.transmettreEvaluation(
        session('dg'),
        agents.awa,
        ecriture(competencesB(true)),
      );
      expect([t.etatDeLEvaluation, t.encadreUneEquipe]).toEqual(['transmise', true]);
      expect(Object.keys(t.evaluation.competences)).toHaveLength(15);

      // Son équipe partie après la transmission, la fiche garde ses quinze compétences.
      const equipe = [agents.moussa, agents.fatou, agents.ibou];
      const avant = await raw(
        `SELECT employee_id, evaluateur_employee_id FROM fiches_entretien
          WHERE employee_id = ANY($1)`,
        [equipe],
      );
      await raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = $1 WHERE employee_id = ANY($2)`,
        [agents.dg, equipe],
      );
      const espion = vi.spyOn(PDFDocument.prototype, 'text');
      try {
        expect((await campagne.accueil(session('awa'))).equipe).toEqual([]);
        const n1 = await campagne.agentDeLEquipe(session('dg'), agents.awa);
        expect(n1.encadreUneEquipe).toBe(true);
        expect((await campagne.monEvaluation(session('awa'))).encadreUneEquipe).toBe(true);
        await campagne.pdfDeLEquipe(session('dg'), agents.awa);
        const texte = espion.mock.calls.map((appel) => String(appel[0])).join(' ');
        expect(texte).toContain('Exemplarité');
      } finally {
        espion.mockRestore();
        for (const r of avant.rows as { employee_id: string; evaluateur_employee_id: string }[]) {
          await raw(
            `UPDATE fiches_entretien SET evaluateur_employee_id = $1 WHERE employee_id = $2`,
            [r.evaluateur_employee_id, r.employee_id],
          );
        }
      }
    } finally {
      await raw(`DELETE FROM fiches_entretien WHERE employee_id = $1`, [agents.awa]);
    }
  });

  it('ne s’ouvre qu’à l’évaluateur, et pendant la période', async () => {
    const vide = { evaluation: evaluationDuN1Vide(), reservee: partieReserveeVide() };
    await expect(
      campagne.enregistrerEvaluation(session('fatou'), agents.moussa, vide),
    ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.agent_hors_equipe' } });
    // Ousmane Fall a transmis ; son évaluateur pour la campagne est Cheikh Mbaye.
    await raw(
      `UPDATE fiches_entretien SET auto = '{}'::jsonb, auto_transmise_le = now()
        WHERE employee_id = $1`,
      [agents.ousmane],
    );
    await periode(-20, -15, -1);
    await expect(
      campagne.enregistrerEvaluation(session('dg'), agents.ousmane, vide),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_fermee' } });
    await periode(-2, 3, 10);
    const v = await campagne.enregistrerEvaluation(session('dg'), agents.ousmane, vide);
    expect(v.etatDeLEvaluation).toBe('en_cours');
  });
});

/** La réponse de l'agent à la validation : non, ou oui et ses commentaires (ADR-0294). */
const SANS_COMMENTAIRE = { aDesCommentaires: false, commentaires: '' } as const;
const avecCommentaires = (commentaires: string) => ({ aDesCommentaires: true, commentaires });

describe('la validation par l’agent (ADR-0217)', () => {
  it('se lit une fois transmise, sans le brouillon du N+1 ni la partie réservée', async () => {
    // Cheikh Mbaye a commencé l'évaluation d'Ousmane Fall, sans la transmettre.
    const attente = await campagne.monEvaluation(session('ousmane'));
    expect([attente.etat, attente.evaluation, attente.validable]).toEqual([
      'en_attente',
      null,
      false,
    ]);
    await expect(
      campagne.validerMonEvaluation(session('ousmane'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_transmise' },
    });

    const v = await campagne.monEvaluation(session('ibou'));
    expect([v.etat, v.transmiseLe, v.validable]).toEqual(['a_valider', AUJOURD_HUI, true]);
    expect(v.encadreUneEquipe).toBe(false);
    expect(v.evaluation?.formations).toEqual([{ intitule: 'Gestion de projet' }]);
    expect(v.evaluateur).toMatchObject({ prenom: 'Awa', nom: 'DIOP' });
    expect(JSON.stringify(v)).not.toContain('comprehension');
    expect((await campagne.accueil(session('ibou'))).monEvaluation).toEqual({
      etat: 'a_valider',
      transmiseLe: AUJOURD_HUI,
      valideeLe: null,
    });
    // Rien à télécharger avant la validation (ADR-0269).
    await expect(campagne.pdfDeMonEvaluation(session('ibou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_validee' },
    });
  });

  it('ne se renvoie pas au N+1 ; un ancien renvoi se lit comme un brouillon du N+1 (ADR-0267)', async () => {
    const v = await campagne.monEvaluation(session('ibou'));
    expect(v).not.toHaveProperty('renvoyable');
    expect(v).not.toHaveProperty('renvoi');
    // Un renvoi d'avant l'ADR-0267, resté en base : le N+1 retrouve son
    // brouillon, et le mot de l'agent ne s'affiche plus nulle part.
    await raw(
      `UPDATE fiches_entretien
          SET evaluation_transmise_le = NULL, renvoyee_le = now(), renvoi_mot = 'À revoir.'
        WHERE employee_id = $1`,
      [agents.ibou],
    );
    expect((await campagne.monEvaluation(session('ibou'))).etat).toBe('en_attente');
    const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([n1.etatDeLEvaluation, n1.modifiable]).toEqual(['en_cours', true]);
    expect(JSON.stringify(n1)).not.toContain('À revoir.');
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.evaluation).toBe('en_cours');
    await raw(
      `UPDATE fiches_entretien
          SET evaluation_transmise_le = now(), renvoyee_le = NULL, renvoi_mot = NULL
        WHERE employee_id = $1`,
      [agents.ibou],
    );
  });

  it('ne se valide qu’avec la réponse sur les commentaires, et sur un oui, les commentaires (ADR-0294)', async () => {
    const refus = (c: CommentairesDeLAgent) =>
      campagne.validerMonEvaluation(session('ibou'), c).then(
        () => null,
        (e: { problem: { status: number; code: string; detail: string } }) => e.problem,
      );
    expect(await refus({ aDesCommentaires: null, commentaires: '' })).toMatchObject({
      status: 422,
      code: 'campagne.validation_incomplete',
      detail: 'À compléter : la réponse sur les commentaires.',
    });
    expect(await refus(avecCommentaires(' \n  '))).toMatchObject({
      status: 422,
      detail: 'À compléter : vos commentaires.',
    });
    // Le brouillon se garde, et reste à l'agent : ni le N+1 ni le N+2 ne le lisent.
    const brouillon = await campagne.enregistrerMesCommentaires(
      session('ibou'),
      avecCommentaires('Brouillon pas encore relu.'),
    );
    expect(brouillon.commentaires).toEqual(avecCommentaires('Brouillon pas encore relu.'));
    expect((await campagne.monEvaluation(session('ibou'))).commentaires.commentaires).toBe(
      'Brouillon pas encore relu.',
    );
    expect((await campagne.agentDeLEquipe(session('awa'), agents.ibou)).commentairesDeLAgent).toBe(
      null,
    );
    // Le N+2 n'a pas encore la fiche : elle lui arrive validée (ADR-0417).
    expect((await campagne.ficheDuN2(session('dg'), agents.ibou)).fiche).toBeNull();
    expect((await campagne.monEvaluation(session('ibou'))).etat).toBe('a_valider');
    // Sans évaluation transmise, rien ne s'écrit.
    await expect(
      campagne.enregistrerMesCommentaires(session('ousmane'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_transmise' },
    });
  });

  it('validée, elle ne change plus : ni nouvelle validation, ni écriture du N+1', async () => {
    const v = await campagne.validerMonEvaluation(
      session('ibou'),
      avecCommentaires('  Le troisième objectif dépendait d’un tiers.  '),
    );
    expect([v.etat, v.valideeLe, v.validable]).toEqual(['validee', AUJOURD_HUI, false]);
    expect(v.evaluation?.formations).toEqual([{ intitule: 'Gestion de projet' }]);
    // La réponse part avec la validation ; le N+1 la lit, le N+2 une fois la
    // fiche arrivée (ADR-0294, ADR-0417).
    const reponse = avecCommentaires('Le troisième objectif dépendait d’un tiers.');
    expect(v.commentaires).toEqual(reponse);
    expect(
      (await campagne.agentDeLEquipe(session('awa'), agents.ibou)).commentairesDeLAgent,
    ).toEqual(reponse);
    // Signée du N+1 à la transmission (ADR-0422), la fiche validée de l'agent
    // arrive aussitôt chez le N+2, promis à la transmission (ADR-0417).
    expect((await campagne.ficheDuN2(session('dg'), agents.ibou)).envoyeeLe).toBe(AUJOURD_HUI);
    await expect(
      campagne.validerMonEvaluation(session('ibou'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_validee' },
    });
    // Validée, la réponse ne se réécrit plus, même incomplète : l'état d'abord.
    await expect(
      campagne.validerMonEvaluation(session('ibou'), { aDesCommentaires: null, commentaires: '' }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_validee' } });
    await expect(
      campagne.enregistrerMesCommentaires(session('ibou'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_validee' } });
    await expect(
      campagne.enregistrerEvaluation(session('awa'), agents.ibou, {
        evaluation: evaluationDuN1Vide(),
        reservee: partieReserveeVide(),
      }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_validee' } });
    const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([n1.etatDeLEvaluation, n1.valideeLe, n1.modifiable]).toEqual([
      'validee',
      AUJOURD_HUI,
      false,
    ]);
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)?.evaluation).toBe('validee');
  });

  it('ne se valide plus après la date de fin : la fiche est verrouillée (ADR-0273)', async () => {
    await periode(-20, -15, -1);
    const v = await campagne.monEvaluation(session('moussa'));
    expect([v.etat, v.validable]).toEqual(['a_valider', false]);
    await expect(
      campagne.validerMonEvaluation(session('moussa'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_terminee' },
    });
    await expect(
      campagne.enregistrerMesCommentaires(session('moussa'), SANS_COMMENTAIRE),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_terminee' } });
    // Les dates repoussées, la fiche se déverrouille. Sur un non, un texte
    // resté du brouillon ne part pas.
    await periode(-2, 3, 10);
    const validee = await campagne.validerMonEvaluation(session('moussa'), {
      aDesCommentaires: false,
      commentaires: 'Un texte resté là.',
    });
    expect([validee.etat, validee.commentaires]).toEqual(['validee', SANS_COMMENTAIRE]);
  });

  it('signée du N+1 à la transmission, validée de l’agent, la fiche est chez le N+2 ; la partie réservée ne change plus (ADR-0417, ADR-0422)', async () => {
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([
      v.valideeLe,
      v.reserveeValideeLe,
      v.reserveeModifiable,
      v.envoyeeAuN2Le,
      v.etatDesCommentaires,
      v.dch,
    ]).toEqual([AUJOURD_HUI, AUJOURD_HUI, false, AUJOURD_HUI, 'a_commenter', 'en_attente']);
    // Partie validée avec l'évaluation, elle ne se valide ni ne s'écrit plus.
    await expect(campagne.validerPartieReservee(session('awa'), agents.ibou)).rejects.toMatchObject(
      {
        problem: { status: 409, code: 'campagne.reservee_validee' },
      },
    );
    await expect(
      campagne.enregistrerPartieReservee(session('awa'), agents.ibou, RESERVEE_COMPLETE),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.reservee_validee' } });
    // Le N+2 ne valide pas la partie réservée : son évaluateur seulement.
    await expect(campagne.validerPartieReservee(session('dg'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_hors_equipe' },
    });
    // Le N+2 la lit en entier, avec la réponse de l'agent.
    const n2 = await campagne.ficheDuN2(session('dg'), agents.ibou);
    expect([n2.etat, n2.envoyeeLe, n2.modifiable]).toEqual(['a_commenter', AUJOURD_HUI, true]);
    expect(n2.fiche?.commentairesDeLAgent).toEqual(
      avecCommentaires('Le troisième objectif dépendait d’un tiers.'),
    );

    // Moussa Sarr, validée de l'agent après la réouverture : sa fiche est
    // aussi partie chez le N+2, sans autre geste du N+1.
    const moussa = await campagne.agentDeLEquipe(session('awa'), agents.moussa);
    expect([moussa.reserveeValideeLe, moussa.envoyeeAuN2Le, moussa.etatDesCommentaires]).toEqual([
      AUJOURD_HUI,
      AUJOURD_HUI,
      'a_commenter',
    ]);
  });

  it('n’existe pas sans évaluation : au sommet, en stage, sans dossier', async () => {
    for (const qui of ['dg', 'lamine', 'admin'] as const) {
      await expect(campagne.monEvaluation(session(qui))).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.sans_auto_evaluation' },
      });
    }
    expect((await campagne.accueil(session('dg'))).monEvaluation).toBeNull();
    expect((await campagne.accueil(session('fatou'))).monEvaluation?.etat).toBe('en_attente');
  });
});

describe('le verrouillage à la fin de la campagne (ADR-0273)', () => {
  it('après la date de fin, plus personne ne modifie la fiche', async () => {
    // La fiche d'Ibou Ndiaye, validée, attend les commentaires de Cheikh Mbaye.
    expect((await campagne.ficheDuN2(session('dg'), agents.ibou)).modifiable).toBe(true);
    await periode(-20, -15, -1);
    expect((await campagne.ficheDuN2(session('dg'), agents.ibou)).modifiable).toBe(false);
    for (const geste of [
      () => campagne.enregistrerCommentaires(session('dg'), agents.ibou, 'Trop tard.'),
      () => campagne.transmettreCommentaires(session('dg'), agents.ibou, 'Trop tard.'),
      () => campagne.reprendreAuN2(session('awa'), agents.ibou),
      () => campagne.validerPartieReservee(session('awa'), agents.fatou),
    ]) {
      await expect(geste()).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.evaluation_terminee' },
      });
    }
    // La fiche se lit toujours, sans changer.
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([v.phase, v.modifiable, v.etatDesCommentaires]).toEqual([
      'terminee',
      false,
      'a_commenter',
    ]);
    await periode(-2, 3, 10);
  });
});

describe('les commentaires du N+2 (ADR-0218)', () => {
  it('le N+2 ne voit que les fiches que le N+1 lui envoie, une fois arrivées (ADR-0255, ADR-0417)', async () => {
    // Cheikh Mbaye évalue Awa Diop, qui évalue Ibou Ndiaye, Fatou Sall et Moussa Sarr.
    // L'évaluation de Fatou Sall n'est pas transmise : sa fiche n'est pas chez le N+2.
    const { aCommenter, equipe } = await campagne.accueil(session('dg'));
    expect(aCommenter.map((a) => [a.employeeId, a.commentaires])).toEqual([
      [agents.ibou, 'a_commenter'],
      [agents.moussa, 'a_commenter'],
    ]);
    expect(aCommenter[0]!.n1).toMatchObject({ prenom: 'Awa', nom: 'DIOP' });
    expect(aCommenter.map((a) => a.email)).toEqual([null, 'moussa.sarr@camp.test']);
    // Au sommet de l'organigramme, son équipe n'a pas de N+2.
    expect(equipe.every((a) => a.commentaires === null)).toBe(true);
    const awa = await campagne.accueil(session('awa'));
    expect(awa.aCommenter).toEqual([]);
    expect(awa.equipe.find((a) => a.employeeId === agents.ibou)?.commentaires).toBe('a_commenter');
  });

  it('s’ouvre au N+2 en entier, partie réservée comprise, dès son arrivée', async () => {
    const v = await campagne.ficheDuN2(session('dg'), agents.ibou);
    expect([v.etat, v.modifiable, v.valideeLe]).toEqual(['a_commenter', true, AUJOURD_HUI]);
    expect(v.fiche?.reservee.comprehension).toBe('B');
    expect(v.fiche?.evaluation.formations).toEqual([{ intitule: 'Gestion de projet' }]);
    expect(v.agent.evaluateur).toMatchObject({ prenom: 'Awa', nom: 'DIOP' });

    const attente = await campagne.ficheDuN2(session('dg'), agents.fatou);
    expect([attente.etat, attente.fiche, attente.modifiable]).toEqual(['en_attente', null, false]);
    await expect(
      campagne.enregistrerCommentaires(session('dg'), agents.fatou, 'Trop tôt.'),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.fiche_non_envoyee' } });

    // Le N+1 n'est pas le N+2 ; sans N+2 (le N+1 au sommet), personne ne l'est.
    for (const [qui, agent] of [
      ['awa', agents.ibou],
      ['dg', agents.ousmane],
      ['fatou', agents.moussa],
    ] as const) {
      await expect(campagne.ficheDuN2(session(qui), agent)).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.agent_hors_perimetre' },
      });
    }
  });

  it('garde le brouillon, que le N+1 ne lit pas', async () => {
    const v = await campagne.enregistrerCommentaires(session('dg'), agents.ibou, 'Brouillon.');
    expect([v.etat, v.commentaires]).toEqual(['en_cours', 'Brouillon.']);
    const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect(n1.n2).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
    expect([n1.etatDesCommentaires, n1.commentairesDuN2]).toEqual(['en_cours', null]);
    expect((await campagne.agentDeLEquipe(session('dg'), agents.ousmane)).n2).toBeNull();
  });

  it('le N+2 de l’envoi garde la fiche, même quand l’organigramme change (ADR-0289)', async () => {
    // Awa Diop passe sous Ousmane Fall pour la campagne : Ousmane Fall devient
    // le N+2 de son équipe pour ce qui n'est pas encore envoyé. Les fiches
    // déjà envoyées restent à Cheikh Mbaye, qui les a reçues.
    const { rows } = await raw(
      `SELECT evaluateur_employee_id AS e FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.awa, ANNEE],
    );
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, evaluateur_employee_id)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (tenant_id, employee_id, annee)
       DO UPDATE SET evaluateur_employee_id = EXCLUDED.evaluateur_employee_id`,
      [randomUUID(), tenantId, agents.awa, ANNEE, agents.ousmane],
    );
    try {
      const cheikh = await campagne.accueil(session('dg'));
      expect(cheikh.aCommenter.map((a) => a.employeeId)).toEqual([agents.ibou, agents.moussa]);
      const v = await campagne.ficheDuN2(session('dg'), agents.ibou);
      expect([v.etat, v.modifiable, v.fiche?.reservee.comprehension]).toEqual([
        'en_cours',
        true,
        'B',
      ]);
      // Le nouveau N+2 n'a rien reçu : ces fiches ne s'ouvrent pas pour Ousmane Fall.
      expect((await campagne.accueil(session('ousmane'))).aCommenter).toEqual([]);
      for (const geste of [
        () => campagne.ficheDuN2(session('ousmane'), agents.ibou),
        () => campagne.pdfDuN2(session('ousmane'), agents.ibou),
        () => campagne.enregistrerCommentaires(session('ousmane'), agents.ibou, 'Lu.'),
      ]) {
        await expect(geste()).rejects.toMatchObject({
          problem: { status: 404, code: 'campagne.agent_hors_perimetre' },
        });
      }
      // Le N+1 voit le N+2 de l'envoi ; pour une fiche pas encore envoyée, le N+2 d'aujourd'hui.
      expect((await campagne.agentDeLEquipe(session('awa'), agents.ibou)).n2).toMatchObject({
        prenom: 'Cheikh',
        nom: 'MBAYE',
      });
      expect((await campagne.agentDeLEquipe(session('awa'), agents.fatou)).n2).toMatchObject({
        prenom: 'Ousmane',
        nom: 'FALL',
      });
      const brouillon = await campagne.enregistrerCommentaires(
        session('dg'),
        agents.ibou,
        'Brouillon.',
      );
      expect(brouillon.etat).toBe('en_cours');
    } finally {
      await raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = $3 WHERE employee_id = $1 AND annee = $2`,
        [agents.awa, ANNEE, rows[0]?.e ?? null],
      );
    }
  });

  it('le N+2 transmet la fiche à la DCH avec ses commentaires : elle ne change plus ; l’agent ne les lit jamais (ADR-0417)', async () => {
    const texte = 'Un agent fiable, à préparer à plus de responsabilités.';
    const v = await campagne.transmettreCommentaires(session('dg'), agents.ibou, texte);
    expect([v.etat, v.transmisLe, v.transmiseALaDCHLe, v.modifiable, v.commentaires]).toEqual([
      'transmis',
      AUJOURD_HUI,
      AUJOURD_HUI,
      false,
      texte,
    ]);
    // La copie finale du N+2 : la fiche entière, transmise.
    expect(v.fiche?.reservee.comprehension).toBe('B');
    await expect(
      campagne.transmettreCommentaires(session('dg'), agents.ibou, 'Encore.'),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.commentaires_transmis' } });
    const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([n1.etatDesCommentaires, n1.dch, n1.transmiseALaDCHLe]).toEqual([
      'transmis',
      'transmise',
      AUJOURD_HUI,
    ]);
    expect(n1.commentairesDuN2).toEqual({
      texte,
      le: AUJOURD_HUI,
      par: { prenom: 'Cheikh', nom: 'MBAYE', poste: 'Direction générale' },
    });
    expect(JSON.stringify(await campagne.monEvaluation(session('ibou')))).not.toContain('fiable');
    const { equipe } = await campagne.accueil(session('awa'));
    expect(equipe.find((a) => a.employeeId === agents.ibou)).toMatchObject({
      commentaires: 'transmis',
      dch: 'transmise',
    });
    // Transmise, elle quitte les fiches à valider du N+2 pour ses copies finales.
    const cheikh = await campagne.accueil(session('dg'));
    expect(cheikh.aCommenter.map((a) => a.employeeId)).toEqual([agents.moussa]);
    expect(cheikh.copiesFinales).toEqual([
      expect.objectContaining({
        employeeId: agents.ibou,
        transmiseLe: AUJOURD_HUI,
        n1: expect.objectContaining({ prenom: 'Awa', nom: 'DIOP' }),
      }),
    ]);
  });

  it('sans un mot, la fiche part à la DCH sans commentaire', async () => {
    const v = await campagne.transmettreCommentaires(session('dg'), agents.moussa, '');
    expect([v.etat, v.commentaires, v.transmiseALaDCHLe]).toEqual(['transmis', '', AUJOURD_HUI]);
    expect(
      (await campagne.agentDeLEquipe(session('awa'), agents.moussa)).commentairesDuN2?.texte,
    ).toBe('');
  });
});

describe('la transmission à la DCH (ADR-0221, ADR-0417)', () => {
  it('transmise par le N+2, la fiche reste au N+1 qui l’évalue, et ne change plus', async () => {
    const avant = await campagne.accueil(session('awa'));
    expect(avant.equipe.find((a) => a.employeeId === agents.ibou)?.dch).toBe('transmise');
    expect(avant.equipe.find((a) => a.employeeId === agents.fatou)?.dch).toBe('en_attente');
    const v = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([v.dch, v.transmiseALaDCHLe, v.modifiable, v.reserveeModifiable]).toEqual([
      'transmise',
      AUJOURD_HUI,
      false,
      false,
    ]);
    // Plus de geste du N+1 sur une fiche partie.
    for (const geste of [
      () => campagne.validerPartieReservee(session('awa'), agents.ibou),
      () => campagne.reprendreAuN2(session('awa'), agents.ibou),
    ]) {
      await expect(geste()).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.fiche_transmise' },
      });
    }
    // Transmise, elle reste au N+1 qui l'évaluait, même si l'organigramme
    // change ensuite (ADR-0222, ADR-0289).
    await raw(
      `UPDATE fiches_entretien SET evaluateur_employee_id = $3 WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE, agents.dg],
    );
    try {
      expect((await campagne.agentDeLEquipe(session('awa'), agents.ibou)).dch).toBe('transmise');
      await expect(campagne.agentDeLEquipe(session('dg'), agents.ibou)).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.agent_hors_equipe' },
      });
      await expect(campagne.pdfDeLEquipe(session('dg'), agents.ibou)).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.agent_hors_equipe' },
      });
    } finally {
      await raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = $3 WHERE employee_id = $1 AND annee = $2`,
        [agents.ibou, ANNEE, agents.awa],
      );
    }
  });

  it('chez le N+2, elle attend ; le N+1 la reprend pour de bon, et elle part aussitôt à la DCH', async () => {
    // La fiche de Moussa Sarr, de retour chez le N+2, qui n'a pas encore transmis.
    await raw(
      `UPDATE fiches_entretien SET commentaires_n2 = 'Brouillon du N+2.',
              commentaires_n2_transmis_le = NULL, transmise_dch_le = NULL,
              transmise_dch_par = NULL, identite_figee = NULL
        WHERE employee_id = $1 AND annee = $2`,
      [agents.moussa, ANNEE],
    );
    const attente = await campagne.agentDeLEquipe(session('awa'), agents.moussa);
    expect([attente.etatDesCommentaires, attente.dch]).toEqual(['en_cours', 'en_attente']);

    const reprise = await campagne.reprendreAuN2(session('awa'), agents.moussa);
    expect([
      reprise.etatDesCommentaires,
      reprise.dch,
      reprise.repriseAuN2Le,
      reprise.transmiseALaDCHLe,
    ]).toEqual(['reprise', 'transmise', AUJOURD_HUI, AUJOURD_HUI]);
    // Le N+2 en garde la copie finale, sans plus la commenter.
    const copie = await campagne.ficheDuN2(session('dg'), agents.moussa);
    expect([copie.etat, copie.modifiable, copie.repriseLe, copie.transmiseALaDCHLe]).toEqual([
      'reprise',
      false,
      AUJOURD_HUI,
      AUJOURD_HUI,
    ]);
    expect(copie.fiche?.evaluation.competences.qualite).toBe('B');
    await expect(
      campagne.enregistrerCommentaires(session('dg'), agents.moussa, 'Encore.'),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.fiche_reprise' } });
    const { aCommenter, copiesFinales } = await campagne.accueil(session('dg'));
    expect(aCommenter.map((a) => a.employeeId)).not.toContain(agents.moussa);
    expect(copiesFinales.map((a) => a.employeeId)).toContain(agents.moussa);
    await expect(campagne.reprendreAuN2(session('awa'), agents.moussa)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_transmise' },
    });
  });

  it('sans N+2, elle part à la DCH dès qu’elle est validée de l’agent et du N+1', async () => {
    // Cheikh Mbaye, au sommet de l'organigramme, évalue Ousmane Fall : la
    // fiche ne peut pas être envoyée à un N+2 (ADR-0278).
    await expect(
      campagne.transmettreEvaluation(session('dg'), agents.ousmane, {
        evaluation: evaluationDuN1Vide(),
        reservee: partieReserveeVide(),
        envoyerAuN2: true,
      }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.sans_n2' } });
    // Une fiche transmise avant l'ADR-0422, sa partie réservée remplie après
    // (ADR-0356) : le N+1 la valide.
    await raw(
      `UPDATE fiches_entretien SET evaluation_transmise_le = now(), validee_le = now(),
              reservee = $3::jsonb
        WHERE employee_id = $1 AND annee = $2`,
      [agents.ousmane, ANNEE, JSON.stringify(RESERVEE_COMPLETE)],
    );
    const { equipe } = await campagne.accueil(session('dg'));
    const ousmane = equipe.find((a) => a.employeeId === agents.ousmane);
    expect([ousmane?.commentaires, ousmane?.dch]).toEqual([null, 'en_attente']);
    await expect(campagne.reprendreAuN2(session('dg'), agents.ousmane)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_pas_chez_le_n2' },
    });
    const v = await campagne.validerPartieReservee(session('dg'), agents.ousmane);
    expect([v.dch, v.reserveeValideeLe, v.n2]).toEqual(['transmise', AUJOURD_HUI, null]);
  });

  it('sans envoi au N+2, elle n’y passe jamais : validée de l’agent, elle attend le N+1 (ADR-0417)', async () => {
    // La fiche de Fatou Sall, de l'équipe de Awa Diop : l'évaluation part
    // sans envoi au N+2, puis l'agent la valide ; la fiche reprend ensuite
    // son état.
    const { rows } = await raw(
      `SELECT auto_transmise_le, evaluation, evaluation_transmise_le, validee_le
         FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.fatou, ANNEE],
    );
    const avant = rows[0];
    await raw(
      `UPDATE fiches_entretien
          SET auto_transmise_le = now(), evaluation = '{}'::jsonb,
              evaluation_transmise_le = now(), validee_le = now()
        WHERE employee_id = $1 AND annee = $2`,
      [agents.fatou, ANNEE],
    );
    try {
      const n1 = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
      expect(n1.n2).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
      expect([n1.n2ApresSignature, n1.envoyeeAuN2Le, n1.etatDesCommentaires, n1.dch]).toEqual([
        false,
        null,
        null,
        'en_attente',
      ]);
      const { aCommenter } = await campagne.accueil(session('dg'));
      expect(aCommenter.map((a) => a.employeeId)).not.toContain(agents.fatou);
      const n2 = await campagne.ficheDuN2(session('dg'), agents.fatou);
      expect([n2.etat, n2.envoiPrevu, n2.fiche, n2.envoyeeLe, n2.modifiable]).toEqual([
        'en_attente',
        false,
        null,
        null,
        false,
      ]);
      await expect(campagne.reprendreAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.fiche_pas_chez_le_n2' },
      });
      const dch = { ...session('awa'), capacites: ['pilotage'] } as SessionUser;
      const suivi = await campagne.suiviDeLaDCH(dch);
      const ligne = suivi.fiches.find((f) => f.employeeId === agents.fatou)!;
      expect(ligne.etape).toBe('en_signature');
      expect(parcoursDeLaFiche(ligne.parcours).statut).toBe('validation_par_le_n1');
    } finally {
      await raw(
        `UPDATE fiches_entretien
            SET auto_transmise_le = $3, evaluation = $4,
                evaluation_transmise_le = $5, validee_le = $6
          WHERE employee_id = $1 AND annee = $2`,
        [
          agents.fatou,
          ANNEE,
          avant?.auto_transmise_le ?? null,
          avant?.evaluation ?? null,
          avant?.evaluation_transmise_le ?? null,
          avant?.validee_le ?? null,
        ],
      );
    }
  });

  it('la DCH suit chaque fiche de l’année, et lit en entier celles qui lui sont transmises', async () => {
    for (const geste of [
      () => campagne.suiviDeLaDCH(session('awa')),
      () => campagne.ficheDeLaDCH(session('awa'), agents.ibou),
      () => campagne.pdfDeLaDCH(session('awa'), agents.ibou),
    ]) {
      await expect(geste()).rejects.toMatchObject({ problem: { status: 403 } });
    }
    // L'habilitation « Tableau de bord », confiée par la DCH : le compte
    // d'administration ne la tient plus pour la campagne (ADR-0398).
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    const suivi = await campagne.suiviDeLaDCH(dch);
    // Le brouillon de Fatou Sall ne compte pas : son auto-évaluation n'est pas faite.
    expect(suivi.fiches.map((f) => [f.nom, f.etape])).toEqual([
      ['DIOP', 'auto_non_faite'],
      ['FALL', 'transmise'],
      ['NDIAYE', 'transmise'],
      ['SALL', 'auto_non_faite'],
      ['SARR', 'transmise'],
    ]);
    // L'abrégé de la direction, et son nom en toutes lettres pour l'infobulle (ADR-0309).
    expect(suivi.fiches[2]).toMatchObject({
      direction: 'DCH',
      directionNom: 'Direction du Capital Humain',
      n1: { prenom: 'Awa', nom: 'DIOP' },
      transmiseLe: AUJOURD_HUI,
    });
    // La fiche de suivi (ADR-0347) : les jours du parcours, et le N+2, la
    // personne qui a reçu la fiche ou qui la recevrait. Awa Diop, que le DG
    // évalue, n'a pas de N+2 : sa validation ne passera que par l'agent.
    const ligne = (nom: string) => suivi.fiches.find((x) => x.nom === nom)!;
    expect(ligne('DIOP')).toMatchObject({
      n2: null,
      parcours: { autoTransmiseLe: null, evaluationTransmiseLe: null, transmiseALaDCHLe: null },
    });
    expect(ligne('SALL').n2).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
    expect(ligne('NDIAYE')).toMatchObject({
      n2: { prenom: 'Cheikh', nom: 'MBAYE' },
      parcours: { evaluationCommencee: true, transmiseALaDCHLe: AUJOURD_HUI },
    });
    const ndiaye = ligne('NDIAYE').parcours;
    for (const fait of [
      ndiaye.autoTransmiseLe,
      ndiaye.evaluationTransmiseLe,
      ndiaye.envoyeeAuN2Le,
      ndiaye.valideeLe,
      ndiaye.reserveeValideeLe,
      ndiaye.commentairesDuN2Le,
    ]) {
      expect(fait).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(parcoursDeLaFiche(ndiaye).libelle).toBe('Transmis à la DCH');
    expect(parcoursDeLaFiche(ligne('SALL').parcours).libelle).toBe('Auto-évaluation en cours');
    // Le bilan des évaluateurs (ADR-0379) : chaque fiche nomme son
    // évaluateur de la campagne ou, transmise, la personne qui l'a
    // transmise ; le suivi présente les évaluateurs sans doublon, avec leur
    // direction d'aujourd'hui.
    expect(suivi.fiches.map((f) => [f.nom, f.evaluateurId])).toEqual([
      ['DIOP', agents.dg],
      ['FALL', agents.dg],
      ['NDIAYE', agents.awa],
      ['SALL', agents.awa],
      ['SARR', agents.awa],
    ]);
    expect(suivi.evaluateurs).toEqual([
      {
        employeeId: agents.awa,
        prenom: 'Awa',
        nom: 'DIOP',
        poste: 'Responsable du département',
        direction: 'DCH',
        directionNom: 'Direction du Capital Humain',
      },
      {
        employeeId: agents.dg,
        prenom: 'Cheikh',
        nom: 'MBAYE',
        poste: 'Direction générale',
        direction: 'DG',
        directionNom: 'Direction Générale',
      },
    ]);
    const bilan = bilanDesEvaluateurs(suivi);
    expect(
      bilan.evaluateurs.map((b) => [
        b.evaluateur.nom,
        b.transmises.map((f) => f.nom),
        b.nonTransmises.map((f) => f.nom),
        b.taux,
      ]),
    ).toEqual([
      ['DIOP', ['NDIAYE', 'SARR'], ['SALL'], 2 / 3],
      ['MBAYE', ['FALL'], ['DIOP'], 1 / 2],
    ]);
    expect(bilan.sansEvaluateur).toEqual([]);
    expect((await campagne.accueil(dch)).dch).toEqual({ fiches: 5, transmises: 3 });
    // Le compte d'administration règle la campagne sans la suivre (ADR-0398).
    expect((await campagne.accueil(session('admin'))).dch).toBeNull();
    expect((await campagne.accueil(session('awa'))).dch).toBeNull();

    await expect(campagne.ficheDeLaDCH(dch, agents.awa)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_non_transmise' },
    });
    // Membre de la DCH ou non, sa propre fiche ne s'ouvre pas depuis le suivi :
    // la partie réservée et les commentaires du N+2 ne sont pas pour l'agent
    // (ADR-0289). Sauf pour la personne qui dirige la DCH (ADR-0311).
    const ibouDCH = { ...session('ibou'), capacites: ['pilotage'] } as SessionUser;
    for (const geste of [
      () => campagne.ficheDeLaDCH(ibouDCH, agents.ibou),
      () => campagne.pdfDeLaDCH(ibouDCH, agents.ibou),
    ]) {
      await expect(geste()).rejects.toMatchObject({
        problem: { status: 403, code: 'campagne.sa_propre_fiche' },
      });
    }
    expect((await campagne.suiviDeLaDCH(ibouDCH)).fiches.map((x) => [x.nom, x.ouvrable])).toEqual([
      ['DIOP', false],
      ['FALL', true],
      ['NDIAYE', false],
      ['SALL', false],
      ['SARR', true],
    ]);
    // La personne qui dirige la DCH lit la sienne, partie réservée comprise (ADR-0311).
    await raw(
      `UPDATE org_units SET direction_du_personnel = true, manager_employee_id = $1 WHERE id = $2`,
      [agents.ibou, unites.dch],
    );
    expect((await campagne.ficheDeLaDCH(ibouDCH, agents.ibou)).fiche.reservee.comprehension).toBe(
      'B',
    );
    expect((await campagne.pdfDeLaDCH(ibouDCH, agents.ibou)).pdf.length).toBeGreaterThan(0);
    expect(
      (await campagne.suiviDeLaDCH(ibouDCH)).fiches.find((x) => x.nom === 'NDIAYE')?.ouvrable,
    ).toBe(true);
    await raw(
      `UPDATE org_units SET direction_du_personnel = false, manager_employee_id = NULL WHERE id = $1`,
      [unites.dch],
    );
    // Sans direction à la DCH, le compte d'administration ne lit pas la
    // fiche pour autant (ADR-0398) ; qui tient le tableau de bord, si.
    await expect(campagne.ficheDeLaDCH(session('admin'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 403, code: 'auth.forbidden' },
    });
    const f = await campagne.ficheDeLaDCH(dch, agents.ibou);
    expect(f.fiche.reservee.comprehension).toBe('B');
    expect(f.commentairesDuN2?.texte).toBe(
      'Un agent fiable, à préparer à plus de responsabilités.',
    );
    expect([f.transmiseLe, f.valideeLe, f.repriseAuN2Le]).toEqual([AUJOURD_HUI, AUJOURD_HUI, null]);
    // Transmise par le N+2, après ses commentaires (ADR-0417).
    expect(f.transmisePar).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
    expect(f.evaluePar).toMatchObject({ prenom: 'Awa', nom: 'DIOP' });
    expect(f.n2).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });

    const espion = vi.spyOn(PDFDocument.prototype, 'text');
    try {
      const { filename, pdf } = await campagne.pdfDeLaDCH(dch, agents.ibou);
      expect(filename).toBe(`fiche-entretien-${ANNEE}-CAMP-IBOU-complete.pdf`);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      // La date de l'entretien confirmée par le N+1, plus « À fixer » (ADR-0265).
      expect(espion.mock.calls.map((appel) => String(appel[0]))).not.toContain('À fixer');
    } finally {
      espion.mockRestore();
    }
  });

  it('l’archive des fiches : un dossier par direction ou projet, « matricule-prenom-nom.pdf » (ADR-0419)', async () => {
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    // Ni l'agent ni le compte d'administration ne la téléchargent (ADR-0398).
    for (const qui of [session('awa'), session('admin')]) {
      await expect(campagne.archiveDesFiches(qui)).rejects.toMatchObject({
        problem: { status: 403, code: 'auth.forbidden' },
      });
    }
    const lire = async (user: SessionUser) => {
      const archive = await campagne.archiveDesFiches(user);
      const morceaux: Buffer[] = [];
      const complete = await archive.ecrire({
        ecrire: async (m) => {
          morceaux.push(m);
        },
        abandonnee: () => false,
      });
      const entrees = lireLeZip(Buffer.concat(morceaux));
      return { archive, complete, entrees, noms: entrees.map((e) => e.nom) };
    };
    const racine = `Évaluation annuelle ${ANNEE}`;
    const r = await lire(dch);
    expect([r.archive.nom, r.archive.fiches, r.complete]).toEqual([`${racine}.zip`, 3, true]);
    expect(r.noms).toEqual([
      `${racine}/`,
      `${racine}/DCH/`,
      `${racine}/DCH/camp-ibou-ibou-ndiaye.pdf`,
      `${racine}/DCH/camp-moussa-moussa-sarr.pdf`,
      `${racine}/DCH/camp-ousmane-ousmane-fall.pdf`,
    ]);
    expect(
      r.entrees.filter((e) => !e.dossier).map((e) => e.octets.subarray(0, 5).toString()),
    ).toEqual(['%PDF-', '%PDF-', '%PDF-']);
    // Sa propre fiche n'y est pas, comme au suivi (ADR-0289), sauf pour la
    // personne qui dirige la DCH (ADR-0311).
    const ibouDCH = { ...session('ibou'), capacites: ['pilotage'] } as SessionUser;
    expect((await lire(ibouDCH)).noms).not.toContain(`${racine}/DCH/camp-ibou-ibou-ndiaye.pdf`);
    // L'agent d'un projet rattaché à la Direction générale, tel que la
    // transmission l'a figé : le dossier du projet, « / » changé en « - ».
    const {
      rows: [avant],
    } = await raw(
      `SELECT identite_figee FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.moussa, ANNEE],
    );
    await raw(
      `UPDATE fiches_entretien
          SET identite_figee = jsonb_set(identite_figee, '{agent}', (identite_figee -> 'agent') || $3::jsonb)
        WHERE employee_id = $1 AND annee = $2`,
      [
        agents.moussa,
        ANNEE,
        JSON.stringify({
          direction: 'Direction Générale',
          directionAbregee: 'DG',
          projet: { nom: 'Projet de développement', sigle: 'PDT/SL' },
        }),
      ],
    );
    try {
      expect((await lire(dch)).noms).toEqual([
        `${racine}/`,
        `${racine}/DCH/`,
        `${racine}/DCH/camp-ibou-ibou-ndiaye.pdf`,
        `${racine}/DCH/camp-ousmane-ousmane-fall.pdf`,
        `${racine}/PDT-SL/`,
        `${racine}/PDT-SL/camp-moussa-moussa-sarr.pdf`,
      ]);
    } finally {
      await raw(
        `UPDATE fiches_entretien SET identite_figee = $3::jsonb WHERE employee_id = $1 AND annee = $2`,
        [agents.moussa, ANNEE, JSON.stringify(avant.identite_figee)],
      );
    }
  });

  it('le dossier de l’agent garde ses fiches transmises à la DCH, chaque année (ADR-0313)', async () => {
    await expect(campagne.fichesAuDossier(session('awa'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 403 },
    });
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    // Pas encore transmise : rien au dossier.
    expect(await campagne.fichesAuDossier(dch, agents.awa)).toEqual([]);
    // La fiche de l'année d'avant, transmise elle aussi : la copie de celle de
    // cette année, avec sa propre synthèse et son propre jour.
    await raw(
      `INSERT INTO fiches_entretien
       SELECT (jsonb_populate_record(NULL::fiches_entretien, to_jsonb(f) || jsonb_build_object(
                 'id', gen_random_uuid(), 'annee', $2::int, 'reservee', $3::jsonb,
                 'transmise_dch_le', $4::timestamptz))).*
         FROM fiches_entretien f WHERE f.employee_id = $1 AND f.annee = $5`,
      [
        agents.ibou,
        ANNEE - 1,
        JSON.stringify({ comprehension: 'A', tenue: 'C', observations: '' }),
        `${ANNEE - 1}-12-29T10:00:00Z`,
        ANNEE,
      ],
    );
    try {
      const dossier = await campagne.fichesAuDossier(dch, agents.ibou);
      expect(dossier.map((f) => [f.annee, f.transmiseLe, f.comprehension])).toEqual([
        [ANNEE, AUJOURD_HUI, 'B'],
        [ANNEE - 1, `${ANNEE - 1}-12-29`, 'A'],
      ]);
      expect(dossier[1]!.tenue).toBe('C');
      // Chaque année se relit, et son PDF complet se télécharge.
      const avant = await campagne.ficheDeLaDCH(dch, agents.ibou, ANNEE - 1);
      expect([avant.annee, avant.fiche.reservee.comprehension]).toEqual([ANNEE - 1, 'A']);
      const { filename, pdf } = await campagne.pdfDeLaDCH(dch, agents.ibou, ANNEE - 1);
      expect(filename).toBe(`fiche-entretien-${ANNEE - 1}-CAMP-IBOU-complete.pdf`);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      // Une année sans fiche transmise : rien à lire.
      await expect(campagne.pdfDeLaDCH(dch, agents.ibou, ANNEE - 2)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.fiche_non_transmise' },
      });
      // Sa propre fiche n'est pas à son dossier, sauf pour la personne qui
      // dirige la DCH (ADR-0311).
      const ibouDCH = { ...session('ibou'), capacites: ['pilotage'] } as SessionUser;
      expect(await campagne.fichesAuDossier(ibouDCH, agents.ibou)).toEqual([]);
      await raw(
        `UPDATE org_units SET direction_du_personnel = true, manager_employee_id = $1 WHERE id = $2`,
        [agents.ibou, unites.dch],
      );
      expect((await campagne.fichesAuDossier(ibouDCH, agents.ibou)).length).toBe(2);
    } finally {
      await raw(
        `UPDATE org_units SET direction_du_personnel = false, manager_employee_id = NULL WHERE id = $1`,
        [unites.dch],
      );
      await raw(`DELETE FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`, [
        agents.ibou,
        ANNEE - 1,
      ]);
    }
  });

  it('la fiche transmise fige l’identité de l’agent au jour de la transmission (ADR-0314)', async () => {
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    const lire = async () =>
      (
        await raw(
          `SELECT identite_figee FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
          [agents.ibou, ANNEE],
        )
      ).rows[0]!.identite_figee;
    /** Les textes d'un PDF. */
    const textes = async (generer: () => Promise<unknown>): Promise<string> => {
      const espion = vi.spyOn(PDFDocument.prototype, 'text');
      try {
        await generer();
        return espion.mock.calls.map((appel) => String(appel[0])).join('\n');
      } finally {
        espion.mockRestore();
      }
    };
    // Figée à la transmission, telle que la fiche la présentait ce jour.
    const figee = await lire();
    const avant = (await campagne.ficheDeLaDCH(dch, agents.ibou)).agent;
    expect(figee).toMatchObject({
      agent: {
        nom: avant.nom,
        poste: avant.poste,
        direction: avant.direction,
        evaluateur: { nom: avant.evaluateur!.nom },
      },
      aujourdhui: AUJOURD_HUI,
    });
    const {
      rows: [a],
    } = await raw(
      `SELECT id, org_unit_id, position_title FROM assignments
        WHERE employee_id = $1 AND validity @> CURRENT_DATE`,
      [agents.ibou],
    );
    try {
      // Muté après la transmission : sa fiche ne bouge pas, ni à l'écran ni en PDF.
      await raw(
        `UPDATE assignments SET position_title = 'Chef de projet', org_unit_id = $2 WHERE id = $1`,
        [a.id, unites.generale],
      );
      const apres = (await campagne.ficheDeLaDCH(dch, agents.ibou)).agent;
      expect([apres.poste, apres.direction, apres.departement]).toEqual([
        avant.poste,
        avant.direction,
        avant.departement,
      ]);
      for (const pdf of [
        () => campagne.pdfDeLaDCH(dch, agents.ibou),
        () => campagne.pdfDeLEquipe(session('awa'), agents.ibou),
        () => campagne.pdfDeMonEvaluation(session('ibou')),
      ]) {
        const imprime = await textes(pdf);
        expect(imprime).toContain(avant.poste!);
        expect(imprime).not.toContain('Chef de projet');
      }
      // Transmise avant que l'identité ne se fige : la fiche suit le poste du
      // jour, jusqu'au passage de la veille, qui la fige.
      await raw(
        `UPDATE fiches_entretien SET identite_figee = NULL WHERE employee_id = $1 AND annee = $2`,
        [agents.ibou, ANNEE],
      );
      expect((await campagne.ficheDeLaDCH(dch, agents.ibou)).agent.poste).toBe('Chef de projet');
      const figer = () =>
        db.withTenant({ tenantId }, (tx) => figerLesFichesTransmises(tx, tenantId));
      expect(await figer()).toBeGreaterThanOrEqual(1);
      expect(await figer()).toBe(0);
      expect((await lire()).agent.poste).toBe('Chef de projet');
    } finally {
      await raw(`UPDATE assignments SET position_title = $2, org_unit_id = $3 WHERE id = $1`, [
        a.id,
        a.position_title,
        a.org_unit_id,
      ]);
      await raw(
        `UPDATE fiches_entretien SET identite_figee = $3::jsonb WHERE employee_id = $1 AND annee = $2`,
        [agents.ibou, ANNEE, JSON.stringify(figee)],
      );
    }
  });

  it('la fiche transmise garde ses unités et son évaluateur, même renommés ou supprimés, au suivi comme à la lecture (ADR-0318)', async () => {
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    const ligne = async () =>
      (await campagne.suiviDeLaDCH(dch)).fiches.find((f) => f.employeeId === agents.ibou)!;
    /** Les textes d'un PDF. */
    const textes = async (generer: () => Promise<unknown>): Promise<string> => {
      const espion = vi.spyOn(PDFDocument.prototype, 'text');
      try {
        await generer();
        return espion.mock.calls.map((appel) => String(appel[0])).join('\n');
      } finally {
        espion.mockRestore();
      }
    };
    const avant = (await campagne.ficheDeLaDCH(dch, agents.ibou)).agent;
    const suivi = await ligne();
    expect([suivi.direction, suivi.directionNom]).toEqual(['DCH', 'Direction du Capital Humain']);
    expect(suivi.n1?.nom).toBe(avant.evaluateur?.nom);
    const sesUnites = [unites.dch, unites.developpement, unites.administration];
    const { rows: noms } = await raw(
      `SELECT id, name, short_name FROM org_units WHERE id = ANY($1::uuid[])`,
      [sesUnites],
    );
    const {
      rows: [poste],
    } = await raw(
      `SELECT id, position_title FROM assignments
        WHERE employee_id = $1 AND validity @> CURRENT_DATE`,
      [agents.awa],
    );
    try {
      // Sa direction, son département et son service renommés, son
      // évaluateur à un autre poste : la ligne du suivi et la fiche ne
      // bougent pas.
      await raw(
        `UPDATE org_units SET name = name || ' (renommé)',
                short_name = CASE WHEN short_name IS NULL THEN NULL ELSE short_name || 'X' END
          WHERE id = ANY($1::uuid[])`,
        [sesUnites],
      );
      await raw(`UPDATE assignments SET position_title = 'Conseil technique' WHERE id = $1`, [
        poste.id,
      ]);
      const renomme = await ligne();
      expect([renomme.direction, renomme.directionNom, renomme.n1]).toEqual([
        suivi.direction,
        suivi.directionNom,
        suivi.n1,
      ]);
      const lue = (await campagne.ficheDeLaDCH(dch, agents.ibou)).agent;
      expect([lue.direction, lue.departement, lue.service]).toEqual([
        avant.direction,
        avant.departement,
        avant.service,
      ]);
      // Supprimées : pas davantage, ni au suivi, ni à la lecture, ni en PDF.
      await raw(`UPDATE org_units SET deleted_at = now() WHERE id = ANY($1::uuid[])`, [sesUnites]);
      expect((await ligne()).directionNom).toBe(suivi.directionNom);
      expect((await campagne.ficheDeLaDCH(dch, agents.ibou)).agent.service).toBe(avant.service);
      const imprime = await textes(() => campagne.pdfDeLaDCH(dch, agents.ibou));
      for (const nom of [avant.direction!, avant.departement!, avant.service!]) {
        expect(imprime).toContain(nom);
      }
      expect(imprime).not.toContain('(renommé)');
    } finally {
      for (const u of noms) {
        await raw(
          `UPDATE org_units SET name = $2, short_name = $3, deleted_at = NULL WHERE id = $1`,
          [u.id, u.name, u.short_name],
        );
      }
      await raw(`UPDATE assignments SET position_title = $2 WHERE id = $1`, [
        poste.id,
        poste.position_title,
      ]);
    }
  });

  it('la ligne du suivi s’ouvre dès qu’une fiche d’une année passée est transmise (ADR-0319)', async () => {
    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    const ligne = async (qui: SessionUser) =>
      (await campagne.suiviDeLaDCH(qui)).fiches.find((x) => x.nom === 'DIOP');
    // Rien de transmis, ni cette année ni avant : la ligne ne s'ouvre pas.
    expect(await ligne(dch)).toMatchObject({ transmiseLe: null, ouvrable: false });
    // La fiche de l'année d'avant, transmise : la copie d'une fiche transmise
    // cette année, sans son évaluateur ni son identité figée.
    await raw(
      `INSERT INTO fiches_entretien
       SELECT (jsonb_populate_record(NULL::fiches_entretien, to_jsonb(f) || jsonb_build_object(
                 'id', gen_random_uuid(), 'employee_id', $2::uuid, 'annee', $3::int,
                 'evaluateur_employee_id', NULL, 'identite_figee', NULL,
                 'transmise_dch_le', $4::timestamptz))).*
         FROM fiches_entretien f WHERE f.employee_id = $1 AND f.annee = $5`,
      [agents.ibou, agents.awa, ANNEE - 1, `${ANNEE - 1}-12-18T10:00:00Z`, ANNEE],
    );
    try {
      // La ligne s'ouvre ; l'étape et le jour restent ceux de l'année.
      expect(await ligne(dch)).toMatchObject({
        etape: 'auto_non_faite',
        transmiseLe: null,
        ouvrable: true,
      });
      // La page de l'agent propose l'année passée, et la lit en entier.
      expect((await campagne.fichesAuDossier(dch, agents.awa)).map((f) => f.annee)).toEqual([
        ANNEE - 1,
      ]);
      const avant = await campagne.ficheDeLaDCH(dch, agents.awa, ANNEE - 1);
      expect([avant.annee, avant.transmiseLe]).toEqual([ANNEE - 1, `${ANNEE - 1}-12-18`]);
      expect((await campagne.pdfDeLaDCH(dch, agents.awa, ANNEE - 1)).filename).toBe(
        `fiche-entretien-${ANNEE - 1}-CAMP-AWA-complete.pdf`,
      );
      // L'année de la campagne, elle, n'est toujours pas transmise.
      await expect(campagne.ficheDeLaDCH(dch, agents.awa)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.fiche_non_transmise' },
      });
      // Sa propre ligne ne s'ouvre pas pour autant (ADR-0289).
      const awaDCH = { ...session('awa'), capacites: ['pilotage'] } as SessionUser;
      expect((await ligne(awaDCH))?.ouvrable).toBe(false);
    } finally {
      await raw(`DELETE FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`, [
        agents.awa,
        ANNEE - 1,
      ]);
    }
  });
});

describe('la partie réservée d’une fiche transmise sans elle, avant l’ADR-0422 (ADR-0356)', () => {
  const COLONNES = [
    'auto_transmise_le',
    'evaluation',
    'reservee',
    'evaluation_transmise_le',
    'validee_le',
    'commentaires_agent',
    'reservee_validee_le',
    'n2_apres_signature',
    'envoyee_n2_le',
    'envoyee_n2_a',
    'commentaires_n2',
    'commentaires_n2_par',
    'commentaires_n2_transmis_le',
    'reprise_n2_le',
    'transmise_dch_le',
    'transmise_dch_par',
    'identite_figee',
  ] as const;

  /**
   * La fiche de Fatou Sall : transmise pour signature, sa partie réservée
   * vide, comme avant l'ADR-0422 ; promise au N+2 avec `auN2` (ADR-0417).
   */
  const transmise = (o: { validee?: boolean; auN2?: boolean; signee?: boolean } = {}) =>
    `auto_transmise_le = now(), evaluation = '{}'::jsonb, reservee = NULL,
     evaluation_transmise_le = ${o.signee === false ? 'NULL' : 'now()'},
     validee_le = ${o.validee ? 'now()' : 'NULL'}, reservee_validee_le = NULL,
     n2_apres_signature = ${o.auN2 ? 'true' : 'false'}, envoyee_n2_le = NULL,
     envoyee_n2_a = ${o.auN2 ? `'${agents.dg}'` : 'NULL'},
     commentaires_n2 = NULL, commentaires_n2_par = NULL, commentaires_n2_transmis_le = NULL,
     reprise_n2_le = NULL, transmise_dch_le = NULL, transmise_dch_par = NULL,
     identite_figee = NULL`;

  /** Le test sur la fiche de Fatou Sall, rendue ensuite telle qu'elle était. */
  async function surLaFicheDeFatou(etat: string, test: () => Promise<void>) {
    const { rows } = await raw(
      `SELECT ${COLONNES.join(', ')} FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.fatou, ANNEE],
    );
    const avant = rows[0] as Record<string, unknown> | undefined;
    await raw(`UPDATE fiches_entretien SET ${etat} WHERE employee_id = $1 AND annee = $2`, [
      agents.fatou,
      ANNEE,
    ]);
    try {
      await test();
    } finally {
      await raw(
        `UPDATE fiches_entretien SET ${COLONNES.map((c, i) => `${c} = $${i + 3}`).join(', ')}
          WHERE employee_id = $1 AND annee = $2`,
        [
          agents.fatou,
          ANNEE,
          ...COLONNES.map((c) => avant?.[c] ?? (c === 'n2_apres_signature' ? false : null)),
        ],
      );
    }
  }

  it('s’écrit après la transmission, par le N+1 et personne d’autre ; validée, elle part complète à la DCH (ADR-0417)', async () => {
    await surLaFicheDeFatou(transmise({ validee: true }), async () => {
      const v = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
      expect([v.modifiable, v.reserveeModifiable, v.dch]).toEqual([false, true, 'en_attente']);
      // Vide, elle ne se valide pas : la DCH la reçoit complète.
      await expect(
        campagne.validerPartieReservee(session('awa'), agents.fatou),
      ).rejects.toMatchObject({
        problem: {
          status: 422,
          code: 'campagne.partie_reservee_incomplete',
          detail: 'À compléter : la compréhension du poste, la tenue du poste, le bilan général.',
        },
      });
      // Le bilan général tient en une phrase au moins (ADR-0320).
      const brouillon = await campagne.enregistrerPartieReservee(session('awa'), agents.fatou, {
        ...RESERVEE_COMPLETE,
        observations: 'RAS',
      });
      expect(brouillon.reservee).toEqual({ ...RESERVEE_COMPLETE, observations: 'RAS' });
      await expect(
        campagne.validerPartieReservee(session('awa'), agents.fatou),
      ).rejects.toMatchObject({
        problem: { status: 422, detail: 'À compléter : le bilan général.' },
      });
      // Ni l'agent, ni le N+2 : son évaluateur seulement. L'agent ne la lit jamais.
      for (const qui of ['fatou', 'dg'] as const) {
        await expect(
          campagne.enregistrerPartieReservee(session(qui), agents.fatou, RESERVEE_COMPLETE),
        ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.agent_hors_equipe' } });
      }
      expect(JSON.stringify(await campagne.monEvaluation(session('fatou')))).not.toContain(
        'comprehension',
      );

      await campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE);
      // Validée de l'agent et du N+1, sans envoi au N+2 : elle part à la DCH.
      const partie = await campagne.validerPartieReservee(session('awa'), agents.fatou);
      expect([
        partie.dch,
        partie.reserveeValideeLe,
        partie.reserveeModifiable,
        partie.reservee,
      ]).toEqual(['transmise', AUJOURD_HUI, false, RESERVEE_COMPLETE]);
      await expect(
        campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE),
      ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.fiche_transmise' } });
      // Le N+2 d'aujourd'hui en garde la copie finale, sans l'avoir eue à commenter.
      const copie = await campagne.ficheDuN2(session('dg'), agents.fatou);
      expect([copie.etat, copie.envoiPrevu, copie.modifiable, copie.transmiseALaDCHLe]).toEqual([
        'en_attente',
        false,
        false,
        AUJOURD_HUI,
      ]);
      expect(copie.fiche?.reservee).toEqual(RESERVEE_COMPLETE);
      expect(
        (await campagne.accueil(session('dg'))).copiesFinales.map((c) => c.employeeId),
      ).toContain(agents.fatou);
      expect((await campagne.pdfDuN2(session('dg'), agents.fatou)).pdf.length).toBeGreaterThan(0);
    });
  });

  it('validée par le N+1 avant l’agent : la fiche attend l’agent, puis part d’elle-même (ADR-0417)', async () => {
    await surLaFicheDeFatou(transmise({ auN2: true }), async () => {
      await campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE);
      const n1 = await campagne.validerPartieReservee(session('awa'), agents.fatou);
      expect([n1.reserveeValideeLe, n1.envoyeeAuN2Le, n1.etatDesCommentaires]).toEqual([
        AUJOURD_HUI,
        null,
        'en_attente',
      ]);
      // Rien chez le N+2 avant la validation de l'agent.
      expect((await campagne.ficheDuN2(session('dg'), agents.fatou)).fiche).toBeNull();
      // L'agent valide : la fiche arrive chez le N+2, promis à la transmission.
      const agent = await campagne.validerMonEvaluation(session('fatou'), SANS_COMMENTAIRE);
      expect(agent.etat).toBe('validee');
      const n2 = await campagne.ficheDuN2(session('dg'), agents.fatou);
      expect([n2.etat, n2.envoyeeLe, n2.modifiable]).toEqual(['a_commenter', AUJOURD_HUI, true]);
      expect(n2.fiche?.reservee).toEqual(RESERVEE_COMPLETE);
    });
  });

  it('le N+2 transmet pendant qu’une écriture vide la partie réservée : la transmission attend et voit la fiche incomplète (ADR-0393)', async () => {
    await surLaFicheDeFatou(transmise({ validee: true, auN2: true }), async () => {
      await campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE);
      await campagne.validerPartieReservee(session('awa'), agents.fatou);
      // Une écriture vide la partie réservée, encore en cours.
      const client = await ownerPool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE fiches_entretien SET reservee = NULL WHERE employee_id = $1 AND annee = $2`,
          [agents.fatou, ANNEE],
        );
        const transmission = campagne
          .transmettreCommentaires(session('dg'), agents.fatou, 'Une année solide.')
          .then(
            () => 'transmise',
            (e: { problem?: { code: string } }) => e.problem?.code ?? String(e),
          );
        // La transmission attend le verrou de la ligne, puis relit la fiche.
        await new Promise((r) => setTimeout(r, 300));
        await client.query('COMMIT');
        expect(await transmission).toBe('campagne.partie_reservee_incomplete');
      } finally {
        client.release();
      }
    });
  });

  it('avant la transmission, elle suit le brouillon de l’évaluation, sans s’écrire à part', async () => {
    await surLaFicheDeFatou(transmise({ signee: false }), async () => {
      expect((await campagne.agentDeLEquipe(session('awa'), agents.fatou)).reserveeModifiable).toBe(
        false,
      );
      for (const geste of [
        () => campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE),
        () => campagne.validerPartieReservee(session('awa'), agents.fatou),
      ]) {
        await expect(geste()).rejects.toMatchObject({
          problem: { status: 409, code: 'campagne.evaluation_non_transmise' },
        });
      }
    });
  });

  it('le N+2 reçoit la fiche complète, validée des deux ; transmise, elle ne change plus (ADR-0417)', async () => {
    await surLaFicheDeFatou(transmise({ validee: true, auN2: true }), async () => {
      // Promise au N+2, elle ne lui arrive qu'une fois validée du N+1.
      const avant = await campagne.ficheDuN2(session('dg'), agents.fatou);
      expect([avant.etat, avant.envoiPrevu, avant.fiche]).toEqual(['en_attente', true, null]);
      await expect(
        campagne.enregistrerCommentaires(session('dg'), agents.fatou, 'Trop tôt.'),
      ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.fiche_non_envoyee' } });

      await campagne.enregistrerPartieReservee(session('awa'), agents.fatou, RESERVEE_COMPLETE);
      await campagne.validerPartieReservee(session('awa'), agents.fatou);
      expect((await campagne.ficheDuN2(session('dg'), agents.fatou)).fiche?.reservee).toEqual(
        RESERVEE_COMPLETE,
      );
      await campagne.enregistrerCommentaires(session('dg'), agents.fatou, 'Une année solide.');
      await expect(
        campagne.enregistrerPartieReservee(session('awa'), agents.fatou, {
          ...RESERVEE_COMPLETE,
          tenue: 'C',
        }),
      ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.reservee_validee' } });
      const transmise = await campagne.transmettreCommentaires(
        session('dg'),
        agents.fatou,
        'Une année solide.',
      );
      expect([transmise.etat, transmise.transmiseALaDCHLe]).toEqual(['transmis', AUJOURD_HUI]);
      const n1 = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
      expect([n1.dch, n1.reserveeModifiable, n1.commentairesDuN2?.texte]).toEqual([
        'transmise',
        false,
        'Une année solide.',
      ]);
    });
  });
});

describe('le PDF de la fiche, pour le N+1 et le N+2 (ADR-0279)', () => {
  /** Le PDF, et tout le texte qu'il imprime. */
  async function imprime(geste: () => Promise<{ filename: string; pdf: Buffer }>) {
    const espion = vi.spyOn(PDFDocument.prototype, 'text');
    try {
      const { filename, pdf } = await geste();
      return {
        filename,
        pdf,
        texte: espion.mock.calls.map((appel) => String(appel[0])).join(' '),
      };
    } finally {
      espion.mockRestore();
    }
  }

  it('le N+1 télécharge la fiche complète dès la transmission à l’agent', async () => {
    const ibou = await imprime(() => campagne.pdfDeLEquipe(session('awa'), agents.ibou));
    expect(ibou.filename).toBe(`fiche-entretien-${ANNEE}-CAMP-IBOU-complete.pdf`);
    expect(ibou.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    // La partie réservée, et les commentaires du N+2, une fois transmis.
    expect(ibou.texte).toContain('Commentaires du N+2');
    expect(ibou.texte).toContain('fiable');
    await expect(campagne.pdfDeLEquipe(session('awa'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_transmise' },
    });
    // Le N+2 n'est pas le N+1 de l'agent.
    await expect(campagne.pdfDeLEquipe(session('dg'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_hors_equipe' },
    });
  });

  it('le N+2 télécharge la fiche envoyée, même reprise, sans un brouillon jamais transmis', async () => {
    const ibou = await imprime(() => campagne.pdfDuN2(session('dg'), agents.ibou));
    expect(ibou.filename).toBe(`fiche-entretien-${ANNEE}-CAMP-IBOU-complete.pdf`);
    expect(ibou.texte).toContain('fiable');
    // Reprise par le N+1 : la copie du N+2, sans son brouillon.
    const moussa = await imprime(() => campagne.pdfDuN2(session('dg'), agents.moussa));
    expect(moussa.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(moussa.texte).not.toContain('Brouillon du N+2.');
    await expect(campagne.pdfDuN2(session('dg'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_non_envoyee' },
    });
    await expect(campagne.pdfDuN2(session('awa'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_hors_perimetre' },
    });
  });
});

describe('le téléchargement de son évaluation (ADR-0268)', () => {
  /** Les textes d'un PDF, les espaces insécables lus comme des espaces. */
  const textesDuPdf = async (generer: () => Promise<unknown>): Promise<string> => {
    const espion = vi.spyOn(PDFDocument.prototype, 'text');
    try {
      await generer();
      return espion.mock.calls
        .map((appel) => String(appel[0]).replace(/[\u00a0\u202f]/g, ' '))
        .join('\n');
    } finally {
      espion.mockRestore();
    }
  };

  it('donne à l’agent sa fiche validée en PDF, sans la partie réservée ni les commentaires du N+2', async () => {
    const { filename, pdf } = await campagne.pdfDeMonEvaluation(session('ibou'));
    expect(filename).toBe(`fiche-entretien-${ANNEE}-CAMP-IBOU.pdf`);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await campagne.monEvaluation(session('ibou'))).matricule).toBe('CAMP-IBOU');

    const dch = { ...session('fatou'), capacites: ['pilotage'] } as SessionUser;
    const complete = await textesDuPdf(() => campagne.pdfDeLaDCH(dch, agents.ibou));
    const agent = await textesDuPdf(() => campagne.pdfDeMonEvaluation(session('ibou')));
    expect(agent).toContain('VALIDATION ET SUIVI');
    for (const reserve of [
      'PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE',
      'Commentaires du N+2',
      'à préparer à plus de responsabilités',
    ]) {
      expect(complete).toContain(reserve);
      expect(agent).not.toContain(reserve);
    }
  });

  it('donne à l’agent son auto-évaluation transmise en PDF, sa partie seulement (ADR-0303)', async () => {
    const auto = await textesDuPdf(() => campagne.pdfDeMonAuto(session('ibou')));
    expect(auto).toContain('L’accueil des agents');
    expect(auto).toContain('La rédaction');
    for (const reserve of [
      'PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE',
      'Commentaires du N+2',
      'VALIDATION ET SUIVI',
    ]) {
      expect(auto).not.toContain(reserve);
    }
    await expect(campagne.pdfDeMonAuto(session('dg'))).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.sans_auto_evaluation' },
    });
  });

  it('attend la validation par l’agent, et n’existe pas sans évaluation (ADR-0269)', async () => {
    // Fatou Sall attend encore l'évaluation de son N+1.
    await expect(campagne.pdfDeMonEvaluation(session('fatou'))).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_validee' },
    });
    await expect(campagne.pdfDeMonEvaluation(session('dg'))).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.sans_auto_evaluation' },
    });
  });

  it('rend à l’agent ses fiches des années passées, transmises à la DCH ; pas au N+1 (ADR-0317)', async () => {
    const ibou = session('ibou');
    // L'année de la campagne n'est pas une année passée.
    expect((await campagne.accueil(ibou)).mesFichesPassees).toEqual([]);
    // Deux années passées, copies de celle-ci, avec leur propre partie
    // réservée : l'une transmise à la DCH, l'autre non.
    const copier = (annee: number, transmiseLe: string | null) =>
      raw(
        `INSERT INTO fiches_entretien
         SELECT (jsonb_populate_record(NULL::fiches_entretien, to_jsonb(f) || jsonb_build_object(
                   'id', gen_random_uuid(), 'annee', $2::int, 'reservee', $3::jsonb,
                   'transmise_dch_le', $4::timestamptz))).*
           FROM fiches_entretien f WHERE f.employee_id = $1 AND f.annee = $5`,
        [
          agents.ibou,
          annee,
          JSON.stringify({ comprehension: 'A', tenue: 'C', observations: 'Une année à part.' }),
          transmiseLe,
          ANNEE,
        ],
      );
    await copier(ANNEE - 1, `${ANNEE - 1}-12-29T10:00:00Z`);
    await copier(ANNEE - 2, null);
    try {
      const passees = (await campagne.accueil(ibou)).mesFichesPassees;
      expect(passees).toEqual([
        { annee: ANNEE - 1, valideeLe: AUJOURD_HUI, transmiseLe: `${ANNEE - 1}-12-29` },
      ]);
      const { filename, pdf } = await campagne.pdfDeMonEvaluation(ibou, ANNEE - 1);
      expect(filename).toBe(`fiche-entretien-${ANNEE - 1}-CAMP-IBOU.pdf`);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      // La version de l'agent : sans la partie réservée ni les commentaires du N+2.
      const textes = await textesDuPdf(() => campagne.pdfDeMonEvaluation(ibou, ANNEE - 1));
      expect(textes).toContain('VALIDATION ET SUIVI');
      for (const reserve of [
        'PARTIE STRICTEMENT RÉSERVÉE À LA HIÉRARCHIE',
        'Une année à part.',
        'Commentaires du N+2',
      ]) {
        expect(textes).not.toContain(reserve);
      }
      // Pas transmise à la DCH, ou pas de fiche : rien à relire.
      for (const annee of [ANNEE - 2, ANNEE - 3]) {
        await expect(campagne.pdfDeMonEvaluation(ibou, annee)).rejects.toMatchObject({
          problem: { status: 404, code: 'campagne.fiche_introuvable' },
        });
      }
      // Chaque compte ne relit que ses propres fiches.
      expect((await campagne.accueil(session('awa'))).mesFichesPassees).toEqual([]);
      // Le N+1 reste sur l'année en cours : sa page et son PDF de l'agent
      // ne remontent pas aux années passées.
      const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
      expect(n1.annee).toBe(ANNEE);
      expect(JSON.stringify(n1)).not.toContain('Une année à part.');
      expect((await campagne.pdfDeLEquipe(session('awa'), agents.ibou)).filename).toBe(
        `fiche-entretien-${ANNEE}-CAMP-IBOU-complete.pdf`,
      );
    } finally {
      await raw(`DELETE FROM fiches_entretien WHERE employee_id = $1 AND annee < $2`, [
        agents.ibou,
        ANNEE,
      ]);
    }
  });
});

describe('l’administration de la campagne (ADR-0222)', () => {
  it('est réservée aux comptes d’administration', async () => {
    for (const geste of [
      () => campagne.administration(session('awa')),
      () => campagne.fixerLesDates(session('awa'), { du: jour(-2), autoAu: jour(3), au: jour(10) }),
      () => campagne.choisirLEvaluateur(session('awa'), agents.fatou, agents.dg),
    ]) {
      await expect(geste()).rejects.toMatchObject({
        problem: { status: 403, code: 'campagne.administration_reservee' },
      });
    }
    expect((await campagne.accueil(session('admin'))).administration).toBe(true);
    expect((await campagne.accueil(session('awa'))).administration).toBe(false);
  });

  it('liste les agents à évaluer, leur N+1 dans l’organigramme et le choix de l’administration', async () => {
    const { agents: liste } = await campagne.administration(session('admin'));
    // Le sommet de l'organigramme et les stages restent hors de la campagne.
    expect(liste.map((a) => a.nom)).toEqual(['DIOP', 'FALL', 'NDIAYE', 'SALL', 'SARR']);
    const ibou = liste.find((a) => a.employeeId === agents.ibou)!;
    expect(ibou.organigramme).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
    expect(ibou.choisi).toMatchObject({ prenom: 'Awa', nom: 'DIOP', matricule: 'CAMP-AWA' });
    const fatou = liste.find((a) => a.employeeId === agents.fatou)!;
    expect([fatou.organigramme?.nom, fatou.choisi, fatou.transmise]).toEqual(['DIOP', null, false]);
    expect(ibou.transmise).toBe(true);
  });

  it('fixe les dates : le début, la fin de l’auto-évaluation, la fin', async () => {
    const v = await campagne.fixerLesDates(session('admin'), {
      du: jour(-4),
      autoAu: jour(1),
      au: jour(12),
    });
    expect(v.periode).toEqual({ du: jour(-4), autoAu: jour(1), au: jour(12) });
    expect((await campagne.accueil(session('moussa'))).periode?.autoAu).toBe(jour(1));
    // Les dates se suivent, et la période commence dans l'année évaluée ou la suivante.
    expect(
      datesDeLaCampagneSchema.safeParse({ du: jour(5), autoAu: jour(2), au: jour(9) }).success,
    ).toBe(false);
    await expect(
      campagne.fixerLesDates(session('admin'), {
        du: `${ANNEE + 2}-01-05`,
        autoAu: `${ANNEE + 2}-01-10`,
        au: `${ANNEE + 2}-01-20`,
      }),
    ).rejects.toMatchObject({ problem: { status: 422, code: 'campagne.dates_hors_annee' } });
    await periode(-2, 3, 10);
  });

  it('choisit librement l’évaluateur, puis revient à l’organigramme', async () => {
    // Fatou Sall a Awa Diop pour N+1 dans l'organigramme ; Cheikh Mbaye l'évalue pour la campagne.
    const v = await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.dg);
    expect(v.agents.find((a) => a.employeeId === agents.fatou)?.choisi?.nom).toBe('MBAYE');
    expect((await campagne.accueil(session('dg'))).equipe.map((a) => a.employeeId)).toContain(
      agents.fatou,
    );
    expect((await campagne.accueil(session('awa'))).equipe.map((a) => a.employeeId)).not.toContain(
      agents.fatou,
    );
    // Choisir le N+1 de l'organigramme, c'est revenir à l'organigramme.
    const retour = await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.awa);
    expect(retour.agents.find((a) => a.employeeId === agents.fatou)?.choisi).toBeNull();
    await campagne.choisirLEvaluateur(session('admin'), agents.fatou, agents.dg);
    const sans = await campagne.choisirLEvaluateur(session('admin'), agents.fatou, null);
    expect(sans.agents.find((a) => a.employeeId === agents.fatou)?.choisi).toBeNull();
    expect((await campagne.accueil(session('awa'))).equipe.map((a) => a.employeeId)).toContain(
      agents.fatou,
    );
  });

  it('refuse l’agent comme son propre évaluateur, un évaluateur inconnu, une fiche transmise, un agent hors campagne', async () => {
    for (const [agent, evaluateur, status, code] of [
      [agents.fatou, agents.fatou, 422, 'campagne.evaluateur_soi_meme'],
      [agents.fatou, randomUUID(), 422, 'campagne.evaluateur_introuvable'],
      [agents.ibou, agents.dg, 409, 'campagne.fiche_transmise'],
      [agents.dg, agents.awa, 404, 'campagne.agent_introuvable'],
      [agents.lamine, agents.awa, 404, 'campagne.agent_introuvable'],
    ] as const) {
      await expect(
        campagne.choisirLEvaluateur(session('admin'), agent, evaluateur),
      ).rejects.toMatchObject({ problem: { status, code } });
    }
  });

  it('remet à zéro la fiche d’un agent, et garde ses objectifs (ADR-0271)', async () => {
    await expect(campagne.remettreAZero(session('awa'), agents.ibou)).rejects.toMatchObject({
      problem: { status: 403, code: 'campagne.administration_reservee' },
    });
    const avant = await campagne.administration(session('admin'));
    expect(avant.agents.find((a) => a.employeeId === agents.ibou)?.avancement).toBe(
      'transmise_a_la_dch',
    );
    // La grille figée à la transmission repart aussi (ADR-0295), comme
    // l'identité figée à la transmission à la DCH (ADR-0314).
    const grille = () =>
      raw(
        `SELECT encadre_une_equipe, identite_figee IS NOT NULL AS figee
           FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
        [agents.ibou, ANNEE],
      );
    expect((await grille()).rows).toEqual([{ encadre_une_equipe: false, figee: true }]);

    const apres = await campagne.remettreAZero(session('admin'), agents.ibou);
    expect((await grille()).rows).toEqual([{ encadre_une_equipe: null, figee: false }]);
    const ibou = apres.agents.find((a) => a.employeeId === agents.ibou)!;
    expect([ibou.avancement, ibou.transmise]).toEqual([null, false]);
    // La fiche repart de l'auto-évaluation, avec ses objectifs.
    const auto = await campagne.monAuto(session('ibou'));
    expect(auto.etat).toBe('a_faire');
    expect(auto.objectifs.length).toBeGreaterThan(0);
    const n1 = await campagne.agentDeLEquipe(session('awa'), agents.ibou);
    expect([n1.autoEvaluation, n1.etatDeLEvaluation, n1.valideeLe, n1.dch]).toEqual([
      null,
      'a_faire',
      null,
      'en_attente',
    ]);

    // Le journal d'audit garde qui l'a remise à zéro, et ce qu'elle contenait.
    const trace = await raw(
      `SELECT actor_user_id AS auteur, old_data->>'transmise_dch_le' IS NOT NULL AS transmise
         FROM audit_log
        WHERE table_name = 'fiches_entretien' AND action = 'UPDATE'
          AND row_id = (SELECT id FROM fiches_entretien WHERE employee_id = $1 AND annee = $2)
          AND old_data->>'auto' IS NOT NULL AND new_data->>'auto' IS NULL`,
      [agents.ibou, ANNEE],
    );
    expect(trace.rows).toEqual([{ auteur: ADMIN, transmise: true }]);

    // Une fiche vierge ne change pas ; un agent hors campagne n'a pas de fiche.
    const encore = await campagne.remettreAZero(session('admin'), agents.ibou);
    expect(encore.agents.find((a) => a.employeeId === agents.ibou)?.avancement).toBeNull();
    await expect(campagne.remettreAZero(session('admin'), agents.dg)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_introuvable' },
    });
  });
});

describe('les phases de la campagne', () => {
  it('à venir, auto-évaluation, évaluation, terminée, et sans période', async () => {
    const phase = async () => (await campagne.accueil(session('moussa'))).phase;
    await periode(2, 5, 12);
    expect(await phase()).toBe('a_venir');
    await periode(-2, 3, 10);
    expect(await phase()).toBe('auto_evaluation');
    expect((await campagne.accueil(session('moussa'))).periode).toEqual({
      du: jour(-2),
      autoAu: jour(3),
      au: jour(10),
    });
    await periode(-8, -3, 10);
    expect(await phase()).toBe('evaluation');
    await periode(-20, -15, -1);
    expect(await phase()).toBe('terminee');
    // Sans fin d'auto-évaluation, toute la période est à l'auto-évaluation.
    await periode(-8, null, 10);
    expect(await phase()).toBe('auto_evaluation');
    await raw(`DELETE FROM evaluation_periodes WHERE tenant_id = $1`, [tenantId]);
    const sans = await campagne.accueil(session('moussa'));
    expect([sans.phase, sans.periode]).toEqual(['non_fixee', null]);
  });
});

describe('la fixation des objectifs (ADR-0274)', () => {
  const SUIVANTE = ANNEE + 1;
  /** La période de la fixation des objectifs de l'année suivante, du … au …, autour d'aujourd'hui. */
  const fixation = async (du: number, au: number) => {
    await raw(`DELETE FROM objectifs_periodes WHERE tenant_id = $1`, [tenantId]);
    await raw(
      `INSERT INTO objectifs_periodes (id, tenant_id, annee, du, au) VALUES ($1,$2,$3,$4,$5)`,
      [randomUUID(), tenantId, SUIVANTE, jour(du), jour(au)],
    );
  };
  const objectif = (n: number, echeance: string | null = `${SUIVANTE}-06-30`) => ({
    objectif: `Objectif ${n}`,
    echeance,
  });
  const vide = { objectif: '', echeance: null };
  const dansLEquipe = async (qui: Nom, agent: Nom) =>
    (await campagne.accueil(session(qui))).objectifs?.equipe.find(
      (a) => a.employeeId === agents[agent],
    );

  beforeAll(async () => {
    // L'évaluation de l'année est terminée : ses fiches sont verrouillées (ADR-0273).
    await periode(-20, -15, -1);
  });

  it('avant l’ouverture de sa période, rien ne l’annonce', async () => {
    expect((await campagne.accueil(session('awa'))).objectifs).toBeNull();
    await expect(campagne.objectifsDeLAgent(session('awa'), agents.moussa)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.objectifs_introuvables' },
    });
    await fixation(2, 20);
    expect((await campagne.accueil(session('awa'))).objectifs).toBeNull();
    await expect(
      campagne.enregistrerLesObjectifs(session('awa'), agents.moussa, [objectif(1)]),
    ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.objectifs_introuvables' } });
  });

  it('l’administration fixe ses dates : dans l’année des objectifs, après la fin de l’évaluation', async () => {
    const janvier = { du: `${SUIVANTE}-01-05`, au: `${SUIVANTE}-01-31` };
    await expect(campagne.fixerLesDatesDesObjectifs(session('awa'), janvier)).rejects.toMatchObject(
      { problem: { status: 403, code: 'campagne.administration_reservee' } },
    );
    const v = await campagne.fixerLesDatesDesObjectifs(session('admin'), janvier);
    expect(v.objectifs).toEqual({ annee: SUIVANTE, periode: janvier, phase: 'a_venir' });
    expect(datesDesObjectifsSchema.safeParse({ du: janvier.au, au: janvier.du }).success).toBe(
      false,
    );
    await expect(
      campagne.fixerLesDatesDesObjectifs(session('admin'), {
        du: `${ANNEE}-12-28`,
        au: janvier.au,
      }),
    ).rejects.toMatchObject({ problem: { status: 422, code: 'campagne.dates_hors_annee' } });
    // L'évaluation finit avant la fixation des objectifs, d'un côté comme de l'autre.
    const jusquEnJanvier = { du: jour(-20), autoAu: jour(-15), au: `${SUIVANTE}-01-10` };
    await expect(campagne.fixerLesDates(session('admin'), jusquEnJanvier)).rejects.toMatchObject({
      problem: { status: 422, code: 'campagne.evaluation_apres_les_objectifs' },
    });
    await raw(`DELETE FROM objectifs_periodes WHERE tenant_id = $1`, [tenantId]);
    await campagne.fixerLesDates(session('admin'), jusquEnJanvier);
    await expect(
      campagne.fixerLesDatesDesObjectifs(session('admin'), { ...janvier, du: `${SUIVANTE}-01-10` }),
    ).rejects.toMatchObject({ problem: { status: 422, code: 'campagne.objectifs_avant_la_fin' } });
    await periode(-20, -15, -1);
  });

  it('ouverte, l’accueil donne à l’agent ses objectifs, et au N+1 son équipe dans l’organigramme', async () => {
    await fixation(0, 10);
    expect((await campagne.accueil(session('awa'))).objectifs).toEqual({
      annee: SUIVANTE,
      periode: { du: jour(0), au: jour(10) },
      phase: 'ouverte',
      miens: { transmis: null },
      equipe: [
        expect.objectContaining({
          prenom: 'Ousmane',
          nom: 'FALL',
          etat: 'a_fixer',
          transmisLe: null,
        }),
        expect.objectContaining({ prenom: 'Fatou', nom: 'SALL', etat: 'a_fixer' }),
        expect.objectContaining({ prenom: 'Moussa', nom: 'SARR', matricule: 'CAMP-MOUSSA' }),
      ],
    });
    // Le sommet de l'organigramme n'en reçoit pas ; son équipe compte Ibou Ndiaye,
    // dont l'évaluation revient à Awa Diop pour la campagne.
    const dg = (await campagne.accueil(session('dg'))).objectifs;
    expect(dg?.miens).toBeNull();
    expect(dg?.equipe.map((a) => a.nom)).toEqual(['DIOP', 'NDIAYE']);
    // Un stage n'en reçoit pas non plus ; un compte sans dossier n'a ni objectifs ni équipe.
    expect((await campagne.accueil(session('lamine'))).objectifs?.miens).toBeNull();
    expect((await campagne.accueil(session('admin'))).objectifs).toMatchObject({
      phase: 'ouverte',
      miens: null,
      equipe: [],
    });
  });

  it('le N+1 garde un brouillon, que l’agent ne lit pas', async () => {
    const v = await campagne.enregistrerLesObjectifs(session('awa'), agents.moussa, [
      objectif(1),
      vide,
    ]);
    expect(v).toMatchObject({
      annee: SUIVANTE,
      phase: 'ouverte',
      objectifs: [objectif(1), vide],
      etat: 'en_cours',
      transmisLe: null,
      modifiable: true,
    });
    expect(v.agent).toMatchObject({
      prenom: 'Moussa',
      nom: 'SARR',
      evaluateur: { prenom: 'Awa', nom: 'DIOP' },
    });
    expect((await campagne.accueil(session('moussa'))).objectifs?.miens).toEqual({
      transmis: null,
    });
    expect((await dansLEquipe('awa', 'moussa'))?.etat).toBe('en_cours');
  });

  it('ne les transmet pas incomplets, et dit ce qui manque', async () => {
    await expect(
      campagne.transmettreLesObjectifs(session('awa'), agents.moussa, [
        objectif(1, `${ANNEE}-12-31`),
        { ...objectif(2), objectif: ' ' },
      ]),
    ).rejects.toMatchObject({
      problem: {
        status: 422,
        code: 'campagne.objectifs_incomplets',
        detail: `À compléter : l’échéance de l’objectif 1 (en ${SUIVANTE}), l’intitulé de l’objectif 2, les objectifs (3 au moins).`,
      },
    });
    await expect(
      campagne.transmettreLesObjectifs(
        session('awa'),
        agents.moussa,
        [1, 2, 3, 4, 5, 6].map((n) => objectif(n)),
      ),
    ).rejects.toMatchObject({ problem: { detail: 'À compléter : les objectifs (5 au plus).' } });
    // Le brouillon n'a pas bougé.
    expect((await campagne.objectifsDeLAgent(session('awa'), agents.moussa)).objectifs).toEqual([
      objectif(1),
      vide,
    ]);
  });

  it('un brouillon écrit avec des indicateurs de réussite se relit sans eux (ADR-0325)', async () => {
    const { rowCount } = await raw(
      `UPDATE fiches_entretien SET objectifs_brouillon = $1::jsonb WHERE employee_id = $2 AND annee = $3`,
      [
        JSON.stringify([
          { ...objectif(4), indicateur: 'Indicateur 4' },
          { ...vide, indicateur: '' },
        ]),
        agents.moussa,
        SUIVANTE,
      ],
    );
    expect(rowCount).toBe(1);
    expect((await campagne.objectifsDeLAgent(session('awa'), agents.moussa)).objectifs).toEqual([
      objectif(4),
      vide,
    ]);
  });

  it('un brouillon plus long que la limite, écrit quand elle était plus haute, se relit en entier (ADR-0436)', async () => {
    const lire = async () =>
      (
        await raw(
          `SELECT objectifs_brouillon FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
          [agents.moussa, SUIVANTE],
        )
      ).rows[0]?.objectifs_brouillon as unknown;
    const poser = (brouillon: unknown) =>
      raw(
        `UPDATE fiches_entretien SET objectifs_brouillon = $1::jsonb WHERE employee_id = $2 AND annee = $3`,
        [JSON.stringify(brouillon), agents.moussa, SUIVANTE],
      );
    const avant = await lire();
    const long = 'Un objectif écrit en entier, posé avant la limite. '.repeat(30).trimEnd();
    expect(long.length).toBeGreaterThan(LONGUEURS_DE_LA_FICHE.intitule);
    const ancien = { ...objectif(4), objectif: long };
    try {
      await poser([ancien, vide]);
      expect((await campagne.objectifsDeLAgent(session('awa'), agents.moussa)).objectifs).toEqual([
        ancien,
        vide,
      ]);
      // Le N+1 le raccourcit pour enregistrer.
      const ecrire = (o: string) =>
        ecritureDesObjectifsSchema.safeParse({ objectifs: [{ ...ancien, objectif: o }, vide] })
          .success;
      expect(ecrire(long)).toBe(false);
      expect(ecrire(long.slice(0, LONGUEURS_DE_LA_FICHE.intitule))).toBe(true);
    } finally {
      await poser(avant);
    }
  });

  it('transmis à l’agent, ils deviennent les objectifs de sa fiche de l’année, et ne changent plus', async () => {
    const lireLesObjectifs = async (annee: number) =>
      (
        await raw(`SELECT objectifs FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`, [
          agents.moussa,
          annee,
        ])
      ).rows[0]?.objectifs as unknown;
    const deLEvaluation = await lireLesObjectifs(ANNEE);
    const quatre = [
      objectif(1),
      objectif(2, `${SUIVANTE}-09-30`),
      vide,
      { ...objectif(3, `${SUIVANTE}-12-31`), objectif: '  Objectif 3  ' },
    ];
    const v = await campagne.transmettreLesObjectifs(session('awa'), agents.moussa, quatre);
    // La ligne restée vide ne part pas.
    const transmis = [
      objectif(1),
      objectif(2, `${SUIVANTE}-09-30`),
      objectif(3, `${SUIVANTE}-12-31`),
    ];
    expect(v).toMatchObject({
      objectifs: transmis,
      etat: 'transmis',
      transmisLe: AUJOURD_HUI,
      modifiable: false,
    });
    expect((await campagne.accueil(session('moussa'))).objectifs?.miens).toEqual({
      transmis: {
        objectifs: transmis,
        le: AUJOURD_HUI,
        par: { prenom: 'Awa', nom: 'DIOP', poste: 'Responsable du département' },
      },
    });
    expect(await dansLEquipe('awa', 'moussa')).toMatchObject({
      etat: 'transmis',
      transmisLe: AUJOURD_HUI,
    });
    // Sur la fiche de l'année des objectifs, ceux qu'appréciera l'évaluation de
    // fin d'année ; la fiche de l'évaluation de cette année ne bouge pas.
    expect(await lireLesObjectifs(SUIVANTE)).toEqual(
      transmis.map((o) => ({
        id: expect.any(String),
        intitule: o.objectif,
        echeance: o.echeance,
      })),
    );
    expect(await lireLesObjectifs(ANNEE)).toEqual(deLEvaluation);
    for (const geste of [
      () => campagne.enregistrerLesObjectifs(session('awa'), agents.moussa, quatre),
      () => campagne.transmettreLesObjectifs(session('awa'), agents.moussa, quatre),
    ]) {
      await expect(geste()).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.objectifs_transmis' },
      });
    }
  });

  it('ne s’ouvre qu’au N+1 de l’organigramme, pas à l’évaluateur de la campagne', async () => {
    for (const [qui, agent] of [
      // Awa Diop évalue Ibou Ndiaye pour la campagne ; son N+1 : Cheikh Mbaye.
      ['awa', 'ibou'],
      // Cheikh Mbaye évalue Ousmane Fall ; son N+1 : Awa Diop.
      ['dg', 'ousmane'],
      ['awa', 'lamine'],
      ['moussa', 'fatou'],
    ] as const) {
      await expect(campagne.objectifsDeLAgent(session(qui), agents[agent])).rejects.toMatchObject({
        problem: { status: 404, code: 'campagne.agent_hors_equipe' },
      });
    }
    const ibou = await campagne.objectifsDeLAgent(session('dg'), agents.ibou);
    expect([ibou.etat, ibou.modifiable]).toEqual(['a_fixer', true]);
  });

  it('après la fin de sa période, ils se lisent et ne s’écrivent plus', async () => {
    await fixation(-10, -1);
    const fatou = await campagne.objectifsDeLAgent(session('awa'), agents.fatou);
    expect([fatou.phase, fatou.etat, fatou.modifiable]).toEqual(['terminee', 'a_fixer', false]);
    await expect(
      campagne.enregistrerLesObjectifs(session('awa'), agents.fatou, [objectif(1)]),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.objectifs_fermes' } });
    const moussa = (await campagne.accueil(session('moussa'))).objectifs;
    expect(moussa?.phase).toBe('terminee');
    expect(moussa?.miens?.transmis?.objectifs).toHaveLength(3);
    await raw(`DELETE FROM objectifs_periodes WHERE tenant_id = $1`, [tenantId]);
  });
});

describe('les notes des objectifs (ADR-0275)', () => {
  it('une fiche écrite avec les lettres d’avant se relit en notes : A 4, D 1', async () => {
    const { rows } = await raw(
      `SELECT objectifs FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.ibou, ANNEE],
    );
    const [o1, o2] = (rows[0].objectifs as { id: string }[]).map((o) => o.id);
    await raw(
      `UPDATE fiches_entretien SET auto = $3::jsonb WHERE employee_id = $1 AND annee = $2`,
      [
        agents.ibou,
        ANNEE,
        JSON.stringify({
          ...autoEvaluationVide(),
          objectifs: {
            [o1!]: { niveau: 'A', resultats: 'Fait.', commentaire: 'Écrit avant.' },
            [o2!]: { niveau: 'D', resultats: 'Pas encore.', commentaire: '' },
          },
        }),
      ],
    );
    const { auto } = await campagne.monAuto(session('ibou'));
    // La lettre se relit en note ; le commentaire écrit avant ne se relit plus (ADR-0339).
    expect(auto.objectifs[o1!]).toEqual({ note: 4, resultats: 'Fait.' });
    expect(auto.objectifs[o2!]?.note).toBe(1);
  });
});

describe('l’évaluation de la personne qui dirige la direction (ADR-0344)', () => {
  const enc = new EncryptionService();
  const TABLES = ['evaluation_des_directeurs_reponses', 'evaluation_des_directeurs_resultats'];
  /** Les cinq niveaux : `niveau` partout, sauf où `autres` en décide. */
  const niveaux = (
    niveau: Niveau,
    autres: Partial<ReponsesAuDirecteur['niveaux']> = {},
  ): ReponsesAuDirecteur['niveaux'] => ({
    ...(Object.fromEntries(
      CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, niveau]),
    ) as ReponsesAuDirecteur['niveaux']),
    ...autres,
  });
  /** Une auto-évaluation complète, sans objectif, quinze compétences notées. */
  const complete = (): AutoEvaluation => ({
    ...autoEvaluationVide(),
    vecu: 'Une année chargée, avec la reprise des dossiers.',
    aDesDifficultes: false,
    avenir: 'Rester au service du personnel, avec plus de responsabilités.',
    missions: 'L’accueil des agents',
    competencesADevelopper: 'La conduite de projet',
    contraintes: 'Des archives à reprendre.',
    competences: Object.fromEntries(
      competencesDe(true).map((c) => [c.cle, 'B']),
    ) as AutoEvaluation['competences'],
  });
  /** Les comptes d'une personne évaluée, déchiffrés comme l'application les lit. */
  async function comptesDe(qui: Nom) {
    const { rows } = await raw(
      `SELECT comptes FROM evaluation_des_directeurs_resultats
        WHERE tenant_id = $1 AND annee = $2 AND directeur_employee_id = $3`,
      [tenantId, ANNEE, agents[qui]],
    );
    return rows[0]
      ? dechiffrerLesComptes(enc, placeDesComptes(tenantId, ANNEE, agents[qui]), rows[0].comptes)
      : null;
  }
  const vider = async () => {
    for (const table of TABLES) await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
  };
  const genre = (qui: Nom, g: 'male' | 'female' | null) =>
    raw(
      `UPDATE persons SET gender = $1 WHERE id = (SELECT person_id FROM employees WHERE id = $2)`,
      [g, agents[qui]],
    );
  const dirigeLaDCH = (qui: Nom | null) =>
    raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
      qui ? agents[qui] : null,
      unites.dch,
    ]);
  const ECRIVENT = ['awa', 'fatou', 'ibou', 'ousmane'] as const;

  // Ibou Ndiaye dirige la DCH le temps de ces tests ; les fiches de quatre
  // agents de la DCH repartent de zéro, sans objectif.
  beforeAll(async () => {
    await vider();
    await dirigeLaDCH('ibou');
    await genre('ibou', 'male');
    await raw(
      `UPDATE fiches_entretien SET ${REMISE_A_ZERO}, objectifs = '[]'::jsonb, updated_at = now()
        WHERE tenant_id = $1 AND annee = $2 AND employee_id = ANY($3::uuid[])`,
      [tenantId, ANNEE, ECRIVENT.map((qui) => agents[qui])],
    );
    await periode(-2, 3, 10);
  });

  afterAll(async () => {
    await dirigeLaDCH(null);
    await genre('ibou', null);
    await periode(-2, 3, 10);
    await vider();
  });

  it('la personne qui dirige la direction de l’agent, même quand ce n’est pas son N+1', async () => {
    // Le N+1 d'Ousmane Fall est Awa Diop ; la DCH, sa direction, est dirigée par Ibou Ndiaye.
    expect((await campagne.monAuto(session('ousmane'))).directeur).toEqual({
      prenom: 'Ibou',
      nom: 'NDIAYE',
      genre: 'male',
      envoyee: false,
      niveaux: {},
      // La version du brouillon, que chaque choix rappelle (ADR-0403).
      version: expect.any(String),
    });
    expect((await campagne.monAuto(session('awa'))).directeur?.nom).toBe('NDIAYE');
    // Une direction sans personne à sa tête : rien à évaluer.
    await dirigeLaDCH(null);
    expect((await campagne.monAuto(session('ousmane'))).directeur).toBeNull();
    await dirigeLaDCH('ibou');
  });

  it('qui dirige une direction évalue le DG, comme le DGA et la Direction générale', async () => {
    const leDG = { prenom: 'Cheikh', nom: 'MBAYE' };
    // Ibou Ndiaye dirige la DCH, et évalue donc le DG.
    expect((await campagne.monAuto(session('ibou'))).directeur).toMatchObject(leDG);
    // Le DGA, désigné au sommet, évalue le DG, où que soit son affectation.
    await raw(`UPDATE org_units SET adjoint_employee_id = $1 WHERE id = $2`, [
      agents.fatou,
      unites.generale,
    ]);
    expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject(leDG);
    await raw(`UPDATE org_units SET adjoint_employee_id = NULL WHERE id = $1`, [unites.generale]);
    expect((await campagne.monAuto(session('fatou'))).directeur?.nom).toBe('NDIAYE');
    // À la Direction générale, le DG dirige : l'agent l'évalue.
    await raw(`UPDATE assignments SET org_unit_id = $1 WHERE employee_id = $2`, [
      unites.generale,
      agents.ousmane,
    ]);
    expect((await campagne.monAuto(session('ousmane'))).directeur).toMatchObject(leDG);
    await raw(`UPDATE assignments SET org_unit_id = $1 WHERE employee_id = $2`, [
      unites.administration,
      agents.ousmane,
    ]);
  });

  it('le DGA est évalué par les personnes qu’il évalue (ADR-0440)', async () => {
    const leDG = { prenom: 'Cheikh', nom: 'MBAYE' };
    const laDGA = { prenom: 'Awa', nom: 'DIOP' };
    const affecter = (qui: Nom, unite: string) =>
      raw(`UPDATE assignments SET org_unit_id = $1 WHERE employee_id = $2`, [unite, agents[qui]]);
    const evaluateurDeSaFiche = (qui: Nom, par: string | null) =>
      raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = $1
          WHERE tenant_id = $2 AND annee = $3 AND employee_id = $4`,
        [par, tenantId, ANNEE, agents[qui]],
      );
    const { rows: avant } = await raw(
      `SELECT evaluateur_employee_id FROM fiches_entretien
        WHERE tenant_id = $1 AND annee = $2 AND employee_id = $3`,
      [tenantId, ANNEE, agents.fatou],
    );
    // Awa Diop, DGA le temps du test, est le N+1 de Fatou Sall et, à la
    // campagne, d'Ibou Ndiaye.
    await raw(`UPDATE org_units SET adjoint_employee_id = $1 WHERE id = $2`, [
      agents.awa,
      unites.generale,
    ]);
    try {
      // Fatou Sall évalue son N+1, la DGA, et non plus qui dirige la DCH.
      expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject(laDGA);
      // La DGA évalue le DG ; qui dirige une direction aussi, même avec la
      // DGA pour N+1.
      expect((await campagne.monAuto(session('awa'))).directeur).toMatchObject(leDG);
      expect((await campagne.monAuto(session('ibou'))).directeur).toMatchObject(leDG);
      // À la Direction générale, que le DG dirige : la DGA, son N+1.
      await affecter('fatou', unites.generale);
      expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject(laDGA);
      // Le N+1 de la campagne est celui de sa fiche : le DG, à la place de
      // la DGA, rend Fatou Sall à qui dirige sa direction.
      await evaluateurDeSaFiche('fatou', agents.dg);
      expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject(leDG);
      await affecter('fatou', unites.administration);
      expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject({
        prenom: 'Ibou',
        nom: 'NDIAYE',
      });
    } finally {
      await affecter('fatou', unites.administration);
      await evaluateurDeSaFiche('fatou', avant[0]?.evaluateur_employee_id ?? null);
      await raw(`UPDATE org_units SET adjoint_employee_id = NULL WHERE id = $1`, [unites.generale]);
    }
    expect((await campagne.monAuto(session('fatou'))).directeur?.nom).toBe('NDIAYE');
  });

  it('une direction sans responsable en titre : qui en assure l’intérim (ADR-0384)', async () => {
    // Ibou Ndiaye couvre la DCH par intérim : les agents de la DCH l'évaluent.
    await raw(
      `UPDATE org_units SET manager_employee_id = NULL, interim_employee_id = $1 WHERE id = $2`,
      [agents.ibou, unites.dch],
    );
    try {
      expect((await campagne.monAuto(session('fatou'))).directeur).toMatchObject({
        prenom: 'Ibou',
        nom: 'NDIAYE',
      });
      // L'intérim de sa propre direction évalue le DG, comme un responsable en titre.
      expect((await campagne.monAuto(session('ibou'))).directeur).toMatchObject({
        prenom: 'Cheikh',
        nom: 'MBAYE',
      });
    } finally {
      await raw(
        `UPDATE org_units SET interim_employee_id = NULL, manager_employee_id = $1 WHERE id = $2`,
        [agents.ibou, unites.dch],
      );
    }
  });

  it('le titre suit le sexe inscrit au dossier', () => {
    const d = { prenom: 'Awa', nom: 'Diop' };
    expect(titreDeLEvaluationDuDirecteur({ ...d, genre: 'female' })).toBe(
      'Évaluation des capacités managériales de la Directrice · Awa Diop',
    );
    expect(titreDeLEvaluationDuDirecteur({ ...d, genre: 'male' })).toBe(
      'Évaluation des capacités managériales du Directeur · Awa Diop',
    );
    expect(titreDeLEvaluationDuDirecteur({ ...d, genre: null })).toBe(
      'Évaluation des capacités managériales · Awa Diop',
    );
  });

  it('reprend mot pour mot les capacités managériales de la grille, de 11 à 15 (ADR-0346)', () => {
    const grille = COMPETENCES.filter((c) => c.manageriale);
    expect(COMPETENCES.indexOf(grille[0]!)).toBe(10);
    expect(grille).toHaveLength(5);
    expect([...CLES_DE_L_EVALUATION_DU_DIRECTEUR]).toEqual(grille.map((c) => c.cle));
    expect(COMPETENCES_DU_DIRECTEUR).toEqual(
      grille.map((c) => ({ cle: c.cle, intitule: c.intitule, niveaux: c.niveaux })),
    );
  });

  it('le brouillon s’enregistre au fil des choix, sans journal d’audit, et se relit', async () => {
    const avant = await raw(`SELECT count(*)::int AS n FROM audit_log WHERE tenant_id = $1`, [
      tenantId,
    ]);
    expect(
      await campagne.enregistrerMonDirecteur(session('ousmane'), { niveaux: { management: 'A' } }),
    ).toMatchObject({ prenom: 'Ibou', envoyee: false, niveaux: { management: 'A' } });
    await campagne.enregistrerMonDirecteur(session('ousmane'), {
      niveaux: { management: 'A', cohesion: 'C' },
    });
    const apres = await raw(`SELECT count(*)::int AS n FROM audit_log WHERE tenant_id = $1`, [
      tenantId,
    ]);
    expect(apres.rows[0].n).toBe(avant.rows[0].n);
    expect((await campagne.monAuto(session('ousmane'))).directeur?.niveaux).toEqual({
      management: 'A',
      cohesion: 'C',
    });
    // Un brouillon ne compte pas : personne n'a encore de comptes.
    expect(await comptesDe('ibou')).toBeNull();
    // Sans personne à évaluer, pas de brouillon.
    await raw(`UPDATE org_units SET manager_employee_id = NULL WHERE id = $1`, [unites.generale]);
    await expect(
      campagne.enregistrerMonDirecteur(session('ibou'), { niveaux: { management: 'A' } }),
    ).rejects.toMatchObject({
      problem: { status: 403, code: 'campagne.pas_de_directeur_a_evaluer' },
    });
    await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
      agents.dg,
      unites.generale,
    ]);
    // Des niveaux connus seulement ; le brouillon peut en manquer, l'envoi non.
    expect(brouillonDuDirecteurSchema.safeParse({ niveaux: { management: 'E' } }).success).toBe(
      false,
    );
    expect(reponsesAuDirecteurSchema.safeParse({ niveaux: niveaux('B') }).success).toBe(true);
    expect(reponsesAuDirecteurSchema.safeParse({ niveaux: { management: 'A' } }).success).toBe(
      false,
    );
  });

  it('la transmission l’exige complète, puis l’envoie avec elle, une fois', async () => {
    await expect(
      campagne.transmettreMonAuto(session('ousmane'), complete(), { management: 'A' }),
    ).rejects.toMatchObject({
      problem: {
        status: 422,
        code: 'campagne.auto_incomplete',
        detail: expect.stringContaining('l’évaluation des capacités managériales du Directeur'),
      },
    });
    // Refusée, la transmission n'a rien envoyé.
    expect(await comptesDe('ibou')).toBeNull();

    const t = await campagne.transmettreMonAuto(
      session('ousmane'),
      complete(),
      niveaux('B', { management: 'A' }),
    );
    expect(t.etat).toBe('transmise');
    // Elle se relit dans son auto-évaluation, et ne change plus.
    expect(t.directeur).toEqual({
      prenom: 'Ibou',
      nom: 'NDIAYE',
      genre: 'male',
      envoyee: true,
      niveaux: niveaux('B', { management: 'A' }),
      version: expect.any(String),
    });
    expect(await comptesDe('ibou')).toMatchObject({ reponses: 1 });

    // Reprise puis transmise à nouveau, l'auto-évaluation n'envoie rien de plus.
    await campagne.reprendreMonAuto(session('ousmane'));
    await expect(
      campagne.enregistrerMonDirecteur(session('ousmane'), { niveaux: { management: 'D' } }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.directeur_deja_evalue' } });
    await campagne.transmettreMonAuto(session('ousmane'), complete(), niveaux('D'));
    const ibou = await comptesDe('ibou');
    expect(ibou?.reponses).toBe(1);
    expect(ibou?.niveaux.management).toEqual({ A: 1, B: 0, C: 0, D: 0 });
    expect(ibou?.niveaux.cohesion).toEqual({ A: 0, B: 1, C: 0, D: 0 });

    // Sans niveaux dans la transmission, le brouillon enregistré part.
    await campagne.enregistrerMonDirecteur(session('fatou'), { niveaux: niveaux('C') });
    await campagne.transmettreMonAuto(session('fatou'), complete());
    expect((await comptesDe('ibou'))?.reponses).toBe(2);
    expect((await campagne.monAuto(session('fatou'))).directeur?.envoyee).toBe(true);
  });

  it('la base ne garde ni nom, ni heure, ni rien en clair, ni journal d’audit', async () => {
    await campagne.enregistrerMonDirecteur(session('awa'), { niveaux: { management: 'A' } });
    const identifiants = [...Object.values(agents), ...Object.values(comptes)].map((id) =>
      id.replaceAll('-', ''),
    );
    const reponses = await raw(
      `SELECT * FROM evaluation_des_directeurs_reponses WHERE tenant_id = $1`,
      [tenantId],
    );
    // Deux réponses envoyées et un brouillon, de la même longueur.
    expect(reponses.rows.map((r) => r.envoyee).sort()).toEqual([false, true, true]);
    expect(new Set(reponses.rows.map((r) => r.reponse.length)).size).toBe(1);
    for (const ligne of reponses.rows) {
      expect(Object.keys(ligne).sort()).toEqual([
        'annee',
        'empreinte',
        'envoyee',
        'reponse',
        'tenant_id',
      ]);
      expect(ligne.empreinte).toHaveLength(32);
      const hex = ligne.empreinte.toString('hex');
      for (const id of identifiants) expect(hex).not.toContain(id);
      expect(ligne.reponse.toString('latin1')).not.toMatch(/management|niveaux|directeur/);
      expect(ligne.reponse.toString('hex')).not.toContain(agents.ibou.replaceAll('-', ''));
    }
    const resultats = await raw(
      `SELECT * FROM evaluation_des_directeurs_resultats WHERE tenant_id = $1`,
      [tenantId],
    );
    expect(resultats.rows).toHaveLength(1);
    expect(Object.keys(resultats.rows[0]).sort()).toEqual([
      'annee',
      'comptes',
      'directeur_employee_id',
      'tenant_id',
    ]);
    expect(resultats.rows[0].comptes.toString('latin1')).not.toMatch(/reponses|management|niveaux/);

    // Ni heure, ni déclencheur sur ces tables : l'audit y noterait l'auteur.
    const heures = await raw(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = ANY ($1::text[]) AND data_type ~ '(time|date)'`,
      [TABLES],
    );
    expect(heures.rows).toEqual([]);
    const declencheurs = await raw(
      `SELECT tgname FROM pg_trigger
        WHERE tgrelid = ANY ($1::regclass[]) AND NOT tgisinternal`,
      [TABLES],
    );
    expect(declencheurs.rows).toEqual([]);
  });

  it('une réponse et des comptes ne se lisent qu’à leur place', async () => {
    const empreinte = empreinteDeLAgent(enc, tenantId, ANNEE, agents.ousmane);
    const { rows } = await raw(
      `SELECT reponse FROM evaluation_des_directeurs_reponses
        WHERE tenant_id = $1 AND annee = $2 AND empreinte = $3`,
      [tenantId, ANNEE, empreinte],
    );
    const lue = JSON.parse(
      enc
        .dechiffrerOctets(
          rows[0].reponse,
          placeDeLaReponse(tenantId, ANNEE, empreinte),
          'evaluation-des-directeurs',
        )
        .toString('utf8'),
    );
    expect(lue).toMatchObject({ v: 2, directeur: agents.ibou, niveaux: { management: 'A' } });
    // Recopiée sous l'empreinte d'un autre agent, elle ne se déchiffre pas.
    const autre = empreinteDeLAgent(enc, tenantId, ANNEE, agents.fatou);
    expect(() =>
      enc.dechiffrerOctets(
        rows[0].reponse,
        placeDeLaReponse(tenantId, ANNEE, autre),
        'evaluation-des-directeurs',
      ),
    ).toThrow();
    const comptes = await raw(
      `SELECT comptes FROM evaluation_des_directeurs_resultats WHERE tenant_id = $1`,
      [tenantId],
    );
    expect(() =>
      dechiffrerLesComptes(
        enc,
        placeDesComptes(tenantId, ANNEE, agents.dg),
        comptes.rows[0].comptes,
      ),
    ).toThrow();
  });

  it('les réponses et les comptes des sept compétences ne se relisent plus (ADR-0346)', async () => {
    /** Un chiffré de la forme 1, comme l'écrivait l'ADR-0344. */
    const formeUn = (place: string, contenu: object) => {
      const clair = Buffer.alloc(512, ' ');
      Buffer.from(JSON.stringify({ v: 1, ...contenu }), 'utf8').copy(clair);
      return enc.chiffrerOctets(clair, place, 'evaluation-des-directeurs');
    };
    // Envoyée sur les sept compétences, la réponse d'Awa Diop n'a plus de
    // niveau à relire : la partie ne s'affiche plus, et ne bloque rien.
    const empreinte = empreinteDeLAgent(enc, tenantId, ANNEE, agents.awa);
    await raw(
      `INSERT INTO evaluation_des_directeurs_reponses (tenant_id, annee, empreinte, reponse, envoyee)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (tenant_id, annee, empreinte)
       DO UPDATE SET reponse = EXCLUDED.reponse, envoyee = true`,
      [
        tenantId,
        ANNEE,
        empreinte,
        formeUn(placeDeLaReponse(tenantId, ANNEE, empreinte), {
          directeur: agents.ibou,
          niveaux: { vision: 'A', delegation: 'B' },
        }),
      ],
    );
    expect((await campagne.monAuto(session('awa'))).directeur).toBeNull();
    // Des comptes de la forme 1 ne comptent plus ; la réponse suivante les remplace.
    const place = placeDesComptes(tenantId, ANNEE, agents.dg);
    await raw(
      `INSERT INTO evaluation_des_directeurs_resultats (tenant_id, annee, directeur_employee_id, comptes)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (tenant_id, annee, directeur_employee_id) DO UPDATE SET comptes = EXCLUDED.comptes`,
      [
        tenantId,
        ANNEE,
        agents.dg,
        formeUn(place, { reponses: 3, niveaux: { delegation: { A: 3, B: 0, C: 0, D: 0 } } }),
      ],
    );
    expect(await comptesDe('dg')).toMatchObject({ reponses: 0 });
    expect(
      await db.withTenant({ tenantId, userId: comptes.ibou }, (tx) =>
        envoyerLaReponse(tx, enc, {
          tenantId,
          annee: ANNEE,
          moi: agents.ibou,
          directeur: agents.dg,
          reponses: { niveaux: niveaux('C') },
        }),
      ),
    ).toBe(true);
    const dg = await comptesDe('dg');
    expect(dg?.reponses).toBe(1);
    expect(dg?.niveaux.delegation).toEqual({ A: 0, B: 0, C: 1, D: 0 });
  });

  it('pendant l’auto-évaluation seulement', async () => {
    await periode(-10, -1, 10);
    await expect(
      campagne.enregistrerMonDirecteur(session('awa'), { niveaux: { management: 'B' } }),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_fermee' } });
    await periode(-2, 3, 10);
  });
});

describe('la synthèse des évaluations (ADR-0332)', () => {
  // Ibou Ndiaye dirige la DCH le temps de ces tests ; Awa Diop a seulement
  // l'habilitation « Tableau de bord ».
  const ibouDCH = () => ({ ...session('ibou'), capacites: ['pilotage'] }) as SessionUser;
  const awaDCH = () => ({ ...session('awa'), capacites: ['pilotage'] }) as SessionUser;
  const O1 = randomUUID();
  const O2 = randomUUID();
  const GENERALES = competencesDe(false).map((c) => c.cle);
  const MANAGERIALES = competencesDe(true)
    .filter((c) => c.manageriale)
    .map((c) => c.cle);
  const partout = (cles: readonly CleDeCompetence[], niveau: Niveau) =>
    Object.fromEntries(cles.map((cle) => [cle, niveau])) as Record<CleDeCompetence, Niveau>;
  const enc = new EncryptionService();
  const reponses = (niveau: Niveau, autres: Partial<ReponsesAuDirecteur['niveaux']> = {}) => ({
    niveaux: {
      ...(Object.fromEntries(
        CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, niveau]),
      ) as ReponsesAuDirecteur['niveaux']),
      ...autres,
    },
  });
  /** La réponse d'un agent, envoyée comme le fait la transmission. */
  const evalue = (qui: Nom, directeur: Nom, r: ReponsesAuDirecteur) =>
    db.withTenant({ tenantId, userId: comptes[qui] }, (tx) =>
      envoyerLaReponse(tx, enc, {
        tenantId,
        annee: ANNEE,
        moi: agents[qui],
        directeur: agents[directeur],
        reponses: r,
      }),
    );
  const vider = async () => {
    for (const table of [
      'evaluation_des_directeurs_reponses',
      'evaluation_des_directeurs_resultats',
    ]) {
      await raw(`DELETE FROM ${table} WHERE tenant_id = $1`, [tenantId]);
    }
  };

  /** La fiche de l'année d'un agent, validée et transmise à la DCH. */
  async function transmise(
    qui: Nom,
    f: {
      objectifs?: { id: string; intitule: string }[];
      auto: Partial<AutoEvaluation>;
      evaluation: Partial<EvaluationDuN1>;
      encadre: boolean;
      figee?: unknown;
      /** Le N+1 qui transmet la fiche à la DCH. */
      par?: Nom;
    },
  ) {
    await raw(
      `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs, auto,
                                     auto_transmise_le, evaluation, evaluation_transmise_le,
                                     encadre_une_equipe, validee_le, transmise_dch_le,
                                     identite_figee, transmise_dch_par)
       VALUES ($1, $2, $3, $4, $5, $6, now(), $7, now(), $8, now(), now(), $9, $10)
       ON CONFLICT (tenant_id, employee_id, annee) DO UPDATE
          SET objectifs = EXCLUDED.objectifs, auto = EXCLUDED.auto, auto_transmise_le = now(),
              evaluation = EXCLUDED.evaluation, evaluation_transmise_le = now(),
              encadre_une_equipe = EXCLUDED.encadre_une_equipe, validee_le = now(),
              transmise_dch_le = now(), identite_figee = EXCLUDED.identite_figee,
              transmise_dch_par = EXCLUDED.transmise_dch_par`,
      [
        randomUUID(),
        tenantId,
        agents[qui],
        ANNEE,
        JSON.stringify(f.objectifs ?? []),
        JSON.stringify({ ...autoEvaluationVide(), ...f.auto }),
        JSON.stringify({ ...evaluationDuN1Vide(), ...f.evaluation }),
        f.encadre,
        f.figee ? JSON.stringify(f.figee) : null,
        f.par ? agents[f.par] : null,
      ],
    );
  }

  beforeAll(async () => {
    await vider();
    await raw(
      `UPDATE org_units SET direction_du_personnel = true, manager_employee_id = $1 WHERE id = $2`,
      [agents.ibou, unites.dch],
    );
    // Seules ces trois fiches sont transmises cette année.
    await raw(
      `UPDATE fiches_entretien SET transmise_dch_le = NULL, identite_figee = NULL
        WHERE tenant_id = $1 AND annee = $2`,
      [tenantId, ANNEE],
    );
    const objectifs = [
      { id: O1, intitule: 'Fiabiliser la paie' },
      { id: O2, intitule: 'Archiver les dossiers' },
    ];
    await transmise('moussa', {
      objectifs,
      auto: {
        objectifs: {
          [O1]: { note: 4, resultats: '' },
          [O2]: { note: 3, resultats: '' },
        },
        // Une capacité managériale notée hors de sa grille ne compte pas.
        competences: { ...partout(GENERALES, 'A'), management: 'A' },
      },
      evaluation: {
        objectifs: { [O1]: { note: 3, commentaire: '' }, [O2]: { note: 3, commentaire: '' } },
        competences: partout(GENERALES, 'B'),
        // Une ligne laissée vide ne compte pas ; les blancs en trop s'effacent.
        formations: [
          { intitule: '  Paie   et déclarations sociales ' },
          { intitule: '   ' },
          { intitule: 'Excel avancé' },
        ],
      },
      encadre: false,
      // L'identité du jour de la transmission, même si le poste a changé depuis.
      figee: {
        agent: {
          prenom: 'Moussa',
          nom: 'Sarr',
          matricule: 'CAMP-MOUSSA',
          poste: 'Gestionnaire de paie',
          personnel: 'cadre',
          direction: 'Direction du Capital Humain',
          directionAbregee: 'DCH',
          departement: null,
          service: null,
          email: null,
          evaluateur: { prenom: 'Ibou', nom: 'Ndiaye', poste: null },
        },
        posteDepuis: null,
        aujourdhui: AUJOURD_HUI,
      },
      par: 'awa',
    });
    await transmise('fatou', {
      auto: { competences: partout(GENERALES, 'C') },
      evaluation: { competences: partout(GENERALES, 'B') },
      encadre: false,
      par: 'ibou',
    });
    await transmise('awa', {
      auto: { competences: { ...partout(GENERALES, 'A'), ...partout(MANAGERIALES, 'A') } },
      evaluation: {
        competences: { ...partout(GENERALES, 'B'), ...partout(MANAGERIALES, 'C') },
      },
      encadre: true,
    });
  });

  afterAll(async () => {
    await raw(
      `UPDATE org_units SET direction_du_personnel = false, manager_employee_id = NULL WHERE id = $1`,
      [unites.dch],
    );
    await vider();
  });

  it('se lit par la personne qui dirige la DCH, seulement', async () => {
    await expect(campagne.syntheseDesEvaluations(awaDCH())).rejects.toMatchObject({
      problem: { status: 403, code: 'campagne.synthese_reservee' },
    });
    for (const qui of [session('moussa'), session('admin')]) {
      await expect(campagne.syntheseDesEvaluations(qui)).rejects.toMatchObject({
        problem: { status: 403 },
      });
    }
  });

  it('les fiches transmises : la note que l’agent s’est donnée, face à celle du N+1', async () => {
    const s = await campagne.syntheseDesEvaluations(ibouDCH());
    expect(s.annee).toBe(ANNEE);
    expect(s.agents).toBe((await campagne.suiviDeLaDCH(ibouDCH())).fiches.length);
    expect(s.fiches.map((f) => f.nom)).toEqual(['DIOP', 'SALL', 'SARR']);
    const [awa, fatou, moussa] = s.fiches;

    // 0,6 × 3,5 + 0,4 × 4 pour l'agent ; 0,6 × 3 + 0,4 × 3 pour le N+1 (ADR-0340).
    expect(moussa).toMatchObject({
      employeeId: agents.moussa,
      poste: 'Gestionnaire de paie',
      direction: 'DCH',
      directionNom: 'Direction du Capital Humain',
      personnel: 'cadre',
      encadre: false,
      note: { agent: 3.7, n1: 3 },
      parts: { objectifs: { agent: 3.5, n1: 3 }, competences: { agent: 4, n1: 3 } },
    });
    expect(moussa!.niveaux.agent).toEqual(partout(GENERALES, 'A'));
    expect(moussa!.niveaux.n1).toEqual(partout(GENERALES, 'B'));
    // Les besoins en formation du N+1, dans l'ordre de la fiche (ADR-0367).
    expect(moussa!.formations).toEqual(['Paie et déclarations sociales', 'Excel avancé']);
    // L'évaluateur figé, même si la fiche est partie par une autre personne (ADR-0368).
    expect(moussa!.evaluateur).toEqual({ prenom: 'Ibou', nom: 'NDIAYE' });

    // Sans objectif, les compétences seules ; l'identité du jour, sans figée.
    expect(fatou).toMatchObject({
      poste: 'Secrétaire',
      direction: 'DCH',
      personnel: 'non_cadre',
      note: { agent: 2, n1: 3 },
      parts: { competences: { agent: 2, n1: 3 } },
    });
    expect(Object.keys(fatou!.parts)).toEqual(['competences']);
    expect(fatou!.formations).toEqual([]);
    // Sans identité figée, la personne qui a transmis la fiche à la DCH.
    expect(fatou!.evaluateur).toEqual({ prenom: 'Ibou', nom: 'NDIAYE' });

    // Avec une équipe et sans objectif : les compétences pour 70 %, les
    // capacités managériales à part pour 30 % (ADR-0341).
    expect(awa).toMatchObject({
      encadre: true,
      note: { agent: 4 },
      parts: { competences: { agent: 4, n1: 3 }, manageriales: { agent: 4, n1: 2 } },
    });
    expect(awa!.note.n1).toBeCloseTo(0.7 * 3 + 0.3 * 2);
    expect(Object.keys(awa!.niveaux.n1)).toHaveLength(GENERALES.length + MANAGERIALES.length);
    expect(awa!.evaluateur).toBeNull();
  });

  it('les personnes qui dirigent une direction, vues par leurs agents : dès la première réponse (ADR-0349)', async () => {
    // Ibou Ndiaye dirige la DCH ici : trois agents de la DCH l'évaluent.
    expect(await evalue('moussa', 'ibou', reponses('A'))).toBe(true);
    // L'auto-évaluation encore ouverte, la réponse se lit déjà.
    const premiere = await campagne.syntheseDesEvaluations(ibouDCH());
    expect(premiere.directeurs.map((d) => [d.nom, d.reponses])).toEqual([['NDIAYE', 1]]);
    expect(premiere.directeurs[0]!.niveaux.management).toEqual({ A: 1, B: 0, C: 0, D: 0 });

    expect(await evalue('fatou', 'ibou', reponses('C', { management: 'B' }))).toBe(true);
    expect(await evalue('awa', 'ibou', reponses('B'))).toBe(true);
    // Une seule réponse par agent et par année.
    expect(await evalue('awa', 'ibou', reponses('D'))).toBe(false);

    const s = await campagne.syntheseDesEvaluations(ibouDCH());
    expect(s.directeurs.map((d) => [d.nom, d.reponses])).toEqual([['NDIAYE', 3]]);
    const [ibou] = s.directeurs;
    expect(ibou).toMatchObject({
      employeeId: agents.ibou,
      prenom: 'Ibou',
      genre: null,
      direction: 'DCH',
      directionNom: 'Direction du Capital Humain',
      interim: false,
    });
    expect(ibou!.niveaux.management).toEqual({ A: 1, B: 2, C: 0, D: 0 });
    expect(ibou!.niveaux.cohesion).toEqual({ A: 1, B: 1, C: 1, D: 0 });
    // Des comptes, rien qui dise qui a répondu quoi.
    expect(Object.keys(ibou!).sort()).toEqual([
      'direction',
      'directionNom',
      'employeeId',
      'genre',
      'interim',
      'niveaux',
      'nom',
      'prenom',
      'reponses',
    ]);
    // En moyenne sur 4 : A vaut 4, B 3, C 2, D 1 (ADR-0338).
    expect(moyenneDesComptes(ibou!.niveaux.cohesion)).toBe(3);
    expect(moyenneDesComptes({ A: 0, B: 0, C: 0, D: 0 })).toBeNull();
    expect(additionDesComptes([ibou!.niveaux.management, ibou!.niveaux.cohesion])).toEqual({
      A: 2,
      B: 3,
      C: 1,
      D: 0,
    });
  });

  it('se télécharge en classeur : synthèse, management et formations (ADR-0386)', async () => {
    const { filename, xlsx } = await campagne.classeurDeLaSynthese(ibouDCH());
    expect(filename).toBe(`Synthèse des évaluations ${ANNEE}.xlsx`);
    const synthese = lirePremiereFeuille(xlsx);
    expect(synthese.nom).toBe('Synthèse');
    expect(synthese.lignes[0]).toEqual([
      'Direction',
      'Évalué',
      'Matricule de l’évalué',
      'Email de l’évalué',
      'Fonction de l’évalué',
      'Statut de l’évalué',
      'Évaluateur',
      'Matricule de l’évaluateur',
      'Email de l’évaluateur',
      'Fonction de l’évaluateur',
      // L'espace insécable garde « (sur 4) » d'un tenant.
      'Objectifs (sur\u00a04)',
      'Compétences tech. et soft skills (sur\u00a04)',
      'Capacités managériales (sur\u00a04)',
      'Moyenne générale (sur\u00a04)',
      'Compréhension du poste',
      'Tenue du poste',
    ]);
    // Par direction, puis par nom.
    const [awa, fatou, moussa] = synthese.lignes.slice(1);
    expect([awa?.[1], fatou?.[1], moussa?.[1]]).toEqual(['Awa DIOP', 'Fatou SALL', 'Moussa SARR']);
    // L'identité figée ; l'évaluateur figé n'est pas qui a transmis la fiche :
    // ni son matricule ni son adresse plutôt que ceux d'une autre personne.
    // La synthèse générale en toutes lettres : A, puis B, de la partie réservée.
    expect(moussa).toEqual([
      'DCH',
      'Moussa SARR',
      'CAMP-MOUSSA',
      null,
      'Gestionnaire de paie',
      'Cadre',
      'Ibou NDIAYE',
      null,
      null,
      null,
      3,
      3,
      'Sans objet',
      3,
      'Connaît parfaitement le poste de travail.',
      'Tient correctement le poste.',
    ]);
    // Sans identité figée : la personne qui a transmis, ses repères du jour.
    const { rows } = await raw(
      `SELECT employee_number AS matricule, work_email AS email FROM employees WHERE id = $1`,
      [agents.ibou],
    );
    expect(fatou?.slice(6, 9)).toEqual(['Ibou NDIAYE', rows[0].matricule, rows[0].email]);
    expect(fatou?.slice(10, 14)).toEqual(['Aucun objectif', 3, 'Sans objet', 3]);
    // Avec une équipe : les capacités managériales, et la moyenne au centième.
    expect(awa?.slice(10, 14)).toEqual(['Aucun objectif', 3, 2, 2.7]);

    const s = await campagne.syntheseDesEvaluations(ibouDCH());
    const feuilles = await db.withTenant({ tenantId, userId: comptes.ibou }, (tx) =>
      feuillesDeLaSynthese(tx, s),
    );
    expect(feuilles.map((f) => f.nom)).toEqual([
      'Synthèse',
      'Direction',
      'Management',
      'Formations',
      'Formations par agent',
    ]);
    const [, directions, management, formations, parAgent] = feuilles;
    // Une ligne par direction ou projet, par son abrégé : ses évalués, leur
    // note moyenne, celle des compétences techniques et soft skills, puis
    // chacune des dix, sans les capacités managériales (ADR-0425).
    const generales = COMPETENCES.filter((c) => !c.manageriale);
    expect(generales).toHaveLength(10);
    expect(directions!.colonnes.map((c) => c.titre)).toEqual([
      'Direction ou projet',
      'Évalués',
      'Note moyenne (sur\u00a04)',
      'Compétences tech. et soft skills (sur\u00a04)',
      ...generales.map((c) => c.intitule),
    ]);
    expect(directions!.colonnes.map((c) => c.titre)).not.toContain('Exemplarité');
    // Awa Diop 2,7, Fatou Sall 3, Moussa Sarr 3 : 2,9 en moyenne ; chaque
    // compétence notée B, 3 points.
    expect(directions!.lignes).toEqual([['DCH', 3, 2.9, 3, ...generales.map(() => 3)]]);
    // En pour cent de la note sur 4 : 3,33 donne 83,3 %, 3 donne 75 %.
    expect(management!.colonnes.map((c) => c.titre)).toEqual([
      'Manager',
      'Matricule',
      'Email',
      'Fonction',
      'Direction',
      'Réponses',
      ...COMPETENCES_DU_DIRECTEUR.map((c) => c.intitule),
      'Moyenne',
    ]);
    expect(management!.lignes).toHaveLength(1);
    expect(management!.lignes[0]!.slice(4)).toEqual([
      'DCH',
      3,
      0.833,
      0.75,
      0.75,
      0.75,
      0.75,
      0.767,
    ]);
    // Chaque besoin, combien de fois, et pour qui ; puis une ligne par agent.
    // L'intitulé seul, sans le thème du catalogue (ADR-0421).
    expect(formations!.colonnes.map((c) => c.titre)).toEqual([
      'Formation souhaitée',
      'Récurrence',
      'Bénéficiaires',
    ]);
    expect(formations!.lignes).toEqual([
      ['Excel avancé', 1, 'Moussa SARR (DCH)'],
      ['Paie et déclarations sociales', 1, 'Moussa SARR (DCH)'],
    ]);
    expect(parAgent!.colonnes.map((c) => c.titre)).not.toContain('Thème');
    expect(parAgent!.lignes[0]).toEqual([
      'Excel avancé',
      'Moussa SARR',
      'CAMP-MOUSSA',
      'DCH',
      'Gestionnaire de paie',
      'Ibou NDIAYE',
    ]);
    // Les mêmes droits que la synthèse.
    await expect(campagne.classeurDeLaSynthese(awaDCH())).rejects.toMatchObject({
      problem: { status: 403 },
    });
  });

  it('qui assure l’intérim d’une direction : la direction couverte, et l’intérim dit (ADR-0384)', async () => {
    // Une direction sans responsable en titre, couverte par Awa Diop, qui
    // a son poste à la DCH ; un agent l'évalue.
    const dsi = randomUUID();
    await raw(
      `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name, interim_employee_id)
       VALUES ($1, $2, 'direction', 'Direction des Systèmes d''Information', $3, 'DSI', $4)`,
      [dsi, tenantId, unites.generale, agents.awa],
    );
    try {
      expect(await evalue('lamine', 'awa', reponses('B'))).toBe(true);
      const s = await campagne.syntheseDesEvaluations(ibouDCH());
      expect(s.directeurs.map((d) => [d.nom, d.direction, d.interim, d.reponses])).toEqual([
        ['DIOP', 'DSI', true, 1],
        ['NDIAYE', 'DCH', false, 3],
      ]);
      expect(s.directeurs[0]!.directionNom).toBe("Direction des Systèmes d'Information");
    } finally {
      await raw(`DELETE FROM org_units WHERE id = $1`, [dsi]);
    }
  });
});
