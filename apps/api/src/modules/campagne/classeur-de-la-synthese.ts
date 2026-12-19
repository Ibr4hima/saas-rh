import {
  additionDesComptes,
  besoinsEnFormation,
  comparable,
  COMPETENCES,
  COMPETENCES_DU_DIRECTEUR,
  directionDeLaSynthese,
  LIBELLES_DU_PERSONNEL,
  moyenneDesComptes,
  nomDeFamille,
  NOTE_SUR,
  partieReserveeSchema,
  SYNTHESE_GENERALE,
  type ComptesDesNiveaux,
  type DirecteurPercu,
  type FicheDeLaSynthese,
  type Niveau,
  type SyntheseDesEvaluations,
} from '@teranga/contracts';
import { sql } from 'drizzle-orm';
import {
  classeurXlsx,
  type CelluleDuClasseur,
  type FeuilleDuClasseur,
} from '../../common/classeur-xlsx';
import type { Tx } from '../../db/tenant-db';
import { EVALUATEUR } from './evaluateur';
import { identiteFigeeSchema } from './identite-figee';

/* ────────────────────────────────────────────────────────────────
   Le classeur de la synthèse des évaluations (ADR-0386), pour la
   personne qui dirige la DCH : ce que la synthèse montre, en tableaux à
   trier et à filtrer.

   « Synthèse » : une ligne par fiche transmise à la DCH, l'agent et son
   évaluateur, leurs repères, les notes sur 4 et la synthèse générale du
   N+1 en toutes lettres. « Direction » : une ligne par direction ou
   projet, son abrégé, ses évalués, leur note moyenne, celle des
   compétences techniques et soft skills, puis la moyenne de chacune des
   dix (ADR-0425). « Management » : les personnes qui dirigent une
   direction, ou en assurent l'intérim, telles que leurs agents les voient,
   en pour cent. « Formations » : chaque besoin exprimé, combien de fois, et
   pour qui ; « Formations par agent » : les mêmes, une ligne par agent,
   pour filtrer par direction ou par évaluateur. L'intitulé seul : les
   thèmes du catalogue ne se montrent que dans sa liste (ADR-0421).

   L'identité d'une fiche est celle du jour de sa transmission à la DCH
   (ADR-0314) ; sans identité figée, celle d'aujourd'hui.
   ──────────────────────────────────────────────────────────────── */

/** Ce que la synthèse ne dit pas d'une fiche, et que le classeur montre. */
interface ReperesDeLaFiche {
  matricule: string | null;
  email: string | null;
  evaluateur: {
    nom: string;
    matricule: string | null;
    email: string | null;
    poste: string | null;
  } | null;
  comprehension: Niveau | null;
  tenue: Niveau | null;
}

/** Les repères d'une personne évaluée par sa direction, ou d'un agent : son matricule, son adresse, son poste. */
interface ReperesDUnePersonne {
  matricule: string | null;
  email: string | null;
  poste: string | null;
}

const nomComplet = (p: { prenom: string; nom: string }) =>
  `${p.prenom} ${nomDeFamille(p.nom)}`.trim();

const auCentieme = (n: number) => Math.round(n * 100) / 100;
/** Une note sur 4 en part de 1, au millième : 3,024 donne 0,756, que la feuille lit « 75,6 % ». */
const enPart = (note: number) => Math.round((note / NOTE_SUR) * 1000) / 1000;
/** « Objectifs (sur 4) » : l'espace insécable garde « (sur 4) » d'un tenant dans l'en-tête. */
const surLaNote = (titre: string) => `${titre} (sur\u00a0${NOTE_SUR})`;
const discret = (texte: string): CelluleDuClasseur => ({ texte, discret: true });

