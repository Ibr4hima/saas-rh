# ADR-0379 : Le bilan des évaluateurs, depuis le suivi des évaluations

**Statut** : acceptée · 2026-12-16 · complète l'[ADR-0221](0221-transmission-a-la-dch.md) et l'[ADR-0347](0347-fiche-de-suivi-de-la-dch.md)

## Contexte

Le suivi des évaluations montre chaque fiche de l'année, une ligne par
agent (ADR-0221, ADR-0309), et la fiche de suivi dit où en est chaque
fiche (ADR-0347). La DCH ne voit pas, en revanche, où en est chaque
évaluateur : combien de fiches sont à sa charge, combien sont transmises,
lesquelles attendent encore.

## Décision

**Un bouton « Bilan des évaluateurs »**, à gauche de la recherche « Nom ou
matricule… », dans l'en-tête des fiches de l'année, mène à la page du
bilan.

**La page** : le bandeau donne le nombre d'évaluateurs, d'agents à
évaluer, d'agents évalués, et le taux de complétude de la campagne. Le
tableau présente une ligne par évaluateur :

- Évaluateur, avec son poste, et Direction : sa direction d'aujourd'hui ;
- À évaluer : les fiches de l'année à sa charge ;
- Évalué : les fiches transmises à la DCH, pour de bon ;
- Non évalué : les autres ;
- Taux de complétude : la part des fiches transmises, en pour cent au
  dixième, avec sa jauge. Tant qu'une fiche manque, le taux ne dit jamais
  100 % ; dès qu'une fiche est transmise, jamais 0 %.

L'en-tête « Direction » filtre le tableau, comme au classement
(ADR-0368) ; les autres en-têtes le trient, les plus en retard d'abord
pour le taux. Une ligne « Total » fait la somme des lignes montrées. Sur
un téléphone, le tableau garde l'évaluateur, la direction et le taux :
les nombres restent dans le détail.

**Le détail d'un évaluateur**, d'un clic sur sa ligne : ses quatre
chiffres en tuiles, puis deux sections.

- « Transmis à la DCH » : les agents, leur matricule, le jour de la
  transmission, et la flèche qui ouvre la fiche.
- « Non encore transmis » : les agents, et où en est leur fiche, dans les
  mots de la fiche de suivi (ADR-0347). Le chevron déplie le workflow
  daté (ADR-0352).

**Une fiche revient à son évaluateur de la campagne** ; transmise, elle
reste à la personne qui l'a transmise (ADR-0289). Une fiche sans
évaluateur n'entre dans aucune ligne : la page le dit, et renvoie à
« Qui évalue qui ».

## Conséquences

- Le suivi de l'API gagne, sans rien retirer, l'identifiant de
  l'évaluateur de chaque fiche (`evaluateurId`) et la liste des
  évaluateurs, avec leur poste et leur direction d'aujourd'hui
  (`evaluateurs`). La direction se cherche une fois par évaluateur, dans
  une requête à part.
- Le bilan se calcule dans le navigateur, des données du suivi
  (`bilanDesEvaluateurs`, dans les contrats, et testé) : la page lit les
  mêmes données, avec la même habilitation.
- Le workflow de la fiche de suivi devient un composant, partagé par la
  fiche de suivi et le détail du bilan.
