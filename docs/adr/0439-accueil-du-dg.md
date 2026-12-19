# ADR-0439 : L'accueil du DG montre les deux temps de la période, sans consignes

**Statut** : acceptée · 2026-12-19 · complète l'[ADR-0220](0220-periode-d-evaluation-sur-l-accueil.md)

## Contexte

Le DG évalue ses N-1, mais il n'est pas évalué et ne s'auto-évalue pas.
L'application le lit dans l'organigramme : le DG est le responsable du
sommet, la Direction Générale (ADR-0126). Il n'entre donc pas dans la
campagne : il n'a pas d'auto-évaluation, ni de « M'auto-évaluer ».

Sur l'accueil, la carte de la période d'évaluation annuelle (ADR-0220) ne
s'affichait qu'avec une auto-évaluation : le DG ne la voyait pas. L'APIX
demande qu'il la voie, réduite à ses deux temps, chacun avec son numéro,
son titre et sa période. Les consignes qui suivent (« Faites le bilan de
votre année ainsi que des difficultés rencontrées. », etc.) s'adressent à
l'agent qui s'auto-évalue : elles n'ont rien à faire chez le DG.

## Décision

**La carte de la période s'affiche aussi pour qui évalue des agents sans
être évalué** : le DG. Elle garde sa place sur l'accueil, avant « À
évaluer ».

**Sans auto-évaluation, chaque temps s'arrête à sa période** : son numéro
en orange, son titre et ses dates. Ni puces, ni le filet qui les sépare,
ni coche, ni lien vers une auto-évaluation ou une évaluation à relire.

**« M'auto-évaluer » reste à qui s'auto-évalue** : rien ne change pour le
DG, qui n'a pas d'auto-évaluation.

## Conséquences

- L'agent qui s'auto-évalue voit la carte comme avant, puces et liens
  compris.
- Le DG ne voit « M'auto-évaluer » que si l'organigramme ne le désigne pas
  comme DG. Il doit être le responsable de la Direction Générale, l'unité
  sans parent la plus ancienne (« Désigner un DG », ADR-0126). Sinon,
  l'application le traite comme un agent : il s'auto-évalue, et les
  directeurs évaluent la personne que l'organigramme met à cette place, ou
  personne (ADR-0344).
