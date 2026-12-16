# ADR-0374 : « Mon évaluation » : les notes sur 4 dans le bandeau

**Statut** : acceptée · 2026-12-16

## Contexte

Le bandeau de « Mon évaluation » portait quatre repères : le supérieur
hiérarchique, le jour où l'évaluation était reçue, le nombre d'objectifs et
le jour de la validation. Les notes de l'évaluation ne se lisaient qu'au
bas de la fiche, dans le tableau « Note obtenue » de la synthèse
(ADR-0323, ADR-0340).

## Décision

Le bandeau porte, après le supérieur hiérarchique, les notes du N+1, sur 4,
dès l'évaluation transmise à l'agent :

- « Objectifs » : la note des objectifs, « 2,33 / 4 » ; « Aucun objectif »
  quand l'année n'en a pas ;
- « Compétences tech. et soft skills » : la note des compétences ;
- « Capacités managériales » quand l'agent encadre une équipe ; sinon
  « Note globale », la note obtenue.

Ce sont les notes du tableau « Note obtenue », calculées de la même façon.
Avant la transmission, les notes restent vides. « Reçue le » et « Validée
le » quittent le bandeau ; la validation se lit toujours à la marque à côté
du titre.

Sans objectif pour l'année, « Aucun objectif » se lit avant comme après la
transmission, et les deux autres notes suivent les poids de l'ADR-0341. La
note globale est alors celle des compétences, qui comptent seules ; pour
qui encadre une équipe, les compétences pèsent 70 % et les capacités
managériales 30 %, comme dans le tableau.

## Conséquences

- L'agent lit ses notes en tête de sa fiche, sans descendre jusqu'à la
  synthèse.
- Rien ne change de ce que l'agent voyait : les mêmes notes figuraient déjà
  dans sa fiche.
