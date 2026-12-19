# ADR-0415 : L'onglet du navigateur porte le logo de l'APIX

**Statut** : acceptée · 2026-12-17

## Contexte

L'onglet de la plateforme montrait l'icône par défaut du navigateur, un
globe. La DCH veut y voir le logo de l'APIX. Le logo ne vit pas dans le
dépôt : le déploiement le copie depuis `/srv/saas-rh/ressources` (ADR-0407).
Il est large (1,6 fois plus large que haut) et transparent : posé tel quel
sur une barre d'onglets sombre, le bleu d'« APIX » s'y perd.

## Décision

**L'icône de l'onglet est le logo installé, sur un carré blanc aux coins
arrondis** : `/icone.svg`, une route du site qui lit le logo de `public/`
(le SVG d'abord, puis le PNG) et le glisse, en données, dans un petit SVG.
Rien à préparer de plus au déploiement : le logo déposé suffit.

- La page annonce l'icône (`<link rel="icon">`) seulement quand un logo est
  installé ; sans logo, le navigateur garde la sienne.
- L'adresse porte la date du fichier du logo, comme le logo lui-même : un
  logo remplacé change d'adresse, l'ancien ne reste pas en cache.
- Un téléphone qui pose la plateforme sur son écran d'accueil reçoit le
  logo PNG (`apple-touch-icon`).

## Conséquences

- Aucun fichier du logo n'entre dans le dépôt.
- Les navigateurs qui ne lisent pas les icônes SVG (d'anciens Safari)
  gardent leur icône par défaut.
