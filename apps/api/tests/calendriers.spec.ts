/**
 * L'entretien dans le calendrier Microsoft 365 du N+1 (ADR-0302).
 *
 * Ce qui compte : les calendriers branchés, l'entretien fixé se crée dans
 * le calendrier du N+1, l'agent invité, sans invitation par courriel ; un
 * déplacement met la réunion à jour, un passage de Teams au présentiel la
 * recrée, une annulation l'annule ; le lien Teams se lit chez le N+1 et
 * chez l'agent ; si Microsoft 365 refuse, l'invitation part par courriel,
 * la page du N+1 le dit, et l'entretien continue par courriel jusqu'à son
 * annulation ; un entretien resté à faire se rattrape. Le client Graph
 * appelle les bonnes adresses, avec un seul jeton.
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  autoEvaluationVide,
  CLES_DE_L_EVALUATION_DU_DIRECTEUR,
  competencesDe,
  type AutoEvaluation,
  type ReponsesAuDirecteur,
  type PlanificationDeLEntretien,
  type SessionUser,
} from '@teranga/contracts';
import { EncryptionService } from '../src/common/encryption.service';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CalendriersDesEntretiens } from '../src/modules/calendriers/entretiens';
import { CalendriersGraph, type Calendriers, type Reunion } from '../src/modules/calendriers/graph';
import { CampagneService } from '../src/modules/campagne/campagne.service';
import { ExpediteurCourriels } from '../src/modules/courriels/expediteur';
import type { Courriel, Transport } from '../src/modules/courriels/transports';

const env = loadEnv();
const tenantId = randomUUID();
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const ANNEE = Number(jour(0).slice(0, 4));
const PORTAIL = 'http://localhost:3002';

type Nom = 'dg' | 'awa' | 'moussa';
const NOMS: Nom[] = ['dg', 'awa', 'moussa'];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const adresse = (qui: Nom) => `${qui}@calendrier.test`;
const session = (qui: Nom) => ({ userId: comptes[qui], tenantId, role: 'employee' }) as SessionUser;

class TransportDeTest implements Transport {
  readonly nom = 'test';
  envoyes: Courriel[] = [];
  async envoyer(c: Courriel): Promise<void> {
    this.envoyes.push(c);
  }
}

/** Les réunions créées, numérotées d'un test à l'autre comme dans un vrai calendrier. */
let reunionsCreees = 0;

/** Un calendrier qui note ce qu'on lui demande, ou refuse quand on le lui dit. */
class CalendrierDeTest implements Calendriers {
  appels: { quoi: string; organisateur: string; id?: string; reunion?: Reunion }[] = [];
  panne: string | null = null;
  async creer(organisateur: string, reunion: Reunion) {
    if (this.panne) throw new Error(this.panne);
    this.appels.push({ quoi: 'creer', organisateur, reunion });
    reunionsCreees += 1;
    return {
      id: `evenement-${reunionsCreees}`,
      lienTeams: reunion.teams ? `https://teams.example/reunion-${reunionsCreees}` : null,
    };
  }
  async modifier(organisateur: string, id: string, reunion: Reunion) {
    if (this.panne) throw new Error(this.panne);
    this.appels.push({ quoi: 'modifier', organisateur, id, reunion });
    return { lienTeams: null };
  }
  async annuler(organisateur: string, id: string) {
    if (this.panne) throw new Error(this.panne);
    this.appels.push({ quoi: 'annuler', organisateur, id });
  }
}

let ownerPool: Pool;
let db: TenantDb;
let transport: TransportDeTest;
let expediteur: ExpediteurCourriels;
let calendrier: CalendrierDeTest;
let calendriers: CalendriersDesEntretiens;
let campagne: CampagneService;
const enc = new EncryptionService();
const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function envoyer(): Promise<Courriel[]> {
  transport.envoyes = [];
  await expediteur.envoyerCeQuiAttend();
  return transport.envoyes;
}

