# Déployer l'évaluation annuelle

Ce dossier fait tourner la campagne d'évaluation sur **un seul serveur
Ubuntu 24.04** (ADR-0407) : le site sur `app.rh-apix.com`, l'API sur
`api.rh-apix.com`, la base PostgreSQL sur la même machine. Les commandes se
collent telles quelles, dans l'ordre des étapes. Les commandes qui commencent
par `sudo` se lancent sur le serveur, avec votre compte d'administration.

> **Jamais de secret dans une conversation.** Aucun mot de passe, aucune
> clé, aucun contenu de `/etc/saas-rh` ne se colle dans un chat, un courriel
> ou un ticket. Les scripts tirent les secrets au hasard et les écrivent
> directement là où ils servent.

## Vue d'ensemble

```
Internet ── 443 ──> Caddy ──> 127.0.0.1:3000   le site (Next.js)   saas-rh-web
  (80 : certificats,      └─> 127.0.0.1:3001   l'API (NestJS)      saas-rh-api ──> PostgreSQL 16
   redirection)                                                                    (cette machine)
```

| Quoi | Où |
| --- | --- |
| Le code récupéré de GitHub | `/srv/saas-rh/depot` |
| Une version compilée par déploiement | `/srv/saas-rh/versions/AAAAMMJJ-HHMMSS-commit` |
| La version en ligne, la précédente | `/srv/saas-rh/courante`, `/srv/saas-rh/precedente` (des liens) |
| Les logos de l'organisation | `/srv/saas-rh/ressources` |
| Les réglages et les secrets (root uniquement) | `/etc/saas-rh/saas-rh.env`, `/etc/saas-rh/proprietaire.env` |
| Les sauvegardes de la base | `/var/backups/saas-rh` |
| Les commandes `saas-rh-…` | `/usr/local/sbin`, copiées de `/usr/local/lib/saas-rh` |

| Compte | Rôle |
| --- | --- |
| `saas-rh` | fait tourner l'API et le site ; lit le code sans pouvoir l'écrire |
| `saas-rh-code` | récupère le code (clé de déploiement GitHub), l'installe, le compile, lance les migrations |
| `postgres` | fait les sauvegardes |

La base `saas_rh` a deux rôles : `saas_rh_proprietaire`, qui possède le
schéma et passe les migrations, et `app_user`, celui de l'application,
soumis à la RLS.

## Étape 2 : les DNS, chez Namecheap

Domain List, `rh-apix.com`, **Manage**, onglet **Advanced DNS** :

1. Supprimez les enregistrements de parking : le `CNAME` `www` vers
   `parkingpage.namecheap.com` et la `URL Redirect` sur `@`.
2. Ajoutez quatre enregistrements **A** vers l'adresse IP du serveur, TTL
   « Automatic » :

   | Host | Value |
   | --- | --- |
   | `@` | l'adresse IP du serveur |
   | `www` | l'adresse IP du serveur |
   | `app` | l'adresse IP du serveur |
   | `api` | l'adresse IP du serveur |

Depuis le Mac, `dig +short app.rh-apix.com` doit rendre l'adresse du
serveur (de quelques minutes à quelques heures). Les enregistrements de
Brevo viennent à l'étape 7.

## Étape 3 : l'accès au serveur

Se fait pas à pas avec Claude, en gardant toujours une connexion ouverte :
un compte d'administration personnel avec `sudo`, la connexion par clé SSH,
puis la fin des connexions de `root` et par mot de passe. Les scripts de ce
dossier ne touchent jamais à SSH ; le pare-feu de l'étape 4 garde le port 22
ouvert.

## Étape 4 : installer

**4.1 L'amorce** : le compte du code et sa clé de déploiement.

```bash
sudo apt-get update && sudo apt-get install -y git
getent group saas-rh || sudo groupadd --system saas-rh
id saas-rh-code || sudo useradd --system --gid saas-rh --home-dir /var/lib/saas-rh-code --create-home --shell /usr/sbin/nologin saas-rh-code
sudo -u saas-rh-code mkdir -p -m 0700 /var/lib/saas-rh-code/.ssh
sudo -u saas-rh-code ssh-keygen -t ed25519 -N '' -C 'serveur rh-apix' -f /var/lib/saas-rh-code/.ssh/id_ed25519
sudo cat /var/lib/saas-rh-code/.ssh/id_ed25519.pub
```

**4.2 Sur GitHub**, dans le dépôt : **Settings**, **Deploy keys**, **Add
deploy key**. Titre « Serveur rh-apix », la clé affichée par la dernière
commande (une ligne qui commence par `ssh-ed25519`), et **« Allow write
access » décoché** : le serveur lit, il n'écrit jamais.

