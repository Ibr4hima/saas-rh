# ADR-0359 : Un type de contrat vide reste vide

**Statut** : acceptée · 2026-12-15 · révise l'ADR [0164](0164-type-de-contrat-deduit.md)

## Contexte

Depuis l'ADR-0164, l'import déduisait un type de contrat laissé vide : un
CDD avec une date de fin, un CDI sinon. L'aperçu l'annonçait (« Type de
contrat : case vide → CDI, sans date de fin »). La DCH ne veut pas d'un
contrat que le fichier ne dit pas.

## Décision

- **Rien ne se déduit d'une case vide.** Sans type de contrat, la fiche se
  crée sans contrat, au premier import comme au réimport. Le contrat se
  saisit ensuite sur la fiche, ou arrive avec un fichier qui en donne le
  type.
- **Une date de fin sans type ne fait pas un contrat.** Elle est écartée
  sur sa ligne : « Date de fin sans type de contrat : non importé ».

## Conséquences

- Tant que son contrat n'est pas saisi, la fiche n'a pas d'ancienneté, qui
  se compte sur le contrat en cours (ADR-0083), et les documents réservés
  aux CDI et aux CDD ne la trouvent pas.
- L'agent reste en activité et se choisit comme N+1 ou comme responsable,
  comme avant.
- Un type écrit se lit comme avant ; un CDD sans date de fin reste refusé.
