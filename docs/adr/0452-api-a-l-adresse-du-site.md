# ADR-0452 : L'API à l'adresse du site : un passage prêt, qui attend la fin de la campagne

**Statut** : acceptée · 2026-12-19 · complète l'[ADR-0407](0407-deploiement-de-la-campagne.md) (le déploiement) et l'[ADR-0450](0450-navigation-qui-devance-le-clic.md)

## Contexte

Le site, `app.rh-apix.com`, appelle l'API à une autre adresse,
`api.rh-apix.com`. Deux choses en découlent.

- **Une seconde connexion.** À chaque visite, avant sa première lecture de
  l'API, le navigateur résout une autre adresse et ouvre une autre
  connexion chiffrée.
- **Une question préalable (CORS).** Elle précède toute requête qui n'est
  pas « simple » : un enregistrement envoyé en JSON, un envoi avec
  `If-Match`, une lecture qui porte un en-tête (la cloche, les compteurs).
  Le navigateur demande d'abord à l'API, par une requête `OPTIONS`, s'il
  peut envoyer. La réponse se garde deux heures (ADR-0450), mais adresse
  par adresse : le premier enregistrement de chaque fiche en pose une.

Servir l'API à l'adresse du site efface les deux. Mais la campagne est en
cours jusqu'au 30 décembre, et la version en ligne se met à jour depuis
cette branche : le passage doit être prêt, et sans effet tant qu'on ne le
décide pas. Ce qui dépend de l'adresse de l'API a été recensé :

- Le site écrit les adresses de l'API à partir de `NEXT_PUBLIC_API_URL`,
  suivie de `/v1`. Sa politique du contenu en lit l'origine. Il n'a aucune
  page sous `/v1`, et n'appelle l'API que depuis le navigateur.
- Les cookies de la session portent le préfixe `__Host-` : ils
  appartiennent à l'adresse qui les pose.
- Le contrôle d'origine de l'API (ADR-0023) accepte une requête du site
  lui-même : son origine est `PUBLIC_WEB_URL`.
- Les fichiers servis par l'API portent leur propre politique du contenu
  (`default-src 'none'`), avec `nosniff` ; les pièces des candidats, en
  plus, `sandbox`. Servis à l'adresse du site, ils n'y exécutent rien.
- L'annonce des liens (ADR-0450) aurait pris un lien vers un fichier de
  l'API pour une page du site, et l'aurait demandé au survol.

## Décision

**Caddy sert aussi l'API à l'adresse du site, sous `/v1`.** Personne n'y
passe tant que le site appelle `api.rh-apix.com`, qui reste servie : pour
un onglet resté ouvert sur l'ancienne version, et pour revenir en arrière.
Le Caddyfile ne s'installe qu'avec `sudo saas-rh-publier`, qui vérifie
désormais que l'API répond à cette adresse.

**Le passage est un réglage**, après la campagne :
`NEXT_PUBLIC_API_URL=https://app.rh-apix.com`, puis une nouvelle version.
Le code du site est le même dans les deux cas. La marche à suivre et le
retour en arrière sont dans la notice du déploiement, « L'API à l'adresse
du site ».

**La mise à jour refuse de compiler un site qui appellerait l'API à sa
propre adresse si Caddy ne l'y sert pas encore.** Sinon, la nouvelle
version n'aurait plus ses données, et la vérification d'après la bascule,
faite sur le serveur même, ne le verrait pas. La mise à jour s'arrête avant
la compilation, et rien ne change en ligne.

**Un lien vers l'API ne s'annonce pas**, même à l'adresse du site. Et
l'adresse de l'API se lit sans barre finale, puisqu'elle se tape à la main.

## Conséquences

- Rien ne change en production avant le passage : le nouveau chemin n'est
  appelé par personne, et la garde de la mise à jour ne s'éveille que si
  les deux adresses n'en font qu'une.
- Essai de bout en bout sur le Caddyfile de production, ramené à deux
  ports locaux. Sept passages : connexion, accueil, fiche d'un agent,
  déconnexion. Toutes les lectures vont à l'adresse du site, sans refus de
  la politique du contenu ni erreur de page. Un lien vers l'API, survolé,
  n'est pas demandé ; celui d'une page l'est.
- Plus de question préalable : deux par connexion avec deux adresses
  (l'identifiant envoyé, la cloche), aucune avec une seule.
- Mesuré avec un aller-retour de 100 ms entre le navigateur et Caddy,
  médiane de sept passages, en millisecondes :

  | Requête                                        | Deux adresses | Une seule |
  | ---------------------------------------------- | ------------- | --------- |
  | L'identifiant à la connexion (envoi en JSON)   | 247           | 136       |
  | La cloche (lecture avec un en-tête)            | 220           | 117       |
  | La déconnexion (requête simple, pour comparer) | 115           | 115       |

  De bout en bout, de la connexion à l'accueil : 672 et 690 ms sur deux
  séries avec deux adresses, 631 ms avec une seule, des écarts qui se
  recouvrent. Ouvrir une fiche ne demande qu'une lecture simple : rien n'y
  change (463 et 331 ms, contre 308).

- Ce banc ne compte pas l'ouverture de la seconde connexion : en
  production, elle précède la première lecture de l'API de chaque visite,
  et disparaît aussi avec le passage.
- La garde, essayée sur quatre réglages. Les deux adresses d'aujourd'hui,
  ou pas de réglage : la mise à jour continue sans rien demander. La même
  adresse, l'API servie (casse, barre finale et guillemets compris) : elle
  continue. La même adresse sans l'API : arrêt avant la compilation, après
  90 secondes d'attente.
- Après le passage, chacun se reconnecte une fois : la session appartenait
  à `api.rh-apix.com`.
