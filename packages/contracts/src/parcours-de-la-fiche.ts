/* ────────────────────────────────────────────────────────────────
   Le parcours d'une fiche de l'année, tel que la DCH le suit (ADR-0347) :
   où en est l'évaluation de l'agent, en une phrase, et depuis quand ; puis
   le chemin en quatre étapes, de l'auto-évaluation à la transmission à la
   DCH. Tout se déduit des jours que la fiche garde : une seule règle, ici,
   pour la fiche de suivi et pour ses tests.
   ──────────────────────────────────────────────────────────────── */

/** Les jours que la fiche garde de son parcours, AAAA-MM-JJ ; `null` : pas encore. */
export interface FaitsDuParcours {
  /** L'auto-évaluation transmise au N+1 ; `null` aussi après une reprise (ADR-0296). */
  autoTransmiseLe: string | null;
  /** Le N+1 a écrit sur la fiche d'évaluation : l'évaluation ou la partie réservée. */
  evaluationCommencee: boolean;
  /** L'évaluation transmise à l'agent, pour validation. */
  evaluationTransmiseLe: string | null;
  /** Et au N+2, le même jour, quand le N+1 l'a choisi (ADR-0278). */
  envoyeeAuN2Le: string | null;
  /** La validation de l'agent. */
  valideeLe: string | null;
  /** La validation du N+2 : ses commentaires transmis au N+1, avec ou sans un mot. */
  commentairesDuN2Le: string | null;
  /** Le N+1 a repris la fiche au N+2, qui ne l'avait pas encore validée. */
  repriseAuN2Le: string | null;
  /** La fiche transmise à la DCH. */
  transmiseALaDCHLe: string | null;
}

/**
 * Où en est la fiche, dans les mots de la DCH (ADR-0347). La validation se
 * dit d'ordinaire de l'agent et du N+2 ensemble ; de l'un des deux
 * seulement quand l'autre a déjà validé ou n'y prend pas part : sans N+2
 * (les personnes qui dirigent une direction), ou sans envoi au N+2.
 */
export const STATUTS_DE_LA_FICHE = {
  auto_en_cours: 'Auto-évaluation en cours',
  chez_le_n1: 'Chez le N+1 pour évaluation',
  evaluation_en_cours: 'Évaluation en cours',
  validation_par_l_agent_et_le_n2: 'En attente de l’agent et du N+2 pour validation',
  validation_par_l_agent: 'En attente de l’agent pour validation',
  validation_par_le_n2: 'En attente du N+2 pour validation',
  transmission: 'En attente du N+1 pour transmission à la DCH',
  transmise: 'Transmis à la DCH',
} as const;
export type StatutDeLaFiche = keyof typeof STATUTS_DE_LA_FICHE;

/** Qui la fiche attend : l'agent, son N+1, son N+2. */
export type PartieDeLaFiche = 'agent' | 'n1' | 'n2';

/** Une étape du parcours : faite, en cours ou à venir. */
export type EtatDeLEtape = 'faite' | 'en_cours' | 'a_venir';

/** Un fait d'une étape : ce qui s'est passé, et quand ; ou ce qui reste attendu. */
export interface FaitDeLEtape {
  /** « Transmise au N+1 », « Validation de l’agent ». */
  texte: string;
  /** AAAA-MM-JJ : le jour du fait ; `null` : il est encore attendu. */
  le: string | null;
}

export interface EtapeDuParcours {
  cle: 'auto' | 'evaluation' | 'validation' | 'transmission';
  titre: string;
  etat: EtatDeLEtape;
  /** Dans l'ordre ; vide tant que rien ne s'y est passé. */
  faits: FaitDeLEtape[];
}

export interface ParcoursDeLaFiche {
  statut: StatutDeLaFiche;
  /** Le statut en toutes lettres, tel que la DCH le lit. */
  libelle: string;
  /**
   * AAAA-MM-JJ : depuis quand la fiche attend qui elle attend ; le jour de
   * sa transmission, une fois transmise. `null` : sans date connue (le N+1
   * ne date pas son premier mot, l'agent pas le premier du sien).
   */
  depuis: string | null;
  /** Qui la fiche attend ; personne une fois transmise. */
  attend: PartieDeLaFiche[];
  etapes: EtapeDuParcours[];
}

/** Le plus tardif de plusieurs jours AAAA-MM-JJ ; `null` sans aucun. */
const dernierDe = (...jours: (string | null)[]): string | null =>
  jours.reduce<string | null>((d, j) => (j !== null && (d === null || j > d) ? j : d), null);

/**
 * Le parcours de la fiche, de ses faits. `avecN2` : l'agent a un N+2, la
 * personne qui a reçu la fiche ou qui la recevrait. Tant que l'évaluation
 * n'est pas transmise, la validation annoncée attend le N+2 aussi ;
 * ensuite, seulement quand la fiche a été envoyée au N+2.
 */
