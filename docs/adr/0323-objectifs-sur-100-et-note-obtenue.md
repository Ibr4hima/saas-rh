# ADR-0323 : Objectifs notés sur 100, arrondi à 50, et la note obtenue dans la synthèse

**Statut** : acceptée · 2026-12-13 · révise les ADR [0275](0275-notes-des-objectifs-de-0-a-3.md), [0276](0276-notes-de-1-a-4-et-arrondi-a-2.md) et [0277](0277-moyennes-sans-zeros-inutiles.md) ; complète les ADR [0293](0293-synthese-de-l-evaluation.md) et [0322](0322-notes-des-competences-sur-100.md)

## Contexte

La Direction générale aligne la notation des objectifs sur celle des
compétences (ADR-0322) : les notes de 4 à 1 deviennent 100, 75, 50 et 25,
et leur moyenne se lit sur 100. L'arrondi que le N+1 peut demander, à 2
jusqu'ici (ADR-0276), devient un arrondi à 50.

Elle demande aussi une note finale, la « Note obtenue », en tête de la
synthèse de l'évaluation. Elle réunit les objectifs, les compétences et,
pour une personne qui encadre une équipe, les capacités managériales.

## Décision

**Les notes des objectifs, en points.** L'agent et le N+1 choisissent
toujours parmi quatre notes, avec les mêmes libellés : 100 Dépassé, 75
Réalisé, 50 Partiellement réalisé, 25 Non réalisé. La moyenne se lit sur
100, au centième près et sans zéro inutile (ADR-0277) : « 83,33 / 100 ».

**L'arrondi à 50.** Quand la moyenne du N+1 va de 37,5 à moins de 50, le
N+1 peut l'arrondir à 50, en le justifiant. C'est la règle d'avant, de 1,5
à moins de 2, portée sur 100. La moyenne retenue s'écrit alors « 50 / 100 ».

**La note obtenue.** En tête de la partie 4, avant le bilan global, un
tableau donne chaque part, son poids et sa note, puis la note obtenue, sur
100 :

| Personne évaluée       | Avec des objectifs                                            | Sans objectif                                 |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------------- |
| N'encadre pas d'équipe | objectifs 40 %, compétences 60 %                              | compétences 100 %                             |
| Encadre une équipe     | objectifs 40 %, compétences 45 %, capacités managériales 15 % | compétences 75 %, capacités managériales 25 % |

La part des objectifs est la moyenne du N+1, ou 50 quand elle est
arrondie. Celles des compétences et des capacités managériales sont les
notes du N+1 (ADR-0322). Tant qu'une part attend sa note, la note obtenue
attend aussi. Par exemple, 50 aux objectifs après l'arrondi, 85,63 aux
compétences et 83,75 aux capacités managériales donnent
0,4 × 50 + 0,45 × 85,63 + 0,15 × 83,75, soit 71,09 / 100.

**Dans le PDF.** Les pastilles portent les points, et s'élargissent pour
« 100 ». L'échelle, le relevé, la moyenne retenue et la case « Arrondi à
50 » de la fiche vierge suivent. La partie 4 porte le tableau de la note
obtenue ; la fiche vierge, ses trois parts et la place d'écrire poids et
notes, qui changent selon les objectifs et l'équipe. Comme le bilan global
(ADR-0293), la note obtenue n'a pas de numéro.

**Sur un téléphone**, les quatre notes d'un objectif passent l'une sous
l'autre : à côté d'une pastille de points, « Partiellement » ne tenait plus
sur une demi-largeur.

## Conséquences

- Pas de migration. La base garde la note de 4 à 1 ; l'écran et le PDF la
  disent en points. Les appréciations encore écrites avec une lettre, de A
  à D, se relisent en points elles aussi.
- Les fiches déjà notées changent d'écriture, pas de sens : 3 sur 4 devient
  75 sur 100, et un arrondi déjà demandé reste valable.
- La note obtenue se calcule à partir des notes, elle n'est pas enregistrée.
  Changer un poids change toutes les notes obtenues, celles des années
  passées comprises, comme pour les coefficients (ADR-0322).
- La partie de l'agent seule, le PDF de son auto-évaluation, n'a pas de
  synthèse : la note obtenue n'y figure pas.
