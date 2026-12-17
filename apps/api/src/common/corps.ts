import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { json, raw } from 'express';
import {
  DOCUMENTS_PAR_LETTRE,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS_PER_APPLICATION,
  MAX_EMPLOYEE_DOCUMENT_BYTES,
  MAX_FICHIER_REMIS_BYTES,
  MAX_JUSTIFICATIF_BYTES,
  MAX_LETTRE_DE_DEMANDE_BYTES,
  MAX_REFERENCE_PDF_BYTES,
  MAX_SUPPORT_BYTES,
  MAX_VIDEO_LOCALE_BYTES,
  peut,
  type Capacite,
  type SessionUser,
} from '@teranga/contracts';
import { fermeeEnCampagne } from './campagne-ouverte';
import { fermeeSansCle } from './cle-exigee';
import { ProblemException } from './problem';
import { CANDIDATURES, CANDIDATURES_PAR_ADRESSE, adresseDuClient, type Limiteur } from './limiteur';
import { texteSainDansLeJson } from './texte-sain';

/* ────────────────────────────────────────────────────────────────
   Les corps de requête : qui peut envoyer quoi, avant d'en lire un octet.

   Un fichier ne se lit que sur la route qui l'attend, à la taille qu'elle
   attend, et seulement une fois l'envoyeur reconnu : une session ouverte
   (et l'habilitation ou le rôle de la route, pour les gros envois ; la
   route ouverte au compte en campagne), ou, pour la candidature publique,
   une adresse sous sa limite et une place libre. Ailleurs, un corps JSON
   d'un mégaoctet au plus. Les corps compressés ne se décompressent pas :
   la limite porte sur ce qui arrive. Chaque texte d'un corps JSON perd le
   caractère nul et les demi-caractères isolés, que la base refuse
   (ADR-0391).
   ──────────────────────────────────────────────────────────────── */

const UUID = '[0-9a-fA-F-]{36}';
const KO = 1024;
const MO = 1024 * KO;

/** Un fichier en base64 dans du JSON : un tiers de plus, et de quoi porter le reste. */
const enBase64 = (octets: number) => Math.ceil((octets * 4) / 3) + 4;
const MARGE_JSON = 64 * KO;

/** Les candidatures publiques traitées en même temps, par instance. */
const CANDIDATURES_SIMULTANEES = 3;

/** 'flux' : la route lit elle-même son corps, après les gardes (la vidéo d'une leçon). */
type Analyseur = 'json' | 'pdf' | 'binaire' | 'flux';

/** Ailleurs : un JSON d'un mégaoctet au plus. */
const LIMITE_AILLEURS = MO;

/**
 * Un corps arrive en entier en cinq minutes au plus : le délai que Node
 * tenait pour toutes les routes, et qui coupait l'envoi d'une vidéo lourde.
 * Il se tient désormais ici. La vidéo d'une leçon a le sien : une minute
 * sans un octet, quatre heures en tout (cf. `DELAIS_D_ENVOI`), ADR-0069.
 */
export const DELAI_DU_CORPS_MS = 5 * 60 * 1000;

/**
 * Un corps qui n'est pas arrivé en entier à temps : 408, et la connexion se
 * ferme. Écouter la fin du corps ne le met pas en lecture : il reste à qui
 * le lit, à son rythme.
 */
export function bornerLeCorps(req: Request, res: Response, delaiMs = DELAI_DU_CORPS_MS): void {
  if (req.complete) return;
  const minuterie = setTimeout(() => {
    if (req.complete) return;
    if (!res.headersSent) {
      res
        .status(408)
        .setHeader('Connection', 'close')
        .type('application/problem+json')
        .send(
          JSON.stringify({
            type: 'about:blank',
            title: 'Envoi trop lent',
            status: 408,
            code: 'request.timeout',
          }),
        );
    }
    res.once('finish', () => req.destroy());
  }, delaiMs);
  minuterie.unref();
  const lever = () => clearTimeout(minuterie);
  req.once('end', lever);
  res.once('close', lever);
}

