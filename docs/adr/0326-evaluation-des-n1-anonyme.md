# ADR-0326 : L'évaluation des N+1, anonyme, ouverte par la personne qui dirige la DCH ; le bouton « Synthèse »

**Statut** : acceptée · 2026-12-13 · révise les ADR [0256](0256-suivi-des-evaluations-dans-la-barre.md) et [0285](0285-valider-mon-evaluation-en-haut.md)

## Contexte

La DCH veut que chaque agent puisse évaluer son N+1, de façon anonyme :
personne, pas même la DCH, ne doit savoir qui a répondu quoi.
L'évaluation s'ouvre quand la personne qui dirige la DCH le décide, pour la
période de son choix, et peut se fermer à tout moment, avant la fin
prévue. Les questions viendront plus tard.

Sur le suivi des évaluations, la personne qui dirige la DCH aura aussi une
synthèse des évaluations, à construire plus tard elle aussi.

## Décision

**Qui ouvre et ferme.** La personne qui dirige la DCH, et personne
d'autre. Sur le bandeau du suivi des évaluations, le bouton « Évaluation
des N+1 » porte un cadenas fermé, ouvert pendant l'évaluation, et son état
en dessous : « Fermée », « Ouverture le … », « Ouverte jusqu'au … »,
« Fermée depuis le … ». Il ouvre la fenêtre « Évaluer les N+1 » : le jour
et l'heure de l'ouverture, puis ceux de la fermeture, de demi-heure en
demi-heure, avec 23 h 59 pour finir une journée.

- Une ouverture déjà passée ouvre l'évaluation tout de suite ; à venir,
  elle la programme.
- Ouverte, l'évaluation garde son ouverture : sa fermeture se déplace, ou
  « Fermer maintenant » la ferme à l'instant.
- Programmée, « Annuler l'ouverture » la retire.
- Fermée, elle se rouvre avec d'autres dates.

Les autres personnes qui voient le suivi n'ont pas ce bouton.

**Qui évalue qui.** Chaque agent de la campagne évalue son N+1 de
l'organigramme, en activité, comme pour la fixation des objectifs
(ADR-0274), et non l'évaluateur choisi pour la campagne. Le DG, qui n'a pas
de N+1, n'évalue personne ; un stage non plus. Pendant l'évaluation, la
barre du haut porte « Évaluer mon N+1 », du même style que « Suivi des
évaluations » ; dans la plateforme complète, c'est l'en-tête de « Mon
évaluation » qui le porte. La page présente le N+1, rappelle l'anonymat et
la fermeture, et attend les questions.

**La synthèse.** Sur le suivi des évaluations, la barre ne porte plus
« Suivi des évaluations » : on y est déjà. Pour la personne qui dirige la
DCH, « Synthèse » prend sa place et ouvre une page qui annonce la synthèse
à venir.

**La barre.** Le suivi, l'évaluation de son N+1 et le geste de la page se
suivent, dans cet ordre, à gauche de la date. Sur un grand écran, le
premier tient à côté du titre ; tous n'y tiennent qu'à partir de 1 280 px.
En dessous, les autres restent en tête de la page.

**La période.** La migration 0161 ajoute `evaluation_des_n1_periodes` : une
période par année de campagne, son ouverture et sa fermeture à la minute
près, lues et écrites à l'heure de l'organisation. Fermer avant la fin
avance la fermeture ; annuler une ouverture programmée retire la ligne. Le
journal d'audit garde ces gestes.

**L'anonymat des réponses, avec les questions.** Rien n'est encore
enregistré pour l'agent. Quand les réponses le seront :

- elles iront dans une table qui ne garde que le N+1 évalué et l'année,
  jamais l'agent qui répond ;
- la participation, qui empêche de répondre deux fois, ira dans une autre
  table, sans rien qui la relie à la réponse : ni identifiant commun, ni
  heure ;
- les identifiants des réponses seront tirés au hasard (uuid v4), pas en
  uuid v7, qui porte l'heure de sa création ; la réponse ne gardera pas
  d'heure non plus ;
- pas de journal d'audit sur les réponses : le déclencheur `audit_row`
  enregistre l'auteur de chaque ligne ;
- pas de brouillon côté serveur : il reste dans le navigateur, et la
  réponse part en une fois, sans retour possible ;
- la synthèse ne montrera que des résultats d'ensemble, et seulement à
  partir de trois réponses par N+1 : en dessous, on devinerait qui a
  répondu ;
- un commentaire libre peut trahir son auteur : la page le dira.

Reste l'accès direct à la base : écrites dans la même transaction, la
participation et la réponse partageraient le même numéro de transaction
(`xmin`). Elles s'écriront séparément ; la manière se décidera avec les
questions.

## Conséquences

- `SuiviDeLaDCH` porte `evaluationDesN1` pour la personne qui dirige la
  DCH, `null` pour les autres ; `AccueilDeLaCampagne` porte
  `evaluationDuN1` pendant l'évaluation.
- L'icône `lock_open` rejoint la police des icônes.
- La fenêtre « Évaluer les N+1 » s'affiche hors du bandeau : son bleu crée
  un contexte d'empilement, et l'en-tête du tableau du suivi passait
  devant elle.
