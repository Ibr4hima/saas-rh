# ADR-0451 : Le logo, l'année et l'en-tête de la campagne paraissent avec la page

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0449](0449-session-refusee-sans-page-blanche.md) sur ce que montre une page de la campagne avant la session, complète l'[ADR-0450](0450-navigation-qui-devance-le-clic.md)

## Contexte

Sur les écrans de connexion et d'inscription, la ligne « Plateforme
d'évaluation annuelle · Année 2026 » paraissait après la page, parfois
des secondes après. Dans la plateforme, le logo arrivait en retard. Les
mesures ont été faites comme pour l'ADR-0450 : processeur ralenti quatre
fois, 150 ms de latence, 8 Mbit/s en réception et 3 en envoi, un compte
de N+1 de la base de démonstration.

- **L'année se demandait à l'API.** Les écrans d'avant le compte lisaient
  `/auth/campagne` une fois leur code chargé : la demande partait vers
  1,3 s. En production, cette lecture ouvre en plus une connexion vers
  `api.rh-apix.com`. Jusqu'à la réponse, la place de la ligne restait vide.
  Or l'API ne fait que relire le réglage `CAMPAGNE_D_EVALUATION`, dans le
  fichier que la compilation du site charge déjà.
- **L'onglet changeait de nom** à cette même réponse : « SGRH · APIX S.A »,
  puis « Évaluation annuelle · APIX S.A ».
- **En campagne, une page de l'évaluation restait blanche jusqu'à `/me`.**
  Son mode se lisait avec la session (ADR-0449). L'en-tête paraissait
  ensuite, et le logo n'était demandé qu'à ce moment-là. Les données de la
  page attendaient elles aussi `/me`, puis faisaient leur propre
  aller-retour.
- **Le logo se redemandait à chaque chargement.** Son adresse porte la date
  de son fichier, mais le site disait `max-age=0` : le navigateur demandait
  au serveur si le logo avait changé avant de l'afficher.
- Sur un appareil lent, l'écran de connexion se redessinait en entier
  environ une fois sur trois, ce qui pouvait faire reparaître le logo et
  les textes. L'ADR-0450 l'a corrigé, dans la version qui n'est pas encore
  en ligne.

## Décision

**L'année de la campagne est inscrite dans la compilation du site**, comme
`NEXT_PUBLIC_API_URL`. Les écrans d'avant le compte portent leur ligne dès
la page reçue, et l'onglet son nom. L'API confirme l'année une fois. Si le
réglage a changé sans nouvelle version, sa réponse l'emporte : la ligne et
l'onglet se corrigent. Changer `CAMPAGNE_D_EVALUATION` demande donc une
nouvelle version (`sudo saas-rh-mettre-a-jour`), comme le dit la notice du
déploiement.

**La coque de la campagne paraît avec la page.** Tant que la session n'est
pas lue, le mode est celui de la compilation : le logo, le titre et le
squelette de la page arrivent du serveur. La session lue a le dernier mot.
Une session refusée garde la coque jusqu'à l'écran de connexion, et non
plus le fond seul : c'est l'habillage de la campagne, pas celui de la
plateforme.

**Les données de la page partent avec la session.** Une page ouverte
d'emblée, par le lien d'un courriel ou un rechargement, lit ses données en
même temps que `/me`, et non après. C'est la lecture de son ouverture
(ADR-0280) : elle ne sert qu'à cette visite.

**Une session refusée ne se redemande pas.** Ouverte sans session, une page
voit ses données refusées après `/me` : ce second refus relançait `/me`,
alors que l'écran de connexion était déjà en route.

**Le logo se garde un an dans le navigateur**, puisque son adresse change
avec lui. Une adresse sans date garde l'ancienne règle. Le logo est aussi
demandé en priorité haute, avant les autres images.

## Conséquences

- Mesuré dans les mêmes conditions, médiane de cinq chargements, en
  millisecondes depuis le début de la navigation :

  | Moment                                   | Avant               | Après              |
  | ---------------------------------------- | ------------------- | ------------------ |
  | Connexion, 1er chargement : l'année      | 1 431               | 611, avec le logo  |
  | Connexion, rechargement : l'année        | 782                 | 575, avec le logo  |
  | Connexion, rechargement : le logo        | redemandé, 150 ms   | pris dans le cache |
  | Accueil rechargé : premier contenu       | 624, vide jusque-là | 360                |
  | Accueil rechargé : l'en-tête et son logo | 736                 | 342                |
  | Accueil rechargé : le contenu            | 784                 | 643                |

- Chaque lecture part une fois : de la connexion à l'accueil, pour trois
  comptes ; à l'ouverture d'une fiche ou du suivi de la DCH par leur
  adresse.
- Sans session, l'accueil, la liste de l'équipe ou le suivi mènent à la
  connexion, qui garde leur adresse, après une seule lecture de `/me`. Une session échue au
  serveur, ou fermée dans un autre onglet, y mène aussi, sans seconde
  lecture.
- Aucune erreur d'hydratation sur 40 chargements complets sur appareil
  lent : 8 de la connexion, 16 de l'accueil, 8 d'une fiche, 8 du suivi.
- L'API hors campagne, le site compilé pour 2026 : l'écran de connexion
  s'ouvre sur l'année, puis passe à « Système de Gestion des Ressources
  Humaines » à la réponse de l'API, et l'onglet à « SGRH · APIX S.A ».
- Le parcours de l'ADR-0450 ne bouge pas au-delà du bruit de la mesure.
  Connexion, puis accueil : de 460 à 594 ms avant, de 511 à 675 ms après,
  sur trois et six passages. Première fiche : de 229 à 414 ms avant, de 184
  à 375 ms après.
- La compilation de production lit déjà le fichier des réglages : la
  prochaine mise à jour n'a rien de plus à faire.
