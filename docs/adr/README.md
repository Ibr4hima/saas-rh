# Architecture Decision Records

Les décisions structurantes du projet, gelées avant le premier commit de code (cf. [chapitre 08](../architecture/08-roadmap.md), §9). Une ADR n'est jamais modifiée après acceptation : elle est remplacée par une nouvelle qui la référence.

Format : contexte → décision → conséquences. Statuts : `acceptée` | `remplacée par ADR-XXXX`.

| #                                                     | Décision                                                                                | Statut                                      |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------- |
| [0001](0001-monolithe-modulaire-typescript.md)        | Monolithe modulaire TypeScript (NestJS + Next.js, monorepo pnpm)                        | acceptée                                    |
| [0002](0002-multi-tenancy-rls.md)                     | Multi-tenancy : schéma partagé + RLS Postgres forcée                                    | acceptée                                    |
| [0003](0003-effective-dating.md)                      | Effective dating par tables versionnées (daterange + GiST)                              | acceptée                                    |
| [0004](0004-pilote-apix-deux-lots.md)                 | Pilote APIX en deux lots contractualisés                                                | acceptée                                    |
| [0005](0005-pwa-cible-mobile-unique.md)               | PWA Next.js unique cible mobile jusqu'à la V1+                                          | acceptée                                    |
| [0006](0006-api-rest-conventions.md)                  | API REST /v1 — conventions MVP, plomberie publique différée                             | acceptée                                    |
| [0007](0007-moteur-paie-pur-packs-pays.md)            | Moteur de paie = fonction pure + packs pays immuables                                   | acceptée                                    |
| [0008](0008-audit-append-only.md)                     | Audit log append-only, immutabilité des données de paie                                 | acceptée                                    |
| [0009](0009-auth-maison.md)                           | Auth maison : Argon2id, sessions opaques, MFA TOTP pour rôles sensibles                 | acceptée, complétée par 0204                |
| [0010](0010-conventions-schema.md)                    | Conventions de schéma : UUIDv7 applicatif, timestamptz UTC, snake_case                  | acceptée                                    |
| [0011](0011-signature-electronique-deux-etages.md)    | Signature électronique à deux étages (avancée maison V1, qualifiée V2)                  | acceptée                                    |
| [0012](0012-arbitrages-direction-capital-humain.md)   | Arbitrages de la Direction du Capital Humain (APIX)                                     | acceptée, précisée par 0040, 0042, 0085     |
| [0013](0013-coherence-organigramme.md)                | Règles de cohérence de l'organigramme                                                   | précisée par 0034, 0036, 0361 et 0363       |
| [0014](0014-corrections-informations-personnelles.md) | Corrections des informations personnelles par l'employé                                 | acceptée, précisée par 0080                 |
| [0015](0015-courriels-sortants.md)                    | Courriels sortants : file dédiée, Mailpit en développement, Microsoft 365 en production | acceptée, complétée par 0299                |
| [0016](0016-compte-d-un-agent-parti.md)               | Compte d’un agent parti : mot de passe effacé après trente jours, retour par invitation | acceptée                                    |
| [0017](0017-invitations-au-portail.md)                | Invitations au portail : d’office au retour, groupées, suivies sur une page             | acceptée, page déléguable depuis 0025       |
| [0018](0018-contrat-a-venir.md)                       | Contrat à venir : hors contrat entre deux contrats, place appliquée le jour venu        | acceptée                                    |
| [0019](0019-retour-tete-d-unite-et-contrat-annule.md) | Retour à la tête de son unité, contrat à venir annulable                                | acceptée, retour d’office remplacé par 0020 |
| [0020](0020-reprise-des-responsabilites-au-choix.md)  | Au retour, la RH décide ce que l'agent reprend                                          | acceptée                                    |
| [0021](0021-passage-de-minuit.md)                     | Le passage de minuit                                                                    | acceptée, précisée par 0067                 |
| [0022](0022-mot-de-passe-oublie.md)                   | Mot de passe oublié : un lien par courriel, valable une heure, qui sert une fois        | acceptée, révisée par 0321                  |
| [0023](0023-defense-en-profondeur.md)                 | Défense en profondeur : pièces chiffrées, origines, en-têtes                            | acceptée                                    |
| [0024](0024-inactivite-et-revue-des-droits.md)        | Déconnexion après trois jours d'inactivité, revue des droits d'accès                    | acceptée, modifiée (0070, 0157)             |
| [0025](0025-gestion-des-acces-deleguee.md)            | La gestion des accès se délègue                                                         | acceptée, précisée par 0109 et 0125         |
| [0026](0026-fiche-objectifs-en-trois-parties.md)      | La fiche d'objectifs en trois parties : cases, formations à suivre, commentaires        | remplacée par ADR-0149                      |
| [0027](0027-formations-a-suivre-en-badges.md)         | Les formations à suivre en badges, atteintes au certificat                              | remplacée par ADR-0149                      |
| [0028](0028-notifications-reglees-par-sujet.md)       | Les notifications réglées par sujet : plateforme, courriel, WhatsApp                    | acceptée, WhatsApp retiré par 0074          |
| [0029](0029-refus-de-candidature-par-courriel.md)     | Le refus d'une candidature part par courriel, sans recopier l'adresse                   | acceptée, précisée par 0030 et 0062         |
| [0030](0030-candidatures-non-retenues-a-part.md)      | Les candidatures non retenues ont leur page                                             | acceptée                                    |
| [0031](0031-accuse-de-reception.md)                   | L'accusé de réception d'une candidature, et des courriels sans réponse                  | acceptée                                    |
| [0032](0032-absence-ponctuelle-a-l-heure.md)          | L'absence ponctuelle, à l'heure ou à la journée, plafonnée par demande                  | acceptée, précisée par 0135 et 0166         |
| [0033](0033-fonction-de-responsable.md)               | La fonction de responsable s'écrit dans les affectations                                | acceptée, précisée (0038, 0064, 0126, 0127) |
| [0034](0034-n-plus-un-des-chefs-d-unite.md)           | Le chef d'un département ou d'un service relève de l'unité au-dessus                    | précisée par 0035, 0178, 0361 et 0362       |
| [0035](0035-releve-d-un-chef-et-stagiaires.md)        | Relève d'un chef : l'équipe passe au nouveau ; aucun stagiaire n'est n+1                | précisée (0037), en partie remplacée (0178) |
| [0036](0036-responsable-choisi-dans-la-direction.md)  | Le responsable d'un département ou d'un service se choisit dans la direction            | acceptée                                    |
| [0037](0037-directeur-remplace-son-equipe-passe.md)   | Directeur remplacé : son équipe passe au nouveau directeur                              | acceptée                                    |
| [0038](0038-devenir-de-l-ancien-responsable.md)       | Responsable remplacé : il reste, change d'affectation, prend une autre tête ou part     | acceptée, précisée par 0126                 |
| [0039](0039-bulletin-de-salaire-avec-ses-mois.md)     | Le bulletin de salaire se demande avec ses mois                                         | acceptée, bulletin retiré par 0084          |
| [0040](0040-document-remis-en-ligne.md)               | Le document demandé peut se remettre en ligne                                           | acceptée, précisée par 0041, 0042           |
| [0041](0041-remise-en-ligne-en-pdf.md)                | Remise en ligne : un PDF, un nom choisi, un aperçu                                      | acceptée, précisée par 0191                 |
| [0042](0042-demandes-effacees-et-consultees.md)       | Demandes de documents : ce qui s'efface, ce qui se consulte                             | acceptée, précisée par 0043                 |
| [0043](0043-suivi-en-cours-puis-traitees.md)          | Suivi des demandes de documents : en cours, puis traitées                               | acceptée, précisée par 0048 et 0081         |
| [0044](0044-demander-un-document-en-fenetre.md)       | Demander un document : un bloc, une fenêtre, sans précision                             | acceptée, précisée par 0045, 0084 et 0113   |
| [0045](0045-autre-document-retire.md)                 | « Autre document » ne se demande plus                                                   | acceptée, précisée par 0084                 |
| [0046](0046-formateur-obligatoire.md)                 | Le formateur d'une formation est obligatoire                                            | acceptée, précisée par 0070                 |
| [0047](0047-sessions-et-signalement.md)               | Plus de « Se déconnecter partout » ; un signalement part sans précision                 | acceptée, précisée par 0125                 |
| [0048](0048-nouvellement-traitees-en-evidence.md)     | Arrivé par l'avis, les demandes nouvellement traitées en évidence                       | acceptée, précisée par 0081, 0193           |
| [0049](0049-evaluation-sans-minuterie.md)             | Academy : l'évaluation sans limite de temps, un certificat sans évaluation              | acceptée, minuterie rétablie par 0073       |
| [0050](0050-sans-evaluation-sans-echeance.md)         | Sans évaluation, un certificat sans limite de validité                                  | acceptée                                    |
| [0051](0051-fiche-objectifs-crayon.md)                | La fiche d'objectifs s'ouvre au crayon et s'enregistre d'un clic                        | remplacée par ADR-0149                      |
| [0052](0052-une-annee-a-la-fois.md)                   | Objectifs d'un direct : une année à la fois, la suivante fixée à l'avance               | remplacée par ADR-0149                      |
| [0053](0053-dates-d-evaluation.md)                    | Deux dates d'évaluation par an, fixées par qui dirige la DCH                            | remplacée par ADR-0075                      |
| [0054](0054-jours-d-evaluation-chaque-annee.md)       | Dates d'évaluation : un jour et un mois, chaque année                                   | remplacée par ADR-0149                      |
| [0055](0055-objectifs-a-echeance.md)                  | Objectifs à échéance, rangés dans l'évaluation où ils comptent                          | remplacée par ADR-0075                      |
| [0056](0056-fixer-des-objectifs-par-semestre.md)      | Fixer des objectifs par semestre, chacun avec son échéance                              | remplacée par ADR-0075                      |
| [0057](0057-echeance-confirmee-a-l-enregistrement.md) | L'échéance proche se confirme à l'enregistrement ; les formations n'en ont pas          | remplacée par ADR-0149                      |
| [0058](0058-formations-encadrees.md)                  | Formations encadrées par l'agent ; la fenêtre de confirmation comme la fiche            | remplacée par ADR-0149                      |
| [0059](0059-report-au-s1.md)                          | Le champ du report dit « au S1 de 2027 »                                                | remplacée par ADR-0075                      |
| [0060](0060-files-de-la-dch.md)                       | Files de la DCH : sa demande sans geste, chacun ce qui lui est délégué                  | acceptée, précisée par 0128                 |
| [0061](0061-offre-ouverte-apres-la-date-limite.md)    | Une offre reste ouverte après sa date limite ; seule la RH la ferme                     | acceptée                                    |
| [0062](0062-candidature-reconsideree-ou-effacee.md)   | Une candidature non retenue se reconsidère, ou s'efface définitivement                  | acceptée                                    |
| [0063](0063-suivi-des-contrats-sur-un-an.md)          | Suivi des contrats : la durée restante, sur un an                                       | acceptée, précisée par 0066                 |
| [0064](0064-secretariat-general.md)                   | Le Secrétariat général : son titre, et sa place sous le DG                              | acceptée, en partie remplacée : 0149        |
| [0065](0065-vider-les-notifications.md)               | Vider la boîte et les archives des notifications                                        | acceptée                                    |
| [0066](0066-suivi-des-contrats-titre-seul.md)         | Suivi des contrats : le titre seul en tête de la carte                                  | acceptée                                    |
| [0067](0067-performance-et-robustesse.md)             | Performance à l'échelle et robustesse : index, veille, délais                           | acceptée, précisée par 0068                 |
| [0068](0068-dernieres-routes-lentes.md)               | Les dernières routes lentes : personnel, circuit, candidatures                          | acceptée                                    |
| [0069](0069-envois-lourds-delai-par-route.md)         | Les envois lourds : un délai par route, la vidéo en flux jusqu'au bout                  | acceptée, précisée par 0072                 |
| [0070](0070-evaluation-ouverte-a-la-gestion.md)       | Academy : l'évaluation ouverte à qui gère le catalogue                                  | acceptée, précisée par 0071                 |
| [0071](0071-meme-regle-a-chaque-lecture.md)           | Academy : la même règle à chaque lecture, libre au certificat                           | acceptée                                    |
| [0072](0072-lecons-de-quinze-minutes.md)              | Academy : des leçons de quinze minutes au plus                                          | acceptée                                    |
| [0073](0073-evaluation-minutee.md)                    | Academy : l'évaluation minutée, sa durée réglée par la gestion                          | acceptée                                    |
| [0074](0074-notifications-sans-whatsapp.md)           | Notifications : la plateforme et le courriel, sans WhatsApp                             | acceptée                                    |
| [0075](0075-objectifs-annuels.md)                     | Objectifs : une fiche et une évaluation par an, la date au 15 décembre                  | remplacée par ADR-0149                      |
| [0076](0076-evaluation-annuelle.md)                   | Évaluation annuelle : la coche de l'agent, l'atteinte de chaque objectif par le n+1     | remplacée par ADR-0149                      |
| [0077](0077-resultats-obtenus.md)                     | Le dossier montre les résultats obtenus : la case de chaque objectif, rien d'autre      | remplacée par ADR-0149                      |
| [0078](0078-mes-objectifs-une-annee-a-la-fois.md)     | Mes objectifs : une année à la fois, comme chez le n+1                                  | remplacée par ADR-0149                      |
| [0079](0079-auto-evaluation-sans-commentaire.md)      | Auto-évaluation : un statut par objectif, sans commentaire                              | remplacée par ADR-0149                      |
| [0080](0080-certificat-de-mariage.md)                 | Le certificat de mariage accompagne le passage à « Marié(e) »                           | acceptée, en partie remplacée : 0152        |
| [0081](0081-suivi-des-mises-a-jour.md)                | Le suivi des demandes porte aussi les mises à jour d'informations                       | acceptée, précisée par 0082                 |
| [0082](0082-mise-a-jour-validee-hors-du-suivi.md)     | Validée, une mise à jour d'informations ne figure pas au suivi                          | acceptée                                    |
| [0083](0083-anciennete-du-contrat-en-cours.md)        | L'ancienneté est celle du contrat en cours ; le stage n'en donne pas                    | acceptée                                    |
| [0084](0084-documents-de-la-dch.md)                   | La liste des documents à demander est celle de la DCH                                   | acceptée, précisée par 0085, 0114 et 0189   |
| [0085](0085-generer-des-documents.md)                 | Générer des documents : qui dirige la DCH, à sa guise, sur les modèles de l'APIX        | acceptée, précisée 6 fois, de 0086 à 0189   |
| [0086](0086-modeles-de-l-apix.md)                     | Les documents de la DCH sur les modèles de l'APIX : sections composées, Google Sans     | acceptée, précisée 4 fois, de 0087 à 0173   |
| [0087](0087-attestation-de-revenu.md)                 | L'attestation de revenu : le salaire saisi, le montant en chiffres et en lettres        | acceptée, précisée (0088, 0091, 0094, 0121) |
| [0088](0088-apix-sa-et-montant-en-gras.md)            | Les attestations : « APIX-SA » partout, le montant en gras                              | acceptée                                    |
| [0089](0089-attestation-de-stage.md)                  | L'attestation de stage : le dernier stage commencé, dossier en activité ou non          | acceptée, précisée (0132, 0176)             |
| [0090](0090-arial-police-des-documents.md)            | Arial, police principale des documents de la DCH, prise là où la machine l'a            | préc. 0098, rév. 0173/0185, retirée : 0316  |
| [0091](0091-certificat-de-travail.md)                 | Le certificat de travail : l'emploi d'un dossier inactif, la catégorie saisie           | acceptée, précisée (0092, 0176)             |
| [0092](0092-attestation-de-conge.md)                  | L'attestation de congé : les dates saisies, la reprise au premier jour ouvré            | acceptée, précisée par 0093, 0104 et 0133   |
| [0093](0093-attestation-de-depart-a-la-retraite.md)   | L'attestation de départ à la retraite : le jour du départ saisi                         | acceptée, précisée par 0130                 |
| [0094](0094-contrat-de-stage.md)                      | Le contrat de stage : sans agent, la personne et le stage renseignés par la DCH         | acceptée, précisée 7 fois, de 0095 à 0174   |
| [0095](0095-coquilles-des-modeles.md)                 | Les coquilles des modèles de l'APIX se corrigent à la reprise                           | acceptée                                    |
| [0096](0096-fiche-du-contrat-de-stage.md)             | La fiche du contrat de stage : tout obligatoire, capitales initiales, CNI groupée       | précisée par 0097, 0121, 0134 et 0360       |
| [0097](0097-capitales-du-lieu-et-du-poste.md)         | Lieu de naissance et adresse en capitales initiales, formation et poste à l'initiale    | acceptée, précisée par 0098                 |
| [0098](0098-contrats-de-travail.md)                   | Les contrats de travail : la fiche saisie, le modèle de l'APIX en Times New Roman       | acceptée, précisée 7 fois, de 0099 à 0174   |
| [0099](0099-ninea-de-l-apix.md)                       | Le NINEA de l'APIX est 28409592G3, partout                                              | acceptée                                    |
| [0100](0100-decisions-de-disponibilite.md)            | Les décisions de disponibilité : la fiche saisie, une page sur le modèle de l'APIX      | acceptée, précisée 8 fois, de 0101 à 0174   |
| [0101](0101-analyse-du-renouvellement.md)             | L'analyse du renouvellement de disponibilité nomme le renouvellement                    | acceptée                                    |
| [0102](0102-domiciliation-bancaire.md)                | La domiciliation bancaire : la fiche saisie, le RIB saisi deux fois                     | acceptée, précisée 4 fois, de 0103 à 0174   |
| [0103](0103-destinataire-de-la-domiciliation.md)      | Le destinataire de la domiciliation tient sur une ligne, sans « Sénégal »               | acceptée                                    |
| [0104](0104-reprise-apres-disponibilite.md)           | L'attestation de reprise après disponibilité : les dates saisies, l'agent au dossier    | acceptée, précisée par 0105 et 0133         |
| [0105](0105-conge-de-maternite.md)                    | Le congé de maternité : la cessation de paiement et la reprise de service               | acceptée, précisée par 0130                 |
| [0106](0106-declaration-de-mouvement.md)              | La déclaration de mouvement du travailleur : la fiche, le Code du travail de 2026       | acceptée, précisée 5 fois, de 0107 à 0199   |
| [0107](0107-declaration-ancien-code.md)               | La déclaration de mouvement cite le Code du travail de 1997, comme les autres documents | acceptée                                    |
| [0108](0108-boutons-aux-coins-d-e-voting.md)          | Les boutons et les champs aux coins d'e-Voting                                          | précisée (0110, 0115, 0119), révisée (0183) |
| [0109](0109-delegation-sans-bandeau.md)               | La délégation se règle dans « Déléguer des tâches », sans bandeau sur les pages         | acceptée, précisée par 0128                 |
| [0110](0110-blocs-aux-coins-des-boutons.md)           | Les blocs et les tableaux aux coins des boutons                                         | acceptée, précisée par 0115, révisée (0183) |
| [0111](0111-liste-des-documents-a-generer.md)         | La liste des documents à générer : des libellés courts, une hauteur bornée              | acceptée, précisée par 0112, 0113 et 0131   |
| [0112](0112-cinq-familles-de-documents.md)            | La liste des documents à générer en cinq familles                                       | acceptée, précisée par 0131                 |
| [0113](0113-demander-un-document-en-liste.md)         | Demander un document : la liste de « Générer des documents », à choix multiple          | acceptée                                    |
| [0114](0114-contrats-etablis-par-la-dch.md)           | Les contrats, la DCH les établit : ils ne se demandent pas, leur génération se délègue  | acceptée, précisée par 0198                 |
| [0115](0115-coquille-posee-sur-le-fond.md)            | La coquille posée sur le fond : ni bandeau bleu, ni colonne blanche                     | acceptée, précisée 7 fois, de 0116 à 0142   |
| [0116](0116-fond-de-l-ecran-de-connexion.md)          | Le fond de l'application, celui de l'écran de connexion                                 | précisée (0143, 0144), révisée (0187)       |
| [0117](0117-date-en-haut-a-droite.md)                 | La date du jour en haut à droite de chaque écran                                        | acceptée                                    |
| [0118](0118-entree-courante-en-bleu-clair.md)         | L'entrée courante du menu, en bleu très clair, sans filet                               | acceptée, précisée (0143, 0146)             |
| [0119](0119-onglets-a-la-hauteur-des-boutons.md)      | Les onglets et les choix segmentés, à la hauteur des boutons de l'en-tête               | acceptée                                    |
| [0120](0120-silhouette-du-compte.md)                  | Le bloc du compte porte la silhouette de la personne, pas ses initiales                 | acceptée                                    |
| [0121](0121-preremplissage-valide.md)                 | Générer des documents : un seul bloc « Préremplissage », validé avant la génération     | acceptée, précisée par 0168                 |
| [0122](0122-en-tete-sans-filet.md)                    | L'en-tête sans filet au défilement                                                      | acceptée                                    |
| [0123](0123-sessions-du-conseil-proposees.md)         | Les décisions de disponibilité proposent les sessions du conseil d'administration       | acceptée                                    |
| [0124](0124-action-aux-mesures-de-la-date.md)         | L'action de l'écran, aux mesures du bouton de la date                                   | acceptée, précisée par 0141                 |
| [0125](0125-acces-ferme-par-les-regles.md)            | L'accès au portail ne se coupe plus à la main                                           | acceptée                                    |
| [0126](0126-directeur-general-adjoint.md)             | Le DGA se désigne à côté du DG ; son poste s'écrit au genre                             | acceptée, précisée par 0127                 |
| [0127](0127-dga-par-nouvelle-affectation.md)          | « Nouvelle affectation » donne aussi la place de DGA                                    | acceptée                                    |
| [0128](0128-principal-et-backups.md)                  | Principal et backups : 48 heures ouvrées à la personne principale, 72 pour traiter      | acceptée, précisée par 0129, 0194, 0196     |
| [0129](0129-continuite-du-service.md)                 | La continuité du service : l'alerte, l'appréciation de la DCH, la suppléance            | acceptée                                    |
| [0130](0130-cible-des-documents.md)                   | Chaque document a sa cible : la liste ne propose que les agents concernés               | acceptée, précisée 5 fois, de 0131 à 0176   |
| [0131](0131-retraite-des-40-ans.md)                   | Le départ à la retraite dès 40 ans, sous CDI ou CDD ; deux retouches de la liste        | acceptée                                    |
| [0132](0132-stage-au-choix.md)                        | L'attestation de stage : le stage au choix, quand le dossier en compte plusieurs        | acceptée                                    |
| [0133](0133-dates-des-fiches.md)                      | Les dates des fiches : la CNI à jour, rien dans l'avenir, chaque fin après son début    | acceptée, précisée par 0134 et 0136         |
| [0134](0134-delivrance-de-la-cni.md)                  | La délivrance de la CNI dans chaque fiche ; le renouvellement demandé sans date limite  | acceptée, précisée par 0168 et 0201         |
| [0135](0135-disponibilite.md)                         | La disponibilité, trois ans au plus, renouvelable ; l'agent demande le renouvellement   | acceptée, précisée par 0172                 |
| [0136](0136-reprise-au-plus-trois-ans.md)             | La disponibilité dure trois ans au plus : les décisions et l'attestation de reprise     | acceptée, précisée par 0172                 |
| [0137](0137-documents-demandables.md)                 | « Demander un document » n'offre à l'agent que les documents de sa cible                | acceptée, précisée par 0176                 |
| [0138](0138-cadre-du-focus-au-clavier.md)             | Le cadre du focus ne paraît qu'à la navigation au clavier                               | acceptée                                    |
| [0139](0139-retour-a-gauche-du-titre.md)              | Le retour à la page précédente, un rond à gauche du titre de l'écran                    | acceptée, précisée par 0140                 |
| [0140](0140-retour-sans-cadre.md)                     | Le retour à la page précédente, sans cadre, comme la cloche du menu                     | acceptée                                    |
| [0141](0141-hauteur-apparente-de-l-action.md)         | L'action de l'écran, à la hauteur apparente du bouton de la date                        | acceptée                                    |
| [0142](0142-pied-du-menu-en-fondu.md)                 | Le pied du menu, sans filet : la liste s'efface au-dessus du compte                     | acceptée                                    |
| [0143](0143-fond-bleu-gris.md)                        | Le fond de l'application, un bleu-gris qui détache les blocs                            | acceptée, précisée (0144, 0145, 0146)       |
| [0144](0144-gris-accordes-au-fond.md)                 | Les gris des blocs, accordés au fond bleu-gris                                          | acceptée                                    |
| [0145](0145-retour-au-fond-f3f6fa.md)                 | Le fond de l'application revient à #F3F6FA                                              | acceptée, précisée (0146, 0173)             |
| [0146](0146-entree-courante-bleu-pale.md)             | L'entrée courante du menu revient au bleu pâle de la charte                             | acceptée                                    |
| [0147](0147-deux-n-plus-un.md)                        | Deux N+1 : le hiérarchique suit l'organigramme, le fonctionnel se choisit               | remplacée par ADR-0148                      |
| [0148](0148-un-seul-n-plus-un.md)                     | Un seul N+1, comme avant : abandon de l'ADR-0147                                        | acceptée                                    |
| [0149](0149-evaluation-sur-la-grille-de-l-apix.md)    | L'évaluation annuelle sur la grille de l'APIX, sans objectifs fixés dans l'application  | remplacée par 0315, retirée par 0316        |
| [0150](0150-grille-en-texte-mis-en-forme.md)          | La grille en texte mis en forme ; échéances et formations de l'APIX Academy             | retirée par 0316                            |
| [0151](0151-paraphes-et-notes-au-dossier.md)          | Les paraphes des signataires de la grille, et ses deux notes au dossier de l'agent      | rév. 0205/0313, grilles retirées : 0316     |
| [0152](0152-mises-a-jour-hors-de-la-fiche.md)         | Les mises à jour d'informations se décident dans leur file, plus sur la fiche           | acceptée                                    |
| [0153](0153-grille-a-la-taille-du-texte.md)           | La grille à la taille de ce qui s'y écrit : objectifs et besoins en nombre libre        | retirée par 0316                            |
| [0154](0154-le-n2-rend-la-grille-au-n1.md)            | Le N+2 rend la grille au N+1, qui seul l'envoie à la DCH                                | retirée par 0316                            |
| [0155](0155-grille-du-personnel-non-cadre.md)         | La grille du personnel non cadre : huit critères notés sur 10, un relevé sur 170        | retirée par 0316                            |
| [0156](0156-reprise-de-la-grille-au-n2.md)            | Chez le N+2, le N+1 attend l'avis ou reprend la grille avant de l'envoyer à la DCH      | retirée par 0316                            |
| [0157](0157-cadre-ou-non-cadre-sur-soi.md)            | Cadre ou non cadre, la seule chose qu'on règle sur son propre dossier                   | acceptée                                    |
| [0158](0158-la-fiche-recoit-le-fichier-de-la-dch.md)  | La fiche reçoit tout ce que la DCH tient sur chaque agent, la rémunération à part       | acceptée, précisée par 0163, 0201 et 0202   |
| [0159](0159-l-import-lit-le-fichier-de-la-dch.md)     | L'import lit le fichier de la DCH : corrections, réimport, postes et N+1 par leur nom   | précisée par 0162 à 0164, 0178, 0179, 0181  |
| [0160](0160-l-import-ecrit-les-unites-sans-faute.md)  | L'import écrit les unités sans faute, lit « 01-mars-04 » et prend « NA » pour vide      | acceptée, précisée par 0161 et 0363         |
| [0161](0161-les-intitules-de-poste-sans-faute.md)     | Les intitulés de poste sortent de l'import sans faute, accordés au sexe de la personne  | acceptée                                    |
| [0162](0162-import-de-la-prime-de-transport.md)       | L'import reprend la prime de transport du fichier de la DCH sur la fiche                | acceptée, précisée par 0163                 |
| [0163](0163-l-import-reprend-la-remuneration.md)      | L'import reprend la rémunération, la banque, l'IPRES et la filiation du fichier         | acceptée, précisée par 0202                 |
| [0164](0164-type-de-contrat-deduit.md)                | Un type de contrat vide se déduit de la date de fin : un CDD avec, un CDI sans          | acceptée, révisée par 0359                  |
| [0165](0165-vider-l-import.md)                        | L'administrateur peut vider l'import pour recommencer : ce que l'import a créé, seul    | acceptée                                    |
| [0166](0166-mission-et-ponctuelle-retirees.md)        | « Mission » et « Absence ponctuelle » ne sont plus des types d'absence posés d'office   | acceptée                                    |
| [0167](0167-essayer-en-mode-production.md)            | On essaie l'application en mode production (pnpm start), on la développe avec Turbopack | acceptée, précisée par 0170                 |
| [0168](0168-champs-par-lignes-pleines.md)             | Générer des documents : les champs par lignes pleines, la prime de transport préremplie | acceptée, précisée par 0174                 |
| [0169](0169-champ-de-date.md)                         | Les dates se tapent en jj/mm/aaaa et se choisissent dans notre calendrier, partout      | acceptée                                    |
| [0170](0170-page-montree-d-un-bloc.md)                | La page qui arrive se montre d'un bloc, sans squelette fugitif, à largeur constante     | acceptée                                    |
| [0171](0171-maladie-visible-du-n1.md)                 | La maladie se lit comme les autres motifs d'absence : le N+1 la voit                    | acceptée                                    |
| [0172](0172-disponibilite-deux-ans.md)                | La disponibilité dure deux ans au plus, renouvelable, pour le type comme les documents  | acceptée                                    |
| [0173](0173-papier-de-la-charte.md)                   | Les documents de la DCH sur le papier de la charte de l'APIX ; le fond clair #F5F7F9    | précisée (0175), révisée de 0185 à 0213     |
| [0174](0174-fiches-depuis-le-dossier.md)              | Fiches préremplies au dossier, prime de transport facultative, stage de 1 à 6 mois      | acceptée, précisée par 0189, 0197           |
| [0175](0175-date-entre-numero-et-emetteur.md)         | La date de l'en-tête, à égale distance du numéro et de l'émetteur                       | acceptée                                    |
| [0176](0176-sans-dossier-ou-avant-le-depart.md)       | Certificat de travail et attestation de stage, sans dossier ou avant le départ          | acceptée                                    |
| [0177](0177-fiche-d-une-unite-stable.md)              | La fiche d'une unité s'ouvre entière, et les fenêtres se posent sans flou               | acceptée, en partie remplacée (0180)        |
| [0178](0178-services-sous-un-departement.md)          | Les services se rangent sous un département ; le N+1 d'office est le chef de l'unité    | acceptée, précisée par 0179 et 0362         |
| [0179](0179-organigramme-avant-l-import.md)           | Avant d'importer, l'organigramme final : agents à placer, responsables à désigner       | acceptée, précisée par 0362                 |
| [0180](0180-fiches-au-centre.md)                      | Les fiches s'ouvrent au centre de l'écran                                               | acceptée                                    |
| [0181](0181-matricule-en-double-et-anciennete.md)     | Un matricule en double : 50A et 50B, la lettre selon l'ancienneté                       | acceptée                                    |
| [0182](0182-profil-de-l-offre.md)                     | L'offre : le français d'office, le niveau de chaque langue, l'expérience pour le poste  | acceptée, en partie remplacée (0184)        |
| [0183](0183-badges-aux-coins-de-8-px.md)              | Les badges aux coins de 8 px                                                            | acceptée                                    |
| [0184](0184-niveaux-de-langue-facultatifs.md)         | Les niveaux de langue d'une offre : sans « Notions », et facultatifs                    | acceptée                                    |
| [0185](0185-certificat-a-la-charte.md)                | Le certificat d'APIX Academy à la charte de l'APIX                                      | acceptée                                    |
| [0186](0186-courriels-a-la-charte.md)                 | Les courriels à la charte de l'APIX                                                     | acceptée, révisée par 0410                  |
| [0187](0187-connexion-a-la-charte.md)                 | Les écrans de connexion à la charte de l'APIX, toujours en clair                        | acceptée, rév. 0229/0430, compl. 0282       |
| [0188](0188-verification-a-la-charte.md)              | La vérification d'un certificat à la charte de l'APIX                                   | acceptée, révisée par 0229                  |
| [0189](0189-lettre-de-demande.md)                     | La lettre de demande, jointe par l'agent, lue et reprise par qui traite la demande      | acceptée, précisée par 0190, 0191, 0193     |
| [0190](0190-demande-figee.md)                         | Au titre d'une demande, l'identité de l'agent et la date de la demande sont figées      | acceptée, précisée par 0197                 |
| [0191](0191-une-demande-a-la-fois.md)                 | Une demande de document se traite seule, en un écran                                    | acceptée, précisée par 0192                 |
| [0192](0192-une-demande-cochee.md)                    | Une demande de document se coche, une seule à la fois                                   | acceptée                                    |
| [0193](0193-traitee-cote-agent.md)                    | Côté agent, une demande traitée sans filet, sans « Nouveau », sans lettre               | acceptée                                    |
| [0194](0194-temps-a-la-minute.md)                     | Le temps d'une demande de document se lit à la minute                                   | acceptée, précisée par 0196                 |
| [0195](0195-lecteur-pdf-fluide.md)                    | Le lecteur PDF peint une page à la fois et ne bouge rien pendant le défilement          | acceptée                                    |
| [0196](0196-temps-reel-de-la-demande.md)              | Le temps d'une demande de document se lit en temps réel                                 | acceptée                                    |
| [0197](0197-agent-choisi-fiche-figee.md)              | Sur « Générer des documents », l'agent choisi fige ce que son dossier donne             | acceptée, précisée par 0199                 |
| [0198](0198-declaration-de-mouvement-de-la-dch.md)    | La déclaration de mouvement du travailleur, la DCH la produit : elle ne se demande pas  | acceptée                                    |
| [0199](0199-declaration-depuis-le-dossier.md)         | La déclaration de mouvement se préremplit du dossier de la personne                     | acceptée                                    |
| [0200](0200-lois-hors-de-mon-espace.md)               | « Lois & Règlementations » se retire de Mon espace, pour l'instant                      | acceptée                                    |
| [0201](0201-cni-seule-piece-du-dossier.md)            | La pièce d'identité d'un dossier est la CNI, et seulement elle                          | acceptée, précisée par 0202                 |
| [0202](0202-cni-rib-et-domiciliation-sur-la-fiche.md) | La fiche d'un agent : CNI et RIB en chiffres groupés, domiciliation par oui ou par non  | acceptée                                    |
| [0203](0203-documents-en-noir-ancien-pied.md)         | Les documents de la DCH en noir, l'ancien pied de page de l'APIX remis au propre        | acceptée, révisée par 0337                  |
| [0204](0204-connexion-par-code.md)                    | La connexion par code : nom de famille, adresse professionnelle, code reçu par email    | compl. 0210/0246/0247, rév. 0229/0321/0354  |
| [0205](0205-fiche-d-entretien-annuel.md)              | La fiche d'entretien annuel d'évaluation S1/EN05 : son texte corrigé et son PDF         | acceptée, révisée 7 fois, de 0206 à 0324    |
| [0206](0206-fiche-a-l-en-tete-du-modele.md)           | La fiche d'entretien à l'en-tête du modèle, avec le bleu et l'orange de l'APIX          | acceptée, couleurs retouchées : 0207        |
| [0207](0207-fiche-titre-noir-sections-en-bleu.md)     | La fiche d'entretien : titre en noir, numéros de section en bleu, sans barres en pied   | acceptée                                    |
| [0208](0208-fiche-d-entretien-vierge.md)              | La fiche d'entretien vierge, toutes ses sections à remplir à la main                    | acceptée, révisée 8 fois, de 0209 à 0324    |
| [0209](0209-paraphes-sur-la-fiche-d-entretien.md)     | Les paraphes sur la fiche d'entretien, et les lignes de la section 8.4                  | acceptée, révisée par 0283                  |
| [0210](0210-connexion-de-l-administration.md)         | La page de connexion de l'administration, à l'adresse et au mot de passe                | acceptée, complétée par 0211 et 0222        |
| [0211](0211-mode-campagne-et-accueil.md)              | Le mode campagne et l'accueil de l'évaluation annuelle, sans menu                       | rév. 10 fois (0212-0290), compl. 0312/0315  |
| [0212](0212-barre-de-la-campagne.md)                  | La barre de la campagne, son titre en grand ; la connexion des agents par code          | compl. (0219), rév. (0231, 0321, 0375)      |
| [0213](0213-fond-clair-fafafa.md)                     | Le fond clair de l'application revient à #FAFAFA                                        | remplacée par 0375                          |
| [0214](0214-bouton-m-auto-evaluer.md)                 | Le bouton M'auto-évaluer et la coche bleue de l'auto-évaluation faite                   | complétée 0217, révisée 0220, 0226, 0227    |
| [0215](0215-formulaire-d-auto-evaluation.md)          | Le formulaire d'auto-évaluation de la campagne, sur la fiche S1/EN05                    | compl. 0216/0280, rév. 8 fois (0233 à 0339) |
| [0216](0216-evaluation-par-le-n1.md)                  | L'évaluation par le N+1 sur la fiche S1/EN05, à côté de l'auto-évaluation de l'agent    | compl. 0217, rév. 11 fois, de 0226 à 0356   |
| [0217](0217-validation-par-l-agent.md)                | La validation de l'évaluation par l'agent, ou son renvoi au N+1 avec un mot             | compl. 0218/0268, rév. 0220 à 0294 (6 fois) |
| [0218](0218-commentaires-du-n2.md)                    | Les commentaires du N+2, sur la fiche validée par l'agent, transmis au N+1              | compl. 0221, révisée 9 fois, de 0226 à 0417 |
| [0219](0219-date-dans-la-barre-de-la-campagne.md)     | La date du jour dans la barre de la campagne, sans le calendrier des jours fériés       | acceptée, révisée par 0243                  |
| [0220](0220-periode-d-evaluation-sur-l-accueil.md)    | La période d'évaluation annuelle sur l'accueil, ses deux temps expliqués                | acceptée, rév. 0223/0227/0258, compl. 0439  |
| [0221](0221-transmission-a-la-dch.md)                 | La transmission de la fiche à la DCH par le N+1, et le suivi de la DCH                  | rév. 13 fois (0226-0417), compl. 4 fois     |
| [0222](0222-administration-de-la-campagne.md)         | L'administration de la campagne : les dates, qui évalue qui, l'import du personnel      | compl. 0271/0274, rév. 0227/0233/0289/0310  |
| [0223](0223-statut-et-puces-de-la-periode.md)         | Le statut en toutes lettres, et les puces de la période aux textes de l'APIX            | acceptée, rév. par 0236, 0237, 0245, 0298   |
| [0224](0224-en-tete-de-l-agent.md)                    | L'en-tête de l'agent : direction en entier, email pro, supérieur hiérarchique accordé   | acceptée, complétée par 0248, 0264 et 0366  |
| [0225](0225-en-tete-sans-matricule.md)                | L'en-tête et les cartes des agents sans le matricule, le poste seul sous le nom         | acceptée                                    |
| [0226](0226-auto-evaluation-faite-ou-non.md)          | L'auto-évaluation faite ou non faite, un point vert ou rouge sur les cartes             | acceptée, révisée par 0234, 0250 et 0252    |
| [0227](0227-accueil-a-la-charte.md)                   | L'accueil de la campagne à la charte de l'APIX : bandeau, titres en Anton, tuiles       | révisée 7 fois, de 0228 à 0378              |
| [0228](0228-bandeau-droit.md)                         | Le bandeau de l'accueil, droit, souligné d'un filet orange                              | acceptée, révisée par 0229                  |
| [0229](0229-pied-droit-et-nom-en-capitales.md)        | Le pied droit des écrans de la charte, et le nom de famille en capitales sans accents   | acceptée, révisée par 0230                  |
| [0230](0230-email-sans-propositions.md)               | L'adresse professionnelle de la connexion, sans les propositions du navigateur          | acceptée                                    |
| [0231](0231-titre-de-la-barre-en-anton.md)            | Le titre de la barre de la campagne en Anton, en capitales                              | acceptée, révisée par 0232                  |
| [0232](0232-titre-de-la-barre-plus-petit.md)          | Le titre de la barre de la campagne, un peu plus petit                                  | acceptée                                    |
| [0233](0233-pages-de-la-campagne-a-la-charte.md)      | Les pages de la campagne à la charte de l'APIX : bandeau, étapes numérotées, titres     | acceptée, révisée par 0240 et 0242          |
| [0234](0234-cartes-des-agents.md)                     | Les cartes des agents comme celles des événements de la plateforme, avec l'email pro    | acceptée, révisée par 0235 et 0250          |
| [0235](0235-statut-sur-les-cartes-de-l-equipe.md)     | Le statut à droite de l'email, sur les cartes de Mon équipe                             | acceptée, révisée par 0250 et 0257          |
| [0236](0236-puces-de-la-periode-reformulees.md)       | Deux puces de la période reformulées par l'APIX                                         | acceptée, révisée par 0237                  |
| [0237](0237-puce-des-objectifs-raccourcie.md)         | La puce des objectifs de l'année à venir, raccourcie                                    | acceptée, révisée par 0272                  |
| [0238](0238-reponses-oui-non-et-puces.md)             | Les réponses par oui ou non et en puces de l'auto-évaluation, souhaits obligatoires     | compl. 0251/0259/0261/0320, rév. 0345/0382  |
| [0239](0239-trois-a-cinq-objectifs-a-venir.md)        | De trois à cinq objectifs pour l'année à venir, fixés par le N+1                        | compl. 0262, rempl. 0272, reprise 0274      |
| [0240](0240-titres-de-section-plus-petits.md)         | Les titres de section de la campagne, un peu plus petits                                | acceptée                                    |
| [0241](0241-valider-l-auto-evaluation.md)             | Valider son auto-évaluation, la fiche en PDF, et la barre au bas de la page             | rév. 5 fois (0242 à 0438), compl. 0260/0303 |
| [0242](0242-bandeau-de-l-auto-evaluation.md)          | Le bandeau de l'auto-évaluation, sans icône, Modifier à droite                          | révisée par 0438, complétée par 0350        |
| [0243](0243-date-de-la-campagne-dans-un-cadre.md)     | La date de la barre de la campagne, dans un cadre                                       | acceptée                                    |
| [0244](0244-fiche-sans-objectif-sans-echelle.md)      | La fiche sans objectif, la mention seule, sans l'échelle                                | acceptée, compl. 0275, révisée par 0324     |
| [0245](0245-puce-de-l-entretien-avec-le-n1.md)        | La puce de l'entretien : votre N+1, au lieu de votre supérieur hiérarchique             | acceptée                                    |
| [0246](0246-code-au-dossier-en-campagne.md)           | En campagne, le code part à l'adresse du dossier, et le compte s'ouvre au premier code  | acceptée, révisée par 0288 et 0365          |
| [0247](0247-cles-d-acces.md)                          | Les clés d'accès : le code à la première connexion, puis Face ID ou l'empreinte         | suspendue par 0434, rév. 0288/0321/0431     |
| [0248](0248-civilite-du-n1-a-la-transmission.md)      | La confirmation de l'auto-évaluation nomme le N+1 avec sa civilité                      | acceptée, révisée par 0296                  |
| [0249](0249-titre-des-fenetres-a-la-ligne.md)         | Le titre d'une fenêtre passe à la ligne, il n'est plus coupé                            | acceptée                                    |
| [0250](0250-cartes-sans-point-ni-fiche.md)            | Les cartes des agents sans point de couleur, et sans la fiche dans Mon équipe           | acceptée, révisée par 0253                  |
| [0251](0251-synthese-du-n1-en-puces.md)               | Les points forts et les axes de développement du N+1, en puces                          | acceptée, révisée par 0292                  |
| [0252](0252-etapes-sans-n2-etat-en-bleu.md)           | La bande des étapes : sans les commentaires du N+2 chez le N+1, l'état en bleu          | acceptée, révisée par 0258 et 0371          |
| [0253](0253-point-des-groupes-de-l-equipe.md)         | Le point de couleur revient devant les titres de groupe de Mon équipe                   | acceptée, révisée par 0388                  |
| [0254](0254-barre-sans-ce-qui-manque.md)              | La barre au bas de la fiche ne dresse plus la liste de ce qui manque                    | acceptée                                    |
| [0255](0255-fiches-a-commenter.md)                    | Fiches d'évaluation à commenter : sur l'accueil du N+2, les fiches validées par l'agent | révisée par 0278, 0286, 0289, 0417, 0418    |
| [0256](0256-suivi-des-evaluations-dans-la-barre.md)   | Le suivi des évaluations s'ouvre d'un bouton de la barre, à gauche de la date           | acceptée, compl. 0285, révisée par 0326     |
| [0257](0257-cartes-de-l-equipe-ouvertes.md)           | Mon équipe : toutes les cartes s'ouvrent, et l'auto-évaluation faite y dit sa date      | acceptée, complétée par 0453                |
| [0258](0258-evaluation-par-le-n1.md)                  | Évaluation par le N+1, dans la période et dans la bande des étapes                      | acceptée                                    |
| [0259](0259-lecture-des-reponses.md)                  | La lecture des réponses : le oui et ses puces ensemble, les puces au bord               | acceptée                                    |
| [0260](0260-valider-l-evaluation-du-n1.md)            | Valider chez le N+1 : la fiche en PDF avant de la transmettre à l'agent                 | remplacée par 0445                          |
| [0261](0261-autres-realisations-en-puces.md)          | Autres réalisations en dehors des objectifs, en puces                                   | acceptée                                    |
| [0262](0262-aide-a-la-redaction-des-objectifs.md)     | Comment définir des objectifs : une fiche d'aide à côté du titre des objectifs          | acceptée, révisée 4 fois, de 0263 à 0325    |
| [0263](0263-fiche-des-objectifs-resserree.md)         | La fiche Comment définir des objectifs, resserrée : son titre, cinq parties             | acceptée                                    |
| [0264](0264-reperes-sans-le-type-de-l-unite.md)       | Sous Département et Service, le nom de l'unité sans ce mot                              | acceptée                                    |
| [0265](0265-entretien-confirme-et-date.md)            | Le N+1 confirme l'entretien avec l'agent et en donne la date                            | acceptée, rév. 0283/0356, compl. 0301       |
| [0266](0266-confirmation-du-n1.md)                    | Votre évaluation sera transmise à … : la confirmation du N+1                            | acceptée, révisée par 0267 et 0284          |
| [0267](0267-validation-sans-renvoi.md)                | L'agent valide son évaluation, sans pouvoir la renvoyer au N+1                          | acceptée, révisée par 0285 et 0357          |
| [0268](0268-telechargement-par-l-agent.md)            | Télécharger : l'agent enregistre son évaluation en PDF, sans la partie réservée         | acceptée, rév. 0269/0370, compl. 0279/0317  |
| [0269](0269-telechargement-apres-validation.md)       | Télécharger n'apparaît qu'une fois l'évaluation validée                                 | acceptée                                    |
| [0270](0270-remise-a-zero-de-la-campagne.md)          | Remettre à zéro les fiches de la campagne après des essais                              | acceptée, compl. 0271/0333/0343/0344/0455   |
| [0271](0271-remise-a-zero-dans-l-administration.md)   | Remettre à zéro : l'administration remet la fiche d'un agent à zéro                     | acceptée, complétée par 0455                |
| [0272](0272-evaluation-sans-objectifs-a-venir.md)     | L'évaluation ne fixe plus les objectifs de l'année suivante                             | acceptée, compl. 0274, rév. 0292 et 0357    |
| [0273](0273-fiche-verrouillee-a-la-fin.md)            | À la fin de l'évaluation, la fiche est verrouillée                                      | acceptée                                    |
| [0274](0274-campagne-des-objectifs.md)                | La fixation des objectifs, une campagne à part, en début d'année                        | acceptée, compl. 0280, révisée par 0325     |
| [0275](0275-notes-des-objectifs-de-0-a-3.md)          | Les objectifs se notent de 0 à 3, avec le relevé des notes et leur moyenne              | acceptée, révisée 4 fois, de 0276 à 0324    |
| [0276](0276-notes-de-1-a-4-et-arrondi-a-2.md)         | Les objectifs se notent de 1 à 4 ; le N+1 peut arrondir la moyenne à 2 en le justifiant | acceptée, révisée par 0277, 0323 et 0324    |
| [0277](0277-moyennes-sans-zeros-inutiles.md)          | Les moyennes des objectifs s'écrivent sans zéros inutiles : 3 / 4, 2,5 / 4, 1,67 / 4    | acceptée, révisée par 0323                  |
| [0278](0278-envoi-simultane-a-l-agent-et-au-n2.md)    | La fiche part à l'agent et, au choix du N+1, au N+2 en même temps                       | remplacée par 0417                          |
| [0279](0279-telechargement-par-le-n1-et-le-n2.md)     | Le N+1 et le N+2 téléchargent aussi la fiche complète en PDF                            | acceptée, révisée par 0281, 0289 et 0370    |
| [0280](0280-saisie-sans-perte.md)                     | La saisie ne se perd plus : relances, copie locale ; Continuer mon auto-évaluation      | acceptée, révisée par 0291 et 0450          |
| [0281](0281-bouton-telecharger.md)                    | Le bouton de téléchargement dit Télécharger, partout                                    | acceptée                                    |
| [0282](0282-polices-et-theme-sans-saut.md)            | Les polices et le thème justes dès le premier affichage, déconnexion comprise           | acceptée, révisée par 0430                  |
| [0283](0283-case-de-l-entretien-et-section-8-4.md)    | La case de l'entretien ne parle plus des objectifs, et la section 8.4 disparaît         | acceptée                                    |
| [0284](0284-transmission-pour-signature.md)           | Transmettre pour signature, à l'agent comme au N+2                                      | acceptée                                    |
| [0285](0285-valider-mon-evaluation-en-haut.md)        | Valider mon évaluation monte en haut, à gauche de la date, sans la mention de la fiche  | acceptée, rév. 0294 et 0326, compl. 0303    |
| [0286](0286-fiches-pour-avis-et-commentaire.md)       | Fiche transmise pour avis et commentaire : section du N+2, sans l'état sur les cartes   | acceptée, révisée par 0287                  |
| [0287](0287-fiche-transmise-pour-commentaire.md)      | Fiche transmise pour commentaire : la section du N+2, sans pour avis                    | remplacée par 0418                          |
| [0288](0288-connexion-et-infrastructure-durcies.md)   | La connexion et l'infrastructure durcies après l'audit                                  | acceptée                                    |
| [0289](0289-n2-garde-et-gestes-reverifies.md)         | Campagne : le N+2 de l'envoi garde la fiche, l'évaluateur se fige, gestes revérifiés    | acceptée, révisée par 0311 et 0417          |
| [0290](0290-api-fermee-hors-campagne.md)              | Plateforme : l'API fermée hors campagne, et les abus bornés                             | acceptée, révisée par 0373                  |
| [0291](0291-client-web-saisies-et-session.md)         | Client web : saisies liées au compte, déconnexion sûre, retour vérifié                  | acceptée, complétée par 0432                |
| [0292](0292-bilan-tire-des-competences.md)            | Fiche : points forts et faibles tirés des compétences, sans plan d'action               | acceptée, révisée par 0293 et 0295          |
| [0293](0293-synthese-de-l-evaluation.md)              | La partie 4 de la fiche : Synthèse de l'évaluation, sans le numéro 4.1                  | acceptée, complétée par 0323                |
| [0294](0294-commentaires-de-l-agent.md)               | Validation par l'agent : ses commentaires au choix, Valider mon évaluation au bas       | acceptée, complétée par 0437                |
| [0295](0295-competences-manageriales.md)              | Fiche : cinq compétences managériales quand l'agent encadre une équipe                  | acceptée, révisée par 0297, compl. 0322     |
| [0296](0296-reprise-de-l-auto-evaluation.md)          | L'agent reprend son auto-évaluation transmise, tant que le N+1 n'a rien saisi           | acceptée                                    |
| [0297](0297-competences-dans-l-auto-evaluation.md)    | L'agent évalue aussi ses compétences dans son auto-évaluation, à la première personne   | acceptée, complétée par 0322                |
| [0298](0298-puce-des-objectifs-de-l-annee-ecoulee.md) | La puce des objectifs à évaluer : l'année écoulée, au lieu de l'année en cours          | acceptée                                    |
| [0299](0299-courriels-d-etape-de-la-campagne.md)      | Un courriel à chaque étape de la campagne, à qui doit agir ensuite                      | compl. 0300, 0301, 0373 ; rév. 0417         |
| [0300](0300-recapitulatif-quotidien-de-la-dch.md)     | Chaque jour ouvré à 16 h, la DCH reçoit le nombre de fiches transmises                  | remplacée par 0373                          |
| [0301](0301-entretien-fixe-par-le-n1.md)              | Le N+1 fixe l'entretien d'évaluation, et l'invitation part aux deux calendriers         | remplacée par 0348                          |
| [0302](0302-entretien-dans-le-calendrier-du-n1.md)    | L'entretien dans le calendrier Microsoft 365 du N+1, et sur Teams                       | remplacée par 0348                          |
| [0303](0303-telecharger-l-auto-evaluation.md)         | « Télécharger » sur l'auto-évaluation transmise : l'aperçu du PDF, puis le fichier      | acceptée, compl. 0304, révisée par 0350     |
| [0304](0304-apercu-plus-large.md)                     | L'aperçu de l'auto-évaluation, dans une fenêtre un peu plus large                       | acceptée                                    |
| [0305](0305-lieu-de-l-entretien-au-choix.md)          | Le lieu de l'entretien : présentiel ou réunion Teams, au choix, sans rien à saisir      | remplacée par 0348                          |
| [0306](0306-ajouter-au-calendrier.md)                 | Courriels de l'entretien : « Ajouter au calendrier » vers Outlook, sans pièce jointe    | remplacée par 0348                          |
| [0307](0307-suivi-oui-ou-non.md)                      | Le suivi des évaluations : Oui ou Non pour l'auto-évaluation et l'évaluation            | acceptée, révisée par 0309                  |
| [0308](0308-recapitulatif-sans-campagne.md)           | Pas de récapitulatif de la DCH pour une organisation sans fiche d'évaluation            | remplacée par 0373                          |
| [0309](0309-suivi-filtre-dans-l-en-tete.md)           | Le suivi : le matricule en colonne, OUI ou NON en texte, le filtre dans l'en-tête       | acceptée, complétée par 0318                |
| [0310](0310-definir-comme-n1.md)                      | Qui évalue qui : « Définir comme N+1 » construit l'organigramme                         | acceptée, révisée par 0348 et 0364          |
| [0311](0311-la-direction-de-la-dch-lit-sa-fiche.md)   | La personne qui dirige la DCH lit sa propre fiche, partie réservée comprise             | acceptée                                    |
| [0312](0312-plateforme-complete-en-local.md)          | La plateforme complète à côté de la campagne, en local : pnpm dev:complet               | acceptée, révisée par 0387                  |
| [0313](0313-fiches-d-evaluation-au-dossier.md)        | Le dossier de l'agent montre ses fiches d'évaluation annuelle, plus les grilles         | acceptée, complétée par 0314, 0317 et 0319  |
| [0314](0314-identite-figee-a-la-transmission.md)      | La fiche fige l'identité de l'agent le jour de sa transmission à la DCH                 | acceptée, complétée par 0318                |
| [0315](0315-evaluation-dans-la-plateforme.md)         | L'évaluation annuelle dans la plateforme : les écrans de la campagne, avec le menu      | acceptée                                    |
| [0316](0316-ancien-modele-d-evaluation-retire.md)     | L'ancien modèle d'évaluation retiré : ses grilles, son API, son éditeur, ses polices    | acceptée                                    |
| [0317](0317-fiches-des-annees-passees.md)             | L'agent et la DCH relisent les fiches des années passées, le N+1 non                    | acceptée, complétée par 0319                |
| [0318](0318-suivi-fige-a-la-transmission.md)          | Le suivi lit la direction et l'évaluateur figés, même unité renommée ou supprimée       | acceptée                                    |
| [0319](0319-annees-passees-depuis-le-suivi.md)        | La DCH relit les années passées d'un agent depuis le suivi                              | acceptée, révisée par 0347                  |
| [0320](0320-une-phrase-au-moins.md)                   | Une phrase au moins : vécu de l'année, avenir professionnel, bilan général du N+1       | acceptée, compl. 0339, rév. 0342            |
| [0321](0321-mot-de-passe-apres-le-code.md)            | Connexion : le code une fois, puis le mot de passe ; la clé d'accès facultative         | acceptée, révisée par 0431 et 0434          |
| [0322](0322-notes-des-competences-sur-100.md)         | Compétences : coefficients de 2 à 6, note sur 100, note à part pour le management       | acceptée, compl. 0323 et 0336, rév. 0338    |
| [0323](0323-objectifs-sur-100-et-note-obtenue.md)     | Objectifs notés sur 100, arrondi à 50, et la note obtenue dans la synthèse              | acceptée, rév. 0324/0338/0340, compl. 0337  |
| [0324](0324-objectifs-excellent-a-insuffisant.md)     | Objectifs : Excellent, Bien, Passable, Insuffisant ; fiche sans indicateurs ni échelle  | acceptée, révisée par 0325 et 0338          |
| [0325](0325-objectifs-sans-indicateur-de-reussite.md) | La fixation des objectifs sans indicateur de réussite : l'objectif dit sa mesure        | acceptée                                    |
| [0326](0326-evaluation-des-n1-anonyme.md)             | L'évaluation des N+1, anonyme, ouverte par la DCH ; le bouton « Synthèse » du suivi     | remplacée par 0344, sauf « Synthèse »       |
| [0327](0327-bouton-evaluation-des-n1-du-bandeau.md)   | Le bouton « Évaluation des N+1 » au style du bandeau ; « Synthèse des évaluations »     | acceptée, compl. 0332, révisée par 0344     |
| [0328](0328-questions-de-l-evaluation-des-n1.md)      | Évaluation des N+1 : sept compétences de A à D, des réponses comptées sans leur auteur  | révisée par 0329, 0330 et 0344              |
| [0329](0329-brouillon-de-l-evaluation-du-n1.md)       | Évaluer son N+1 se reprend : brouillon dans le navigateur, sans phrase d'introduction   | remplacée par 0344                          |
| [0330](0330-competences-du-n1-pour-chaque-agent.md)   | Évaluer son N+1 : des compétences qui parlent à chaque agent, tous les totaux à la DCH  | acceptée, compl. 0331, rév. 0344/0346       |
| [0331](0331-merci-de-l-evaluation-du-n1.md)           | Le merci de l'évaluation du N+1, sans phrase                                            | remplacée par 0344                          |
| [0332](0332-synthese-des-evaluations.md)              | Synthèse des évaluations : compétences, écarts, avis sur les N+1, agents à accompagner  | acceptée, compl. 0333, rév. 0334/0335/0344  |
| [0333](0333-simuler-une-campagne.md)                  | Simuler une campagne complète en local : pnpm campagne:simuler                          | acceptée, révisée par 0344 et 0349          |
| [0334](0334-synthese-en-cinq-onglets.md)              | Synthèse des évaluations simplifiée : cinq onglets, des barres simples                  | acceptée, rév. 0335/0338/0340/0344/0358     |
| [0335](0335-seuils-valoriser-accompagner.md)          | À valoriser au-dessus de 90, à accompagner sous 60 : la note obtenue seule              | acceptée, révisée par 0338 et 0351          |
| [0336](0336-poids-des-competences.md)                 | Le poids des compétences en pour cent : 60 % au lieu du coefficient 6                   | remplacée par 0338                          |
| [0337](0337-fiche-sans-pied-et-poids-vierge.md)       | La fiche en PDF sans pied de page ; la fiche vierge porte les poids de la note obtenue  | acceptée, révisée par 0338 et 0340          |
| [0338](0338-notes-sur-4-sans-poids.md)                | Notes sur 4 : objectifs de Dépassé à Non réalisé ; compétences de 4 à 1, sans poids     | acceptée, rév. 0339/0340/0351/0367          |
| [0339](0339-commentaires-des-objectifs.md)            | Note 3 « Atteint » ; l'agent ne commente plus ses objectifs, le N+1 en une phrase       | acceptée                                    |
| [0340](0340-poids-de-la-note-obtenue.md)              | Note obtenue : objectifs 60 % et compétences 40 % ; avec une équipe, 40 %, 40 % et 20 % | acceptée, révisée par 0341                  |
| [0341](0341-poids-sans-objectifs-avec-equipe.md)      | Sans objectifs, avec une équipe : compétences 70 % et capacités managériales 30 %       | acceptée                                    |
| [0342](0342-minimum-de-caracteres-en-haut.md)         | « Min 30 caractères » d'emblée, puis « Encore x caractères », en haut à droite du champ | acceptée                                    |
| [0343](0343-remise-a-zero-de-l-evaluation-des-n1.md)  | La remise à zéro de la campagne efface aussi l'évaluation des N+1 de l'année            | acceptée, révisée par 0344                  |
| [0344](0344-evaluation-du-directeur.md)               | L'évaluation des capacités managériales du Directeur, dans l'auto-évaluation            | rév. 0346, 0349, 0376, 0384, compl. 0440    |
| [0345](0345-sans-autres-commentaires.md)              | « Préoccupations et souhaits » sans « Autres commentaires »                             | acceptée                                    |
| [0346](0346-capacites-manageriales-du-directeur.md)   | L'évaluation du Directeur sur les cinq capacités managériales de la grille              | acceptée                                    |
| [0347](0347-fiche-de-suivi-de-la-dch.md)              | La fiche de suivi de la DCH : où en est l'évaluation de chaque agent, et son parcours   | rév. 0352, 0353, 0372, 0417 ; compl. 0379   |
| [0348](0348-entretien-sans-planification.md)          | L'entretien ne se fixe plus sur la plateforme : ni date, ni Teams, ni Outlook           | acceptée                                    |
| [0349](0349-directeurs-sans-attendre.md)              | Les résultats de l'évaluation des Directeurs se lisent dès la première réponse          | acceptée                                    |
| [0350](0350-telecharger-sur-le-bandeau.md)            | « Télécharger » sur le bandeau de l'auto-évaluation, à côté de « Modifier »             | acceptée, étendue par 0370                  |
| [0351](0351-seuils-3-5-et-1-5.md)                     | À valoriser au-dessus de 3,5, à accompagner sous 1,5                                    | acceptée                                    |
| [0352](0352-fiche-de-suivi-en-workflow.md)            | La fiche de suivi sans « Où en est la fiche », le parcours en « Workflow »              | acceptée                                    |
| [0353](0353-aucun-n2-sans-phrase.md)                  | « Aucun N+2 » sans phrase sur la fiche de suivi                                         | acceptée                                    |
| [0354](0354-adresse-sans-arobase.md)                  | L'adresse professionnelle se tape sans « @ » : la partie locale seule                   | acceptée, révisée par 0355                  |
| [0355](0355-adresse-des-fiches-employes.md)           | Les fiches employés saisissent l'adresse professionnelle comme la connexion             | acceptée                                    |
| [0356](0356-partie-reservee-apres-la-transmission.md) | L'entretien s'arrête aux souhaits, la partie réservée suit la transmission              | acceptée, rév. 0357, 0417, 0422 et 0445     |
| [0357](0357-formations-sans-justification.md)         | Les besoins en formation sans justification, deux textes raccourcis                     | acceptée, révisée par 0385 et 0422          |
| [0358](0358-synthese-en-deux-onglets.md)              | La synthèse des évaluations en deux onglets, des filtres à la mesure des onglets        | acceptée, révisée par 0367, 0368 et 0369    |
| [0359](0359-type-de-contrat-vide.md)                  | Un type de contrat vide reste vide : ni CDI ni CDD déduit                               | acceptée                                    |
| [0360](0360-noms-de-famille-en-capitales.md)          | Les noms de famille en capitales, partout : base, contrats, import et écrans            | acceptée                                    |
| [0361](0361-unite-projet.md)                          | Le projet, quatrième type d'unité, que dirige un chef ou une cheffe de projet           | acceptée, précisée par 0363, rév. 0366      |
| [0362](0362-interim.md)                               | L'intérim d'une unité sans responsable, confié à un agent déjà en poste ailleurs        | acceptée, complétée par 0384                |
| [0363](0363-acronyme-du-projet.md)                    | L'acronyme du projet, et les agents que la colonne « Direction » de l'import y place    | acceptée                                    |
| [0364](0364-l-agent-rejoint-l-unite-de-son-n1.md)     | Qui évalue qui : l'agent rejoint l'unité de son N+1, et l'écran le montre               | acceptée                                    |
| [0365](0365-agents-non-evalues.md)                    | Qui évalue qui, liste cochable : décochée, la personne n'est pas évaluée cette année    | acceptée                                    |
| [0366](0366-direction-et-projet-sur-la-fiche.md)      | La fiche d'un agent d'un projet : direction et projet, sans département ni service      | acceptée                                    |
| [0367](0367-synthese-note-moyenne-et-formations.md)   | Synthèse : note moyenne, objectifs atteints à 3 et besoins en formation exprimés        | acceptée, révisée par 0423                  |
| [0368](0368-synthese-onglet-classement.md)            | Synthèse : l'onglet « Classement », filtré par direction, statut et manager             | acceptée, rév. 0369/0377, compl. 0428       |
| [0369](0369-rang-dans-le-filtre.md)                   | Synthèse : rang dans le filtre, « Notes données par les N+1 », « x managers »           | acceptée                                    |
| [0370](0370-apercu-avant-telechargement.md)           | « Télécharger » ouvre l'aperçu de la fiche ; la fiche de la DCH sans l'étape du N+2     | acceptée                                    |
| [0371](0371-etapes-periode-tant-qu-a-faire.md)        | La bande des étapes : la période tant que l'étape reste à faire                         | acceptée                                    |
| [0372](0372-fiche-de-suivi-sans-initiales.md)         | La fiche de suivi : le nom sans initiales, des coches vertes pleines                    | acceptée                                    |
| [0373](0373-cloche-de-la-campagne.md)                 | La cloche de la campagne : les courriels d'étape, et chaque fiche transmise à la DCH    | acceptée, complétée par 0447                |
| [0374](0374-notes-dans-le-bandeau.md)                 | « Mon évaluation » : les notes sur 4 dans le bandeau                                    | acceptée                                    |
| [0375](0375-fond-de-la-plateforme-de-vote.md)         | Le fond de la plateforme de vote, #F5F7F9 ; la barre de la campagne en blanc            | acceptée, fond révisé par 0411              |
| [0376](0376-directeurs-en-pour-cent.md)               | Évaluation des Directeurs : les moyennes en pour cent                                   | acceptée                                    |
| [0377](0377-resume-depuis-le-classement.md)           | Classement : le résumé de l'évaluation, d'un clic sur la ligne                          | acceptée, révisée par 0380                  |
| [0378](0378-bandeau-plus-clair.md)                    | Le bandeau bleu, un cran plus clair, et ses ondes redessinées                           | acceptée                                    |
| [0379](0379-bilan-des-evaluateurs.md)                 | Le bilan des évaluateurs, depuis le suivi des évaluations                               | acceptée, révisée par 0380                  |
| [0380](0380-resume-et-bilan-plus-larges.md)           | Le résumé et le détail du bilan : plus larges, les chiffres en liste                    | acceptée                                    |
| [0381](0381-indicateurs-du-suivi-en-taux.md)          | Suivi des évaluations : les indicateurs du bandeau en taux                              | acceptée                                    |
| [0382](0382-missions-et-competences-a-developper.md)  | Préoccupations et souhaits : missions et compétences à développer en deux questions     | acceptée, révisée par 0420                  |
| [0383](0383-image-postgres-de-la-ci.md)               | CI : l'image Postgres prise sur le miroir public d'Amazon                               | acceptée                                    |
| [0384](0384-interim-evalue-par-sa-direction.md)       | L'intérim d'une direction, évalué par les agents de cette direction                     | acceptée                                    |
| [0385](0385-catalogue-des-formations.md)              | Les besoins en formation, choisis dans un catalogue                                     | acceptée, révisée par 0421                  |
| [0386](0386-classeur-de-la-synthese.md)               | La synthèse des évaluations, téléchargée en classeur Excel                              | acceptée, rév. 0421/0423, compl. 0419/0425  |
| [0387](0387-contrats-compiles-au-demarrage.md)        | pnpm dev:complet recompile les contrats à chaque démarrage                              | acceptée                                    |
| [0388](0388-a-evaluer-et-ses-onglets.md)              | Accueil : « À évaluer », et des onglets par étape avec leur nombre                      | acceptée, révisée par 0418 et 0446          |
| [0389](0389-import-des-objectifs.md)                  | Importer les objectifs de l'année depuis le classeur de la DCH                          | acceptée, révisée par 0435, 0441            |
| [0390](0390-dependances-sans-faille-connue.md)        | Des dépendances sans faille connue, et une CI qui y veille                              | acceptée                                    |
| [0391](0391-classeurs-lus-sans-piege.md)              | Des classeurs lus en un seul passage, et des textes que la base accepte                 | acceptée, révisée par 0435                  |
| [0392](0392-connexion-durcie.md)                      | Une connexion qu'un tiers ne bloque pas, et qui ne mène qu'au site                      | acceptée                                    |
| [0393](0393-campagne-durcie.md)                       | Une campagne aux transitions sûres, au journal sobre et aux documents bornés            | acceptée                                    |
| [0394](0394-saisies-sans-perte.md)                    | Des saisies qui ne se perdent pas, et des pages qui disent quoi faire                   | acceptée, complétée par 0432 et 0449        |
| [0395](0395-version-des-saisies.md)                   | Deux onglets ne s'écrasent plus : la version de la saisie                               | acceptée                                    |
| [0396](0396-fluidite.md)                              | Une plateforme plus légère : moins de code, rien qui saute, rien qui attend             | acceptée, complétée par 0444 et 0450        |
| [0397](0397-accessibilite.md)                         | Une plateforme lisible, au clavier comme au téléphone                                   | acceptée                                    |
| [0398](0398-administration-sans-lecture.md)           | Le compte d'administration règle la campagne sans en lire le contenu                    | acceptée                                    |
| [0399](0399-cle-d-acces-obligatoire.md)               | La clé d'accès, obligatoire pour l'administration et la DCH                             | remplacée par 0413                          |
| [0400](0400-risques-acceptes.md)                      | Deux risques connus, gardés en connaissance de cause                                    | acceptée                                    |
| [0401](0401-mot-de-passe-sans-le-prenom.md)           | Le mot de passe : dix caractères, différent du prénom, deux règles gardées au serveur   | acceptée                                    |
| [0402](0402-reponses-d-une-phrase-bornees.md)         | Les réponses d'une phrase tiennent en quatre lignes : 350 caractères, sans l'afficher   | acceptée                                    |
| [0403](0403-transmissions-sous-la-version-lue.md)     | Les transmissions sous la version lue ; le brouillon des Directeurs versionné           | acceptée                                    |
| [0404](0404-copies-du-navigateur-chiffrees.md)        | Les copies du navigateur, chiffrées pour leur compte                                    | acceptée                                    |
| [0405](0405-retrait-des-cles-d-acces.md)              | Les clés d'accès du compte, et le retrait de celle d'un appareil perdu                  | suspendue par 0434, dernière clé rév. 0413  |
| [0406](0406-reporte-au-deploiement-complet.md)        | Reporté au déploiement complet : CNI et RIB liés au dossier, changement de clé          | acceptée                                    |
| [0407](0407-deploiement-de-la-campagne.md)            | Le déploiement de la campagne : un serveur, Caddy, systemd, versions et sauvegardes     | acceptée, complétée par 0452                |
| [0408](0408-sharp-en-webassembly.md)                  | Sharp en WebAssembly sur un processeur sans x86-64-v2                                   | remplacée par 0409                          |
| [0409](0409-images-des-courriels-sans-sharp.md)       | Les images des courriels sans sharp sur le serveur                                      | remplacée par 0410                          |
| [0410](0410-courriels-legers-comme-le-vote.md)        | Des courriels légers, comme ceux du vote : ni image, ni police, ni lien suivi           | acceptée                                    |
| [0411](0411-fond-fafafa-a-nouveau.md)                 | Le fond des pages revient à #FAFAFA                                                     | acceptée                                    |
| [0412](0412-ecran-du-code-sans-indesirables.md)       | L'écran du code ne renvoie plus aux courriers indésirables                              | acceptée                                    |
| [0413](0413-cle-d-acces-facultative-a-nouveau.md)     | La clé d'accès redevient un choix pour l'administration et la DCH                       | acceptée, révisée par 0434                  |
| [0414](0414-messages-sans-encadre-teinte.md)          | Des messages sans encadré teinté, comme dans les grands logiciels en ligne              | acceptée                                    |
| [0415](0415-logo-dans-l-onglet.md)                    | L'onglet du navigateur porte le logo de l'APIX                                          | acceptée, révisée par 0426 et 0433          |
| [0416](0416-mot-de-passe-oublie-sans-question.md)     | « Mot de passe oublié » de l'administration, sans « Vous l'avez retrouvé ? »            | acceptée                                    |
| [0417](0417-parcours-de-signature.md)                 | Le parcours de signature : l'agent et le N+1 valident, puis la fiche part seule         | acceptée, révisée par 0422 et 0448          |
| [0418](0418-onglets-a-evaluer-et-a-valider.md)        | « À évaluer » sans « Tout », et « À valider » détaché pour le N+2                       | acceptée, révisée par 0446                  |
| [0419](0419-archive-des-fiches.md)                    | « Télécharger les fiches », l'archive des fiches transmises à la DCH                    | révisée par 0442, complétée par 0427        |
| [0420](0420-missions-en-lien-avec-le-profil.md)       | La question des missions, en lien avec le profil de l'agent                             | acceptée                                    |
| [0421](0421-liste-des-formations-de-la-dch.md)        | Les besoins en formation, cochés dans la liste de la DCH                                | acceptée, complétée par 0444                |
| [0422](0422-partie-reservee-avec-l-evaluation.md)     | La partie réservée se remplit avec l'évaluation, avant la transmission pour signature   | acceptée, révisée par 0424, 0443, 0445      |
| [0423](0423-synthese-bouton-excel-et-formations.md)   | La synthèse : le bouton « Excel », et les besoins en formation avant les agents         | acceptée                                    |
| [0424](0424-partie-reservee-avant-l-entretien.md)     | La partie réservée avant la confirmation de l'entretien                                 | acceptée                                    |
| [0425](0425-feuille-direction-du-classeur.md)         | Le classeur de la synthèse : la feuille « Direction »                                   | acceptée                                    |
| [0426](0426-icone-de-l-onglet-en-svg.md)              | L'onglet du navigateur : le logo de l'APIX lui-même, en SVG, sans fond                  | acceptée, révisée par 0433                  |
| [0427](0427-bouton-telechargement.md)                 | « Télécharger les fiches » dit « Téléchargement » pendant la préparation                | acceptée                                    |
| [0428](0428-recherche-du-classement.md)               | Synthèse, onglet « Classement » : rechercher un évalué                                  | acceptée                                    |
| [0429](0429-qui-evalue-qui-par-direction.md)          | Qui évalue qui : le filtre par direction, la liste par prénom                           | acceptée                                    |
| [0430](0430-connexion-au-theme-du-navigateur.md)      | Les écrans de la connexion suivent le thème ; en sombre, le logo en blanc               | acceptée                                    |
| [0431](0431-connexion-par-le-mot-de-passe-d-abord.md) | La connexion s'ouvre toujours sur l'adresse et le mot de passe                          | acceptée, révisée par 0434                  |
| [0432](0432-deconnexion-sans-attente.md)              | La déconnexion sans attente : l'écran de connexion préparé dès le menu                  | acceptée                                    |
| [0433](0433-icone-carree-de-l-onglet.md)              | L'icône de l'onglet : le logo de l'APIX centré dans un carré, à ses proportions         | acceptée                                    |
| [0434](0434-cles-d-acces-retirees-pour-le-moment.md)  | Les clés d'accès, retirées pour le moment à la demande de la DCH                        | acceptée                                    |
| [0435](0435-objectifs-longs-comme-une-cellule.md)     | Un objectif aussi long qu'une cellule d'Excel, écrit en entier dans la fiche            | acceptée, révisée par 0436                  |
| [0436](0436-objectif-de-1000-caracteres-au-plus.md)   | Un objectif porte 1 000 caractères au plus, écrit en entier dans la fiche               | acceptée                                    |
| [0437](0437-descendre-aux-commentaires.md)            | « Valider mon évaluation » mène tout droit à la question des commentaires               | acceptée, complétée par 0447                |
| [0438](0438-auto-evaluation-sans-valider.md)          | L'auto-évaluation se transmet sans « Valider », d'un seul bouton                        | acceptée, complétée par 0445                |
| [0439](0439-accueil-du-dg.md)                         | L'accueil du DG montre les deux temps de la période, sans consignes                     | acceptée                                    |
| [0440](0440-dga-evalue-par-son-equipe.md)             | Le DGA est évalué par les personnes qu'il évalue                                        | acceptée                                    |
| [0441](0441-reimport-des-objectifs-par-objectif.md)   | Un nouvel import des objectifs compare objectif par objectif et rouvre la fiche         | acceptée                                    |
| [0442](0442-preparation-des-fiches-en-cours.md)       | La préparation des fiches se dit « en cours », sans durée annoncée                      | acceptée                                    |
| [0443](0443-note-de-la-partie-reservee.md)            | La note de la partie réservée commence par ce qu'il faut faire                          | acceptée                                    |
| [0444](0444-listes-deroulantes-sans-saut.md)          | Les listes déroulantes ne font plus sauter la page                                      | acceptée                                    |
| [0445](0445-evaluation-du-n1-sans-valider.md)         | L'évaluation du N+1 se transmet sans « Valider », d'un seul bouton                      | acceptée                                    |
| [0446](0446-onglet-a-evaluer-a-la-connexion.md)       | À chaque connexion, « À évaluer » s'ouvre sur l'onglet qui demande un geste             | acceptée, complétée par 0449                |
| [0447](0447-cloche-vers-les-commentaires.md)          | « Votre évaluation est à valider », dans la cloche, mène aux commentaires               | acceptée                                    |
| [0448](0448-transmettre-au-n2-apres-coup.md)          | « Transmettre au N+2 », au bas de la fiche, rattrape la case oubliée, même à la DCH     | acceptée                                    |
| [0449](0449-session-refusee-sans-page-blanche.md)     | Une session refusée mène à la connexion, sans page blanche ni requêtes en boucle        | acceptée, révisée par 0451                  |
| [0450](0450-navigation-qui-devance-le-clic.md)        | Une navigation qui devance le clic : la page et ses données partent dès le geste        | acceptée, complétée par 0451 et 0452        |
| [0451](0451-logo-annee-et-entete-avec-la-page.md)     | Le logo, l'année et l'en-tête de la campagne paraissent avec la page                    | acceptée                                    |
| [0452](0452-api-a-l-adresse-du-site.md)               | L'API à l'adresse du site : un passage prêt, qui attend la fin de la campagne           | acceptée                                    |
| [0453](0453-carte-d-un-evalue-et-ses-deux-jours.md)   | La carte d'un évalué : le jour de l'auto-évaluation, puis celui de l'évaluation         | acceptée, révisée par 0454                  |
| [0454](0454-carte-d-un-evalue-sans-l-adresse.md)      | La carte d'un évalué sans l'adresse professionnelle                                     | acceptée                                    |
| [0455](0455-reinitialiser-la-campagne.md)             | Réinitialiser : toute la campagne de l'année repart de zéro, depuis l'administration    | acceptée                                    |
