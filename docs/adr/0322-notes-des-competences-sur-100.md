# ADR-0322 : Compétences : coefficients de 2 à 6, note sur 100, note à part pour le management

**Statut** : acceptée · 2026-12-13 · complète les ADR [0295](0295-competences-manageriales.md) et [0297](0297-competences-dans-l-auto-evaluation.md)

## Contexte

La Direction générale veut une note chiffrée à la fin de la grille
« Évaluation des compétences et des performances ». Les compétences ne se
valent pas : chacune reçoit un coefficient, de 2 à 6. Les niveaux restent
des lettres, de A à D, et chaque lettre vaut des points : A 100, B 75, C 50,
D 25. Une personne qui encadre une équipe reçoit en plus une note à part pour
ses capacités managériales, les compétences 11 à 15, sur 100 elle aussi.

L'ancienne grille du personnel non cadre avait déjà un relevé des notes avec
des coefficients (ADR-0155), et les objectifs ont le leur, avec une moyenne
sur 4 (ADR-0275).

## Décision

**La note.** Dans un groupe de compétences, chaque niveau donne ses points,
comptés autant de fois que le coefficient de la compétence, et le total se
divise par la somme des coefficients :

    note = somme (points × coefficient) / somme des coefficients

Les points étant sur 100, la note l'est aussi. Elle s'écrit comme les
moyennes des objectifs, au centième près et sans zéro inutile (ADR-0277) :
« 85,63 / 100 ». Tant qu'une compétence du groupe n'est pas notée, la note
attend.

**Les coefficients des dix compétences.** Chacune pèse selon ce qu'elle
apporte aux résultats, deux compétences par coefficient, 40 en tout :

| N°  | Compétence                            | Coefficient |
| --- | ------------------------------------- | ----------- |
| 1   | Connaissances techniques et pratiques | 6           |
| 2   | Qualité du travail                    | 6           |
| 3   | Organisation et planification         | 4           |
| 4   | Sens de l'initiative                  | 3           |
| 5   | Engagement et motivation              | 4           |
| 6   | Esprit d'équipe                       | 3           |
| 7   | Sens des responsabilités et fiabilité | 5           |
| 8   | Capacité à faire face aux imprévus    | 2           |
| 9   | Ponctualité, absentéisme et assiduité | 2           |
| 10  | Capacité de résolution de problèmes   | 5           |

- 6, le cœur du poste : ce que l'agent sait et ce que l'agent produit ;
- 5, ce qui rend ces résultats fiables : la fiabilité, la résolution de
  problèmes ;
- 4, la manière de travailler : l'organisation, l'engagement ;
- 3, ce que l'agent apporte au-delà de son poste : l'initiative, l'esprit
  d'équipe ;
- 2, le socle attendu de tout le personnel, ou ce qui ne se présente qu'à
  l'occasion : l'assiduité, un minimum qui ne doit pas peser autant que le
  travail lui-même, et les imprévus, que la résolution de problèmes couvre
  en partie.

Par exemple, A en qualité du travail, D en assiduité et B partout ailleurs
donnent 76,25 / 100, là où une moyenne sans coefficient donnerait 72,5.

**Les coefficients des capacités managériales**, un chacun, 20 en tout :

| N°  | Compétence                                               | Coefficient |
| --- | -------------------------------------------------------- | ----------- |
| 11  | Management et prise de décision                          | 6           |
| 12  | Développement professionnel – Accompagnement et feedback | 5           |
| 13  | Délégation                                               | 3           |
| 14  | Motivation et cohésion d'équipe                          | 4           |
| 15  | Exemplarité                                              | 2           |

Décider et diriger d'abord, puis faire progresser les membres de l'équipe,
puis la tenir unie. La délégation sert ces trois-là. L'exemplarité pèse le
moins : la grille de tout le personnel en note déjà une part (engagement,
responsabilités, assiduité), et la compter fort la compterait deux fois.

**À l'écran.** Sous la grille des compétences, le « Relevé des notes
obtenues », comme celui des objectifs : chaque compétence, son coefficient,
ses points, puis la note du groupe. Chez le N+1, et à la lecture de
l'évaluation du N+1 (agent, N+2, DCH), deux colonnes : l'auto-évaluation et
le N+1. Dans l'auto-évaluation, une seule : la note de l'agent. Le relevé
suit la saisie. Pour une personne qui encadre une équipe, la « Note des
compétences » ferme les lignes 1 à 10, la « Note des capacités
managériales » les lignes 11 à 15.

**Dans le PDF.** Le même relevé suit la grille, à l'italienne : un tableau
par note, chacun gardé d'un bloc sur sa page quand il y tient. La partie de
l'agent porte sa note seule. La fiche vierge porte les coefficients, et la
place d'écrire les points et les notes.

**Rien de plus en base.** Les notes se calculent à partir des niveaux, à
l'écran comme dans le PDF, par une seule règle, dans les contrats partagés.

## Conséquences

- Pas de migration. La saisie ne change pas : les niveaux restent des
  lettres.
- Le bilan global (ADR-0292) ne change pas : ses points forts et ses points
  faibles viennent toujours des niveaux.
- Les fiches déjà remplies ont leur note dès maintenant, puisqu'elle se
  calcule.
- Changer un coefficient change toutes les notes, celles des années passées
  comprises. Si les coefficients changent une autre année, il faudra les
  dater, pour que chaque fiche garde la note de son année.
- Une fiche d'avant l'auto-évaluation des compétences (ADR-0297) n'a que la
  colonne du N+1.
- Le PDF compte une page de plus, deux pour une personne qui encadre une
  équipe.
