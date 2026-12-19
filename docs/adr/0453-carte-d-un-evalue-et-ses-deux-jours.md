# ADR-0453 : La carte d'un évalué : le jour de l'auto-évaluation, puis celui de l'évaluation

**Statut** : acceptée · 2026-12-19 · complète l'ADR [0257](0257-cartes-de-l-equipe-ouvertes.md)

## Contexte

Sous « À évaluer », l'accueil du N+1 range son équipe en onglets
(ADR-0388, ADR-0418). Sur chaque carte, sous le nom et le poste, deux
repères côte à côte : l'adresse professionnelle et, l'auto-évaluation
faite, son jour (« Faite le 27 nov. », ADR-0257). Dans l'onglet « Évalué »,
celui des fiches transmises à la DCH, la carte s'en tenait là : rien n'y
disait quand le N+1 avait fait sa part.

L'APIX demande que la carte d'un évalué donne aussi le jour de
l'évaluation, c'est-à-dire le jour où le N+1 l'a transmise à l'agent pour
signature, avec celui de l'auto-évaluation.

## Décision

**Dans « Évalué », trois repères** :

- l'adresse professionnelle, seule sur sa ligne ;
- dessous, côte à côte, dans l'ordre de la campagne : « Auto-évaluation »,
  « Faite le 26 nov. », puis « Évaluation », « Faite le 5 déc. ».

Le jour de l'évaluation est celui du clic sur « Transmettre pour
signature », que la fiche garde depuis. L'API le donne désormais avec
chaque agent de l'équipe (`evaluationTransmiseLe`, AAAA-MM-JJ, `null`
avant) ; elle disait seulement, jusqu'ici, si l'évaluation était partie.

Les deux jours s'écrivent de la même façon, « Faite le », et se lisent
d'un coup d'œil, sur la même ligne. L'adresse prend la sienne : à côté de
l'auto-évaluation, elle aurait laissé l'évaluation seule en dessous, loin
de l'autre jour.

**Les autres onglets ne changent pas** : l'adresse et, l'auto-évaluation
faite, son jour, sinon le statut (ADR-0257).

## Conséquences

- Pour chaque évalué, le N+1 voit quand l'agent a fait sa part et quand il
  a fait la sienne.
- La carte d'un évalué gagne une ligne ; dans l'onglet, toutes les cartes
  ont la même hauteur.
- Vérifié dans le navigateur, sur la base de démonstration, chez un N+1
  dont les deux agents sont évalués : les jours affichés sont ceux de la
  base ; l'adresse occupe toute sa ligne ; les deux jours tiennent côte à
  côte, sans coupure, sur un grand écran comme sur un téléphone de 390 px
  de large ; aucune erreur de page. Chez deux autres N+1, les cartes de
  « À évaluer » gardent l'adresse et le jour de l'auto-évaluation, côte à
  côte.
- Les tests de l'API vérifient le jour : `null` tant que l'évaluation n'est
  pas partie, le jour même une fois transmise.
- La base ne change pas : le jour s'ajoute à la réponse de l'accueil.
