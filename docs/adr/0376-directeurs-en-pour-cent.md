# ADR-0376 : Évaluation des Directeurs : les moyennes en pour cent

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0344](0344-evaluation-du-directeur.md) pour l'affichage des moyennes

## Contexte

L'onglet « Évaluation des Directeurs » de la synthèse donne, pour chaque
personne qui dirige une direction, la moyenne de chacune des capacités
managériales et leur moyenne à toutes (ADR-0344, ADR-0346). Elles se
lisaient sur 4 : « 3,03 », « 1,2 ». La DCH les veut en pour cent.

## Décision

**Les moyennes de l'onglet s'écrivent en pour cent** : la moyenne sur 4,
rapportée à 100, au dixième près et sans zéro inutile. 3,024 sur 4 se lit
« 75,6 % », 1 sur 4 « 25 % », 4 sur 4 « 100 % ». Ainsi pour chaque
capacité et pour la moyenne de la carte.

Les barres ne changent pas : leur piste valait 4, elle vaut 100 %
(ADR-0338). Les réponses restent notées de 1 à 4 dans le questionnaire, et
l'infobulle compte toujours les réponses par niveau.

## Conséquences

- La note la plus basse, 1, se lit 25 % : le pour cent dit la part des
  4 points obtenus, pas une échelle qui partirait de 0.
- Le reste de la synthèse, note obtenue, compétences et classement, garde
  ses notes sur 4.
