# ADR-0425 : Le classeur de la synthèse : la feuille « Direction »

**Statut** : acceptée · 2026-12-18 · complète l'[ADR-0386](0386-classeur-de-la-synthese.md) d'une feuille par direction

## Contexte

Le classeur Excel de la synthèse (ADR-0386) donne une ligne par fiche dans
« Synthèse », mais aucun tableau qui résume chaque direction. La DCH veut
lire, direction par direction, la note moyenne et les moyennes des
compétences techniques et soft skills, les dix de tout le personnel, sans
les cinq capacités managériales.

## Décision

**Une feuille « Direction »**, la deuxième du classeur, juste après
« Synthèse ». Une ligne par direction ou projet, par son abrégé, comme la
synthèse les range (ADR-0368), dans l'ordre alphabétique. Ses colonnes :

- « Direction ou projet » : l'abrégé, figé à la transmission (ADR-0314) ;
- « Évalués » : le nombre de fiches transmises à la DCH ;
- « Note moyenne (sur 4) » : la moyenne des notes obtenues, chez le N+1,
  celle de la vue d'ensemble de la synthèse ;
- « Compétences tech. et soft skills (sur 4) » : la moyenne de cette part
  de la note, sur les dix compétences de tout le personnel ;
- puis une colonne par compétence, dans l'ordre de la grille : la moyenne
  des niveaux donnés par le N+1, A valant 4 et D 1, comme le graphique des
  compétences de la synthèse.

Les moyennes s'arrondissent au centième. Une compétence que personne n'a
notée dans la direction reste vide. Les cinq capacités managériales n'y
sont pas.

## Conséquences

- Les autres feuilles ne changent pas ; elles viennent après « Direction ».
- Le classeur suit les fiches telles qu'elles sont au moment du
  téléchargement, comme le reste de la synthèse.
