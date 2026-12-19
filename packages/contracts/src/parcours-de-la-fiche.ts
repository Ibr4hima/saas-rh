/* ────────────────────────────────────────────────────────────────
   Le parcours d'une fiche de l'année, tel que la DCH le suit (ADR-0347) :
   où en est l'évaluation de l'agent, en une phrase, et depuis quand ; puis
   le chemin, de l'auto-évaluation à la transmission à la DCH, par la
   validation de l'agent et du N+1, et par le N+2 quand le N+1 lui envoie
   la fiche (ADR-0417). Tout se déduit des jours que la fiche garde : une
   seule règle, ici, pour la fiche de suivi et pour ses tests.
   ──────────────────────────────────────────────────────────────── */

/** Les jours que la fiche garde de son parcours, AAAA-MM-JJ ; `null` : pas encore. */
export interface FaitsDuParcours {
  /** L'auto-évaluation transmise au N+1 ; `null` aussi après une reprise (ADR-0296). */
  autoTransmiseLe: string | null;
  /** Le N+1 a écrit sur la fiche d'évaluation : l'évaluation ou la partie réservée. */
  evaluationCommencee: boolean;
  /** L'évaluation transmise à l'agent, pour signature. */
  evaluationTransmiseLe: string | null;
  /** La validation de l'agent. */
  valideeLe: string | null;
  /** La validation de la partie réservée par le N+1 : sa signature (ADR-0417). */
  reserveeValideeLe: string | null;
  /**
   * Le N+1 envoie la fiche au N+2 une fois signée par l'agent et par le N+1 :
   * son choix, à la transmission pour signature (ADR-0417).
   */
  n2ApresSignature: boolean;
  /** L'arrivée de la fiche chez le N+2, signée par l'agent et par le N+1 (ADR-0417). */
  envoyeeAuN2Le: string | null;
  /**
   * Le N+2 a transmis la fiche, avec ou sans un mot : à la DCH (ADR-0417) ;
   * avant l'ADR-0417, au N+1.
   */
  commentairesDuN2Le: string | null;
  /** Le N+1 a repris la fiche au N+2, ou renoncé à la lui envoyer (ADR-0417). */
  repriseAuN2Le: string | null;
  /** La fiche transmise à la DCH. */
  transmiseALaDCHLe: string | null;
  /**
   * Les objectifs corrigés par un import de la DCH, la fiche déjà commencée
   * (ADR-0441) : la fiche revient à l'agent quand des objectifs s'ajoutent,
   * puis refait son parcours.
   */
  objectifsCorrigesLe: string | null;
  /** Les jours du parcours que la fiche a quitté, rendue à l'agent par la correction. */
  avantLaCorrection: AvantLaCorrection | null;
}

/**
 * L'historique d'une fiche rendue à l'agent par une correction des
 * objectifs (ADR-0441) : les jours de son parcours d'avant, la plus
 * ancienne de chaque étape quand plusieurs corrections se suivent.
 */
export type AvantLaCorrection = Partial<
  Record<
    | 'autoTransmiseLe'
    | 'evaluationTransmiseLe'
    | 'valideeLe'
    | 'commentairesDuN2Le'
    | 'transmiseALaDCHLe',
    string
  >
>;

/** Ce que l'historique dit de chaque jour, sous l'étape où il s'est passé. */
const AVANT_LA_CORRECTION: Record<keyof AvantLaCorrection, string> = {
  autoTransmiseLe: 'Transmise au N+1 avant la correction',
  evaluationTransmiseLe: 'Transmise à l’agent avant la correction',
  valideeLe: 'Validée par l’agent avant la correction',
  commentairesDuN2Le: 'Transmise par le N+2 avant la correction',
  transmiseALaDCHLe: 'Transmise à la DCH avant la correction',
};

/**
 * Les faits d'une étape, après ceux de son historique (ADR-0441) : les
 * jours d'avant la correction précèdent ceux qui la suivent.
 */
