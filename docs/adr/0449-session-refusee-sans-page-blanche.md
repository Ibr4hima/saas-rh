# ADR-0449 : Une session refusée mène à la connexion, sans page blanche ni requêtes en boucle

**Statut** : acceptée · 2026-12-19 · complète l'[ADR-0394](0394-saisies-sans-perte.md) et l'[ADR-0446](0446-onglet-a-evaluer-a-la-connexion.md)

## Contexte

En mode campagne, une page de l'évaluation annuelle ouverte sur une
session refusée restait blanche. C'était le cas d'une session échue ou
fermée au serveur, le cookie encore dans le navigateur. C'était aussi le
cas d'un onglet dont la session venait d'être fermée dans un autre. La
page ne menait jamais à la connexion, et elle demandait `/me` environ
350 fois par seconde, tant que l'onglet restait ouvert : 2 102 requêtes
en 6 secondes sur la base de démonstration.

La cause est une boucle entre la session et l'habillage de la page. Pendant
la lecture de `/me`, la mise en page de la campagne montrait le fond seul.
Sur un refus, elle passait à l'habillage de la plateforme, qui portait le
renvoi vers la connexion. Monté sur un refus, cet habillage redemandait
`/me` : une requête en échec se relance quand un composant qui la lit se
monte. `/me` repassait alors en lecture, la mise en page démontait
l'habillage, puis le remontait au refus suivant. Le renvoi, parti au
passage, ne pouvait pas aboutir. Le défaut datait d'avant l'ADR-0446 :
vérifié avec le code d'avant.

## Décision

**Le renvoi vers la connexion part de la mise en page de l'application**,
qui ne se démonte jamais, et non plus des habillages qu'elle choisit selon
la session : il part quoi que la page affiche. L'habillage de la plateforme
et la coque de la campagne n'en portent plus chacun une copie.

**En mode campagne, sur un refus, le fond reste** jusqu'à l'écran de
connexion : l'habillage de la plateforme ne paraît plus entre les deux.

**Une session refusée ne se redemande plus à chaque montage.** `/me` en
échec ne se relance pas quand un composant se monte. Un serveur qui ne
répond pas garde son « Réessayer » (ADR-0291).

Le reste ne change pas : la connexion ramène à la page demandée, et une
session qui avait servi dans l'onglet le dit à l'écran de connexion
(ADR-0394).

## Conséquences

- Vérifié dans le navigateur, sur la base de démonstration :
  - deux onglets, déconnexion dans le second : le premier est sur l'écran
    de connexion en 0,4 seconde environ, avec la page à retrouver, après
    deux requêtes à `/me` ;
  - l'accueil de la campagne ouvert sur une session fermée au serveur :
    une requête à `/me`, puis l'écran de connexion ;
  - la session fermée pendant la visite, puis un clic sur la fiche d'un
    agent : l'écran de connexion dit que la session a pris fin, et la
    reconnexion ramène à cette fiche ;
  - une page de la plateforme ouverte sur une session fermée : une requête
    à `/me`, puis l'écran de connexion.
- Un onglet resté ouvert sur une session échue ne charge plus le serveur.
