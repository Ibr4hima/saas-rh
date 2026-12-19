# ADR-0297 : L'agent évalue aussi ses compétences dans son auto-évaluation

**Statut** : acceptée · 2026-12-04 · révise l'[ADR-0208](0208-fiche-d-entretien-vierge.md), l'[ADR-0215](0215-formulaire-d-auto-evaluation.md), l'[ADR-0241](0241-valider-l-auto-evaluation.md) et l'[ADR-0295](0295-competences-manageriales.md)

## Contexte

L'auto-évaluation portait sur l'année et sur les objectifs ; la grille des
compétences n'était remplie que par le N+1. L'APIX veut que l'agent
s'évalue aussi sur chacune de ses compétences, avec le même questionnaire
que le N+1.

## Décision

**L'auto-évaluation gagne la carte « Évaluation des compétences et des
performances »**, entre l'évaluation des résultats et les préoccupations
et souhaits. C'est la grille du N+1 : dix compétences, quinze quand
l'agent encadre une équipe (ADR-0295), sur la même échelle de A à D.
Chaque compétence est obligatoire pour transmettre, et l'avancement des
réponses obligatoires les compte. Pendant l'auto-évaluation, la grille
suit l'équipe d'aujourd'hui ; un niveau managérial envoyé pour un agent
sans équipe ne s'enregistre pas.

**Les phrases sont celles de l'agent, à la première personne** :
« Maîtrise parfaitement son travail. » devient « Je maîtrise parfaitement
mon travail. ». Elles sont corrigées et écrites sans accord au masculin ni
au féminin, comme le reste de la fiche. Les intitulés ne changent pas.

**Le N+1 voit le niveau que l'agent s'est donné** : sous chaque
compétence de sa grille, « Auto-évaluation de l'agent » et la lettre. Le
N+2, la DCH et l'agent le lisent de même sur la fiche.

**Le PDF** :

- la partie de l'agent porte sa grille, section 3, « Rempli par
  l'agent », ses phrases à la première personne et ses niveaux cochés ;
- la fiche complète garde la grille du N+1, avec, devant ses niveaux, une
  colonne « Auto-évaluation » qui porte la lettre de l'agent ; sur la
  fiche vierge, la case reste blanche, pour l'écrire.

**La mention « Si l'agent encadre une équipe » disparaît** de la fiche
vierge : les quinze compétences y figurent sans mention.

**L'API** : l'auto-évaluation porte `competences` (absent, vide) ; la vue
de l'auto-évaluation donne `encadreUneEquipe`.

## Conséquences

- Une auto-évaluation transmise avant ce changement n'a pas de niveaux :
  la colonne du PDF porte un tiret, et l'écran n'affiche pas la carte.
- Une auto-évaluation en brouillon doit noter ses compétences avant de
  partir.
- Avec la colonne en plus, la grille de la fiche complète tient sur
  quatre pages à l'italienne pour quinze compétences.