const TEAMS: PlanificationDeLEntretien = {
  date: jour(2),
  heure: '10:00',
  duree: 60,
  mode: 'teams',
};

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
  competences: Object.fromEntries(
    competencesDe(false).map((c) => [c.cle, 'B']),
  ) as AutoEvaluation['competences'],
};

async function agent(qui: Nom, prenom: string, nom: string, n1: Nom | null, unite: string) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `calendrier-${qui}-${comptes[qui]}@test.local`, prenom, nom],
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
      `CAL-${qui.toUpperCase()}`,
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
    `calendriers-${tenantId.slice(0, 8)}`,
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
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [agents.dg, generale]);
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
  await new CampagneService(db).transmettreMonAuto(session('moussa'), AUTO, DIRECTEUR);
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
  calendrier = new CalendrierDeTest();
  calendriers = new CalendriersDesEntretiens(db, calendrier, expediteur, PORTAIL);
  campagne = new CampagneService(db, expediteur, calendriers);
});

afterEach(async () => {
  await expediteur.onModuleDestroy();
});

afterAll(async () => {
  await raw(
    `UPDATE outbound_emails SET status = 'cancelled', body_encrypted = NULL
      WHERE tenant_id = $1 AND status = 'pending'`,
    [tenantId],
  );
  await ownerPool?.end();
  await db?.pool.end();
});

