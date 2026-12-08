import { JetonDApplication } from '../../common/microsoft-graph';
import type { Env } from '../../config/env';

/* ────────────────────────────────────────────────────────────────
   Les calendriers Microsoft 365, par l'API Microsoft Graph (ADR-0302).

   L'entretien fixé par le N+1 se crée dans le calendrier Outlook du N+1,
   l'agent invité : Exchange envoie l'invitation à l'agent depuis la boîte
   du N+1, comme une réunion créée dans Outlook, et l'entretien est dans les
   deux calendriers. Sur Teams, la réunion se crée avec son lien. Un
   déplacement met la réunion à jour, une annulation l'annule : Exchange
   prévient l'agent chaque fois.

   L'application enregistrée dans Entra ID a la permission d'application
   Calendars.ReadWrite, limitée aux boîtes du personnel (RBAC for
   Applications). Elle peut être celle des courriels, ou une application à
   part (GRAPH_CALENDRIERS_CLIENT_ID).
   ──────────────────────────────────────────────────────────────── */

/** Une réunion à mettre dans un calendrier. */
export interface Reunion {
  titre: string;
  /** Le texte de l'invitation, en HTML. */
  corps: string;
  debut: Date;
  fin: Date;
  /** Le lieu, en présentiel ; ignoré sur Teams. */
  lieu: string | null;
  teams: boolean;
  invite: { nom: string; email: string };
  /** Le même identifiant pour un nouvel essai : Graph ne crée pas deux fois la réunion. */
  transaction: string;
}

/** Ce que la plateforme fait dans le calendrier d'un organisateur (son adresse). */
export interface Calendriers {
  creer(organisateur: string, r: Reunion): Promise<{ id: string; lienTeams: string | null }>;
  modifier(organisateur: string, id: string, r: Reunion): Promise<{ lienTeams: string | null }>;
  annuler(organisateur: string, id: string, commentaire: string): Promise<void>;
}

const GRAPH = 'https://graph.microsoft.com/v1.0';

/** « 2026-12-15T10:00:00 » : un instant en UTC, comme Graph l'attend avec timeZone « UTC ». */
const enUtc = (d: Date) => d.toISOString().slice(0, 19);

/** La réunion telle que Graph la lit. D'un mode à l'autre, elle ne se modifie pas : elle se recrée. */
function evenement(r: Reunion) {
  return {
    subject: r.titre,
    body: { contentType: 'HTML', content: r.corps },
    start: { dateTime: enUtc(r.debut), timeZone: 'UTC' },
    end: { dateTime: enUtc(r.fin), timeZone: 'UTC' },
    ...(r.teams
      ? { isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' }
      : { location: { displayName: r.lieu ?? '' } }),
    attendees: [
      { emailAddress: { address: r.invite.email, name: r.invite.nom }, type: 'required' },
    ],
    allowNewTimeProposals: false,
  };
}

type EvenementLu = { id: string; onlineMeeting?: { joinUrl?: string | null } | null };

export class CalendriersGraph implements Calendriers {
  private readonly jeton: JetonDApplication;

  constructor(
    o: { tenantId: string; clientId: string; clientSecret: string },
    private readonly appeler: typeof fetch = fetch,
  ) {
    this.jeton = new JetonDApplication(o, appeler);
  }

  private async requete(methode: string, chemin: string, corps?: unknown): Promise<Response> {
    const r = await this.appeler(`${GRAPH}${chemin}`, {
      method: methode,
      headers: {
        authorization: `Bearer ${await this.jeton.valeur()}`,
        'content-type': 'application/json',
      },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 401) this.jeton.oublier();
    return r;
  }

  private async refus(r: Response, quoi: string): Promise<never> {
    const detail = await r.text().catch(() => '');
    throw new Error(
      `Microsoft Graph : ${quoi} refusée (${r.status}) ${detail.slice(0, 200)}`.trim(),
    );
  }

  private evenements = (organisateur: string) =>
    `/users/${encodeURIComponent(organisateur)}/events`;

  async creer(organisateur: string, r: Reunion): Promise<{ id: string; lienTeams: string | null }> {
    const reponse = await this.requete('POST', this.evenements(organisateur), {
      ...evenement(r),
      transactionId: r.transaction,
    });
    if (reponse.status !== 201) return this.refus(reponse, 'création de la réunion');
    const lu = (await reponse.json()) as EvenementLu;
    let lienTeams = lu.onlineMeeting?.joinUrl ?? null;
    // Le lien de la réunion Teams peut arriver un instant après la réunion.
    if (r.teams && !lienTeams) lienTeams = await this.lienTeams(organisateur, lu.id);
    return { id: lu.id, lienTeams };
  }

  async modifier(
    organisateur: string,
    id: string,
    r: Reunion,
  ): Promise<{ lienTeams: string | null }> {
    const reponse = await this.requete(
      'PATCH',
      `${this.evenements(organisateur)}/${encodeURIComponent(id)}`,
      evenement(r),
    );
    if (reponse.status !== 200) return this.refus(reponse, 'modification de la réunion');
    const lu = (await reponse.json()) as EvenementLu;
    return { lienTeams: lu.onlineMeeting?.joinUrl ?? null };
  }

  async annuler(organisateur: string, id: string, commentaire: string): Promise<void> {
    const reponse = await this.requete(
      'POST',
      `${this.evenements(organisateur)}/${encodeURIComponent(id)}/cancel`,
      { comment: commentaire },
    );
    // Déjà supprimée du calendrier : il n'y a plus rien à annuler.
    if (reponse.status === 404) return;
    if (reponse.status !== 202) return this.refus(reponse, 'annulation de la réunion');
  }

  private async lienTeams(organisateur: string, id: string): Promise<string | null> {
    const reponse = await this.requete(
      'GET',
      `${this.evenements(organisateur)}/${encodeURIComponent(id)}?$select=onlineMeeting`,
    );
    if (!reponse.ok) return null;
    const lu = (await reponse.json()) as EvenementLu;
    return lu.onlineMeeting?.joinUrl ?? null;
  }
}

/**
 * Les calendriers que la configuration demande ; `null` : pas de calendrier,
 * l'invitation part par courriel. Les tests n'appellent jamais Microsoft 365.
 */
export function calendriersDepuisEnv(env: Env): Calendriers | null {
  if (env.NODE_ENV === 'test' || env.CALENDRIERS !== 'graph') return null;
  return new CalendriersGraph({
    tenantId: env.GRAPH_TENANT_ID!,
    clientId: env.GRAPH_CALENDRIERS_CLIENT_ID ?? env.GRAPH_CLIENT_ID!,
    clientSecret: env.GRAPH_CALENDRIERS_CLIENT_SECRET ?? env.GRAPH_CLIENT_SECRET!,
  });
}
