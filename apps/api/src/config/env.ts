import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import { resolve } from 'node:path';
import { config as dotenv } from 'dotenv';
import { z } from 'zod';

/** La clé de développement publiée dans `.env.example` : connue de tous. */
const CLE_DE_DEVELOPPEMENT = 'mfM8qEsFfS1lIiWvm8hrM8zqi+O/PFhzPku1whgaMoU=';

/**
 * Une entrée de `trust proxy` : une adresse, un réseau, ou un nom qu'Express
 * connaît. Un réseau trop large (0.0.0.0/0, ::/0) croirait l'en-tête de
 * n'importe quel client, et ses limites tomberaient (ADR-0288) : au moins un
 * /8 en IPv4, un /7 en IPv6 (les adresses locales uniques, fc00::/7).
 */
const procheDeConfiance = (v: string) => {
  if (['loopback', 'linklocal', 'uniquelocal'].includes(v)) return true;
  const [adresse, masque, ...reste] = v.split('/');
  const version = isIP(adresse ?? '');
  if (version === 0 || reste.length > 0) return false;
  if (masque === undefined) return true;
  if (!/^\d{1,3}$/.test(masque)) return false;
  const bits = Number(masque);
  return version === 4 ? bits >= 8 && bits <= 32 : bits >= 7 && bits <= 128;
};

/**
 * Le site n'est servi qu'à cette machine ou au réseau du bureau : localhost,
 * 127.0.0.0/8, ::1, *.localhost, 10/8, 172.16/12, 192.168/16.
 */
