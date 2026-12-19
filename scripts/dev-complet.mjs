#!/usr/bin/env node
/**
 * La plateforme complète, à côté de la campagne (ADR-0312).
 *
 * En mode campagne (CAMPAGNE_D_EVALUATION dans .env), un agent ne voit que
 * l'évaluation annuelle. Cette commande lance une seconde API et un second
 * site, sans le mode campagne, sur la même base locale :
 *
 *   la campagne              http://localhost:3002   pnpm dev, API sur 3001
 *   la plateforme complète   http://localhost:3012   pnpm dev:complet, API sur 3011
 *
 * Ce qui se fait dans l'une se voit aussitôt dans l'autre : c'est la même
 * base. La session aussi est la même, car un cookie ne distingue pas les
 * ports : se connecter sur l'une connecte sur l'autre, avec le même compte.
 * Pour être une autre personne dans l'autre, une fenêtre de navigation privée.
 *
 * Elle tourne aussi seule, sans `pnpm dev`. Rien ne change en production : la
 * plateforme suit CAMPAGNE_D_EVALUATION, comme avant.
 *
 * Usage :
 *   pnpm dev:complet
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT_API = 3011;
const PORT_SITE = 3012;

/** Un port libre se laisse prendre, puis se rend aussitôt. */
const libre = (port) =>
  new Promise((repondre) => {
    const essai = createServer();
    essai.once('error', () => repondre(false));
    essai.listen(port, () => essai.close(() => repondre(true)));
  });

for (const port of [PORT_API, PORT_SITE]) {
  if (!(await libre(port))) {
    console.error(
      `Le port ${port} est déjà pris : la plateforme complète tourne peut-être déjà dans un autre terminal.`,
    );
    process.exit(1);
  }
}

// L'API et le site lisent les contrats compilés (packages/contracts/dist).
// On les compile à chaque démarrage, et pas seulement quand ils manquent :
// après un `git pull`, une copie compilée plus ancienne que les sources
// prive le site des fonctions ajoutées depuis, et la page casse
// (« … is not a function ») (ADR-0387). La compilation prend quelques
// secondes.
const compilation = spawnSync('pnpm', ['--filter', '@teranga/contracts', 'build'], {
  cwd: racine,
  stdio: 'inherit',
});
if (compilation.status !== 0) process.exit(compilation.status ?? 1);

const serveurs = [];
let codeDeSortie = null;

/**
 * Un signal à tout le groupe d'un serveur : pnpm, et le serveur qu'il a
 * lancé. Le signal 0 ne fait que demander si le groupe tourne encore.
 */
const signaler = (p, signal) => {
  try {
    process.kill(-p.pid, signal);
    return true;
  } catch {
    return false;
  }
};
const enMarche = (p) => signaler(p, 0);

/**
 * Arrête les deux serveurs. On ne rend la main qu'une fois tout arrêté, pour
 * qu'une relance trouve ses ports libres ; au-delà de dix secondes, on force.
 */
function arreter(code) {
  if (codeDeSortie !== null) return;
  codeDeSortie = code;
  for (const p of serveurs) signaler(p, 'SIGTERM');
  const debut = Date.now();
  const attente = setInterval(() => {
    const restants = serveurs.filter(enMarche);
    if (restants.length > 0 && Date.now() - debut < 10_000) return;
    for (const p of restants) signaler(p, 'SIGKILL');
    clearInterval(attente);
    process.exit(codeDeSortie);
  }, 100);
}

function lancer(paquet, siArret, env) {
  // -s : pnpm se tait (ses bannières, et « Command failed » à l'arrêt) ; le
  // serveur garde sa voix.
  const p = spawn('pnpm', ['-s', '--filter', paquet, 'dev'], {
    cwd: racine,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
    // Son propre groupe, pour l'arrêter en entier.
    detached: true,
  });
  p.on('exit', (code) => {
    // Un serveur qui s'arrête seul arrête l'autre.
    if (codeDeSortie !== null) return;
    console.error(`\n${siArret}`);
    arreter(code || 1);
  });
  serveurs.push(p);
}

lancer('@teranga/api', 'L’API s’est arrêtée : le site s’arrête aussi.', {
  // Vide : la plateforme complète, quoi que dise .env, qui ne remplace pas
  // une variable déjà posée.
  CAMPAGNE_D_EVALUATION: '',
  PORT: String(PORT_API),
  // L'adresse du site : l'API accepte ses appels, et ses courriels y mènent.
  PUBLIC_WEB_URL: `http://localhost:${PORT_SITE}`,
});
lancer('@teranga/web', 'Le site s’est arrêté : l’API s’arrête aussi.', {
  WEB_PORT: String(PORT_SITE),
  NEXT_PUBLIC_API_URL: `http://localhost:${PORT_API}`,
  // Le serveur de la campagne écrit dans .next-dev : chacun son dossier.
  WEB_DIST_DIR: '.next-complet',
});

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => arreter(0));

console.log(
  `\nPlateforme complète : http://localhost:${PORT_SITE} (API sur le port ${PORT_API})\n`,
);
