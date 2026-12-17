# ADR-0402 : Les réponses d'une phrase tiennent en quatre lignes

**Statut** : acceptée · 2026-12-17

## Contexte

Quatre réponses demandent une phrase au moins, 30 caractères (ADR-0320,
ADR-0339) : le vécu de l'année et l'avenir professionnel, dans
l'auto-évaluation ; le commentaire du N+1 sur chaque objectif, et son bilan
général. Elles gardaient la limite des textes, 2 000 caractères : de quoi
écrire une page là où la fiche attend une phrase ou deux.

## Décision

- **350 caractères au plus** pour ces quatre réponses
  (`LONGUEURS_DE_LA_FICHE.phrase`). Mesuré dans le navigateur : le champ du
  vécu tient environ 95 caractères par ligne sur un ordinateur ; 350
  caractères font trois à quatre lignes.
- **La limite ne s'affiche pas.** Le champ s'arrête à 350 caractères
  (`maxLength`), sans compteur ; le minimum reste dit en haut à droite
  (ADR-0342).
- **L'API refuse au-delà, à l'écriture seulement** : brouillon,
  transmission, aperçu, partie réservée (`autoEvaluationEcriteSchema`,
  `evaluationDuN1EcriteSchema`, `partieReserveeEcriteSchema`).
- **La lecture garde la limite des textes** : une réponse plus longue,
  écrite avant la règle, se relit toujours à l'écran, dans le PDF et dans la
  synthèse.

## Conséquences

- Les autres réponses gardent 2 000 caractères, et leur compteur près de la
  limite.
- Une réponse déjà plus longue devra être raccourcie avant le prochain
  enregistrement de sa fiche ; la production n'en a aucune.
- Sur un téléphone, 350 caractères font environ sept lignes.
