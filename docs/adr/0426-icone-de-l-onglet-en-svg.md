# ADR-0426 : L'onglet du navigateur : le logo de l'APIX lui-même, en SVG, sans fond

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0415](0415-logo-dans-l-onglet.md) sur le carré blanc

## Contexte

L'icône de l'onglet (ADR-0415) posait le logo installé sur un carré blanc
aux coins arrondis, le logo glissé dans l'icône comme une image. Dans la
barre d'onglets, on voyait une vignette, pas le logo. La DCH veut le logo
de l'APIX en SVG, sans fond.

## Décision

**L'icône de l'onglet est le fichier du logo installé, tel quel** :
`logo-apix.svg`, servi comme le logo de l'application, sans carré ni fond.
Le navigateur le dessine net à toutes les tailles. L'adresse porte la date
du fichier : un nouveau logo, une nouvelle adresse, l'ancien ne reste pas
en cache.

Sans SVG déposé, l'icône est `logo-apix.png`, sans fond lui aussi. L'écran
d'accueil d'un téléphone reçoit le PNG seulement, comme avant. La route
`/icone.svg`, qui composait la vignette, disparaît.

## Conséquences

- Sur une barre d'onglets sombre, le logo est posé à même la barre : c'est
  le choix demandé, à la place de la lisibilité que donnait le carré blanc.
- L'icône ne vient du SVG que si `logo-apix.svg` est déposé avec les
  ressources du déploiement ; avec le PNG seul, elle reste une image.
- Un navigateur garde longtemps les icônes : l'ancienne peut rester jusqu'au
  rechargement de la page.
