# ADR-0410 : Des courriels légers, comme ceux du vote : ni image, ni police à télécharger, ni lien suivi

**Statut** : acceptée · 2026-12-17 · remplace l'ADR-0409, révise l'ADR-0186

## Contexte

Au vote du personnel, les courriels partis par Brevo vers les boîtes
Microsoft 365 de l'APIX arrivaient tard et en courrier indésirable. Deux
changements ont réglé la chose : la DSI a posé une règle de flux dans
l'Exchange de l'APIX, et les courriels ont perdu leurs images, leurs liens
et leurs pièces jointes. Aux essais du vote, les confirmations qui
portaient un lien et le logo partaient en quarantaine ; les codes, sans
lien, en courrier indésirable seulement.

- **Brevo réécrit chaque lien** pour compter les clics : le lien passe par
  son propre domaine. Pour Microsoft 365, un lien qui mène ailleurs que là
  où il le dit ressemble à de l'hameçonnage. Brevo ne coupe pas ce suivi
  pour un courriel transactionnel, sauf sur demande dans son offre
  Entreprise.
- **Une image ou une police chargée d'un site**, comme une pièce jointe,
  donne à analyser à Microsoft 365, et une image sur un domaine tout neuf
  pèse dans son score.

Les courriels de la campagne portaient tout cela : le logo et la bande du
bas en images servies par le site (ADR-0186, ADR-0409), trois polices
téléchargées du site, et un bouton vers la page de l'étape. La plateforme,
elle, ne retarde rien : un courriel part vers Brevo une demi-seconde après
le geste, sans attendre le passage suivant de la file.

## Décision

1. **Aucune image, aucune police à télécharger, aucune pièce jointe**,
   dans aucun courriel. L'en-tête écrit le nom de l'organisation en
   capitales bleues à la place du logo ; la bande bleue et orange du bas
   disparaît, à la demande de la DCH, sans rien à sa place ; le texte prend
   les polices du système (Segoe UI, Roboto, Helvetica, Arial).
   L'expéditeur ne sonde plus le logo du site.
2. **Aucun lien, sauf ceux qui portent un jeton.** Les courriels d'étape de
   la campagne et les notifications écrivent l'adresse du site en toutes
   lettres, sans « https:// » (« Rendez-vous sur la plateforme :
   app.rh-apix.com »), dans un encadré qu'un clic sélectionne en entier :
   aucun service d'envoi n'en fait un lien. Le code de connexion n'avait
   déjà ni lien ni bouton. Seuls l'invitation et le mot de passe oublié
   gardent leur bouton et leur lien à copier : leur jeton ne se recopie pas
   à la main.
3. **La règle de flux de l'Exchange de l'APIX**, posée par la DSI
   (deploiement/README.md, étape 7) : aux messages de `rh-apix.com` dont la
   DMARC passe (en-tête `Authentication-Results`), pas de filtrage
   anti-spam (SCL -1) et la boîte Prioritaire
   (`X-MS-Exchange-Organization-BypassFocusedInbox: true`). Une adresse
   imitée n'en profite pas.
4. **Le site ne sert plus d'images aux courriels** : la route
   `/courriel/logo.png`, la bande `public/courriel/bande.png` et leurs deux
   scripts sont retirés, comme l'en-tête qui ouvrait les polices du site
   aux autres domaines.

## Conséquences

- Le courriel pèse moins et ne charge rien : Microsoft 365 l'analyse sans
  attendre, et la règle de la DSI le dépose dans la boîte Prioritaire.
- Le courriel d'étape ne mène plus droit à la fiche : la personne se
  connecte, et l'accueil de la campagne montre ce qui l'attend. La cloche
  mène toujours à la page de l'étape (ADR-0373).
- Les courriels déjà reçus perdent leur logo et leur bande, que le site ne
  sert plus. Le fichier `logo-apix.courriel.png` des ressources du serveur
  ne sert plus.
- L'invitation et le mot de passe oublié gardent un lien réécrit par
  Brevo. La règle de la DSI leur fait passer le filtrage anti-spam, pas un
  verdict d'hameçonnage à haute confiance : dans ce cas, la DSI le signale
  à Microsoft (Soumissions).
- Le délai qui reste se joue entre Brevo et Microsoft 365 : le suivi des
  messages d'Exchange et les journaux de Brevo disent où. Plus rapide
  encore, l'envoi depuis la messagerie de l'APIX elle-même (Microsoft
  Graph, ADR-0015) : il demande à la DSI une application autorisée à
  envoyer depuis une boîte.
