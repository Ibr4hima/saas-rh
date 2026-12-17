import { z } from 'zod';
import { DOMAINE_COURRIEL_PRO } from './employees';

/* ────────────────────────────────────────────────────────────────
   La connexion par code (ADR-0204), comme celle du vote électronique.

   On donne son nom de famille et son adresse professionnelle ; si elles
   correspondent à un compte, un code de six caractères part à cette
   adresse. Le code juste mène au mot de passe : à créer à la première
   connexion, à changer quand il a été oublié. La session s'ouvre une fois
   le mot de passe enregistré (ADR-0321).
   ──────────────────────────────────────────────────────────────── */

/** Les caractères d'un code : la base 32 de Crockford, sans I, L, O ni U, pour ne rien confondre. */
export const ALPHABET_DU_CODE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const LONGUEUR_DU_CODE = 6;

/**
 * Ce qui a été tapé, ramené au code tel qu'il est parti : en majuscules,
 * sans espace ni tiret ; O se lit 0, I et L se lisent 1.
 */
export function codeSaisi(saisie: string): string {
  return saisie.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/**
 * L'adresse professionnelle, à partir de ce qui est saisi : la partie avant
 * « @ », le domaine étant imposé. Rien de saisi : '' ; une adresse complète
 * d'un autre domaine : null.
 */
export function adresseProfessionnelle(saisie: string): string | null {
  const texte = saisie.trim().toLowerCase();
  const arobase = texte.indexOf('@');
  if (arobase !== -1 && texte.slice(arobase + 1) !== DOMAINE_COURRIEL_PRO) return null;
  const locale = arobase === -1 ? texte : texte.slice(0, arobase);
  return locale ? `${locale}@${DOMAINE_COURRIEL_PRO}` : '';
}

/** Un caractère de la partie locale d'une adresse : ceux que l'import admet (ADR-0158). */
const CARACTERE_LOCAL = /^[a-z0-9._%+'-]$/;

/** Le texte en minuscules et sans accents (« Cissé » se lit « cisse »), caractère par caractère. */
function caracteresLocaux(texte: string): string[] {
  return [
    ...texte
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .normalize('NFC')
      .toLowerCase(),
  ];
}

/**
 * Ce qu'un texte saisi ou collé laisse dans le champ de l'adresse
 * professionnelle, dont le domaine est posé (ADR-0354) : la partie locale,
 * en minuscules et sans accents, sans « @ », sans espace ni caractère
 * qu'une adresse ne porte pas. D'une adresse ne reste que ce qui touche
 * « @ » par devant : « M.Cisse@apix.sn », « mailto:m.cisse@apix.sn » et
 * « Mariama Cissé <m.cisse@apix.sn> » donnent « m.cisse » ; « @ » seul, rien.
 */
export function partieLocaleDe(texte: string): string {
  const caracteres = caracteresLocaux(texte);
  const arobase = caracteres.indexOf('@');
  if (arobase === -1) return caracteres.filter((c) => CARACTERE_LOCAL.test(c)).join('');
  let debut = arobase;
  while (debut > 0 && CARACTERE_LOCAL.test(caracteres[debut - 1]!)) debut--;
  return caracteres.slice(debut, arobase).join('');
}

/** Ce qui suit la partie locale : « @ » et le domaine. */
const SUITE_DE_L_ADRESSE = `@${DOMAINE_COURRIEL_PRO}`;

/** Le champ de l'adresse professionnelle, corrigé après une frappe ou un collage. */
export interface SaisieDeLaPartieLocale {
  valeur: string;
  /** La place du curseur : juste après ce qui est entré. */
  curseur: number;
  /**
   * Combien de caractères de « @apix.sn » viennent d'être tapés au bout du
   * champ sans s'y écrire, la suite attendue ne s'écrivant pas non plus.
   * null : rien en cours.
   */
  domaine: number | null;
}

/**
 * Le champ de l'adresse professionnelle après une frappe, un collage ou un
 * dépôt (ADR-0354), de `avant` à `apres` : ce qui vient d'entrer passe par
 * partieLocaleDe, ce qui était là reste. « @ » tapé ne s'écrit donc pas,
 * même au milieu, et une adresse collée n'y laisse que sa partie locale.
 * Qui tape l'adresse entière par habitude tape ensuite le domaine : tapé au
 * bout du champ, à la suite de « @ », il ne s'écrit pas non plus.
 * `domaine` : ce que la saisie précédente a rendu.
 */
export function saisieDeLaPartieLocale(
  avant: string,
  apres: string,
  domaine: number | null = null,
): SaisieDeLaPartieLocale {
  // Ce qui a changé : entre ce que les deux textes ont en commun au début et à la fin.
  const commun = Math.min(avant.length, apres.length);
  let debut = 0;
  while (debut < commun && avant[debut] === apres[debut]) debut++;
  let fin = 0;
  while (fin < commun - debut && avant[avant.length - 1 - fin] === apres[apres.length - 1 - fin]) {
    fin++;
  }
  const entre = apres.slice(debut, apres.length - fin);

  // Au bout du champ, rien d'effacé : la suite de « @apix.sn » déjà commencée, ou un « @ » qui la commence.
  if (entre && fin === 0 && debut === avant.length) {
    const tape = entre.toLowerCase();
    for (const deja of domaine === null ? [0] : [domaine, 0]) {
      if (SUITE_DE_L_ADRESSE.startsWith(tape, deja)) {
        const total = deja + tape.length;
        return {
          valeur: avant,
          curseur: avant.length,
          domaine: total < SUITE_DE_L_ADRESSE.length ? total : null,
        };
      }
    }
  }

  const garde = (texte: string) =>
    caracteresLocaux(texte)
      .filter((c) => CARACTERE_LOCAL.test(c))
      .join('');
  const tete = garde(apres.slice(0, debut));
  const local = partieLocaleDe(entre);
  const queue = garde(apres.slice(apres.length - fin));
  return { valeur: tete + local + queue, curseur: tete.length + local.length, domaine: null };
}

export const demandeDeCodeSchema = z.object({
  nom: z.string().max(80),
  /** Ce qui précède « @ » (le domaine est imposé), ou l'adresse entière. */
  email: z.string().max(254),
});
export type DemandeDeCode = z.infer<typeof demandeDeCodeSchema>;

export const saisieDuCodeSchema = z.object({ code: z.string().max(40) });
export type SaisieDuCode = z.infer<typeof saisieDuCodeSchema>;

/**
 * Ce que l'écran du code dit en tête : un code est reparti, trop de codes
 * ont été demandés, ou le dernier vient de partir.
 */
export type InfoDuCode = 'renvoye' | 'quota' | 'trop_tot';

/** La connexion en cours : l'adresse à demi cachée, et ce qu'il faut dire en tête. */
export interface AttenteDuCode {
  email: string;
  info?: InfoDuCode;
}

/**
 * Le mot de passe que le code juste permet d'enregistrer (ADR-0321) : le
 * premier du compte, ou un nouveau, quand l'ancien a été oublié.
 */
export type MotDePasseAEnregistrer = 'a_creer' | 'a_changer';

/**
 * Le code juste : le mot de passe à enregistrer, l'adresse du compte, et ses
 * prénoms, pour les règles du mot de passe (ADR-0401).
 */
export interface CodeValide {
  motDePasse: MotDePasseAEnregistrer;
  identifiant: string;
  prenoms: string;
}

/**
 * L'écran du code ou du mot de passe, rechargé : la connexion en cours, s'il
 * y en a une, et son étape.
 */
export type EtatDeLAttente =
  | { enAttente: true; email: string; etape: 'code' }
  | ({ enAttente: true; email: string; etape: 'mot_de_passe' } & CodeValide)
  | { enAttente: false };
