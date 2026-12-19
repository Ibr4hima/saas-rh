'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  CLES_D_ACCES_OUVERTES,
  loginInputSchema,
  type LoginInput,
  type OptionsDeConnexion,
  type SessionUser,
} from '@teranga/contracts';
import { cn } from '@teranga/ui';
import { api, ApiError } from '../lib/api';
import { memoire } from '../app/login/connexion';
import { LIEN_DISCRET } from '../app/login/demande-de-code';
import {
  clesPossibles,
  gesteAnnule,
  presenterUneCle,
  signalerUneCleInconnue,
} from '../lib/cles-d-acces';
import { ouvrirSession } from '../lib/session';
import { BoutonMarque } from './bouton-marque';
import { BoutonOeil, ChampMarque, SaisieMarque } from './ecran-marque';
import { MessageEnLigne } from './message';

/**
 * L'adresse entière et le mot de passe, sur l'écran de la marque : la
 * connexion de l'administration (ADR-0210), où seul un compte
 * d'administration ouvre sa session. Les agents se connectent sur `/login`,
 * à leur adresse professionnelle (ADR-0321). Le compte d'administration
 * s'ouvre aussi avec sa clé d'accès, au choix (ADR-0413) : elle se présente
 * sous le bouton, quand les clés ne sont pas retirées (ADR-0434).
 * `destination` : la page où aller une fois la session ouverte, celle du
 * compte qui vient de l'ouvrir.
 */
export function FormulaireMotDePasse({
  administration = false,
  destination,
}: {
  administration?: boolean;
  destination: (compte: SessionUser) => string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Ce que l'écran précédent avait à dire (une session terminée, une saisie
  // perdue à la déconnexion), une fois (ADR-0394).
  const [serverError, setServerError] = useState<string | null>(() => memoire.erreur);
  useEffect(() => {
    memoire.erreur = null;
  }, []);
  const [showPwd, setShowPwd] = useState(false);
  const [majuscules, setMajuscules] = useState(false);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginInputSchema) });
  const { errors, isSubmitting } = form.formState;
  /** Le navigateur sait se servir des clés d'accès. Lu après le premier rendu. */
  const [cles, setCles] = useState(false);
  const [parCle, setParCle] = useState(false);
  useEffect(() => setCles(clesPossibles()), []);

  /** La clé de l'appareil, ou d'un téléphone à côté : le système demande laquelle. */
  const seConnecterAvecUneCle = async () => {
    setServerError(null);
    setParCle(true);
    let presentee: { rpId: string; identifiant: string } | null = null;
    try {
      const options = await api<OptionsDeConnexion>('/auth/cles/connexion/options', {
        method: 'POST',
      });
      const reponse = await presenterUneCle(options);
      presentee = { rpId: options.rpId, identifiant: reponse.rawId };
      const { user } = await api<{ user: SessionUser }>('/auth/cles/connexion', {
        method: 'POST',
        body: reponse,
      });
      ouvrirSession(queryClient, user);
      router.replace(destination(user));
    } catch (err) {
      setParCle(false);
      // Fenêtre du système fermée : rien à dire.
      if (gesteAnnule(err)) return;
      // Une clé retirée (ADR-0405) : l'appareil cesse de la proposer.
      if (err instanceof ApiError && err.problem.code === 'auth.cle_inconnue' && presentee) {
        signalerUneCleInconnue(presentee.rpId, presentee.identifiant);
      }
      setServerError(err instanceof ApiError ? err.message : 'Connexion impossible, réessayez.');
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const { user } = await api<{ user: SessionUser }>('/auth/login', {
        method: 'POST',
        body: administration ? { ...values, administration: true } : values,
      });
      // Rien de ce qu'un autre compte a lu dans cet onglet ne lui survit.
      ouvrirSession(queryClient, user);
      router.replace(destination(user));
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Connexion impossible, réessayez.');
    }
  });

  return (
    // En POST : envoyé avant que la page ne soit prête, le formulaire part
    // sans l'aide du script, et un GET écrirait l'e-mail et le mot de passe
    // dans l'URL, donc dans l'historique et les journaux. Une fois la page
    // prête, l'envoi passe par l'API.
    <form method="post" onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
      <ChampMarque id="email" label="Adresse email" icone="mail" erreur={errors.email?.message}>
        <SaisieMarque
          id="email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="Entrez votre adresse email"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'email-erreur' : undefined}
          {...form.register('email')}
        />
      </ChampMarque>

      <ChampMarque
        id="password"
        label="Mot de passe"
        icone="lock"
        erreur={errors.password?.message}
        ton="alerte"
        indication={majuscules ? 'Verrouillage majuscules activé sur votre clavier.' : undefined}
      >
        <SaisieMarque
          id="password"
          type={showPwd ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="••••••••"
          className="pr-11"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={
            [errors.password ? 'password-erreur' : null, majuscules ? 'password-indication' : null]
              .filter(Boolean)
              .join(' ') || undefined
          }
          {...form.register('password')}
          // Le verrouillage majuscules est LA cause silencieuse d'échec sur
          // un champ masqué : le mot de passe est juste, la casse ne l'est pas.
          onKeyUp={(e) => setMajuscules(e.getModifierState?.('CapsLock') ?? false)}
        />
        <BoutonOeil visible={showPwd} onToggle={() => setShowPwd((v) => !v)} />
      </ChampMarque>

      {serverError ? <MessageEnLigne>{serverError}</MessageEnLigne> : null}

      <BoutonMarque enCours={isSubmitting} disabled={parCle} libelleEnCours="Connexion…">
        Se connecter
      </BoutonMarque>

      {/* Sa place est gardée dès le premier rendu : le lien n'apparaît
          qu'une fois le navigateur sondé, sans faire sauter la carte
          (ADR-0396). Les clés retirées, ni lien ni place (ADR-0434). */}
      {CLES_D_ACCES_OUVERTES ? (
        <button
          type="button"
          disabled={!cles || parCle || isSubmitting}
          aria-hidden={!cles || undefined}
          tabIndex={cles ? undefined : -1}
          onClick={() => void seConnecterAvecUneCle()}
          className={cn(LIEN_DISCRET, !cles && 'invisible')}
        >
          {parCle ? 'Connexion…' : 'Se connecter avec une clé d’accès'}
        </button>
      ) : null}
    </form>
  );
}
