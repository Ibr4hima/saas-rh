import {
  additionDesComptes,
  COMPETENCES,
  COMPETENCES_DU_N1,
  LIBELLES_DU_PERSONNEL,
  MOYENNE_D_ATTEINTE,
  moyenneDesComptes,
  NIVEAUX,
  PERSONNELS_DE_LA_FICHE,
  type ComptesDesNiveaux,
  type FicheDeLaSynthese,
  type ManagerPercu,
  type Niveau,
  type NotesComparees,
  type PersonnelDeLaFiche,
} from '@teranga/contracts';

/* ────────────────────────────────────────────────────────────────
   Les calculs de la synthèse des évaluations (ADR-0332), sur les fiches
   que l'API a lues : des moyennes, des comptes de niveaux, des écarts.
   Rien ne se recalcule côté serveur pour un filtre : la page filtre les
   fiches, puis compte.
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

/**
 * Le niveau le plus proche d'une note sur 100 : A dès 87,5, B dès 62,5, C
 * dès 37,5, D en dessous, à mi-chemin des points de chaque lettre.
 */
export function niveauDeLaNote(note: number): Niveau {
  if (note >= 87.5) return 'A';
  if (note >= 62.5) return 'B';
  if (note >= 37.5) return 'C';
  return 'D';
}

/** À valoriser : une note obtenue plus proche d'Excellent que de Satisfaisant. */
export const SEUIL_A_VALORISER = 87.5;
/** À accompagner : une note obtenue plus proche d'À améliorer que de Satisfaisant. */
export const SEUIL_A_ACCOMPAGNER = 62.5;
/** En deçà de cinq points d'écart, l'agent et le N+1 se rejoignent. */
export const ECART_PROCHE = 5;

/** Une note au dixième, comme elle s'affiche. */
export const arrondi = (n: number) => Math.round(n * 10) / 10;

/**
 * L'écart entre deux notes : celle de l'agent moins celle du N+1, sur les
 * notes telles qu'elles s'affichent, pour que la soustraction se vérifie à
 * l'œil ; `null` sans les deux.
 */
export const ecartEntre = (agent: number | null | undefined, n1: number | null | undefined) =>
  agent != null && n1 != null ? arrondi(arrondi(agent) - arrondi(n1)) : null;

/** L'écart d'une note vue des deux côtés. */
export const ecartDe = (n: NotesComparees | undefined): number | null =>
  n ? ecartEntre(n.agent, n.n1) : null;

/** Le filtre de la page : une direction (son abrégé), une catégorie de personnel. */
export interface FiltreDeLaSynthese {
  direction: string | null;
  personnel: PersonnelDeLaFiche | null;
}

/** La direction d'une fiche, telle que le filtre et la carte de chaleur la rangent. */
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
  /** Les fiches dont la moyenne des objectifs atteint 50, sur celles qui ont des objectifs. */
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
      atteints: avecObjectifs.filter((f) => f.parts.objectifs!.n1! >= MOYENNE_D_ATTEINTE).length,
      sur: avecObjectifs.length,
    },
  };
}

/** Une compétence dans la synthèse : ses niveaux chez le N+1, et ce que l'agent s'est donné. */
export interface LigneDeNiveaux {
  cle: string;
  intitule: string;
  comptes: ComptesDesNiveaux;
  /** La moyenne sur 100 des niveaux comptés. */
  moyenne: number | null;
  /** La moyenne des niveaux que les agents se sont donnés, s'il y a lieu. */
  auto: number | null;
}

/**
 * Les compétences de la grille, générales ou managériales, de la mieux
 * notée à la moins bien notée par le N+1.
 */
export function lignesDesCompetences(
  fiches: readonly FicheDeLaSynthese[],
  manageriales: boolean,
): LigneDeNiveaux[] {
  return COMPETENCES.filter((c) => (c.manageriale ?? false) === manageriales)
    .map((c) => {
      const comptes = aucunCompte();
      const auto = aucunCompte();
      for (const f of fiches) {
        const n1 = f.niveaux.n1[c.cle];
        if (n1) comptes[n1] += 1;
        const agent = f.niveaux.agent[c.cle];
        if (agent) auto[agent] += 1;
      }
      return {
        cle: c.cle,
        intitule: c.intitule,
        comptes,
        moyenne: moyenneDesComptes(comptes),
        auto: moyenneDesComptes(auto),
      };
    })
    .filter((l) => totalDes(l.comptes) > 0)
    .sort((a, b) => (b.moyenne ?? 0) - (a.moyenne ?? 0));
}

/** La moyenne du N+1 d'une compétence de la grille, sur des fiches ; `null` sans niveau. */
export function moyenneDeLaCompetence(
  fiches: readonly FicheDeLaSynthese[],
  cle: (typeof COMPETENCES)[number]['cle'],
): number | null {
  const comptes = aucunCompte();
  for (const f of fiches) {
    const n = f.niveaux.n1[cle];
    if (n) comptes[n] += 1;
  }
  return moyenneDesComptes(comptes);
}

/** Les sept compétences de l'évaluation des N+1, tous N+1 réunis, de la mieux à la moins bien vue. */
export function lignesDeLAvisDesAgents(managers: readonly ManagerPercu[]): LigneDeNiveaux[] {
  return COMPETENCES_DU_N1.map((c) => {
    const comptes = additionDesComptes(managers.map((m) => m.niveaux[c.cle]));
    return {
      cle: c.cle,
      intitule: c.intitule,
      comptes,
      moyenne: moyenneDesComptes(comptes),
      auto: null,
    };
  }).sort((a, b) => (b.moyenne ?? 0) - (a.moyenne ?? 0));
}

