# ADR-0418 : « À évaluer » sans « Tout », et « À valider » détaché pour le N+2

**Statut** : acceptée · 2026-12-17

## Contexte

La section « À évaluer » de l'accueil (ADR-0388) portait quatre onglets :
« Tout », « Auto-évaluation en cours », « Évaluation en cours » et
« Évalué ». Les fiches à commenter du N+2 se trouvaient plus bas, dans
leur propre section (ADR-0286, ADR-0287) : il fallait défiler pour les voir,
et la DCH craint que les N+2 ne les voient pas. Avec le parcours de
signature (ADR-0417), le N+2 a aussi des copies finales à retrouver.

## Décision

**Les onglets de « À évaluer »** :

- « Tout » disparaît ;
- « Évaluation en cours » devient « À évaluer » ;
- « Auto-évaluation en cours » s'efface quand toute l'équipe a fait son
  auto-évaluation ;
- sans onglet gardé, la page ouvre « À évaluer » s'il a des agents, sinon le
  premier onglet qui en a.

**L'onglet « À valider », détaché, à droite de la même ligne.** Pour qui est
N+2, un onglet à part, un drapeau devant, et le nombre de fiches qui
attendent sa validation, en orange tant qu'il y en a. Il montre :

- « À valider » : les fiches arrivées chez le N+2, pas encore transmises à
  la DCH, avec le N+1 de chaque agent ;
- « Copies finales » : les fiches transmises à la DCH, avec le N+1 de
  chaque agent et le jour de leur transmission, sans l'email professionnel
  que portent les autres cartes.

La section « Fiches transmises pour commentaire » du bas de page disparaît.
Sans équipe à évaluer, le N+2 trouve « À valider » en section à part, avec
les mêmes groupes. Sur un téléphone, l'onglet passe sous les autres, sur
toute la largeur.

## Conséquences

- Le N+2 voit, dès l'arrivée sur l'accueil, combien de fiches l'attendent.
- L'onglet choisi se garde le temps de la session du navigateur, « À
  valider » compris (ADR-0388).
- « Mon équipe › Évaluations » de la plateforme complète (ADR-0315) suit la
  même section.
