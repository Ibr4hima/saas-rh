# ADR-0381 : Suivi des évaluations : les indicateurs du bandeau en taux

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0221](0221-transmission-a-la-dch.md) pour les indicateurs du bandeau du suivi

## Contexte

Le bandeau du suivi des évaluations donnait quatre nombres : les agents à
évaluer, les auto-évaluations faites, les fiches validées par l'agent et
les fiches transmises à la DCH. La DCH lit l'avancement de la campagne en
parts, et veut voir d'un coup d'œil les fiches dont le N+1 n'a pas encore
commencé l'évaluation.

## Décision

Le bandeau donne, dans l'ordre :

- **Agents à évaluer** : leur nombre, comme avant ;
- **Taux de complétude** : la part des fiches transmises à la DCH ;
- **Taux d'auto-évalués** : la part des agents qui ont transmis leur
  auto-évaluation à leur N+1 ;
- **En attente d'évaluation** : la part des fiches dont l'auto-évaluation
  est transmise, mais où le N+1 n'a encore rien écrit, ni évaluation ni
  partie réservée : « Chez le N+1 pour évaluation », dans les mots de la
  fiche de suivi (ADR-0347).

Les trois parts se comptent sur les agents à évaluer, au dixième, avec la
règle du bilan des évaluateurs (ADR-0379) : jamais 100 % tant qu'une
fiche manque, jamais 0 % dès qu'une fiche compte. Sous chaque part, en
petit, ses nombres : « 36 sur 39 ».

## Conséquences

- « Validées par l'agent » quitte le bandeau ; la fiche de suivi le dit
  toujours, fiche par fiche.
- Rien ne change dans l'API : les parts se calculent des données du suivi.
