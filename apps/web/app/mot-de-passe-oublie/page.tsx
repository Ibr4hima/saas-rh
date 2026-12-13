'use client';

import { MOT_DE_PASSE_OUBLIE } from '../login/connexion';
import { DemandeDeCode } from '../login/demande-de-code';

/**
 * Mot de passe oublié (ADR-0321) : comme à la première connexion, le nom de
 * famille et l'adresse professionnelle, un code reçu par email, puis le
 * nouveau mot de passe.
 */
export default function MotDePasseOubliePage() {
  return (
    <DemandeDeCode
      depart={MOT_DE_PASSE_OUBLIE}
      titre="Mot de passe oublié"
      sousTitre="Recevez un code par email pour choisir un nouveau mot de passe."
    />
  );
}