/** Toutes les réponses reçues par un N+1, ses sept compétences réunies. */
export const comptesDuN1 = (m: ManagerPercu): ComptesDesNiveaux =>
  additionDesComptes(COMPETENCES_DU_N1.map((c) => m.niveaux[c.cle]));

/** Les notes obtenues d'un ensemble de fiches, rangées par niveau le plus proche. */
export function niveauxDesNotes(fiches: readonly FicheDeLaSynthese[]): ComptesDesNiveaux {
  const comptes = aucunCompte();
  for (const f of fiches) if (f.note.n1 !== null) comptes[niveauDeLaNote(f.note.n1)] += 1;
  return comptes;
}

/** Un groupe de fiches comparé aux autres : les cadres, les non-cadres. */
export interface Groupe {
  cle: string;
  libelle: string;
  chiffres: Chiffres;
  niveaux: ComptesDesNiveaux;
  parts: {
    objectifs: NotesComparees;
    competences: NotesComparees;
    manageriales: NotesComparees;
  };
}

const partsMoyennes = (fiches: readonly FicheDeLaSynthese[]): Groupe['parts'] => {
  const part = (p: 'objectifs' | 'competences' | 'manageriales'): NotesComparees => ({
    agent: moyenne(fiches.map((f) => f.parts[p]?.agent)),
    n1: moyenne(fiches.map((f) => f.parts[p]?.n1)),
  });
  return {
    objectifs: part('objectifs'),
    competences: part('competences'),
    manageriales: part('manageriales'),
  };
};

export function groupesDuPersonnel(fiches: readonly FicheDeLaSynthese[]): Groupe[] {
  return PERSONNELS_DE_LA_FICHE.map((p) => {
    const du = fiches.filter((f) => f.personnel === p);
    return {
      cle: p,
      libelle: p === 'cadre' ? 'Cadres' : `${LIBELLES_DU_PERSONNEL[p]}s`,
      chiffres: chiffresDe(du),
      niveaux: niveauxDesNotes(du),
      parts: partsMoyennes(du),
    };
  });
}

/** L'écart de l'agent et du N+1 : les notes de chaque partie, en moyenne, sur des fiches. */
export const partsDe = partsMoyennes;

/** Le sens d'un écart : l'agent se note plus haut, plus bas, ou comme le N+1. */
export type SensDeLEcart = 'plus_haut' | 'proche' | 'plus_bas';

export const sensDe = (ecart: number): SensDeLEcart =>
  ecart > ECART_PROCHE ? 'plus_haut' : ecart < -ECART_PROCHE ? 'plus_bas' : 'proche';

export function sensDesEcarts(fiches: readonly FicheDeLaSynthese[]): Record<SensDeLEcart, number> {
  const sens: Record<SensDeLEcart, number> = { plus_haut: 0, proche: 0, plus_bas: 0 };
  for (const f of fiches) {
    const e = ecartDe(f.note);
    if (e !== null) sens[sensDe(e)] += 1;
  }
  return sens;
}

/** Les fiches à valoriser, de la meilleure note à la moins bonne. */
export const aValoriser = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => f.note.n1 !== null && f.note.n1 >= SEUIL_A_VALORISER)
    .sort((a, b) => b.note.n1! - a.note.n1!);

/** Pourquoi accompagner un agent : sa note, ses objectifs, ses compétences non acceptables. */
export function raisonsDAccompagner(f: FicheDeLaSynthese): string[] {
  const raisons: string[] = [];
  if (f.note.n1 !== null && f.note.n1 < SEUIL_A_ACCOMPAGNER) raisons.push('Note sous 62,5');
  const objectifs = f.parts.objectifs?.n1;
  if (objectifs != null && objectifs < MOYENNE_D_ATTEINTE) raisons.push('Objectifs non atteints');
  const nonAcceptables = Object.values(f.niveaux.n1).filter((n) => n === 'D').length;
  if (nonAcceptables > 0) {
    raisons.push(
      nonAcceptables === 1
        ? 'Une compétence non acceptable'
        : `${nonAcceptables} compétences non acceptables`,
    );
  }
  return raisons;
}

/** Les fiches à accompagner, de la note la plus basse à la plus haute. */
export const aAccompagner = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => raisonsDAccompagner(f).length > 0)
    .sort((a, b) => (a.note.n1 ?? 0) - (b.note.n1 ?? 0));

/**
 * Les compétences à travailler d'une fiche : celles que le N+1 juge non
 * acceptables, puis celles à améliorer, dans l'ordre de la grille.
 */
export function aTravailler(f: FicheDeLaSynthese): string[] {
  const de = (niveau: Niveau) =>
    COMPETENCES.filter((c) => f.niveaux.n1[c.cle] === niveau).map((c) => c.intitule);
  return [...de('D'), ...de('C')];
}

/** Le nombre de compétences qu'un N+1 a jugées excellentes sur une fiche. */
export const excellentes = (f: FicheDeLaSynthese) =>
  Object.values(f.niveaux.n1).filter((n) => n === 'A').length;

// ──────────────────────────────────────────────── les nombres en lettres

/** Un nombre à la française, au dixième près, sans zéro inutile : « 72,5 », « 80 ». */
export const chiffre = (n: number, decimales = 1): string =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimales });

/** Un écart signé, avec le vrai signe moins : « +6,9 », « −2,5 », « 0 ». */
export function ecartEnChiffres(n: number): string {
  const arrondi = Math.round(n * 10) / 10;
  if (arrondi === 0) return '0';
  return `${arrondi > 0 ? '+' : '−'}${chiffre(Math.abs(arrondi))}`;
}

/** Une part, en pour cent entier : « 45 % ». */
export const pourCent = (part: number, total: number): string =>
  `${total > 0 ? Math.round((part / total) * 100) : 0}\u202f%`;
