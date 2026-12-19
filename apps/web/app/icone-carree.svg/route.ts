import { iconeCarree } from '../../lib/logo-installe';

/*
 * L'icône de l'onglet (ADR-0433) : le logo de l'organisation, déposé au
 * déploiement hors du dépôt, centré à ses proportions dans un carré sans
 * fond. Chrome étire toute icône à la forme d'un carré : le logo seul, plus
 * large que haut, s'y écrasait. Sans logo, rien : le navigateur garde son
 * icône.
 */

export const dynamic = 'force-dynamic';

export function GET(): Response {
  const icone = iconeCarree();
  if (!icone) return new Response(null, { status: 404 });
  return new Response(icone, {
    headers: {
      'Content-Type': 'image/svg+xml',
      // L'adresse porte la date du logo : un nouveau logo, une nouvelle adresse.
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      // Ouverte seule dans un onglet, l'icône n'exécute rien.
      'Content-Security-Policy':
        "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}
