# ADR-0331 : Le merci de l'évaluation du N+1, sans phrase

**Statut** : acceptée · 2026-12-13 · complète l'[ADR-0330](0330-competences-du-n1-pour-chaque-agent.md)

## Contexte

Une fois l'évaluation de son N+1 envoyée, la page « Évaluer mon N+1 »
remerciait l'agent, puis ajoutait : « Elle s'ajoute, sans votre nom, aux
évaluations de … Elle ne se modifie plus. ». L'APIX ne veut pas de cette
phrase, comme elle a retiré l'explication de l'encadré sur l'anonymat
(ADR-0330).

## Décision

Envoyée, l'évaluation ne laisse que le merci, sous sa coche : « Merci,
votre évaluation est envoyée ».

## Conséquences

- La page ne nomme plus le N+1 après l'envoi, sauf dans son bandeau.
- La fenêtre de confirmation, avant l'envoi, dit toujours que l'évaluation
  ne pourra plus être modifiée.