async function reperesDesFiches(
  tx: Tx,
  annee: number,
  ids: readonly string[],
): Promise<Map<string, ReperesDeLaFiche>> {
  if (ids.length === 0) return new Map();
  const { rows } = await tx.execute<{
    id: string;
    matricule: string | null;
    email: string | null;
    identite_figee: unknown;
    reservee: unknown;
    evaluateur_prenom: string | null;
    evaluateur_nom: string | null;
    evaluateur_matricule: string | null;
    evaluateur_email: string | null;
    evaluateur_poste: string | null;
  }>(sql`
    SELECT e.id, e.employee_number AS matricule, e.work_email AS email,
           f.identite_figee, f.reservee,
           pv.given_name AS evaluateur_prenom, pv.family_name AS evaluateur_nom,
           v.employee_number AS evaluateur_matricule, v.work_email AS evaluateur_email,
           av.position_title AS evaluateur_poste
      FROM employees e
      JOIN fiches_entretien f ON f.employee_id = e.id AND f.annee = ${annee}
      -- Transmise à la DCH, la fiche reste à qui l'a transmise (ADR-0289).
      LEFT JOIN employees v ON v.id = ${EVALUATEUR}
      LEFT JOIN persons pv ON pv.id = v.person_id
      LEFT JOIN assignments av ON av.employee_id = v.id AND av.validity @> CURRENT_DATE
     WHERE e.id = ANY(${`{${ids.join(',')}}`}::uuid[])`);
  return new Map(
    rows.map((r) => {
      const lue = r.identite_figee ? identiteFigeeSchema.safeParse(r.identite_figee) : null;
      const figee = lue?.success ? lue.data.agent : null;
      const reservee = r.reservee ? partieReserveeSchema.partial().safeParse(r.reservee) : null;
      const evaluateurDuJour =
        r.evaluateur_nom !== null
          ? { prenom: r.evaluateur_prenom ?? '', nom: r.evaluateur_nom, poste: r.evaluateur_poste }
          : null;
      // L'évaluateur figé garde son nom et son poste du jour. Son matricule
      // et son adresse ne sont pas figés : ce sont ceux de la personne qui a
      // transmis la fiche, quand les noms concordent ; sinon, rien plutôt
      // qu'un repère d'une autre personne.
      const evaluateur = figee ? figee.evaluateur : evaluateurDuJour;
      const memePersonne =
        evaluateur !== null &&
        evaluateurDuJour !== null &&
        comparable(nomComplet(evaluateur)) === comparable(nomComplet(evaluateurDuJour));
      return [
        r.id,
        {
          matricule: figee?.matricule ?? r.matricule,
          email: figee ? figee.email : r.email,
          evaluateur: evaluateur
            ? {
                nom: nomComplet(evaluateur),
                matricule: memePersonne ? r.evaluateur_matricule : null,
                email: memePersonne ? r.evaluateur_email : null,
                poste: evaluateur.poste ?? (memePersonne ? r.evaluateur_poste : null),
              }
            : null,
          comprehension: reservee?.success ? (reservee.data.comprehension ?? null) : null,
          tenue: reservee?.success ? (reservee.data.tenue ?? null) : null,
        },
      ] as const;
    }),
  );
}

async function reperesDesPersonnes(
  tx: Tx,
  ids: readonly string[],
): Promise<Map<string, ReperesDUnePersonne>> {
  if (ids.length === 0) return new Map();
  const { rows } = await tx.execute<{
    id: string;
    matricule: string | null;
    email: string | null;
    poste: string | null;
  }>(sql`
    SELECT e.id, e.employee_number AS matricule, e.work_email AS email,
           a.position_title AS poste
      FROM employees e
      LEFT JOIN assignments a ON a.employee_id = e.id AND a.validity @> CURRENT_DATE
     WHERE e.id = ANY(${`{${ids.join(',')}}`}::uuid[])`);
  return new Map(
    rows.map((r) => [r.id, { matricule: r.matricule, email: r.email, poste: r.poste }]),
  );
}

/** La synthèse générale du N+1 en toutes lettres : « Connaît parfaitement le poste de travail. » */
function enLettres(cle: 'comprehension' | 'tenue', niveau: Niveau | null): string | null {
  if (!niveau) return null;
  return SYNTHESE_GENERALE.find((s) => s.cle === cle)?.niveaux[niveau] ?? null;
}

/** Par direction, puis par nom et prénom. */
const parDirectionPuisNom = (
  a: { direction: string; nom: string; prenom: string },
  b: { direction: string; nom: string; prenom: string },
) =>
  a.direction.localeCompare(b.direction, 'fr') ||
  a.nom.localeCompare(b.nom, 'fr') ||
  a.prenom.localeCompare(b.prenom, 'fr');

