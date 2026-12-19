# ADR-0310 : Qui évalue qui : « Définir comme N+1 » construit l'organigramme

**Statut** : acceptée · 2026-12-08 · révise l'[ADR-0222](0222-administration-de-la-campagne.md), complète l'[ADR-0301](0301-entretien-fixe-par-le-n1.md)

## Contexte

Les N+1 de l'organigramme viennent du fichier du personnel importé, et le
N+1 évalue par défaut. Pendant la campagne, on découvre qu'un agent doit
être évalué par une autre personne que celle prévue. L'administration
change déjà l'évaluateur depuis « Qui évalue qui » (ADR-0222), et l'agent
passe aussitôt de « Mon équipe » de l'évaluateur d'avant à celle de
l'évaluateur choisi. Mais ce choix ne touchait pas l'organigramme, qui
restait faux. L'APIX veut que ces corrections construisent en même temps
l'organigramme complet, sans être bloquée : des directions n'ont pas
encore de responsable nommé.

## Décision

**Une case facultative « Définir comme N+1 »** dans la fenêtre « Évaluateur
de … », sous le choix de l'évaluateur. Elle n'apparaît que si la personne
choisie n'est pas déjà le N+1 de l'organigramme.

**Cochée, l'évaluateur devient le N+1 de l'organigramme**, et l'agent passe
dans l'unité de ce N+1 : sa direction, son département ou son service.

- Déjà dans cette unité, ou dans une unité qui en dépend (un service du
  département de son N+1), l'agent ne bouge pas : le N+1 change, l'unité
  reste.
- Le responsable d'une unité reste à sa tête : son N+1 est souvent dans
  l'unité au-dessus. Là aussi, le N+1 change et l'unité reste.
- Ailleurs, c'est une mutation du jour vers l'unité du N+1, avec le même
  poste. L'affectation d'avant s'arrête la veille et reste dans
  l'historique. Une affectation qui commence aujourd'hui change simplement
  d'unité ; un agent sans affectation en reçoit une, sans poste.
- Un N+1 sans unité ne déplace personne.

**Librement** : les règles de la fiche agent (le N+1 dans la même
direction, le responsable d'une unité qui ne la quitte pas sans
successeur, l'équipe qui doit suivre, le N+1 imposé d'un responsable) ne
s'appliquent pas ici. L'équipe d'un agent qui change d'unité garde son N+1.

**Une seule garde : pas de boucle.** Choisir comme N+1 une personne qui
relève déjà de l'agent est refusé (« Ibou Ndiaye relève déjà de Moussa
Sarr », puis « Changez d'abord le N+1 de Ibou Ndiaye. ») : sinon, une
personne deviendrait le N+2 de sa propre fiche et en lirait la partie
réservée. Le refus s'affiche sur deux lignes, ce qui bloque puis ce qu'il
faut faire, et rien ne change.

**La fiche suit alors l'organigramme** : l'évaluateur étant le N+1, la
ligne ne porte plus « Hors organigramme », et « Direction » et « N+1 dans
l'organigramme » se mettent à jour. La fixation des objectifs, qui suit le
N+1 de l'organigramme (ADR-0274), le suit aussi. Les demandes de congé qui
attendaient le N+1 d'avant passent au N+1 choisi.

**L'entretien** : quand l'évaluateur change, avec ou sans la case,
l'entretien fixé avec l'évaluateur d'avant et pas encore passé s'annule.
L'agent et l'évaluateur d'avant reçoivent l'annonce de l'annulation, comme
si le N+1 l'avait annulé (ADR-0301). L'évaluateur choisi fixe le sien.

**L'API** : `PUT /v1/campagne/administration/evaluateurs/{agent}` accepte
`definirCommeN1`, facultatif, refusé sans évaluateur. Refus :
`campagne.n1_boucle` (422).

## Conséquences

- L'organigramme de la plateforme se complète au fil des corrections de la
  campagne : la liste du personnel, l'organigramme et les fiches agent le
  montrent aussitôt.
- Une mutation faite ainsi apparaît dans l'historique de l'agent, datée du
  jour.
- L'organigramme peut garder des écarts aux règles de la fiche agent, une
  équipe restée dans une autre direction que son N+1 par exemple : le
  contrôle de la chaîne de la plateforme les liste, et la DCH les règle
  quand elle le souhaite.
- Sans la case, rien ne change dans l'organigramme : l'évaluateur de la
  campagne reste un choix à part.
