import {
  additionDesComptes,
  COMPETENCES,
  COMPETENCES_DU_DIRECTEUR,
  LIBELLES_DES_PARTS,
  LIBELLES_DU_PERSONNEL,
  MOYENNE_D_ATTEINTE,
  moyenneDesComptes,
  NIVEAUX,
  PERSONNELS_DE_LA_FICHE,
  type ComptesDesNiveaux,
  type FicheDeLaSynthese,
  type DirecteurPercu,
  type NotesComparees,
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

/**
 * À valoriser : une note obtenue supérieure à 3,6 sur 4, soit 90 % de la note
 * (ADR-0335, ADR-0338).
 */
export const SEUIL_A_VALORISER = 3.6;
/** À accompagner : une note obtenue inférieure à 2,4 sur 4, soit 60 % (ADR-0335, ADR-0338). */
export const SEUIL_A_ACCOMPAGNER = 2.4;
/** À 0,2 point près, l'agent et le N+1 s'accordent (ADR-0338). */
export const ECART_PROCHE = 0.2;

/** Une note au centième, comme elle s'affiche. */
export const arrondi = (n: number) => Math.round(n * 100) / 100;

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
  /** Les fiches dont la moyenne des objectifs atteint 2, sur celles qui ont des objectifs. */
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

/** Les fiches à valoriser, note obtenue supérieure à 3,6, de la meilleure à la moins bonne. */
export const aValoriser = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => f.note.n1 !== null && f.note.n1 > SEUIL_A_VALORISER)
    .sort((a, b) => b.note.n1! - a.note.n1!);

/** Les fiches à accompagner, note obtenue inférieure à 2,4, de la plus basse à la plus haute. */
export const aAccompagner = (fiches: readonly FicheDeLaSynthese[]) =>
  fiches
    .filter((f) => f.note.n1 !== null && f.note.n1 < SEUIL_A_ACCOMPAGNER)
    .sort((a, b) => a.note.n1! - b.note.n1!);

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
