# ADR-0356 : L'entretien s'arrête aux souhaits, la partie réservée suit la transmission

**Statut** : acceptée · 2026-12-15 · révise les ADR [0216](0216-evaluation-par-le-n1.md), [0218](0218-commentaires-du-n2.md), [0221](0221-transmission-a-la-dch.md), [0260](0260-valider-l-evaluation-du-n1.md) et [0265](0265-entretien-confirme-et-date.md)

## Contexte

Le N+1 remplit l'évaluation pendant l'entretien, avec l'agent. La fiche du
N+1 enchaînait pourtant, après les préoccupations et les souhaits de
l'agent, la partie strictement réservée à la hiérarchie, puis la
confirmation de l'entretien ; « Transmettre pour signature » attendait les
trois. La partie réservée se remplissait donc sous les yeux de l'agent, ou
la transmission attendait que l'agent soit parti.

L'APIX veut que l'entretien s'arrête aux préoccupations et souhaits, que le
N+1 transmette pour signature, puis remplisse aussitôt la partie réservée,
hors de la présence de l'agent : dans le même mouvement, pour qu'elle ne
reste pas pour plus tard, et sans rien de plus contraignant.

## Décision

- **Devant l'agent, la fiche s'arrête à l'entretien.** Après
  « Préoccupations et souhaits » vient la confirmation de l'entretien
  (« Je confirme avoir eu un entretien avec … pour échanger sur son
  évaluation. », et sa date). La partie réservée n'y paraît pas, et
  l'aperçu de « Valider » est la fiche que l'agent signera, sans elle.
- **« Transmettre pour signature » n'attend plus la partie réservée.**
  L'évaluation part complète, l'entretien confirmé et daté (ADR-0265) ; le
  texte de la confirmation ne change pas.
- **Aussitôt, la partie réservée.** L'évaluation partie, la page descend
  d'elle-même à la partie réservée, qui s'ouvre à l'écriture avec, en
  tête : « Évaluation transmise pour signature. Remplissez maintenant cette
  partie, hors de la présence de l'agent, qui ne la voit jamais. » Elle
  s'enregistre seule, comme le reste de la fiche (ADR-0280), et la barre du
  bas dit où en est l'enregistrement.
- **Un filet, sans contrainte de plus.** La fiche ne part à la DCH qu'avec
  la partie réservée complète : sa synthèse générale et son bilan général,
  en une phrase au moins (ADR-0320). Jusque-là, la barre porte « Partie
  réservée à compléter ». Le N+2, qui lit la fiche dès l'envoi (ADR-0278),
  garde ses commentaires en brouillon tant qu'elle n'est pas complète, et
  la carte l'indique. Les commentaires du N+2 transmis, ou la fiche partie
  à la DCH, la partie réservée ne change plus.

## Conséquences

- Une route enregistre la partie réservée après la transmission
  (`PUT /campagne/equipe/:id/reservee`), pour le N+1 qui évalue et personne
  d'autre ; avant, elle suit le brouillon de l'évaluation.
- `ceQuiManqueALEvaluationDuN1` ne compte plus la partie réservée ;
  `ceQuiManqueALaPartieReservee` la vérifie à part.
- Une fiche déjà transmise garde sa partie réservée : le N+1 peut encore la
  corriger, jusqu'à la DCH ou aux commentaires du N+2.
- Rien ne change pour l'agent, ni dans le PDF de la fiche.
