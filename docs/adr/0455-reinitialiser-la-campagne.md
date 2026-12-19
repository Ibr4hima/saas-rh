# ADR-0455 : « Réinitialiser » : toute la campagne de l'année repart de zéro, depuis l'administration

**Statut** : acceptée · 2026-12-19 · complète les ADR [0270](0270-remise-a-zero-de-la-campagne.md) et [0271](0271-remise-a-zero-dans-l-administration.md)

## Contexte

Pour faire repartir la campagne de zéro, il y avait la commande
`pnpm campagne:reinitialiser` (ADR-0270), qui demande un terminal sur la
machine qui sert l'application, et « Remettre à zéro » (ADR-0271), une
fiche à la fois, depuis « Qui évalue qui ». L'APIX demande un bouton
« Réinitialiser » dans l'administration de la campagne : l'évaluation
recommence à zéro pour tout le monde ; le personnel, les objectifs, les
évaluateurs restent intacts. Avec une confirmation.

## Décision

**Un troisième bouton sur le bandeau de l'administration** :
« Réinitialiser », après « Importer le personnel » et « Importer les
objectifs ». De la même taille, mais en contour blanc sur le bleu, pour ne
pas passer pour le geste ordinaire de la page. Sur un téléphone, les trois
boutons s'empilent.

**Une fenêtre de confirmation**, sur le modèle de « Remettre à zéro » :

- les fiches de l'année commencées, comptées par étape (« Auto-évaluation
  transmise », « Transmise à l'agent », « Transmise à la DCH »…) ;
- ce qui sera effacé, pour tout le monde : les auto-évaluations, brouillons
  compris ; les évaluations des N+1, avec la partie réservée à la
  hiérarchie ; les validations et les commentaires des agents, ceux des
  N+2 ; les transmissions à la DCH ; l'évaluation des capacités
  managériales des directeurs, brouillons compris (ADR-0344) ; les
  notifications de la campagne ;
- ce qui reste : le personnel et l'organigramme ; les objectifs de
  l'année ; qui évalue qui, les évaluateurs et les agents hors évaluation ;
  les dates de la campagne et les comptes ; la trace de chaque fiche
  effacée, dans le journal d'audit ;
- la période d'auto-évaluation passée, un encart prévient : sans nouvelles
  dates, personne ne pourra refaire la sienne ;
- un mot à taper, « RÉINITIALISER », accents et capitales au choix :
  « Réinitialiser la campagne » reste éteint jusque-là.

Ensuite, sous le bandeau : « La campagne 2026 repart de zéro. 5 fiches
remises à zéro : chacun recommence par son auto-évaluation. », avec, la
période d'auto-évaluation passée, le rappel d'en reporter les dates.

**Côté API**, `POST /v1/campagne/administration/reinitialisation`, avec
l'année affichée (`{ "annee": 2026 }`), fait ce que fait la commande sans
`--agent`, avec les mêmes morceaux de SQL (`remise-a-zero.ts`) :

- chaque fiche commencée de l'année, dans l'organisation, repart de zéro,
  y compris celle d'un agent que la liste ne montre plus ; restent les
  objectifs, l'évaluateur choisi et le brouillon des objectifs ;
- leurs annonces quittent les cloches (ADR-0373) ; leurs courriels encore
  en file ne partent plus (ADR-0299) ;
- les réponses et les comptes de l'évaluation des capacités managériales
  de l'année s'effacent : la migration 0175 donne à l'application le droit
  de les effacer, dans son organisation seulement (la RLS de 0163).

La réponse donne la vue de l'administration d'après et le nombre de fiches
remises à zéro.

**Les refus, avant tout effacement** :

- un compte qui n'est pas d'administration : 403 ;
- une autre année que celle de la campagne, la page restée ouverte d'une
  année sur l'autre : 409 `campagne.autre_annee` ;
- un compte d'administration relié à un dossier d'agent dont la fiche est
  commencée : 403 `campagne.administration_de_soi`, comme pour toute
  régulation de sa propre évaluation (ADR-0398). Un autre compte
  d'administration peut réinitialiser ; un compte relié à un dossier
  vierge aussi ;
- une fiche qui s'écrit au même instant : l'attente d'un verrou ne dépasse
  pas 5 secondes, puis 503, à refaire.

Tout se fait dans une transaction : tout s'efface, ou rien.

**Aucune étape de la campagne ne l'interdit**, comme pour « Remettre à
zéro ». Une page restée ouverte chez un agent ne réécrit pas l'ancien
contenu : sa sauvegarde suivante est refusée (412, ADR-0395).

## Conséquences

- La réinitialisation ne se défait pas. Le journal d'audit garde, pour
  chaque fiche, ce qu'elle contenait et le compte qui l'a effacée.
- La commande reste pour un terminal, « Remettre à zéro » pour une fiche.
- Après la période d'auto-évaluation, il faut en reporter les dates pour
  que les agents la refassent.
- Le déploiement applique la migration 0175.
- Tests : six nouveaux (les refus, ce qui s'efface, ce qui reste, une
  deuxième fois sans effet), et les fichiers voisins : 138 sur 138.
- Vérifié dans le navigateur, sur la base de démonstration, avec le compte
  d'administration : les trois boutons sur une ligne sur un grand écran,
  empilés sur un téléphone de 390 px de large ; la fenêtre compte
  5 fiches commencées (1, 1 et 3 par étape) ; le bouton ne s'allume
  qu'avec le mot, avec ou sans accent ; la réinitialisation répond en
  0,12 s ; les boutons « Remettre à zéro » des lignes disparaissent. En
  base : les 5 fiches gardent leurs objectifs ; plus d'auto-évaluation, de
  transmission à la DCH, de réponse aux capacités managériales ni
  d'annonce de la campagne ; 5 traces d'audit. Chez un N+1 dont les deux
  agents étaient évalués, « Évalué » est vide et les deux agents
  reviennent dans « Auto-évaluation en cours ». La fin de l'auto-évaluation
  avancée pour l'essai, l'encart et le rappel s'affichent. Aucune erreur
  de page.
