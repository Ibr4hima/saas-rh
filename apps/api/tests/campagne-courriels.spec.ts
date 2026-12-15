/**
 * Les courriels d'étape de la campagne (ADR-0299).
 *
 * Ce qui compte : à chaque étape, la personne qui doit agir ensuite reçoit
 * un courriel, une fois, à son adresse professionnelle, avec le lien de la
 * page où agir ; un courriel dont l'étape ne tient plus (une auto-évaluation
 * reprise, une fiche remise à zéro) ne part pas ; une personne sans adresse
 * professionnelle ne reçoit rien, et l'étape passe quand même.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  dateEnLettres,
  evaluationDuN1Vide,
  type AutoEvaluation,
  type ReponsesAuDirecteur,
  type EcritureDeLEvaluation,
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

type Nom = 'dg' | 'awa' | 'moussa' | 'fatou';
const NOMS: Nom[] = ['dg', 'awa', 'moussa', 'fatou'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const ADRESSES: Record<Nom, string> = {
  dg: 'cheikh.mbaye@camp.test',
  awa: 'awa.diop@camp.test',
  moussa: 'moussa.sarr@camp.test',
  fatou: 'fatou.sall@camp.test',
};
const ADMIN = randomUUID();

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;

/** Un transport qui garde ce qu'on lui confie. */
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

/** Les courriels de l'organisation, dans l'ordre de leur mise en file. */
async function enFile(): Promise<
  { kind: string; recipient: string; subject: string; status: string }[]
> {
  const { rows } = await raw(
    `SELECT kind, recipient, subject, status FROM outbound_emails
      WHERE tenant_id = $1 ORDER BY created_at, id`,
    [tenantId],
  );
  return rows;
}

/** Envoie ce qui attend et rend ce qui est parti. */
async function envoyer(): Promise<Courriel[]> {
  transport.envoyes = [];
  await expediteur.envoyerCeQuiAttend();
  return transport.envoyes;
}

const competencesB = () =>
  Object.fromEntries(
    competencesDe(false).map((c) => [c.cle, 'B']),
  ) as AutoEvaluation['competences'];

/** Une auto-évaluation complète, pour un agent sans objectifs ni équipe. */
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

/** L'évaluation complète du N+1, envoyée aussi au N+2. */
const EVALUATION: EcritureDeLEvaluation & { envoyerAuN2: boolean } = {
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
  envoyerAuN2: true,
};

async function agent(qui: Nom, prenom: string, nom: string, n1: Nom | null, unite: string) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `camp-courriels-${qui}-${comptes[qui]}@test.local`, prenom, nom],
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
      `CC-${qui.toUpperCase()}`,
      n1 ? agents[n1] : null,
      ADRESSES[qui],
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
    `campagne-courriels-${tenantId.slice(0, 8)}`,
  ]);
  const generale = randomUUID();
  const service = randomUUID();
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
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.dg, generale]);
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `camp-courriels-admin-${ADMIN}@test.local`],
  );
  // L'auto-évaluation ouverte encore trois jours, l'évaluation dix.
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
});

