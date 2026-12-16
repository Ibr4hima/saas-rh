import { genderSchema, nomDeFamille, PERSONNELS_DE_LA_FICHE } from '@teranga/contracts';
import { z } from 'zod';

/* ────────────────────────────────────────────────────────────────
   L'identité de l'agent sur sa fiche, figée le jour où la fiche part à la
   DCH (ADR-0314) : son nom, son matricule, son poste, sa catégorie, sa
   direction, son département, son service, son projet, son N+1, et le jour où son
   poste a commencé, d'où l'ancienneté. La fiche d'une année reste celle de
   cette année, même après une mutation.
   ──────────────────────────────────────────────────────────────── */

const texte = z.string().nullable();

/**
 * Le nom de famille, relu en capitales (ADR-0360) : une fiche figée avant
 * la règle le dit comme les autres.
 */
const nom = z.string().transform(nomDeFamille);

const personne = z.object({
  prenom: z.string(),
  nom,
  poste: texte,
  genre: genderSchema.nullable().optional(),
});

export const identiteFigeeSchema = z.object({
  agent: z.object({
    prenom: z.string(),
    nom,
    matricule: z.string(),
    poste: texte,
    personnel: z.enum(PERSONNELS_DE_LA_FICHE).nullable(),
    direction: texte,
    directionAbregee: texte,
    departement: texte,
    service: texte,
    /**
     * Le projet de l'agent (ADR-0366). Une fiche figée avant ne le porte
     * pas : elle garde l'identité de sa transmission, sans projet.
     */
    projet: z.object({ nom: z.string(), sigle: texte }).nullable().default(null),
    email: texte,
    evaluateur: personne.nullable(),
  }),
  /** AAAA-MM-JJ : le début de son poste, d'où l'ancienneté ; `null` : sans affectation. */
  posteDepuis: texte,
  /** AAAA-MM-JJ : le jour où l'identité s'est figée, qui arrête l'ancienneté. */
  aujourdhui: z.string(),
});
export type IdentiteFigee = z.infer<typeof identiteFigeeSchema>;
