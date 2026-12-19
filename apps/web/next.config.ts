import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Les contrats partagés, à leur source. Leur compilation CommonJS, que lit
 * l'API, ne se laisse pas élaguer : le navigateur recevait tout le paquet, et
 * zod avec ses quelque soixante-dix langues. Lue à la source, la compilation
 * de production ne garde que ce que le site emploie (ADR-0396). Le serveur
 * de développement (Turbopack) garde la compilation CommonJS.
 */
const CONTRATS_SOURCE = path.resolve(process.cwd(), '../../packages/contracts/src/index.ts');

/**
 * Le serveur de développement et la compilation de production n'écrivent PAS
 * dans le même dossier.
 *
 * Par défaut, les deux utilisent `.next`. Lancer `pnpm build` puis `pnpm dev`
 * — l'enchaînement naturel après un `git pull` — laisse donc le serveur de
 * développement au milieu d'artefacts de production. Il sert alors un
 * `.next/server/pages/_document.js` qui réclame un morceau de code que la
 * compilation suivante a remplacé :
 *
 *     Error: Cannot find module './267.js'
 *
 * Les conséquences ne ressemblent en rien à leur cause : `main-app.js` répond
 * 404, la page ne s'HYDRATE JAMAIS — plus un seul bouton ne réagit — et selon
 * la route la feuille de style manque aussi, ce qui donne une page de texte
 * brut et une « erreur d'exécution [object Event] » qui ne dit rien.
 *
 * On peut demander à chacun de penser à effacer `.next`. Il vaut mieux que la
 * collision n'existe pas.
 *
 * Contrepartie, réglée dans tsconfig.json : Next inscrit d'office les types de
 * routes de CHAQUE dossier de sortie dans `include`. La compilation de
 * production se mettait donc à vérifier ceux du serveur de développement, qui
 * sont périmés dès qu'il ne tourne pas — supprimer une page faisait échouer la
 * compilation sur un fichier qui ne la concerne pas. `.next-dev` est donc
 * exclu du contrôle de types : `next build` régénère les siens dans la foulée,
 * ceux du développement n'ont personne pour les rafraîchir.
 */
const nextConfig: NextConfig = {
  // `pnpm dev:complet` lance un second serveur de développement, celui de la
  // plateforme complète, à côté de celui de la campagne : chacun son dossier
  // (ADR-0312).
  distDir:
    process.env.NODE_ENV === 'development' ? (process.env.WEB_DIST_DIR ?? '.next-dev') : '.next',
  reactStrictMode: true,
  // L'année de la campagne, inscrite dans la compilation comme
  // NEXT_PUBLIC_API_URL : les écrans la montrent dès leur premier affichage
  // (cf. lib/campagne-compilee.ts, ADR-0451). La changer demande une nouvelle
  // version.
  env: { CAMPAGNE_D_EVALUATION: process.env.CAMPAGNE_D_EVALUATION ?? '' },
  transpilePackages: ['@teranga/ui', '@teranga/contracts'],
  webpack(config: { resolve: { alias?: Record<string, string> } }) {
    if (existsSync(CONTRATS_SOURCE)) {
      config.resolve.alias = { ...config.resolve.alias, '@teranga/contracts$': CONTRATS_SOURCE };
    }
    return config;
  },
  // Le site ne passe aucune image par l'optimiseur de Next (pas de
  // next/image) : la route /_next/image reste fermée, et avec elle les
  // failles qu'elle a portées (ADR-0390).
  images: { unoptimized: true },
  // Pas d'indicateur de développement (le rond « N ») : il s'anime pendant que
  // Next compile la page, et laisse croire que l'application rame. Il n'existe
  // qu'en développement (ADR-0167).
  devIndicators: false,
  experimental: {
    // Une page déjà ouverte se rouvre sans redemander sa structure au
    // serveur pendant trente secondes ; celle qu'un geste a annoncée
    // (ADR-0450), pendant cinq minutes, comme le veut Next. Elle ne porte
    // aucune donnée de la personne : les pages lisent les leurs auprès de
    // l'API, à leur ouverture.
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      {
        // Ce que chaque réponse dit au navigateur, en plus de la politique
        // du contenu (cf. middleware.ts). Aucun référent : l'adresse d'un
        // lien d'invitation ou de réinitialisation porte un jeton, elle ne
        // part vers aucun autre site.
        source: '/:chemin*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
          },
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains',
                },
              ]
            : []),
        ],
      },
      {
        // Une police se garde une semaine, puis se relit en arrière-plan
        // pendant que l'ancienne sert encore : une page rechargée ne
        // l'attend jamais (ADR-0282).
        source: '/fonts/:fichier*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
        ],
      },
      {
        // Le logo porte la date de son fichier dans son adresse (cf.
        // lib/logo-installe.ts) : un nouveau logo, une nouvelle adresse.
        // Gardé un an sans se redemander, il paraît d'emblée à chaque
        // chargement, sans attendre que le serveur confirme qu'il n'a pas
        // changé (ADR-0451).
        source: '/logo-apix.:format(svg|png)',
        has: [{ type: 'query', key: 'v' }],
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  // Les adresses des écrans de l'ancienne évaluation mènent à ceux de la
  // fiche de la campagne (ADR-0315) : un lien gardé ou un ancien courriel
  // n'aboutit pas sur une page vide.
  async redirects() {
    return [
      { source: '/moi/evaluation', destination: '/evaluation-annuelle', permanent: false },
      {
        source: '/moi/equipe/evaluations',
        destination: '/evaluation-annuelle/equipe',
        permanent: false,
      },
      {
        source: '/moi/equipe/evaluations/:agent',
        destination: '/evaluation-annuelle/equipe/:agent',
        permanent: false,
      },
      { source: '/evaluation', destination: '/evaluation-annuelle/dch', permanent: false },
      // L'adresse et le mot de passe sont devenus la connexion de tous (ADR-0321).
      { source: '/login/mot-de-passe', destination: '/login', permanent: false },
    ];
  },
  // Le serveur ne dit pas ce qu'il est.
  poweredByHeader: false,
};

export default nextConfig;
