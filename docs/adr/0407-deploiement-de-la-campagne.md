# ADR-0407 : Le déploiement de l'évaluation annuelle sur un serveur

**Statut** : acceptée · 2026-12-17

## Contexte

L'évaluation annuelle se déploie d'abord, en mode campagne (ADR-0211) ; la
plateforme complète viendra ensuite (ADR-0406). Le serveur est un VPS
Ubuntu 24.04 de 2 cœurs, 2 Go de mémoire et 40 Go de disque. Le site répond
sur `app.rh-apix.com`, l'API sur `api.rh-apix.com` ; la redirection de
`evaluation.investinsenegal.sn` vers le site se fait hors du serveur. L'audit
de production a mesuré, au plus fort, 620 Mo pour l'API, le site et
PostgreSQL réunis, et 1,7 Go pour la compilation du site. Le dépôt n'avait
aucun fichier de production : `docker-compose.yml` ne sert qu'au
développement.

Trois constats, vérifiés sur une grappe PostgreSQL jetable :

- **Le propriétaire de la base doit passer outre la RLS.** En développement
  et en intégration continue, les migrations tournent sous le
  superutilisateur `postgres`, que la RLS ne retient jamais. L'ADR-0288
  demande, au déploiement, un propriétaire qui ne soit pas superutilisateur.
  Mais les fonctions privilégiées (`SECURITY DEFINER`), qui appartiennent à
  ce propriétaire, lisent des tables à RLS forcée : `outbound_email_tenants()`
  (`0083_courriels_sortants.sql`, ligne 54) lit `outbound_emails` (ligne 40).
  Sous un propriétaire ordinaire, elle ne trouve aucun envoi, et aucun
  courriel ne part, pas même les codes de connexion. L'essai : un courriel en
  attente vu avec `BYPASSRLS`, aucun sans. Les 171 migrations passent sous
  un tel propriétaire, non superutilisateur.
- **La première inscription prend l'organisation.** Sur une base vide,
  l'inscription crée l'organisation et son compte d'administration (ADR-0399),
  puis se ferme. Publiée avant, elle revient à qui l'atteint en premier.
- **L'API écoute sur chaque adresse de la machine** (`apps/api/src/main.ts`,
  ligne 63 : `app.listen(env.PORT)`, sans hôte).

## Décision

Le dossier `deploiement/` porte tout le déploiement, avec son mode d'emploi
(`deploiement/README.md`, étapes 2 à 9).

- **Un serveur, trois services.** Caddy devant le site (`127.0.0.1:3000`) et
  l'API (`:3001`) : certificats, HTTP/3, redirection du domaine nu vers le
  site, aucun journal des accès (les liens de réinitialisation portent un
  jeton). PostgreSQL 16 sur la machine. Les en-têtes de sécurité restent aux
  applications : le HSTS vient de l'API (`common/securite.ts`, ligne 83) et
  du site (`next.config.ts`, ligne 86). systemd fait tourner les services,
  durcis (`NoNewPrivileges`, `ProtectSystem`, aucune capacité), sans
  `MemoryDenyWriteExecute`, que le compilateur à la volée de V8 interdit.
- **Deux comptes.** `saas-rh` fait tourner l'API et le site, et lit le code
  sans pouvoir l'écrire. `saas-rh-code` le récupère, avec une clé de
  déploiement GitHub en lecture, l'installe, le compile et lance les
  migrations. Root ne lance que des copies des scripts, dans
  `/usr/local/lib/saas-rh`, que le compte de l'API ne peut pas réécrire.
- **Les secrets** vivent dans `/etc/saas-rh`, lisibles par root uniquement :
  systemd les lit avant de lancer chaque service, et personne ne les
  « source ». L'adresse du propriétaire de la base est dans un fichier à
  part, donné aux migrations uniquement ; l'API en marche reçoit à sa
  place une adresse qui ne sert à rien, exigée par la validation de ses
  réglages. Les mots de passe et la clé de chiffrement se tirent au hasard
  (`openssl rand`) ; une clé en place n'est jamais remplacée, et le script
  refuse d'en tirer une nouvelle quand la base porte déjà des comptes.
- **La base** `saas_rh`, en `C.UTF-8` comme en développement, appartient à
  `saas_rh_proprietaire` : ni superutilisateur, ni créateur de rôles ou de
  bases, mais `BYPASSRLS`. `app_user` se crée avant la migration 0001, qui ne
  le crée que s'il manque, avec un mot de passe tiré au hasard : celui de
  développement n'existe jamais en production.
- **Une version par déploiement**, dans son propre dossier : le commit
  exporté (`git archive`), `pnpm install --frozen-lockfile`, puis la
  compilation des paquets l'un après l'autre, avec un tas V8 de 1,5 Go ;
  ensuite une sauvegarde, les migrations, et la bascule d'un lien. Si l'API
  ou le site ne répond pas, la version précédente revient d'elle-même ;
  `--revenir` la remet sans recompiler. Deux autres versions restent sur le
  disque.
- **Le compte d'administration se crée depuis le serveur**, par l'API
  locale, avant que Caddy ne publie quoi que ce soit ; la publication refuse
  tant que l'inscription est ouverte. Son mot de passe se tire au hasard et
  ne s'affiche jamais : « Mot de passe oublié ? » le remplace et mène à la
  clé d'accès (ADR-0399).
- **Les sauvegardes** : `pg_dump` chaque nuit et avant chaque migration,
  lisibles par root et postgres uniquement, vérifiées par
  `pg_restore --list`, gardées 30 jours, et une commande qui relit la
  dernière dans une base jetable.
- **Le système** : le pare-feu n'ouvre que 22, 80 et 443 ; les mises à jour
  de sécurité s'appliquent automatiquement ; 4 Go de mémoire d'échange ; des journaux
  bornés à 500 Mo et trois mois.

## Conséquences

- La copie des sauvegardes hors du serveur et la surveillance restent à
  décider (mode d'emploi, étape 9). D'ici là, les sauvegardes partagent le
  disque du serveur.
- Le pare-feu est indispensable : l'API écoute sur chaque adresse. Une API
  liée à `127.0.0.1` demanderait un changement du code, à faire avec la
  plateforme complète.
- Avec 2 Go, la compilation du site s'appuie sur la mémoire d'échange ; si
  elle manque, le site s'arrête le temps de compiler, ou le serveur gagne de
  la mémoire.
- Node.js 22 n'est plus suivi après avril 2027 : le passage à Node.js 24 se
  fait après la campagne, avec l'intégration continue.
- La branche déployée est la branche de travail tant que la demande de
  fusion n'est pas acceptée, `main` ensuite.
- Revenir sur cette décision demande un nouvel ADR.
