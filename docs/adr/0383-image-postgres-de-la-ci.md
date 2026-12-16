# ADR-0383 : CI : l'image Postgres prise sur le miroir public d'Amazon

**Statut** : acceptée · 2026-12-16

## Contexte

Avant les tests, la CI démarre une base Postgres à partir de l'image
officielle `postgres:16-alpine`, téléchargée sur Docker Hub sans
identifiant. Les machines de GitHub partagent leurs adresses IP avec
d'autres projets. Le 16 décembre 2026, de 20 h 50 à 21 h 20 (UTC)
environ, Docker Hub a refusé ce téléchargement à chaque run :
« toomanyrequests: too many failed login attempts for username or IP
address ». La CI ne se connecte jamais à Docker Hub : les échecs de
connexion venaient d'autres projets passés par la même adresse, et Docker
Hub bloquait l'adresse entière. Les runs s'arrêtaient à « Initialize
containers », avant le premier test, quel que soit le code.

## Décision

La CI prend la même image officielle sur le registre public d'Amazon :
`public.ecr.aws/docker/library/postgres:16-alpine`. Docker y publie ses
images officielles, et le téléchargement se fait sans compte ni
identifiant. C'est la seule image que télécharge la CI : Docker Hub n'y
intervient plus.

## Conséquences

- Aucun secret à gérer. Se connecter à Docker Hub aurait demandé un
  compte, un jeton d'accès et deux secrets du dépôt, et la CI serait restée
  dépendante de Docker Hub.
- Le poste de développement garde `docker-compose.yml` sur Docker Hub :
  une adresse personnelle n'est pas partagée avec d'autres projets.
- Revenir à Docker Hub ne demande que de remettre `postgres:16-alpine`
  dans `.github/workflows/ci.yml`.