interface Route {
  methode: 'POST' | 'PUT';
  chemin: RegExp;
  analyseur: Analyseur;
  limite: number;
  /** Qui l'emprunte : un compte (avec l'habilitation ou le rôle dits), ou le public. */
  acces: { session: true; capacite?: Capacite; role?: 'admin' } | { candidature: true };
}

export const ROUTES_A_FICHIER: Route[] = [
  {
    methode: 'POST',
    chemin: /^\/v1\/public\/jobs\/[A-Za-z0-9_-]{10,64}\/apply$/,
    analyseur: 'json',
    limite: MAX_DOCUMENTS_PER_APPLICATION * enBase64(MAX_DOCUMENT_BYTES) + MARGE_JSON,
    acces: { candidature: true },
  },
  {
    methode: 'POST',
    chemin: /^\/v1\/absence-requests$/,
    analyseur: 'json',
    limite: enBase64(MAX_JUSTIFICATIF_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    // Une demande de documents : jusqu'à trois lettres de demande (ADR-0189).
    methode: 'POST',
    chemin: /^\/v1\/document-requests$/,
    analyseur: 'json',
    limite: DOCUMENTS_PAR_LETTRE.length * enBase64(MAX_LETTRE_DE_DEMANDE_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    methode: 'POST',
    chemin: new RegExp(`^/v1/absence-requests/${UUID}/document$`),
    analyseur: 'json',
    limite: enBase64(MAX_JUSTIFICATIF_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    methode: 'POST',
    chemin: new RegExp(`^/v1/employees/${UUID}/documents$`),
    analyseur: 'json',
    limite: enBase64(MAX_EMPLOYEE_DOCUMENT_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    methode: 'PUT',
    chemin: new RegExp(`^/v1/employee-documents/${UUID}$`),
    analyseur: 'json',
    limite: enBase64(MAX_EMPLOYEE_DOCUMENT_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  // Signaler un changement : le passage à « Marié(e) » porte le certificat
  // de mariage, un PDF comme les pièces du dossier (ADR-0080).
  {
    methode: 'POST',
    chemin: /^\/v1\/profile-changes$/,
    analyseur: 'json',
    limite: enBase64(MAX_EMPLOYEE_DOCUMENT_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    methode: 'POST',
    chemin: new RegExp(`^/v1/document-requests/${UUID}/fichiers$`),
    analyseur: 'json',
    limite: enBase64(MAX_FICHIER_REMIS_BYTES) + MARGE_JSON,
    acces: { session: true },
  },
  {
    methode: 'POST',
    chemin: /^\/v1\/employees\/import$/,
    analyseur: 'binaire',
    limite: 12 * MO,
    acces: { session: true, capacite: 'personnel.gerer' },
  },
  // Les objectifs de l'année, importés par l'administration de la campagne
  // (ADR-0389) : le classeur ne se lit que pour un compte d'administration
  // (ADR-0391).
  {
    methode: 'POST',
    chemin: /^\/v1\/campagne\/administration\/objectifs\/import$/,
    analyseur: 'binaire',
    limite: 12 * MO,
    acces: { session: true, role: 'admin' },
  },
  {
    methode: 'PUT',
    chemin: /^\/v1\/reference-texts\/[^/]+$/,
    analyseur: 'json',
    limite: 8 * MO,
    acces: { session: true, capacite: 'textes' },
  },
  {
    methode: 'POST',
    chemin: /^\/v1\/reference-texts\/[^/]+\/pdf$/,
    analyseur: 'pdf',
    limite: MAX_REFERENCE_PDF_BYTES,
    acces: { session: true, capacite: 'textes' },
  },
  {
    methode: 'POST',
    chemin: new RegExp(`^/v1/academy/lessons/${UUID}/support$`),
    analyseur: 'pdf',
    limite: MAX_SUPPORT_BYTES,
    acces: { session: true, capacite: 'academy' },
  },
  {
    methode: 'PUT',
    chemin: new RegExp(`^/v1/academy/lessons/${UUID}/video/fichier$`),
    analyseur: 'flux',
    limite: MAX_VIDEO_LOCALE_BYTES,
    acces: { session: true, capacite: 'academy' },
  },
];

const analyseur = (a: Analyseur, limite: number): RequestHandler =>
  a === 'flux'
    ? (_req, _res, next) => next()
    : a === 'json'
      ? json({ limit: limite, inflate: false, reviver: texteSainDansLeJson })
      : a === 'pdf'
        ? raw({ type: 'application/pdf', limit: limite, inflate: false })
        : // Le classeur : c'est son contenu qui tranche, pas le type annoncé
          // (cf. le lecteur, qui reconnaît une archive en deux octets).
          raw({ type: () => true, limit: limite, inflate: false });

export interface Portier {
  limiteur: Limiteur;
  /** La session d'un cookie, ou null (cf. `AuthService.resolveSession`). */
  session: (jeton: string) => Promise<SessionUser | null>;
  cookie: string;
  /**
   * L'offre de ce lien reçoit des candidatures (cf. `ApplyService`) : sinon,
   * le dossier n'est pas lu (ADR-0290).
   */
  offreOuverte?: (slug: string) => Promise<boolean>;
}

const refus = (status: number, code: string, title: string, detail?: string) =>
  new ProblemException({ status, code, title, detail });

/**
 * La porte des corps. Refusé avant la lecture, le client reçoit sa réponse
 * et la connexion se ferme : ce qu'il voulait envoyer n'est pas attendu.
 */
export function porteDesCorps(portier: Portier): RequestHandler {
  const routes = ROUTES_A_FICHIER.map((r) => ({ ...r, lire: analyseur(r.analyseur, r.limite) }));
  const ailleurs = json({ limit: LIMITE_AILLEURS, inflate: false, reviver: texteSainDansLeJson });
  let candidaturesEnCours = 0;
  /** Une candidature à la fois par adresse : trois envois lents ne prennent pas toutes les places. */
  const enCoursParAdresse = new Map<string, number>();

  return (req: Request, res: Response, next: NextFunction) => {
    const refuser = (e: ProblemException) => {
      res.setHeader('Connection', 'close');
      next(e);
    };
    // Express route sans tenir compte de la casse ni d'une barre finale :
    // la porte lit le chemin de la même façon, sans quoi « …/Apply/ »
    // passerait à côté de ses limites et atteindrait la même route.
    const chemin = req.path.toLowerCase().replace(/\/+$/, '');
    const route = routes.find((r) => r.methode === req.method && r.chemin.test(chemin));
    // La vidéo d'une leçon tient ses propres délais. Refusée avant d'être
    // lue, sa connexion se ferme : le reste du fichier n'arrive pas pour
    // rien, Node le lirait sinon jusqu'au bout pour la réutiliser.
    if (route?.analyseur === 'flux') res.setHeader('Connection', 'close');
    else bornerLeCorps(req, res);
    if (!route) {
      // Annoncé trop gros, il ne se vide même pas : la réponse part tout de suite.
      if (Number(req.headers['content-length'] ?? 0) > LIMITE_AILLEURS) {
        refuser(refus(413, 'request.payload_too_large', 'Envoi trop volumineux'));
        return;
      }
      ailleurs(req, res, next);
      return;
    }
    void (async () => {
      // La taille annoncée, d'abord : rien à demander à la base pour ça.
      const longueur = Number(req.headers['content-length']);
      if (!req.headers['content-length'] || !Number.isFinite(longueur)) {
        return refuser(refus(411, 'request.length_required', 'Taille du fichier non annoncée'));
      }
      if (longueur > route.limite) {
        return refuser(refus(413, 'request.payload_too_large', 'Envoi trop volumineux'));
      }

      if ('session' in route.acces) {
        const jeton = (req.cookies as Record<string, string> | undefined)?.[portier.cookie];
        const user = jeton ? await portier.session(jeton) : null;
        if (!user) {
          return refuser(refus(401, 'auth.session_required', 'Authentification requise'));
        }
        if (
          (route.acces.capacite && !peut(user, route.acces.capacite)) ||
          (route.acces.role && user.role !== route.acces.role)
        ) {
          return refuser(
            refus(
              403,
              'auth.forbidden',
              'Vous n’avez pas les droits nécessaires pour cette action',
            ),
          );
        }
        // Sans sa clé d'accès, un compte d'administration ou de la DCH
        // n'envoie aucun fichier : la garde le refuserait après (ADR-0399).
        if (fermeeSansCle(user, chemin)) {
          return refuser(
            refus(
              403,
              'auth.cle_exigee',
              'Clé d’accès exigée',
              'Votre compte a des droits d’administration ou de la DCH : reconnectez-vous avec votre clé d’accès.',
            ),
          );
        }
        // Le compte en campagne n'a que l'évaluation annuelle : un fichier
        // pour une autre route ne se lit pas, la garde le refuserait après.
        if (fermeeEnCampagne(user, chemin)) {
          return refuser(
            refus(
              403,
              'campagne.hors_campagne',
              'Pendant la campagne, seule l’évaluation annuelle est ouverte',
            ),
          );
        }
        route.lire(req, res, next);
        return;
      }

      // La candidature publique : une adresse sous sa limite, toutes offres
      // confondues ; une offre qui reçoit des candidatures ; puis la limite
      // de l'adresse sur cette offre (ADR-0290). Tout cela avant de lire un
      // dossier qui pèse jusqu'à 35 Mo.
      const offre = req.path.split('/')[4]!;
      const adresse = adresseDuClient(req);
      const tropDeCandidatures = (verdict: { reessayerDans: number }) => {
        res.setHeader('Retry-After', String(verdict.reessayerDans));
        return refuser(
          refus(429, 'recruitment.too_many_requests', 'Trop de tentatives, réessayez plus tard'),
        );
      };
      const toutes = await portier.limiteur.compter(CANDIDATURES_PAR_ADRESSE, adresse);
      if (toutes.bloque) return tropDeCandidatures(toutes);
      if (portier.offreOuverte && !(await portier.offreOuverte(offre))) {
        return refuser(
          refus(410, 'recruitment.job_unavailable', "Cette offre n'accepte plus de candidatures"),
        );
      }
      const verdict = await portier.limiteur.compter(
        CANDIDATURES,
        `${adresse}|${offre.toLowerCase()}`,
      );
      if (verdict.bloque) return tropDeCandidatures(verdict);
      // Et une place : une candidature pèse jusqu'à 35 Mo une fois lue. Une
      // adresse n'en tient qu'une à la fois (ADR-0290).
      if ((enCoursParAdresse.get(adresse) ?? 0) > 0) {
        res.setHeader('Retry-After', '10');
        return refuser(
          refus(
            429,
            'recruitment.envoi_en_cours',
            'Une candidature est déjà en cours d’envoi depuis cette connexion',
            'Attendez la fin de l’envoi, puis réessayez.',
          ),
        );
      }
      if (candidaturesEnCours >= CANDIDATURES_SIMULTANEES) {
        res.setHeader('Retry-After', '10');
        return refuser(
          refus(
            503,
            'recruitment.occupe',
            'Trop de candidatures en cours, réessayez dans un instant',
          ),
        );
      }
      candidaturesEnCours += 1;
      enCoursParAdresse.set(adresse, (enCoursParAdresse.get(adresse) ?? 0) + 1);
      let libre = false;
      const liberer = () => {
        if (libre) return;
        libre = true;
        candidaturesEnCours -= 1;
        const reste = (enCoursParAdresse.get(adresse) ?? 1) - 1;
        if (reste > 0) enCoursParAdresse.set(adresse, reste);
        else enCoursParAdresse.delete(adresse);
      };
      res.once('finish', liberer);
      res.once('close', liberer);
      route.lire(req, res, next);
    })().catch(next);
  };
}
