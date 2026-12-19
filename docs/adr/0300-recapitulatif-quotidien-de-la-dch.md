# ADR-0300 : Chaque jour ouvré à 16 h, la DCH reçoit le nombre de fiches transmises

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0221](0221-transmission-a-la-dch.md) et l'[ADR-0299](0299-courriels-d-etape-de-la-campagne.md)

## Contexte

Les courriels d'étape (ADR-0299) préviennent la personne qui doit agir
ensuite. La DCH, elle, n'agit pas sur chaque fiche : elle les reçoit,
transmises par les N+1 (ADR-0221), et suit l'avancée de la campagne. Un
courriel par fiche l'inonderait. L'APIX veut plutôt un point en fin de
journée : combien de fiches sont arrivées aujourd'hui.

## Décision

**Du lundi au vendredi, à 16 h (heure de Dakar), un courriel à la DCH** :
« 3 fiches d'évaluation transmises aujourd'hui ». Il dit le nombre de
fiches arrivées dans la journée, puis où en est la campagne (« Depuis le
début de la campagne, 42 fiches sur 120 ont été transmises. », ou « Toutes
les fiches de la campagne ont maintenant été transmises. »), avec un
bouton vers le suivi des évaluations.

**Aucune fiche, aucun courriel.** Rien le samedi ni le dimanche.

**« Aujourd'hui », c'est depuis le récapitulatif précédent** : de la
veille à 16 h jusqu'à 16 h, et du vendredi à 16 h pour le lundi. Une fiche
transmise après 16 h compte le jour ouvré suivant ; une fiche transmise le
week-end compte le lundi.

**Le destinataire est la DCH qui suit les évaluations** : qui dirige la
direction du personnel, et les membres de la DCH qui ont l'habilitation
« Tableau de bord », qui lisent aussi le suivi des évaluations. Le
courriel part à l'adresse professionnelle de chaque destinataire.

**La veille le fait** (ADR-0067) : passé 16 h, son premier passage du jour
compte les fiches et inscrit le récapitulatif, même à zéro, une seule fois
par jour et par organisation, même avec plusieurs instances. Une API
arrêtée à 16 h l'envoie à son retour. Arrêtée jusqu'au lendemain, le
récapitulatif suivant reprend les fiches depuis le dernier inscrit :
aucune ne se perd.

**L'API** : la migration 0154 crée `recapitulatifs_dch`, une ligne par
organisation et par jour (le nombre de fiches, la fin de la période
comptée).

## Conséquences

- Les jours fériés ne sont pas sautés : un récapitulatif part s'il y a eu
  des fiches.
- Les fiches d'un jour sans récapitulatif (API arrêtée) comptent dans
  celui du jour ouvré suivant, sous « aujourd'hui ».
