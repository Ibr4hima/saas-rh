# ADR-0364 : Qui évalue qui : l'agent rejoint l'unité de son N+1, et l'écran le montre

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0310](0310-definir-comme-n1.md)

## Contexte

Avec « Définir comme N+1 », l'évaluateur devient le N+1 de l'organigramme
et l'agent passe dans son unité (ADR-0310). L'APIX se sert de « Qui évalue
qui » pour tenir un organigramme clair et à jour : la personne doit aller
dans le département ou le service de son N+1. Trois choses manquaient.

- L'écran ne montrait que la direction : un agent passé dans un
  département ne changeait pas de ligne visible.
- Un agent rangé dans un service qui a son chef restait dans ce service
  quand son N+1 devenait le chef du département au-dessus : l'organigramme
  montrait dans le service une personne qui ne relève pas de son chef.
- Quand le N+1 était déjà le bon, le N+1 que l'import a lu dans le
  fichier par exemple, la case ne paraissait pas : l'agent resté dans sa
  direction ne pouvait pas rejoindre le département de son N+1.

## Décision

- **L'agent rejoint l'unité de son N+1** : sa direction, son département,
  son service ou son projet. L'agent garde la sienne dans quatre cas
  seulement :
  - à la tête d'une unité, que l'agent continue de diriger ;
  - déjà dans l'unité de son N+1 ;
  - dans une unité qui relève déjà d'office de ce N+1 : un service sans
    chef du département de son N+1, une unité dont le N+1 assure l'intérim
    (ADR-0362) ;
  - sous un N+1 sans unité.

  Un service qui a son chef ne relève pas d'office du département
  au-dessus : sous le chef du département, l'agent rejoint le département.
  De même, sous la personne qui dirige la direction, l'agent d'un
  département qui a son chef passe à la direction.
- **Le N+1 déjà en place range l'agent.** Quand l'évaluateur est déjà le
  N+1 et que l'agent n'est pas dans son unité, la fenêtre propose
  « Rejoindre l'unité de son N+1 ». Cochée, la case fait la même mutation
  du jour, sans changer le N+1.
- **La fenêtre dit l'effet avant d'enregistrer**, sous la case : « … passe
  aussi dans le département Études », « … reste dans le service Courrier,
  qui relève déjà de cette personne », « … reste à la tête du service
  Courrier ». Elle donne aussi l'unité de l'agent.
- **Le tableau montre l'unité** : sous la direction, le département, le
  service ou le projet de l'agent. Le filtre « Hors de l'unité du N+1 »
  liste les agents que leur N+1 ferait changer d'unité.
- **L'API** : `GET /v1/campagne/administration/evaluateurs/{agent}/placement?n1={id}`
  dit, sans rien écrire, l'unité que l'agent rejoindrait sous ce N+1, ou la
  raison de garder la sienne (`tete`, `meme_unite`, `releve`,
  `sans_unite`). `PUT …/evaluateurs/{agent}` avec `definirCommeN1` range
  l'agent même quand l'évaluateur est déjà son N+1. Chaque agent de la
  liste porte `unite` et `uniteDuN1`.

## Conséquences

- Les mutations restent celles de l'ADR-0310 : du jour, avec le même
  poste, l'affectation d'avant gardée dans l'historique.
- Une personne d'un service qui a son chef, rattachée au chef du
  département, quitte le service : la DCH rattache au chef de service les
  personnes qui doivent y rester.
- La plateforme montre aussitôt ces changements dans l'organigramme, la
  liste du personnel et les fiches.
