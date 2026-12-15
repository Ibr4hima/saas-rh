/**
 * Remettre à zéro les fiches de la campagne d'une année, pour recommencer
 * après des essais (ADR-0270) : l'auto-évaluation, l'évaluation du N+1 et
 * la partie réservée, la validation de l'agent, les commentaires du N+2 et
 * la transmission à la DCH. Avec toutes les fiches, l'évaluation des N+1 de
 * l'année repart aussi de zéro : ses réponses et les comptes de chaque N+1
 * s'effacent, et les agents peuvent de nouveau évaluer leur N+1 (ADR-0343).
 *
 *   pnpm campagne:reinitialiser                   essai à blanc : rien ne change
 *   pnpm campagne:reinitialiser --confirmer       remet les fiches à zéro
 *   --agent <adresse>                             la fiche d'un seul agent : son adresse
 *                                                 professionnelle, ou celle de son compte
 *   --annee <AAAA>                                une autre année que celle de la campagne
 *   --organisation <identifiant>                  quand la base en compte plusieurs
 *
 * Gardé : les objectifs de l'année, l'évaluateur choisi par
 * l'administration, les dates de la campagne et de l'évaluation des N+1,
 * les comptes. Le journal d'audit garde la trace de la remise à zéro, avec
 * ce que la fiche contenait ; les réponses anonymes de l'évaluation des N+1
 * n'y passent pas (ADR-0328). Le bouton « Remettre à zéro » de
 * l'administration efface la même chose, une fiche à la fois (ADR-0271).
 *
 * Avec `--agent`, l'évaluation des N+1 ne bouge pas : anonyme, la réponse
 * d'un agent ne se retrouve pas dans les comptes de son N+1, et effacer sa
 * seule participation permettrait de répondre deux fois.
 *
 * Tout se joue dans UNE transaction : à blanc, elle s'annule à la fin, et le
 * bilan dit exactement ce que la remise à zéro ferait.
 */
import { Client } from 'pg';
import { parse } from 'pg-connection-string';
import { LIBELLES_DE_L_AVANCEMENT, type AvancementDeLaFiche } from '@teranga/contracts';
import { loadEnv } from '../config/env';
import {
  avancementDeLaFiche,
  ficheCommencee,
  REMISE_A_ZERO,
} from '../modules/campagne/remise-a-zero';

export interface FicheRemiseAZero {
  matricule: string;
  prenom: string;
  nom: string;
  /** Jusqu'où la fiche était allée. */
  etape: string;
}

export interface BilanDeLaRemiseAZero {
  annee: number;
  /** Les fiches remises à zéro (ou qui le seraient), par ordre alphabétique. */
  fiches: FicheRemiseAZero[];
  /**
   * L'évaluation des N+1 de l'année (ADR-0343) : les réponses effacées (ou
   * qui le seraient), et les N+1 dont les comptes partent avec elles.
   * `null` avec `--agent`, qui n'y touche pas.
   */
  evaluationDesN1: { reponses: number; n1: number } | null;
  applique: boolean;
}

/** « Validée par l’agent » devient « validée par l’agent », dans une phrase. */
const enMinuscule = (libelle: string) => libelle.charAt(0).toLowerCase() + libelle.slice(1);

