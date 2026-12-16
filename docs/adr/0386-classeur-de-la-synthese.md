# ADR-0386 : La synthèse des évaluations, téléchargée en classeur Excel

**Statut** : acceptée · 2026-12-16 · complète l'[ADR-0334](0334-synthese-en-cinq-onglets.md) d'un export de la synthèse

## Contexte

La personne qui dirige la DCH lit la synthèse des évaluations à l'écran
(ADR-0332, 0334, 0367, 0368). Pour la partager, la retravailler ou la
garder, un fichier s'impose : un classeur Excel soigné, une feuille par
usage, avec les repères de chaque agent et de son évaluateur, les notes,
la synthèse générale, l'évaluation des managers par leur direction et les
besoins en formation.

## Décision

**Un bouton « Télécharger »** dans la bande bleue de la synthèse, à
droite : le bouton blanc des bandeaux, comme « M'auto-évaluer ». Un clic
prépare le classeur, lu avec la session puis enregistré sur le poste sous
le nom « Synthèse des évaluations 2026.xlsx ». Pas d'aperçu : un classeur
ne se lit pas dans la page. Pendant la préparation, le bouton tourne et ne
se reclique pas ; un échec se dit sous le bouton, sur le bleu. Sur un
téléphone, le bouton prend la largeur de la bande.

**La route** `GET /campagne/dch/synthese/classeur` a les droits et le
périmètre de la synthèse : réservée à la personne qui dirige la DCH (403
`campagne.synthese_reservee` sinon), les fiches transmises de l'année.

**Quatre feuilles :**

1. **Synthèse** : une ligne par fiche transmise, rangées par direction
   puis par nom. Direction ; Évalué, son matricule, son email, sa
   fonction, son statut ; Évaluateur, son matricule, son email, sa
   fonction ; Objectifs, Compétences tech. et soft skills, Capacités
   managériales et Moyenne générale, sur 4, au centième ; Compréhension du
   poste et Tenue du poste en toutes lettres (« Connaît assez bien le
   poste de travail. »), pas la lettre. Sans objectif, la case dit
   « Aucun objectif » ; sans équipe, « Sans objet », en gris et en
   italique ; la moyenne suit l'ADR-0341.
2. **Management** : une ligne par manager que sa direction évalue
   (ADR-0344, 0384). Manager, Matricule, Email, Fonction, Direction
   (suivie de « (intérim) » pour un intérim), Réponses, puis les cinq
   capacités managériales en pour cent de la note sur 4 (ADR-0376), et
   leur Moyenne.
3. **Formations** : une ligne par formation souhaitée, la plus demandée
   d'abord. Formation souhaitée, Thème (celui du catalogue, ADR-0385,
   sinon « Hors catalogue »), Récurrence (combien de fois elle est
   demandée), Bénéficiaires (une personne par ligne, avec sa direction).
4. **Formations par agent** : les mêmes besoins à plat, une ligne par
   formation et par agent. Formation souhaitée, Thème, Bénéficiaire,
   Matricule, Direction, Fonction, Évaluateur. La feuille 3 se lit ;
   celle-ci se filtre, se trie et se recompte (par direction, par thème,
   dans un tableau croisé dynamique).

**Les repères de chaque ligne** viennent de la fiche telle qu'elle a été
transmise à la DCH : l'identité figée (ADR-0314) donne le matricule,
l'email et la fonction de l'agent, et le nom de l'évaluateur que la
fiche retient (ADR-0289) ; à défaut, ceux du jour. Le matricule et l'email de
l'évaluateur ne s'écrivent que si la personne qui a transmis la fiche
porte ce nom : sinon la case reste vide, plutôt que de prêter à
l'évaluateur les repères d'une autre personne.

**La mise en forme** : l'en-tête au bleu de la charte (#004F91), en blanc
et en gras, figé à l'écran, un filtre sur chaque colonne, répété en haut
de chaque page imprimée ; dans la feuille Synthèse, les deux premières
colonnes figées aussi. Des lignes en bandes alternées et des filets fins.
Les notes au centième, les pour cent au dixième, à la virgule ou au point
selon la langue du poste. Chaque colonne prend la largeur de son texte le
plus long, sans dépasser un plafond au-delà duquel le texte se replie ;
aucun mot d'un titre ne se coupe, et « (sur 4) » reste d'un tenant.
L'impression se fait en paysage, sur A4, à la largeur d'une page, avec
« Page x sur y ».

**Sans bibliothèque** : le classeur s'écrit en Office Open XML, zippé par
Node, comme la lecture des imports s'est faite sans `exceljs`. Les
nombres restent des nombres : ils se trient, se filtrent et se calculent.

## Conséquences

- Les chiffres sont ceux de l'écran : mêmes moyennes, mêmes arrondis,
  mêmes besoins réunis. Le regroupement des besoins en formation passe
  dans les contrats, partagé par la page et le classeur.
- Le classeur se prépare à chaque clic et suit les fiches telles qu'elles
  sont ; rien ne se garde sur le serveur. Pas de migration.
- Le fichier réel, téléchargé dans le navigateur, a été ouvert dans
  LibreOffice : quatre feuilles, en-têtes, formats et largeurs. Les tests
  relisent le classeur écrit.
