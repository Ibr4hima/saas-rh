/**
 * La page où revenir une fois la session ouverte (`?suite=` dans l'adresse de
 * la connexion), si c'en est une du site : un chemin, jamais une adresse d'un
 * autre site.
 *
 * L'adresse se lit comme le navigateur la suivrait. Une tabulation ou un
 * retour à la ligne glissés dans « //autre.site » n'en font pas un chemin du
 * site (ADR-0291) ; « /.//autre.site », « /..//autre.site » ou
 * « /%2e//autre.site » non plus : la lecture les ramène à « //autre.site »,
 * que le navigateur suit vers l'autre site (ADR-0392).
 */
/**
 * L'URL du WHATWG, commune au navigateur et à Node : le paquet ne charge ni
 * les types du DOM ni ceux de Node, il décrit ici ce qu'il en lit.
 */
declare const URL: new (
  adresse: string,
  base?: string,
) => { origin: string; pathname: string; search: string; hash: string };

export function cheminDeRetour(suite: string | null | undefined, origine: string): string | null {
  if (!suite?.startsWith('/')) return null;
  try {
    const site = new URL(origine).origin;
    const lue = new URL(suite, site);
    if (lue.origin !== site) return null;
    const chemin = `${lue.pathname}${lue.search}${lue.hash}`;
    // Deux barres en tête : le navigateur y lit l'adresse d'un autre site.
    return /^[/\\]{2}/.test(chemin) ? null : chemin;
  } catch {
    return null;
  }
}