export async function reinitialiserLaCampagne(
  client: Client,
  tenantId: string,
  { annee, agent, appliquer }: { annee: number; agent?: string; appliquer: boolean },
): Promise<BilanDeLaRemiseAZero> {
  await client.query('BEGIN');
  try {
    // Pas d'attente silencieuse derrière un verrou : un serveur qui écrit
    // encore sur une fiche le dit tout de suite.
    await client.query(`SET LOCAL lock_timeout = '5s'`);
    // L'organisation de la transaction : les tables de l'évaluation des N+1
    // imposent leur cloisonnement même au propriétaire de la base.
    await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
    // L'agent, par son adresse professionnelle ou celle de son compte : un
    // dossier sans adresse professionnelle se retrouve aussi.
    let employeeIds: string[] | null = null;
    if (agent) {
      const { rows } = await client.query<{ id: string }>(
        `SELECT DISTINCT e.id FROM employees e
           JOIN persons p ON p.id = e.person_id
           LEFT JOIN users u ON u.id = p.user_id
          WHERE e.tenant_id = $1
            AND (lower(e.work_email) = lower($2) OR lower(u.email) = lower($2))`,
        [tenantId, agent],
      );
      if (rows.length === 0) {
        throw new Error(`Aucun agent avec l’adresse « ${agent} » dans cette organisation.`);
      }
      employeeIds = rows.map((r) => r.id);
    }
    // Seules les fiches où la campagne a écrit quelque chose.
    const { rows } = await client.query<{
      id: string;
      matricule: string;
      prenom: string;
      nom: string;
      avancement: AvancementDeLaFiche;
    }>(
      `SELECT f.id, e.employee_number AS matricule, p.given_name AS prenom, p.family_name AS nom,
              ${avancementDeLaFiche('f')} AS avancement
         FROM fiches_entretien f
         JOIN employees e ON e.id = f.employee_id
         JOIN persons p ON p.id = e.person_id
        WHERE f.tenant_id = $1 AND f.annee = $2
          AND ($3::uuid[] IS NULL OR f.employee_id = ANY($3::uuid[]))
          AND ${ficheCommencee('f')}
        ORDER BY p.family_name, p.given_name`,
      [tenantId, annee, employeeIds],
    );
    if (rows.length > 0) {
      await client.query(
        `UPDATE fiches_entretien
            SET ${REMISE_A_ZERO}, updated_at = now()
          WHERE id = ANY($1::uuid[])`,
        [rows.map((r) => r.id)],
      );
      // L'entretien fixé s'annule avec la fiche (ADR-0301).
      await client.query(
        `UPDATE entretiens
            SET annule_le = now(), version = version + 1, updated_at = now(),
                calendrier = CASE WHEN evenement_id IS NOT NULL THEN 'a_faire' ELSE calendrier END,
                calendrier_changement = CASE WHEN evenement_id IS NOT NULL THEN 'annule'
                                             ELSE calendrier_changement END
          WHERE fiche_id = ANY($1::uuid[]) AND annule_le IS NULL`,
        [rows.map((r) => r.id)],
      );
    }
    // L'évaluation des N+1 de l'année repart de zéro avec toutes les fiches ;
    // ses dates restent, comme celles de la campagne (ADR-0343).
    const efface = async (table: string) =>
      (
        await client.query(`DELETE FROM ${table} WHERE tenant_id = $1 AND annee = $2`, [
          tenantId,
          annee,
        ])
      ).rowCount ?? 0;
    const evaluationDesN1 = employeeIds
      ? null
      : {
          reponses: await efface('evaluation_des_n1_participations'),
          n1: await efface('evaluation_des_n1_resultats'),
        };
    await client.query(appliquer ? 'COMMIT' : 'ROLLBACK');
    return {
      annee,
      fiches: rows.map((r) => ({
        matricule: r.matricule,
        prenom: r.prenom,
        nom: r.nom,
        etape: enMinuscule(LIBELLES_DE_L_AVANCEMENT[r.avancement]),
      })),
      evaluationDesN1,
      applique: appliquer,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2);
  // Une option sans sa valeur arrête tout : « --agent » seul ne doit pas
  // remettre à zéro toutes les fiches.
  const valeur = (option: string): string | undefined => {
    const rang = args.indexOf(option);
    if (rang < 0) return undefined;
    const v = args[rang + 1];
    if (!v || v.startsWith('--')) throw new Error(`${option} attend une valeur.`);
    return v;
  };
  const appliquer = args.includes('--confirmer');
  const agent = valeur('--agent');
  const anneeDemandee = valeur('--annee');
  const identifiant = valeur('--organisation');
  if (anneeDemandee !== undefined && !/^20\d\d$/.test(anneeDemandee)) {
    throw new Error('--annee attend une année, comme 2026.');
  }

  const env = loadEnv();
  const annee = anneeDemandee
    ? Number(anneeDemandee)
    : (env.CAMPAGNE_D_EVALUATION ?? new Date().getFullYear());
  const cible = parse(env.DATABASE_URL);
  const client = new Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  try {
    const { rows: organisations } = await client.query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM tenants ORDER BY created_at`,
    );
    const organisation = identifiant
      ? organisations.find((o) => o.slug === identifiant)
      : organisations.length === 1
        ? organisations[0]
        : undefined;
    if (!organisation) {
      console.error(
        identifiant
          ? `Aucune organisation « ${identifiant} » dans cette base.`
          : 'Cette base compte plusieurs organisations : précisez laquelle avec --organisation.',
      );
      for (const o of organisations) console.error(`  ${o.slug}  (${o.name})`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `Organisation ${organisation.name} (${organisation.slug}), base « ${cible.database} » sur ${cible.host ?? 'socket local'}.`,
    );
    console.log(`Campagne ${annee}, ${agent ? `la fiche de ${agent}` : 'toutes les fiches'}.\n`);
    const bilan = await reinitialiserLaCampagne(client, organisation.id, {
      annee,
      agent,
      appliquer,
    });
    const n1 = bilan.evaluationDesN1;
    const reponsesDesN1 = n1 !== null && (n1.reponses > 0 || n1.n1 > 0);
    if (bilan.fiches.length === 0 && !reponsesDesN1) {
      console.log(
        agent
          ? 'Rien à remettre à zéro : aucune fiche n’a été commencée.'
          : 'Rien à remettre à zéro : aucune fiche n’a été commencée, et personne n’a évalué son N+1.',
      );
      return;
    }
    if (bilan.fiches.length > 0) {
      const largeur = Math.max(...bilan.fiches.map((f) => f.matricule.length));
      console.log(
        `${appliquer ? 'Remises à zéro' : 'À remettre à zéro'} (${bilan.fiches.length}) :`,
      );
      for (const f of bilan.fiches) {
        console.log(`  ${f.matricule.padEnd(largeur)}  ${f.prenom} ${f.nom}  (${f.etape})`);
      }
    }
    if (n1 && reponsesDesN1) {
      const s = n1.reponses > 1 ? 's' : '';
      console.log(
        `\nÉvaluation des N+1 : ${n1.reponses} réponse${s} ${appliquer ? `effacée${s}` : 'à effacer'}, sur les comptes de ${n1.n1} N+1.`,
      );
    } else if (!n1) {
      console.log(
        '\nL’évaluation des N+1 ne bouge pas : anonyme, la réponse d’un agent ne se retire pas des comptes de son N+1. Sans --agent, la remise à zéro l’efface pour toute l’année.',
      );
    }
    console.log(
      '\nGardés : les objectifs de l’année, l’évaluateur choisi par l’administration, les dates de la campagne et de l’évaluation des N+1, les comptes. Le journal d’audit garde la trace de la remise à zéro.',
    );
    const commande = [
      'pnpm campagne:reinitialiser --confirmer',
      ...(agent ? ['--agent', agent] : []),
      ...(anneeDemandee ? ['--annee', anneeDemandee] : []),
      ...(identifiant ? ['--organisation', identifiant] : []),
    ].join(' ');
    const repartent = [
      bilan.fiches.length > 0 ? 'ces fiches repartent de l’auto-évaluation' : null,
      reponsesDesN1 ? 'l’évaluation des N+1 repart de zéro' : null,
    ]
      .filter(Boolean)
      .join(', et ');
    console.log(
      appliquer
        ? `\nC’est fait : ${repartent}.`
        : `\nEssai à blanc : rien n’a changé. Pour remettre à zéro : ${commande}`,
    );
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  principal().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