function feuilleDeSynthese(
  fiches: readonly FicheDeLaSynthese[],
  reperes: Map<string, ReperesDeLaFiche>,
): FeuilleDuClasseur {
  const lignes = [...fiches]
    .map((f) => ({ f, direction: directionDeLaSynthese(f), nom: f.nom, prenom: f.prenom }))
    .sort(parDirectionPuisNom)
    .map(({ f, direction }): CelluleDuClasseur[] => {
      const r = reperes.get(f.employeeId);
      const note = (n: number | null | undefined) => (typeof n === 'number' ? auCentieme(n) : null);
      return [
        direction,
        nomComplet(f),
        r?.matricule ?? null,
        r?.email ?? null,
        f.poste,
        LIBELLES_DU_PERSONNEL[f.personnel],
        r?.evaluateur?.nom ?? null,
        r?.evaluateur?.matricule ?? null,
        r?.evaluateur?.email ?? null,
        r?.evaluateur?.poste ?? null,
        // Sans objectif, la note ne s'en calcule pas (ADR-0341).
        f.parts.objectifs ? note(f.parts.objectifs.n1) : discret('Aucun objectif'),
        note(f.parts.competences?.n1),
        f.encadre ? note(f.parts.manageriales?.n1) : discret('Sans objet'),
        note(f.note.n1),
        enLettres('comprehension', r?.comprehension ?? null),
        enLettres('tenue', r?.tenue ?? null),
      ];
    });
  return {
    nom: 'Synthèse',
    colonnesFigees: 2,
    colonnes: [
      { titre: 'Direction', largeur: 14 },
      { titre: 'Évalué', largeur: 32 },
      { titre: 'Matricule de l’évalué', largeur: 16 },
      { titre: 'Email de l’évalué', largeur: 36 },
      { titre: 'Fonction de l’évalué', largeur: 42 },
      { titre: 'Statut de l’évalué', largeur: 14 },
      { titre: 'Évaluateur', largeur: 32 },
      { titre: 'Matricule de l’évaluateur', largeur: 16 },
      { titre: 'Email de l’évaluateur', largeur: 36 },
      { titre: 'Fonction de l’évaluateur', largeur: 42 },
      { titre: surLaNote('Objectifs'), largeur: 14, format: 'note' },
      { titre: surLaNote('Compétences tech. et soft skills'), largeur: 18, format: 'note' },
      { titre: surLaNote('Capacités managériales'), largeur: 16, format: 'note' },
      { titre: surLaNote('Moyenne générale'), largeur: 16, format: 'note' },
      { titre: 'Compréhension du poste', largeur: 44 },
      { titre: 'Tenue du poste', largeur: 44 },
    ],
    lignes,
  };
}

/** Les dix compétences de tout le personnel, sans les capacités managériales (ADR-0425). */
const COMPETENCES_GENERALES = COMPETENCES.filter((c) => !c.manageriale);

/** La moyenne des notes connues, au centième ; `null` sans aucune. */
function moyenneAuCentieme(notes: readonly (number | null | undefined)[]): number | null {
  const connues = notes.filter((n): n is number => typeof n === 'number');
  return connues.length > 0
    ? auCentieme(connues.reduce((total, n) => total + n, 0) / connues.length)
    : null;
}

/**
 * « Direction » (ADR-0425) : une ligne par direction ou projet, par son
 * abrégé, comme la synthèse les range, dans l'ordre alphabétique. Ses
 * évalués, leur note obtenue moyenne et celle des compétences techniques et
 * soft skills, chez le N+1, comme la vue d'ensemble les montre ; puis la
 * moyenne de chacune des dix compétences, de A à D comptés 4 à 1. Les cinq
 * capacités managériales n'y sont pas.
 */
function feuilleDesDirections(fiches: readonly FicheDeLaSynthese[]): FeuilleDuClasseur {
  const parDirection = new Map<string, FicheDeLaSynthese[]>();
  for (const f of fiches) {
    const direction = directionDeLaSynthese(f);
    parDirection.set(direction, [...(parDirection.get(direction) ?? []), f]);
  }
  const lignes = [...parDirection.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'fr'))
    .map(([direction, groupe]): CelluleDuClasseur[] => [
      direction,
      groupe.length,
      moyenneAuCentieme(groupe.map((f) => f.note.n1)),
      moyenneAuCentieme(groupe.map((f) => f.parts.competences?.n1)),
      ...COMPETENCES_GENERALES.map((c) => {
        const comptes: ComptesDesNiveaux = { A: 0, B: 0, C: 0, D: 0 };
        for (const f of groupe) {
          const niveau = f.niveaux.n1[c.cle];
          if (niveau) comptes[niveau] += 1;
        }
        const m = moyenneDesComptes(comptes);
        return m === null ? null : auCentieme(m);
      }),
    ]);
  return {
    nom: 'Direction',
    colonnesFigees: 1,
    colonnes: [
      { titre: 'Direction ou projet', largeur: 18 },
      { titre: 'Évalués', largeur: 10, format: 'entier' },
      { titre: surLaNote('Note moyenne'), largeur: 14, format: 'note' },
      { titre: surLaNote('Compétences tech. et soft skills'), largeur: 18, format: 'note' },
      ...COMPETENCES_GENERALES.map((c) => ({
        titre: c.intitule,
        largeur: 18,
        format: 'note' as const,
      })),
    ],
    lignes,
  };
}

