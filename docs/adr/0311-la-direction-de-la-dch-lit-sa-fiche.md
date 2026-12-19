# ADR-0311 : La personne qui dirige la DCH lit sa propre fiche, partie réservée comprise

**Statut** : acceptée · 2026-12-08 · révise l'[ADR-0289](0289-n2-garde-et-gestes-reverifies.md)

## Contexte

Depuis l'ADR-0289, sa propre fiche ne s'ouvre pas depuis le suivi des
évaluations, même pour un membre de la DCH : la partie réservée à la
hiérarchie et les commentaires du N+2 ne sont pas pour l'agent (ADR-0268).
La règle valait aussi pour la personne qui dirige la DCH, alors que le
suivi relève de sa responsabilité. L'APIX veut que cette personne lise sa
fiche comme les autres.

## Décision

**La personne qui dirige la DCH ouvre sa propre fiche depuis le suivi**, en
entier : la partie réservée à la hiérarchie, les commentaires du N+2 et le
PDF complet. Sa ligne du tableau porte le lien, comme celles des autres
fiches transmises.

C'est le responsable de l'unité désignée comme direction du personnel dans
l'organigramme. Sans responsable désigné, personne n'a cette exception.

**Pour tous les autres agents**, membres de la DCH ou non, rien ne change :
leur propre fiche ne s'ouvre pas depuis le suivi (`403
campagne.sa_propre_fiche`), et leur ligne n'a pas de lien.

L'accueil de l'agent ne change pas non plus : « Mon évaluation » et son
PDF restent sans la partie réservée, pour tout le monde (ADR-0268).

## Conséquences

- La personne qui dirige la DCH lit sa fiche, partie réservée comprise,
  depuis le suivi uniquement.
- Si une autre personne prend la tête de la DCH dans l'organigramme,
  l'exception passe aussitôt à cette personne.
