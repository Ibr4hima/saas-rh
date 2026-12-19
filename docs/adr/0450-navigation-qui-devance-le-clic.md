# ADR-0450 : Une navigation qui devance le clic : la page et ses données partent dès le geste

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0280](0280-saisie-sans-perte.md) sur la lecture de l'ouverture, complète l'[ADR-0396](0396-fluidite.md)

## Contexte

La navigation manquait de fluidité : un temps mort après chaque clic, plus
long encore à la connexion. Les mesures ont été faites sur un appareil
moyen simulé : processeur ralenti quatre fois, 150 ms de latence, 8 Mbit/s
en réception et 3 en envoi. Le compte est celui d'un N+1 de la base de
démonstration.

- **Connexion, puis accueil : 1,7 s.** Après le clic, le navigateur passait
  par `/`, qui renvoyait à l'accueil. Le code de l'accueil, puis ses
  données, ne partaient qu'à l'arrivée.
- **Accueil, puis fiche d'un agent : 0,84 s la première fois, 0,45 s les
  suivantes.** Le code de la page ne se chargeait qu'au clic, puis ses
  données après lui. Une page déjà vue redemandait sa structure au serveur
  à chaque ouverture.
- **Une question préalable de plus** avant la plupart des enregistrements :
  le navigateur demande à l'API, par une requête `OPTIONS`, s'il peut
  envoyer. La réponse ne se gardait que dix minutes.
- **Les réponses de l'API voyageaient sans compression**, le suivi et la
  synthèse de la DCH compris.
- **L'écran de connexion se redessinait en entier** sur un appareil lent,
  environ une fois sur trois (erreur React n° 418). React jetait la page
  reçue du serveur pour la refaire, et le champ de l'adresse perdait le
  curseur. La cause
  remonte à bien avant cette ADR : le même défaut a été mesuré sur la
  version précédente, 4 chargements sur 16. Le script du thème, écrit dans
  le `<head>`, était importé d'un module `'use client'`. Il voyageait donc
  comme une référence à charger, et le `<head>` attendait ce chargement.
  Or React 19.2, quand il reprend un `<head>` qui a attendu, repart du
  mauvais endroit dans le `<body>` : il n'y trouve plus le `<main>` et
  abandonne l'hydratation.
- **Ce qui était tapé avant que la page ne soit prête s'effaçait**, erreur
  ou non. Sur un appareil lent, la page paraît, son champ déjà actif, une
  seconde ou plus avant que React ne la prenne en main. React laisse alors
  au champ ce qui y a été tapé, puis le remplace au rendu suivant par la
  valeur de son état, vide.

## Décision

**La page part avant le clic.** Une page est préparée, son code et sa
structure, dès qu'un lien est survolé 80 ms, pressé (avant même que le
bouton ne remonte) ou atteint au clavier ; ses données sont lues dans le
même geste. Les liens principaux se préparent dès qu'ils
paraissent à l'écran : les cartes des agents, les boutons de la fiche, de
la barre et de la période, la tuile de la charte, « Voir la fiche ». Les
longues listes de la synthèse ne le font pas : un classement de cent
personnes ne doit pas charger cent pages.

**La connexion mène tout droit à la page du compte**, sans passer par `/`.
Cette page se charge pendant la saisie, dès que l'écran sait si la
campagne est ouverte. Au clic, ses données se lisent pendant qu'elle
s'affiche.

**Une lecture partie au geste compte pour la lecture de l'ouverture, une
fois.** La règle de l'ADR-0280 tient : une page où l'on saisit ne s'ouvre
jamais sur une copie d'une visite précédente. La lecture partie au
survol, à la pression ou au clavier vaut celle de l'ouverture si elle a
moins de dix secondes et n'a pas été invalidée. Elle ne sert qu'une fois :
la page rouverte relit le serveur. Chaque page et sa lecture anticipée
partagent une seule définition (`lib/campagne.ts`) : même clé, même
requête.

