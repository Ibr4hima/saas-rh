# ADR-0334 : La synthèse des évaluations en cinq onglets, avec des barres simples

**Statut** : acceptée · 2026-12-13 · révise l'ADR [0332](0332-synthese-des-evaluations.md)

## Contexte

La synthèse de l'ADR-0332 montrait tout sur une seule page : quatre grands
nombres, des barres divergentes, un nuage de points, des haltères, une carte
de chaleur, et pour chaque graphique une bascule Graphique / Tableau. À
l'usage, la personne qui dirige la DCH l'a trouvée trop compliquée, trop
chargée et trop mélangée : les sujets se suivaient sans séparation, et
chaque graphique demandait d'apprendre à le lire.

## Décision

**Cinq onglets, un sujet chacun.** Sous le bandeau : Vue d'ensemble,
Compétences, Auto-évaluation, N+1 et Agents. À droite, les filtres de la
direction et du personnel, qui valent pour tous les onglets. L'onglet et
les filtres passent dans l'adresse (`?onglet=agents&direction=DPI`) : le
retour depuis une fiche les retrouve, et un lien ouvre le bon onglet. Sur
un téléphone, les onglets passent à la ligne, aucun ne reste caché.

**Deux formes de graphique, pas plus.** Une barre de note pour une moyenne
sur 100 : la piste entière vaut 100, la valeur s'écrit à droite. Une barre
de répartition pour les niveaux d'une compétence : Excellent à gauche, Non
acceptable à droite, dans l'ordre de la légende, sans chiffre dedans ; les
comptes s'ouvrent au survol ou au clavier. Plus de bascule Graphique /
Tableau : chaque barre porte sa valeur à côté d'elle, et se décrit en une
phrase pour les lecteurs d'écran.

**Les onglets.**

1. Vue d'ensemble : la note obtenue moyenne, la part des objectifs
   atteints, le nombre d'agents à valoriser et à accompagner ; puis la note
   obtenue par direction, et celle des cadres et des non-cadres. Ces deux
   graphiques montrent toutes les directions, ou les deux catégories, et
   gardent en couleur celle du filtre.
2. Compétences : chaque compétence de la grille en barre de répartition,
   de la mieux à la moins bien notée par les N+1, avec sa moyenne ; les
   capacités managériales à part.
3. Auto-évaluation : combien d'agents se notent plus haut que leur N+1,
   s'accordent à 5 points près ou se notent plus bas ; puis, en moyenne, la
   note obtenue et chacune de ses parties en deux barres, l'auto-évaluation
   au-dessus du N+1, et leur écart en points.
4. N+1 : l'avis des agents sur chaque N+1, en barre de note, puis les sept
   compétences sur l'ensemble des N+1. Rien avant la fermeture de l'évaluation
   des N+1. L'avis reste anonyme : le filtre du personnel ne s'y applique
   pas, et l'onglet le dit quand ce filtre est choisi.
5. Agents : à valoriser et à accompagner, avec les raisons en étiquettes ;
   chaque nom ouvre la fiche.

**Retirés** : le nuage de points, les haltères, la carte de chaleur par
direction, les barres divergentes, la répartition des notes par niveau, la
liste des compétences à travailler sous chaque agent, la note managériale
de chaque N+1 sur sa propre fiche, et les deux repères des N+1 dans le
bandeau.

**Les couleurs.** L'échelle des niveaux de l'ADR-0332 reste celle des
barres de répartition. La barre de note prend le bleu des graphiques
(`--tg-chart`). Pour l'auto-évaluation face au N+1, deux paliers de cette
échelle : le bleu clair pour l'auto-évaluation, le bleu soutenu pour le
N+1, dont la note fait foi. Chaque barre porte son nom et sa valeur : la
couleur n'est jamais seule à le dire.

## Conséquences

- Les données ne changent pas : `GET /campagne/dch/synthese` reste celle
  de l'ADR-0332, et les seuils aussi (87,5, 62,5 et 5 points).
- Ce que la page ne montre plus se lit encore fiche par fiche, depuis le
  suivi : la note de chaque agent, ses compétences, sa note managériale.
- Revenir à une vue retirée demande une nouvelle décision, pas une bascule
  cachée dans la page.
