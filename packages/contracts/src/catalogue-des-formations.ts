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
      'Communication interpersonnelle',
      'Communication écrite et rédaction administrative',
      'Rédaction de rapports et de notes de synthèse',
      'Rédaction de courriers et de comptes rendus',
      'Techniques de présentation orale et visuelle',
      'Écoute active et assertivité',
      'Animation de réunions efficaces',
      'Négociation',
      'Gestion des conflits',
      'Gestion du temps et des priorités',
      'Organisation personnelle et méthodes de travail',
      'Gestion du stress',
      'Intelligence émotionnelle',
      'Résolution de problèmes et prise de décision',
      'Pensée critique et créativité',
      'Travail en équipe et coopération',
      'Accueil et qualité de service aux usagers',
      'Savoir-être et posture professionnelle',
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
      'Anglais technique pour l’ingénierie et les travaux',
      'Préparation aux certifications d’anglais (TOEIC, IELTS)',
      'Français professionnel : expression écrite et orale',
      'Arabe professionnel',
      'Espagnol professionnel',
      'Portugais professionnel',
      'Chinois (mandarin) des affaires',
      'Allemand professionnel',
    ],
  },
  {
    theme: 'Management et leadership',
    famille: 'transversale',
    formations: [
      'Leadership et posture managériale',
      'Management d’équipe',
      'Management de proximité',
      'Management transversal et en mode projet',
      'Management à distance et en mode hybride',
      'Conduite du changement',
      'Délégation et responsabilisation des collaborateurs',
      'Fixation des objectifs et suivi de la performance',
      'Conduite des entretiens annuels d’évaluation',
      'Feedback et accompagnement des collaborateurs',
      'Coaching d’équipe',
      'Motivation et cohésion d’équipe',
      'Prise de décision managériale',
      'Management stratégique',
      'Pilotage par les indicateurs et tableaux de bord',
      'Éthique et exemplarité managériales',
      'Développement des talents',
      'Gestion des situations difficiles en équipe',
    ],
  },
  {
    theme: 'Gestion de projet',
    famille: 'transversale',
    formations: [
      'Gestion de projet : les fondamentaux',
      'Gestion de projet avancée',
      'Préparation à la certification PMP',
      'Méthode PRINCE2',
      'Méthodes agiles et Scrum',
      'Planification de projet (MS Project)',
      'Gestion des risques d’un projet',
      'Gestion du budget et des coûts d’un projet',
      'Suivi-évaluation de projets et de programmes',
      'Cadre logique et gestion axée sur les résultats (GAR)',
      'Gestion de portefeuille de projets (PMO)',
      'Gestion des parties prenantes',
      'Reporting et tableaux de bord de projet',
      'Clôture de projet et capitalisation des acquis',
    ],
  },
  {
    theme: 'Bureautique et outils numériques',
    famille: 'transversale',
    formations: [
      'Word : rédaction et mise en forme de documents',
      'Excel : les bases',
      'Excel : niveau intermédiaire',
      'Excel : niveau avancé (tableaux croisés dynamiques, fonctions avancées)',
      'Excel : macros et VBA',
      'PowerPoint : présentations professionnelles',
      'Outlook : messagerie et agenda',
      'Microsoft Teams et travail collaboratif',
      'SharePoint et OneDrive : partage de documents',
      'Power BI : tableaux de bord et visualisation de données',
      'Gestion électronique des documents et archivage numérique',
      'Dématérialisation des procédures et signature électronique',
      'Intelligence artificielle générative au travail',
      'Cybersécurité : les bons réflexes',
      'Protection des données personnelles',
    ],
  },
  {
    theme: 'Informatique et systèmes d’information',
    famille: 'transversale',
    formations: [
      'Administration des systèmes et des réseaux',
      'Sécurité des systèmes d’information',
      'Gouvernance des systèmes d’information (COBIT)',
      'Gestion des services informatiques (ITIL)',
      'Développement d’applications web et mobiles',
      'Bases de données et langage SQL',
      'Analyse de données avec Python',
      'Science des données et apprentissage automatique',
      'Cloud computing',
      'Architecture et urbanisation des systèmes d’information',
      'Plan de continuité et de reprise d’activité',
      'Systèmes d’information géographique (SIG)',
      'Gestion de projets informatiques',
    ],
  },
  {
    theme: 'Finance, comptabilité et fiscalité',
    famille: 'transversale',
    formations: [
      'Comptabilité générale (SYSCOHADA révisé)',
      'Comptabilité analytique',
      'Contrôle de gestion',
      'Analyse financière',
      'Élaboration et suivi du budget',
      'Gestion de trésorerie',
      'Fiscalité des entreprises',
      'Fiscalité de l’investissement et incitations fiscales',
      'Normes IFRS',
      'Finances publiques et comptabilité publique',
      'Évaluation financière de projets (VAN, TRI)',
      'Modélisation financière',
      'Financement de projets (project finance)',
      'Audit financier',
      'Lutte contre le blanchiment de capitaux et le financement du terrorisme',
    ],
  },
  {
    theme: 'Audit, contrôle interne et risques',
    famille: 'transversale',
    formations: [
      'Audit interne',
      'Contrôle interne',
      'Cartographie et gestion des risques',
      'Prévention de la fraude et lutte contre la corruption',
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
      'Arbitrage et modes alternatifs de règlement des différends',
      'Gestion du contentieux',
      'Propriété intellectuelle',
      'Veille juridique et réglementaire',
    ],
  },
  {
    theme: 'Achats, marchés publics et logistique',
    famille: 'transversale',
    formations: [
      'Réglementation des marchés publics',
      'Passation des marchés publics',
      'Procédures des bailleurs de fonds (Banque mondiale, BAD, AFD)',
      'Rédaction des dossiers d’appel d’offres',
      'Évaluation des offres',
      'Exécution et suivi des marchés',
      'Gestion des contrats et des avenants',
      'Achats et approvisionnements',
      'Gestion des stocks',
      'Logistique et transport',
      'Partenariats public-privé (PPP)',
    ],
  },
  {
    theme: 'Ressources humaines',
    famille: 'transversale',
    formations: [
      'Gestion administrative du personnel',
      'Paie et déclarations sociales',
      'Gestion prévisionnelle des emplois et des compétences (GPEC)',
      'Recrutement et intégration des nouveaux collaborateurs',
      'Ingénierie de la formation',
      'Gestion des carrières et de la mobilité',
      'Rémunération et avantages sociaux',
      'Relations sociales et dialogue social',
      'Qualité de vie et bien-être au travail',
      'Prévention des risques psychosociaux',
      'Systèmes d’information des ressources humaines (SIRH)',
      'Marque employeur',
      'Diversité, équité et inclusion',
    ],
  },
  {
    theme: 'Qualité, stratégie et performance',
    famille: 'transversale',
    formations: [
      'Planification stratégique',
      'Management de la qualité (ISO 9001)',
      'Amélioration continue (Lean, Kaizen)',
      'Gestion des processus',
      'Responsabilité sociétale des organisations (RSE)',
      'Contrats de performance et pilotage des résultats',
      'Politiques publiques et réformes administratives',
      'Intelligence économique et veille stratégique',
      'Archivage et gestion documentaire',
      'Statistiques et analyse de données',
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
      'Rédaction de contenus web',
      'Production de contenus audiovisuels',
      'Protocole et accueil des délégations',
    ],
  },
  {
    theme: 'Santé et sécurité au travail',
    famille: 'transversale',
    formations: [
      'Santé et sécurité au travail',
      'Secourisme et premiers secours',
      'Sécurité incendie et évacuation',
      'Ergonomie et prévention des troubles musculosquelettiques',
      'Systèmes de management ISO 45001 et ISO 14001',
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
      'Négociation avec les investisseurs',
      'Suivi des investisseurs installés (aftercare)',
      'Analyse et évaluation de projets d’investissement',
      'Montage et structuration de projets d’investissement',
      'Plaidoyer pour l’amélioration de l’environnement des affaires',
      'Diplomatie économique',
      'Chaînes de valeur et secteurs porteurs',
      'Organisation de missions économiques et de forums d’investissement',
      'Gestion de la relation investisseurs (CRM)',
      'Statistiques et suivi des flux d’investissement',
      'Zone de libre-échange continentale africaine (ZLECAf) et intégration régionale',
      'Investissement durable et critères ESG',
    ],
  },
  {
    theme: 'Création d’entreprise et guichet unique',
    famille: 'metier',
    formations: [
      'Formalités de création d’entreprise',
      'Immatriculation au RCCM et identification au NINEA',
      'Formes juridiques des entreprises (OHADA)',
      'Fonctionnement d’un guichet unique',
      'Simplification et dématérialisation des procédures administratives',
      'Accueil et orientation des créateurs d’entreprise',
      'Accompagnement des PME et de l’entrepreneuriat',
      'Formalisation des entreprises du secteur informel',
      'Statut de l’entreprenant (OHADA)',
      'Délais et qualité du service aux entreprises',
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
      'Cadre juridique des zones économiques spéciales',
      'Gestion et exploitation d’une zone économique spéciale',
      'Régimes incitatifs des zones économiques spéciales',
      'Aménagement et viabilisation de zones industrielles',
      'Commercialisation et promotion des zones économiques spéciales',
      'Attraction des industriels et des développeurs de zones',
      'Gestion foncière et immobilière des zones',
      'Politique industrielle et industrialisation',
      'Chaînes logistiques industrielles',
      'Normes environnementales des sites industriels',
    ],
  },
  {
    theme: 'Grands travaux et infrastructures',
    famille: 'metier',
    formations: [
      'Management de grands projets d’infrastructures',
      'Maîtrise d’ouvrage et maîtrise d’œuvre',
      'Contrats de travaux FIDIC',
      'Suivi et contrôle des travaux',
      'Réception des ouvrages et gestion des garanties',
      'Gestion des réclamations et des litiges contractuels',
      'Planification des travaux (Primavera P6)',
      'Estimation et maîtrise des coûts de construction',
      'Ingénierie des infrastructures de transport',
      'Infrastructures ferroviaires',
      'Autoroutes à péage et concessions routières',
      'Infrastructures portuaires',
      'Ouvrages d’art et génie civil',
      'Modélisation des données du bâtiment (BIM)',
      'Topographie et géomatique',
      'Exploitation et maintenance des infrastructures',
      'Financement des infrastructures (PPP et concessions)',
      'Sécurité routière et sécurité des usagers',
    ],
  },
  {
    theme: 'Sauvegardes environnementales et sociales',
    famille: 'metier',
    formations: [
      'Études d’impact environnemental et social (EIES)',
      'Normes environnementales et sociales des bailleurs (SFI, Banque mondiale)',
      'Plans de réinstallation et indemnisation des personnes affectées',
      'Gestion des plaintes et engagement des communautés',
      'Hygiène, santé et sécurité sur les chantiers',
      'Gestion des déchets et économie circulaire',
      'Changement climatique et infrastructures résilientes',
      'Genre et inclusion sociale dans les projets',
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
