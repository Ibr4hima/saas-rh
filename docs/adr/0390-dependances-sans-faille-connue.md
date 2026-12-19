# ADR-0390 : Des dépendances sans faille connue, et une CI qui y veille

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production du 17 décembre a lancé `pnpm audit --prod` : 4 avis
critiques, 14 hauts et 15 moyens sur des paquets livrés en production.

- **Next.js 15.5.23** : deux exécutions de code à distance, sans compte,
  par l'optimiseur d'images (`/_next/image`, ouvert par défaut même quand le
  site n'utilise pas `next/image`). S'y ajoutent une injection de réponse
  entre clients, une exposition de cookie, un déni de service.
- **proxy-addr 2.0.7** : une adresse IPv6 qui imite une IPv4 de confiance
  passe pour un proxy. Or toutes les limites par adresse de la connexion
  lisent `req.ip`.
- **body-parser 2.3.0** et **qs 6.15.3** : déni de service par un corps ou
  une adresse piégés, sur toutes les routes, connexion comprise.
- **zod 4.4.3** : la validation d'une collection géante épuise la mémoire.
- **drizzle-orm 0.44.7** : identifiants SQL mal échappés.
- **nodemailer 10.0.15** : adresses mal découpées.
- **Paquets indirects** : multer (via Nest), sharp (via Next), postcss,
  source-map-js et semver (outils de build).

Rien ne signalait ces avis : la CI ne les cherchait pas.

## Décision

**Les versions corrigées**, sans changer de version majeure :

| Paquet      | Avant   | Après   |
| ----------- | ------- | ------- |
| next        | 15.5.23 | 15.5.31 |
| zod         | 4.4.3   | 4.6.7   |
| drizzle-orm | 0.44.7  | 0.45.4  |
| nodemailer  | 10.0.15 | 10.6.7  |

Les paquets indirects sont relevés par `pnpm.overrides`, au premier
correctif publié : body-parser ^2.4.0, multer ^2.5.0, postcss ^8.5.23,
proxy-addr ^2.0.8, qs ^6.16.1, semver ^7.8.6, sharp ^0.35.6,
source-map-js ^1.2.2. `pnpm audit --prod` ne trouve plus rien.

**L'optimiseur d'images est fermé** (`images.unoptimized`) : le site ne s'en
sert pas, la route ne sert donc plus personne, et les failles qu'elle
portera ne toucheront pas la plateforme.

**La CI y veille** :

- `pnpm audit --prod --audit-level=high` après l'installation : une faille
  haute ou critique dans une dépendance livrée arrête la CI, jusqu'à la mise
  à jour ;
- le jeton de la CI ne fait que lire le dépôt (`permissions: contents: read`) ;
- les actions sont épinglées par empreinte de commit, l'étiquette en
  commentaire : une étiquette se déplace, une empreinte non.

## Conséquences

- Une nouvelle faille publiée sur une dépendance fait échouer la CI de la
  branche suivante, même sans rapport avec le changement : c'est voulu, la
  mise à jour passe avant le reste.
- Mettre à jour une action, c'est changer son empreinte à la main.
- Les montées de version majeure (Nest 12, Express 5.3 hors de Nest) restent
  à part, chacune avec son ADR.
