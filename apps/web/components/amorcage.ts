/**
 * Le script d'amorçage du thème, et ce qu'il partage avec ThemeProvider
 * (components/preferences.tsx).
 *
 * Un module ordinaire, sans 'use client', comme components/clavier.ts. Le
 * gabarit racine, un composant serveur, le lit pour écrire le <head>. Lu
 * depuis un module client, le texte du script voyageait comme une référence
 * au module, que le navigateur devait charger avant de pouvoir hydrater le
 * <head>. Sur un appareil lent, React attendait ce chargement au milieu du
 * <head>, reprenait le <body> au mauvais endroit, puis jetait la page reçue
 * du serveur pour la redessiner en entier : un écran qui se redessine, et le
 * champ déjà rempli qui se vide (ADR-0450).
 */

export const CLE_THEME = 'teranga-theme';

/**
 * Les pages toujours en clair (ADR-0187) : les pages publiques, vues par des
 * personnes extérieures. Les écrans de la connexion, de l'inscription et des
 * clés du compte suivent le thème de ce navigateur, comme l'application
 * (ADR-0430).
 */
export const PAGES_EN_CLAIR = /^\/(postuler|verifier)\//;

/** Le script inline du <head>. Écrit en une ligne, sans dépendance, et
    tolérant à l'échec : en navigation privée, `localStorage` peut lever.
    Les pages toujours en clair le sont dès le premier pixel. */
export const SCRIPT_AMORCAGE = `try{document.documentElement.dataset.theme=/${PAGES_EN_CLAIR.source}/.test(location.pathname)||localStorage.getItem('${CLE_THEME}')!=='sombre'?'light':'dark'}catch(e){}`;
