'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { api } from '../lib/api';
import { memoire, versLaConnexion } from '../app/login/connexion';

/* ────────────────────────────────────────────────────────────────
   Un compte d'administration ou de la DCH sans sa clé d'accès (ADR-0399).
   Venu du courriel (le code ou le lien reçu), il la crée tout de suite,
   sur l'écran de la clé. Venu du seul mot de passe (une session ouverte
   avant cette règle, ou avant que la DCH ne lui confie une habilitation),
   la session ne sert plus : elle se ferme, et l'écran de connexion dit
   pourquoi. La page d'où l'on venait attend dans les deux cas.
   ──────────────────────────────────────────────────────────────── */

export const RECONNEXION_PAR_CLE =
  'Votre compte a des droits d’administration ou de la DCH : il s’ouvre désormais avec sa clé d’accès. Pas encore de clé ? Passez par « Mot de passe oublié ? » pour la créer.';

export function CleDAccesExigee({
  etat,
  administration,
}: {
  etat: 'a_creer' | 'a_presenter';
  administration: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    const suite = `${window.location.pathname}${window.location.search}`;
    if (etat === 'a_creer') {
      router.replace(`/login/cle?suite=${encodeURIComponent(suite)}`);
      return;
    }
    let actif = true;
    void (async () => {
      memoire.erreur = RECONNEXION_PAR_CLE;
      // Déjà refusée ou réseau coupé : la session ne sert de toute façon plus.
      await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
      if (actif) router.replace(versLaConnexion(false, administration));
    })();
    return () => {
      actif = false;
    };
  }, [etat, administration, router]);
  return <div className="min-h-dvh bg-bg" />;
}
