# ADR-0428 : Synthèse, onglet « Classement » : rechercher un évalué

**Statut** : acceptée · 2026-12-18 · complète l'[ADR-0368](0368-synthese-onglet-classement.md)

## Contexte

L'onglet « Classement » de la synthèse (ADR-0368) range tous les évalués,
filtrés par direction, statut et manager. Pour retrouver une personne dans
une longue liste, il fallait la parcourir.

## Décision

**Une barre de recherche, à droite du titre « Classement »** : « Nom de
l'évalué… ». Elle trouve un évalué par son prénom et son nom, sans tenir
compte des capitales ni des accents, comme les autres recherches de la
plateforme. Elle s'ajoute aux filtres des colonnes.

**La recherche ne renumérote pas.** Chaque ligne garde le rang qu'elle a
parmi les lignes que les filtres retiennent (ADR-0369) : chercher une
personne dit sa place au classement. Le nombre à côté du titre compte les
lignes affichées. Rien ne correspond : « Aucun résultat », et les en-têtes
restent.

## Conséquences

- Le classeur Excel ne change pas : il garde toutes les fiches.
- Le tri par note et les filtres des colonnes (ADR-0368, ADR-0369), comme
  l'ouverture du résumé d'une ligne (ADR-0377), ne changent pas.
