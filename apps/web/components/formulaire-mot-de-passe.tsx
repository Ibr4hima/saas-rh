'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { loginInputSchema, type LoginInput, type SessionUser } from '@teranga/contracts';
import { api, ApiError } from '../lib/api';
import { memoire } from '../app/login/connexion';
import { ouvrirSession } from '../lib/session';
import { BoutonMarque } from './bouton-marque';
import { BoutonOeil, ChampMarque, SaisieMarque } from './ecran-marque';

/**
 * L'adresse entière et le mot de passe, sur l'écran de la marque : la
 * connexion de l'administration (ADR-0210), où seul un compte
 * d'administration ouvre sa session. Les agents se connectent sur `/login`,
 * à leur adresse professionnelle (ADR-0321).
 * `destination` : la page où aller une fois la session ouverte.
 */
export function FormulaireMotDePasse({
  administration = false,
  destination,
}: {
  administration?: boolean;
  destination: () => string;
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

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const { user } = await api<{ user: SessionUser }>('/auth/login', {
        method: 'POST',
        body: administration ? { ...values, administration: true } : values,
      });
      // Rien de ce qu'un autre compte a lu dans cet onglet ne lui survit.
      ouvrirSession(queryClient, user);
      router.replace(destination());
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

      {serverError ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger"
        >
          {serverError}
        </p>
      ) : null}

      <BoutonMarque enCours={isSubmitting} libelleEnCours="Connexion…">
        Se connecter
      </BoutonMarque>
    </form>
  );
}
