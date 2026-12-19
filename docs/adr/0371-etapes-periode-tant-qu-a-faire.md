# ADR-0371 : La bande des étapes : la période tant que l'étape reste à faire

**Statut** : acceptée · 2026-12-16 · révise l'ADR [0252](0252-etapes-sans-n2-etat-en-bleu.md)

## Contexte

Sur la page d'un agent chez le N+1, la bande des étapes rappelait toujours,
sous l'état de chaque étape, sa période : « Du 16 novembre au 20 décembre
2026 » pour l'auto-évaluation, « Jusqu'au 30 décembre 2026 » pour
l'évaluation par le N+1, et « Direction du Capital Humain » pour la
transmission à la DCH. Une étape faite portait donc son jour et sa
période : « Faite le 24 nov. », puis « Du 16 novembre au 20 décembre
2026 ».

## Décision

- **Une étape à faire dit sa période** : « Du 16 novembre au 20 décembre
  2026 » pour l'auto-évaluation, « Jusqu'au 30 décembre 2026 » pour
  l'évaluation par le N+1 et pour la transmission à la DCH, qui se ferme
  elle aussi à la fin de la période (ADR-0273). Son état reste au-dessus
  quand elle en a un : « Non faite », « En cours », « À transmettre ».
- **Une étape faite ne dit que son état et son jour** : « Faite le
  24 nov. », « Transmise le 3 déc. » ou « Validée le 7 déc. », « Transmise
  le 14 déc. ». L'évaluation par le N+1 est faite dès sa transmission à
  l'agent.
- « Direction du Capital Humain » quitte l'étape de la transmission.
- Chez le N+2, l'auto-évaluation suit la même règle. Ses deux autres
  étapes gardent leur ligne : le N+1 qui évalue, et le jour où la fiche est
  reçue. La bande de la DCH, qui dit qui a franchi chaque étape, ne change
  pas.

## Conséquences

- Une fiche avancée se lit d'un coup d'œil : une ligne par étape faite.
- Les périodes et leurs dates restent celles de l'administration de la
  campagne ; seul leur affichage change.
