# ADR-0345 : « Préoccupations et souhaits » sans « Autres commentaires »

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0238](0238-reponses-oui-non-et-puces.md)

## Contexte

La carte « Préoccupations et souhaits » de l'auto-évaluation finissait par
« Autres commentaires », la seule question facultative de la carte
(ADR-0238). L'APIX la juge inutile.

## Décision

« Autres commentaires » disparaît du formulaire, de sa lecture chez l'agent,
le N+1, le N+2 et la DCH, et du PDF de la fiche, vierge comprise. Le contrat
ne la porte plus : un commentaire écrit avant ne se relit plus. La carte
garde ses quatre questions, toutes obligatoires, deux par deux.

## Conséquences

- Pas de migration : un commentaire écrit avant reste en base jusqu'au
  prochain enregistrement de l'auto-évaluation, qui le retire ; il ne
  s'affiche plus nulle part.
- Le test du « Néant » de la fiche en PDF vide désormais « Autres
  réalisations en dehors des objectifs », et un test vérifie que la fiche,
  remplie et vierge, ne porte plus la question.
