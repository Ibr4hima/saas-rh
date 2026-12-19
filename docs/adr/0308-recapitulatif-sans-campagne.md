# ADR-0308 : Pas de récapitulatif de la DCH pour une organisation sans fiche d'évaluation

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0300](0300-recapitulatif-quotidien-de-la-dch.md)

## Contexte

Le récapitulatif quotidien de la DCH (ADR-0300) inscrit, chaque jour ouvré
à partir de 16 h, une ligne par organisation, même sans fiche : c'est ce
qui l'empêche de repartir. Une organisation qui ne mène pas de campagne
d'évaluation recevait donc une ligne par jour, sans objet. Dans les tests,
une organisation d'essai inscrite ainsi ne pouvait plus être effacée : la CI
lancée après 16 h échouait.

## Décision

**Sans aucune fiche d'évaluation, l'organisation n'a pas de campagne : la
veille ne récapitule rien et n'inscrit rien.** Dès la première fiche, le
récapitulatif reprend comme dans l'ADR-0300 : le premier compte les fiches
transmises depuis le jour ouvré précédent à 16 h.

## Conséquences

- Rien ne change pour l'APIX pendant la campagne : ses fiches existent.
- Les organisations sans campagne n'accumulent plus de lignes.
- La CI ne dépend plus de l'heure à laquelle elle tourne.
