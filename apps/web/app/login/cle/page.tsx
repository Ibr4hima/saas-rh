'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { OptionsDeCreation } from '@teranga/contracts';
import { Skeleton } from '@teranga/ui';
import { BoutonMarque } from '../../../components/bouton-marque';
import { EcranMarque } from '../../../components/ecran-marque';
import { api, ApiError } from '../../../lib/api';
import {
  cleDejaSurLAppareil,
  clesPossibles,
  creerUneCle,
  gesteAnnule,
  retenirLAppareil,
} from '../../../lib/cles-d-acces';
import { useMe } from '../../../lib/hooks';
import { fermerSession } from '../../../lib/session';
import { ecranDeConnexion, pageDeRetour, versLEcran } from '../connexion';

/* ────────────────────────────────────────────────────────────────
   Le mot de passe enregistré après le code (ADR-0321) : la clé d'accès de
   cet appareil (ADR-0247). Un geste, et le système demande Face ID,
   l'empreinte ou le code de l'appareil ; les fois suivantes, la clé ouvre
   la session sans mot de passe.

   Facultative pour un agent : « Plus tard » laisse passer. Obligatoire pour
   un compte d'administration ou de la DCH, qui ne s'ouvre qu'avec elle
   (ADR-0399) : pas de « Plus tard », et un navigateur qui ne sait pas
   créer de clé le dit au lieu de laisser passer.
   ──────────────────────────────────────────────────────────────── */

const ALERTE =
  'rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger';
const LIEN =
  'mx-auto -mt-1 text-[13px] font-semibold text-ink-muted underline-offset-4 hover:text-primary hover:underline disabled:opacity-60';

export default function CleDAccesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Le navigateur sait créer une clé. Lu après le premier rendu. */
  const [possible, setPossible] = useState<boolean | null>(null);
  const obligatoire = me.data?.cleDAcces === 'a_creer';

  const continuer = () => router.replace(pageDeRetour());

  useEffect(() => setPossible(clesPossibles()), []);

  // Un navigateur sans clés d'accès n'a rien à proposer ici, sauf au compte
  // qui ne peut pas s'en passer : l'écran le lui dit.
  useEffect(() => {
    if (possible === false && me.data && !obligatoire) router.replace(pageDeRetour());
  }, [possible, me.data, obligatoire, router]);

  // La session a pris fin entre-temps : la connexion.
  useEffect(() => {
    if (me.isError && me.error instanceof ApiError && me.error.problem.status === 401) {
      router.replace(versLEcran('/login'));
    }
  }, [me.isError, me.error, router]);

  /** La clé créée : la session la porte désormais, /me le dit avant d'aller plus loin. */
  const fini = async () => {
    retenirLAppareil(true);
    if (obligatoire) await queryClient.refetchQueries({ queryKey: ['me'] });
    continuer();
  };

  const seDeconnecter = async () => {
    setEnCours(true);
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    const administration = me.data?.role === 'admin';
    fermerSession(queryClient);
    router.replace(ecranDeConnexion(administration));
  };

  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      const options = await api<OptionsDeCreation>('/auth/cles/creation/options', {
        method: 'POST',
      });
      const reponse = await creerUneCle(options);
      await api('/auth/cles/creation', { method: 'POST', body: reponse });
      await fini();
    } catch (err) {
      // L'appareil garde déjà une clé de ce compte : rien à créer.
      if (cleDejaSurLAppareil(err) && !obligatoire) return fini();
      if (err instanceof ApiError && err.problem.status === 401) {
        return router.replace(versLEcran('/login'));
      }
      setErreur(
        gesteAnnule(err)
          ? obligatoire
            ? 'La clé d’accès n’a pas été créée. Réessayez : votre compte ne s’ouvre qu’avec elle.'
            : 'La clé d’accès n’a pas été créée. Réessayez, ou continuez plus tard.'
          : cleDejaSurLAppareil(err)
            ? 'Cet appareil garde déjà une clé de votre compte : déconnectez-vous, puis connectez-vous avec elle.'
            : err instanceof ApiError
              ? err.message
              : 'Création impossible, réessayez.',
      );
      setEnCours(false);
    }
  };

  if (!me.data || possible === null) {
    return (
      <EcranMarque titre="Créez votre clé d’accès" pied="Contactez la DCH en cas de soucis.">
        <div className="mt-6 flex flex-col gap-3">
          <Skeleton className="h-11 w-full" />
        </div>
      </EcranMarque>
    );
  }

  // Le compte ne peut pas s'en passer, et ce navigateur ne sait pas la créer.
  if (obligatoire && !possible) {
    return (
      <EcranMarque
        titre="Votre clé d’accès"
        sousTitre="Ce navigateur ne sait pas créer de clé d’accès. Ouvrez la plateforme dans un navigateur à jour (Chrome, Edge, Safari ou Firefox), sur un appareil qui a Face ID, une empreinte, Windows Hello ou un code."
        pied="Contactez la DCH en cas de soucis."
      >
        <div className="mt-6 flex flex-col gap-4">
          <button type="button" onClick={seDeconnecter} disabled={enCours} className={LIEN}>
            Se déconnecter
          </button>
        </div>
      </EcranMarque>
    );
  }

  return (
    <EcranMarque
      titre="Créez votre clé d’accès"
      // « Face ID » ne se coupe pas en bout de ligne.
      sousTitre={
        obligatoire
          ? 'Votre compte a des droits d’administration ou de la DCH : il s’ouvre désormais avec une clé d’accès, Face\u00a0ID, votre empreinte ou le code de votre appareil.'
          : 'Connectez-vous avec Face\u00a0ID, votre empreinte ou le code de votre appareil lors de vos prochaines connexions.'
      }
      pied="Contactez la DCH en cas de soucis."
    >
      <form method="post" onSubmit={creer} className="mt-6 flex flex-col gap-4" noValidate>
        {erreur ? (
          <p role="alert" className={ALERTE}>
            {erreur}
          </p>
        ) : null}

        <BoutonMarque enCours={enCours} libelleEnCours="Création de la clé…">
          Créer ma clé d’accès
        </BoutonMarque>

        {obligatoire ? (
          <button type="button" onClick={seDeconnecter} disabled={enCours} className={LIEN}>
            Se déconnecter
          </button>
        ) : (
          <button type="button" onClick={continuer} disabled={enCours} className={LIEN}>
            Plus tard
          </button>
        )}
      </form>
    </EcranMarque>
  );
}
