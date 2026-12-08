import { Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { pourLeJournal } from '../../common/problem';
import { TenantDb, type Tx } from '../../db/tenant-db';
import { annoncerLEntretien, type ChangementDEntretien } from '../campagne/entretien';
import type { ExpediteurCourriels } from '../courriels/expediteur';
import type { Calendriers, Reunion } from './graph';

/* ────────────────────────────────────────────────────────────────
   L'entretien dans le calendrier Outlook du N+1 (ADR-0302).

   Les calendriers branchés, un entretien fixé, déplacé ou annulé (ADR-0301)
   ne part plus en invitation par courriel : il se met dans le calendrier du
   N+1, l'agent invité, juste après le geste. Exchange envoie l'invitation,
   la mise à jour ou l'annulation à l'agent.

   Si Microsoft 365 refuse ou ne répond pas, l'entretien reste fixé et
   l'invitation part par courriel, comme sans calendriers : personne n'est
   laissé sans nouvelles. La page du N+1 le dit. Les changements suivants de
   cet entretien partent aussi par courriel, pour que l'invitation reçue
   suive, jusqu'à l'annulation. Un entretien resté « à faire » (une API
   arrêtée juste après le geste) se rattrape à la veille.
   ──────────────────────────────────────────────────────────────── */

/** Ce que la synchronisation lit d'un entretien, sous le verrou de sa ligne. */
type AFaire = {
  id: string;
  annee: number;
  debut: string;
  duree: number;
  mode: 'presentiel' | 'teams';
  lieu: string | null;
  annule: boolean;
  version: number;
  changement: ChangementDEntretien;
  evenement_id: string | null;
  evenement_organisateur: string | null;
  evenement_mode: 'presentiel' | 'teams' | null;
  agent: string;
  agent_email: string | null;
  n1: string;
  n1_email: string | null;
};

/** Le texte de l'invitation, que l'agent et le N+1 lisent dans Outlook. */
const corpsDeLInvitation = (x: AFaire, portail: string) =>
  `<p>Entretien annuel d’évaluation ${x.annee} de ${echapper(x.agent)}, avec ${echapper(x.n1)} (N+1).</p>` +
  `<p>L’auto-évaluation et la fiche d’évaluation se lisent sur la plateforme : <a href="${portail}/evaluation-annuelle">${portail}/evaluation-annuelle</a></p>`;

const echapper = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class CalendriersDesEntretiens {
  private readonly logger = new Logger('Calendriers');

  constructor(
    private readonly db: TenantDb,
    private readonly calendriers: Calendriers | null,
    private readonly expediteur: ExpediteurCourriels | null | undefined,
    private readonly portail: string,
  ) {}

  /** Les calendriers Microsoft 365 branchés : l'entretien va dans le calendrier du N+1. */
  get actif(): boolean {
    return this.calendriers !== null;
  }

  /**
   * Le changement de l'entretien, dans la transaction du geste. Il est à
   * mettre dans le calendrier du N+1 : la synchronisation suit, une fois le
   * geste validé. Si l'invitation est déjà partie par courriel, faute de
   * Microsoft 365, le changement part aussi par courriel.
   */
  async noter(
    tx: Tx,
    tenantId: string,
    entretienId: string,
    changement: ChangementDEntretien,
  ): Promise<void> {
    const { rows } = await tx.execute<{ calendrier: string | null }>(sql`
      SELECT calendrier FROM entretiens WHERE id = ${entretienId}`);
    if (rows[0]?.calendrier !== 'echec') {
      await tx.execute(sql`
        UPDATE entretiens
           SET calendrier = 'a_faire', calendrier_changement = ${changement},
               calendrier_erreur = NULL
         WHERE id = ${entretienId}`);
      return;
    }
    await annoncerLEntretien(tx, this.expediteur, tenantId, entretienId, changement);
    // L'invitation par courriel annulée, l'entretien fixé à nouveau repasse par Outlook.
    if (changement === 'annule') {
      await tx.execute(sql`
        UPDATE entretiens SET calendrier = NULL, calendrier_changement = NULL
         WHERE id = ${entretienId}`);
    }
  }

  /**
   * Met le calendrier du N+1 à jour pour l'entretien `entretienId`, s'il
   * est à faire. Microsoft 365 refuse ou ne répond pas : l'invitation part
   * par courriel. Vrai quand le calendrier est à jour.
   */
  async synchroniser(tenantId: string, entretienId: string): Promise<boolean> {
    const calendriers = this.calendriers;
    if (!calendriers) return false;
    return this.db.withTenant({ tenantId }, async (tx) => {
      const { rows } = await tx.execute<AFaire>(sql`
        SELECT e.id, f.annee, e.debut::text AS debut, e.duree, e.mode, e.lieu,
               e.annule_le IS NOT NULL AS annule, e.version,
               COALESCE(e.calendrier_changement, 'fixe') AS changement,
               e.evenement_id, e.evenement_organisateur, e.evenement_mode,
               pa.given_name || ' ' || pa.family_name AS agent, a.work_email AS agent_email,
               p1.given_name || ' ' || p1.family_name AS n1, n1.work_email AS n1_email
          FROM entretiens e
          JOIN fiches_entretien f ON f.id = e.fiche_id
          JOIN employees a ON a.id = f.employee_id
          JOIN persons pa ON pa.id = a.person_id
          JOIN employees n1 ON n1.id = e.par_employee_id
          JOIN persons p1 ON p1.id = n1.person_id
         WHERE e.id = ${entretienId} AND e.calendrier = 'a_faire'
           FOR UPDATE OF e SKIP LOCKED`);
      const x = rows[0];
      // Fait entre-temps, ou en cours ailleurs.
      if (!x) return true;
      try {
        await this.appliquer(tx, calendriers, x);
        return true;
      } catch (e) {
        const erreur = ((e as Error).message || 'Microsoft 365 ne répond pas').slice(0, 500);
        this.logger.warn(`Entretien ${x.id} : calendrier Outlook non mis à jour : ${erreur}`);
        // L'invitation part par courriel : personne ne reste sans nouvelles.
        // L'entretien continue par courriel, sauf s'il est annulé.
        await tx.execute(sql`
          UPDATE entretiens
             SET calendrier = ${x.changement === 'annule' ? null : 'echec'},
                 calendrier_erreur = ${erreur}
           WHERE id = ${x.id}`);
        await annoncerLEntretien(tx, this.expediteur, tenantId, x.id, x.changement, {
          forcer: true,
        });
        return false;
      }
    });
  }

  /** La réunion créée, mise à jour, recréée ou annulée dans le calendrier du N+1. */
  private async appliquer(tx: Tx, calendriers: Calendriers, x: AFaire): Promise<void> {
    if (x.annule) {
      if (x.evenement_id && x.evenement_organisateur) {
        await calendriers.annuler(
          x.evenement_organisateur,
          x.evenement_id,
          'L’entretien d’évaluation est annulé.',
        );
      }
      await tx.execute(sql`
        UPDATE entretiens
           SET calendrier = 'fait', evenement_id = NULL, evenement_organisateur = NULL,
               evenement_mode = NULL, lien_teams = NULL
         WHERE id = ${x.id}`);
      return;
    }
    if (!x.n1_email || !x.agent_email) {
      throw new Error('Adresse professionnelle manquante pour la réunion');
    }
    const debut = new Date(x.debut);
    const reunion: Reunion = {
      titre: `Entretien d’évaluation ${x.annee} · ${x.agent}`,
      corps: corpsDeLInvitation(x, this.portail.replace(/\/$/, '')),
      debut,
      fin: new Date(debut.getTime() + x.duree * 60_000),
      lieu: x.lieu,
      teams: x.mode === 'teams',
      invite: { nom: x.agent, email: x.agent_email },
      transaction: `${x.id}-${x.version}`,
    };
    // La même réunion, dans le même calendrier, sur le même mode : elle se met à jour.
    if (x.evenement_id && x.evenement_organisateur === x.n1_email && x.evenement_mode === x.mode) {
      const { lienTeams } = await calendriers.modifier(x.n1_email, x.evenement_id, reunion);
      await tx.execute(sql`
        UPDATE entretiens
           SET calendrier = 'fait', lien_teams = COALESCE(${lienTeams}, lien_teams)
         WHERE id = ${x.id}`);
      return;
    }
    // Sinon, l'ancienne s'annule et une nouvelle se crée : un autre N+1, ou
    // Teams qui devient présentiel (Outlook ne retire pas une réunion Teams).
    if (x.evenement_id && x.evenement_organisateur) {
      await calendriers.annuler(
        x.evenement_organisateur,
        x.evenement_id,
        'L’entretien d’évaluation est déplacé : une nouvelle invitation suit.',
      );
      await tx.execute(sql`
        UPDATE entretiens
           SET evenement_id = NULL, evenement_organisateur = NULL, evenement_mode = NULL,
               lien_teams = NULL
         WHERE id = ${x.id}`);
    }
    const { id, lienTeams } = await calendriers.creer(x.n1_email, reunion);
    await tx.execute(sql`
      UPDATE entretiens
         SET calendrier = 'fait', evenement_id = ${id}, evenement_organisateur = ${x.n1_email},
             evenement_mode = ${x.mode}, lien_teams = ${lienTeams}
       WHERE id = ${x.id}`);
  }

  /**
   * À la veille : les entretiens restés à faire depuis plus de deux minutes
   * (une API arrêtée juste après le geste) se synchronisent.
   */
  async rattraper(tx: Tx, tenantId: string): Promise<void> {
    if (!this.calendriers) return;
    const { rows } = await tx.execute<{ id: string }>(sql`
      SELECT id FROM entretiens
       WHERE calendrier = 'a_faire' AND updated_at < now() - interval '2 minutes'
       ORDER BY updated_at LIMIT 20`);
    for (const { id } of rows) {
      try {
        await this.synchroniser(tenantId, id);
      } catch (e) {
        this.logger.error(`Entretien ${id}`, pourLeJournal(e));
      }
    }
  }
}
