# ADR-0378 : Le bandeau bleu, un cran plus clair, et ses ondes redessinées

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0227](0227-accueil-a-la-charte.md) pour le bleu et les ondulations du bandeau

## Contexte

Le bandeau des pages de la campagne partait du bleu de la charte, #004F91,
et fonçait vers #003A6C en bas à droite ; ses ondulations, 34 lignes
brisées d'un pixel au même éclat, couvraient la droite (ADR-0227). Le
bandeau paraissait trop sombre, et ses ondes un peu raides.

## Décision

**Le bleu s'éclaircit d'un cran** : le dégradé part de #0A5AA2 en haut à
gauche et finit sur le bleu de la charte, #004F91, sans foncer au-delà.
La nuit, le bandeau passe de #0E3C6B et #0A2A4C à #124677 et #0C3562 :
toujours plus sombre que le jour, un peu moins écrasé.

**Les ondulations se redessinent** :

- 36 lignes lisses, tracées en courbes de Bézier par des points espacés de
  40 px : plus aucun angle ne se voit ;
- leur amplitude respire d'une ligne à l'autre, et leur éclat aussi, de
  5 % à 14 %, comme les plis d'une soie ;
- deux lueurs dessous : la blanche du haut à gauche, adoucie (de 11 % à
  7 %), et une bleu ciel en haut à droite, là où passent les ondes.

Le masque les efface toujours vers la gauche, sous le titre. Le filet
orange, la place du titre et des gestes ne changent pas.

**Les textes gardent leur contraste**, relevé sur les captures là où le
bandeau est le plus clair, en haut à gauche :

- le blanc des titres, 6,5:1 au moins ; le blanc à 80 % des sous-titres,
  près de 5:1 ;
- les petits libellés en capitales du bandeau de l'administration et de
  l'aide aux objectifs passent de 75 % à 85 % de blanc : à 75 %, ils
  tombaient à 4,3:1 sur le bleu plus clair ;
- l'orange des chiffres « 01 » et « 02 », 3:1 au moins, assez pour leur
  taille.

## Conséquences

- Le bleu des bandeaux reste celui de la charte, sans plus le foncer.
- Les bandeaux sont les seuls à lire ces jetons : rien d'autre ne change.
