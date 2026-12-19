# ADR-0324 : Les notes des objectifs, d'Excellent à Insuffisant ; la fiche sans indicateurs ni échelle

**Statut** : acceptée · 2026-12-13 · révise les ADR [0205](0205-fiche-d-entretien-annuel.md), [0208](0208-fiche-d-entretien-vierge.md), [0244](0244-fiche-sans-objectif-sans-echelle.md), [0275](0275-notes-des-objectifs-de-0-a-3.md), [0276](0276-notes-de-1-a-4-et-arrondi-a-2.md) et [0323](0323-objectifs-sur-100-et-note-obtenue.md)

## Contexte

Les libellés des notes des objectifs venaient de la grille S1/EN05 :
« Dépassé », « Réalisé », « Partiellement réalisé » et « Non réalisé ». La
Direction générale les remplace par Excellent, Bien, Passable et
Insuffisant. Elle retire aussi de la fiche les indicateurs écrits sous
chaque objectif, et du PDF l'échelle des notes imprimée sous le dernier
objectif.

## Décision

**Les libellés des notes.** Les points ne changent pas (ADR-0323) :

| Points | Avant                 | Maintenant  |
| ------ | --------------------- | ----------- |
| 100    | Dépassé               | Excellent   |
| 75     | Réalisé               | Bien        |
| 50     | Partiellement réalisé | Passable    |
| 25     | Non réalisé           | Insuffisant |

Les libellés vivent dans les contrats (`NOTES_D_ATTEINTE`), que lisent les
écrans de l'agent et du N+1 comme le PDF. « Résultats excellents » et les
trois autres, que seule l'échelle imprimait, disparaissent avec elle : le
nouveau libellé dit déjà la même chose.

**Sans indicateurs.** Un objectif s'affiche avec son rang et son intitulé,
à l'écran comme dans le PDF. Sur la fiche vierge, l'intitulé garde ses deux
lignes à écrire à la main ; les deux lignes des indicateurs disparaissent.

**Sans échelle.** Dans le PDF, la partie 2.2.1 passe du dernier objectif au
relevé des notes obtenues, sur la fiche remplie comme sur la vierge. Les
notes se comprennent sans légende : chacune porte ses points et son
libellé, à côté de sa case sur la fiche vierge. Sans objectif, la mention
seule reste (ADR-0244).

**Sur un téléphone**, les quatre notes d'un objectif reprennent deux par
ligne dès que leur zone mesure 17,5 rem, c'est-à-dire sur un écran de
390 px. En dessous, sur 360 px par exemple, elles passent l'une sous
l'autre : « Insuffisant » ne tiendrait plus à côté de sa pastille de
points. Les quatre se mettent sur une ligne à partir de 36 rem.

## Conséquences

- Pas de migration. La base garde le rang de la note, de 4 à 1 ; seul son
  libellé change, sur les fiches déjà notées comme sur celles des années
  passées.
- Les indicateurs restent en base, dans les objectifs de la fiche. La
  fixation des objectifs (ADR-0274) les demande toujours, sous le nom
  d'indicateur de réussite ; seule la fiche d'évaluation ne les montre
  plus.
