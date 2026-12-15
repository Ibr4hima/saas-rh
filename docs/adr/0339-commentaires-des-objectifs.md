# ADR-0339 : La note 3 dit « Atteint » ; l'agent ne commente plus ses objectifs, le N+1 les commente en une phrase au moins

**Statut** : acceptée · 2026-12-15 · révise les ADR [0215](0215-formulaire-d-auto-evaluation.md), [0216](0216-evaluation-par-le-n1.md) et [0338](0338-notes-sur-4-sans-poids.md) ; complète l'ADR [0320](0320-une-phrase-au-moins.md)

## Contexte

Avec les notes de 1 à 4 (ADR-0338), la note 3 a repris le libellé de la
grille, « Réalisé ». La personne qui dirige la DCH préfère « Atteint ».

Dans l'auto-évaluation, l'agent note chaque objectif, écrit ses résultats
obtenus, puis un commentaire facultatif qui redit le plus souvent les
résultats : la DCH le juge inutile. Dans l'évaluation, le commentaire du
N+1 sur chaque objectif était facultatif ; la DCH le veut obligatoire, avec
la même exigence que les autres textes du N+1 : une phrase au moins.

## Décision

**« Atteint ».** Les notes d'un objectif vont de « 4 Dépassé » à « 1 Non
réalisé » ; la note 3 se dit « Atteint ». Le libellé vit dans les contrats
(`NOTES_D_ATTEINTE`) : les écrans de l'agent et du N+1, le relevé et le
PDF le lisent, fiche vierge comprise.

**L'agent ne commente plus ses objectifs.** Sous chaque objectif,
l'auto-évaluation garde la note et les « Résultats obtenus », obligatoires.
Le champ « Commentaire » disparaît du formulaire, de sa lecture, de la vue
du N+1 et du PDF, fiche vierge comprise. Le contrat ne le porte plus : un
commentaire écrit avant ne se relit plus.

**Le N+1 commente chaque objectif.** Le « Commentaire » du N+1 porte
l'astérisque des champs obligatoires et demande une phrase au moins, soit
30 caractères, comme le vécu de l'année, l'avenir professionnel et le
bilan général (ADR-0320). Pendant la saisie, le champ dit ce qui manque.
Tant qu'un commentaire manque ou reste trop court, l'évaluation ne part
pas : la liste de ce qui manque dit « le commentaire de l'objectif 2 »,
juste après sa note. L'API applique la même règle.

## Conséquences

- Pas de migration : la note 3 reste la note 3 en base ; seul son libellé
  change.
- Les commentaires de l'agent écrits avant restent en base jusqu'au
  prochain enregistrement de son auto-évaluation, qui les retire ; ils ne
  s'affichent plus nulle part.
- Une évaluation du N+1 en cours, avec un commentaire vide ou trop court,
  ne part qu'une fois ce commentaire complété.
- La simulation de campagne (`pnpm campagne:simuler`) écrit des
  commentaires du N+1 d'une phrase au moins, et plus de commentaire de
  l'agent.