function avecLHistorique(
  f: FaitsDuParcours,
  jours: readonly (keyof AvantLaCorrection)[],
  faits: readonly FaitDeLEtape[],
): FaitDeLEtape[] {
  const avant = jours.flatMap((j) => {
    const le = f.avantLaCorrection?.[j];
    return le ? [{ texte: AVANT_LA_CORRECTION[j], le }] : [];
  });
  return [...avant, ...faits];
}

/**
 * Où en est la fiche, dans les mots de la DCH (ADR-0347). Transmise pour
 * signature, elle attend la validation de l'agent et celle de la partie
 * réservée par le N+1, dans l'ordre que chacun veut ; validée des deux, elle
 * part au N+2 quand le N+1 l'a choisi, sinon à la DCH (ADR-0417).
 */
export const STATUTS_DE_LA_FICHE = {
  auto_en_cours: 'Auto-évaluation en cours',
  chez_le_n1: 'Chez le N+1 pour évaluation',
  evaluation_en_cours: 'Évaluation en cours',
  validation_par_l_agent_et_le_n1: 'En attente de l’agent et du N+1 pour validation',
  validation_par_l_agent: 'En attente de l’agent pour validation',
  validation_par_le_n1: 'En attente du N+1 pour validation',
  chez_le_n2: 'Chez le N+2 pour commentaires',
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
  cle: 'auto' | 'evaluation' | 'validation' | 'n2' | 'transmission';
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

/**
 * Le parcours de la fiche, de ses faits : l'étape du N+2 n'y paraît que
 * quand le N+1 lui envoie la fiche (ADR-0417).
 */
export function parcoursDeLaFiche(f: FaitsDuParcours): ParcoursDeLaFiche {
  // Arrivée chez le N+2, qui ne l'a ni transmise, ni rendue au N+1 qui l'a reprise.
  const chezLeN2 =
    f.envoyeeAuN2Le !== null && f.commentairesDuN2Le === null && f.repriseAuN2Le === null;
  const statut: StatutDeLaFiche = f.transmiseALaDCHLe
    ? 'transmise'
    : !f.autoTransmiseLe
      ? 'auto_en_cours'
      : !f.evaluationTransmiseLe
        ? f.evaluationCommencee
          ? 'evaluation_en_cours'
          : 'chez_le_n1'
        : chezLeN2
          ? 'chez_le_n2'
          : !f.valideeLe
            ? f.reserveeValideeLe
              ? 'validation_par_l_agent'
              : 'validation_par_l_agent_et_le_n1'
            : 'validation_par_le_n1';

  const depuis: Record<StatutDeLaFiche, string | null> = {
    auto_en_cours: null,
    chez_le_n1: f.autoTransmiseLe,
    evaluation_en_cours: null,
    validation_par_l_agent_et_le_n1: f.evaluationTransmiseLe,
    validation_par_l_agent: f.evaluationTransmiseLe,
    // Validée par l'agent : la fiche n'attend plus que le N+1.
    validation_par_le_n1: f.valideeLe,
    chez_le_n2: f.envoyeeAuN2Le,
    transmise: f.transmiseALaDCHLe,
  };
  const attend: Record<StatutDeLaFiche, PartieDeLaFiche[]> = {
    auto_en_cours: ['agent'],
    chez_le_n1: ['n1'],
    evaluation_en_cours: ['n1'],
    validation_par_l_agent_et_le_n1: ['agent', 'n1'],
    validation_par_l_agent: ['agent'],
    validation_par_le_n1: ['n1'],
    chez_le_n2: ['n2'],
    transmise: [],
  };

  const validee = f.valideeLe !== null && f.reserveeValideeLe !== null;
  const etapes: EtapeDuParcours[] = [
    {
      cle: 'auto',
      titre: 'Auto-évaluation',
      etat: f.autoTransmiseLe ? 'faite' : 'en_cours',
      // La correction des objectifs, à son jour : avant la transmission qui
      // la suit, ou après celle qu'elle laisse en place (ADR-0441).
      faits: avecLHistorique(
        f,
        ['autoTransmiseLe'],
        [
          ...(f.objectifsCorrigesLe
            ? [{ texte: 'Objectifs corrigés', le: f.objectifsCorrigesLe }]
            : []),
          ...(f.autoTransmiseLe ? [{ texte: 'Transmise au N+1', le: f.autoTransmiseLe }] : []),
        ].sort((a, b) => a.le.localeCompare(b.le)),
      ),
    },
    {
      cle: 'evaluation',
      titre: 'Évaluation par le N+1',
      etat: f.evaluationTransmiseLe ? 'faite' : f.autoTransmiseLe ? 'en_cours' : 'a_venir',
      faits: avecLHistorique(
        f,
        ['evaluationTransmiseLe'],
        f.evaluationTransmiseLe
          ? [{ texte: 'Transmise à l’agent pour signature', le: f.evaluationTransmiseLe }]
          : [],
      ),
    },
    {
      cle: 'validation',
      titre: 'Validation par l’agent et le N+1',
      etat: !f.evaluationTransmiseLe
        ? 'a_venir'
        : validee || f.transmiseALaDCHLe
          ? 'faite'
          : 'en_cours',
      faits: avecLHistorique(
        f,
        ['valideeLe'],
        !f.evaluationTransmiseLe
          ? []
          : [
              f.valideeLe
                ? { texte: 'Validée par l’agent', le: f.valideeLe }
                : { texte: 'Validation de l’agent', le: null },
              // Partie à la DCH avant l'ADR-0417, la fiche n'a pas cette
              // validation : le N+1 la signait en transmettant l'évaluation.
              ...(f.reserveeValideeLe
                ? [{ texte: 'Partie réservée validée par le N+1', le: f.reserveeValideeLe }]
                : f.transmiseALaDCHLe
                  ? []
                  : [{ texte: 'Validation de la partie réservée par le N+1', le: null }]),
            ],
      ),
    },
    ...(f.n2ApresSignature ? [etapeDuN2(f, chezLeN2)] : []),
    {
      cle: 'transmission',
      titre: 'Transmission à la DCH',
      // Elle se fait d'elle-même, ou par le N+2 : jamais en cours.
      etat: f.transmiseALaDCHLe ? 'faite' : 'a_venir',
      faits: avecLHistorique(
        f,
        ['transmiseALaDCHLe'],
        f.transmiseALaDCHLe ? [{ texte: 'Transmise à la DCH', le: f.transmiseALaDCHLe }] : [],
      ),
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

/**
 * L'étape du N+2, quand le N+1 lui envoie la fiche (ADR-0417) : à venir
 * tant que la fiche n'est pas validée des deux ; en cours, une fois
 * arrivée ; faite, transmise par le N+2, ou reprise par le N+1.
 */
function etapeDuN2(f: FaitsDuParcours, chezLeN2: boolean): EtapeDuParcours {
  return {
    cle: 'n2',
    titre: 'Commentaires du N+2',
    etat: chezLeN2
      ? 'en_cours'
      : f.commentairesDuN2Le || f.repriseAuN2Le || f.transmiseALaDCHLe
        ? 'faite'
        : 'a_venir',
    faits: avecLHistorique(
      f,
      ['commentairesDuN2Le'],
      [
        ...(f.envoyeeAuN2Le ? [{ texte: 'Reçue par le N+2', le: f.envoyeeAuN2Le }] : []),
        ...(f.commentairesDuN2Le
          ? [{ texte: 'Transmise par le N+2', le: f.commentairesDuN2Le }]
          : f.repriseAuN2Le
            ? [{ texte: 'Reprise au N+2 par le N+1', le: f.repriseAuN2Le }]
            : chezLeN2
              ? [{ texte: 'Commentaires du N+2', le: null }]
              : []),
      ],
    ),
  };
}
