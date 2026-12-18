# ADR-0427 : « Télécharger les fiches » dit « Téléchargement » pendant la préparation

**Statut** : acceptée · 2026-12-18 · complète l'[ADR-0419](0419-archive-des-fiches.md)

## Contexte

Le bouton « Télécharger les fiches » du suivi de la DCH (ADR-0419) gardait
son libellé pendant que l'archive se préparait : seuls le cercle qui tourne
et la phrase sous le bouton disaient l'attente. La DCH veut que le bouton
le dise lui-même.

## Décision

**Une fois cliqué, le bouton dit « Téléchargement »**, avec le cercle qui
tourne à la place de l'icône, jusqu'à ce que l'archive soit enregistrée sur
le poste, ou que la préparation échoue. Il redit ensuite « Télécharger les
fiches ». La phrase d'attente, sous le bouton, ne change pas.

## Conséquences

- Le bouton reste inactif pendant la préparation, comme avant : un second
  clic ne relance rien.
- Rien ne change dans l'archive ni dans sa préparation.
