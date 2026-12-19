# ADR-0408 : Sharp en WebAssembly sur un processeur sans x86-64-v2

**Statut** : acceptée · 2026-12-17

## Contexte

La première compilation sur le serveur de production (ADR-0407) s'est
arrêtée au rassemblement des pages, sur la route `/courriel/bande.png` :

```
Could not load the "sharp" module using the linux-x64 runtime
Unsupported CPU: Prebuilt binaries for Linux x64 require v2 microarchitecture
```

Le VPS expose à Ubuntu un processeur virtuel générique, sans les
instructions de la micro-architecture x86-64-v2 (SSE4.2, POPCNT…). Or les
binaires de sharp 0.35 pour Linux x64 les exigent : sharp les charge, voit
qu'il en manque, et renonce. Node.js, Next.js et les autres modules natifs
tournent sans difficulté sur ce processeur.

Sharp ne sert que dans deux routes du site, qui composent les images des
courriels : `courriel/bande.png` (la bande d'ondes, tirée d'un SVG) et
`courriel/logo.png` (le logo sur sa plaque blanche). Le chargeur de sharp
prévoit un repli : sans binaire natif utilisable, il charge
`@img/sharp-wasm32`, la même bibliothèque compilée en WebAssembly, qui ne
dépend d'aucune instruction particulière. Mais ce paquet n'est installé que
par les variantes WebAssembly de sharp (WebContainers, FreeBSD), jamais sur
Linux x64 : le repli échouait donc aussi.

## Décision

**Le site dépend explicitement de `@img/sharp-wasm32`**, à la version exacte
de sharp (0.35.6). Le paquet ne porte aucune restriction de système ni de
processeur : pnpm l'installe partout. Là où le binaire natif fonctionne
(postes de développement, intégration continue), sharp le garde ; sur un
processeur sans x86-64-v2, sharp passe automatiquement au WebAssembly.
Aucune ligne de code ne change.

Les deux versions vont ensemble : **mettre à jour `@img/sharp-wasm32` en même
temps que sharp** (dépendance de `apps/web`, remplacement `pnpm.overrides`
de la racine), à la même version.

## Vérifications

Sur une copie fraîche du dépôt, installée comme sur le serveur
(`pnpm install --frozen-lockfile`), le binaire natif de Linux x64 retiré :

- sharp charge `@img/sharp-wasm32` ;
- un SVG devient un PNG (1200 × 80), et le logo se redimensionne puis se
  pose sur sa plaque SVG, comme dans les deux routes ;
- la compilation de production complète aboutit (59 pages, les deux routes
  comprises), en 1 min 8 s sur 4 cœurs.

## Conséquences

- Le WebAssembly est plus lent que le natif. Les deux images restent petites,
  et la bande se prépare une fois par démarrage du site : l'écart ne se voit
  pas.
- Si l'hébergeur expose un jour un processeur x86-64-v2, sharp reprend le
  binaire natif sans rien changer.
- Le paquet ajoute quelques mégaoctets à l'installation.
