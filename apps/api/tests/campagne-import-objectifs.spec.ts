/**
 * L'import des objectifs de l'année par l'administration (ADR-0389) : un
 * classeur de la DCH, une ligne par agent. « Évalué », « Matricule de
 * l'évalué », « Fonction de l'évalué » et « Email de l'évalué » relient la
 * ligne à la bonne personne ; « Objectif 1 », « Objectif 2 »… deviennent les
 * objectifs de sa fiche de l'année. Les autres colonnes sont ignorées.
 *
 * Ce qui compte : l'aperçu n'écrit rien ; un matricule qui désigne une autre
 * personne que le nom de la ligne ne relie rien ; un objectif dont
 * l'intitulé ne change pas garde son identifiant, et ses notes ; un nouvel
 * objectif sur une fiche déjà transmise la rend à l'agent (ADR-0441, dont
 * le parcours se vérifie dans campagne-objectifs-corriges.spec.ts).
 */
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  LONGUEURS_DE_LA_FICHE,
  type ImportDesObjectifs,
  type ObjectifEvalue,
  type SessionUser,
} from '@teranga/contracts';
import { classeurXlsx, type CelluleDuClasseur } from '../src/common/classeur-xlsx';
import { loadEnv } from '../src/config/env';
import { runMigrations } from '../src/db/migrate';
import { TenantDb } from '../src/db/tenant-db';
import { CampagneController } from '../src/modules/campagne/campagne.controller';
import { CampagneService } from '../src/modules/campagne/campagne.service';

const env = loadEnv();
const tenantId = randomUUID();

/** Un jour autour d'aujourd'hui, AAAA-MM-JJ. */
const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const ANNEE = Number(jour(0).slice(0, 4));

type Nom = 'dg' | 'awa' | 'mariama' | 'moussa' | 'fatou' | 'fatou2' | 'binta' | 'lamine' | 'ibou';
const NOMS: Nom[] = [
  'dg',
  'awa',
  'mariama',
  'moussa',
  'fatou',
  'fatou2',
  'binta',
  'lamine',
  'ibou',
];
const comptes = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const agents = Object.fromEntries(NOMS.map((n) => [n, randomUUID()])) as Record<Nom, string>;
const unites = { generale: randomUUID(), dch: randomUUID(), dfc: randomUUID() };
const ADMIN = randomUUID();

const session = (qui: Nom | 'admin') =>
  ({
    userId: qui === 'admin' ? ADMIN : comptes[qui],
    tenantId,
    role: qui === 'admin' ? 'admin' : 'employee',
  }) as SessionUser;

let ownerPool: Pool;
let db: TenantDb;
let campagne: CampagneService;

const raw = (q: string, p: unknown[] = []) => ownerPool.query(q, p as never[]);

async function agent(
  qui: Nom,
  prenom: string,
  nom: string,
  matricule: string,
  n1: Nom | null,
  unite: string,
  poste: string,
  email: string | null = null,
) {
  const personId = randomUUID();
  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name) VALUES ($1,$2,'x',$3,$4)`,
    [comptes[qui], `obj-${qui}-${comptes[qui]}@test.local`, prenom, nom],
  );
  await raw(
    `INSERT INTO persons (id, tenant_id, user_id, given_name, family_name) VALUES ($1,$2,$3,$4,$5)`,
    [personId, tenantId, comptes[qui], prenom, nom],
  );
  await raw(
    `INSERT INTO employees (id, tenant_id, person_id, employee_number, hired_on, status,
                            manager_employee_id, work_email)
     VALUES ($1,$2,$3,$4,'2020-01-01','active',$5,$6)`,
    [agents[qui], tenantId, personId, matricule, n1 ? agents[n1] : null, email],
  );
  await raw(
    `INSERT INTO assignments (id, tenant_id, employee_id, org_unit_id, position_title, validity)
     VALUES ($1,$2,$3,$4,$5,daterange('2020-01-01'::date, NULL))`,
    [randomUUID(), tenantId, agents[qui], unite, poste],
  );
}

/** Les objectifs de la fiche de l'année d'un agent. */
async function objectifsDe(qui: Nom): Promise<ObjectifEvalue[]> {
  const { rows } = await raw(
    `SELECT objectifs FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
    [agents[qui], ANNEE],
  );
  return (rows[0]?.objectifs as ObjectifEvalue[] | undefined) ?? [];
}