const siteLocal = (url: string) => {
  const hote = new URL(url).hostname.replace(/^\[|\]$/g, '');
  if (hote === 'localhost' || hote.endsWith('.localhost') || hote === '::1') return true;
  if (isIP(hote) !== 4) return false;
  const [a, b] = hote.split('.').map(Number) as [number, number];
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
};

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3001),
    /** Rôle propriétaire : migrations uniquement (bypasse la RLS). */
    DATABASE_URL: z.string().min(1),
    /** Rôle applicatif non-owner : tout le runtime (soumis à la RLS, ADR-0002). */
    APP_DATABASE_URL: z.string().min(1),
    /**
     * Connexions ouvertes par instance de l'API (ADR-0067). Le total de
     * toutes les instances reste sous le plafond de la base.
     */
    DB_POOL_MAX: z.coerce.number().int().min(2).max(100).default(10),
    /** Sans activité pendant ce délai, la session se ferme : trois jours. */
    SESSION_INACTIVITE_HEURES: z.coerce.number().int().min(1).default(72),
    /** Même active, une session ne dure pas plus : trente jours, puis on se reconnecte. */
    SESSION_DUREE_MAX_JOURS: z.coerce.number().int().min(1).default(30),
    /** Clé AES-256 (32 octets base64) pour le chiffrement applicatif des champs sensibles. */
    DATA_ENCRYPTION_KEY: z.string().min(40),
    COOKIE_SECURE: z
      .string()
      .default('false')
      .transform((v) => v === 'true'),
    /**
     * Créer une organisation depuis la page publique d'inscription. Fermé par
     * défaut : sans cela, n'importe qui pouvait ouvrir une « APIX S.A » et
     * publier des offres sur le vrai domaine. La toute première organisation
     * d'une base vide se crée toujours (installation).
     */
    INSCRIPTION_OUVERTE: z
      .string()
      .default('false')
      .transform((v) => v === 'true'),
    /**
     * Le mode campagne (ADR-0211) : l'année de l'évaluation annuelle que la
     * plateforme montre seule à ses agents. Vide : la plateforme complète.
     */
    CAMPAGNE_D_EVALUATION: z
      .string()
      .regex(/^(20\d\d)?$/, 'Une année, comme 2026, ou rien')
      .optional()
      .transform((v) => (v ? Number(v) : null)),
    /**
     * Derrière un reverse proxy : les proxys dont on croit l'en-tête
     * X-Forwarded-For, pour que req.ip soit l'adresse du client et non celle
     * du proxy. Un nombre de sauts ('2'), ou une liste d'adresses, de réseaux
     * et de noms Express ('loopback, 10.0.0.0/8'). 'false' : l'API est
     * exposée directement. 'true' est refusé : il croirait n'importe quel
     * en-tête, que le client écrit lui-même. Obligatoire en production.
     */
    TRUST_PROXY: z
      .string()
      .default('')
      .transform((v) => v.trim())
      .refine(
        (v) =>
          v === '' ||
          v === 'false' ||
          /^\d+$/.test(v) ||
          v
            .split(',')
            .map((x) => x.trim())
            .every(procheDeConfiance),
        {
          message:
            "TRUST_PROXY : un nombre de sauts, une liste d'adresses ou de réseaux, ou 'false'",
        },
      )
      .transform((v): string | number | false | undefined =>
        v === ''
          ? undefined
          : v === 'false'
            ? false
            : /^\d+$/.test(v)
              ? Number(v)
              : v
                  .split(',')
                  .map((x) => x.trim())
                  .join(','),
      ),
    /**
     * APIX Academy, stockage vidéo LOCAL (développement, démonstration) : le
     * répertoire des fichiers. Par défaut `apps/api/var/academy-media`.
     */
    ACADEMY_MEDIA_DIR: z.string().min(1).optional(),
    /**
     * L'adresse publique de l'application web, celle que porte le QR code d'un
     * certificat, pour qu'un tiers le vérifie. En production : l'URL réelle.
     */
    PUBLIC_WEB_URL: z.string().url().default('http://localhost:3002'),
    /**
     * D'autres sites qui appellent l'API avec la session de leurs visiteurs,
     * en plus de PUBLIC_WEB_URL : des origines (« https://rh.apix.sn »)
     * séparées par des virgules. Aucune par défaut.
     */
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      )
      .refine((liste) => liste.every((o) => /^https?:\/\/[^/\s]+$/.test(o)), {
        message: 'CORS_ORIGINS : des origines « https://hote » séparées par des virgules',
      }),
    /**
     * Comment partent les courriels. 'smtp' : un serveur SMTP (Mailpit en
     * développement, qui les garde tous sans rien envoyer au dehors) ;
     * 'graph' : Microsoft 365, par l'API Microsoft Graph ; 'aucun' : rien ne
     * part, les liens se transmettent à la main. Par défaut : 'smtp' en
     * développement (Mailpit, localhost:1025), 'aucun' ailleurs.
     */
    MAIL_TRANSPORT: z.enum(['aucun', 'smtp', 'graph']).optional(),
    /** L'expéditeur, tel que le destinataire le lit : « Capital Humain <rh@apix.sn> ». */
    MAIL_FROM: z.string().min(3).default('Capital Humain <rh@localhost>'),
    SMTP_HOST: z.string().min(1).default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    /** 'true' : TLS dès la connexion (port 465). Sinon STARTTLS si le serveur le propose. */
    SMTP_SECURE: z
      .string()
      .default('false')
      .transform((v) => v === 'true'),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    /**
     * Microsoft 365 : une application enregistrée dans Entra ID, avec la
     * permission d'application Mail.Send limitée à la boîte qui envoie.
     */
    GRAPH_TENANT_ID: z.string().min(1).optional(),
    GRAPH_CLIENT_ID: z.string().min(1).optional(),
    GRAPH_CLIENT_SECRET: z.string().min(1).optional(),
    /** La boîte qui envoie (rh@apix.sn) ; par défaut, l'adresse de MAIL_FROM. */
    GRAPH_SENDER: z.string().min(3).optional(),
    /**
     * Les calendriers (ADR-0302). 'graph' : l'entretien fixé par le N+1 se
     * crée dans son calendrier Microsoft 365, l'agent invité, et peut se
     * tenir sur Teams ; il faut à l'application la permission Calendars.ReadWrite.
     * 'aucun' (par défaut) : l'invitation part par courriel (ADR-0301).
     */
    CALENDRIERS: z.enum(['aucun', 'graph']).default('aucun'),
    /**
     * Une application à part pour les calendriers, dans le même tenant ;
     * par défaut, celle des courriels (GRAPH_CLIENT_ID).
     */
    GRAPH_CALENDRIERS_CLIENT_ID: z.string().min(1).optional(),
    GRAPH_CALENDRIERS_CLIENT_SECRET: z.string().min(1).optional(),
  })
  .refine((e) => e.NODE_ENV !== 'production' || e.TRUST_PROXY !== undefined, {
    message:
      "TRUST_PROXY doit être réglé en production : les proxys devant l'API, ou 'false' si elle est exposée directement",
    path: ['TRUST_PROXY'],
  })
  .refine(
    (e) =>
      e.MAIL_TRANSPORT !== 'graph' ||
      Boolean(e.GRAPH_TENANT_ID && e.GRAPH_CLIENT_ID && e.GRAPH_CLIENT_SECRET),
    {
      message:
        'MAIL_TRANSPORT=graph : GRAPH_TENANT_ID, GRAPH_CLIENT_ID et GRAPH_CLIENT_SECRET sont requis',
      path: ['MAIL_TRANSPORT'],
    },
  )
  .refine(
    (e) =>
      e.CALENDRIERS !== 'graph' ||
      Boolean(
        e.GRAPH_TENANT_ID &&
        (e.GRAPH_CALENDRIERS_CLIENT_ID
          ? e.GRAPH_CALENDRIERS_CLIENT_SECRET
          : e.GRAPH_CLIENT_ID && e.GRAPH_CLIENT_SECRET),
      ),
    {
      message:
        'CALENDRIERS=graph : GRAPH_TENANT_ID, et GRAPH_CALENDRIERS_CLIENT_ID et _SECRET (ou GRAPH_CLIENT_ID et _SECRET) sont requis',
      path: ['CALENDRIERS'],
    },
  )
  // La clé publiée ne chiffre que des données d'essai : refusée en
  // production, et dès que le site sort de la machine ou du bureau, même
  // si NODE_ENV a été oublié (ADR-0288).
  .refine(
    (e) =>
      e.DATA_ENCRYPTION_KEY !== CLE_DE_DEVELOPPEMENT ||
      (e.NODE_ENV !== 'production' && siteLocal(e.PUBLIC_WEB_URL)),
    {
      message:
        'DATA_ENCRYPTION_KEY : la clé de développement est publique, en générer une (openssl rand -base64 32)',
      path: ['DATA_ENCRYPTION_KEY'],
    },
  )
  // En production, rien ne passe en clair sur le réseau, et rien ne s'ouvre
  // par défaut : l'API refuse de démarrer plutôt que de tourner mal réglée.
  .refine((e) => e.NODE_ENV !== 'production' || e.COOKIE_SECURE, {
    message: 'COOKIE_SECURE doit valoir true en production : la session ne passe qu’en HTTPS',
    path: ['COOKIE_SECURE'],
  })
  .refine((e) => e.NODE_ENV !== 'production' || e.PUBLIC_WEB_URL.startsWith('https://'), {
    message: 'PUBLIC_WEB_URL doit être en https:// en production',
    path: ['PUBLIC_WEB_URL'],
  })
  .refine(
    (e) => e.NODE_ENV !== 'production' || e.CORS_ORIGINS.every((o) => o.startsWith('https://')),
    {
      message: 'CORS_ORIGINS : seulement des origines https:// en production',
      path: ['CORS_ORIGINS'],
    },
  )
  .refine((e) => e.NODE_ENV !== 'production' || !e.INSCRIPTION_OUVERTE, {
    message:
      'INSCRIPTION_OUVERTE ne peut pas être ouverte en production : n’importe qui créerait une organisation',
    path: ['INSCRIPTION_OUVERTE'],
  });

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/** Charge .env depuis la racine du monorepo (ou le cwd), puis valide. */
export function loadEnv(): Env {
  if (cached) return cached;
  for (const candidate of [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(__dirname, '../../../../.env'),
  ]) {
    if (existsSync(candidate)) {
      dotenv({ path: candidate });
      break;
    }
  }
  cached = envSchema.parse(process.env);
  return cached;
}
