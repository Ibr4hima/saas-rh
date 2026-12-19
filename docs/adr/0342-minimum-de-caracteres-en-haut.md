# ADR-0342 : Le minimum de caractères se voit d'emblée, en haut à droite du champ

**Statut** : acceptée · 2026-12-15 · révise l'ADR [0320](0320-une-phrase-au-moins.md)

## Contexte

Depuis l'ADR-0320, une réponse qui demande une phrase au moins affichait
« Encore 12 caractères » sous sa zone, à droite, et seulement une fois la
saisie commencée : avant la première frappe, rien ne disait qu'il fallait
30 caractères. La personne qui dirige la DCH veut voir ce minimum d'emblée,
et en haut du champ.

## Décision

Les champs concernés demandent 30 caractères au moins : dans
l'auto-évaluation, « Comment avez-vous vécu l'année ? » et « Comment
envisagez-vous votre avenir professionnel ? » ; chez le N+1, le commentaire
de chaque objectif et le bilan général.

- **Vide**, le champ affiche « Min 30 caractères ».
- **Dès la première frappe**, « Encore 12 caractères » prend sa place et
  suit la saisie.
- **Le minimum atteint**, l'indication disparaît.
- **En haut à droite** : sur la ligne du libellé, ou, pour le bilan
  général, sur celle du titre de sa partie. Quand le libellé passe sur deux
  lignes, l'indication reste à droite de la première.

Le compteur de la limite haute reste sous la zone : il ne paraît que dans
un long texte, où l'on écrit en bas, et dont le haut peut avoir quitté
l'écran.

La zone de texte cite l'indication dans sa description
(`aria-describedby`) : un lecteur d'écran la lit en entrant dans le champ,
sans l'annoncer à chaque frappe.

`Field` (`@teranga/ui`) gagne pour cela une option facultative, `aside`,
l'élément à droite du libellé ; les autres champs ne changent pas.

## Conséquences

- Rien ne change pour l'API ni pour le PDF : la règle des 30 caractères de
  l'ADR-0320 reste la même.
