/**
 * L'entretien d'évaluation fixé par le N+1 (ADR-0301).
 *
 * Ce qui compte : l'évaluateur de l'agent, et personne d'autre, fixe l'entretien, une fois
 * l'auto-évaluation transmise et tant que l'évaluation ne l'est pas, à un
 * moment à venir et au plus tard le dernier jour de la période ; l'agent et
 * le N+1 reçoivent un courriel, une seule fois par changement ; fixé ou
 * déplacé, il porte « Ajouter au calendrier », l'entretien prérempli dans
 * Outlook (ADR-0306) ; un courriel pas encore parti ne part plus quand
 * l'entretien change ; l'annulation ne part qu'à qui avait reçu l'entretien ;
 * la remise à zéro annule l'entretien.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  evaluationDuN1Vide,
  planificationDeLEntretienSchema,
  premierDuMois,
  type AutoEvaluation,
  type ReponsesAuDirecteur,
  type PlanificationDeLEntretien,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { ExpediteurCourriels } from '../src/modules/courriels/expediteur';
import type { Courriel, Transport } from '../src/modules/courriels/transports';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const AUJOURD_HUI = jour(0);
const ANNEE = Number(AUJOURD_HUI.slice(0, 4));
const PORTAIL = 'http://localhost:3002';

type Nom = 'dg' | 'awa' | 'moussa' | 'fatou' | 'ibou';
const NOMS: Nom[] = ['dg', 'awa', 'moussa', 'fatou', 'ibou'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const adresse = (qui: Nom) => `${qui}@entretien.test`;
const ADMIN = randomUUID();

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;

class TransportDeTest implements Transport {
  readonly nom = 'test';
  envoyes: Courriel[] = [];
  async envoyer(c: Courriel): Promise<void> {
    this.envoyes.push(c);
  }
}

let ownerPool: Pool;
let db: TenantDb;
let transport: TransportDeTest;
let expediteur: ExpediteurCourriels;
let campagne: CampagneService;
const enc = new EncryptionService();

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function envoyer(): Promise<Courriel[]> {
  transport.envoyes = [];
  await expediteur.envoyerCeQuiAttend();
  return transport.envoyes;
}

/** Ce qui est parti, par destinataire : [à qui, objet]. */
const objets = (c: Courriel[]) => c.map((x) => [x.to, x.subject]);

/** « mardi 15 décembre à 10 h » : le jour d'un entretien, tel que l'objet l'écrit. */
const jourCourt = (date: string) =>
  premierDuMois(
    new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'Africa/Dakar',
    }),
  );

/** Le lien « Ajouter au calendrier » d'un courriel ; `null` sans lui. */
const calendrier = (c: Courriel) => {
  const lien = /Ajouter au calendrier : (\S+)/.exec(c.text)?.[1];
  return lien ? new URL(lien) : null;
};

const PRESENTIEL: PlanificationDeLEntretien = {
  date: jour(2),
  heure: '10:00',
  duree: 60,
  mode: 'presentiel',
};

const competencesB = () =>
  Object.fromEntries(
    competencesDe(false).map((c) => [c.cle, 'B']),
  ) as AutoEvaluation['competences'];

/**
 * La dernière partie de l'auto-évaluation : le service des agents relève de
 * la Direction générale, l'agent évalue le DG (ADR-0344).
 */
const DIRECTEUR = Object.fromEntries(
  CLES_DE_L_EVALUATION_DU_DIRECTEUR.map((cle) => [cle, 'B']),
) as ReponsesAuDirecteur['niveaux'];

const AUTO: AutoEvaluation = {
  ...autoEvaluationVide(),
  vecu: 'Une année bien remplie, avec de nouveaux dossiers.',
  aDesDifficultes: false,
  avenir: 'Rester au service du personnel.',
  missions: 'L’accueil des agents',
  contraintes: 'Des archives à reprendre.',
  aDesCompetencesInexploitees: false,
  competences: competencesB(),
};

