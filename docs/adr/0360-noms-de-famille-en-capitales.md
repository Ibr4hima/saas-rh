# ADR-0360 : Les noms de famille en capitales, partout

**Statut** : acceptée · 2026-12-15 · précise les ADR [0096](0096-fiche-du-contrat-de-stage.md) et [0159](0159-l-import-lit-le-fichier-de-la-dch.md)

## Contexte

Le nom de famille s'écrivait comme il avait été saisi : « Dia » sur une
fiche, DIA sur une autre. L'import changeait « NDIAYE » en « Ndiaye »
(ADR-0159), et les fiches des documents lui posaient des capitales
initiales (ADR-0096). La DCH veut le nom de famille en capitales partout,
quelle que soit la saisie : « Dia » doit se lire DIA.

## Décision

- **La base y veille.** La migration 0164 pose deux déclencheurs. Ils
  passent en capitales le nom de famille du compte (`users.family_name`)
  et ceux de la personne (`persons.family_name`,
  `persons.nom_de_la_mere`) à chaque écriture, d'où qu'elle vienne :
  fiche, import, invitation, inscription, script. Les noms déjà
  enregistrés s'y mettent dans la même migration. `upper()` suit la
  locale du serveur et, sous la locale C, ne connaît que l'ASCII : la
  fonction `en_capitales` y ajoute une table de correspondance pour les
  lettres accentuées du français et du wolof (É, È, Ë, Ñ, Ŋ…).
- **Les contrats aussi.** À la validation, le nom de famille passe en
  capitales : celui de la fiche de l'employé (création, modification),
  de l'inscription et de la candidature, et ceux des fiches des documents
  (`nom`, `mereNom`). Les accents restent : « Cissé » donne CISSÉ.
- **L'import** écrit le nom en capitales (`nomDeFamille`), et le nom de la
  mère tiré de la filiation aussi. Le prénom garde ses capitales
  initiales : « MAME DIARRA » donne Mame Diarra. Le réimport compare les
  noms sans égard à la casse : la casse seule n'est pas un changement.
- **Ce que la base ne peut pas reprendre se relit en capitales** : les
  candidatures, chiffrées, et l'identité figée des fiches d'évaluation
  transmises à la DCH (ADR-0314).
- **Les écrans écrivent en capitales dès la frappe**, le curseur laissé en
  place et la composition d'un accent respectée : la fiche de l'employé
  (création, modification), le nom de la mère, les fiches des documents,
  l'inscription et la candidature.

## Conséquences

- Les prénoms ne changent pas. Les noms complets saisis d'un bloc
  (épouses, contact d'urgence, conjoints et enfants d'une déclaration,
  formateur extérieur) restent tels que saisis : rien n'y distingue le nom
  de famille.
- Ce qui est déjà émis garde ce qu'il dit : les certificats de formation,
  dont le nom se fige à l'émission, les documents déjà générés, les
  notifications et les courriels déjà partis.
- L'effacement d'un dossier retrouve les notifications qui nomment la
  personne sans égard à la casse ni aux accents : une notification d'avant
  écrit « Moussa Ndiaye », le nom se lit aujourd'hui NDIAYE.
- La migration écrit au journal d'audit une ligne par personne dont le nom
  change, avec la graphie d'avant ; l'historique du dossier la montre.
- La recherche et la connexion par code comparaient déjà les noms sans
  casse ni accents : rien n'y change.
