import {
  additionDesComptes,
  COMPETENCES,
  COMPETENCES_DU_N1,
  LIBELLES_DES_PARTS,
  LIBELLES_DU_PERSONNEL,
  MOYENNE_D_ATTEINTE,
  moyenneDesComptes,
  NIVEAUX,
  PERSONNELS_DE_LA_FICHE,
  type ComptesDesNiveaux,
  type FicheDeLaSynthese,
  type ManagerPercu,
  type NotesComparees,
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

/** À valoriser : une note obtenue plus proche d'Excellent que de Satisfaisant. */
export const SEUIL_A_VALORISER = 87.5;
/** À accompagner : une note obtenue plus proche d'À améliorer que de Satisfaisant. */
export const SEUIL_A_ACCOMPAGNER = 62.5;
/** À cinq points près, l'agent et le N+1 s'accordent. */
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

/** Une compétence : combien de fois chaque niveau, et leur moyenne sur 100. */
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

/** Les sept compétences de l'évaluation des N+1, sur l'ensemble des N+1, de la mieux à la moins bien vue. */
export function lignesDeLAvisDesAgents(managers: readonly ManagerPercu[]): LigneDeNiveaux[] {
  return COMPETENCES_DU_N1.map((c) => {
    const comptes = additionDesComptes(managers.map((m) => m.niveaux[c.cle]));
    return { cle: c.cle, intitule: c.intitule, comptes, moyenne: moyenneDesComptes(comptes) };
  }).sort((a, b) => (b.moyenne ?? 0) - (a.moyenne ?? 0));
}

/** Toutes les réponses reçues par un N+1, ses sept compétences réunies. */
export const comptesDuN1 = (m: ManagerPercu): ComptesDesNiveaux =>
  additionDesComptes(COMPETENCES_DU_N1.map((c) => m.niveaux[c.cle]));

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
  const partie = (p: 'objectifs' | 'competences' | 'manageriales') => ({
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
    partie('manageriales'),
  ].filter((l) => l.agent !== null || l.n1 !== null);
}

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

/** Le nombre de compétences qu'un N+1 a jugées excellentes sur une fiche. */
export const excellentes = (f: FicheDeLaSynthese) =>
  Object.values(f.niveaux.n1).filter((n) => n === 'A').length;

// ──────────────────────────────────────────────── les nombres en lettres

/** Un nombre à la française, au dixième près, sans zéro inutile : « 72,5 », « 80 ». */
export const chiffre = (n: number, decimales = 1): string =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimales });

/** Un écart signé, avec le vrai signe moins : « +6,9 », « −2,5 », « 0 ». */
export function ecartEnChiffres(n: number): string {
  const a = arrondi(n);
  if (a === 0) return '0';
  return `${a > 0 ? '+' : '−'}${chiffre(Math.abs(a))}`;
}

/** Une part, en pour cent entier : « 45 % ». */
export const pourCent = (part: number, total: number): string =>
  `${total > 0 ? Math.round((part / total) * 100) : 0}\u202f%`;