/** Un classeur comme celui de la DCH : des colonnes de plus, qui ne comptent pas. */
function classeur(lignes: CelluleDuClasseur[][], objectifs = 3): Buffer {
  return classeurXlsx({
    titre: 'Objectifs',
    auteur: 'DCH',
    feuilles: [
      {
        nom: 'Synthèse',
        colonnes: [
          { titre: 'Direction', largeur: 12 },
          { titre: 'Évalué', largeur: 26 },
          { titre: 'Matricule de l’évalué', largeur: 14 },
          { titre: 'Email de l’évalué', largeur: 30 },
          { titre: 'Fonction de l’évalué', largeur: 30 },
          { titre: 'Évaluateur', largeur: 26 },
          { titre: 'Matricule de l’évaluateur', largeur: 14 },
          ...Array.from({ length: objectifs }, (_, i) => ({
            titre: `Objectif ${i + 1}`,
            largeur: 40,
          })),
          { titre: 'Commentaire', largeur: 30 },
        ],
        lignes,
      },
    ],
  });
}

const importer = (fichier: Buffer, appliquer = false, qui: Nom | 'admin' = 'admin') =>
  campagne.importerLesObjectifs(session(qui), fichier, appliquer);

/** Chaque ligne : son numéro, son état, l'agent de la ligne. */
const bilan = (r: ImportDesObjectifs) =>
  r.lignes.map((l) => [
    l.ligne,
    l.etat,
    l.agent ? NOMS.find((n) => agents[n] === l.agent!.employeeId) : null,
  ]);

const FICHIER = () =>
  classeur([
    // 2. Par le matricule.
    [
      'DCH',
      'Moussa SARR',
      'IMP-MOUSSA',
      null,
      'Analyste',
      'X',
      'IMP-MARIAMA',
      'Ob A',
      'Ob B',
      null,
      'rien',
    ],
    // 3. Par l'email seul.
    ['DCH', 'Binta KANE', null, 'B.Kane@test.local', null, null, null, 'Ob K1', null, null, null],
    // 4. Par le nom, que la fonction départage.
    ['DCH', 'Fatou SALL', null, null, 'Secrétaire', null, null, 'Ob F1', 'Ob F2', null, null],
    // 5. Le nom seul : deux agents le portent.
    ['DFC', 'Fatou SALL', null, null, null, null, null, 'Ob X', null, null, null],
    // 6. Un matricule de chiffres, dont Excel a retiré les zéros.
    ['DFC', 'Fatou SALL', 412, null, 'Comptable', null, null, 'Ob Z', null, null, null],
    // 7. Personne.
    ['DG', 'Lamine INCONNU', 'IMP-RIEN', null, null, null, null, 'Ob', null, null, null],
    // 8. Le même agent, une seconde fois.
    ['DCH', 'Moussa SARR', 'IMP-MOUSSA', null, null, null, null, 'Ob A', null, null, null],
    // 9. Le matricule d'une autre personne que le nom de la ligne.
    ['DCH', 'Lamine BA', 'IMP-MARIAMA', null, null, null, null, 'Ob L', null, null, null],
    // 10. Un matricule et un email qui ne désignent pas le même agent.
    [
      'DCH',
      'Binta KANE',
      'IMP-LAMINE',
      'b.kane@test.local',
      null,
      null,
      null,
      'Ob',
      null,
      null,
      null,
    ],
    // 11. Hors de l'évaluation de l'année.
    ['DFC', 'Lamine BA', 'IMP-LAMINE', null, null, null, null, 'Ob L', null, null, null],
    // 12. Sans objectif.
    ['DCH', 'Awa DIOP', 'IMP-AWA', null, null, null, null, null, null, null, 'à voir'],
    // 13. L'évaluation est transmise à l'agent.
    ['DCH', 'Mariama CISSÉ', 'IMP-MARIAMA', null, null, null, null, 'Ob M', null, null, null],
    // 14. Un matricule que personne ne porte : le nom relie la ligne, et l'aperçu le dit.
    ['DCH', 'Ibou SECK', 'IMP-FAUX', null, null, null, null, 'Ob I', null, null, null],
    // Une ligne vide, puis une note sous le tableau : rien à dire.
    [null, null, null, null, null, null, null, null, null, null, null],
    ['Total', null, null, null, null, null, null, null, null, null, null],
  ]);

