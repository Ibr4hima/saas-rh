import type { Problem } from '@teranga/contracts';

// Sans barre finale : l'adresse se change à la main dans les réglages, et
// « //v1 » ne mènerait nulle part (ADR-0452).
const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail ?? problem.title);
  }
}

/** Client API unique : cookies de session inclus, erreurs RFC 9457 typées. */
export async function api<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    keepalive?: boolean;
    /**
     * Un relevé automatique (la cloche, les compteurs) : il ne compte pas
     * comme une activité, et ne garde pas la session ouverte.
     */
    arrierePlan?: boolean;
    /** D'autres en-têtes : `If-Match`, la version d'une saisie (ADR-0395). */
    entetes?: Record<string, string>;
  } = {},
): Promise<T> {
  // Un fichier part TEL QUEL, avec son propre type. L'encoder en base64 dans
  // du JSON ajouterait un tiers de volume à l'aller et autant de travail au
  // retour — sensible dès quelques mégaoctets, inacceptable à quatre-vingts.
  const binaire = options.body instanceof Blob;
  const res = await fetch(`${API_BASE}/v1${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    signal: options.signal ?? delaiDe(binaire, options.keepalive),
    // Une requête qui doit partir même si l'onglet se ferme.
    keepalive: options.keepalive,
    headers: {
      ...(binaire
        ? { 'Content-Type': (options.body as Blob).type || 'application/octet-stream' }
        : options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
      ...(options.arrierePlan ? { 'X-Arriere-Plan': '1' } : {}),
      ...options.entetes,
    },
    body: binaire
      ? (options.body as Blob)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  if (!res.ok) throw await erreurDe(res);
  // Un corps VIDE est une réponse valable, et pas seulement en 204 : une route
  // qui ne rend rien — un enregistrement, une suppression — répond 200 sans
  // contenu, et `res.json()` lève alors une erreur de syntaxe que l'appelant
  // prend pour une panne. L'écran affichait « Enregistrement impossible »
  // après un enregistrement réussi.
  const corps = await res.text();
  return (corps ? JSON.parse(corps) : undefined) as T;
}

/**
 * Ce que dit une réponse qui n'est pas celle de l'API (une passerelle, un
 * équilibreur qui répond à sa place) : une phrase, plutôt que « Erreur 502 »
 * (ADR-0394).
 */
function titreSansCorps(status: number): string {
  if (status === 429) return 'Trop de demandes à la fois : réessayez dans un instant.';
  if (status === 413) return 'L’envoi est trop volumineux.';
  if (status === 408 || status >= 500) return 'Le serveur ne répond pas pour l’instant.';
  return `Erreur ${status}`;
}

/** L'erreur d'une réponse refusée, telle que l'API l'a dite ; à défaut, son statut. */
export async function erreurDe(res: Response): Promise<ApiError> {
  try {
    return new ApiError((await res.json()) as Problem);
  } catch {
    return new ApiError({
      type: 'about:blank',
      title: titreSansCorps(res.status),
      status: res.status,
    });
  }
}

export function isUnauthorized(err: unknown): boolean {
  return err instanceof ApiError && err.problem.status === 401;
}

/**
 * Le temps qu'une requête peut prendre : passé ce délai, elle échoue comme
 * un réseau coupé, et la page propose de réessayer au lieu d'attendre sans
 * fin (ADR-0396). Un fichier envoyé a plus de temps ; une requête qui doit
 * partir avec l'onglet fermé n'en a pas.
 */
function delaiDe(binaire: boolean, keepalive?: boolean): AbortSignal | undefined {
  if (keepalive || typeof AbortSignal.timeout !== 'function') return undefined;
  return AbortSignal.timeout(binaire ? 120_000 : 30_000);
}

/**
 * Un échec qui peut passer : le réseau, le serveur, l'attente. Un refus
 * (droits, périmètre, saisie invalide, session) ne change pas en réessayant.
 */
export function echecPassager(erreur: unknown): boolean {
  if (!(erreur instanceof ApiError)) return true;
  const s = erreur.problem.status;
  return s >= 500 || s === 408 || s === 429;
}

/** URL absolue d'une route API — pour les téléchargements directs (PDF…). */
export function apiUrl(path: string): string {
  return `${API_BASE}/v1${path}`;
}
