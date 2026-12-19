/**
 * Les courriels d'étape de la campagne (ADR-0299), et leur double dans la
 * cloche (ADR-0373).
 *
 * Ce qui compte : à chaque étape, la personne qui doit agir ensuite reçoit
 * un courriel, une fois, à son adresse professionnelle, avec l'adresse du
 * site en toutes lettres, sans lien (ADR-0410) ; un courriel dont l'étape ne
 * tient plus (une auto-évaluation
 * reprise, une fiche remise à zéro) ne part pas ; une personne sans adresse
 * professionnelle ne reçoit pas de courriel, et l'étape passe quand même.
 * Dans sa cloche, la même annonce : l'objet du courriel, la page où agir,
 * sans second courriel. La fiche transmise à la DCH s'annonce dans la seule
 * cloche de qui la dirige.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  dateEnLettres,
  evaluationDuN1Vide,
  parcoursDeLaFiche,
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
import { annoncerALaDCH } from '../src/modules/campagne/courriels';
import { ExpediteurCourriels } from '../src/modules/courriels/expediteur';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { notifier } from '../src/modules/notifications/notifier';
import type { Courriel, Transport } from '../src/modules/courriels/transports';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const AUJOURD_HUI = jour(0);
const ANNEE = Number(AUJOURD_HUI.slice(0, 4));
const PORTAIL = 'http://localhost:3002';
/** L'adresse du site telle que les courriels l'écrivent : sans « http:// » (ADR-0410). */
const SUR_LA_PLATEFORME = 'Rendez-vous sur la plateforme : localhost:3002';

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

/**
 * La cloche d'un compte en campagne, la plus récente d'abord, telle que la
 * coque de la campagne la montre (ADR-0373).
 */
async function cloche(qui: Nom): Promise<{ type: string; title: string; link: string | null }[]> {
  const page = await new NotificationsService(db).list(
    { ...session(qui), campagne: ANNEE } as SessionUser,
    'inbox',
  );
  return page.items.map(({ type, title, link }) => ({ type, title, link }));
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
  competencesADevelopper: 'La conduite de projet',
  contraintes: 'Des archives à reprendre.',
  competences: competencesB(),
};

