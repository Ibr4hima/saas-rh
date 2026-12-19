/**
 * Le nom de l'appareil d'une clé d'accès (ADR-0405), tiré de l'en-tête du
 * navigateur qui la crée : « iPhone · Safari », « Windows · Edge ». Il aide
 * la personne à reconnaître la clé d'un appareil perdu dans sa liste ; il
 * ne sert à aucune décision, l'en-tête se falsifie.
 *
 * Un iPad récent se présente comme un Mac : il est nommé ainsi. Rien de
 * reconnu, pas de nom.
 */
export function nomDeLAppareil(entete: string | null | undefined): string | null {
  if (!entete) return null;
  const ua = entete.slice(0, 512);
  const systeme = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /CrOS/.test(ua)
          ? 'Chromebook'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  // L'ordre compte : Edge, Opera et Samsung Internet se disent aussi Chrome,
  // et Chrome se dit aussi Safari.
  const navigateur = /Edg(e|A|iOS)?\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser\//.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  const nom = [systeme, navigateur].filter(Boolean).join(' · ');
  return nom || null;
}