**4.3 Le dépôt**, en remplaçant `COMPTE` par le compte GitHub qui l'héberge :

```bash
sudo install -d -m 0755 /srv/saas-rh
sudo install -d -o saas-rh-code -g saas-rh -m 0750 /srv/saas-rh/depot
sudo -u saas-rh-code -H git clone --branch claude/saas-rh-architecture-mr3q26 git@github.com:COMPTE/saas-rh.git /srv/saas-rh/depot
```

À la première connexion, SSH affiche l'empreinte de GitHub. Répondez `yes`
seulement si elle vaut
`SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU` (celle que GitHub
publie pour sa clé ED25519).

**4.4 Le serveur** (une dizaine de minutes) :

```bash
sudo bash /srv/saas-rh/depot/deploiement/installer.sh
```

Le système à jour, ses mises à jour de sécurité automatiques, PostgreSQL 16,
Node.js 22, Caddy, le pare-feu (22, 80, 443), 4 Go de mémoire d'échange,
des journaux bornés à 500 Mo, le compte `saas-rh`, puis les commandes
`saas-rh-…`. Le script se relance sans dommage.

## Étape 5 : configurer

**5.1 Les logos.** Ils ne sont pas dans le dépôt. Depuis le Mac, dans le
dossier des logos (`ADMIN` : votre compte sur le serveur) :

```bash
scp logo-apix.svg logo-apix.png ADMIN@ADRESSE_IP:
```

Puis sur le serveur :

```bash
sudo install -o root -g saas-rh -m 0640 ~/logo-apix.* /srv/saas-rh/ressources/ && rm ~/logo-apix.*
```

Le SVG sert au site, le PNG aux documents PDF ; l'un des deux suffit pour
démarrer. Chaque déploiement les recopie dans la version qu'il prépare.

Les courriels, eux, ne portent aucune image (ADR-0410) : le logo ne sert
qu'aux pages du site et aux documents.

**5.2 La base et les réglages :**

```bash
sudo saas-rh-configurer
```

Le script crée la base et ses deux rôles, tire au hasard les mots de passe
et la clé de chiffrement, écrit `/etc/saas-rh/saas-rh.env` et
`/etc/saas-rh/proprietaire.env` (root uniquement), puis demande
l'identifiant et la clé SMTP de Brevo. Si Brevo n'est pas prêt, laissez
l'identifiant vide : aucun courriel ne partira avant l'étape 7.

**5.3 La clé de chiffrement, à mettre à l'abri tout de suite :**

```bash
sudo grep '^DATA_ENCRYPTION_KEY=' /etc/saas-rh/saas-rh.env
```

Copiez la valeur dans un gestionnaire de mots de passe (une entrée « Teranga
RH : DATA_ENCRYPTION_KEY »), puis `clear`.

> **NE JAMAIS CHANGER NI PERDRE `DATA_ENCRYPTION_KEY`** (ADR-0406). Changée,
> elle rend illisible ce qu'elle chiffre, dont les comptes de l'« Évaluation
> des Directeurs » ; perdue avec le serveur, les sauvegardes ne se relisent
> plus entièrement. Le script refuse d'en créer une nouvelle sur une base qui
> porte déjà des comptes.

## Étape 6 : déployer, créer le compte d'administration, publier

```bash
sudo saas-rh-mettre-a-jour claude/saas-rh-architecture-mr3q26
```

La première fois, de 10 à 20 minutes : les dépendances se téléchargent, puis
le site et l'API se compilent. La commande finit par « En ligne : … ».
L'API et le site tournent alors, mais seulement pour le serveur lui-même :
rien n'est encore publié.

```bash
sudo saas-rh-creer-l-administration
```

Le nom de l'organisation, le prénom et le nom de la personne qui administre,
et l'adresse de l'administration : une boîte suivie, jamais celle d'un
agent évalué. Le compte se crée depuis le serveur, puis l'inscription se
ferme pour de bon : personne ne peut le devancer depuis Internet. Son mot de
passe, tiré au hasard, n'est connu de personne ; l'étape 8 le remplace.

```bash
sudo saas-rh-publier
```

