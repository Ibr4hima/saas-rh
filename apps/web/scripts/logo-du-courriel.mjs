/*
 * Le logo des courriels rendu d'avance (ADR-0409), pour un serveur dont le
 * processeur ne fait pas tourner sharp : la même image que sert
 * app/courriel/logo.png/route.ts, aux mêmes réglages.
 *
 *   pnpm --filter @teranga/web courriel:logo /chemin/vers/logo-apix.png
 *
 * Écrit logo-apix.courriel.png à côté du logo. Il se dépose avec lui dans
 * /srv/saas-rh/ressources/ (deploiement/README.md, étape 5) : chaque
 * déploiement les recopie dans public/. À refaire si le logo change.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

// Les réglages de app/courriel/logo.png/route.ts : les changer ensemble.
const HAUTEUR = 48;
const LARGEUR_MAX = 200;
const MARGE = 8;
const RAYON = 8;

const [chemin] = process.argv.slice(2);
if (!chemin) {
  console.error('Usage : node scripts/logo-du-courriel.mjs /chemin/vers/logo-apix.png');
  process.exit(1);
}
const source = resolve(chemin);

const logo = await sharp(readFileSync(source), { density: 288 })
  .resize({ height: HAUTEUR * 2, width: LARGEUR_MAX * 2, fit: 'inside' })
  .png()
  .toBuffer();
const { width = 0, height = 0 } = await sharp(logo).metadata();
const largeur = width + MARGE * 4;
const hauteur = height + MARGE * 4;
const fond = `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}"><rect width="${largeur}" height="${hauteur}" rx="${RAYON * 2}" fill="#ffffff"/></svg>`;
const sortie = join(dirname(source), 'logo-apix.courriel.png');
writeFileSync(
  sortie,
  await sharp(Buffer.from(fond))
    .composite([{ input: logo, top: MARGE * 2, left: MARGE * 2 }])
    .png()
    .toBuffer(),
);
console.log(`Logo des courriels écrit : ${sortie}`);