async function agent(qui: Nom, prenom: string, nom: string, n1: Nom | null, unite: string) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `entretien-${qui}-${comptes[qui]}@test.local`, prenom, nom],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,$5)`,
    [personId, tenantId, comptes[qui], prenom, nom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                            manager_employee_id, work_email)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5,$6)`,
    [
      agents[qui],
      tenantId,
      personId,
      `EN-${qui.toUpperCase()}`,
      n1 ? agents[n1] : null,
      adresse(qui),
    ],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
     VALUES ($1,$2,$3,$4,'Agent',daterange('2020-01-01'::date, NULL))`,
    [randomUUID(), tenantId, agents[qui], unite],
  );
}

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'APIX',$2)`, [
    tenantId,
    `campagne-entretien-${tenantId.slice(0, 8)}`,
  ]);
  const [generale, service] = [randomUUID(), randomUUID()];
  await raw(
    `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name)
     VALUES ($1,$2,'direction','Direction Générale',NULL,'DG'),
            ($3,$2,'service','Service Administration du personnel',$1,NULL)`,
    [generale, tenantId, service],
  );
  await agent('dg', 'Cheikh', 'Mbaye', null, generale);
  await agent('awa', 'Awa', 'Diop', 'dg', service);
  await agent('moussa', 'Moussa', 'Sarr', 'awa', service);
  await agent('fatou', 'Fatou', 'Sall', 'awa', service);
  await agent('ibou', 'Ibou', 'Ndiaye', 'awa', service);
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.dg, generale]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `entretien-admin-${ADMIN}@test.local`],
  );
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
  // Moussa Sarr et Ibou Ndiaye ont transmis leur auto-évaluation ; Fatou Sall, non.
  const sansCourriel = new CampagneService(db);
  await sansCourriel.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
  await sansCourriel.transmettreMonAuto(session('ibou'), AUTO, DIRECTEUR);
});

beforeEach(() => {
  transport = new TransportDeTest();
  expediteur = new ExpediteurCourriels(
    db,
    enc,
    transport,
    'Capital Humain <rh@apix.test>',
    PORTAIL,
    async () => null,
  );
  campagne = new CampagneService(db, expediteur);
});

afterEach(async () => {
  await expediteur.onModuleDestroy();
});

afterAll(async () => {
  // Rien ne reste en file : l'expéditeur d'un autre fichier l'enverrait.
  await raw(
    `UPDATE outbound_emails SET status = 'cancelled', body_encrypted = NULL
      WHERE tenant_id = $1 AND status = 'pending'`,
    [tenantId],
  );
  await ownerPool?.end();
  await db?.pool.end();
});

