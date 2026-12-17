# ADR-0419 : « Télécharger les fiches », l'archive des fiches transmises à la DCH

**Statut** : acceptée · 2026-12-17 · complète l'[ADR-0221](0221-transmission-a-la-dch.md) d'un téléchargement de toutes les fiches

## Contexte

La DCH lit chaque fiche transmise depuis le suivi des évaluations, et en
télécharge le PDF complet une à une (ADR-0279, ADR-0313). En fin de
campagne, elle verse toutes les fiches aux dossiers du personnel : deux
cents fiches, une par une, prennent une matinée. Elle demande un seul
téléchargement, bien rangé : un dossier « Évaluation annuelle 2026 », un
dossier par direction et par projet rattaché à la Direction générale (DFC,
DCG, PDT/SL…), et dans chacun les fiches nommées
« matricule-prenom-nom », par exemple `1234-jean-marc-dupont.pdf`.

## Décision

**Le bouton.** « Télécharger les fiches », blanc, à droite du bandeau bleu
du suivi des évaluations, comme « Télécharger » sur celui de la synthèse
(ADR-0386). Il enregistre `Évaluation annuelle 2026.zip`. Pendant la
préparation, le bouton tourne et une ligne dit l'attente sous lui :
« Préparation des 32 fiches, quelques secondes… », ou « une à deux
minutes » au-delà de quarante fiches. Sans fiche transmise, il est grisé.

**L'archive.** Les fiches de l'année de la campagne transmises à la DCH,
chacune dans sa version complète, celle du téléchargement d'une fiche par
la DCH, partie réservée et commentaires du N+2 compris.

- À la racine, le dossier « Évaluation annuelle 2026 ». Ouvrir le zip,
  sous Windows comme sur Mac, montre ce dossier, puis les directions.
- Dedans, un dossier par direction, à son sigle, sinon à son nom ; pour
  l'agent d'un projet rattaché à la Direction générale, le dossier du
  projet, à son sigle, sinon à son nom. Le projet d'une autre direction
  se range dans cette direction. Un agent rattaché à aucune direction va
  dans « Sans direction ».
- La direction et le projet sont ceux de l'identité figée à la
  transmission (ADR-0314) : une unité renommée ou supprimée depuis ne
  déplace pas la fiche.
- « / » et les autres signes qu'un dossier Windows refuse deviennent
  « - » ou une espace : PDT/SL se range dans `PDT-SL`.
- Chaque fiche : `matricule-prenom-nom.pdf`, en minuscules, sans accents,
  les mots liés par des tirets. Deux homonymes d'un même dossier prennent
  `-2`, `-3`.
- Des noms en UTF-8, signalés comme tels dans le zip, que Windows, macOS et
  Linux lisent avec leurs accents.

**Les droits.** Ceux de la lecture d'une fiche par la DCH : qui tient le
tableau de bord. Le compte d'administration ne l'a pas (ADR-0398). Sa
propre fiche n'est pas dans l'archive, comme au suivi (ADR-0289), sauf
pour la personne qui dirige la DCH (ADR-0311).

**La fabrication.** La route `GET /campagne/dch/archive` lit d'abord toutes
les fiches en une transaction, puis dessine les PDF un à un, hors de la
base, et les envoie au fil de l'eau : le téléchargement commence aussitôt,
et l'archive n'avance pas plus vite que le réseau du demandeur. Un PDF se
dessine d'un seul tenant, deux cents millisecondes environ ; entre deux,
le serveur marque une pause de vingt-cinq millisecondes et répond aux
autres requêtes. Un demandeur qui part en route arrête l'archive. Une
erreur après le début coupe la réponse, et le navigateur dit l'échec.

**Les limites.** Une archive à la fois sur le serveur : une deuxième
demande, pendant ce temps, reçoit « Une archive des fiches est déjà en
préparation » (429), et réessaie une minute après. Cinq archives par heure
et par compte.

**Le zip.** L'écriture du zip quitte le classeur Excel (ADR-0386) pour un
module commun, qui écrit aussi au fil de l'eau ; le classeur sort à
l'octet près comme avant.

## Conséquences

- Mesuré en local : 32 fiches en 7 secondes, 1,7 Mo ; deux cents fiches
  demandent de l'ordre d'une minute. Pendant ce temps, les autres
  requêtes attendent au plus la fin du PDF en cours, un quart de seconde.
- Le zip s'ouvre avec l'outil du système : `unzip -t` et Python le lisent
  sans erreur, accents compris.
- Avec « Extraire tout » de Windows, le dossier proposé porte déjà le nom
  du zip : la racine s'y retrouve une fois de plus, comme pour toute
  archive à dossier racine. Ouvrir le zip d'un double-clic n'a pas ce
  détour.
- Rien ne change pour la lecture d'une fiche ni pour son PDF.
