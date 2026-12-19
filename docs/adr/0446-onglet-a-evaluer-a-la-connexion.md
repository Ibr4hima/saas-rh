# ADR-0446 : À chaque connexion, « À évaluer » s'ouvre sur l'onglet qui demande un geste

**Statut** : acceptée · 2026-12-19 · révise les ADR [0388](0388-a-evaluer-et-ses-onglets.md) et [0418](0418-onglets-a-evaluer-et-a-valider.md) pour l'onglet gardé

## Contexte

Sur l'accueil de la campagne, « À évaluer » range l'équipe du N+1 en
onglets : « Auto-évaluation en cours », « À évaluer » et « Évalué »
(ADR-0388, ADR-0418). Sans onglet gardé, la page ouvre « À évaluer » s'il a
des agents, sinon le premier onglet qui en a (ADR-0418).

L'onglet choisi se garde le temps de la session du navigateur, pour
retrouver, au retour de la page d'un agent, l'onglet d'où l'on venait
(ADR-0388). Mais cette mémoire appartenait à l'onglet du navigateur, pas à
la connexion : elle survivait à la déconnexion, à une nouvelle connexion,
et même à un autre compte. Une fois la connexion établie, un N+1 retrouvait
l'onglet choisi avant, vide ou non : « À évaluer » ouvert et « Aucun agent
à évaluer pour l'instant. », quand trente auto-évaluations restaient en
cours. Un rechargement rouvrait de même un onglet vidé entre-temps.

L'APIX demande que l'onglet suive l'équipe : personne à évaluer,
« Auto-évaluation en cours » ; au moins un agent à évaluer, « À évaluer » ;
plus personne à évaluer ni en auto-évaluation, « Évalué ».

## Décision

**À l'arrivée, l'onglet qui demande un geste** :

- « À évaluer » dès qu'un agent y est ;
- sinon « Auto-évaluation en cours », s'il en reste une ;
- sinon « Évalué ».

C'est la règle de l'ADR-0418, dans l'ordre des onglets ; ce qui change,
c'est quand elle s'applique.

**La mémoire s'oublie à chaque connexion.** Les choix d'affichage que
l'onglet du navigateur garde pour la session s'effacent quand une session
s'ouvre (connexion, invitation acceptée, mot de passe choisi), quand elle se
ferme, ici ou dans un autre onglet, et quand /me répond un autre compte que
celui de l'onglet. Ils ont leurs clés à part, qui commencent toutes par
`teranga.session.`, et s'effacent ensemble. L'onglet de « À évaluer » est
le premier d'entre eux.

**L'onglet gardé ne revient que s'il a des cartes.** Au retour de la page
d'un agent, ou après un rechargement, on retrouve l'onglet d'où l'on venait
(ADR-0388), tant qu'il montre encore au moins une carte. Vide, il laisse la
place à la règle. Un onglet vide s'ouvre toujours d'un clic ; il ne se
rouvre plus de lui-même.

## Conséquences

- Un N+1 arrive sur ce qui l'attend, quel que soit l'onglet choisi avant
  dans le même onglet du navigateur, sous son compte ou sous un autre.
- Vérifié dans le navigateur, sur la base de démonstration :
  - connexion d'un N+1 qui a un agent à évaluer et un évalué :
    « À évaluer » ;
  - la page d'un évalué ouverte depuis « Évalué », puis le retour :
    « Évalué », et de même après un rechargement ;
  - après la déconnexion, plus rien de gardé, ni dans cet onglet du
    navigateur ni dans un autre ouvert sur la même session ;
  - connexion d'un autre N+1, dans le même onglet du navigateur, avec une
    auto-évaluation en cours et personne à évaluer : « Auto-évaluation en
    cours », le cas signalé ;
  - « À évaluer », vide, choisi puis la page rechargée : « Auto-évaluation
    en cours » ;
  - une équipe entièrement évaluée, « À évaluer » gardé : « Évalué ».
- L'ancienne clé, `campagne.a-evaluer.onglet`, n'est plus lue : après la
  mise à jour, chaque personne repart de la règle.
- Le libellé « Évalué » ne change pas.
- Ni l'API ni la base ne changent.
