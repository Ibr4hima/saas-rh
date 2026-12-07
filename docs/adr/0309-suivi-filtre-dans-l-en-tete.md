# ADR-0309 : Le suivi des évaluations : le matricule en colonne, OUI ou NON en texte, le filtre dans l'en-tête

**Statut** : acceptée · 2026-12-07 · révise l'[ADR-0307](0307-suivi-oui-ou-non.md)

## Contexte

Depuis l'ADR-0307, le tableau du suivi donne « Oui » et « Non » dans des
pastilles vertes et orange, la direction en toutes lettres et le matricule
sous le nom. Une liste de choix à côté de la recherche filtre les fiches
(« Toutes les fiches », « Auto-évaluation non faite », « Évaluation non
faite »). La DCH veut un tableau plus sobre, et filtrer depuis les colonnes
elles-mêmes.

## Décision

**OUI ou NON, en texte simple**, sans pastille ni couleur propre, au style
des noms de colonnes : petites capitales grasses et espacées, du même gris.

**La direction reprend son abrégé** (« DCH »), comme dans la liste du
personnel ; son nom en toutes lettres passe en infobulle. L'API du suivi
donne les deux : `direction`, l'abrégé, et `directionNom`.

**Une colonne « Matricule »**, à gauche de « Agent » ; le matricule n'est
plus sous le nom.

**Le filtre passe dans l'en-tête.** « Auto-évaluation » et « Évaluation »
portent un chevron : un clic ouvre « Tout », « Oui » et « Non ». Un filtre
posé met le nom de la colonne en bleu, comme un tri. Les deux filtres se
combinent entre eux et avec la recherche par nom ou matricule. Quand rien ne
correspond, les en-têtes restent affichés : c'est là qu'on retire le filtre.
La liste de choix à côté de la recherche disparaît.

L'en-tête qui filtre (`ThFiltre`) rejoint le socle des tableaux, à côté de
l'en-tête qui trie : un autre tableau pourra s'en servir.

**Sur téléphone**, les deux colonnes et leur filtre restent dans le tableau,
qui défile de côté, comme la liste du personnel. « Direction » et
« Évaluateur » restent masquées sur les petits écrans.

## Conséquences

- Les fiches en retard se retrouvent par le filtre, plus par la couleur.
- Sur téléphone, la colonne « Évaluation » se lit en faisant glisser le
  tableau ; les réponses ne passent plus sous le nom.
- Les grands nombres en tête ne changent pas.
