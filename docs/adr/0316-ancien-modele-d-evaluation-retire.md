# ADR-0316 : L'ancien modèle d'évaluation est retiré : les grilles, leur API et ce qui ne servait qu'à elles

**Statut** : acceptée · 2026-12-08 · retire l'[ADR-0149](0149-evaluation-sur-la-grille-de-l-apix.md) et les ADR des grilles (0150, 0151, 0153 à 0156)

## Contexte

L'évaluation annuelle se fait sur la fiche S1/EN05 de la campagne
(ADR-0211), pendant la campagne comme dans la plateforme (ADR-0315).
L'ancien modèle, les grilles (ADR-0149), n'avait plus d'écran. Restaient
son API (`/v1/evaluations`), sa table, son étape de la veille, ses deux
sujets de notification, et ce qui ne servait qu'à lui : l'éditeur de texte
mis en forme (BlockNote, ADR-0150) et deux polices des PDF.

## Décision

**Le code de l'ancien modèle est retiré** :

- l'API `/v1/evaluations` et son module, avec le PDF des grilles ;
- l'étape « évaluation » de la veille, qui annonçait l'ouverture d'une
  période aux N+1, et le circuit des grilles, qui suivait un changement de
  N+1 ;
- les sujets de notification « Mon évaluation annuelle » et « Évaluations
  de mon équipe », qui ne servaient qu'aux grilles : ils quittent les
  réglages des notifications. Les courriels de la campagne ne dépendent pas
  de ces réglages ;
- sur le site, les composants des grilles, l'éditeur de texte mis en forme
  et ses dépendances (BlockNote, Mantine) ;
- dans les contrats, les types des grilles et du texte mis en forme ;
- dans les PDF, les familles Arial et Gill Sans MT, et leurs équivalents
  libres (Arimo, Cabin) : seules les grilles les imprimaient. Times New
  Roman reste, pour la déclaration de mouvement.

**Ce que la campagne en utilisait reste**, rangé chez elle :

- qui est évalué : un agent en activité, hors stage, qui n'est pas le DG ;
- la direction, le département et le service d'une unité ;
- les initiales des paraphes, dans le module du PDF de la fiche ;
- les briques de saisie des fiches : les niveaux de A à D, la zone de
  texte, la fenêtre qui fait confirmer un geste, les messages d'erreur.

**Les avis déjà envoyés par l'ancien modèle** quittent les boîtes, et ses
appels ne se relancent plus (migration 0159), comme ceux des objectifs à
l'ADR-0149.

**La base suit la règle de l'ADR-0010** : rien ne se supprime dans la
version qui cesse de s'en servir.

- La table `evaluation_grilles` reste, inutilisée, jusqu'à une migration
  destructive, à une version suivante. D'ici là, l'effacement d'un agent et
  la purge du personnel continuent d'en retirer ses lignes, et leur trace
  au journal.
- La table `evaluation_periodes` reste : la campagne y lit ses dates. Sa
  colonne `ouverture_annoncee_le` n'est plus écrite.

## Conséquences

- Le code ne compte plus qu'une évaluation annuelle : celle de la campagne.
- Les réglages des notifications perdent deux lignes. Les préférences déjà
  enregistrées pour ces sujets restent en base, sans effet.
- Le site ne charge plus BlockNote ni Mantine.
- La migration destructive viendra à une version suivante : la table
  `evaluation_grilles`, la colonne `ouverture_annoncee_le`, les préférences
  des deux sujets retirés, et les tables des objectifs, inutilisées depuis
  l'ADR-0149. Elle demandera une sauvegarde et `MIGRATIONS_DESTRUCTIVES`.
