# ADR-0404 : Les copies du navigateur sont chiffrées pour leur compte

**Statut** : acceptée · 2026-12-17

## Contexte

Chaque frappe d'une saisie de la campagne garde une copie dans le navigateur
(ADR-0280) : si le réseau tombe ou si la page se ferme avant l'envoi, rien
n'est perdu. Ces copies ne restent pas plus que nécessaire (ADR-0291) :
trente jours au plus, effacées à la déconnexion, celles des autres comptes
effacées à la connexion.

Elles restaient pourtant en clair. Le texte pas encore envoyé (un vécu de
l'année, un bilan du N+1, une partie réservée) se lisait dans le stockage
du navigateur, et dans les fichiers du profil sur le disque : sur un poste
partagé après une session fermée sans déconnexion, sur un ordinateur perdu,
dans une sauvegarde du profil.

## Décision

- **Une clé propre au compte**, calculée par le serveur : HKDF-SHA256 à
  partir de la clé de chiffrement des données (`DATA_ENCRYPTION_KEY`), avec
  `teranga:copies-du-navigateur:v1:<organisation>:<utilisateur>`. Le
  serveur ne garde rien de plus : la même clé se recalcule à chaque demande.
- **Rendue à la session du compte seule** : `GET /v1/auth/cle-des-copies`,
  derrière la garde de session, jamais mise en cache (`no-store`). La route
  vit sous `auth/`, ouvert en campagne (ADR-0211), et reste fermée à une
  session qui doit encore présenter sa clé d'accès (ADR-0399). La réponse
  nomme son compte : si un autre compte s'est connecté entre-temps dans ce
  navigateur, la page ne prend pas sa clé pour celle de la saisie.
- **En mémoire seulement** : le navigateur l'importe non extractible et ne
  l'écrit jamais. Elle est demandée une fois par page, dès l'ouverture de la
  saisie : si le réseau tombe ensuite, les frappes ont encore leur copie.
  La déconnexion l'oublie.
- **Chaque copie est chiffrée** en AES-GCM, avec un vecteur tiré au hasard à
  chaque écriture, et liée à sa place (le compte et la page) : déplacée
  ailleurs, elle ne se déchiffre plus. Seul le moment de la dernière frappe
  reste en clair, pour la purge des trente jours.
- **Les écritures se suivent dans l'ordre** : une copie qui finit de se
  chiffrer en retard n'écrase pas la suivante, ni ne revient après un
  effacement.
- **Une copie d'avant, en clair, s'efface** à l'ouverture d'une saisie, sans
  être reprise. Une telle copie n'existe que si le dernier enregistrement
  avait échoué avant la fermeture de la page ; le texte gardé par le serveur
  fait foi.
- Sans clé (réseau coupé à l'ouverture, session finie), la saisie continue
  sans copie : l'enregistrement au serveur et ses relances restent ceux de
  l'ADR-0280.

## Ce que cela couvre, et ce que cela ne couvre pas

- Couvert : la lecture du stockage du navigateur ou des fichiers du profil
  sans une session ouverte de ce compte. Une copie ne se lit qu'avec la clé
  de son compte, que le serveur ne rend qu'à sa session.
- Non couvert : qui se sert de la session ouverte elle-même (la page montre
  de toute façon le texte), ni un code étranger exécuté dans la page. Ces cas
  relèvent de la session (ADR-0400) et des protections de la page.
- Une rotation de `DATA_ENCRYPTION_KEY` rend les copies d'avant illisibles :
  elles s'effacent, et le texte du serveur fait foi.
- Hors champ : les préférences de l'interface (thème, onglet choisi) et les
  cases cochées du questionnaire de l'Academy, fermée en campagne. Ce ne
  sont pas des textes écrits.

## Conséquences

- Le texte pas encore envoyé ne se lit plus dans le navigateur sans une
  session de son compte.
- Une requête de plus par page de saisie ouverte : la session se vérifie,
  la clé se calcule, rien ne s'écrit en base.
- La copie s'écrit quelques millisecondes après la frappe, le temps du
  chiffrement : une page tuée à cet instant perd la copie de la toute
  dernière frappe, pas celle des précédentes ; l'envoi à la fermeture de la
  page reste tenté.
