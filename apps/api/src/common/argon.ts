import { availableParallelism } from 'node:os';
import { hash, verify } from '@node-rs/argon2';
import { problem } from './problem';

/* ────────────────────────────────────────────────────────────────
   Les calculs de mot de passe, à tour de rôle (ADR-0392).

   Un calcul Argon2 prend 19 Mio de mémoire et un cœur pendant plusieurs
   dizaines de millisecondes : c'est ce qui le rend coûteux à deviner. Cent
   connexions lancées en même temps en demandaient près de 2 Gio d'un coup,
   et la machine tombait pour tout le monde. Ici, quelques calculs à la fois
   (un par cœur, entre 2 et 8) ; les suivants attendent leur tour, et au-delà
   d'une file de 64, la réponse part tout de suite : réessayer dans un instant.
   ──────────────────────────────────────────────────────────────── */

const EN_MEME_TEMPS = Math.max(2, Math.min(8, availableParallelism()));
const EN_ATTENTE_MAX = 64;

let enCours = 0;
const file: (() => void)[] = [];

async function aSonTour<T>(calcul: () => Promise<T>): Promise<T> {
  if (enCours < EN_MEME_TEMPS) {
    enCours += 1;
  } else {
    if (file.length >= EN_ATTENTE_MAX) {
      problem(503, 'auth.occupe', 'Trop de connexions en même temps, réessayez dans un instant');
    }
    // La place se transmet de main en main : le compte ne redescend pas.
    await new Promise<void>((place) => file.push(place));
  }
  try {
    return await calcul();
  } finally {
    const suivant = file.shift();
    if (suivant) suivant();
    else enCours -= 1;
  }
}

/** L'empreinte d'un mot de passe (Argon2id, réglages par défaut). */
export const argonHash = (motDePasse: string): Promise<string> => aSonTour(() => hash(motDePasse));

/** Le mot de passe correspond-il à l'empreinte ? */
export const argonVerify = (empreinte: string, motDePasse: string): Promise<boolean> =>
  aSonTour(() => verify(empreinte, motDePasse));

/** Pour les tests : les calculs en cours et ceux qui attendent. */
export const occupation = () => ({ enCours, enAttente: file.length, max: EN_MEME_TEMPS });
