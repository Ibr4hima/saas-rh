# ADR-0319 : La DCH relit les années passées d'un agent depuis le suivi

**Statut** : acceptée · 2026-12-13 · complète l'[ADR-0313](0313-fiches-d-evaluation-au-dossier.md) et l'[ADR-0317](0317-fiches-des-annees-passees.md)

## Contexte

La DCH relit les fiches des années passées au dossier de l'agent
(ADR-0313, ADR-0317). En mode campagne, ce dossier n'est pas là : la DCH
n'a que le suivi des évaluations, et la page de l'agent ne montrait que
l'année de la campagne. La ligne d'un agent ne s'ouvrait qu'une fois sa
fiche de l'année transmise.

## Décision

**Dans le suivi, la ligne d'un agent s'ouvre dès qu'une de ses fiches est
transmise à la DCH**, celle de l'année ou d'une année passée. Les colonnes
ne changent pas : l'auto-évaluation et l'évaluation restent celles de
l'année. Sa propre ligne ne s'ouvre toujours pas, sauf pour la personne
qui dirige la DCH (ADR-0289, ADR-0311).

**La page de l'agent propose ses années transmises**, la plus récente
d'abord, en onglets : « 2026 », « 2025 »… Chaque année se lit en entier,
partie réservée et commentaires du N+2 compris, avec l'identité figée à sa
transmission (ADR-0314), et son PDF complet se télécharge. L'année choisie
se garde dans l'adresse (`?annee=2025`) ; la plus récente s'en passe. Sur
la fiche d'une année passée, le jour de chaque étape porte son année :
« Transmise le 20 nov. 2025 ».

Les onglets n'apparaissent que si l'agent a une fiche transmise d'une autre
année que celle de la campagne. En mode campagne, les onglets se placent à
droite du retour vers le suivi ; dans la plateforme, dans l'en-tête de
l'écran, et dans la page sur un écran étroit.

**L'API** ne gagne pas de route : la page lit les années dans
`GET /v1/campagne/dossiers/:id`, puis la fiche et son PDF avec `?annee=`
(ADR-0313).

## Conséquences

- Dès 2027, la DCH relit en mode campagne la fiche 2026 d'un agent, avant
  même que sa fiche 2027 soit transmise.
- Un agent qui n'est plus à évaluer cette année ne figure pas au suivi :
  ses fiches passées se relisent à son dossier, dans la plateforme.
