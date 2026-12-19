# ADR-0401 : Le mot de passe : dix caractères, sans le prénom, deux règles gardées au serveur

**Statut** : acceptée · 2026-12-17

## Contexte

L'écran du mot de passe cochait sept règles en direct (ADR-0392) : douze
caractères, une majuscule, une minuscule, un chiffre, un caractère spécial,
« Pas un mot de passe courant », « Différent de votre email ». La liste était
longue à lire, et deux règles disaient mal quoi changer : la première ne
nomme pas ce qui est courant, la seconde compare le mot de passe à un
identifiant que la personne ne choisit pas. Le prénom, lui, est ce que l'on
essaie d'abord, et rien ne l'écartait.

## Décision

- **Dix caractères au moins**, au lieu de douze. Les autres règles de forme
  ne changent pas.
- **« Différent de votre prénom »** prend, dans la liste affichée, la place
  de « Différent de votre email ». Aucun prénom du compte (`users.given_name`
  : « Awa Marie » en donne deux) de trois lettres au moins ne figure dans le
  mot de passe, sans tenir compte des capitales ni des accents. Les écrans la
  cochent avec les prénoms que le serveur leur donne : le lien de
  réinitialisation, le code de connexion, l'invitation (les prénoms du
  dossier) ; l'inscription prend le prénom saisi.
- **Deux règles restent au serveur, sans être listées** : les mots courants
  (ADR-0392) et l'adresse. Un mot de passe qui coche toute la liste peut donc
  encore être refusé ; le refus le dit à l'écran : « Ce mot de passe se devine
  trop facilement : choisissez-en un autre. », « Le mot de passe ne doit pas
  reprendre votre adresse email. »
- La politique reste écrite une fois, dans les contrats : l'écran affiche
  `passwordRulesFor(prenoms)` ; le serveur revalide `passwordShortfall`, puis
  les prénoms, puis l'adresse.

## Conséquences

- Les mots de passe déjà choisis restent valables : les règles ne
  s'appliquent qu'à un nouveau mot de passe.
- Un prénom de moins de trois lettres n'écarte rien, comme une adresse trop
  courte.
- Un mot de passe qui contient un prénom par hasard (« Kawa » pour Awa) est
  refusé ; la coche le montre avant l'envoi.
