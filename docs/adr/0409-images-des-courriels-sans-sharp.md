# ADR-0409 : Les images des courriels sans sharp sur le serveur

**Statut** : acceptée · 2026-12-17 · remplace l'ADR-0408

## Contexte

Le repli en WebAssembly de l'ADR-0408 a échoué à son tour sur le serveur de
production, au rassemblement des pages, cette fois sur
`/courriel/logo.png` :

```
Unsupported CPU: Prebuilt binaries for Linux x64 require v2 microarchitecture
WebAssembly.Module(): Wasm SIMD unsupported
```

Le processeur virtuel du VPS n'a pas non plus SSE4.1, que V8 exige pour les
instructions SIMD de WebAssembly. Ni le binaire natif de sharp ni sa
version WebAssembly ne peuvent donc tourner sur cette machine. Le reste de
la plateforme (Node.js, Next.js, PostgreSQL, Caddy) y fonctionne.

Sharp ne sert qu'à deux routes du site, qui dessinent les images des
courriels (ADR-0186), et les deux l'importaient dès leur chargement : la
compilation, qui charge chaque route, échouait avec elles.

- **La bande du bas des courriels** est un dessin fixe, tiré d'un SVG écrit
  dans le code.
- **Le logo** est celui de l'organisation, posé sur une plaque blanche aux
  coins arrondis. Il n'est pas dans le dépôt (il appartient à
  l'organisation) : il se dépose sur le serveur.

## Décision

1. **La bande devient un fichier.** Le SVG passe dans
   `apps/web/scripts/bande-du-courriel.mjs`, qui écrit
   `apps/web/public/courriel/bande.png`, versionné ; la route disparaît, et
   le site sert le fichier à la même adresse. Le fichier est identique,
   octet pour octet, à ce que servait la route. Tout changement du dessin se
   fait dans le script, qu'on relance (`pnpm --filter @teranga/web
   courriel:bande`).
2. **Le logo garde sa route, et sharp s'y charge à la demande.** Si sharp
   tourne, rien ne change : le logo se dessine à partir de `logo-apix.svg`
   ou `logo-apix.png`. Sinon, la route sert `public/logo-apix.courriel.png`,
   le même logo rendu d'avance sur un poste où sharp tourne
   (`pnpm --filter @teranga/web courriel:logo /chemin/vers/logo-apix.png`) ;
   le fichier, propre à l'organisation, se dépose dans
   `/srv/saas-rh/ressources/` avec le logo, et chaque déploiement le
   recopie (deploiement/README.md, étape 5). Sans lui, la route répond 404
   et le courriel porte le nom de l'organisation, comme sans logo.
3. **La dépendance à `@img/sharp-wasm32` de l'ADR-0408 est retirée** : elle
   ne sert pas sur ce processeur. Le fichier de verrouillage revient à son
   état d'avant l'ADR-0408.

## Vérifications

- La bande du script et le logo du script sont identiques, octet pour octet,
  à ceux des routes d'avant.
- Sur une copie fraîche installée comme sur le serveur, sharp rendu
  impossible à charger : la compilation de production aboutit ; le site
  démarré sert `/courriel/bande.png` et, avec le fichier rendu d'avance,
  `/courriel/logo.png` ; sans lui, 404.

## Conséquences

- Les deux images ne dépendent plus du processeur du serveur.
- Le logo des courriels se rend d'avance tant que le serveur garde ce
  processeur, et se refait si le logo change. Sur un serveur où sharp
  tourne, le fichier rendu d'avance n'est pas lu.
- Si l'hébergeur fournit un jour un processeur plus récent (x86-64-v2), les
  routes reprennent sharp sans rien changer.
