# ADR-0367 : Synthèse : note moyenne, objectifs atteints à 3 et besoins en formation exprimés

**Statut** : acceptée · 2026-12-16 · révise les ADR [0338](0338-notes-sur-4-sans-poids.md) et [0358](0358-synthese-en-deux-onglets.md)

## Contexte

La vue d'ensemble de la synthèse des évaluations (ADR-0358) montre quatre
grands nombres, la note obtenue par direction et par catégorie de
personnel, les compétences, l'auto-évaluation face au N+1, puis les agents
à valoriser et à accompagner. La DCH demande des titres plus directs, moins
de comptes de fiches, et la liste des besoins en formation que les N+1 ont
notés sur les fiches.

## Décision

**Les grands nombres.**

- « Note obtenue » devient « Note moyenne ». Sous la note, « Sur x évalués »
  remplace « Moyenne sur x fiches » ; sans fiche, « Aucun évalué ».
- « Objectifs atteints » compte les fiches dont la moyenne des objectifs,
  chez le N+1, atteint 3, la note « Atteint » (ADR-0339), parmi celles qui
  ont des objectifs. Sous le pourcentage, « Note supérieure ou égale à 3 »
  remplace « x fiches sur y ». Le seuil était 2, celui de l'arrondi de la
  fiche (ADR-0276, ADR-0338) : cette règle de la fiche ne change pas.

**Les graphiques.**

- « Note obtenue par direction » devient « Note moyenne par direction »,
  sans le nombre de fiches sous chaque direction.
- « Cadres et non-cadres » devient « Cadres vs Non-cadres ». Sous chaque
  catégorie, « x évalués » remplace « x fiches ».
- Le bloc « Auto-évaluation : les agents face à leur N+1 » quitte la page,
  et avec lui l'écart « proche » de 0,2 point (ADR-0338).
- « Auto-évaluation et N+1, en moyenne sur 4 » devient « Écart de notation
  entre auto-évaluation et N+1 », sans la phrase « L'écart se compte en
  points : la note de l'auto-évaluation moins celle du N+1. ». Les barres
  et l'écart de chaque partie restent.

**Les besoins en formation exprimés.**

- Une carte « Besoins en formation exprimés » suit les agents à valoriser
  et à accompagner. Elle liste les besoins en formation que les N+1 ont
  notés sur les fiches transmises à la DCH (ADR-0357), dans le filtre de
  la page.
- Un même intitulé réunit ses agents, quels que soient sa casse, ses
  accents, ses blancs ou son point final. Chaque ligne donne l'intitulé et
  le nombre d'agents, sans leurs noms. Un clic sur la ligne déplie la liste
  de ses agents, avec leur direction seulement ; chaque nom ouvre la fiche,
  et un second clic replie la liste. Les besoins qui réunissent le plus
  d'agents viennent d'abord, puis l'ordre alphabétique.
- Cinq lignes d'abord, puis « Afficher les x autres » ; dépliée, la liste
  se replie par « Afficher moins ». Les listes d'agents gardent six noms
  d'abord ; avec un nom de plus, leur bouton dit « Afficher l'autre ».
- L'API de la synthèse rend, pour chaque fiche, ses besoins en formation
  (`formations`), sans les lignes vides ni les blancs en trop.

## Conséquences

- Le pourcentage des objectifs atteints baisse : il ne compte plus les
  moyennes de 2 à moins de 3.
- Les autres calculs de la synthèse ne changent pas ; l'écart reste la
  note de l'auto-évaluation moins celle du N+1.
- Les besoins se lisent comme les N+1 les ont écrits : deux intitulés
  proches mais différents, « Anglais » et « Anglais professionnel »,
  restent deux lignes.
