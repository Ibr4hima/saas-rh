import { contenuDuLogo } from '../../lib/logo-installe';

/*
 * L'icône de l'onglet (ADR-0415) : le logo de l'organisation, déposé au
 * déploiement hors du dépôt, posé sur un carré blanc aux coins arrondis. Sur
 * une barre d'onglets sombre, le bleu du logo reste lisible. Le logo entre
 * dans l'icône en données : elle se suffit, sans autre requête. Sans logo,
 * rien : le navigateur garde son icône.
 */

export const dynamic = 'force-dynamic';

export function GET(): Response {
  const logo = contenuDuLogo();
  if (!logo) return new Response(null, { status: 404 });
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<rect width="64" height="64" rx="14" fill="#ffffff"/>' +
    `<image href="data:${logo.type};base64,${logo.base64}" x="3" y="3" width="58" height="58" preserveAspectRatio="xMidYMid meet"/>` +
    '</svg>';
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      // L'adresse porte la date du logo : un nouveau logo, une nouvelle adresse.
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
