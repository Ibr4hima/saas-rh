# ADR-0387 : pnpm dev:complet recompile les contrats à chaque démarrage

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0312](0312-plateforme-complete-en-local.md) pour la compilation des contrats

## Contexte

L'API et le site lisent les contrats compilés, dans
`packages/contracts/dist`. `pnpm dev` les recompile avant de démarrer :
la tâche `dev` de Turbo dépend de la compilation des paquets dont elle
se sert. `pnpm dev:complet` (ADR-0312), lui, ne les compilait que s'ils
manquaient. Après un `git pull`, la copie compilée restait donc celle
d'avant : le site recevait le nouveau code de ses pages, mais pas les
fonctions ajoutées aux contrats depuis, et une page cassait sur une
erreur qui ne dit rien de sa cause, « directionDe is not a function »
sur la synthèse des évaluations après l'ADR-0386.

## Décision

`pnpm dev:complet` compile les contrats à **chaque démarrage**, avant de
lancer l'API et le site, comme `pnpm dev`. La compilation prend
quelques secondes ; un échec arrête la commande avant les serveurs.

## Conséquences

- Après un `git pull`, il suffit de relancer la commande : les contrats
  suivent les sources.
- Un serveur resté ouvert pendant le `git pull` garde les contrats qu'il
  a chargés : on l'arrête et on le relance, `pnpm dev` comme
  `pnpm dev:complet`.
- Rien ne change en production ni en CI, qui compilent tout.
