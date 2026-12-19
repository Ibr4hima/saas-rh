# ADR-0454 : La carte d'un évalué sans l'adresse professionnelle

**Statut** : acceptée · 2026-12-19 · révise l'ADR [0453](0453-carte-d-un-evalue-et-ses-deux-jours.md)

## Contexte

Depuis l'ADR-0453, dans l'onglet « Évalué » de « À évaluer », la carte d'un
agent donne l'adresse professionnelle, seule sur sa ligne, puis, côte à
côte, le jour de l'auto-évaluation et celui de l'évaluation. L'APIX demande
de retirer l'adresse de ces cartes.

## Décision

**Dans « Évalué », deux repères, sur une ligne** : « Auto-évaluation »,
« Faite le 26 nov. », puis « Évaluation », « Faite le 5 déc. ». L'adresse
n'y est plus, comme sur la carte d'une copie finale du N+2 (ADR-0418).

**Les autres onglets ne changent pas** : l'adresse, puis le jour de
l'auto-évaluation, sinon le statut (ADR-0257).

Le réglage qui faisait prendre toute sa ligne à l'adresse (ADR-0453) ne
sert plus : il est retiré.

## Conséquences

- La carte d'un évalué retrouve la hauteur des autres cartes : une seule
  ligne de repères.
- Vérifié dans le navigateur, sur la base de démonstration, chez un N+1
  dont les deux agents sont évalués : les deux jours, sur une ligne, sans
  l'adresse, sur un grand écran comme sur un téléphone de 390 px de large ;
  aucune erreur de page. Chez deux autres N+1, les cartes de « À évaluer »
  gardent l'adresse et le jour de l'auto-évaluation.
- Ni l'API ni la base ne changent.
