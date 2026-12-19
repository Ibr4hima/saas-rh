# ADR-0443 : La note de la partie réservée commence par ce qu'il faut faire

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0422](0422-partie-reservee-avec-l-evaluation.md) pour le texte de sa note

## Contexte

Tant que la partie strictement réservée à la hiérarchie n'est pas
complète, une note en tête la rappelle au N+1 (ADR-0422) : « L'agent ne
voit jamais cette partie : remplissez-la hors de sa présence, avant de
transmettre pour signature. » L'APIX demande une autre phrase, qui
commence par ce qu'il faut faire.

## Décision

**La note dit : « Remplissez cette partie hors de la présence de l'agent,
avant de transmettre pour signature. »** Elle s'affiche au même endroit,
dans les mêmes cas.

## Conséquences

- L'agent ne voit toujours pas la partie réservée (ADR-0422).
- La note d'une fiche transmise pour signature avant l'ADR-0422 ne change
  pas : « Évaluation transmise pour signature. Remplissez cette partie
  réservée à la hiérarchie, puis validez-la au bas de la page. »
  (ADR-0357).
