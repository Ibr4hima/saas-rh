# ADR-0349 : Les résultats de l'évaluation des Directeurs, dès la première réponse

**Statut** : acceptée · 2026-12-15 · révise les ADR [0333](0333-simuler-une-campagne.md) et [0344](0344-evaluation-du-directeur.md)

## Contexte

L'onglet « Évaluation des Directeurs » de la synthèse n'affichait rien avant
la fin de l'auto-évaluation (ADR-0344) : pendant, deux lectures, l'une avant
une transmission et l'autre après, pouvaient dire ce que contient la
réponse d'un agent. L'APIX veut les résultats tout de suite. Dans
l'auto-évaluation, sous la partie envoyée, la ligne « Envoyée avec votre
auto-évaluation : elle ne se modifie plus. » part aussi.

## Décision

**Tout de suite.** Les résultats se lisent dès la première réponse, pendant
l'auto-évaluation : le nombre de réponses, la moyenne de chaque capacité
managériale et celle des cinq (ADR-0346). Le cadenas « Les résultats
s'afficheront à la fin de l'auto-évaluation » disparaît.

**Sans la ligne.** La partie envoyée se relit sans mention de plus.

**Toujours immuable.** « Modifier » reprend l'auto-évaluation, pas
l'évaluation du Directeur : une fois envoyée, l'évaluation du Directeur
reste en lecture et ne repart pas à la transmission suivante (ADR-0344).
Rien ne change là.

## Conséquences

- L'anonymat s'affaiblit, en connaissance de cause : deux lectures de la
  synthèse, juste avant et juste après la transmission d'un agent, peuvent
  révéler sa réponse, d'autant plus vite que les réponses sont peu
  nombreuses. Les réponses restent comptées sans leur auteur, et la
  synthèse reste réservée à la personne qui dirige la DCH (ADR-0332).
- `SyntheseDesEvaluations.directeurs` n'est plus jamais `null`, et
  `finDeLAutoEvaluation` disparaît. Pas de migration.
- `pnpm campagne:simuler` ne dit plus après quel jour ces évaluations se
  lisent.
