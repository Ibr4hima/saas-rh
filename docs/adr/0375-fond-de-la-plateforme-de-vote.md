# ADR-0375 : Le fond de la plateforme de vote, #F5F7F9 ; la barre de la campagne en blanc

**Statut** : acceptée · 2026-12-16 · remplace l'[ADR-0213](0213-fond-clair-fafafa.md) ; révise l'[ADR-0212](0212-barre-de-la-campagne.md) pour la barre

## Contexte

La plateforme de vote de l'APIX et l'évaluation annuelle, côte à côte, ne
se lisaient pas pareil. Sur le vote, la barre du haut est blanche,
soulignée d'un filet #E5E9EE, et la page est d'un gris froid, #F5F7F9,
sous des cartes blanches. Dans l'application, la barre se posait sur le
fond, avec un filet qui ne paraissait qu'au défilement (ADR-0212), et le
fond était le gris neutre #FAFAFA (ADR-0213) : la barre se fondait dans la
page, et les cartes blanches s'en détachaient moins, d'un contraste de 1,04
contre 1,07 sur le vote. Le vote paraissait plus clair. L'alignement sur
le vote est demandé.

## Décision

**En clair, le fond des pages est #F5F7F9**, le gris de la plateforme de
vote : le jeton `--tg-bg`, qui est aussi le fond de l'écran de connexion
(ADR-0116). Le texte secondaire y garde 5,9:1. Le fond sombre ne change
pas : le vote n'a pas de mode sombre.

**La barre de la campagne est blanche** (`--tg-surface`), soulignée d'un
filet toujours visible (`--tg-line-soft`, #E6EBF0, le filet du vote à un
point près), et non plus d'un filet qui ne paraissait qu'au défilement.
Elle reste en haut quand la page défile. En sombre, elle prend la teinte
des cartes.

## Conséquences

- Les cartes blanches se détachent du fond comme sur le vote.
- La plateforme complète prend le même fond ; son menu reste posé dessus
  (ADR-0115).
- La page publique d'une offre et les courriels gardaient déjà #F5F7F9 :
  l'application retrouve le même gris.
