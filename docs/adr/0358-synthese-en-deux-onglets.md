# ADR-0358 : La synthèse des évaluations en deux onglets, des filtres à la mesure des onglets

**Statut** : acceptée · 2026-12-15 · révise l'ADR [0334](0334-synthese-en-cinq-onglets.md)

## Contexte

La synthèse des évaluations comptait cinq onglets : Vue d'ensemble,
Compétences, Auto-évaluation, Évaluation des Directeurs et Agents
(ADR-0334, ADR-0344). Pour lire les fiches, il fallait passer de l'un à
l'autre. À droite, la liste des directions était plus haute que la barre
des onglets, et son texte plus grand.

## Décision

- **Deux onglets.** « Vue d'ensemble » réunit tout ce qui se lit des
  fiches, dans l'ordre des anciens onglets : les grands nombres, la note
  obtenue par direction et par catégorie de personnel, les compétences,
  l'auto-évaluation face au N+1, puis les agents à valoriser et à
  accompagner. « Évaluation des Directeurs » garde son onglet.
- **Des titres qui se suffisent.** Hors de leur onglet, les deux cartes de
  l'auto-évaluation le disent : « Auto-évaluation : les agents face à leur
  N+1 » et « Auto-évaluation et N+1, en moyenne sur 4 ».
- **Les filtres à la mesure des onglets.** La liste des directions et le
  choix du personnel ont la hauteur de la barre des onglets, 36 px, et
  leur texte en 12,5 px.

## Conséquences

- L'adresse d'un ancien onglet (`?onglet=agents`, `?onglet=competences`,
  `?onglet=auto-evaluation`) ouvre la vue d'ensemble, qui porte son
  contenu ; la direction et le personnel de l'adresse s'appliquent
  toujours.
- Les calculs de la synthèse ne changent pas.
