/* ────────────────────────────────────────────────────────────────
   Le catalogue des formations (ADR-0385) : les besoins en formation que
   le N+1 choisit sur la fiche, au lieu de les écrire. Deux familles : les
   formations transversales, que tous les métiers demandent, et celles des
   métiers de l'investissement et des grands travaux : la promotion de
   l'investissement, la création d'entreprise, l'accompagnement des
   investisseurs, les zones économiques spéciales, les grands travaux et
   leurs sauvegardes environnementales et sociales.

   Un intitulé ne s'écrit qu'une fois dans tout le catalogue : c'est lui
   que la fiche garde, et que la synthèse compte.

   La liste est celle de la DCH (ADR-0421). Le N+1 n'y écrit rien : il
   choisit dans la liste déroulante, seul endroit où se montrent les
   familles et les thèmes ; la page, la fiche et le classeur ne gardent
   que l'intitulé.
   ──────────────────────────────────────────────────────────────── */

export const FAMILLES_DE_FORMATION = ['transversale', 'metier'] as const;
export type FamilleDeFormation = (typeof FAMILLES_DE_FORMATION)[number];

export const LIBELLES_DES_FAMILLES_DE_FORMATION: Record<FamilleDeFormation, string> = {
  transversale: 'Formations transversales',
  metier: 'Métiers de l’investissement et des grands travaux',
};

/** Un thème du catalogue, et ses formations, dans l'ordre où elles se proposent. */
export interface ThemeDeFormation {
  theme: string;
  famille: FamilleDeFormation;
  formations: readonly string[];
}

