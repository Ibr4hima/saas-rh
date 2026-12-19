# ADR-0380 : Le résumé et le détail du bilan : plus larges, les chiffres en liste

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0377](0377-resume-depuis-le-classement.md) et l'[ADR-0379](0379-bilan-des-evaluateurs.md) pour le haut de leur fenêtre

## Contexte

Le résumé de l'évaluation (ADR-0377) et le détail d'un évaluateur
(ADR-0379) ouvraient leurs chiffres en quatre tuiles, dans une fenêtre de
672 px. Les libellés longs, « Compétences tech. et soft skills » ou « Taux
de complétude », passaient sur deux ou trois lignes ; les tuiles
grandissaient, et leurs valeurs ne s'alignaient plus. Le haut des fenêtres
paraissait entassé, mal équilibré.

## Décision

- **Les deux fenêtres s'élargissent un peu**, de 672 à 768 px. La fiche
  de suivi garde sa largeur.
- **Les chiffres passent en liste**, à gauche : une ligne par chiffre, son
  libellé entier sur une ligne, sa valeur à droite, et les valeurs sur une
  même colonne. Les notes sur 4 gardent une jauge fine dessous, et l'air
  les sépare ; les nombres du bilan, sans jauge, se séparent d'un filet.
- **Le chiffre fort se met à part**, à droite, dans un cadre bleu à la
  hauteur de la liste : la note obtenue au résumé, le taux de complétude
  au détail, avec sa jauge. Sur un téléphone, il passe en tête, la liste
  dessous.
- Au détail du bilan, les chiffres prennent un titre, « Fiches de
  l'année », comme les autres sections de la fenêtre.

## Conséquences

- Un composant partagé, les chiffres en tête, sert les deux fenêtres ; la
  jauge du bilan y vit aussi.
- Rien ne change dans les données ni dans l'API.
