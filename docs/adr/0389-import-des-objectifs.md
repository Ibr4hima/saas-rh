# ADR-0389 : Importer les objectifs de l'année depuis le classeur de la DCH

**Statut** : acceptée · 2026-12-16 · complète l'[ADR-0222](0222-administration-de-la-campagne.md)

## Contexte

Les objectifs de 2026 ont été fixés hors de la plateforme : la DCH les
tient dans un classeur, une ligne par agent, au milieu de bien d'autres
colonnes. Sans eux, la fiche s'évalue sans objectifs (ADR-0341), et la
fixation des objectifs (ADR-0274) ne prépare que l'année suivante.
L'administration de la campagne veut verser ces objectifs, d'un fichier,
sur la fiche de l'année de chaque agent.

## Décision

**Un bouton « Importer les objectifs » sur la bande de l'administration**,
à côté de « Importer le personnel ». Il ouvre une fenêtre : le classeur
se dépose, un aperçu dit ce que deviendra chaque ligne, puis l'import
enregistre.

**Ce que l'import lit.** La première feuille. La ligne des intitulés est
la première des vingt premières lignes qui porte une colonne d'objectif
et une colonne qui relie la ligne à un agent. Les intitulés se comparent
sans accents, sans casse ni ponctuation :

- « Matricule de l'évalué » (ou « Matricule »), « Email de l'évalué » (ou
  « Email », « Courriel ») et « Évalué » (prénom et nom) relient la ligne
  à un agent ; « Fonction de l'évalué » (ou « Fonction », « Poste »)
  départage deux agents du même nom ;
- « Objectif 1 », « Objectif 2 »… (ou « Objectif n° 1 ») sont les
  objectifs, dans l'ordre de leur numéro ; une cellule vide est sautée,
  les retours à la ligne d'une cellule se gardent.

Les autres colonnes sont ignorées. Un classeur sans colonne d'objectif,
ou sans colonne qui relie, est refusé, avec les intitulés attendus.

**L'agent de la ligne**, parmi les agents de la campagne :

1. par le matricule ; un matricule en chiffres dont le tableur a retiré
   les zéros de tête se retrouve ;
2. sinon par l'email : l'adresse entière, ou la partie avant « @ » quand
   le fichier ne porte que celle-ci ;
3. sinon par le nom, prénom et nom dans un ordre ou dans l'autre ; si
   plusieurs agents le portent, la fonction les départage.

L'import ne devine pas : un matricule et un email qui ne désignent pas
le même agent, ou un matricule (un email) dont l'agent ne porte pas le
nom de la colonne « Évalué », rendent la ligne « À corriger ». Un matricule ou
un email que personne ne porte, quand le nom relie la ligne, est signalé
dans l'aperçu.

**L'aperçu, avant tout enregistrement.** Chaque ligne reçoit un état :

- **À importer** : les objectifs iront sur la fiche ; quand la fiche en
  porte déjà, ou que l'auto-évaluation ou l'évaluation a commencé,
  l'aperçu dit ce qui change ;
- **Déjà à jour** : la fiche porte déjà ces objectifs, dans cet ordre ;
- **Refusée** : l'évaluation est transmise à l'agent ou validée, ou la
  fiche est à la DCH ; la fiche garde ses objectifs ;
- **Introuvable**, **À préciser** (plusieurs agents possibles), **En
  double** (l'agent figure plus haut), **Hors évaluation** (case décochée
  dans « Qui évalue qui »), **Sans objectif**, **À corriger** (plus de
  12 objectifs, un intitulé de plus de 600 caractères, des repères qui
  se contredisent).

Les lignes à revoir viennent en tête, puis les objectifs à importer,
puis les lignes déjà à jour. Le bouton dit combien d'agents l'import
touchera ; à la fin, la fenêtre le redit.

**L'import.** Il pose, en une transaction, les objectifs des lignes « À
importer », et d'elles uniquement. Les objectifs du fichier remplacent
ceux de la fiche ; un intitulé qui ne change pas garde son identifiant,
donc la note que l'agent ou le N+1 lui a déjà donnée. Une fiche dont
l'évaluation a été transmise entre l'aperçu et l'import n'est pas
touchée. Importer deux fois le même fichier ne change rien.

Comme le reste de la page, l'import est réservé à l'administration ; plus
rien ne s'importe une fois la campagne terminée (ADR-0273).

## Conséquences

- Une route `POST /v1/campagne/administration/objectifs/import` : le
  classeur en corps binaire, 12 Mo au plus, `?apercu=1` pour l'aperçu
  seul ; le contrat `ImportDesObjectifs`. Ni table ni migration : les
  objectifs vont dans la colonne `objectifs` des fiches de l'année.
- Un objectif importé n'a pas d'échéance.
- La fixation des objectifs de l'année suivante (ADR-0274) ne change pas.
