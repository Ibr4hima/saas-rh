# ADR-0432 : La déconnexion sans attente : l'écran de connexion préparé dès le menu

**Statut** : acceptée · 2026-12-18 · complète les ADR [0291](0291-client-web-saisies-et-session.md) et [0394](0394-saisies-sans-perte.md)

## Contexte

« Se déconnecter » faisait attendre quelques secondes. Après le clic, la
page enregistre ce qui attend (ADR-0291, ADR-0394), ferme la session à
l'API, puis seulement demande l'écran de connexion au serveur. Chaque page
y est rendue à la demande, avec son propre jeton de sécurité (ADR-0023) :
l'écran arrivait après un aller-retour de plus, et son script après lui.
Mesuré ici avant ce changement : 0,3 s sur un réseau local, 0,6 s sur un
réseau ralenti (150 ms d'aller-retour, 1,6 Mb/s) ; les cinq secondes
signalées n'ont pas été reproduites.

## Décision

**Le menu du compte ouvert, l'écran de connexion se prépare** : le
navigateur le demande pendant que la personne va vers « Se déconnecter »,
celui des agents ou celui de l'administration, selon le compte. Après le
clic, il ne reste que l'enregistrement de ce qui attend, immédiat quand rien
n'attend, et la fermeture de la session à l'API ; l'écran préparé s'affiche
sans retourner au serveur.

L'ordre ne change pas : la session se ferme avant de quitter la page, et un
refus se dit toujours dans le menu.

## Conséquences

- Du clic à l'écran de connexion : 0,06 s sur le réseau local, 0,42 s sur
  le réseau ralenti, depuis une fiche en cours de saisie comme depuis le
  suivi : un seul aller-retour, celui de la fermeture de la session.
- Ouvrir le menu coûte une requête, que le navigateur garde quelques
  minutes.
- Une saisie qui ne part pas retient la déconnexion cinq secondes au plus,
  puis le menu le dit (ADR-0394) : c'est la seule attente qui reste.
