# ADR-0388 : « À évaluer », et des onglets par étape avec leur nombre

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0253](0253-point-des-groupes-de-l-equipe.md) pour les groupes de l'équipe

## Contexte

Sur l'accueil de la campagne, la section « Mon équipe » rangeait les
agents d'un N+1 en deux groupes : auto-évaluation faite, auto-évaluation
non faite, chacun son point vert ou rouge (ADR-0253). Une fois les
auto-évaluations faites, ces deux groupes ne disaient plus où en était
chaque fiche : en cours d'évaluation, ou déjà transmise à la DCH. L'APIX
veut voir d'un coup d'œil combien d'agents en sont à chaque étape.

## Décision

**« Mon équipe » devient « À évaluer ».** À côté du titre, des onglets,
du même dessin que ceux de la synthèse, chacun avec son nombre dans une
pastille, celle du nombre des titres de la campagne :

- **Tout** : l'ensemble des agents qu'évalue la personne ;
- **Auto-évaluation en cours** : l'auto-évaluation n'est pas encore
  transmise au N+1 ;
- **Évaluation en cours** : l'auto-évaluation est transmise, la fiche ne
  l'est pas encore à la DCH ;
- **Évalué** : la fiche est transmise à la DCH.

Chaque agent est dans une étape, et une seule : « Tout » est leur somme.
Le titre perd son nombre, que porte « Tout ».

« Tout » range les cartes en trois groupes, dans l'ordre des onglets,
chacun son titre, son nombre et son point : rouge pour l'auto-évaluation
en cours, orange pour l'évaluation en cours, vert pour évalué. Un autre
onglet ne montre que les cartes de son étape, sans groupe ; vide, il le
dit (« Aucune évaluation en cours. »). Les cartes ne changent pas.

L'onglet choisi se garde le temps de la session du navigateur : on ouvre
la page d'un agent, on revient par « À évaluer », et l'on retrouve
l'onglet d'où l'on venait. Le lien de retour de la page de l'agent
s'appelle « À évaluer » dans la campagne ; dans la plateforme complète,
« Mon équipe », comme son menu.

Sur un téléphone, les onglets passent sous le titre et à la ligne :
aucun ne reste caché.

## Conséquences

- Les étapes se lisent dans ce que l'accueil reçoit déjà de l'API
  (l'auto-évaluation et la transmission à la DCH de chaque agent) : ni
  l'API ni la base ne changent.
- « Mon équipe › Évaluations », dans la plateforme complète, montre la
  même section.
- Le composant des onglets gagne la pastille du nombre, en option ; les
  autres pages gardent leur nombre en clair.