function feuilleDeManagement(
  directeurs: readonly DirecteurPercu[],
  reperes: Map<string, ReperesDUnePersonne>,
): FeuilleDuClasseur {
  const lignes = [...directeurs]
    .map((d) => ({
      d,
      direction: d.direction ?? d.directionNom ?? '',
      nom: d.nom,
      prenom: d.prenom,
    }))
    .sort(parDirectionPuisNom)
    .map(({ d, direction }): CelluleDuClasseur[] => {
      const r = reperes.get(d.employeeId);
      const parCompetence = COMPETENCES_DU_DIRECTEUR.map((c) => {
        const m = moyenneDesComptes(d.niveaux[c.cle]);
        return m === null ? null : enPart(m);
      });
      const moyenne = moyenneDesComptes(
        additionDesComptes(COMPETENCES_DU_DIRECTEUR.map((c) => d.niveaux[c.cle])),
      );
      return [
        nomComplet(d),
        r?.matricule ?? null,
        r?.email ?? null,
        r?.poste ?? null,
        // Une direction couverte par intérim le dit (ADR-0384).
        direction && d.interim ? `${direction} (intérim)` : direction || null,
        d.reponses,
        ...parCompetence,
        moyenne === null ? null : enPart(moyenne),
      ];
    });
  return {
    nom: 'Management',
    colonnesFigees: 1,
    colonnes: [
      { titre: 'Manager', largeur: 32 },
      { titre: 'Matricule', largeur: 16 },
      { titre: 'Email', largeur: 36 },
      { titre: 'Fonction', largeur: 42 },
      { titre: 'Direction', largeur: 22 },
      { titre: 'Réponses', largeur: 12, format: 'entier' },
      ...COMPETENCES_DU_DIRECTEUR.map((c) => ({
        titre: c.intitule,
        largeur: 18,
        format: 'pourCent' as const,
      })),
      { titre: 'Moyenne', largeur: 12, format: 'pourCent' },
    ],
    lignes,
  };
}

function feuillesDesFormations(
  fiches: readonly FicheDeLaSynthese[],
  reperes: Map<string, ReperesDeLaFiche>,
): FeuilleDuClasseur[] {
  const besoins = besoinsEnFormation(fiches);
  const parAgent = new Map(fiches.map((f) => [f.employeeId, f]));
  const resume: FeuilleDuClasseur = {
    nom: 'Formations',
    colonnesFigees: 1,
    colonnes: [
      { titre: 'Formation souhaitée', largeur: 52 },
      { titre: 'Récurrence', largeur: 14, format: 'entier' },
      { titre: 'Bénéficiaires', largeur: 44 },
    ],
    lignes: besoins.map((b) => [
      b.intitule,
      b.agents.length,
      b.agents.map((a) => `${nomComplet(a)} (${a.direction})`).join('\n'),
    ]),
  };
  const detail: FeuilleDuClasseur = {
    nom: 'Formations par agent',
    colonnesFigees: 1,
    colonnes: [
      { titre: 'Formation souhaitée', largeur: 52 },
      { titre: 'Bénéficiaire', largeur: 32 },
      { titre: 'Matricule', largeur: 16 },
      { titre: 'Direction', largeur: 14 },
      { titre: 'Fonction', largeur: 42 },
      { titre: 'Évaluateur', largeur: 32 },
    ],
    lignes: besoins.flatMap((b) =>
      b.agents.map((a): CelluleDuClasseur[] => {
        const r = reperes.get(a.employeeId);
        return [
          b.intitule,
          nomComplet(a),
          r?.matricule ?? null,
          a.direction,
          parAgent.get(a.employeeId)?.poste ?? null,
          r?.evaluateur?.nom ?? null,
        ];
      }),
    ),
  };
  return [resume, detail];
}

/** Les feuilles du classeur, dans leur ordre. */
export async function feuillesDeLaSynthese(
  tx: Tx,
  s: SyntheseDesEvaluations,
): Promise<FeuilleDuClasseur[]> {
  // L'une après l'autre : une transaction n'a qu'une connexion.
  const fiches = await reperesDesFiches(
    tx,
    s.annee,
    s.fiches.map((f) => f.employeeId),
  );
  const personnes = await reperesDesPersonnes(
    tx,
    s.directeurs.map((d) => d.employeeId),
  );
  return [
    feuilleDeSynthese(s.fiches, fiches),
    feuilleDesDirections(s.fiches),
    feuilleDeManagement(s.directeurs, personnes),
    ...feuillesDesFormations(s.fiches, fiches),
  ];
}

/** Le classeur de la synthèse, et le nom sous lequel il s'enregistre. */
export async function classeurDeLaSynthese(
  tx: Tx,
  s: SyntheseDesEvaluations,
): Promise<{ filename: string; xlsx: Buffer }> {
  const titre = `Synthèse des évaluations ${s.annee}`;
  return {
    filename: `${titre}.xlsx`,
    xlsx: classeurXlsx({
      titre,
      auteur: 'Direction du Capital Humain',
      feuilles: await feuillesDeLaSynthese(tx, s),
    }),
  };
}