beforeAll(async () => {
  await runMigrations(env.DATABASE_URL);
  ownerPool = new Pool({ connectionString: env.DATABASE_URL, max: 3 });
  db = new TenantDb();
  campagne = new CampagneService(db);

  await raw(`INSERT INTO tenants (id, name, slug) VALUES ($1,'Import des objectifs',$2)`, [
    tenantId,
    `import-objectifs-${tenantId.slice(0, 8)}`,
  ]);
  const unite = (id: string, nom: string, parent: string | null, abrege: string) =>
    raw(
      `INSERT INTO org_units (id, tenant_id, unit_type, name, parent_id, short_name)
       VALUES ($1,$2,'direction',$3,$4,$5)`,
      [id, tenantId, nom, parent, abrege],
    );
  await unite(unites.generale, 'Direction Générale', null, 'DG');
  await unite(unites.dch, 'Direction du Capital Humain', unites.generale, 'DCH');
  await unite(unites.dfc, 'Direction Financière et Comptable', unites.generale, 'DFC');

  await agent('dg', 'Cheikh', 'MBAYE', 'IMP-DG', null, unites.generale, 'Direction générale');
  await raw(`UPDATE org_units SET manager_employee_id = $1 WHERE id = $2`, [
    agents.dg,
    unites.generale,
  ]);
  await agent('awa', 'Awa', 'DIOP', 'IMP-AWA', 'dg', unites.dch, 'Responsable de la DCH');
  await agent('mariama', 'Mariama', 'CISSÉ', 'IMP-MARIAMA', 'awa', unites.dch, 'Cheffe de service');
  await agent('moussa', 'Moussa', 'SARR', 'IMP-MOUSSA', 'mariama', unites.dch, 'Analyste');
  await agent('fatou', 'Fatou', 'SALL', 'IMP-FATOU', 'mariama', unites.dch, 'Secrétaire');
  await agent('fatou2', 'Fatou', 'SALL', '00412', 'dg', unites.dfc, 'Comptable');
  await agent(
    'binta',
    'Binta',
    'KANE',
    'IMP-BINTA',
    'mariama',
    unites.dch,
    'Archiviste',
    'b.kane@test.local',
  );
  await agent('lamine', 'Lamine', 'BA', 'IMP-LAMINE', 'dg', unites.dfc, 'Responsable des finances');
  await agent('ibou', 'Ibou', 'SECK', 'IMP-IBOU', 'mariama', unites.dch, 'Juriste');

  await raw(
    `INSERT INTO users (id, email, password_hash, given_name, family_name)
     VALUES ($1,$2,'x','Admin','Plateforme')`,
    [ADMIN, `obj-admin-${ADMIN}@test.local`],
  );
  await raw(
    `INSERT INTO evaluation_periodes (id, tenant_id, annee, du, auto_au, au)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), tenantId, ANNEE, jour(-2), jour(3), jour(10)],
  );
  // Hors de l'évaluation de l'année (ADR-0365).
  await campagne.fixerLaParticipation(session('admin'), agents.lamine, false);
  // Une fiche dont l'évaluation est déjà transmise à l'agent.
  await raw(
    `INSERT INTO fiches_entretien (id, tenant_id, employee_id, annee, objectifs,
                                   auto, auto_transmise_le, evaluation, evaluation_transmise_le)
     VALUES ($1,$2,$3,$4,'[]'::jsonb,'{}'::jsonb, now(), '{}'::jsonb, now())`,
    [randomUUID(), tenantId, agents.mariama, ANNEE],
  );
});

afterAll(async () => {
  await ownerPool?.end();
  await db?.pool.end();
});

describe('l’import des objectifs de l’année (ADR-0389)', () => {
  it('l’aperçu relie chaque ligne, dit pourquoi une ligne ne passe pas, et n’écrit rien', async () => {
    const r = await importer(FICHIER());
    expect(r).toMatchObject({
      annee: ANNEE,
      feuille: 'Synthèse',
      applique: false,
      colonnes: { evalue: true, matricule: true, fonction: true, email: true, objectifs: 3 },
    });
    expect(bilan(r)).toEqual([
      [2, 'a_poser', 'moussa'],
      [3, 'a_poser', 'binta'],
      [4, 'a_poser', 'fatou'],
      [5, 'ambigue', null],
      [6, 'a_poser', 'fatou2'],
      [7, 'introuvable', null],
      [8, 'en_double', 'moussa'],
      [9, 'invalide', null],
      [10, 'invalide', null],
      [11, 'hors_evaluation', 'lamine'],
      [12, 'sans_objectif', 'awa'],
      [13, 'a_poser', 'mariama'],
      [14, 'a_poser', 'ibou'],
    ]);
    const parLigne = new Map(r.lignes.map((l) => [l.ligne, l]));
    // Ce que l'import fera de chaque fiche (ADR-0441).
    expect(r.lignes.map((l) => l.suite)).toEqual([
      'pose',
      'pose',
      'pose',
      null,
      'pose',
      null,
      null,
      null,
      null,
      null,
      null,
      'fiche_rouverte',
      'pose',
    ]);
    expect(parLigne.get(2)!.changements).toEqual({
      ajoutes: ['Ob A', 'Ob B'],
      retires: [],
      corrections: [],
    });
    expect(parLigne.get(5)!.changements).toBeNull();
    // Les objectifs dans l'ordre des colonnes ; ni l'évaluateur ni le commentaire.
    expect(parLigne.get(2)!.objectifs).toEqual(['Ob A', 'Ob B']);
    expect(parLigne.get(9)!.message).toBe(
      'Ce matricule est celui de Mariama CISSÉ, pas de «\u00a0Lamine BA\u00a0».',
    );
    expect(parLigne.get(10)!.message).toBe(
      'Le matricule et l’email ne désignent pas le même agent.',
    );
    expect(parLigne.get(8)!.message).toBe('L’agent figure déjà à la ligne 2.');
    expect(parLigne.get(7)!.message).toBe(
      'Aucun agent de la campagne ne porte ce matricule ni ce nom.',
    );
    expect(parLigne.get(11)!.message).toBe(
      'La case de l’agent est décochée dans «\u00a0Qui évalue qui\u00a0».',
    );
    expect(parLigne.get(14)!.message).toBe('Matricule inconnu : ligne reliée par le nom.');
    expect(parLigne.get(2)!.message).toBeNull();
    // Transmise à l'agent, la fiche lui revient pour le nouvel objectif.
    expect(parLigne.get(13)!.message).toBe(
      'L’évaluation est transmise à l’agent. La fiche revient à l’agent pour le nouvel objectif, puis refait son parcours jusqu’à la DCH, tout le reste gardé : le N+1 note à son tour le nouvel objectif.',
    );
    // Rien n'est écrit.
    expect(await objectifsDe('moussa')).toEqual([]);
    expect(await objectifsDe('binta')).toEqual([]);
  });

  it('l’import pose les objectifs ; un second import du même fichier ne change rien', async () => {
    const r = await importer(FICHIER(), true);
    expect(r.applique).toBe(true);
    expect((await objectifsDe('moussa')).map((o) => o.intitule)).toEqual(['Ob A', 'Ob B']);
    expect((await objectifsDe('binta')).map((o) => o.intitule)).toEqual(['Ob K1']);
    expect((await objectifsDe('fatou')).map((o) => o.intitule)).toEqual(['Ob F1', 'Ob F2']);
    expect((await objectifsDe('fatou2')).map((o) => o.intitule)).toEqual(['Ob Z']);
    expect((await objectifsDe('ibou')).map((o) => o.intitule)).toEqual(['Ob I']);
    // La fiche transmise à l'agent lui revient ; celle de l'agent hors
    // évaluation : rien.
    expect((await objectifsDe('mariama')).map((o) => o.intitule)).toEqual(['Ob M']);
    const { rows: rendue } = await raw(
      `SELECT auto_transmise_le, evaluation_transmise_le, objectifs_a_noter,
              objectifs_corriges_le IS NOT NULL AS corrigee
         FROM fiches_entretien WHERE employee_id = $1 AND annee = $2`,
      [agents.mariama, ANNEE],
    );
    expect(rendue[0]).toEqual({
      auto_transmise_le: null,
      evaluation_transmise_le: null,
      objectifs_a_noter: [(await objectifsDe('mariama'))[0]!.id],
      corrigee: true,
    });
    expect(await objectifsDe('lamine')).toEqual([]);
    // Les objectifs se lisent sur la fiche de l'agent.
    const fiche = await campagne.monAuto(session('moussa'));
    expect(fiche.objectifs.map((o) => o.intitule)).toEqual(['Ob A', 'Ob B']);

    const encore = await importer(FICHIER());
    expect(encore.lignes.filter((l) => l.etat === 'a_poser')).toEqual([]);
    expect(encore.lignes.filter((l) => l.etat === 'inchanges').map((l) => l.ligne)).toEqual([
      2, 3, 4, 6, 13, 14,
    ]);
  });

  it('un intitulé qui ne change pas garde son identifiant, et la note de l’agent le suit', async () => {
    const [a, b] = await objectifsDe('moussa');
    await raw(
      `UPDATE fiches_entretien SET auto = $1::jsonb WHERE employee_id = $2 AND annee = $3`,
      [
        JSON.stringify({ objectifs: { [a!.id]: { note: 3, resultats: 'Fait' } } }),
        agents.moussa,
        ANNEE,
      ],
    );
    const fichier = classeur([
      ['DCH', 'Moussa SARR', 'IMP-MOUSSA', null, null, null, null, 'Ob C', ' ob  a ', null, null],
    ]);
    const apercu = await importer(fichier);
    expect(apercu.lignes[0]).toMatchObject({
      etat: 'a_poser',
      objectifsAvant: 2,
      suite: 'brouillon',
      changements: { ajoutes: ['Ob C'], retires: ['Ob B'], corrections: [] },
      message: 'L’auto-évaluation est en cours : le nouvel objectif s’y ajoute, à noter.',
    });
    await importer(fichier, true);
    const apres = await objectifsDe('moussa');
    expect(apres.map((o) => o.intitule)).toEqual(['Ob C', 'ob a']);
    // « ob a » est « Ob A » : même identifiant, la note de l'agent le suit.
    expect(apres[1]!.id).toBe(a!.id);
    expect(apres[0]!.id).not.toBe(b!.id);
    const fiche = await campagne.monAuto(session('moussa'));
    expect(fiche.auto.objectifs[a!.id]).toMatchObject({ note: 3, resultats: 'Fait' });
  });

  it('refuse plus de douze objectifs', async () => {
    const treize = Array.from({ length: 13 }, (_, i) => `Objectif numéro ${i + 1}`);
    const r = await importer(
      classeur([['DCH', 'Binta KANE', 'IMP-BINTA', null, null, null, null, ...treize, null]], 13),
    );
    expect(r.lignes.map((l) => [l.etat, l.message])).toEqual([
      ['invalide', '13 objectifs : la fiche en porte 12 au plus.'],
    ]);
  });

  it('un objectif de 1 000 caractères passe, entier ; un de plus, la ligne est refusée (ADR-0436)', async () => {
    const max = LONGUEURS_DE_LA_FICHE.intitule;
    expect(max).toBe(1000);
    const phrase = 'Réduire les délais de traitement des dossiers, mois après mois. ';
    const long = `${phrase.repeat(Math.ceil(max / phrase.length)).slice(0, max - 1)}.`;
    expect(long).toHaveLength(max);
    const ligne = (objectif: string): CelluleDuClasseur[] => [
      'DCH',
      'Fatou SALL',
      'IMP-FATOU',
      null,
      null,
      null,
      null,
      objectif,
      'Classer les archives.',
      null,
      null,
    ];
    const trop = await importer(classeur([ligne(`${long}x`)]));
    expect(trop.lignes.map((l) => [l.etat, l.message])).toEqual([
      ['invalide', 'L’objectif 1 dépasse 1\u202f000 caractères.'],
    ]);
    // L'aperçu le montre coupé à la limite (ADR-0391).
    expect(trop.lignes[0]!.objectifs).toEqual([`${long}…`, 'Classer les archives.']);

    const fichier = classeur([ligne(long)]);
    const apercu = await importer(fichier);
    expect(apercu.lignes.map((l) => [l.etat, l.objectifs])).toEqual([
      ['a_poser', [long, 'Classer les archives.']],
    ]);
    await importer(fichier, true);
    expect((await objectifsDe('fatou')).map((o) => o.intitule)).toEqual([
      long,
      'Classer les archives.',
    ]);
    const fiche = await campagne.monAuto(session('fatou'));
    expect(fiche.objectifs.map((o) => o.intitule)).toEqual([long, 'Classer les archives.']);
  });

  it('un objectif plus long, posé quand l’import en acceptait plus, se relit en entier (ADR-0436)', async () => {
    // L'import a laissé passer un temps ce que porte une cellule d'Excel
    // (ADR-0435). La fiche relit ses objectifs d'un bloc : elle n'en perd aucun.
    const avant = await objectifsDe('fatou');
    const ancien = 'Un objectif écrit en entier, posé avant la limite. '.repeat(100).trimEnd();
    expect(ancien.length).toBeGreaterThan(LONGUEURS_DE_LA_FICHE.intitule);
    const poser = (objectifs: ObjectifEvalue[]) =>
      raw(
        `UPDATE fiches_entretien SET objectifs = $1::jsonb WHERE employee_id = $2 AND annee = $3`,
        [JSON.stringify(objectifs), agents.fatou, ANNEE],
      );
    try {
      await poser([{ ...avant[0]!, intitule: ancien }, ...avant.slice(1)]);
      const fiche = await campagne.monAuto(session('fatou'));
      expect(fiche.objectifs.map((o) => o.intitule)).toEqual([ancien, 'Classer les archives.']);
    } finally {
      await poser(avant);
    }
  });

  it('un classeur sans colonnes d’objectifs, ou illisible, est refusé', async () => {
    const sansObjectifs = classeurXlsx({
      titre: 'x',
      auteur: 'x',
      feuilles: [
        {
          nom: 'Personnel',
          colonnes: [
            { titre: 'Matricule', largeur: 12 },
            { titre: 'Nom', largeur: 20 },
          ],
          lignes: [['IMP-MOUSSA', 'SARR']],
        },
      ],
    });
    await expect(importer(sansObjectifs)).rejects.toMatchObject({
      problem: { status: 422, code: 'campagne.objectifs_colonnes' },
    });
    await expect(importer(Buffer.from('pas un classeur, juste du texte'))).rejects.toMatchObject({
      problem: { status: 422, code: 'import.illisible' },
    });
  });

  it('réservé à l’administration ; plus rien à importer une fois la campagne terminée', async () => {
    await expect(importer(FICHIER(), false, 'awa')).rejects.toMatchObject({
      problem: { status: 403, code: 'campagne.administration_reservee' },
    });
    await raw(
      `UPDATE evaluation_periodes SET du = $1, auto_au = $2, au = $3
        WHERE tenant_id = $4 AND annee = $5`,
      [jour(-10), jour(-6), jour(-3), tenantId, ANNEE],
    );
    try {
      await expect(importer(FICHIER(), true)).rejects.toMatchObject({
        problem: { status: 409, code: 'campagne.evaluation_terminee' },
      });
    } finally {
      await raw(
        `UPDATE evaluation_periodes SET du = $1, auto_au = $2, au = $3
          WHERE tenant_id = $4 AND annee = $5`,
        [jour(-2), jour(3), jour(10), tenantId, ANNEE],
      );
    }
  });
});

describe('l’aperçu se demande tel quel (ADR-0391)', () => {
  /** Le contrôleur seul : ce qu'il demande au service, selon le paramètre reçu. */
  const demande = (apercu: unknown) => {
    const appels: boolean[] = [];
    const controleur = new CampagneController({
      importerLesObjectifs: async (_u: SessionUser, _f: Buffer, appliquer: boolean) => {
        appels.push(appliquer);
        return {} as ImportDesObjectifs;
      },
    } as unknown as CampagneService);
    const req = { sessionUser: session('admin'), body: Buffer.from('PK') } as never;
    return {
      appels,
      reponse: controleur.importerLesObjectifs(req, apercu as string | undefined, undefined),
    };
  };

  it('« ?apercu=1 » lit sans écrire ; sans le paramètre, l’import s’applique', async () => {
    const lecture = demande('1');
    await lecture.reponse;
    expect(lecture.appels).toEqual([false]);
    const ecriture = demande(undefined);
    await ecriture.reponse;
    expect(ecriture.appels).toEqual([true]);
  });

  it('une autre valeur est refusée : l’import ne s’applique pas par mégarde', () => {
    for (const valeur of ['oui', 'true', '0', '', ['1', '1']]) {
      let erreur: unknown = null;
      let appels: boolean[] = [];
      try {
        ({ appels } = demande(valeur));
      } catch (e) {
        erreur = e;
      }
      expect(erreur, JSON.stringify(valeur)).toMatchObject({
        problem: { status: 400, code: 'import.apercu_invalide' },
      });
      expect(appels).toEqual([]);
    }
  });
});