describe('les calendriers Microsoft 365 (ADR-0302)', () => {
  it('sur Teams : la réunion se crée dans le calendrier du N+1, l’agent invité, sans courriel', async () => {
    const v = await campagne.planifierLEntretien(session('awa'), agents.moussa, TEAMS);
    expect(calendrier.appels).toHaveLength(1);
    const [c] = calendrier.appels;
    expect(c).toMatchObject({ quoi: 'creer', organisateur: adresse('awa') });
    expect(c!.reunion).toMatchObject({
      titre: `Entretien d’évaluation ${ANNEE} · Moussa Sarr`,
      teams: true,
      invite: { nom: 'Moussa Sarr', email: adresse('moussa') },
    });
    expect(c!.reunion!.debut.toISOString()).toBe(`${jour(2)}T10:00:00.000Z`);
    expect(c!.reunion!.fin.toISOString()).toBe(`${jour(2)}T11:00:00.000Z`);
    expect(c!.reunion!.corps).toContain(`${PORTAIL}/evaluation-annuelle`);
    expect(v.entretien).toMatchObject({
      mode: 'teams',
      lienTeams: 'https://teams.example/reunion-1',
    });
    expect(v.entretienHorsOutlook).toBe(false);
    expect((await campagne.accueil(session('moussa'))).monEntretien?.lienTeams).toBe(
      'https://teams.example/reunion-1',
    );
    // Exchange prévient l'agent : la plateforme n'envoie rien.
    expect(await envoyer()).toEqual([]);
  });

  it('déplacé, la réunion se met à jour ; passée en présentiel, elle se recrée', async () => {
    await campagne.planifierLEntretien(session('awa'), agents.moussa, { ...TEAMS, heure: '11:00' });
    expect(calendrier.appels.map((a) => [a.quoi, a.id])).toEqual([['modifier', 'evenement-1']]);
    calendrier.appels = [];
    const v = await campagne.planifierLEntretien(session('awa'), agents.moussa, {
      ...TEAMS,
      mode: 'presentiel',
    });
    expect(calendrier.appels.map((a) => [a.quoi, a.id ?? null])).toEqual([
      ['annuler', 'evenement-1'],
      ['creer', null],
    ]);
    expect(calendrier.appels[1]!.reunion).toMatchObject({ teams: false, lieu: null });
    expect(v.entretien).toMatchObject({ mode: 'presentiel', lienTeams: null });
    expect(await envoyer()).toEqual([]);
  });

  it('annulé, la réunion s’annule dans le calendrier', async () => {
    calendrier.appels = [];
    const v = await campagne.annulerLEntretien(session('awa'), agents.moussa);
    expect(calendrier.appels.map((a) => [a.quoi, a.organisateur, a.id])).toEqual([
      ['annuler', adresse('awa'), 'evenement-2'],
    ]);
    expect(v.entretien).toBeNull();
    expect(await envoyer()).toEqual([]);
  });

  it('Microsoft 365 refuse : l’invitation part par courriel, et la page du N+1 le dit', async () => {
    calendrier.panne = 'Microsoft Graph : création de la réunion refusée (403)';
    const v = await campagne.planifierLEntretien(session('awa'), agents.moussa, {
      ...TEAMS,
      mode: 'presentiel',
    });
    expect(v.entretien).toMatchObject({ mode: 'presentiel' });
    expect(v.entretienHorsOutlook).toBe(true);
    const envoyes = await envoyer();
    expect(envoyes.map((c) => c.to)).toEqual([adresse('moussa'), adresse('awa')]);
    expect(envoyes[0]!.text).toContain('Ajouter au calendrier');
  });

  it('l’invitation partie par courriel, l’entretien continue par courriel jusqu’à son annulation', async () => {
    calendrier.panne = null;
    calendrier.appels = [];
    // Déplacé : la mise à jour suit l'invitation reçue, par courriel.
    const v = await campagne.planifierLEntretien(session('awa'), agents.moussa, {
      ...TEAMS,
      mode: 'presentiel',
      heure: '14:00',
    });
    expect(v.entretienHorsOutlook).toBe(true);
    let envoyes = await envoyer();
    expect(envoyes.map((c) => c.to)).toEqual([adresse('moussa'), adresse('awa')]);
    expect(envoyes[0]!.subject).toContain('déplacé');
    // Annulé : l'annulation part par courriel, et l'entretien quitte le courriel.
    const w = await campagne.annulerLEntretien(session('awa'), agents.moussa);
    expect(w.entretienHorsOutlook).toBe(false);
    envoyes = await envoyer();
    expect(envoyes.map((c) => [c.to, c.subject.endsWith('annulé')])).toEqual([
      [adresse('moussa'), true],
      [adresse('awa'), true],
    ]);
    expect(calendrier.appels).toEqual([]);
    // Fixé à nouveau : il repasse par le calendrier du N+1.
    const x = await campagne.planifierLEntretien(session('awa'), agents.moussa, TEAMS);
    expect(calendrier.appels.map((a) => a.quoi)).toEqual(['creer']);
    expect(x.entretien?.lienTeams).toMatch(/^https:\/\/teams\.example\/reunion-/);
    expect(x.entretienHorsOutlook).toBe(false);
    expect(await envoyer()).toEqual([]);
  });

  it('un entretien resté à faire se rattrape à la veille', async () => {
    calendrier.appels = [];
    await raw(
      `UPDATE entretiens SET calendrier = 'a_faire', calendrier_changement = 'deplace',
                             updated_at = now() - interval '5 minutes'
        WHERE tenant_id = $1`,
      [tenantId],
    );
    await db.withTenant({ tenantId }, (tx) => calendriers.rattraper(tx, tenantId));
    expect(calendrier.appels.map((a) => a.quoi)).toEqual(['modifier']);
    const { rows } = await raw(`SELECT calendrier FROM entretiens WHERE tenant_id = $1`, [
      tenantId,
    ]);
    expect(rows).toEqual([{ calendrier: 'fait' }]);
  });
});

