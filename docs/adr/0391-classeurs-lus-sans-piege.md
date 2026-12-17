# ADR-0391 : Des classeurs lus en un seul passage, et des textes que la base accepte

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production a éprouvé l'API avec des fichiers et des textes
piégés :

- **Le lecteur de classeurs** (`common/xlsx.ts`) cherchait ses balises par
  expressions régulières. Une balise jamais fermée les faisait revenir sur
  leurs pas à chaque position : un classeur de 567 octets gelait l'API
  pendant 7 secondes, pour toutes les organisations, et le temps croissait
  comme le cube de la taille. Une chaîne partagée citée par des milliers de
  cellules se recopiait à chaque citation : un fichier de 12 Ko épuisait la
  mémoire de l'aperçu de l'import des objectifs.
- **Ce qu'Excel montre n'était pas ce qui se lisait** : une feuille masquée
  (même « très masquée », invisible sans macro) passait avant la feuille
  visible ; une cellule écrite dans un commentaire XML et le texte
  phonétique d'une cellule (`<rPh>`) entraient dans la lecture.
- **Un classeur abîmé finissait en erreur 500** (un décalage hors du
  fichier, une date impossible) au lieu d'être dit illisible.
- **La route de l'import des objectifs lisait 12 Mo pour n'importe quel
  compte**, et un compte en campagne qui envoyait un fichier vers une route
  fermée le voyait lu en entier avant le refus de la garde.
- **Le caractère nul** (`\u0000`) et les demi-caractères (un emoji coupé en
  deux) arrivaient jusqu'à la base, qui les refuse : l'enregistrement d'une
  auto-évaluation qui en contenait un échouait en erreur 500 à chaque essai,
  sans explication. De même pour `?q=%00` dans une recherche, ou `%00` dans
  une adresse.
- **L'import du personnel** rapprochait chaque case d'une liste par une
  distance d'édition sans borne : une case de 32 000 caractères coûtait un
  milliard d'opérations.

## Décision

**Un lecteur de classeurs linéaire et borné** :

- chaque balise se cherche par `indexOf`, chaque caractère n'est lu qu'un
  nombre borné de fois, et une balise ouverte sans fin rend le fichier
  illisible ;
- des plafonds : 32 767 caractères par cellule (la limite d'Excel),
  16 millions de caractères lus en tout, 2 millions de cellules, 10 secondes
  de lecture ;
- la première feuille **visible** ; les commentaires XML et la phonétique
  sont ignorés, une déclaration DOCTYPE est refusée, une section CDATA reste
  du texte ;
- toute erreur de lecture devient « Ce fichier est endommagé », en 422 ;
- une date impossible reste le nombre ou le texte que le fichier porte.

**L'import des objectifs** lit le classeur avant d'ouvrir la transaction :
une lecture longue ne retient pas une connexion à la base. Il refuse un
classeur de plus de 5 000 lignes d'agents, à découper en plusieurs fichiers.
L'aperçu renvoie les noms, matricules et emails coupés à 200 caractères, et
les objectifs à 600. `?apercu` vaut `1` ou rien : une autre valeur est
refusée au lieu d'appliquer l'import.

**La porte des corps vérifie, avant de lire un fichier**, le rôle demandé
par la route (l'import des objectifs est réservé à l'administration) puis le
mode campagne : un compte en campagne n'envoie de fichier qu'aux routes de
la campagne. La règle du mode campagne vit dans
`common/campagne-ouverte.ts`, partagée avec la garde de session. Un corps
compressé ne se décompresse nulle part, JSON compris.

**Des textes que la base accepte** : chaque texte d'un corps JSON, chaque
paramètre de l'adresse et chaque cellule d'un classeur perd le caractère nul
et les caractères de contrôle (tabulation et retours à la ligne gardés) ; un
demi-caractère devient « � ». Un chemin qui porte un caractère de contrôle
encodé (`%00` à `%1F`, `%7F`) est refusé en 400.

**La distance d'édition** ne se calcule plus pour un libellé dont la
longueur s'écarte de la case au-delà de la tolérance : le résultat ne change
pas, le coût reste borné.

Côté web, un texte collé dans une liste à puces se coupe à la place qui
reste sans couper un emoji en deux.

## Conséquences

- Les classeurs que l'ancien lecteur acceptait se lisent à l'identique : les
  134 tests des imports passent sans changement.
- `tests/xlsx-pieges.spec.ts` rejoue chaque fichier piégé de l'audit, dans un
  temps borné. Avec l'ancien lecteur, sept de ses neuf cas de lecture
  échouaient et un huitième (une balise jamais fermée) le gelait ; le
  neuvième, un classeur sain, se lit à l'identique.
- Un texte qui contenait un caractère de contrôle s'enregistre sans lui ;
  rien de ce qu'un clavier produit n'est concerné.
- Un classeur de plus de 5 000 agents s'importe en plusieurs fois.
