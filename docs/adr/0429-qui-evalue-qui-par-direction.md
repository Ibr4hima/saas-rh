# ADR-0429 : Qui évalue qui : le filtre par direction, la liste par prénom

**Statut** : acceptée · 2026-12-18 · complète l'[ADR-0222](0222-administration-de-la-campagne.md)

## Contexte

La liste « Qui évalue qui » de l'administration de la campagne (ADR-0222)
se cherche par nom ou par matricule, et se filtre par évaluateur. Elle
venait dans l'ordre des noms de famille, toutes directions mêlées.
L'administration veut ne garder qu'une direction, et lire la liste par
prénom.

## Décision

**Un filtre « Direction »**, entre la recherche et le filtre des
évaluateurs : « Toutes les directions » d'abord, puis chaque direction par
son abrégé, dans l'ordre alphabétique, et « Sans direction » pour les
agents qui n'en ont pas. Il s'ajoute à la recherche et au filtre des
évaluateurs.

**La liste par prénom, dans l'ordre alphabétique**, puis par nom, sans
tenir compte des capitales ni des accents, quels que soient les filtres.

## Conséquences

- Les gestes de chaque ligne (désigner un évaluateur, le remettre à zéro)
  ne changent pas.
- Le filtre ne propose que les directions des agents de la liste.
