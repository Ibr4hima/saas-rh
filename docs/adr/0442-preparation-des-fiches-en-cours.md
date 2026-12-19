# ADR-0442 : La préparation des fiches se dit « en cours », sans durée annoncée

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0419](0419-archive-des-fiches.md)

## Contexte

Pendant la préparation de l'archive des fiches (ADR-0419), une ligne sous
« Télécharger les fiches » annonce une durée : « Préparation des 32
fiches, quelques secondes… », ou « une à deux minutes… » au-delà de
quarante fiches. L'APIX demande que la ligne dise seulement que la
préparation est en cours.

## Décision

**La ligne d'attente dit « Préparation des 32 fiches en cours… »**, quel
que soit le nombre de fiches, et « Préparation de la fiche en cours… »
pour une seule. Elle n'annonce plus de durée.

## Conséquences

- Le bouton dit toujours « Téléchargement » pendant la préparation
  (ADR-0427).
- Rien ne change dans l'archive ni dans sa préparation.
