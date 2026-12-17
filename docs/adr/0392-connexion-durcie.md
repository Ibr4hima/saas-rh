# ADR-0392 : Une connexion qu'un tiers ne bloque pas, et qui ne mène qu'au site

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production a trouvé, dans la connexion :

- **Une redirection vers un autre site.** Après la connexion, la page
  revient à `?suite=…`. Le contrôle de l'ADR-0291 vérifiait l'origine, mais
  `/.//autre.site` se lit `//autre.site` une fois le point retiré : le
  navigateur y voit un autre site, et y menait la personne juste connectée.
- **Un blocage à la portée de n'importe qui.** Dix mots de passe faux en un
  quart d'heure bloquent un compte. Connaissant l'adresse d'un collègue, on
  pouvait l'empêcher de se connecter, quart d'heure après quart d'heure.
- **Des calculs de mot de passe sans limite.** Chaque calcul Argon2 prend
  19 Mio et un cœur : cent connexions lancées ensemble demandaient près de
  2 Gio d'un coup.
- **Une inscription qui retenait la base.** Le verrou de l'inscription se
  prenait avant de savoir si elle était ouverte, puis la question occupait
  une seconde connexion : dix demandes simultanées prenaient les dix
  connexions du pool, et toute la plateforme attendait.
- **Des codes comparés avant d'être comptés.** La limite de dix codes faux
  par heure et par personne se lisait avant la comparaison et se comptait
  après : une rafale sur plusieurs connexions la dépassait.
- **Un compte suspendu gardait ses sessions ouvertes** : seule la
  connexion relisait son statut.
- **Des règles de production qui tenaient à NODE_ENV** : oublié, l'API
  acceptait les cookies en clair, l'inscription ouverte et les origines de
  développement, même sur un site public.
- **Le mot de passe oublié de l'administration** menait à la connexion par
  code, qui ne trouve que les adresses de l'APIX : aucun chemin ne marchait.
- Des mots de passe comme « Motdepasse2026! » ou « Apix@Dakar2026 »
  passaient la politique.

## Décision

**La page où revenir** se lit par `cheminDeRetour` (contrats) : un chemin
du site, jamais deux barres en tête une fois l'adresse lue comme le
navigateur la suit.

**L'appareil reconnu.** Après une connexion réussie (mot de passe, ou
mot de passe choisi après le code), le navigateur reçoit un cookie signé,
lié au compte, pour six mois. Ses essais suivants se comptent à part
(`ECHECS_PAR_APPAREIL`, dix par quart d'heure) : les mauvais mots de passe
tapés ailleurs ne bloquent que les appareils inconnus. Le cookie ne porte
qu'une graine tirée au hasard et sa signature ; copié sur un autre compte,
il ne vaut rien.

**Les calculs de mot de passe à tour de rôle** (`common/argon.ts`) : un par
cœur, entre 2 et 8 ; 64 en attente au plus, au-delà une réponse 503
immédiate.

**L'inscription** répond aussitôt quand elle est fermée, sans verrou ; dans
un processus, les inscriptions passent l'une après l'autre ; dix par heure
et par adresse.

**Les codes** se comptent pour la personne avant la comparaison ; un code
juste efface le compte. Le code d'avant le dernier reste valable : un
courriel arrivé en retard sert encore. Un code remplacé avant son départ ne
part pas.

**Les sessions** se ferment avec un compte suspendu. Le cookie de la
connexion en attente d'un code part avec le navigateur.

**La production, déclarée ou de fait** : un site qui sort de la machine ou
du bureau suit les règles de la production (HTTPS, proxy déclaré,
inscription fermée, aucune origine de développement), NODE_ENV oublié ou
non.

**Le serveur** garde une connexion ouverte 65 secondes, plus longtemps que
les répartiteurs de charge courants (60 s) : une requête ne part plus sur
une connexion que Node vient de fermer.

**Le mot de passe oublié de l'administration** a sa page,
`/admin/mot-de-passe-oublie` : l'adresse reçoit le lien de réinitialisation,
valable une heure (ADR-0022).

**Une règle de plus** dans la politique : « Pas un mot de passe courant ».
Une fois retirés chiffres, signes et accents, un mot de passe fait de trois
mots courants au plus (motdepasse, azerty, bienvenue, senegal, dakar,
apix, les mois…) est refusé.

## Conséquences

- Pendant une attaque sur un compte, la personne entre depuis ses
  appareils habituels ; un appareil neuf attend le quart d'heure, ou passe
  par le code reçu par email.
- Une rafale de connexions au-delà de 72 calculs reçoit « réessayez dans un
  instant » plutôt que de ralentir tout le monde.
- Un premier déploiement sur un site public doit régler NODE_ENV,
  COOKIE_SECURE et TRUST_PROXY : l'API refuse sinon de démarrer.
- Un mot de passe déjà choisi n'est pas touché ; la nouvelle règle vaut au
  prochain changement.
