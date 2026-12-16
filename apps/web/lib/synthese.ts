import {
  additionDesComptes,
  comparable,
  COMPETENCES,
  COMPETENCES_DU_DIRECTEUR,
  LIBELLES_DES_PARTS,
  LIBELLES_DU_PERSONNEL,
  moyenneDesComptes,
  NIVEAUX,
  NOTE_SUR,
  PERSONNELS_DE_LA_FICHE,
  type ComptesDesNiveaux,
  type FicheDeLaSynthese,
  type DirecteurPercu,
  type PartDeLaNote,
  type PersonnelDeLaFiche,
} from '@teranga/contracts';

/* ────────────────────────────────────────────────────────────────
   Les calculs de la synthèse des évaluations (ADR-0332, ADR-0334), sur
   les fiches que l'API a lues : des moyennes, des comptes de niveaux, des
   écarts. Rien ne se recalcule côté serveur pour un filtre : la page
   filtre les fiches, puis compte.
   ──────────────────────────────────────────────────────────────── */

export const aucunCompte = (): ComptesDesNiveaux => ({ A: 0, B: 0, C: 0, D: 0 });

/** La moyenne des valeurs connues ; `null` sans aucune. */
export function moyenne(valeurs: readonly (number | null | undefined)[]): number | null {
  const connues = valeurs.filter((v): v is number => typeof v === 'number');
  return connues.length > 0 ? connues.reduce((s, v) => s + v, 0) / connues.length : null;
}

/** Le total des niveaux comptés. */
export const totalDes = (comptes: ComptesDesNiveaux) =>
  NIVEAUX.reduce((n, niveau) => n + comptes[niveau], 0);

/** À valoriser : une note obtenue supérieure à 3,5 sur 4 (ADR-0351). */
export const SEUIL_A_VALORISER = 3.5;
/** À accompagner : une note obtenue inférieure à 1,5 sur 4 (ADR-0351). */
export const SEUIL_A_ACCOMPAGNER = 1.5;

/**
 * Les objectifs sont atteints à partir de la note « Atteint » : 3 sur 4, et
 * « Dépassé » au-dessus (ADR-0339, ADR-0367).
 */
export const NOTE_DES_OBJECTIFS_ATTEINTS = 3;

/** Une note au centième, comme elle s'affiche. */
export const arrondi = (n: number) => Math.round(n * 100) / 100;

/**
 * L'écart entre deux notes : celle de l'agent moins celle du N+1, sur les
 * notes telles qu'elles s'affichent, pour que la soustraction se vérifie à
 * l'œil ; `null` sans les deux.
 */
export const ecartEntre = (agent: number | null | undefined, n1: number | null | undefined) =>
  agent != null && n1 != null ? arrondi(arrondi(agent) - arrondi(n1)) : null;

/** Le filtre de la page : une direction (son abrégé), une catégorie de personnel. */
export interface FiltreDeLaSynthese {
  direction: string | null;
  personnel: PersonnelDeLaFiche | null;
}

/** La direction d'une fiche, telle que le filtre la range. */
export const directionDe = (f: { direction: string | null; directionNom: string | null }) =>
  f.direction ?? f.directionNom ?? 'Sans direction';

export function filtrer(
  fiches: readonly FicheDeLaSynthese[],
  filtre: FiltreDeLaSynthese,
): FicheDeLaSynthese[] {
  return fiches.filter(
    (f) =>
      (filtre.direction === null || directionDe(f) === filtre.direction) &&
      (filtre.personnel === null || f.personnel === filtre.personnel),
  );
}

/** Les directions des fiches, par ordre alphabétique, chacune avec son nom entier. */
export function directionsDes(
  fiches: readonly FicheDeLaSynthese[],
): { abrege: string; nom: string | null }[] {
  const vues = new Map<string, string | null>();
  for (const f of fiches) {
    const abrege = directionDe(f);
    if (!vues.has(abrege)) vues.set(abrege, f.directionNom);
  }
  return [...vues.entries()]
    .map(([abrege, nom]) => ({ abrege, nom }))
    .sort((a, b) => a.abrege.localeCompare(b.abrege, 'fr'));
}

/** Les grands nombres d'un ensemble de fiches. */
export interface Chiffres {
  fiches: number;
  /** La note obtenue moyenne, chez le N+1. */
  note: number | null;
  /** La même, calculée sur les auto-évaluations. */
  auto: number | null;
  /** L'écart entre les deux moyennes. */
  ecart: number | null;
  /** Les fiches dont la moyenne des objectifs atteint 3, sur celles qui ont des objectifs. */
  objectifs: { atteints: number; sur: number };
}

