# ADR-0353 : « Aucun N+2 » sans phrase sur la fiche de suivi

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0347](0347-fiche-de-suivi-de-la-dch.md)

## Contexte

Sur la fiche de suivi de la DCH, un agent sans N+2, comme les personnes qui
dirigent une direction, montrait sous « N+2 » : « Aucun N+2 », puis « La
validation ne passe que par l’agent. » (ADR-0347). Le workflow le dit
déjà : l'étape s'appelle alors « Validation par l’agent » (ADR-0352).
L'APIX retire la phrase.

## Décision

- **Plus de phrase sous « Aucun N+2 ».** Sous « N+2 », la fiche de suivi
  d'un agent sans N+2 n'écrit que « Aucun N+2 ».
- **« Non sollicité » ne change pas.** Transmise à l'agent sans le N+2
  qu'il y avait, la fiche garde « La fiche n’a pas été envoyée au N+2. »

## Conséquences

- Ni l'API ni les contrats ne changent.
- Le statut en bleu sous l'étape en cours du workflow reste (ADR-0352) :
  l'APIX l'a confirmé.
