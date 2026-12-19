# ADR-0307 : Le suivi des évaluations : Oui ou Non pour l'auto-évaluation et l'évaluation

**Statut** : acceptée · 2026-12-07 · révise l'[ADR-0221](0221-transmission-a-la-dch.md)

## Contexte

Le tableau du suivi donnait, pour chaque agent, l'étape de sa fiche
(« Auto-évaluation non faite », « Chez le N+1 »…) et le jour de sa
transmission à la DCH, avec un filtre par étape. La DCH veut voir d'un coup
d'œil quelles auto-évaluations sont faites et quelles évaluations sont
arrivées à la DCH, et retrouver vite les fiches qui ne sont pas terminées.

## Décision

**Deux colonnes, Oui ou Non**, à la place de « Étape » et « Transmise le » :
« Auto-évaluation », Oui quand elle est transmise au N+1 ; « Évaluation »,
Oui quand la fiche est transmise à la DCH. « Oui » en vert, « Non » en
orange, le ton de ce qui attend un geste.

**Le filtre** propose « Toutes les fiches », « Auto-évaluation non faite »
et « Évaluation non faite ». Il remplace le filtre par étape et se combine
avec la recherche par nom ou matricule.

**« N+1 » devient « Évaluateur »**, et **la direction s'écrit en toutes
lettres** (« Direction du Capital Humain ») au lieu de son abrégé : l'API
du suivi la donne ainsi.

**Sur téléphone**, les deux réponses passent sous le nom :
« Auto-évaluation : Oui », « Évaluation : Non ».

Les grands nombres en tête ne changent pas.

## Conséquences

- L'étape d'une fiche en cours (chez le N+1, chez l'agent, chez le N+2, à
  transmettre) ne se lit plus dans le tableau ; « Validées par l'agent » et
  « Transmises à la DCH », en tête, en donnent les totaux.
- Le jour de la transmission à la DCH n'est plus dans le tableau ; la fiche
  ouverte le donne.