export function chiffresDe(fiches: readonly FicheDeLaSynthese[]): Chiffres {
  const avecObjectifs = fiches.filter((f) => f.parts.objectifs?.n1 != null);
  const note = moyenne(fiches.map((f) => f.note.n1));
  const auto = moyenne(fiches.map((f) => f.note.agent));
  return {
    fiches: fiches.length,
    note,
    auto,
    ecart: ecartEntre(auto, note),
    objectifs: {
      atteints: avecObjectifs.filter((f) => f.parts.objectifs!.n1! >= NOTE_DES_OBJECTIFS_ATTEINTS)
        .length,
      sur: avecObjectifs.length,
    },
  };
}

/** Une compétence : combien de fois chaque niveau, et leur moyenne sur 4. */
export interface LigneDeNiveaux {
  cle: string;
  intitule: string;
  comptes: ComptesDesNiveaux;
  moyenne: number | null;
}

/** Les compétences de la grille, générales ou managériales, de la mieux à la moins bien notée. */
export function lignesDesCompetences(
  fiches: readonly FicheDeLaSynthese[],
  manageriales: boolean,
): LigneDeNiveaux[] {
  return COMPETENCES.filter((c) => (c.manageriale ?? false) === manageriales)
    .map((c) => {
      const comptes = aucunCompte();
      for (const f of fiches) {
        const niveau = f.niveaux.n1[c.cle];
        if (niveau) comptes[niveau] += 1;
      }
      return { cle: c.cle, intitule: c.intitule, comptes, moyenne: moyenneDesComptes(comptes) };
    })
    .filter((l) => totalDes(l.comptes) > 0)
    .sort((a, b) => (b.moyenne ?? 0) - (a.moyenne ?? 0));
}

/**
 * Les cinq capacités managériales d'une personne évaluée par les agents
 * de sa direction (ADR-0344, ADR-0346), dans l'ordre de la grille : d'une
 * carte à l'autre, chaque compétence garde sa place.
 */
export function lignesDuDirecteur(d: DirecteurPercu): LigneDeNiveaux[] {
  return COMPETENCES_DU_DIRECTEUR.map((c) => {
    const comptes = d.niveaux[c.cle];
    return { cle: c.cle, intitule: c.intitule, comptes, moyenne: moyenneDesComptes(comptes) };
  });
}

/** Toutes les réponses reçues par une personne évaluée, ses cinq capacités managériales réunies. */
export const comptesDuDirecteur = (d: DirecteurPercu): ComptesDesNiveaux =>
  additionDesComptes(COMPETENCES_DU_DIRECTEUR.map((c) => d.niveaux[c.cle]));

/** Un groupe de fiches, et ses grands nombres : une direction, une catégorie de personnel. */
export interface Groupe {
  cle: string;
  libelle: string;
  /** Le nom entier, quand le libellé est un abrégé. */
  nom?: string | null;
  chiffres: Chiffres;
}

export const groupesDuPersonnel = (fiches: readonly FicheDeLaSynthese[]): Groupe[] =>
  PERSONNELS_DE_LA_FICHE.map((p) => ({
    cle: p,
    libelle: p === 'cadre' ? 'Cadres' : `${LIBELLES_DU_PERSONNEL[p]}s`,
    chiffres: chiffresDe(fiches.filter((f) => f.personnel === p)),
  }));

/** Les directions, de la meilleure note obtenue moyenne à la moins bonne. */
export const groupesDesDirections = (fiches: readonly FicheDeLaSynthese[]): Groupe[] =>
  directionsDes(fiches)
    .map((d) => ({
      cle: d.abrege,
      libelle: d.abrege,
      nom: d.nom,
      chiffres: chiffresDe(fiches.filter((f) => directionDe(f) === d.abrege)),
    }))
    .sort((a, b) => (b.chiffres.note ?? 0) - (a.chiffres.note ?? 0));

/** La note obtenue et chacune de ses parties, vues par l'agent et par le N+1. */
export function partiesComparees(
  fiches: readonly FicheDeLaSynthese[],
): { cle: string; libelle: string; agent: number | null; n1: number | null }[] {
  const partie = (p: PartDeLaNote) => ({
    cle: p,
    libelle: LIBELLES_DES_PARTS[p],
    agent: moyenne(fiches.map((f) => f.parts[p]?.agent)),
    n1: moyenne(fiches.map((f) => f.parts[p]?.n1)),
  });
  return [
    {
      cle: 'note',
      libelle: 'Note obtenue',
      agent: moyenne(fiches.map((f) => f.note.agent)),
      n1: moyenne(fiches.map((f) => f.note.n1)),
    },
    partie('objectifs'),
    partie('competences'),
    // À part, pour les agents qui encadrent une équipe (ADR-0340).
    partie('manageriales'),
  ].filter((l) => l.agent !== null || l.n1 !== null);
}

