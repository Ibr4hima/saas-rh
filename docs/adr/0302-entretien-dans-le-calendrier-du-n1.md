# ADR-0302 : L'entretien dans le calendrier Microsoft 365 du N+1, et sur Teams

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0301](0301-entretien-fixe-par-le-n1.md)

## Contexte

Depuis l'ADR-0301, l'entretien fixé par le N+1 part en invitation par
courriel, depuis rh@apix.sn : l'agent et le N+1 l'ajoutent à leur
calendrier en un geste. L'APIX veut aussi pouvoir tenir l'entretien sur
Microsoft Teams, la réunion créée d'elle-même dans les calendriers de
l'agent et du N+1. Une invitation par courriel ne crée pas de réunion
Teams : il faut passer par Microsoft 365.

## Décision

**Avec les calendriers branchés (`CALENDRIERS=graph`), l'entretien se crée
dans le calendrier Outlook du N+1, l'agent invité**, par l'API Microsoft
Graph, juste après le geste du N+1. Le N+1 en est l'organisateur :
Exchange envoie l'invitation à l'agent depuis la boîte du N+1, comme pour
une réunion créée dans Outlook, et l'entretien est dans les deux
calendriers. La réponse de l'agent (accepter, refuser) arrive au N+1.

**Le N+1 choisit « En présentiel » ou « Sur Microsoft Teams ».** Sur Teams,
la réunion se crée avec son lien, qui s'affiche sur la carte de
l'entretien chez le N+1 et sur l'accueil de l'agent : « Rejoindre la
réunion Teams ».

**Un déplacement met la réunion à jour, une annulation l'annule** : Exchange
prévient l'agent chaque fois. Un changement de mode (Teams ou présentiel)
annule la réunion et en crée une nouvelle, car Outlook ne retire pas Teams
d'une réunion existante.

**Une seule invitation** : avec les calendriers branchés, la plateforme
n'envoie plus l'invitation par courriel de l'ADR-0301, Exchange s'en
charge.

**Si Microsoft 365 refuse ou ne répond pas**, l'entretien reste fixé et
l'invitation part par courriel, comme sans calendriers. La carte de
l'entretien le signale au N+1 : « Le calendrier Outlook n'a pas pu être
mis à jour : l'invitation est partie par courriel. », avec « sans lien
Teams » quand la réunion Teams n'a pas pu être créée. Les changements
suivants de cet entretien partent aussi par courriel, pour que
l'invitation reçue suive ; après une annulation, l'entretien fixé à
nouveau repasse par Outlook. Un entretien resté en attente (l'API arrêtée
juste après le geste) se rattrape à la veille, au bout de deux minutes.

**La remise à zéro** d'une fiche (ADR-0270, ADR-0271) annule aussi la
réunion dans Outlook.

**Sans calendriers** (`CALENDRIERS=aucun`, par défaut), rien ne change :
l'invitation part par courriel et l'entretien se tient en présentiel.

**L'API** : la migration 0156 ajoute à `entretiens` l'état de la
synchronisation (`calendrier`, `calendrier_changement`,
`calendrier_erreur`) et la réunion Outlook (`evenement_id`,
`evenement_organisateur`, `evenement_mode`, `lien_teams`). L'entretien
donne `lienTeams`, la vue du N+1 `entretienHorsOutlook`. Le jeton
Microsoft Entra (`JetonDApplication`) sert aux courriels et aux
calendriers.

## Mise en service, par le service informatique

1. Dans Microsoft Entra ID, enregistrer une application pour les
   calendriers, avec un secret client. Une application à part est le plus
   simple : la permission des courriels (Mail.Send) reste limitée à
   rh@apix.sn.
2. Lui donner la permission d'application **Calendars.ReadWrite** de
   Microsoft Graph, limitée aux boîtes du personnel : par une stratégie
   d'accès (`New-ApplicationAccessPolicy` sur un groupe du personnel, avec
   le consentement d'un administrateur dans Entra ID), ou par RBAC for
   Applications dans Exchange Online (rôle « Application
   Calendars.ReadWrite » sur une étendue du personnel, sans consentement
   dans Entra ID). Sans cette limite, l'application peut écrire dans tous
   les calendriers du tenant.
3. Dans l'environnement de l'API : `CALENDRIERS=graph`,
   `GRAPH_CALENDRIERS_CLIENT_ID` et `GRAPH_CALENDRIERS_CLIENT_SECRET`
   (`GRAPH_TENANT_ID` est déjà là pour les courriels), puis redémarrer
   l'API. Le choix « Sur Microsoft Teams » apparaît alors dans la fenêtre
   du N+1.
4. Vérifier avec un entretien d'essai : la réunion arrive dans les deux
   calendriers, avec le lien Teams.

## Conséquences

- L'invitation vient de la boîte du N+1, plus de rh@apix.sn.
- Un changement fait dans Outlook ne revient pas à la plateforme : c'est
  sur la plateforme que le N+1 déplace ou annule l'entretien. L'agent ne
  peut pas proposer un autre horaire depuis Outlook.
- L'adresse professionnelle du N+1 sur la plateforme doit être son
  identifiant Microsoft 365, et un entretien sur Teams demande une licence
  Teams au N+1. Sinon Microsoft 365 refuse, et l'invitation part par
  courriel.
- Si Microsoft 365 refuse de déplacer une réunion déjà créée, l'ancienne
  réunion reste dans les calendriers, à côté de l'invitation partie par
  courriel, qui donne le bon moment : elle se supprime à la main.
- Les tests n'appellent jamais Microsoft 365 : un faux calendrier pour le
  parcours, un faux serveur pour le client Graph.
