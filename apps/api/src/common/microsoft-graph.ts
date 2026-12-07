/* ────────────────────────────────────────────────────────────────
   Le jeton d'une application enregistrée dans Entra ID (Microsoft 365),
   pour l'API Microsoft Graph : les courriels (ADR-0015) et les calendriers
   (ADR-0302). Le flux « client credentials » : un secret d'application,
   révocable, jamais le mot de passe d'une boîte.
   ──────────────────────────────────────────────────────────────── */

export class JetonDApplication {
  private jeton: { valeur: string; expire: number } | null = null;

  constructor(
    private readonly o: { tenantId: string; clientId: string; clientSecret: string },
    private readonly appeler: typeof fetch = fetch,
  ) {}

  /** Un jeton valide, gardé jusqu'à une minute de son expiration. */
  async valeur(): Promise<string> {
    if (this.jeton && this.jeton.expire > Date.now() + 60_000) return this.jeton.valeur;
    const r = await this.appeler(
      `https://login.microsoftonline.com/${encodeURIComponent(this.o.tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.o.clientId,
          client_secret: this.o.clientSecret,
          scope: 'https://graph.microsoft.com/.default',
          grant_type: 'client_credentials',
        }).toString(),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!r.ok) throw new Error(`Microsoft Entra : jeton refusé (${r.status})`);
    const j = (await r.json()) as { access_token: string; expires_in: number };
    this.jeton = { valeur: j.access_token, expire: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  /** Graph a refusé le jeton : le suivant se redemande. */
  oublier(): void {
    this.jeton = null;
  }
}
