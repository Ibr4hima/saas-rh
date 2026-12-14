# ADR-0338 : Les notes sur 4 : objectifs de Dépassé à Non réalisé ; compétences de 4 à 1, sans poids, une seule note

**Statut** : acceptée · 2026-12-14 · révise les ADR [0322](0322-notes-des-competences-sur-100.md), [0323](0323-objectifs-sur-100-et-note-obtenue.md), [0324](0324-objectifs-excellent-a-insuffisant.md), [0334](0334-synthese-en-cinq-onglets.md), [0335](0335-seuils-valoriser-accompagner.md) et [0337](0337-fiche-sans-pied-et-poids-vierge.md) ; remplace l'ADR [0336](0336-poids-des-competences.md) ; rétablit, pour les objectifs, l'échelle de l'ADR [0276](0276-notes-de-1-a-4-et-arrondi-a-2.md)

## Contexte

Depuis les ADR-0322 et 0323, les notes de la fiche se lisaient sur 100 :
100, 75, 50 ou 25 pour un objectif, d'« Excellent » à « Insuffisant »
(ADR-0324), comme pour chaque niveau d'une compétence. Les compétences
pesaient selon un coefficient de 2 à 6, affiché en pour cent (ADR-0336), et
les capacités managériales avaient leur propre note. La personne qui dirige
la DCH revient à une échelle plus simple :

- les objectifs se notent de nouveau de 1 à 4, avec leurs libellés d'avant,
  et la moyenne se lit sur 4, arrondie à 2 comme avant ;
- les niveaux des compétences valent 4, 3, 2 et 1, leur moyenne se lit sur
  4, et il n'y a plus de poids ;
- pour une personne qui encadre une équipe, une seule note des compétences,
  la moyenne des quinze, sous le nom « Note des compétences tech. et soft
  skills » ;
- dans la grille des compétences, les colonnes « A · Excellent » à
  « D · Non acceptable » deviennent « 4 · Excellent » à
  « 1 · Non acceptable ».

## Décision

**Les objectifs.** Les notes vont de 4 à 1, avec les libellés de la grille
S1/EN05, ceux d'avant l'ADR-0324 :

| Note | Libellé               |
| ---- | --------------------- |
| 4    | Dépassé               |
| 3    | Réalisé               |
| 2    | Partiellement réalisé |
| 1    | Non réalisé           |

La note 3 garde « Réalisé », le libellé de la grille : « Atteint » n'y a
jamais figuré. La moyenne se lit sur 4. Une moyenne de 2 atteint les
objectifs ; de 1,5 à moins de 2, le N+1 peut l'arrondir à 2, en le
justifiant (ADR-0276). La pastille de la note reprend sa forme d'avant les
points : ronde à l'écran, carrée dans le PDF, avec le chiffre seul.

**Les compétences.** A vaut 4, B 3, C 2, D 1. La note des compétences est
la moyenne simple de leurs points : chaque compétence compte autant que les
autres. Les coefficients quittent les contrats, et la colonne « Poids » du
relevé avec eux, à l'écran comme dans le PDF, fiche vierge comprise.

**Une seule note des compétences.** Quand l'agent encadre une équipe, les
cinq capacités managériales suivent les dix autres compétences dans le même
relevé, numérotées de 11 à 15, et comptent dans la même note, « Note des
compétences tech. et soft skills ». La « Note des capacités managériales »
disparaît. Dans le PDF, le relevé part d'un bloc : ses quinze lignes ne
tiennent pas sur une page à l'italienne, il passe alors sur une page à la
française, comme celui des objectifs.

**La grille en chiffres.** Dans la grille des compétences, les colonnes et
les pastilles disent 4, 3, 2 et 1 à la place de A, B, C et D :
« 4 · Excellent », « 3 · Satisfaisant », « 2 · À améliorer » et
« 1 · Non acceptable ». Dans la fiche complète, la colonne
« Auto-évaluation » porte la note que l'agent s'est donnée, de 4 à 1. La
base garde les lettres. La synthèse générale de la partie réservée,
compréhension et tenue du poste, ne compte dans aucune note : elle garde
ses lettres.

**La note obtenue.** Elle se lit sur 4. Ses parts gardent leurs poids, sans
la part des capacités managériales : avec des objectifs, 40 % pour les
objectifs et 60 % pour les compétences ; sans objectifs, 100 % pour les
compétences. La fiche vierge imprime 40 % et 60 %, puis, sous le tableau,
« Sans objectifs : 100 % pour les compétences. »

**La synthèse des évaluations.** Tout s'y lit sur 4, au centième. Les seuils
gardent leur sens (ADR-0335) : 90 et 60 sur 100 deviennent 3,6 et 2,4 sur
4. Une fiche est à valoriser au-dessus de 3,6, à accompagner sous 2,4.
L'agent et le N+1 s'accordent à 0,2 point près, au lieu de 5 points sur
100. Une barre de note vaut 4 sur toute sa longueur. La comparaison partie
par partie perd la ligne des capacités managériales ; l'onglet Compétences
garde la répartition des niveaux des cinq capacités managériales.

## Conséquences

- Pas de migration. La base garde le rang de la note d'un objectif, de 4
  à 1, et la lettre de chaque compétence : les fiches déjà notées se
  relisent sur 4.
- Les seuils se convertissent sans changer de sens : sur 100, une note
  allait de 25 à 100 ; sur 4, elle va de 1 à 4. Divisés par 25, 90, 60 et
  5 donnent 3,6, 2,4 et 0,2. Les notes elles-mêmes bougent un peu : la
  moyenne simple remplace celle des coefficients, et une seule note des
  quinze compétences remplace les deux notes d'une personne qui encadre.
- `POINTS_DE_LA_NOTE`, `COEFFICIENTS`, `poidsDeLaCompetence`, `noteSur100`,
  `NOTES_DE_LA_GRILLE` et `LIBELLES_DES_NOTES` quittent les contrats ;
  `noteDesCompetences` et `LIBELLE_DE_LA_NOTE_DES_COMPETENCES` prennent leur
  place. `poidsDeLaNote` ne dépend plus de l'équipe.
