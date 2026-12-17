# ADR-0396 : Une plateforme plus légère : moins de code, rien qui saute, rien qui attend

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de fluidité a mesuré, sur un téléphone moyen et un réseau lent
simulés :

- **Trop de code au premier chargement** : 320 kB compressés pour l'accueil
  de la campagne, 290 kB pour la connexion. Les contrats partagés arrivaient
  en entier, compilés en CommonJS (ce qui ne s'élague pas), et zod avec ses
  quelque soixante-dix langues, dont le site n'emploie que le français.
- **Des pages qui sautent** quand leurs données arrivent : 0,39 sur
  l'administration (les dates et la liste poussées vers le bas), 0,14 sur le
  suivi (la rangée des repères qui apparaît), 0,15 sur la connexion (le lien
  de la clé d'accès, puis la ligne de la signature). Au-delà de 0,1, la page
  est jugée instable.
- **Des attentes sans raison** : trois essais avant d'afficher un refus qui
  ne changera pas ; aucune limite de temps à une requête restée sans
  réponse ; `/me` relu juste après la connexion qui vient de le rendre ; la
  coque de la campagne qui relisait l'accueil sur chaque page pour deux
  informations que la session porte déjà ; rien à l'écran entre le clic et
  la page suivante.
- **Un enregistrement automatique bavard** : une requête toutes les
  0,8 seconde de pause, chacune relisant la fiche entière.

## Décision

**Le code du navigateur ne garde que ce qu'il emploie.** La compilation de
production lit les contrats à leur source, qu'elle compile et élague ; seuls
leur point d'entrée et les messages de zod sont déclarés à effet de bord.
Les messages ne chargent que la langue française de zod. L'API garde la
compilation CommonJS ; le serveur de développement aussi.

**Rien ne saute** : la place de ce qui arrive est gardée dès le premier
rendu. Les repères des bandeaux attendent à leur hauteur ; l'administration
montre un seul bloc tant que sa vue manque ; le lien de la clé d'accès est
toujours là, invisible tant que le navigateur n'a pas été sondé ; la ligne
de la signature garde la mesure de celle de la campagne ; le sous-titre du
suivi porte l'année dès la session.

**Rien n'attend sans raison** :

- une requête se relance deux fois au plus, et seulement si l'échec peut
  passer (réseau, serveur, attente) ; un refus s'affiche aussitôt ;
- une requête a trente secondes (deux minutes pour un fichier envoyé), puis
  échoue comme un réseau coupé, et la page propose de réessayer ;
- la connexion remplit `/me` avec le compte qu'elle vient de rendre ;
- la coque lit l'année et le bouton du suivi sur la session ;
- une silhouette de la page s'affiche dès le clic, le temps qu'elle arrive.

**L'enregistrement automatique attend une vraie pause** : 1,5 seconde après
la dernière frappe, 8 secondes au plus pendant une frappe continue. La copie
gardée dans le navigateur, elle, prend toujours chaque frappe (ADR-0280).

## Conséquences

- Premier chargement : l'accueil de la campagne passe de 320 à 241 kB
  compressés, l'auto-évaluation de 316 à 237 kB, la connexion de 290 à
  211 kB.
- Sauts de mise en page : l'administration et le suivi passent à 0, la
  connexion à 0,001.
- Deux fois moins d'enregistrements pendant la frappe.
- La compression des réponses de l'API revient au mandataire inverse de la
  production (gzip ou brotli), comme le reste du trafic.
