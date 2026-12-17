/**
 * Contrats partagés API <-> clients (web, PWA).
 * Source unique des types côté client — toute évolution est additive dans /v1 (ADR-0006).
 *
 * Simple barrière de réexport : aucune définition ici, pour qu'aucun module
 * du paquet n'ait de raison d'importer « ./index » et de recréer un cycle.
 * Les messages de validation se règlent en français dès le chargement.
 */
import './messages';
export * from './acces';
export * from './banques';
export * from './core';
export * from './connexion-par-code';
export * from './cles-d-acces';
export * from './chemin-de-retour';
export * from './dates';
export * from './dashboard';
export * from './employees';
export * from './hierarchie';
export * from './import-employes';
export * from './absences';
export * from './portal';
export * from './recruitment';
export * from './recherche';
export * from './documents';
export * from './document-requests';
export * from './cibles-des-documents';
export * from './montants';
export * from './nationalities';
export * from './profile-changes';
export * from './reference-texts';
export * from './academy';
export * from './evaluations';
export * from './entretien-annuel';
export * from './catalogue-des-formations';
export * from './import-des-objectifs';
export * from './campagne';
export * from './parcours-de-la-fiche';
export * from './bilan-des-evaluateurs';
export * from './evaluation-du-directeur';
export * from './synthese-des-evaluations';
export * from './notifications-reglages';
