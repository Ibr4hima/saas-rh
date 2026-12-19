# ADR-0346 : L'évaluation du Directeur sur les cinq capacités managériales de la grille

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0344](0344-evaluation-du-directeur.md)

## Contexte

L'ADR-0344 faisait noter la personne qui dirige la direction sur les sept
compétences de l'évaluation des N+1 (ADR-0330), avec leurs phrases. Ces
phrases parlaient d'une relation directe (« Me délègue les tâches
courantes… »), alors que la personne évaluée peut être le N+3 de l'agent.
L'APIX préfère les cinq capacités managériales de la grille des
compétences, les numéros 11 à 15 : celles sur lesquelles le N+1 évalue
déjà les personnes qui encadrent une équipe (ADR-0295).

Elle revoit aussi deux textes : la fenêtre de la transmission, et la ligne
sous l'aperçu de « Valider ».

## Décision

**Les cinq capacités managériales.** La dernière partie de l'auto-évaluation
les reprend, dans l'ordre de la grille :

1. Management et prise de décision ;
2. Développement professionnel – Accompagnement et feedback ;
3. Délégation ;
4. Motivation et cohésion d'équipe ;
5. Exemplarité.

Les intitulés et les phrases sont ceux de la grille, mot pour mot : les
phrases que lit le N+1, à la troisième personne (« Délègue judicieusement
selon les compétences de chaque personne et assure le suivi. »). Le contrat
les tire de la grille sans les recopier : une phrase revue dans la grille
l'est aussi ici. Les cinq sont obligatoires, et la synthèse de la DCH
montre cinq barres par personne évaluée. Les sept compétences de
l'ADR-0330 ne servent plus nulle part.

**La fenêtre de la transmission.** Sa seconde phrase devient : « L'évaluation
des capacités managériales du Directeur sera automatiquement et uniquement
transmise à la DCH de façon anonyme. Elle ne pourra plus être modifiée après
transmission. » Elle dit « de la Directrice » selon le dossier, comme le
titre, et ne s'affiche que tant que la partie reste à envoyer.

**Sous l'aperçu de « Valider ».** La ligne « L'évaluation des capacités
managériales du Directeur n'est pas dans la fiche : elle part à la DCH, de
façon anonyme. » disparaît.

## Conséquences

- Les clés sont celles de la grille : `management`, `accompagnement`,
  `delegation`, `cohesion`, `exemplarite`. Pas de migration.
- Les chiffrés passent à la forme 2. Ceux de la forme 1, écrits sur les
  sept compétences, ne se relisent plus. Une réponse envoyée ainsi ne
  s'affiche plus dans l'auto-évaluation, et ne demande pas d'être refaite.
  Des comptes ainsi ne comptent plus dans la synthèse : la première réponse
  de la forme 2 les remplace. Un brouillon ainsi repart de zéro. Sur une
  base d'essai, `pnpm campagne:reinitialiser --confirmer` les efface.
- `pnpm campagne:simuler` note les cinq capacités.
