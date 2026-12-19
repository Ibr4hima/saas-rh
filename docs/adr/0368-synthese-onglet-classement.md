# ADR-0368 : Synthèse : l'onglet « Classement », filtré par direction, statut et manager

**Statut** : acceptée · 2026-12-16 · révise l'ADR [0358](0358-synthese-en-deux-onglets.md)

## Contexte

La synthèse des évaluations compte deux onglets, « Vue d'ensemble » et
« Évaluation des Directeurs » (ADR-0358). La vue d'ensemble nomme les
agents à valoriser et à accompagner, mais ne donne le rang de personne. La
DCH demande le classement de l'ensemble des agents évalués, de la meilleure
note à la plus basse, avec des filtres.

## Décision

- **Un onglet « Classement »**, entre « Vue d'ensemble » et « Évaluation
  des Directeurs » (`?onglet=classement`).
- **Un tableau** de sept colonnes : Rang, Évalué, Direction (l'abrégé, le
  nom entier en infobulle), Est manager (OUI ou NON, comme au suivi),
  Statut (Cadre ou Non-cadre), Évaluateur, Note. Il liste les fiches
  transmises à la DCH ; la note est la note obtenue chez le N+1, sur 4.
  Chaque nom ouvre la fiche.
- **Le rang** va de la meilleure note à la plus basse, puis suit l'ordre
  des noms. Deux notes égales au centième, comme elles s'affichent,
  partagent leur rang, et le rang suivant compte les ex aequo (1, 2, 2, 4).
  Une fiche sans note du N+1 ferme le tableau, sans rang.
- **Les filtres dans l'en-tête des colonnes**, comme au suivi (ADR-0309) :
  Direction, Est manager et Statut portent un chevron, qui ouvre leurs
  réponses ; la première, « Tout », retire le filtre. Est manager l'agent
  qui encadre une équipe, dont la fiche compte les capacités managériales
  (ADR-0295). Les filtres de la page, la direction et le personnel, se
  cachent sur cet onglet.
- **La note se trie** d'abord dans l'ordre décroissant ; un clic sur son
  intitulé passe à l'ordre croissant, un autre revient au décroissant. Une
  fiche sans note reste en dernier dans les deux sens.
- Un filtre ou un tri laisse à chaque ligne son rang : celui du classement
  de toutes les fiches.
- **L'évaluateur.** L'API de la synthèse rend, pour chaque fiche,
  l'évaluateur figé à sa transmission à la DCH, comme le suivi (ADR-0314,
  ADR-0318) ; sans identité figée, la personne qui a transmis la fiche.
- Sur un téléphone, le tableau défile en largeur dans sa carte, ses sept
  colonnes et leurs filtres compris.
- Le texte OUI ou NON du suivi devient un composant partagé,
  `OuiNonEnTexte`.

## Conséquences

- Les filtres du classement ne passent pas dans l'adresse ; ceux de la page
  ne changent pas le classement.
- Les calculs de la synthèse ne changent pas.