export const CATALOGUE_DES_FORMATIONS: readonly ThemeDeFormation[] = [
  {
    theme: 'Communication et efficacité professionnelle',
    famille: 'transversale',
    formations: [
      'Prise de parole en public',
      'Communication écrite et rédaction administrative',
      'Rédaction de rapports et de notes de synthèse',
      'Rédaction de courriers et de comptes rendus',
      'Techniques de présentation orale et visuelle',
      'Animation de réunions',
      'Négociation',
      'Gestion des conflits',
      'Gestion du temps et des priorités',
      'Gestion du stress',
      'Intelligence émotionnelle',
      'Résolution de problèmes et prise de décision',
      'Accueil et qualité de service aux usagers',
      'Développement personnel et confiance en soi',
    ],
  },
  {
    theme: 'Langues',
    famille: 'transversale',
    formations: [
      'Anglais professionnel',
      'Anglais des affaires',
      'Anglais juridique et contractuel',
    ],
  },
  {
    theme: 'Management et leadership',
    famille: 'transversale',
    formations: [
      'Leadership et posture managériale',
      'Management',
      'Fixation des objectifs et suivi de la performance',
      'Coaching d’équipe',
    ],
  },
  {
    theme: 'Gestion de projet',
    famille: 'transversale',
    formations: ['Gestion de projet', 'Suivi-évaluation de projets et de programmes'],
  },
  {
    theme: 'Bureautique et outils numériques',
    famille: 'transversale',
    formations: [
      'Rédaction et mise en forme de documents',
      'Excel',
      'Présentations professionnelles',
      'Microsoft Teams et travail collaboratif',
      'SharePoint',
      'Les fondamentaux de l’intelligence artificielle',
      'Les bases de la cybersécurité',
      'La protection des données personnelles',
    ],
  },
  {
    theme: 'Informatique et systèmes d’information',
    famille: 'transversale',
    formations: [
      'Administration des systèmes et des réseaux',
      'Sécurité des systèmes d’information',
      'Gouvernance des systèmes d’information',
      'Développement d’applications web et mobiles',
      'Gestion de base de données',
      'Analyse et visualisation de données',
      'Cloud computing',
    ],
  },
  {
    theme: 'Finance, comptabilité et fiscalité',
    famille: 'transversale',
    formations: [
      'Comptabilité générale',
      'Contrôle de gestion',
      'Analyse financière',
      'Gestion de trésorerie',
      'Fiscalité des entreprises',
      'Fiscalité de l’investissement et incitations fiscales',
      'Finances publiques et comptabilité publique',
      'Modélisation financière',
      'Audit financier',
    ],
  },
  {
    theme: 'Audit, contrôle interne et risques',
    famille: 'transversale',
    formations: [
      'Audit interne',
      'Contrôle interne',
      'Cartographie et gestion des risques',
      'Conformité et éthique des affaires',
      'Gouvernance d’entreprise',
      'Évaluation des politiques publiques',
    ],
  },
  {
    theme: 'Droit et affaires juridiques',
    famille: 'transversale',
    formations: [
      'Droit des affaires OHADA',
      'Droit des sociétés commerciales',
      'Droit des contrats',
      'Rédaction et négociation de contrats',
      'Droit du travail',
      'Droit administratif',
      'Droit foncier et domanial',
      'Droit de l’environnement',
      'Droit international des investissements',
      'Gestion du contentieux',
    ],
  },
  {
    theme: 'Achats, marchés publics et logistique',
    famille: 'transversale',
    formations: [
      'Réglementation des marchés publics',
      'Passation des marchés publics',
      'Rédaction des dossiers d’appel d’offres',
      'Exécution et suivi des marchés',
      'Gestion des contrats et des avenants',
      'Partenariats public-privé',
    ],
  },
  {
    theme: 'Ressources humaines',
    famille: 'transversale',
    formations: [
      'Gestion administrative du personnel',
      'Gestion de la paie',
      'Gestion prévisionnelle des emplois et des compétences',
      'Recrutement et intégration des nouveaux collaborateurs',
      'Gestion des carrières',
    ],
  },
  {
    theme: 'Qualité, stratégie et performance',
    famille: 'transversale',
    formations: [
      'Planification stratégique',
      'Management de la qualité (ISO 9001)',
      'Gestion des processus',
      'Responsabilité sociétale des entreprises (RSE)',
      'Politiques publiques et réformes administratives',
      'Intelligence économique et veille stratégique',
      'Archivage et gestion documentaire',
    ],
  },
  {
    theme: 'Communication institutionnelle et marketing',
    famille: 'transversale',
    formations: [
      'Communication institutionnelle',
      'Communication interne',
      'Relations presse et relations publiques',
      'Communication de crise',
      'Marketing digital et réseaux sociaux',
      'Stratégie de marque',
      'Organisation d’événements, de salons et de forums',
      'Production de contenus audiovisuels',
    ],
  },
  {
    theme: 'Promotion de l’investissement',
    famille: 'metier',
    formations: [
      'Promotion de l’investissement direct étranger',
      'Marketing territorial et attractivité du pays',
      'Ciblage et prospection des investisseurs',
      'Intelligence économique au service de l’investissement',
      'Climat des affaires et réformes de l’environnement des affaires',
      'Code des investissements',
      'Accords et traités bilatéraux d’investissement',
      'Suivi des investisseurs installés (aftercare)',
      'Analyse et évaluation de projets d’investissement',
      'Montage et structuration de projets d’investissement',
      'Diplomatie économique',
    ],
  },
  {
    theme: 'Création d’entreprise et guichet unique',
    famille: 'metier',
    formations: [
      'Formalités de création d’entreprise',
      'Fonctionnement d’un guichet unique',
      'Accueil et orientation des créateurs d’entreprise',
    ],
  },
  {
    theme: 'Accompagnement et facilitation de l’investissement',
    famille: 'metier',
    formations: [
      'Agréments au Code des investissements',
      'Régimes fiscaux et douaniers incitatifs',
      'Exonérations douanières et procédures de dédouanement',
      'Accès au foncier et procédures domaniales',
      'Permis de construire et autorisations administratives',
      'Facilitation administrative pour les investisseurs étrangers',
      'Prévention et règlement des différends entre investisseurs et État',
      'Suivi des engagements des investisseurs',
    ],
  },
  {
    theme: 'Zones économiques spéciales et parcs industriels',
    famille: 'metier',
    formations: [
      'Cadre juridique des ZES',
      'Gestion et exploitation d’une ZES',
      'Régimes incitatifs des ZES',
      'Aménagement et viabilisation de zones industrielles',
      'Commercialisation et promotion des ZES',
      'Attraction des industriels et des développeurs de zones',
      'Gestion foncière et immobilière des zones',
      'Politique industrielle et industrialisation',
      'Normes environnementales des sites industriels',
    ],
  },
  {
    theme: 'Grands travaux et infrastructures',
    famille: 'metier',
    formations: ['Management de grands projets d’infrastructures', 'Suivi et contrôle des travaux'],
  },
  {
    theme: 'Sauvegardes environnementales et sociales',
    famille: 'metier',
    formations: [
      'Études d’impact environnemental et social (EIES)',
      'Normes environnementales et sociales des bailleurs',
    ],
  },
];

/** Une formation du catalogue, avec son thème et sa famille. */
export interface FormationDuCatalogue {
  intitule: string;
  theme: string;
  famille: FamilleDeFormation;
}

/** Toutes les formations du catalogue, dans l'ordre des thèmes. */
export const FORMATIONS_DU_CATALOGUE: readonly FormationDuCatalogue[] =
  CATALOGUE_DES_FORMATIONS.flatMap((t) =>
    t.formations.map((intitule) => ({ intitule, theme: t.theme, famille: t.famille })),
  );

/** Un intitulé tel qu'il se compare : sans casse ni accents, les blancs réduits, l'apostrophe droite. */
export const intituleComparable = (intitule: string): string =>
  intitule
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const PAR_INTITULE = new Map(
  FORMATIONS_DU_CATALOGUE.map((f) => [intituleComparable(f.intitule), f]),
);

/**
 * La formation du catalogue qui porte cet intitulé ; `null` pour un
 * intitulé écrit à la main avant le catalogue (ADR-0385).
 */
export const formationDuCatalogue = (intitule: string): FormationDuCatalogue | null =>
  PAR_INTITULE.get(intituleComparable(intitule)) ?? null;
