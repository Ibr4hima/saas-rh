# ADR-0347 : La fiche de suivi de la DCH : où en est l'évaluation de chaque agent

**Statut** : acceptée · 2026-12-15 · complète l'[ADR-0221](0221-transmission-a-la-dch.md), révise l'[ADR-0319](0319-annees-passees-depuis-le-suivi.md)

## Contexte

Le suivi des évaluations dit, pour chaque agent, si l'auto-évaluation est
faite et si la fiche est transmise à la DCH, OUI ou NON (ADR-0307,
ADR-0309). Entre les deux, la DCH ne voit ni où la fiche attend, ni qui :
le N+1 qui n'a rien écrit, l'agent qui n'a pas validé, le N+2 qui n'a pas
rendu la fiche. Et une ligne ne s'ouvrait qu'une fois une fiche transmise
(ADR-0319).

## Décision

**Chaque ligne s'ouvre.** Un clic sur la ligne d'un agent, ou sur son nom
au clavier, ouvre sa fiche de suivi, au centre de l'écran comme toute fiche
(ADR-0180), en plein écran sur un téléphone. Le chevron de la ligne le dit.

**Où en est la fiche, dans les mots de la DCH.** En tête, un statut parmi
huit :

- « Auto-évaluation en cours » : l'auto-évaluation n'est pas transmise,
  brouillon ou reprise (ADR-0296) ;
- « Chez le N+1 pour évaluation » : l'auto-évaluation est transmise, et rien
  n'est encore écrit sur la fiche d'évaluation ;
- « Évaluation en cours » : le N+1 y a écrit, l'évaluation ou la partie
  réservée ;
- « En attente de l'agent et du N+2 pour validation » : l'évaluation est
  transmise à l'agent et au N+2, et ni l'un ni l'autre ne l'a validée ;
- « En attente de l'agent pour validation » : la validation n'attend plus
  que l'agent, parce que le N+2 a validé (ses commentaires transmis au N+1,
  avec ou sans un mot), que le N+1 a repris la fiche au N+2, ou qu'elle n'a
  pas été envoyée au N+2 ;
- « En attente du N+2 pour validation » : l'agent a validé, le N+2 pas
  encore ;
- « En attente du N+1 pour transmission à la DCH » : l'agent a validé, et
  le N+2 aussi quand la fiche est passée par le N+2 ;
- « Transmis à la DCH ».

D'ordinaire, la validation attend l'agent et le N+2 ensemble : les deux
statuts qui n'en attendent qu'un ne s'affichent que si l'un a déjà validé,
ou si l'autre n'y prend pas part.

Sous le statut, depuis quand : le jour où la personne attendue a reçu la
fiche, ou, une fois transmise, le jour de la transmission. Le N+1 ne date
pas son premier mot, ni l'agent le sien : « Auto-évaluation en cours » et
« Évaluation en cours » n'ont pas de « depuis ». Puis la date limite de
l'étape : la fin de l'auto-évaluation tant qu'elle n'est pas transmise, la
fin de la période ensuite ; passée, « Période close le … », en orange.

**Les signataires.** Le N+1 : l'évaluateur de la campagne ; pour une fiche
transmise, le nom que la transmission a figé (ADR-0318). Le N+2 : la
personne qui a reçu la fiche ; avant
la transmission à l'agent, la personne qui la recevrait. Sans N+2, comme
les personnes qui dirigent une direction, « Aucun N+2 » : la validation ne
passe que par l'agent, et le parcours le dit. Transmise à l'agent sans le
N+2 qu'il y avait, « Non sollicité ». Sans N+1, faute d'évaluateur désigné,
un avertissement : la fiche ne peut pas être évaluée, et l'administration
désigne l'évaluateur dans « Qui évalue qui ». Le suivi ne compte pas le DG,
qui n'a pas de fiche.

**Le parcours, en quatre étapes datées.** Auto-évaluation (transmise au N+1
le …) ; Évaluation par le N+1 (transmise à l'agent, et au N+2, le …) ;
Validation par l'agent, et par le N+2 s'il y en a un (chaque validation
datée, ou en attente ; « Reprise au N+2 par le N+1 le … ») ; Transmission à
la DCH. Une coche pleine pour une étape faite, un cercle bleu pour l'étape
en cours, un cercle gris pour celles à venir.

**La fiche entière.** Au pied, « Ouvrir la fiche » mène à la lecture
complète quand la fiche de l'année est transmise, « Fiches des années
passées » quand seule une fiche d'une année passée l'est (ADR-0319). Sa
propre fiche ne s'ouvre pas en entier depuis le suivi, sauf pour la
personne qui dirige la DCH (ADR-0289, ADR-0311) ; sa fiche de suivi, si.

## Conséquences

- `GET /campagne/dch` donne, pour chaque fiche, les jours de son parcours
  (`parcours`) et son N+2 (`n2`). Ni route de plus, ni migration : la fiche
  de suivi s'ouvre sans attendre, et suit le suivi relu.
- Le statut se déduit dans les contrats, par `parcoursDeLaFiche` : une seule
  règle, testée cas par cas. Les nombres du bandeau se lisent des mêmes
  jours.
- La fiche entière demande un clic de plus, depuis la fiche de suivi.
- Rien sur l'entretien : il ne se fixe plus sur la plateforme (ADR-0348).
