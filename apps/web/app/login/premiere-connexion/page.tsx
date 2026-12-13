'use client';

import { PREMIERE_CONNEXION } from '../connexion';
import { DemandeDeCode } from '../demande-de-code';

/**
 * La première connexion (ADR-0321) : le nom de famille et l'adresse
 * professionnelle, un code reçu par email, puis le mot de passe à créer.
 */
export default function PremiereConnexionPage() {
  return (
    <DemandeDeCode
      depart={PREMIERE_CONNEXION}
      titre="Première connexion"
      sousTitre="Recevez un code par email pour créer votre mot de passe."
    />
  );
}
