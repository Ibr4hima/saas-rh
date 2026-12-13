# ADR-0325 : La fixation des objectifs sans indicateur de réussite ; l'objectif dit lui-même sa mesure

**Statut** : acceptée · 2026-12-13 · révise les ADR [0215](0215-formulaire-d-auto-evaluation.md), [0262](0262-aide-a-la-redaction-des-objectifs.md), [0274](0274-campagne-des-objectifs.md) et [0324](0324-objectifs-excellent-a-insuffisant.md)

## Contexte

La fiche d'évaluation ne montre plus les indicateurs des objectifs
(ADR-0324). Pendant la fixation des objectifs, le N+1 devait pourtant
encore en écrire un pour chaque objectif, dans la colonne « Indicateur de
réussite (quantifiable ou qualifiable) », et ne pouvait pas transmettre
sans lui. L'APIX le retire aussi de cette étape.

## Décision

**Deux colonnes.** Le N+1 fixe chaque objectif avec son intitulé et son
échéance. Les règles de transmission restent celles de l'ADR-0274, sans
l'indicateur : de trois à cinq objectifs, chacun avec son intitulé et une
échéance dans l'année des objectifs. L'agent lit les deux mêmes colonnes.

**La mesure dans l'objectif.** La méthode SMART veut toujours un objectif
mesurable. L'aide « Comment définir des objectifs ? » (ADR-0262) demande
donc d'écrire la mesure dans la phrase même : « accompagner 20
entreprises » plutôt que « accompagner des entreprises ». Elle ne requiert
plus que deux éléments, l'objectif et l'échéance. La dernière étape de la
rédaction devient « Vérifiez qu'on pourra le mesurer », et l'encadré qui
listait les formes d'un indicateur dit maintenant ce qui montrera que
l'objectif est atteint. Les six exemples font entrer leur indicateur dans
leur objectif.

**Les contrats.** `objectifAVenirSchema` perd `indicateur`,
`objectifEvalueSchema` perd `indicateurs`, et `LONGUEURS_DE_LA_FICHE` leur
longueur. `ceQuiManqueAuxObjectifs` ne réclame plus d'indicateur.

## Conséquences

- Pas de migration. Les indicateurs déjà écrits restent en base, dans les
  objectifs des fiches comme dans les brouillons du N+1. Les schémas ne sont
  pas stricts : la lecture les laisse de côté. Un brouillon enregistré de
  nouveau s'écrit sans eux.
- Une ligne de brouillon qui ne portait qu'un indicateur compte désormais
  comme vide : elle ne part pas avec les objectifs.
