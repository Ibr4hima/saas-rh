# ADR-0405 : Les clés d'accès du compte, et le retrait de celle d'un appareil perdu

**Statut** : acceptée · 2026-12-17

## Contexte

Une clé d'accès ouvre le compte depuis un appareil, avec Face ID,
l'empreinte ou le code de l'appareil (ADR-0247) ; l'administration et la
DCH n'ouvrent leur compte qu'avec elle (ADR-0399). Une personne en a
souvent plusieurs : son téléphone, son ordinateur.

Aucun écran ne permettait de les voir, ni d'en retirer une. Un appareil
perdu reste protégé par son verrouillage, mais sa clé restait valable, et la
session qu'il gardait ouverte aussi. Le seul moyen de l'annuler était
« Mot de passe oublié ? », qui efface toutes les clés (ADR-0288).

## Décision

- **L'écran « Vos clés d'accès »** (`/compte/cles-d-acces`), ouvert par
  « Clés d'accès » dans le menu du compte, sur la plateforme comme en
  campagne. C'est un écran de la connexion, toujours en clair ; « Retour »
  ramène à la page d'où l'on venait.
- **Chaque clé dit** l'appareil de sa création (son système et son
  navigateur, tirés de l'en-tête du navigateur : « iPhone · Safari »), sa
  date de création, sa dernière connexion, et si elle est synchronisée par
  un trousseau (iCloud, Google…). L'appareil s'écrit dans une colonne
  `appareil` (migration 0171) ; une clé d'avant dit « Appareil non
  précisé ». Ce nom n'aide qu'à reconnaître la clé : il ne sert à aucune
  décision.
- **Retirer une clé** : une confirmation, puis la clé n'ouvre plus rien, et
  les autres sessions du compte se ferment, celle de l'appareil perdu
  comprise ; celle de l'écran reste ouverte. `GET /v1/auth/cles`, jamais
  mise en cache, et `DELETE /v1/auth/cles/:id`, pour une clé du compte de
  la session seulement (404 sinon).
- **Juste après une connexion** : comme pour en créer une (ADR-0288), une
  clé ne se retire que dans le quart d'heure qui suit la connexion. Sinon,
  l'écran propose « Me reconnecter », et la connexion y ramène. Une session
  restée ouverte sur un poste ne sert ni à retirer les clés de la personne,
  ni à fermer ses autres sessions.
- **La dernière clé d'un compte qui ne s'ouvre qu'avec elle** (ADR-0399) ne
  se retire pas : l'écran dit d'en ajouter une autre d'abord, et l'API
  refuse (409, `auth.derniere_cle`). Les clés du compte sont verrouillées le
  temps du retrait : deux retraits à la fois n'en laissent jamais aucune.
  Pour les remplacer toutes d'un coup, quand l'appareil perdu portait la
  seule, « Mot de passe oublié ? » reste le chemin : il les efface, puis la
  personne crée la nouvelle. Un agent, qui a son mot de passe, peut retirer
  toutes ses clés.
- **L'appareil est prévenu**, là où le navigateur connaît la WebAuthn
  Signal API : après un retrait, la liste relue au serveur lui dit les clés
  qui valent encore, et le gestionnaire de clés cesse de proposer la clé
  retirée ; une clé refusée comme inconnue à la connexion est signalée de
  même. Jamais d'une liste gardée en mémoire, qui ferait oublier à
  l'appareil une clé plus récente.
- Les routes vivent sous `auth/` : ouvertes en campagne (ADR-0211), fermées
  à une session qui doit encore présenter ou créer sa clé (ADR-0399).

## Conséquences

- Une clé perdue s'annule en quelques secondes, depuis tout appareil où la
  personne se connecte encore, sans toucher aux autres clés.
- Retirer une clé ferme les autres sessions du compte : sur ses autres
  appareils, la personne se reconnecte.
- Une clé synchronisée vit sur tous les appareils de son trousseau : la
  retirer la retire partout. La confirmation le dit.
- Le nom de l'appareil peut tromper : un iPad récent se présente comme un
  Mac, et l'en-tête se falsifie. La date de création et la dernière
  connexion aident à trancher.