beforeEach(() => {
  transport = new TransportDeTest();
  // Sans logo : le test ne dépend pas du site qui tourne à côté.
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

// Chaque expéditeur s'arrête avec son test : son envoi différé (`bientot`)
// partirait sinon pendant le suivant.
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

describe('les courriels d’étape (ADR-0299)', () => {
  it('l’auto-évaluation transmise : le N+1 est prévenu, avec le lien de la fiche', async () => {
    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    const [c, ...autres] = await envoyer();
    expect(autres).toEqual([]);
    expect(c).toMatchObject({
      to: ADRESSES.awa,
      subject: 'Moussa Sarr vous a transmis son auto-évaluation',
    });
    expect(c!.text).toContain('Bonjour Awa,');
    expect(c!.text).toContain(
      `Consulter l’auto-évaluation : ${PORTAIL}/evaluation-annuelle/equipe/${agents.moussa}`,
    );
    expect(c!.html).toContain(`Évaluation annuelle ${ANNEE}`);
    // Rien de l'auto-évaluation elle-même.
    expect(c!.text).not.toContain('Une année bien remplie');
    expect(await envoyer()).toEqual([]);
  });

  it('reprise avant le départ, rien ne part ; transmise à nouveau, un seul courriel le dit', async () => {
    await campagne.reprendreMonAuto(session('moussa'));
    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    // Reprise encore, avant l'envoi : le courriel n'a plus lieu d'être.
    await campagne.reprendreMonAuto(session('moussa'));
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).at(-1)).toMatchObject({ kind: 'auto_transmise', status: 'cancelled' });

    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => [c.to, c.subject])).toEqual([
      [ADRESSES.awa, 'Moussa Sarr vous a transmis à nouveau son auto-évaluation'],
    ]);
    expect(envoyes[0]!.text).toContain(
      'Moussa Sarr a modifié son auto-évaluation et vous l’a transmise à nouveau.',
    );
  });

  it('l’évaluation transmise : l’agent la valide, le N+2 la commente', async () => {
    await campagne.transmettreEvaluation(session('awa'), agents.moussa, EVALUATION);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => [c.to, c.subject])).toEqual([
      [ADRESSES.moussa, 'Votre évaluation est à valider'],
      [ADRESSES.dg, 'Fiche d’évaluation de Moussa Sarr à commenter'],
    ]);
    const [aLAgent, auN2] = envoyes;
    expect(aLAgent!.text).toContain(
      'Awa Diop vous a transmis votre évaluation. Prenez-en connaissance, puis validez-la.',
    );
    expect(aLAgent!.text).toContain(
      `Voir mon évaluation : ${PORTAIL}/evaluation-annuelle/mon-evaluation`,
    );
    expect(aLAgent!.text).toContain(`Vous pouvez la valider jusqu’au ${dateEnLettres(jour(10))}.`);
    expect(auN2!.text).toContain('Bonjour Cheikh,');
    expect(auN2!.text).toContain(
      'Awa Diop vous a transmis la fiche d’évaluation de Moussa Sarr pour commentaire.',
    );
    expect(auN2!.text).toContain(
      `Voir la fiche : ${PORTAIL}/evaluation-annuelle/n2/${agents.moussa}`,
    );
  });

  it('les commentaires du N+2, puis la validation : le N+1 apprend chacune, et quand la fiche peut partir', async () => {
    await campagne.transmettreCommentaires(session('dg'), agents.moussa, 'Un bon travail.');
    const [commentaires] = await envoyer();
    expect(commentaires).toMatchObject({
      to: ADRESSES.awa,
      subject: 'Commentaires de Cheikh Mbaye sur la fiche de Moussa Sarr',
    });
    expect(commentaires!.text).toContain(
      'Cheikh Mbaye a transmis ses commentaires sur la fiche d’évaluation de Moussa Sarr. Vous pourrez transmettre la fiche à la DCH une fois l’évaluation validée par l’agent.',
    );

    await campagne.validerMonEvaluation(session('moussa'), {
      aDesCommentaires: false,
      commentaires: '',
    });
    const [validee] = await envoyer();
    expect(validee).toMatchObject({
      to: ADRESSES.awa,
      subject: 'Moussa Sarr a validé son évaluation',
    });
    expect(validee!.text).toContain(
      'Moussa Sarr a validé son évaluation. Vous pouvez maintenant transmettre la fiche à la DCH.',
    );
    expect(validee!.text).toContain(
      `Voir la fiche : ${PORTAIL}/evaluation-annuelle/equipe/${agents.moussa}`,
    );
  });

  it('une fiche remise à zéro avant le départ : rien ne part', async () => {
    await campagne.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
    await campagne.remettreAZero(session('admin'), agents.fatou);
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).at(-1)).toMatchObject({
      kind: 'auto_transmise',
      recipient: ADRESSES.awa,
      status: 'cancelled',
    });
  });

  it('sans adresse professionnelle, personne n’est prévenu, et l’étape passe', async () => {
    await raw(`UPDATE employees SET work_email = NULL WHERE id = $1`, [agents.awa]);
    try {
      const avant = (await enFile()).length;
      const v = await campagne.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
      expect(v.etat).toBe('transmise');
      expect(await enFile()).toHaveLength(avant);
    } finally {
      await raw(`UPDATE employees SET work_email = $1 WHERE id = $2`, [ADRESSES.awa, agents.awa]);
    }
  });

  it('sans serveur de courrier, rien ne se met en file', async () => {
    const sansCourriel = new CampagneService(db);
    await campagne.remettreAZero(session('admin'), agents.fatou);
    const avant = (await enFile()).length;
    await sansCourriel.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
    expect(await enFile()).toHaveLength(avant);
  });

  it('l’annonce d’un entretien restée en file ne part pas : l’entretien ne se fixe plus sur la plateforme (ADR-0348)', async () => {
    // Telle que l'ADR-0301 la mettait en file, avant le retrait.
    const annonce = {
      nom: 'entretien_fixe',
      pour: 'agent',
      prenom: 'Moussa',
      organisation: 'APIX',
      annee: ANNEE,
      agent: 'Moussa Sarr',
      agentId: agents.moussa,
      agentPrevenu: true,
      n1: 'Awa Diop',
      debut: `${jour(2)}T10:00:00.000Z`,
      duree: 60,
      mode: 'presentiel',
      lieu: null,
    };
    for (const kind of ['entretien_fixe', 'entretien_deplace', 'entretien_annule']) {
      const id = randomUUID();
      await raw(
        `INSERT INTO outbound_emails (id, tenant_id, kind, subject_id, recipient, subject, body_encrypted)
         VALUES ($1,$2,$3,$4,$5,'Votre entretien d’évaluation',$6)`,
        [
          id,
          tenantId,
          kind,
          randomUUID(),
          ADRESSES.moussa,
          enc.chiffrerTexte(
            JSON.stringify({ ...annonce, nom: kind }),
            `${tenantId}:outbound_emails:${id}:body`,
          ),
        ],
      );
    }
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).slice(-3)).toEqual(
      ['entretien_fixe', 'entretien_deplace', 'entretien_annule'].map((kind) =>
        expect.objectContaining({ kind, status: 'cancelled' }),
      ),
    );
  });
});
