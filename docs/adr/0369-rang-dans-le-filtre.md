# ADR-0369 : Synthèse : rang dans le filtre, « Notes données par les N+1 », « x managers »

**Statut** : acceptée · 2026-12-16 · révise les ADR [0358](0358-synthese-en-deux-onglets.md) et [0368](0368-synthese-onglet-classement.md)

## Contexte

L'onglet « Classement » de la synthèse (ADR-0368) laissait à chaque ligne
son rang du classement général : filtré sur une direction, le tableau
pouvait commencer au rang 11. La DCH préfère un classement propre au
filtre. Dans la vue d'ensemble (ADR-0358), les cartes des compétences
disaient « Niveaux donnés par les N+1, x fiches » et « x agents qui
encadrent ».

## Décision

**Le rang dans le filtre.**

- Le rang se compte parmi les lignes que les filtres de l'en-tête
  retiennent : direction, est manager, statut. La meilleure note du filtre
  a le rang 1 ; les ex aequo partagent leur rang, comme avant (1, 2, 2, 4).
- Sans filtre, le rang reste celui de toutes les fiches.
- Le tri de la note ne renumérote pas : dans l'ordre croissant, le tableau
  commence par le dernier rang du filtre.

**Les cartes des compétences.**

- « Compétences techniques et soft skills » porte « Notes données par les
  N+1 », sans le nombre de fiches.
- « Capacités managériales » porte « x managers ».

## Conséquences

- Le rang d'une fiche change avec les filtres ; le classement général se
  lit sans filtre.
- Les calculs de la synthèse ne changent pas.
