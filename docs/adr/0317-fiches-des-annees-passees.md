# ADR-0317 : L'agent et la DCH relisent les fiches des années passées, le N+1 non

**Statut** : acceptée · 2026-12-08 · complète l'[ADR-0268](0268-telechargement-par-l-agent.md) et l'[ADR-0313](0313-fiches-d-evaluation-au-dossier.md)

## Contexte

Hors mode campagne, les écrans de l'évaluation montrent l'année en cours
(ADR-0211, ADR-0315). Dès janvier 2027, l'agent ne retrouvait plus sa fiche
de 2026. La DCH, elle, la relit au dossier de l'agent (ADR-0313).

## Décision

**L'agent relit ses fiches des années passées** sur l'accueil de son
évaluation : la section « Mes évaluations passées » donne, la plus récente
d'abord, chaque année et le jour de sa validation. Chaque fiche s'ouvre en
PDF, en aperçu dans la page, et se télécharge. C'est la version de l'agent,
sans la partie réservée à la hiérarchie ni les commentaires du N+2
(ADR-0268), avec l'identité figée à la transmission (ADR-0314). Sans fiche
passée, la section n'apparaît pas.

Seules les fiches transmises à la DCH s'y trouvent, comme au dossier de
l'agent. L'année de la campagne se lit sur ses propres écrans.

**La DCH** relit toutes les années au dossier de l'agent, partie réservée
comprise (ADR-0313). Rien ne change.

**Le N+1 ne relit pas les années passées** : sa page de l'agent et son PDF
restent sur l'année en cours, comme ceux du N+2.

**L'API** :

- `GET /v1/campagne` : l'accueil donne `mesFichesPassees`, l'année et les
  jours de la validation et de la transmission à la DCH de chaque fiche.
- `GET /v1/campagne/mon-evaluation/pdf` accepte `?annee=2026`, pour une
  année passée, et `disposition=inline`, pour l'aperçu. Sans fiche
  transmise cette année-là, la réponse est la même, qu'il y ait une fiche
  ou non : 404.

## Conséquences

- En 2027, l'agent retrouve sa fiche de 2026 sur son accueil, dans la
  plateforme comme en mode campagne.
- La relecture d'une année passée appartient à l'agent et à la DCH : le N+1
  de cette année-là ne la retrouve pas l'année suivante.
- Les blocs de l'accueil ne gardent plus de transformation une fois montés :
  une fenêtre ouverte depuis l'un d'eux, comme l'aperçu d'une fiche, couvre
  tout l'écran au lieu de rester enfermée dans son bloc.