Caddy prend le relais : certificats HTTPS de `app`, `api`, `rh-apix.com` et
`www` (les DNS de l'étape 2 doivent déjà mener au serveur), redirection du
domaine nu vers `https://app.rh-apix.com`. La commande refuse de publier
tant que l'inscription est ouverte. Vérification depuis le Mac :

```bash
curl -s https://api.rh-apix.com/v1/health
```

doit répondre `{"status":"ok","db":"ok",…}`, et `https://app.rh-apix.com`
afficher l'écran de connexion de l'évaluation annuelle.

## Étape 7 : les courriels, avec Brevo

1. **Le domaine** : Brevo, **Expéditeurs, domaines et IP dédiées**,
   **Domaines**, ajoutez `rh-apix.com` et choisissez de l'authentifier
   vous-même. Brevo affiche des enregistrements (un `TXT` « brevo-code », la
   DKIM, la DMARC) : ajoutez-les **exactement** dans l'Advanced DNS de
   Namecheap. Dans la colonne Host, Namecheap ajoute lui-même `.rh-apix.com` :
   `brevo1._domainkey.rh-apix.com` s'écrit `brevo1._domainkey`. Revenez dans
   Brevo et cliquez sur **Authentifier**.
2. **L'expéditeur** : « Direction du Capital Humain »,
   `evaluation@rh-apix.com`, celui que prend `MAIL_FROM` par défaut.
3. **Les réponses** : `evaluation@rh-apix.com` n'a pas de boîte, et chaque
   courriel le dit (« Message automatique, merci de ne pas y répondre. ») ;
   ses en-têtes coupent les réponses automatiques d'Outlook. Une réponse
   écrite malgré tout ne se lit nulle part. Pour la lire, Namecheap la
   renvoie vers une boîte (**Domain List**, **Manage**, **Redirect Email**).
4. **La clé SMTP** : Brevo, **SMTP & API**, onglet **SMTP**, **Générer une
   nouvelle clé SMTP**. Notez l'identifiant affiché sur la même page.
5. **Sur le serveur** :

   ```bash
   sudo saas-rh-configurer --smtp
   ```

   L'identifiant, puis la clé, qui ne s'affiche pas. L'API redémarre avec
   ses courriels. Le premier part à l'étape 8 ; pour le suivre :
   `sudo journalctl -u saas-rh-api -f`.
6. **Chez Microsoft 365, la règle de la DSI** (ADR-0410). Sans elle, un
   domaine d'envoi tout neuf finit en courrier indésirable, voire en
   quarantaine, et arrive tard. Centre d'administration Exchange, **Flux de
   courrier**, **Règles**, **Ajouter une règle**, **Créer une règle** :
   - **Appliquer cette règle si** : l'expéditeur, son domaine est
     `rh-apix.com` ; **et** l'en-tête `Authentication-Results` correspond au
     modèle `dmarc=pass.*header\.from=rh-apix\.com` (une adresse imitée
     n'en profite pas) ;
   - **Procéder comme suit** : modifier les propriétés du message, le
     niveau de confiance du courrier indésirable (SCL) à **Ignorer le
     filtrage du courrier indésirable** (-1) ; **et** définir l'en-tête
     `X-MS-Exchange-Organization-BypassFocusedInbox` à la valeur `true`,
     majuscules comprises : la boîte Prioritaire.

   Ou, en PowerShell (Exchange Online) :

   ```powershell
   New-TransportRule -Name "Plateforme d'évaluation (rh-apix.com)" `
     -SenderDomainIs "rh-apix.com" `
     -HeaderMatchesMessageHeader "Authentication-Results" `
     -HeaderMatchesPatterns "dmarc=pass.*header\.from=rh-apix\.com" `
     -SetSCL -1 `
     -SetHeaderName "X-MS-Exchange-Organization-BypassFocusedInbox" `
     -SetHeaderValue "true"
   ```

   Pour vérifier : **Flux de courrier**, **Suivi des messages** dit quand le
   courriel est arrivé et ce qu'Exchange en a fait (`Delivered` : la boîte
   de réception). Le message reçu porte alors l'en-tête
   `X-MS-Exchange-Organization-BypassFocusedInbox: true`. Une quarantaine
   se lit dans le portail Microsoft Defender (**Quarantaine**, colonne
   **Raison**) : « Hameçonnage à haute confiance » passe outre toute règle,
   seul un signalement à Microsoft (**Soumissions**) le débloque.

## Étape 8 : le mot de passe de l'administration

1. Ouvrez `https://app.rh-apix.com/admin/connexion`, cliquez sur
   **« Mot de passe oublié ? »** et donnez l'adresse de l'administration.
2. Le courriel arrive de « Direction du Capital Humain ». Son lien mène au
   choix d'un mot de passe ; la connexion se fait ensuite avec lui.
3. La **clé d'accès** n'est pas proposée pour le moment (ADR-0434) : ce
   compte, comme ceux de la DCH, se connecte avec son mot de passe.
4. L'inscription est bien fermée :

   ```bash
   curl -s https://api.rh-apix.com/v1/auth/inscription
   ```

   répond `{"ouverte":false}`, et `https://app.rh-apix.com/register`
   affiche « Les inscriptions sont fermées ».

## Étape 9 : sauvegardes et surveillance

**Les sauvegardes** se font chaque nuit vers 2 h 30, et avant chaque
migration ; elles restent 30 jours dans `/var/backups/saas-rh`.

```bash
systemctl list-timers saas-rh-sauvegarde.timer    # la prochaine
sudo ls -lh /var/backups/saas-rh                  # celles qui existent
sudo saas-rh-sauvegarder                          # une de plus, tout de suite
sudo saas-rh-sauvegarder --essai-de-restauration  # la dernière, relue dans une base jetable
```

L'essai de restauration se fait une fois maintenant, puis chaque mois : une
sauvegarde qu'on n'a jamais relue n'en est pas une.

**Une copie hors du serveur reste à décider.** Les sauvegardes et le
serveur partagent aujourd'hui le même disque. Les pistes :

- chaque nuit, chiffrer la sauvegarde avec [age](https://age-encryption.org)
  (la clé publique sur le serveur, la clé privée hors ligne, à côté de
  `DATA_ENCRYPTION_KEY`), puis l'envoyer avec `rclone` vers un stockage de
  l'APIX (OneDrive, Google Drive) ou un stockage objet (S3, Backblaze B2) ;
- chaque semaine, la rapatrier à la main sur un poste de la DCH, chiffrée de
  la même façon ;
- en plus, si Namecheap la propose, une sauvegarde de tout le serveur.

**La surveillance reste aussi à décider** : un service externe (UptimeRobot
ou Better Stack, offres gratuites) qui interroge, à cinq minutes d'intervalle,
`https://api.rh-apix.com/v1/health` (réponse attendue : `"status":"ok"`) et
`https://app.rh-apix.com/login`, et prévient par courriel ou SMS la personne
qui administre et un contact de la DCH. Sur le serveur, de temps en temps :

```bash
systemctl --failed      # rien ne doit apparaître
df -h / && free -h      # le disque et la mémoire
ls /var/run/reboot-required 2>/dev/null && echo "redémarrage à prévoir, un soir : sudo reboot"
```

## Au quotidien

### Mettre à jour

```bash
sudo saas-rh-mettre-a-jour            # la même branche, à son dernier commit
sudo saas-rh-mettre-a-jour main       # une autre branche : main, une fois la demande de fusion acceptée
```

La nouvelle version se prépare à côté de celle en ligne : récupérée,
installée, compilée (quelques minutes), la base sauvegardée puis migrée.
Ensuite seulement, la bascule : l'API et le site redémarrent sur elle, en
quelques secondes, et Caddy fait patienter les requêtes de ce moment-là. Si
la nouvelle version ne répond pas, la précédente revient d'elle-même. Un
échec avant la bascule ne change rien en ligne. Pendant la campagne, mieux
vaut mettre à jour en fin de journée.

**Avec 2 Go de mémoire**, la compilation du site s'appuie sur la mémoire
d'échange. Si son journal finit par « Killed » ou « heap out of memory » :
arrêtez le site le temps de compiler (`sudo systemctl stop saas-rh-web`, la
commande le relance à la fin), ou ajoutez de la mémoire au serveur chez
Namecheap (Hardware, « + »).

### Revenir en arrière

```bash
sudo saas-rh-mettre-a-jour --revenir
```

Remet la version précédente en quelques secondes, sans recompiler. La base
reste telle quelle : une migration n'ajoute que ce que l'ancienne version
ignore (ADR-0010). Relancer la même commande remet la plus récente.

### Les journaux

```bash
sudo journalctl -u saas-rh-api -f                  # l'API, en direct
sudo journalctl -u saas-rh-web -n 100              # le site
sudo journalctl -u caddy -n 100                    # Caddy et ses certificats
sudo journalctl -u 'saas-rh-construction@*' -n 200 # les compilations
sudo journalctl -u 'saas-rh-migrations@*' -n 200   # les migrations
systemctl status saas-rh-api saas-rh-web caddy postgresql
```

### Changer un réglage

```bash
sudo nano /etc/saas-rh/saas-rh.env
sudo systemctl restart saas-rh-api
```

`NEXT_PUBLIC_API_URL` et `CAMPAGNE_D_EVALUATION` sont inscrites dans la
compilation du site : les changer demande une nouvelle version
(`sudo saas-rh-mettre-a-jour`). L'an prochain, `CAMPAGNE_D_EVALUATION=2027`,
puis `sudo saas-rh-mettre-a-jour`. Relancer `sudo saas-rh-configurer` ne
touche pas à une valeur changée à la main ; il ajoute seulement les réglages
qu'un nouveau modèle aurait apportés.

### L'API à l'adresse du site (après la campagne)

Le site appelle l'API à `api.rh-apix.com`. Elle peut aussi lui répondre à sa
propre adresse, `app.rh-apix.com/v1` (ADR-0452) : une connexion de moins à
l'ouverture, et plus de question préalable du navigateur (CORS) avant les
enregistrements. Le passage se fait hors campagne, en trois temps.

1. Caddy sert l'API à l'adresse du site. Sans effet sur le site tant que le
   réglage ne change pas :

   ```bash
   sudo saas-rh-publier
   curl -s https://app.rh-apix.com/v1/health
   ```

   La seconde commande doit répondre `{"status":"ok",…}`. Sinon, la version
   en ligne précède ce passage : `sudo saas-rh-mettre-a-jour`, puis de
   nouveau `sudo saas-rh-publier`.

2. Le réglage, dans `/etc/saas-rh/saas-rh.env` (`sudo nano`) :

   ```bash
   NEXT_PUBLIC_API_URL=https://app.rh-apix.com
   ```

3. Une nouvelle version :

   ```bash
   sudo saas-rh-mettre-a-jour
   ```

   Si l'API ne répond pas encore à l'adresse du site (le premier temps
   oublié), la commande s'arrête avant de compiler, et rien ne change en
   ligne.

Chacun se reconnecte une fois : la session était celle de `api.rh-apix.com`.
Cette adresse reste servie, pour un onglet resté ouvert sur l'ancienne
version, et pour revenir en arrière : remettre
`NEXT_PUBLIC_API_URL=https://api.rh-apix.com`, puis
`sudo saas-rh-mettre-a-jour`. En urgence, `sudo saas-rh-mettre-a-jour --revenir`
remet la version d'avant sans recompiler ; le réglage reste alors à remettre
avant la mise à jour suivante.

### Une migration qui détruit des données

Elle s'annonce (`-- Destructif :`) et ne s'applique pas sans accord
(ADR-0010). Après une sauvegarde, ajoutez dans
`/etc/saas-rh/proprietaire.env` la ligne
`MIGRATIONS_DESTRUCTIVES=nom_du_fichier.sql`, mettez à jour, puis retirez la
ligne.

### Restaurer une sauvegarde

```bash
sudo systemctl stop saas-rh-api saas-rh-web
sudo -u postgres dropdb saas_rh
sudo saas-rh-configurer
sudo -u postgres pg_restore --dbname=saas_rh --exit-on-error /var/backups/saas-rh/saas_rh-AAAAMMJJ-HHMMSS.dump
sudo systemctl start saas-rh-api saas-rh-web
```

Sur un **serveur neuf**, après les étapes 4 et 5 : remettez d'abord, dans
`/etc/saas-rh/saas-rh.env`, la valeur de `DATA_ENCRYPTION_KEY` gardée dans
le gestionnaire de mots de passe à la place de celle que `saas-rh-configurer`
vient de tirer, puis restaurez, puis déployez (étape 6, sans
`saas-rh-creer-l-administration` : le compte revient avec la sauvegarde).

## Ce qu'il ne faut jamais faire

- Changer ou perdre `DATA_ENCRYPTION_KEY`.
- Coller un mot de passe, une clé ou le contenu de `/etc/saas-rh` dans une
  conversation, un courriel ou un ticket.
- « Sourcer » `/etc/saas-rh/saas-rh.env` dans un terminal : il ne se lit que
  par systemd.
- Ouvrir dans le pare-feu les ports 3000, 3001 ou 5432 : l'API écoute sur
  chaque adresse de la machine, et rien d'autre que Caddy ne doit la joindre.
- Vider `CAMPAGNE_D_EVALUATION` : la plateforme complète s'ouvrirait à
  chaque compte (ADR-0211).
- Modifier à la main le code de `/srv/saas-rh/versions` : tout passe par
  git et `saas-rh-mettre-a-jour`.
- Lancer `pnpm db:reset` ou `pnpm campagne:simuler` sur ce serveur.

## Ce qui reste à décider

- La copie des sauvegardes hors du serveur (étape 9).
- Le service de surveillance, et qui il prévient (étape 9).
- La branche déployée : `claude/saas-rh-architecture-mr3q26` aujourd'hui,
  `main` une fois la demande de fusion acceptée.
- La boîte qui reçoit les réponses à `evaluation@rh-apix.com` (étape 7).
- Node.js 22 n'est plus suivi après avril 2027 : passer à Node.js 24 après
  la campagne, en même temps que l'intégration continue.