describe('fixer l’entretien (ADR-0301)', () => {
  it('l’évaluateur et personne d’autre, une fois l’auto-évaluation transmise', async () => {
    await expect(
      campagne.planifierLEntretien(session('awa'), agents.fatou, PRESENTIEL),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.auto_non_transmise' } });
    await expect(
      campagne.planifierLEntretien(session('dg'), agents.moussa, PRESENTIEL),
    ).rejects.toMatchObject({ problem: { status: 404, code: 'campagne.agent_hors_equipe' } });
  });

  it('un moment à venir, dans la période ; le lieu se choisit, sans rien à saisir (ADR-0305)', async () => {
    const refus = (p: Partial<PlanificationDeLEntretien>) =>
      campagne.planifierLEntretien(session('awa'), agents.moussa, { ...PRESENTIEL, ...p }).then(
        () => null,
        (e: { problem: { status: number; code: string; title: string; detail?: string } }) =>
          e.problem,
      );
    // Le refus se dit en une phrase (ADR-0306).
    const passe = await refus({ date: jour(-1) });
    expect(passe).toMatchObject({
      status: 422,
      code: 'campagne.entretien_passe',
      title: 'Choisissez un jour et une heure à venir.',
    });
    expect(passe?.detail).toBeUndefined();
    const apres = await refus({ date: jour(11) });
    expect(apres).toMatchObject({ status: 422, code: 'campagne.entretien_hors_periode' });
    expect(apres?.title).toMatch(/^L’entretien a lieu au plus tard le /);
    expect(apres?.detail).toBeUndefined();
    // Sans le choix du lieu, l'entretien ne se fixe pas ; un lieu écrit ne compte plus.
    const { mode: _, ...sansLieu } = PRESENTIEL;
    expect(planificationDeLEntretienSchema.safeParse(sansLieu).success).toBe(false);
    expect(planificationDeLEntretienSchema.parse({ ...PRESENTIEL, lieu: 'Bureau 204' })).toEqual(
      PRESENTIEL,
    );
    expect(await envoyer()).toEqual([]);
  });

  it('fixé : l’agent et le N+1 reçoivent le courriel, une fois, avec « Ajouter au calendrier »', async () => {
    const v = await campagne.planifierLEntretien(session('awa'), agents.moussa, PRESENTIEL);
    expect(v.entretien).toEqual({
      date: jour(2),
      heure: '10:00',
      duree: 60,
      mode: 'presentiel',
      lieu: null,
      lienTeams: null,
    });
    const envoyes = await envoyer();
    const quand = `${jourCourt(jour(2))} à 10 h`;
    expect(objets(envoyes)).toEqual([
      [adresse('moussa'), `Votre entretien d’évaluation, ${quand}`],
      [adresse('awa'), `Entretien d’évaluation de Moussa Sarr, ${quand}`],
    ]);
    const [aLAgent, auN1] = envoyes;
    expect(aLAgent!.text).toContain('Awa Diop a fixé votre entretien d’évaluation au');
    expect(aLAgent!.text).toContain('de 10 h à 11 h, en présentiel.');
    expect(auN1!.text).toContain('Moussa Sarr a reçu l’invitation.');
    // « Ajouter au calendrier » : l'entretien prérempli dans Outlook, en heure UTC.
    const lien = calendrier(aLAgent!)!;
    expect(`${lien.origin}${lien.pathname}`).toBe(
      'https://outlook.office.com/calendar/action/compose',
    );
    expect(Object.fromEntries(lien.searchParams)).toEqual({
      rru: 'addevent',
      startdt: `${jour(2)}T10:00:00Z`,
      enddt: `${jour(2)}T11:00:00Z`,
      subject: `Entretien d’évaluation ${ANNEE} avec Awa Diop`,
      body: `Entretien annuel d’évaluation ${ANNEE}, entre Moussa Sarr et Awa Diop (N+1). Fiche : ${PORTAIL}/evaluation-annuelle/auto-evaluation`,
      allday: 'false',
    });
    expect(calendrier(auN1!)!.searchParams.get('subject')).toBe(
      `Entretien d’évaluation ${ANNEE} de Moussa Sarr`,
    );
    expect(calendrier(auN1!)!.searchParams.get('body')).toContain(
      `${PORTAIL}/evaluation-annuelle/equipe/${agents.moussa}`,
    );
    // Plus de pièce jointe, ni de phrase sur elle, ni de lien à recopier.
    expect(aLAgent!.text).not.toContain('Relire mon auto-évaluation');
    expect(aLAgent!.text).not.toContain('jointe');
    expect(aLAgent!.html).toContain('Ajouter au calendrier');
    expect(aLAgent!.html).not.toContain('Le bouton ne fonctionne pas');

    // Le même entretien, envoyé à nouveau : rien ne change, rien ne part.
    await campagne.planifierLEntretien(session('awa'), agents.moussa, PRESENTIEL);
    expect(await envoyer()).toEqual([]);
    // L'agent le lit sur son accueil.
    expect((await campagne.accueil(session('moussa'))).monEntretien).toEqual(v.entretien);
  });

  it('déplacé : le nouveau courriel remplace l’ancien ; deux déplacements avant l’envoi, un seul part', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.moussa, {
      ...PRESENTIEL,
      heure: '14:30',
    });
    await campagne.planifierLEntretien(session('awa'), agents.moussa, {
      ...PRESENTIEL,
      heure: '15:00',
      duree: 90,
    });
    const envoyes = await envoyer();
    const quand = `${jourCourt(jour(2))} à 15 h`;
    expect(objets(envoyes)).toEqual([
      [adresse('moussa'), `Votre entretien d’évaluation est déplacé au ${quand}`],
      [adresse('awa'), `Entretien d’évaluation de Moussa Sarr déplacé au ${quand}`],
    ]);
    expect(envoyes[0]!.text).toContain('de 15 h à 16 h 30');
    expect(calendrier(envoyes[0]!)!.searchParams.get('startdt')).toBe(`${jour(2)}T15:00:00Z`);
    expect(calendrier(envoyes[0]!)!.searchParams.get('enddt')).toBe(`${jour(2)}T16:30:00Z`);
    expect(envoyes[0]!.text).toContain(
      'Si l’entretien est déjà dans votre calendrier, retirez l’ancien rendez-vous.',
    );
  });

  it('annulé : l’annulation part à qui avait reçu l’entretien ; une deuxième annulation est refusée', async () => {
    await campagne.annulerLEntretien(session('awa'), agents.moussa);
    const envoyes = await envoyer();
    expect(objets(envoyes)).toEqual([
      [
        adresse('moussa'),
        `Votre entretien d’évaluation du ${jourCourt(jour(2))} à 15 h est annulé`,
      ],
      [adresse('awa'), 'Entretien d’évaluation de Moussa Sarr annulé'],
    ]);
    // Rien à ajouter au calendrier : le bouton mène à la plateforme.
    expect(calendrier(envoyes[0]!)).toBeNull();
    expect(envoyes[0]!.text).toContain(`Voir sur la plateforme : ${PORTAIL}/evaluation-annuelle`);
    expect(envoyes[0]!.text).toContain('Si l’entretien est dans votre calendrier, retirez-le.');
    expect((await campagne.agentDeLEquipe(session('awa'), agents.moussa)).entretien).toBeNull();
    expect((await campagne.accueil(session('moussa'))).monEntretien).toBeNull();
    await expect(campagne.annulerLEntretien(session('awa'), agents.moussa)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.sans_entretien' },
    });
  });

  it('fixé à nouveau après une annulation : un nouvel entretien, pas un déplacement', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.moussa, PRESENTIEL);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => c.subject)).toEqual([
      `Votre entretien d’évaluation, ${jourCourt(jour(2))} à 10 h`,
      `Entretien d’évaluation de Moussa Sarr, ${jourCourt(jour(2))} à 10 h`,
    ]);
  });

  it('en réunion Teams, sans Microsoft 365 : le courriel part, sans lien Teams (ADR-0305)', async () => {
    const v = await campagne.planifierLEntretien(session('awa'), agents.ibou, {
      ...PRESENTIEL,
      mode: 'teams',
    });
    expect(v.entretien).toMatchObject({ mode: 'teams', lieu: null, lienTeams: null });
    const envoyes = await envoyer();
    expect(envoyes.map((c) => c.to)).toEqual([adresse('ibou'), adresse('awa')]);
    expect(envoyes[0]!.text).toContain('sur Microsoft Teams.');
    expect(calendrier(envoyes[0]!)!.searchParams.get('location')).toBe('Microsoft Teams');
    // L'agent le lit sur son accueil.
    expect((await campagne.accueil(session('ibou'))).monEntretien).toMatchObject({ mode: 'teams' });
    await campagne.annulerLEntretien(session('awa'), agents.ibou);
    expect((await envoyer()).map((c) => [c.to, c.subject.endsWith('annulé')])).toEqual([
      [adresse('ibou'), true],
      [adresse('awa'), true],
    ]);
  });

  it('fixé puis annulé avant tout envoi : rien ne part', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.ibou, PRESENTIEL);
    await campagne.annulerLEntretien(session('awa'), agents.ibou);
    expect(await envoyer()).toEqual([]);
  });

  it('un autre évaluateur : l’entretien à venir s’annule, l’annonce part à l’agent et à l’évaluateur d’avant (ADR-0310)', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.ibou, PRESENTIEL);
    await envoyer();
    // Le même évaluateur, choisi de nouveau : l'entretien reste.
    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, agents.awa);
    expect((await campagne.accueil(session('ibou'))).monEntretien).not.toBeNull();
    expect(await envoyer()).toEqual([]);

    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, agents.moussa);
    expect(objets(await envoyer())).toEqual([
      [adresse('ibou'), `Votre entretien d’évaluation du ${jourCourt(jour(2))} à 10 h est annulé`],
      [adresse('awa'), 'Entretien d’évaluation de Ibou Ndiaye annulé'],
    ]);
    expect((await campagne.accueil(session('ibou'))).monEntretien).toBeNull();
    // L'évaluateur choisi fixe le sien.
    expect((await campagne.agentDeLEquipe(session('moussa'), agents.ibou)).entretien).toBeNull();
    await campagne.choisirLEvaluateur(session('admin'), agents.ibou, null);
    expect(await envoyer()).toEqual([]);
  });

  it('la remise à zéro annule l’entretien ; son courriel qui attend ne part plus', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.ibou, PRESENTIEL);
    await campagne.remettreAZero(session('admin'), agents.ibou);
    expect(await envoyer()).toEqual([]);
    const { rows } = await raw(
      `SELECT e.annule_le IS NOT NULL AS annule FROM entretiens e
         JOIN fiches_entretien f ON f.id = e.fiche_id WHERE f.employee_id = $1`,
      [agents.ibou],
    );
    expect(rows).toEqual([{ annule: true }]);
  });

  it('l’évaluation transmise, l’entretien ne se change plus et quitte l’accueil de l’agent', async () => {
    await envoyer();
    await campagne.transmettreEvaluation(session('awa'), agents.moussa, {
      evaluation: {
        ...evaluationDuN1Vide(),
        competences: competencesB(),
        entretienConfirme: true,
        dateDeLEntretien: AUJOURD_HUI,
      },
      reservee: {
        comprehension: 'A',
        tenue: 'B',
        observations: 'Un agent fiable, à faire progresser sur les dossiers.',
      },
    });
    await expect(
      campagne.planifierLEntretien(session('awa'), agents.moussa, PRESENTIEL),
    ).rejects.toMatchObject({ problem: { status: 409, code: 'campagne.evaluation_transmise' } });
    expect((await campagne.accueil(session('moussa'))).monEntretien).toBeNull();
  });
});
