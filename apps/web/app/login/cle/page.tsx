'use client';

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
import { pageDeRetour, versLEcran } from '../connexion';

/* ────────────────────────────────────────────────────────────────
   Le mot de passe enregistré après le code (ADR-0321) : la clé d'accès de
   cet appareil (ADR-0247). Un geste, et le système demande Face ID,
   l'empreinte ou le code de l'appareil ; les fois suivantes, la clé ouvre
   la session sans mot de passe.

   Facultative pour chaque compte, l'administration et la DCH comprises
   (ADR-0413) : « Plus tard » laisse passer, le mot de passe suffit.
   ──────────────────────────────────────────────────────────────── */

const ALERTE =
  'rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger';
const LIEN =
  'mx-auto -mt-1 text-[13px] font-semibold text-ink-muted underline-offset-4 hover:text-primary hover:underline disabled:opacity-60';

export default function CleDAccesPage() {
  const router = useRouter();
  const me = useMe();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Le navigateur sait créer une clé. Lu après le premier rendu. */
  const [possible, setPossible] = useState<boolean | null>(null);

  const continuer = () => router.replace(pageDeRetour());

  useEffect(() => setPossible(clesPossibles()), []);

  // Un navigateur sans clés d'accès n'a rien à proposer ici.
  useEffect(() => {
    if (possible === false) router.replace(pageDeRetour());
  }, [possible, router]);

  // La session a pris fin entre-temps : la connexion.
  useEffect(() => {
    if (me.isError && me.error instanceof ApiError && me.error.problem.status === 401) {
      router.replace(versLEcran('/login'));
    }
  }, [me.isError, me.error, router]);

  /** La clé créée, ou déjà sur l'appareil : la suite. */
  const fini = () => {
    retenirLAppareil(true);
    continuer();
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
      fini();
    } catch (err) {
      // L'appareil garde déjà une clé de ce compte : rien à créer.
      if (cleDejaSurLAppareil(err)) return fini();
      if (err instanceof ApiError && err.problem.status === 401) {
        return router.replace(versLEcran('/login'));
      }
      setErreur(
        gesteAnnule(err)
          ? 'La clé d’accès n’a pas été créée. Réessayez, ou continuez plus tard.'
          : err instanceof ApiError
            ? err.message
            : 'Création impossible, réessayez.',
      );
      setEnCours(false);
    }
  };

  // Jusqu'à la session et au navigateur sondé ; sans clés, la suite arrive.
  if (!me.data || !possible) {
    return (
      <EcranMarque titre="Créez votre clé d’accès" pied="Contactez la DCH en cas de soucis.">
        <div className="mt-6 flex flex-col gap-3">
          <Skeleton className="h-11 w-full" />
        </div>
      </EcranMarque>
    );
  }

  return (
    <EcranMarque
      titre="Créez votre clé d’accès"
      // « Face ID » ne se coupe pas en bout de ligne.
      sousTitre={
        'Connectez-vous avec Face\u00a0ID, votre empreinte ou le code de votre appareil lors de vos prochaines connexions.'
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

        <button type="button" onClick={continuer} disabled={enCours} className={LIEN}>
          Plus tard
        </button>
      </form>
    </EcranMarque>
  );
}
