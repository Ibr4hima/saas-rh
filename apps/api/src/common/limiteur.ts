import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Request } from 'express';
import { TenantDb } from '../db/tenant-db';

/**
 * L'anti-abus, partagé entre les instances : un compteur en base par
 * fenêtre de temps (migration 0078). La fenêtre glisse : le compte de la
 * fenêtre en cours, plus la part encore valable de la précédente.
 */
export interface Regle {
  /** Ce qu'on compte : 'candidature', 'connexion_ip'… */
  bucket: string;
  fenetreSecondes: number;
  max: number;
}

export interface Verdict {
  bloque: boolean;
  /** Secondes avant que la fenêtre ne laisse repasser. */
  reessayerDans: number;
}

/** Les candidatures d'une adresse sur une offre : dix par dix minutes. */
export const CANDIDATURES: Regle = { bucket: 'candidature', fenetreSecondes: 600, max: 10 };
/**
 * Les candidatures d'une adresse, toutes offres confondues : trente par
 * heure. Changer d'offre ne rend pas d'essais (ADR-0290).
 */
export const CANDIDATURES_PAR_ADRESSE: Regle = {
  bucket: 'candidature_ip',
  fenetreSecondes: 3600,
  max: 30,
};
/** Les connexions manquées d'une adresse : vingt par quart d'heure. */
export const ECHECS_PAR_ADRESSE: Regle = {
  bucket: 'connexion_ip',
  fenetreSecondes: 900,
  max: 20,
};
/** Les connexions manquées sur un compte : dix par quart d'heure, puis on attend. */
export const ECHECS_PAR_COMPTE: Regle = {
  bucket: 'connexion_compte',
  fenetreSecondes: 900,
  max: 10,
};

/**
 * Les mots de passe faux d'un compte depuis un appareil où il s'est déjà
 * connecté : dix par quart d'heure, comptés à part de ceux des appareils
 * inconnus (ADR-0392).
 */
export const ECHECS_PAR_APPAREIL: Regle = {
  bucket: 'connexion_appareil',
  fenetreSecondes: 900,
  max: 10,
};
/** Les PDF et classeurs d'un compte : cent vingt par dix minutes (ADR-0393). */
export const DOCUMENTS_PAR_COMPTE: Regle = {
  bucket: 'documents_compte',
  fenetreSecondes: 600,
  max: 120,
};
/**
 * Les archives des fiches d'un compte : cinq par heure (ADR-0419). Une
 * archive dessine toutes les fiches transmises à la DCH, des centaines de
 * PDF : de quoi en refaire une après de nouvelles fiches, pas plus.
 */
export const ARCHIVES_PAR_COMPTE: Regle = {
  bucket: 'archives_compte',
  fenetreSecondes: 3600,
  max: 5,
};
/** Les inscriptions d'une adresse : dix par heure (ADR-0392). */
export const INSCRIPTIONS_PAR_ADRESSE: Regle = {
  bucket: 'inscription_ip',
  fenetreSecondes: 3600,
  max: 10,
};
/** Les liens « mot de passe oublié » demandés d'une adresse : dix par heure. */
export const OUBLIS_PAR_ADRESSE: Regle = { bucket: 'oubli_ip', fenetreSecondes: 3600, max: 10 };
/** Les vérifications publiques de certificat d'une adresse : soixante par dix minutes. */
export const VERIFICATIONS_DE_CERTIFICAT: Regle = {
  bucket: 'certificat_ip',
  fenetreSecondes: 600,
  max: 60,
};
/** Les liens demandés pour une même adresse email : trois par heure. */
export const OUBLIS_PAR_COMPTE: Regle = { bucket: 'oubli_compte', fenetreSecondes: 3600, max: 3 };

/*
 * La connexion par code, d'une même adresse réseau : tout un bureau se
 * connecte derrière la même, d'où des plafonds larges, ceux du vote
 * électronique. Le reste se compte par couple nom et adresse et par
 * connexion (cf. connexion-par-code.service.ts).
 */
/** Les demandes de code : mille par quart d'heure. */
export const DEMANDES_DE_CODE: Regle = {
  bucket: 'code_demande_ip',
  fenetreSecondes: 900,
  max: 1000,
};
/** Les codes saisis : six cents par quart d'heure. */
export const ESSAIS_DE_CODE: Regle = { bucket: 'code_essai_ip', fenetreSecondes: 900, max: 600 };
/** Les codes redemandés : trois cents par quart d'heure. */
export const RENVOIS_DE_CODE: Regle = { bucket: 'code_renvoi_ip', fenetreSecondes: 900, max: 300 };
/**
 * Les codes faux pour une même personne (son couple nom et adresse), toutes
 * connexions en cours confondues : dix par heure. Ouvrir une connexion de
 * plus ne rend pas d'essais (ADR-0288).
 */