describe('le client Microsoft Graph des calendriers', () => {
  /** Un faux Microsoft 365 : le jeton, puis les réponses qu'on lui donne, dans l'ordre. */
  function faux(reponses: Response[]) {
    const appels: { url: string; init: RequestInit }[] = [];
    const appeler = (async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      if (url.includes('login.microsoftonline.com')) {
        return new Response(JSON.stringify({ access_token: 'jeton-1', expires_in: 3600 }));
      }
      return reponses.shift()!;
    }) as unknown as typeof fetch;
    return { appels, appeler };
  }
  const reunion = (teams: boolean): Reunion => ({
    titre: 'Entretien d’évaluation 2026 · Moussa Sarr',
    corps: '<p>Entretien</p>',
    debut: new Date('2026-12-15T10:00:00Z'),
    fin: new Date('2026-12-15T11:30:00Z'),
    lieu: teams ? null : 'Bureau 204',
    teams,
    invite: { nom: 'Moussa Sarr', email: 'moussa@apix.test' },
    transaction: 'entretien-1-0',
  });

  it('crée la réunion Teams dans le calendrier de l’organisateur, avec un seul jeton', async () => {
    const { appels, appeler } = faux([
      new Response(JSON.stringify({ id: 'AAMk1', onlineMeeting: { joinUrl: 'https://teams/1' } }), {
        status: 201,
      }),
      new Response(JSON.stringify({ id: 'AAMk1' }), { status: 200 }),
      new Response(null, { status: 202 }),
    ]);
    const g = new CalendriersGraph({ tenantId: 't', clientId: 'c', clientSecret: 's' }, appeler);
    expect(await g.creer('awa@apix.test', reunion(true))).toEqual({
      id: 'AAMk1',
      lienTeams: 'https://teams/1',
    });
    const creation = appels[1]!;
    expect(creation.url).toBe('https://graph.microsoft.com/v1.0/users/awa%40apix.test/events');
    expect(creation.init.method).toBe('POST');
    expect((creation.init.headers as Record<string, string>).authorization).toBe('Bearer jeton-1');
    expect(JSON.parse(String(creation.init.body))).toEqual({
      subject: 'Entretien d’évaluation 2026 · Moussa Sarr',
      body: { contentType: 'HTML', content: '<p>Entretien</p>' },
      start: { dateTime: '2026-12-15T10:00:00', timeZone: 'UTC' },
      end: { dateTime: '2026-12-15T11:30:00', timeZone: 'UTC' },
      isOnlineMeeting: true,
      onlineMeetingProvider: 'teamsForBusiness',
      attendees: [
        { emailAddress: { address: 'moussa@apix.test', name: 'Moussa Sarr' }, type: 'required' },
      ],
      allowNewTimeProposals: false,
      transactionId: 'entretien-1-0',
    });
    await g.modifier('awa@apix.test', 'AAMk1', reunion(false));
    expect(appels[2]!.init.method).toBe('PATCH');
    expect(appels[2]!.url).toBe(
      'https://graph.microsoft.com/v1.0/users/awa%40apix.test/events/AAMk1',
    );
    expect(JSON.parse(String(appels[2]!.init.body)).location).toEqual({
      displayName: 'Bureau 204',
    });
    await g.annuler('awa@apix.test', 'AAMk1', 'L’entretien d’évaluation est annulé.');
    expect(appels[3]!.url).toBe(
      'https://graph.microsoft.com/v1.0/users/awa%40apix.test/events/AAMk1/cancel',
    );
    expect(JSON.parse(String(appels[3]!.init.body))).toEqual({
      comment: 'L’entretien d’évaluation est annulé.',
    });
    // Un seul jeton pour les trois appels.
    expect(appels.filter((a) => a.url.includes('login.microsoftonline.com'))).toHaveLength(1);
  });

  it('un refus se dit avec son statut ; une réunion déjà supprimée s’annule sans erreur', async () => {
    const { appeler } = faux([
      new Response('{"error":{"code":"ErrorAccessDenied"}}', { status: 403 }),
      new Response(null, { status: 404 }),
    ]);
    const g = new CalendriersGraph({ tenantId: 't', clientId: 'c', clientSecret: 's' }, appeler);
    await expect(g.creer('awa@apix.test', reunion(false))).rejects.toThrow(
      /création de la réunion refusée \(403\)/,
    );
    await expect(g.annuler('awa@apix.test', 'AAMk1', 'Annulé.')).resolves.toBeUndefined();
  });
});