**Une page déjà ouverte se rouvre pendant trente secondes sans redemander
sa structure au serveur.** Cette structure ne porte aucune donnée de la
personne : les pages lisent les leurs auprès de l'API à leur ouverture.

**L'API garde la réponse à la question préalable deux heures**, le
plafond de Chrome, au lieu de dix minutes. Le contrôle de l'origine juge
toujours chaque requête.

**Les réponses d'un kilo-octet et plus partent compressées**, en brotli,
ou en gzip à défaut. Les PDF, les classeurs et les archives, déjà
compressés, partent tels quels, et l'archive des fiches garde son débit.
La taille d'une réponse compressée ne trahit rien (attaque BREACH) : la
session ne part qu'avec un cookie SameSite strict, et l'origine de chaque
requête est contrôlée.

**Rien du `<head>` ne vient d'un module `'use client'`.** Le script du
thème vit dans `components/amorcage.ts`, un module ordinaire, comme celui
du clavier : il arrive dans la page comme un texte, et l'hydratation ne
l'attend plus.

**Ce qui a été tapé avant que la page ne soit prête est repris.** À la
connexion (l'adresse, le mot de passe) et à la demande d'un code (le nom,
l'adresse), chaque champ est relu au montage. Sa valeur passe dans l'état,
corrigée comme une frappe : l'adresse réduite à sa partie locale, le nom
en capitales.

## Conséquences

- Mesuré dans les mêmes conditions. Avant : version précédente. Après
  geste humain : saisie, ou survol d'un quart de seconde avant le clic.
  Après clic immédiat : clic d'un robot, sans survol.

  | Geste                          | Avant    | Après geste humain | Après clic immédiat |
  | ------------------------------ | -------- | ------------------ | ------------------- |
  | Connexion, puis accueil        | 1 683 ms | 478 ms             | 983 ms              |
  | Accueil, puis fiche d'un agent | 837 ms   | 193 ms             | 408 ms              |
  | La même fiche, rouverte        | 449 ms   | 180 ms             | 164 ms              |
  | Retour à l'accueil             | 85 ms    | 64 ms              | 76 ms               |
  | Onglet « À évaluer »           | 127 ms   | 86 ms              | 106 ms              |

- Sa propre fiche depuis l'accueil : de 450 ms à 230 ms. Sur un téléphone
  simulé, au toucher : connexion, puis accueil, en 0,65 s ; une carte,
  puis la fiche, en 0,35 s. À la DCH : le suivi en 0,21 s, une fiche
  transmise en 0,25 s, le bilan en 0,32 s, la synthèse en 0,24 s.
- Sur la base de démonstration, le suivi de la DCH passe de 4,7 ko à
  0,9 ko, et la synthèse de 4,2 ko à 0,9 ko. Avec les fiches de toute
  l'entreprise, le gain grandit.
- La règle de l'ADR-0280, vérifiée en modifiant la fiche au serveur entre
  deux visites :
  - fiche rouverte : le squelette, puis la nouvelle version, jamais
    l'ancienne ;
  - clic onze secondes après le survol : la fiche est relue ;
  - survol, puis clic : la nouvelle version en 61 ms.
- L'écran de connexion ne se redessine plus :
  - 0 chargement sur 24 en erreur, et 0 sur 10 avec une saisie immédiate,
    contre 4 à 6 sur 16 avant ;
  - le champ de l'adresse garde le curseur ;
  - les pages de la DCH, chargées en entier : 0 sur 20.
- Une adresse et un mot de passe tapés pendant le chargement, sur un
  appareil lent, sont toujours là quatre secondes après. Avant, les deux
  champs se vidaient.
- 2 089 tests de l'API passent, dont 6 nouveaux pour la compression. La
  mise à jour installe une nouvelle dépendance de l'API, `compression`.
- Restent possibles :
  - servir l'API sur l'origine du site, ce qui supprime toute question
    préalable. Il faut alors changer Caddy, les variables et le cookie, et
    chacun se reconnecte une fois ;
  - alléger le code chargé à la connexion. Les contrats et zod y pèsent
    environ 66 ko compressés.
