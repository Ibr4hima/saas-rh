# ADR-0397 : Une plateforme lisible, au clavier comme au téléphone

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit d'accessibilité a passé axe-core (règles WCAG 2.2 A et AA) sur les
quinze pages de la campagne, en clair et en sombre, puis les a essayées au
clavier et sur un téléphone de 390 px :

- **Des mentions trop pâles** : « Non renseigné », « Aucun » et les cases
  vides prenaient le gris secondaire à 70, 60 ou 45 % de son encre : 3,2,
  2,6 et 2 pour 1 sur blanc, quand un texte courant en demande 4,5. axe le
  relevait sur « Mon évaluation », la page de l'agent chez le N+1 et la
  fiche ouverte par la DCH.
- **Des champs sans bord visible** : le filet des champs de saisie était à
  1,5 pour 1 sur blanc (1,6 en sombre). Il en faut 3 pour voir où écrire.
- **Le zoom d'iOS** : sur iPhone, Safari agrandit la page dès qu'un champ de
  moins de 16 px est touché, et la laisse agrandie. Les champs font 12,5 px.
- **Les dates** : le champ visible du choix d'une date portait
  `aria-expanded`, `aria-haspopup` et `aria-controls` sans rôle qui les
  admette (cinq relevés d'axe sur l'administration).
- **Espace décochait un niveau** : sur un niveau déjà coché, Espace envoyait
  le même clic que la souris, et le retirait. Aucune case radio ne fait
  cela : au clavier, la réponse disparaissait sans qu'on le voie.
- **Les onglets** : chaque onglet était un arrêt de tabulation, et les
  flèches ne faisaient rien, alors que le motif des onglets (WAI-ARIA) veut
  un seul arrêt et les flèches.

## Décision

**Les mentions secondaires prennent le gris secondaire plein** : 6,3 pour 1
sur blanc, 6,4 en sombre. Le « Aucune » d'une tuile sans valeur, écrit en
grand, garde 80 % (4 pour 1, quand un grand texte en demande 3). Le texte
indicatif des champs passe à 90 % (5 pour 1).

**Les champs ont un filet à eux**, `line-champ` : #8a94a3 en clair (3,1
pour 1 sur blanc), le gris des filets à 78 % en sombre (3,4 pour 1). Il
borde les champs de texte, les zones de texte, les dates et les listes de
choix. Les autres filets (cartes, séparations) ne changent pas.

**Sur un écran tactile de moins de 640 px, les champs font 16 px** : Safari
ne zoome plus. Sur ordinateur, les champs gardent leurs 12,5 px.

**Le champ visible d'une date a le rôle `combobox`** : c'est ce qu'il est,
un champ qui ouvre un calendrier, et ce rôle admet ses attributs.

**Espace coche un niveau et ne le décoche pas**, comme toute case radio. Un
nouveau clic, à la souris ou au doigt, sur le niveau coché le retire
toujours, sauf le second d'un double-clic. Le clavier se reconnaît à la
touche, pas au compte du clic : celui qu'un libellé transmet à sa case est
à zéro aussi, souris comprise.

**Une rangée d'onglets a un seul arrêt de tabulation, l'onglet choisi.**
Les flèches gauche et droite passent au précédent ou au suivant, en boucle ;
Début et Fin, au premier ou au dernier ; l'onglet atteint est choisi. Sans
onglet choisi, le premier garde l'arrêt.

## Conséquences

- axe-core : aucune violation sur les trente pages (les quinze, en clair et
  en sombre), taille minimale des cibles comprise (24 px, WCAG 2.2). Avant :
  des contrastes sur trois pages, des attributs ARIA refusés cinq fois.
- Au téléphone (390 px, tactile) : les neuf champs de l'auto-évaluation à
  16 px, sans défilement de côté ; sur ordinateur, 12,5 px.
- Au clavier : Espace ne retire plus un niveau ; les rangées d'onglets se
  parcourent aux flèches, sur l'accueil comme sur la synthèse.
- Reste ouvert : les cibles de 44 px (niveau AAA, et la mesure d'Apple) ne
  sont pas atteintes partout. Au téléphone, les boutons de la barre font
  36 px, les onglets 28 px de haut, les en-têtes du tableau du suivi 19 px.
  Le niveau AA, 24 px ou l'espace qui en tient lieu, est tenu.
