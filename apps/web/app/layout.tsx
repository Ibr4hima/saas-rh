import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { SCRIPT_AMORCAGE } from '../components/amorcage';
import { SCRIPT_CLAVIER } from '../components/clavier';
import { ANNEE_COMPILEE } from '../lib/campagne-compilee';
import { iconeInstallee, logoInstalle } from '../lib/logo-installe';
import { Providers } from './providers';

/**
 * Les polices dont chaque page a besoin dès son premier affichage. Celle des
 * icônes porte sa version, la même que dans app/globals.css, écrite par
 * scripts/fetch-icon-font.mjs.
 */
const POLICES_PRECHARGEES = [
  'google-sans-latin.woff2',
  'anton-latin.woff2',
  'material-symbols-outlined.subset.woff2?v=52e92890af',
];

/**
 * Le titre de chaque page, et l'icône de l'onglet : le logo de
 * l'organisation, centré à ses proportions dans un carré sans fond, quand
 * il est installé (ADR-0415, ADR-0433). Lus à chaque rendu, comme le logo :
 * un logo déposé paraît sans recompiler. En campagne, la plateforme se
 * présente comme celle de l'évaluation annuelle jusque dans l'onglet
 * (ADR-0211), dès la page reçue (ADR-0451).
 */
export function generateMetadata(): Metadata {
  const icone = iconeInstallee();
  return {
    title: ANNEE_COMPILEE ? 'Évaluation annuelle · APIX S.A' : 'SGRH · APIX S.A',
    description:
      'La gestion RH et la paie de la zone UEMOA, au niveau des meilleurs SaaS mondiaux.',
    ...(icone
      ? {
          icons: {
            icon: [{ url: icone.url, type: 'image/svg+xml' }],
            // L'écran d'accueil d'un téléphone veut une image, pas un SVG.
            ...(icone.apple ? { apple: icone.apple } : {}),
          },
        }
      : {}),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Le jeton de la page (cf. middleware.ts) : sans lui, le navigateur
  // refuserait le script du thème comme n'importe quel script injecté.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    // Aucune requête vers un tiers à l'exécution : Google Sans comme la police
    // d'icônes sont servies depuis /fonts (cf. scripts/fetch-text-font.mjs).
    // Un réseau d'administration filtrant ne change donc rien à l'affichage.
    // `data-theme` est posé ici à sa valeur par DÉFAUT, puis corrigé par le
    // script ci-dessous si une préférence a été gardée.
    // Le thème ne suit plus `prefers-color-scheme` : la plateforme s'ouvre en
    // clair, et c'est l'utilisateur — pas son système — qui décide d'en
    // changer.
    // `suppressHydrationWarning` : les attributs sont modifiés avant
    // l'hydratation, et React ne doit pas le reprocher au serveur qui les
    // ignorait.
    <html lang="fr" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Les polices de toutes les pages, demandées dès la lecture du HTML,
            sans attendre la feuille de style : le texte paraît d'emblée dans
            sa police, sans passer par une autre (ADR-0282). */}
        {POLICES_PRECHARGEES.map((police) => (
          <link
            key={police}
            rel="preload"
            href={`/fonts/${police}`}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
        {/* Le navigateur efface la valeur du nonce une fois la page chargée,
            pour qu'un script injecté ne la lise pas : React trouverait
            `nonce=""` là où le serveur l'a écrite.
            Rien de ce <head> ne vient d'un module 'use client' : ce serait
            une référence à charger, et l'hydratation de toute la page
            échouerait sur un appareil lent (ADR-0450). */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: SCRIPT_AMORCAGE }}
        />
        {/* Le cadre du focus ne paraît qu'à la navigation au clavier (ADR-0138). */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: SCRIPT_CLAVIER }}
        />
      </head>
      <body>
        <Providers logo={logoInstalle()}>{children}</Providers>
      </body>
    </html>
  );
}