export function parcoursDeLaFiche(
  f: FaitsDuParcours,
  { avecN2 }: { avecN2: boolean },
): ParcoursDeLaFiche {
  const envoyee = f.envoyeeAuN2Le !== null;
  // Le N+2 a la fiche et ne l'a ni validée, ni rendue au N+1 qui l'a reprise.
  const chezLeN2 = envoyee && f.commentairesDuN2Le === null && f.repriseAuN2Le === null;
  const statut: StatutDeLaFiche = f.transmiseALaDCHLe
    ? 'transmise'
    : !f.autoTransmiseLe
      ? 'auto_en_cours'
      : !f.evaluationTransmiseLe
        ? f.evaluationCommencee
          ? 'evaluation_en_cours'
          : 'chez_le_n1'
        : !f.valideeLe
          ? chezLeN2
            ? 'validation_par_l_agent_et_le_n2'
            : 'validation_par_l_agent'
          : chezLeN2
            ? 'validation_par_le_n2'
            : 'transmission';

  const depuis: Record<StatutDeLaFiche, string | null> = {
    auto_en_cours: null,
    chez_le_n1: f.autoTransmiseLe,
    evaluation_en_cours: null,
    validation_par_l_agent_et_le_n2: f.evaluationTransmiseLe,
    validation_par_l_agent: f.evaluationTransmiseLe,
    validation_par_le_n2: f.envoyeeAuN2Le,
    // Revenue au N+1 : du dernier des deux, l'agent ou le N+2.
    transmission: dernierDe(f.valideeLe, f.commentairesDuN2Le, f.repriseAuN2Le),
    transmise: f.transmiseALaDCHLe,
  };
  const attend: Record<StatutDeLaFiche, PartieDeLaFiche[]> = {
    auto_en_cours: ['agent'],
    chez_le_n1: ['n1'],
    evaluation_en_cours: ['n1'],
    validation_par_l_agent_et_le_n2: ['agent', 'n2'],
    validation_par_l_agent: ['agent'],
    validation_par_le_n2: ['n2'],
    transmission: ['n1'],
    transmise: [],
  };

  const enValidation =
    statut === 'validation_par_l_agent_et_le_n2' ||
    statut === 'validation_par_l_agent' ||
    statut === 'validation_par_le_n2';
  // Avant la transmission, le N+2 qui recevrait la fiche ; après, le N+2 qui l'a reçue.
  const n2DansLaValidation = f.evaluationTransmiseLe === null ? avecN2 : envoyee;

  const etapes: EtapeDuParcours[] = [
    {
      cle: 'auto',
      titre: 'Auto-évaluation',
      etat: f.autoTransmiseLe ? 'faite' : 'en_cours',
      faits: f.autoTransmiseLe ? [{ texte: 'Transmise au N+1', le: f.autoTransmiseLe }] : [],
    },
    {
      cle: 'evaluation',
      titre: 'Évaluation par le N+1',
      etat: f.evaluationTransmiseLe ? 'faite' : f.autoTransmiseLe ? 'en_cours' : 'a_venir',
      faits: f.evaluationTransmiseLe
        ? [
            {
              texte: envoyee ? 'Transmise à l’agent et au N+2' : 'Transmise à l’agent',
              le: f.evaluationTransmiseLe,
            },
          ]
        : [],
    },
    {
      cle: 'validation',
      titre: n2DansLaValidation ? 'Validation par l’agent et le N+2' : 'Validation par l’agent',
      etat: !f.evaluationTransmiseLe ? 'a_venir' : enValidation ? 'en_cours' : 'faite',
      faits: !f.evaluationTransmiseLe
        ? []
        : [
            f.valideeLe
              ? { texte: 'Validée par l’agent', le: f.valideeLe }
              : { texte: 'Validation de l’agent', le: null },
            ...(envoyee
              ? [
                  f.commentairesDuN2Le
                    ? { texte: 'Validée par le N+2', le: f.commentairesDuN2Le }
                    : f.repriseAuN2Le
                      ? { texte: 'Reprise au N+2 par le N+1', le: f.repriseAuN2Le }
                      : { texte: 'Validation du N+2', le: null },
                ]
              : []),
          ],
    },
    {
      cle: 'transmission',
      titre: 'Transmission à la DCH',
      etat: f.transmiseALaDCHLe ? 'faite' : statut === 'transmission' ? 'en_cours' : 'a_venir',
      faits: f.transmiseALaDCHLe ? [{ texte: 'Transmise à la DCH', le: f.transmiseALaDCHLe }] : [],
    },
  ];

  return {
    statut,
    libelle: STATUTS_DE_LA_FICHE[statut],
    depuis: depuis[statut],
    attend: attend[statut],
    etapes,
  };
}