/** L'évaluation complète du N+1, que le N+2 recevra une fois validée (ADR-0417). */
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
  it('l’auto-évaluation transmise : le N+1 est prévenu, l’adresse du site en toutes lettres', async () => {
    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    const [c, ...autres] = await envoyer();
    expect(autres).toEqual([]);
    expect(c).toMatchObject({
      to: ADRESSES.awa,
      subject: 'Moussa SARR vous a transmis son auto-évaluation',
    });
    expect(c!.text).toContain('Bonjour Awa,');
    expect(c!.text).toContain(SUR_LA_PLATEFORME);
    // Ni lien ni image : le service d'envoi n'a rien à réécrire (ADR-0410).
    expect(c!.text).not.toContain('http');
    expect(c!.html).not.toContain('href=');
    expect(c!.html).not.toContain('<img');
    expect(c!.html).toContain('>localhost:3002</span>');
    expect(c!.html).toContain(`Évaluation annuelle ${ANNEE}`);
    // Rien de l'auto-évaluation elle-même.
    expect(c!.text).not.toContain('Une année bien remplie');
    // Son double dans la cloche : l'objet pour titre, la page où agir pour
    // lien (ADR-0373) ; et pas de second courriel.
    expect(await cloche('awa')).toEqual([
      {
        type: 'campagne.auto_transmise',
        title: 'Moussa SARR vous a transmis son auto-évaluation',
        link: `/evaluation-annuelle/equipe/${agents.moussa}`,
      },
    ]);
    expect(await envoyer()).toEqual([]);
  });

  it('reprise avant le départ, rien ne part ; transmise à nouveau, un seul courriel le dit', async () => {
    await campagne.reprendreMonAuto(session('moussa'));
    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    // Reprise encore, avant l'envoi : le courriel n'a plus lieu d'être.
    await campagne.reprendreMonAuto(session('moussa'));
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).at(-1)).toMatchObject({ kind: 'auto_transmise', status: 'cancelled' });
    // L'auto-évaluation reprise n'est plus chez le N+1 : son annonce non plus.
    expect(await cloche('awa')).toEqual([]);

    await campagne.transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => [c.to, c.subject])).toEqual([
      [ADRESSES.awa, 'Moussa SARR vous a transmis à nouveau son auto-évaluation'],
    ]);
    expect(envoyes[0]!.text).toContain(
      'Moussa SARR a modifié son auto-évaluation et vous l’a transmise à nouveau.',
    );
    expect((await cloche('awa')).map((n) => n.title)).toEqual([
      'Moussa SARR vous a transmis à nouveau son auto-évaluation',
    ]);
  });

  it('l’évaluation transmise pour signature : l’agent la valide ; le N+2 attend la fiche validée (ADR-0417)', async () => {
    await campagne.transmettreEvaluation(session('awa'), agents.moussa, EVALUATION);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => [c.to, c.subject])).toEqual([
      [ADRESSES.moussa, 'Votre évaluation est à valider'],
    ]);
    const [aLAgent] = envoyes;
    expect(aLAgent!.text).toContain(
      'Awa DIOP vous a transmis votre évaluation. Prenez-en connaissance, puis validez-la.',
    );
    expect(aLAgent!.text).toContain(SUR_LA_PLATEFORME);
    expect(aLAgent!.text).toContain(`Vous pouvez la valider jusqu’au ${dateEnLettres(jour(10))}.`);
    expect(await cloche('moussa')).toEqual([
      {
        type: 'campagne.evaluation_a_valider',
        title: 'Votre évaluation est à valider',
        // À la question des commentaires, comme « Valider mon évaluation » (ADR-0447).
        link: '/evaluation-annuelle/mon-evaluation#commentaires',
      },
    ]);
    expect(await cloche('dg')).toEqual([]);
  });

  it('l’annonce d’avant mène aussi à la question des commentaires (migration 0174, ADR-0447)', async () => {
    // Écrite avant, elle menait en haut de la page.
    await raw(
      `UPDATE notifications SET link = '/evaluation-annuelle/mon-evaluation'
        WHERE tenant_id = $1 AND type = 'campagne.evaluation_a_valider'`,
      [tenantId],
    );
    await raw(
      readFileSync(join(__dirname, '../src/db/sql/0174_cloche_vers_les_commentaires.sql'), 'utf8'),
    );
    expect((await cloche('moussa')).map((n) => n.link)).toEqual([
      '/evaluation-annuelle/mon-evaluation#commentaires',
    ]);
  });

  it('validée de l’agent, la fiche signée du N+1 arrive chez le N+2, qui la transmet à la DCH ; le N+1 apprend chaque étape (ADR-0422)', async () => {
    await campagne.validerMonEvaluation(session('moussa'), {
      aDesCommentaires: false,
      commentaires: '',
    });
    // Signée du N+1 à la transmission, la fiche part aussitôt au N+2 : le N+1
    // l'apprend avec la validation de l'agent.
    const envoyes = await envoyer();
    expect(envoyes.map((c) => c.to).sort()).toEqual([ADRESSES.awa, ADRESSES.dg].sort());
    const validee = envoyes.find((c) => c.to === ADRESSES.awa);
    expect(validee).toMatchObject({ subject: 'Moussa SARR a validé son évaluation' });
    expect(validee!.text).toContain(
      'Moussa SARR a validé son évaluation. La fiche est partie au N+2 pour ses commentaires.',
    );
    expect(validee!.text).toContain(SUR_LA_PLATEFORME);

    const auN2 = envoyes.find((c) => c.to === ADRESSES.dg);
    expect(auN2).toMatchObject({
      subject: 'Fiche d’évaluation de Moussa SARR à commenter',
    });
    expect(auN2!.text).toContain('Bonjour Cheikh,');
    expect(auN2!.text).toContain(
      'Awa DIOP vous a transmis la fiche d’évaluation de Moussa SARR, validée par l’agent et par le N+1. Ajoutez vos commentaires si vous le souhaitez, puis transmettez-la à la DCH.',
    );
    expect(await cloche('dg')).toEqual([
      {
        type: 'campagne.fiche_au_n2',
        title: 'Fiche d’évaluation de Moussa SARR à commenter',
        link: `/evaluation-annuelle/n2/${agents.moussa}`,
      },
    ]);

    await campagne.transmettreCommentaires(session('dg'), agents.moussa, 'Un bon travail.');
    const [transmise] = await envoyer();
    expect(transmise).toMatchObject({
      to: ADRESSES.awa,
      subject: 'Cheikh MBAYE a transmis la fiche de Moussa SARR à la DCH',
    });
    expect(transmise!.text).toContain(
      'Cheikh MBAYE a transmis la fiche d’évaluation de Moussa SARR à la DCH, avec ses commentaires. Sa version finale se consulte sur la plateforme.',
    );
    expect((await cloche('awa')).slice(0, 2)).toEqual([
      {
        type: 'campagne.commentaires_du_n2',
        title: 'Cheikh MBAYE a transmis la fiche de Moussa SARR à la DCH',
        link: `/evaluation-annuelle/equipe/${agents.moussa}`,
      },
      {
        type: 'campagne.evaluation_validee',
        title: 'Moussa SARR a validé son évaluation',
        link: `/evaluation-annuelle/equipe/${agents.moussa}`,
      },
    ]);
    // La fiche partie, elle ne se commente plus : son annonce quitte la cloche du N+2.
    expect(await cloche('dg')).toEqual([]);
  });

  it('une fiche remise à zéro avant le départ : rien ne part, et son annonce quitte la cloche', async () => {
    await campagne.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
    expect((await cloche('awa'))[0]!.title).toBe('Fatou SALL vous a transmis son auto-évaluation');
    await campagne.remettreAZero(session('admin'), agents.fatou);
    expect((await cloche('awa')).map((n) => n.title)).not.toContain(
      'Fatou SALL vous a transmis son auto-évaluation',
    );
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).at(-1)).toMatchObject({
      kind: 'auto_transmise',
      recipient: ADRESSES.awa,
      status: 'cancelled',
    });
  });

  it('sans adresse professionnelle, pas de courriel, la cloche seule, et l’étape passe', async () => {
    await raw(`UPDATE employees SET work_email = NULL WHERE id = $1`, [agents.awa]);
    try {
      const avant = (await enFile()).length;
      const v = await campagne.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
      expect(v.etat).toBe('transmise');
      expect(await enFile()).toHaveLength(avant);
      expect((await cloche('awa'))[0]!.title).toBe(
        'Fatou SALL vous a transmis son auto-évaluation',
      );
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
    // La cloche ne dépend pas du serveur de courrier (ADR-0373).
    expect((await cloche('awa'))[0]!.title).toBe('Fatou SALL vous a transmis son auto-évaluation');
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

/** La direction générale tient lieu de DCH : la personne qui la dirige reçoit l'annonce. */
async function dchALaDG<T>(faire: () => Promise<T>): Promise<T> {
  await raw(
    `UPDATE org_units SET direction_du_personnel = true WHERE tenant_id = $1 AND short_name = 'DG'`,
    [tenantId],
  );
  await raw(
    `INSERT INTO user_tenant_memberships (id, tenant_id, user_id, role) VALUES ($1,$2,$3,'employee')
     ON CONFLICT DO NOTHING`,
    [randomUUID(), tenantId, comptes.dg],
  );
  try {
    return await faire();
  } finally {
    await raw(
      `UPDATE org_units SET direction_du_personnel = false WHERE tenant_id = $1 AND short_name = 'DG'`,
      [tenantId],
    );
  }
}

describe('la cloche de la campagne (ADR-0373)', () => {
  it('la fiche transmise à la DCH : qui la dirige l’apprend dans sa cloche, le N+2 a sa copie finale, sans courriel (ADR-0417)', async () => {
    await dchALaDG(async () => {
      // La fiche de Moussa Sarr, de retour chez le N+2, qui ne l'a pas encore
      // transmise : le N+1 la reprend, et elle part à la DCH.
      await raw(
        `UPDATE fiches_entretien SET commentaires_n2_transmis_le = NULL, transmise_dch_le = NULL,
                transmise_dch_par = NULL, identite_figee = NULL
          WHERE employee_id = $1 AND annee = $2`,
        [agents.moussa, ANNEE],
      );
      const avant = (await enFile()).length;
      await campagne.reprendreAuN2(session('awa'), agents.moussa);
      expect(await enFile()).toHaveLength(avant);
      const dg = await cloche('dg');
      expect(dg).toContainEqual({
        type: 'campagne.transmise_dch',
        title: 'L’évaluation de Moussa SARR a été transmise à la DCH',
        link: `/evaluation-annuelle/dch/${agents.moussa}`,
      });
      expect(dg).toContainEqual({
        type: 'campagne.copie_finale',
        title: 'Copie finale de la fiche d’évaluation de Moussa SARR',
        link: `/evaluation-annuelle/n2/${agents.moussa}`,
      });
      expect(await envoyer()).toEqual([]);
    });
  });

  it('pas d’annonce à qui dirige la DCH pour une fiche transmise de sa propre main', async () => {
    await dchALaDG(async () => {
      const { rows } = await raw(
        `SELECT id FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
        [agents.moussa, ANNEE],
      );
      const avant = (await cloche('dg')).length;
      await db.withTenant({ tenantId, userId: comptes.dg }, (tx) =>
        annoncerALaDCH(tx, tenantId, rows[0].id, comptes.dg),
      );
      expect(await cloche('dg')).toHaveLength(avant);
    });
  });

  it('en campagne, la cloche ne montre que la campagne ; hors campagne, tout', async () => {
    await db.withTenant({ tenantId, userId: comptes.moussa }, (tx) =>
      notifier(tx, tenantId, comptes.moussa, {
        type: 'conge_approuve',
        sujet: 'conges',
        title: 'Votre congé est approuvé',
        link: '/moi/conges',
      }),
    );
    const boite = new NotificationsService(db);
    const enCampagne = { ...session('moussa'), campagne: ANNEE } as SessionUser;
    const horsCampagne = { ...session('moussa'), campagne: null } as SessionUser;
    expect((await cloche('moussa')).map((n) => n.title)).not.toContain('Votre congé est approuvé');
    expect((await boite.list(horsCampagne, 'inbox')).items.map((n) => n.title)).toEqual(
      expect.arrayContaining(['Votre congé est approuvé', 'Votre évaluation est à valider']),
    );
    // « Tout marquer comme lu », dans la cloche de la campagne, ne touche qu'à elle.
    await boite.markAllRead(enCampagne);
    const tout = (await boite.list(horsCampagne, 'inbox')).items;
    expect(tout.find((n) => n.title === 'Votre congé est approuvé')?.readAt).toBeNull();
    expect(tout.find((n) => n.title === 'Votre évaluation est à valider')?.readAt).not.toBeNull();
  });

  it('le récapitulatif de 16 h resté en file ne part pas : il n’existe plus', async () => {
    const id = randomUUID();
    await raw(
      `INSERT INTO outbound_emails (id, tenant_id, kind, subject_id, recipient, subject, body_encrypted)
       VALUES ($1,$2,'recapitulatif_dch',$3,$4,'1 fiche d’évaluation transmise aujourd’hui',$5)`,
      [
        id,
        tenantId,
        randomUUID(),
        ADRESSES.dg,
        enc.chiffrerTexte(
          JSON.stringify({ nom: 'recapitulatif_dch', prenom: 'Cheikh', organisation: 'APIX' }),
          `${tenantId}:outbound_emails:${id}:body`,
        ),
      ],
    );
    expect(await envoyer()).toEqual([]);
    expect((await enFile()).at(-1)).toMatchObject({
      kind: 'recapitulatif_dch',
      status: 'cancelled',
    });
  });
});

describe('« Transmettre au N+2 », après une transmission sans lui (ADR-0448)', () => {
  /** La fiche de Fatou Sall, transmise pour signature sans envoi au N+2. */
  async function transmiseSansLeN2() {
    await campagne.remettreAZero(session('admin'), agents.fatou);
    await campagne.transmettreMonAuto(session('fatou'), AUTO, DIRECTEUR);
    await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.evaluation_non_transmise' },
    });
    const v = await campagne.transmettreEvaluation(session('awa'), agents.fatou, {
      ...EVALUATION,
      envoyerAuN2: false,
    });
    expect([v.n2ApresSignature, v.dch]).toEqual([false, 'en_attente']);
    await envoyer();
  }

  /** Les annonces de la cloche du N+2 qui portent sur la fiche de Fatou Sall. */
  const deFatou = async () =>
    (await cloche('dg')).filter((n) => n.link?.endsWith(agents.fatou)).map((n) => n.type);

  it('avant la validation de l’agent : la fiche partira au N+2 quand l’agent l’aura validée', async () => {
    await transmiseSansLeN2();
    const v = await campagne.envoyerAuN2(session('awa'), agents.fatou);
    expect([v.n2ApresSignature, v.envoyeeAuN2Le, v.etatDesCommentaires, v.dch]).toEqual([
      true,
      null,
      'en_attente',
      'en_attente',
    ]);
    expect(v.n2).toMatchObject({ prenom: 'Cheikh', nom: 'MBAYE' });
    // Rien n'arrive au N+2 avant la validation de l'agent (ADR-0417).
    expect(await envoyer()).toEqual([]);
    expect(await deFatou()).toEqual([]);
    // Décidé, l'envoi ne se redemande pas.
    await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.envoi_au_n2_decide' },
    });

    await campagne.validerMonEvaluation(session('fatou'), {
      aDesCommentaires: false,
      commentaires: '',
    });
    const envoyes = await envoyer();
    expect(envoyes.find((c) => c.to === ADRESSES.awa)!.text).toContain(
      'Fatou SALL a validé son évaluation. La fiche est partie au N+2 pour ses commentaires.',
    );
    expect(envoyes.find((c) => c.to === ADRESSES.dg)).toMatchObject({
      subject: 'Fiche d’évaluation de Fatou SALL à commenter',
    });
    expect(await deFatou()).toEqual(['campagne.fiche_au_n2']);
    const arrivee = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
    expect([arrivee.envoyeeAuN2Le, arrivee.etatDesCommentaires, arrivee.dch]).toEqual([
      AUJOURD_HUI,
      'a_commenter',
      'en_attente',
    ]);
  });

  it('déjà partie à la DCH : elle en revient et arrive aussitôt chez le N+2, qui la transmet à son tour', async () => {
    await dchALaDG(async () => {
      await transmiseSansLeN2();
      await campagne.validerMonEvaluation(session('fatou'), {
        aDesCommentaires: false,
        commentaires: '',
      });
      const partie = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
      expect([partie.dch, partie.transmiseALaDCHLe, partie.n2ApresSignature]).toEqual([
        'transmise',
        AUJOURD_HUI,
        false,
      ]);
      expect((await deFatou()).sort()).toEqual(['campagne.copie_finale', 'campagne.transmise_dch']);
      await envoyer();

      const v = await campagne.envoyerAuN2(session('awa'), agents.fatou);
      expect([
        v.n2ApresSignature,
        v.envoyeeAuN2Le,
        v.etatDesCommentaires,
        v.dch,
        v.transmiseALaDCHLe,
      ]).toEqual([true, AUJOURD_HUI, 'a_commenter', 'en_attente', null]);
      // Le N+2 l'apprend comme à l'arrivée ; ce qui annonçait son départ à la
      // DCH quitte les cloches.
      const [auN2, ...autres] = await envoyer();
      expect(autres).toEqual([]);
      expect(auN2).toMatchObject({
        to: ADRESSES.dg,
        subject: 'Fiche d’évaluation de Fatou SALL à commenter',
      });
      expect(await deFatou()).toEqual(['campagne.fiche_au_n2']);
      // Chez le N+2 : à commenter, plus parmi les copies finales.
      const { aCommenter, copiesFinales } = await campagne.accueil(session('dg'));
      expect(aCommenter.map((a) => a.employeeId)).toContain(agents.fatou);
      expect(copiesFinales.map((a) => a.employeeId)).not.toContain(agents.fatou);
      // Le suivi de la DCH la dit chez le N+2.
      const dch = { ...session('awa'), capacites: ['pilotage'] } as SessionUser;
      const ligne = (await campagne.suiviDeLaDCH(dch)).fiches.find(
        (f) => f.employeeId === agents.fatou,
      )!;
      expect(parcoursDeLaFiche(ligne.parcours).statut).toBe('chez_le_n2');

      // Le N+2 la transmet : elle revient à la DCH, avec ses commentaires.
      await campagne.transmettreCommentaires(session('dg'), agents.fatou, 'Une année solide.');
      const fin = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
      expect([fin.dch, fin.transmiseALaDCHLe, fin.commentairesDuN2?.texte]).toEqual([
        'transmise',
        AUJOURD_HUI,
        'Une année solide.',
      ]);
      await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.envoi_au_n2_decide' },
      });
    });
  });

  it('seul le N+1 de l’agent l’envoie, et jamais sans N+2', async () => {
    await transmiseSansLeN2();
    await expect(campagne.envoyerAuN2(session('dg'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 404, code: 'campagne.agent_hors_equipe' },
    });
    // Sans N+1 au-dessus de Awa Diop, Fatou Sall n'a pas de N+2.
    await raw(`UPDATE employees SET manager_employee_id = NULL WHERE id = $1`, [agents.awa]);
    try {
      await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.sans_n2' },
      });
    } finally {
      await raw(`UPDATE employees SET manager_employee_id = $1 WHERE id = $2`, [
        agents.dg,
        agents.awa,
      ]);
    }
    const v = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
    expect([v.n2ApresSignature, v.dch]).toEqual([false, 'en_attente']);
  });

  it('partie à la DCH sans partie réservée validée, avant l’ADR-0417, la fiche y reste', async () => {
    await transmiseSansLeN2();
    await campagne.validerMonEvaluation(session('fatou'), {
      aDesCommentaires: false,
      commentaires: '',
    });
    await raw(
      `UPDATE fiches_entretien SET reservee_validee_le = NULL
        WHERE employee_id = $1 AND annee = $2`,
      [agents.fatou, ANNEE],
    );
    await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
      problem: { status: 409, code: 'campagne.fiche_transmise' },
    });
    const v = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
    expect([v.dch, v.transmiseALaDCHLe, v.n2ApresSignature]).toEqual([
      'transmise',
      AUJOURD_HUI,
      false,
    ]);
  });

  it('partie à la DCH, la fiche n’en revient pas pour un autre évaluateur', async () => {
    await transmiseSansLeN2();
    await campagne.validerMonEvaluation(session('fatou'), {
      aDesCommentaires: false,
      commentaires: '',
    });
    // L'agent passe à un autre évaluateur après le départ de sa fiche : elle
    // reste à Awa Diop, qui l'a transmise (ADR-0289), mais ne revient pas.
    const { rows } = await raw(
      `SELECT evaluateur_employee_id AS evaluateur FROM fiches_entretien
        WHERE employee_id = $1 AND annee = $2`,
      [agents.fatou, ANNEE],
    );
    const evaluateur = (rows[0] as { evaluateur: string | null }).evaluateur;
    await raw(
      `UPDATE fiches_entretien SET evaluateur_employee_id = $1 WHERE employee_id = $2 AND annee = $3`,
      [agents.dg, agents.fatou, ANNEE],
    );
    try {
      await expect(campagne.envoyerAuN2(session('awa'), agents.fatou)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.evaluateur_change' },
      });
    } finally {
      await raw(
        `UPDATE fiches_entretien SET evaluateur_employee_id = $1 WHERE employee_id = $2 AND annee = $3`,
        [evaluateur, agents.fatou, ANNEE],
      );
    }
    const v = await campagne.agentDeLEquipe(session('awa'), agents.fatou);
    expect([v.dch, v.n2ApresSignature]).toEqual(['transmise', false]);
  });
});
