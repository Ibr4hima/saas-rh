# ADR-0352 : La fiche de suivi sans « Où en est la fiche », le parcours en « Workflow »

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0347](0347-fiche-de-suivi-de-la-dch.md)

## Contexte

La fiche de suivi de la DCH ouvrait sur un bloc « Où en est la fiche » : le
statut, depuis quand, et la date limite de l'étape (ADR-0347). Le parcours,
plus bas, montre déjà où en est la fiche. L'APIX retire le bloc et nomme le
parcours « Workflow ».

## Décision

- **Sans le bloc.** La fiche de suivi s'ouvre sur ses signataires, puis le
  workflow. La date limite de l'étape part avec le bloc.
- **« Workflow ».** La section « Parcours de la fiche » s'appelle
  « Workflow » ; ses quatre étapes datées ne changent pas.
- **Le statut sur l'étape en cours.** Sous le titre de l'étape en cours, le
  statut dans les mots de la DCH (ADR-0347), en bleu, et depuis quand :
  « En attente du N+2 pour validation · depuis le 8 décembre 2026 ». Sans
  lui, « Chez le N+1 pour évaluation » et « Évaluation en cours » ne se
  distingueraient plus. Une fiche transmise n'a plus d'étape en cours : sa
  dernière étape dit le jour de la transmission.

## Conséquences

- Ni l'API ni les contrats ne changent : `parcoursDeLaFiche` donne toujours
  le statut et son « depuis ».
- La période de la campagne ne sert plus à la fiche de suivi.
