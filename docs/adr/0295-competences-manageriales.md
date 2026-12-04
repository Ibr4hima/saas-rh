# ADR-0295 : Cinq compétences managériales quand l'agent encadre une équipe

**Statut** : acceptée · 2026-12-03 · révise l'[ADR-0205](0205-fiche-d-entretien-annuel.md), l'[ADR-0208](0208-fiche-d-entretien-vierge.md), l'[ADR-0216](0216-evaluation-par-le-n1.md) et l'[ADR-0292](0292-bilan-tire-des-competences.md)

## Contexte

La grille « Évaluation des compétences et des performances » comptait dix
compétences pour tout le personnel, et une onzième, « Management », pour
le personnel cadre seulement, à remplir s'il y avait lieu (ADR-0205,
ADR-0216). Le statut de cadre ne dit pas qui dirige une équipe : un cadre
peut n'encadrer personne, un agent non cadre peut avoir des agents à
évaluer. La DCH a transmis une grille « Management d'équipe » de cinq
compétences pour évaluer ce travail-là.

## Décision

**Cinq compétences managériales remplacent « Management »**, après les
dix de tout le personnel, numérotées de 11 à 15 :

- Management et prise de décision ;
- Développement professionnel – Accompagnement et feedback ;
- Délégation ;
- Motivation et cohésion d'équipe ;
- Exemplarité.

Chacune a ses quatre niveaux, de A à D, avec la phrase de la DCH,
corrigée de ses fautes et écrite sans accord au masculin ni au féminin,
comme le reste de la fiche.

**Elles s'appliquent quand l'agent encadre une équipe** : au moins une
personne à évaluer cette année l'a pour évaluateur, c'est-à-dire figure
dans sa liste « Mon équipe ». Le statut de cadre ne compte plus. La
grille de l'agent compte alors quinze compétences, sinon dix.

**La réponse se fige quand le N+1 transmet l'évaluation.** Avant, la
grille suit l'équipe d'aujourd'hui : une équipe qui se forme ou qui part
pendant l'évaluation ajoute ou retire les cinq compétences. Transmise, la
fiche garde sa grille, même si l'équipe change ensuite ; la remise à zéro
(ADR-0271) l'efface avec le reste.

**Elles se notent comme les autres** : obligatoires, sur la même échelle
(Excellent, Satisfaisant, À améliorer, Non acceptable). Elles comptent au
bilan global (ADR-0292) : A en point fort, C ou D en point faible.
« S'il y a lieu » et « Sans objet » disparaissent : toute compétence de
la grille se note. Le PDF les imprime dans la grille, qui tient désormais
sur trois pages à l'italienne.

**Sur la fiche vierge**, les quinze compétences figurent ; chacune des
cinq porte la mention « Si l'agent encadre une équipe », à la place de
« Personnel cadre seulement ».

**« Management et prise de décision » garde la clé `management`** de
l'ancien critère : la note déjà donnée à un cadre se relit, si l'agent
encadre une équipe. Les quatre autres ont leur clé : `accompagnement`,
`delegation`, `cohesion` et `exemplarite`.

**L'API** : la migration 0152 ajoute la colonne `encadre_une_equipe`, que
la transmission du N+1 remplit. Les vues de la fiche (N+1, agent, N+2,
DCH) donnent `encadreUneEquipe` ; celle de l'agent le donne à la place de
`personnel`, qui ne servait qu'au management. Une évaluation à qui manque
une compétence managériale ne part pas
(`422 campagne.evaluation_incomplete`), et des notes managériales
envoyées pour un agent sans équipe ne s'enregistrent pas.

## Conséquences

- Une évaluation transmise avant ce changement garde la grille de dix
  compétences ; la note « Management » d'un cadre, s'il y en a une, reste
  en base mais ne se relit plus.
- Si l'équipe de l'agent change pendant que la page du N+1 est ouverte,
  la transmission peut être refusée avec les compétences qui manquent :
  recharger la page les affiche.
- Un brouillon perd ses notes managériales s'il s'enregistre alors que
  l'agent n'encadre plus personne.
