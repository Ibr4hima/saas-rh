# ADR-0321 : Connexion : le code une fois, puis le mot de passe ; la clé d'accès facultative

**Statut** : acceptée · 2026-12-13 · révise les ADR [0204](0204-connexion-par-code.md), [0212](0212-barre-de-la-campagne.md), [0247](0247-cles-d-acces.md) et [0022](0022-mot-de-passe-oublie.md)

## Contexte

La connexion passait par un code reçu par email, puis, au choix, par une
clé d'accès (ADR-0204, ADR-0247). Beaucoup de personnes ne connaissent pas
les clés d'accès : sans elles, chaque connexion demandait un nouveau code,
un courriel à attendre. Il manquait un moyen que tout le monde connaît : le
mot de passe.

## Décision

**La première connexion passe par le code, puis le mot de passe.**
« Première connexion » demande le nom de famille et l'adresse
professionnelle ; un code part à cette adresse (ADR-0204). Le code juste
n'ouvre plus la session : il mène à « Créez votre mot de passe »,
obligatoire, avec la politique de la plateforme (douze caractères, une
majuscule, une minuscule, un chiffre, un caractère spécial, rien de
l'adresse). La session s'ouvre une fois le mot de passe enregistré. Sur un
appareil qui sait en créer, l'écran suivant propose alors la clé d'accès ;
« Plus tard » laisse passer.

**Les fois suivantes, l'adresse et le mot de passe, ou la clé d'accès.**
`/login` demande l'adresse professionnelle, la partie avant « @ » seule et
le domaine posé dans le champ, sans les propositions du navigateur
(ADR-0230), puis le mot de passe. La clé d'accès reste à un geste, sous le
bouton ; sur un appareil qui en a déjà servi une, elle passe d'abord. Les
essais manqués se comptent comme pour toute connexion par mot de passe.

**Mot de passe oublié : le même chemin.** Le nom, l'adresse, le code, puis
« Choisissez un nouveau mot de passe ». Comme le lien de réinitialisation
(ADR-0022, ADR-0288), un mot de passe enregistré après un code ferme les
sessions du compte et retire ses clés d'accès, le premier comme les
suivants : rien de ce qui était ouvert avant ne lui survit.

**Quinze minutes pour choisir.** Le code juste, la connexion en cours
attend le mot de passe quinze minutes, dans la limite de son heure
(migration 0160). Elle sert une fois, et il n'y a plus de code à redemander.

**L'API** :

- `POST /v1/auth/code` répond `{ motDePasse: 'a_creer' | 'a_changer', identifiant }`,
  sans cookie de session ;
- `POST /v1/auth/code/mot-de-passe` enregistre le mot de passe et ouvre la
  session ;
- `GET /v1/auth/code` dit l'étape : `code` ou `mot_de_passe`.

**L'administration** garde `/admin/connexion` (ADR-0210).
`/login/mot-de-passe` mène désormais à `/login`.

## Conséquences

- En campagne comme dans la plateforme, chaque agent crée son mot de passe
  à sa première connexion. Un compte déjà ouvert par un code le crée en
  passant par « Première connexion ».
- Les clés d'accès créées avant restent valables jusqu'au prochain code :
  le mot de passe enregistré après lui les retire.
- Le lien de réinitialisation (ADR-0022) reste servi pour les liens déjà
  partis ; aucun écran n'en demande plus.
- Sans serveur de courrier, aucun code ne part : la première connexion et
  le mot de passe oublié passent par la DCH.
