# ADR-0435 : Un objectif aussi long qu'une cellule d'Excel, écrit en entier dans la fiche

**Statut** : acceptée · 2026-12-18 · révise les ADR [0389](0389-import-des-objectifs.md) et [0391](0391-classeurs-lus-sans-piege.md)

## Contexte

L'import des objectifs refusait la ligne d'un agent dès qu'un de ses
objectifs passait 600 caractères (ADR-0389), et l'aperçu coupait les
objectifs à 600 (ADR-0391). Le classeur de la DCH porte des objectifs plus
longs, qui disent aussi le résultat attendu : ils doivent passer tels quels.

La limite tenait surtout à la fiche en PDF. L'intitulé s'y écrit en gras
sous « Objectif N », d'un bloc, et le relevé des notes le reprend dans une
ligne de tableau, qui ne se coupe pas d'une page à l'autre. Mesuré sur
douze objectifs : jusqu'à 2 400 caractères, tout tient ; à 3 000, le texte
sort du bas de la page.

En essayant des intitulés sans espace (un lien collé, une rangée de
tirets), un autre défaut est apparu. pdfkit coupe un mot plus large que la
ligne en remesurant tout ce qui en reste, à chaque ligne, et ne garde pas
ces mesures quand une fonction de la police est demandée, ce que la fiche
fait pour les chiffres alignés. Le temps croît comme le carré de la
longueur : 17 secondes pour un mot de 8 000 lettres, près de deux minutes
pour 32 767, l'API arrêtée pendant ce temps. Un commentaire de
2 000 caractères sans espace coûtait déjà une seconde de plus.

## Décision

- **Un objectif porte ce que porte une cellule d'Excel** : 32 767
  caractères (`LONGUEURS_DE_LA_FICHE.intitule`). La lecture du classeur
  refuse déjà une cellule plus longue ; la garde de l'import reste, avec ce
  chiffre, parce que la fiche relit ses objectifs avec la même limite.
  L'aperçu renvoie les objectifs entiers. Les objectifs que le N+1 fixe
  pour l'année suivante (ADR-0274) suivent la même règle.
- **Sous « Objectif N », l'intitulé passe à la page suivante** quand il ne
  tient pas : ce qui tient s'écrit, coupé entre deux mots (dans le mot,
  pour un mot plus long qu'une ligne), et la suite reprend en haut de la
  page suivante.
- **Le relevé des notes en donne au plus vingt lignes** (300 points, près
  d'une demi-page) : de quoi reprendre en entier un intitulé de
  600 caractères, même en capitales. Au-delà, son début, coupé entre deux
  mots, puis « … ». L'intitulé entier est écrit plus haut.
- **Un mot plus large que deux lignes se coupe d'avance**, en lignes qui
  tiennent dans la colonne, avant d'arriver à pdfkit : le temps redevient
  proportionnel à la longueur. Le reste du texte passe tel quel.

## Conséquences

- Aucune ligne du classeur n'est plus refusée pour la longueur de ses
  objectifs.
- Douze objectifs de 32 767 caractères font une fiche de 125 à 150 pages,
  écrite en moins de cinq secondes, et rien ne sort du bas d'une page. Un
  intitulé de 32 767 lettres sans espace s'écrit en moins d'une seconde.
  Des tests le vérifient, avec l'intitulé plus long qu'une page, qui se
  retrouve entier, coupé entre deux mots, sur des pages qui se suivent.
- Les commentaires et les réponses gardent leur limite de 2 000
  caractères ; un mot sans espace y est coupé d'avance lui aussi.
- Le classeur reste lu dans ses limites (ADR-0391) : 16 millions de
  caractères en tout et 5 000 lignes d'agents.
