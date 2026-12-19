# ADR-0315 : L'évaluation annuelle dans la plateforme : les écrans de la campagne, avec le menu

**Statut** : acceptée · 2026-12-08 · remplace les écrans de l'[ADR-0149](0149-evaluation-sur-la-grille-de-l-apix.md), complète l'[ADR-0211](0211-mode-campagne-et-accueil.md)

## Contexte

La plateforme complète avait ses écrans d'évaluation sur l'ancien modèle,
les grilles (ADR-0149) : « Mon évaluation », « Mon équipe › Évaluations »
et la page d'un agent, et « Évaluation annuelle » pour la DCH. L'APIX
évalue désormais sur la fiche S1/EN05 de la campagne, et l'ancien modèle
ne compte plus.

Les écrans de la campagne font déjà tout le parcours : l'auto-évaluation,
l'évaluation par le N+1, les commentaires du N+2, la validation par
l'agent, la transmission à la DCH, le suivi, l'administration, la fixation
des objectifs. Mais ils ne s'ouvraient que dans la coque de la campagne,
sans menu.

## Décision

**Un seul module d'évaluation, celui de la campagne** (`/evaluation-annuelle`).
Sa coque dépend du mode :

- en mode campagne (`CAMPAGNE_D_EVALUATION`), la coque de la campagne, sans
  menu, pour tous les comptes, comme avant (ADR-0211) ;
- sinon, la plateforme, avec son menu et son en-tête.

**Le menu de la plateforme y mène** :

- « Mon évaluation » ouvre l'accueil de l'évaluation : sa fiche, la
  période, son auto-évaluation, son évaluation et, pour qui évalue des
  agents, son équipe ;
- « Mon équipe › Évaluations » ouvre une page nouvelle,
  `/evaluation-annuelle/equipe`, avec l'équipe seule : les objectifs à
  fixer, les agents à évaluer, les fiches à commenter. Chaque carte ouvre
  la page de l'agent, comme dans la campagne ;
- « Évaluation annuelle », dans Gestion RH, ouvre le suivi des évaluations
  pour qui pilote ; le compte d'administration y a aussi l'administration
  de la campagne.

**Dans la plateforme**, les gestes de la page (« Valider mon évaluation »,
« Télécharger ») passent dans l'en-tête de l'écran, et le retour est le
chevron à gauche du titre, comme sur les autres pages : vers « Mon
évaluation », « Mon équipe » ou le suivi. Le suivi et l'administration
n'en ont pas : le menu y mène.

**Les anciennes adresses** (`/moi/evaluation`, `/moi/equipe/evaluations`,
la page d'un agent, `/evaluation`) mènent aux nouvelles. Les anciens écrans
sont retirés. L'API de l'ancien modèle et ses tables restent, jusqu'à leur
retrait.

**Les notifications** qui mènent à l'évaluation vont dans Mon espace, sauf
celles du suivi et de l'administration, dans Gestion RH. La règle est la
même pour le site et pour l'API.

## Conséquences

- Dans la plateforme complète, l'évaluation annuelle se fait sur la même
  fiche et avec les mêmes écrans que pendant la campagne : il n'y a pas de
  second parcours à tenir.
- L'accueil de l'évaluation garde l'équipe : une personne qui évalue des
  agents sans en encadrer dans l'organigramme n'a pas « Mon équipe » au
  menu, et y retrouve ses agents.
- Hors mode campagne, l'année est l'année en cours (ADR-0211) : en 2027, ces
  écrans montrent la fiche de 2027. Celles des années passées se relisent
  depuis le dossier de l'agent (ADR-0313).
- En mode campagne, rien ne change.