export const ECHECS_DE_CODE_PAR_COUPLE: Regle = {
  bucket: 'code_echec_couple',
  fenetreSecondes: 3600,
  max: 10,
};
/**
 * Les connexions par clé d'accès (ADR-0247), d'une même adresse réseau :
 * chacune demande un défi puis le rend signé, mille gestes par quart
 * d'heure, comme les demandes de code.
 */
export const CONNEXIONS_PAR_CLE: Regle = { bucket: 'cle_ip', fenetreSecondes: 900, max: 1000 };

/**
 * L'adresse du client, telle qu'Express la lit derrière les proxys de
 * confiance (TRUST_PROXY). Une IPv6 compte pour son /64 : un abonné en a
 * des milliards.
 */
export function adresseDuClient(req: Pick<Request, 'ip'>): string {
  const brute = (req.ip ?? '').replace(/^::ffff:/, '');
  if (isIP(brute) !== 6) return brute || 'inconnue';
  const groupes = brute.split('::')[0]!.split(':');
  return `${groupes.slice(0, 4).join(':')}::/64`;
}

/** Ce qui identifie un compte, sans le garder en clair. */
export const empreinte = (valeur: string) =>
  createHash('sha256').update(valeur.trim().toLowerCase()).digest('hex');

@Injectable()
export class Limiteur {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  /** Compte une tentative, et dit si elle passe la limite. */
  async compter(regle: Regle, sujet: string): Promise<Verdict> {
    return this.lire(regle, sujet, true);
  }

  /** Dit si la limite est atteinte, sans rien compter. */
  async consulter(regle: Regle, sujet: string): Promise<Verdict> {
    return this.lire(regle, sujet, false);
  }

  private async lire(regle: Regle, sujet: string, compter: boolean): Promise<Verdict> {
    const fenetre = regle.fenetreSecondes;
    try {
      const debut = sql`date_bin(make_interval(secs => ${fenetre}::double precision), now(),
                                 TIMESTAMPTZ '2000-01-01Z')`;
      const { rows } = await this.db.global.execute<{
        hits: number;
        avant: number;
        ecoule: number;
      }>(
        compter
          ? sql`
            WITH cur AS (
              INSERT INTO rate_limit_counters AS c (bucket, subject, window_start, hits)
              VALUES (${regle.bucket}, ${sujet}, ${debut}, 1)
              ON CONFLICT (bucket, subject, window_start) DO UPDATE SET hits = c.hits + 1
              RETURNING hits, window_start)
            SELECT cur.hits, COALESCE(p.hits, 0) AS avant,
                   extract(epoch FROM now() - cur.window_start)::float AS ecoule
              FROM cur LEFT JOIN rate_limit_counters p
                ON p.bucket = ${regle.bucket} AND p.subject = ${sujet}
               AND p.window_start = cur.window_start - make_interval(secs => ${fenetre}::double precision)`
          : sql`
            SELECT COALESCE((SELECT hits FROM rate_limit_counters
                              WHERE bucket = ${regle.bucket} AND subject = ${sujet}
                                AND window_start = ${debut}), 0) AS hits,
                   COALESCE((SELECT hits FROM rate_limit_counters
                              WHERE bucket = ${regle.bucket} AND subject = ${sujet}
                                AND window_start = ${debut}
                                  - make_interval(secs => ${fenetre}::double precision)), 0) AS avant,
                   extract(epoch FROM now() - ${debut})::float AS ecoule`,
      );
      if (compter && Math.random() < 0.01) void this.purger();
      const r = rows[0]!;
      const ecoule = Number(r.ecoule);
      const estime = Number(r.hits) + Number(r.avant) * Math.max(0, 1 - ecoule / fenetre);
      // Compter : la tentative en cours est déjà dans le compte.
      const bloque = compter ? estime > regle.max : estime >= regle.max;
      return { bloque, reessayerDans: Math.max(1, Math.ceil(fenetre - ecoule)) };
    } catch (err) {
      // La base ne répond pas : la porte se ferme un instant. Laisser passer
      // reviendrait à couper toutes les limites, celles des connexions
      // comprises, à qui sait occuper la base (ADR-0288).
      console.warn('Limiteur indisponible', (err as Error).name);
      return { bloque: true, reessayerDans: 30 };
    }
  }

  /** Un succès efface les échecs d'un compte. */
  async oublier(regle: Regle, sujet: string): Promise<void> {
    await this.db.global
      .execute(
        sql`DELETE FROM rate_limit_counters WHERE bucket = ${regle.bucket} AND subject = ${sujet}`,
      )
      .catch(() => undefined);
  }

  /** Les fenêtres passées ne servent plus : elles s'en vont, par lots. */
  private async purger(): Promise<void> {
    await this.db.global
      .execute(
        sql`DELETE FROM rate_limit_counters WHERE ctid IN (
              SELECT ctid FROM rate_limit_counters
               WHERE window_start < now() - interval '1 day' LIMIT 5000)`,
      )
      .catch(() => undefined);
  }
}