/** Les fiches à valoriser, note obtenue supérieure à 3,5, de la meilleure à la moins bonne. */
export const aValoriser = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => f.note.n1 !== null && f.note.n1 > SEUIL_A_VALORISER)
    .sort((a, b) => b.note.n1! - a.note.n1!);

/** Les fiches à accompagner, note obtenue inférieure à 1,5, de la plus basse à la plus haute. */
export const aAccompagner = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => f.note.n1 !== null && f.note.n1 < SEUIL_A_ACCOMPAGNER)
    .sort((a, b) => a.note.n1! - b.note.n1!);

/** Un besoin en formation, et les agents pour qui un N+1 l'a noté. */
export interface BesoinEnFormation {
  cle: string;
  intitule: string;
  agents: { employeeId: string; prenom: string; nom: string; direction: string }[];
}

/** Un intitulé tel qu'il se compare : sans casse ni accents, sans blancs ni point en trop. */
const cleDuBesoin = (intitule: string) =>
  comparable(intitule)
    .replace(/\s+/g, ' ')
    .replace(/[\s.;:,!]+$/, '')
    .trim();

/**
 * Les besoins en formation exprimés sur les fiches (ADR-0367) : un même
 * intitulé, quelles que soient sa casse et ses accents, réunit ses agents ;
 * les besoins qui réunissent le plus d'agents d'abord, puis l'ordre
 * alphabétique.
 */
export function besoinsEnFormation(fiches: readonly FicheDeLaSynthese[]): BesoinEnFormation[] {
  const besoins = new Map<string, BesoinEnFormation>();
  for (const f of fiches) {
    for (const intitule of f.formations) {
      const cle = cleDuBesoin(intitule);
      if (!cle) continue;
      const besoin = besoins.get(cle) ?? { cle, intitule, agents: [] };
      if (!besoin.agents.some((a) => a.employeeId === f.employeeId)) {
        besoin.agents.push({
          employeeId: f.employeeId,
          prenom: f.prenom,
          nom: f.nom,
          direction: directionDe(f),
        });
      }
      besoins.set(cle, besoin);
    }
  }
  return [...besoins.values()].sort(
    (a, b) => b.agents.length - a.agents.length || a.intitule.localeCompare(b.intitule, 'fr'),
  );
}

/** Une ligne du classement : la fiche et son rang ; `null` sans note du N+1. */
export interface RangDuClassement {
  fiche: FicheDeLaSynthese;
  rang: number | null;
}

/**
 * Le classement des agents évalués (ADR-0368) : de la meilleure note
 * obtenue à la plus basse, puis par nom. Deux notes égales au centième, comme
 * elles s'affichent, partagent leur rang, et le rang suivant compte les ex
 * aequo (1, 2, 2, 4). Une fiche sans note du N+1 ferme la liste, sans rang.
 */
export function classement(fiches: readonly FicheDeLaSynthese[]): RangDuClassement[] {
  const notees = fiches
    .filter((f) => f.note.n1 !== null)
    .map((f) => ({ fiche: f, note: arrondi(f.note.n1!) }))
    .sort(
      (a, b) =>
        b.note - a.note ||
        a.fiche.nom.localeCompare(b.fiche.nom, 'fr') ||
        a.fiche.prenom.localeCompare(b.fiche.prenom, 'fr'),
    );
  const lignes: RangDuClassement[] = [];
  notees.forEach((l, i) => {
    const avant = notees[i - 1];
    lignes.push({
      fiche: l.fiche,
      rang: avant && avant.note === l.note ? lignes[i - 1]!.rang : i + 1,
    });
  });
  return [
    ...lignes,
    ...fiches.filter((f) => f.note.n1 === null).map((f) => ({ fiche: f, rang: null })),
  ];
}

// ──────────────────────────────────────────────── les nombres en lettres

/** Un nombre à la française, au centième près, sans zéro inutile : « 3,25 », « 2,5 », « 3 ». */
export const chiffre = (n: number, decimales = 2): string =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimales });

/** Un écart signé, avec le vrai signe moins : « +0,25 », « −0,5 », « 0 ». */
export function ecartEnChiffres(n: number): string {
  const a = arrondi(n);
  if (a === 0) return '0';
  return `${a > 0 ? '+' : '−'}${chiffre(Math.abs(a))}`;
}

/** Une part, en pour cent entier : « 45 % ». */
export const pourCent = (part: number, total: number): string =>
  `${total > 0 ? Math.round((part / total) * 100) : 0}\u202f%`;

/**
 * Une note sur 4 en pour cent, au dixième près et sans zéro inutile : 3,024
 * donne « 75,6 % », 1 donne « 25 % », 4 donne « 100 % » (ADR-0376).
 */
export const noteEnPourCent = (note: number): string =>
  `${chiffre((note / NOTE_SUR) * 100, 1)}\u202f%`;
