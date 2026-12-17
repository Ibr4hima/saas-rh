'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { demandeDeLienSchema, type DemandeDeLien } from '@teranga/contracts';
import { BoutonMarque } from '../../../components/bouton-marque';
import { ChampMarque, EcranMarque, SaisieMarque } from '../../../components/ecran-marque';
import { api, ApiError } from '../../../lib/api';

/**
 * Le mot de passe oublié d'un compte d'administration (ADR-0392). Ce compte
 * n'a pas d'adresse de l'APIX : la connexion par code, celle des agents, ne
 * le trouve pas. Son adresse reçoit un lien, valable une heure, qui mène au
 * choix d'un nouveau mot de passe. La réponse est la même, que l'adresse ait
 * un compte ou non.
 */
export default function MotDePasseOublieDeLAdministrationPage() {
  const [envoye, setEnvoye] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<DemandeDeLien>({ resolver: zodResolver(demandeDeLienSchema) });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await api('/auth/mot-de-passe-oublie', { method: 'POST', body: values });
      setEnvoye(true);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Envoi impossible, réessayez.');
    }
  });

  return (
    <EcranMarque
      titre="Mot de passe oublié"
      sousTitre="Recevez un lien par email pour choisir un nouveau mot de passe."
      pied={
        <>
          Vous l’avez retrouvé ?{' '}
          <Link
            href="/admin/connexion"
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Connectez-vous
          </Link>
          .
        </>
      }
      note={{ icone: 'lock', texte: 'Accès réservé aux comptes d’administration' }}
    >
      {envoye ? (
        <p
          role="status"
          className="mt-6 rounded-lg border border-success/20 bg-success/10 px-3.5 py-3 text-center text-[13px] font-medium text-ink"
        >
          Si un compte porte cette adresse, un lien vient d’y être envoyé. Il est valable une heure.
        </p>
      ) : (
        // En POST : envoyé avant que la page ne soit prête, le formulaire
        // n'écrit pas l'adresse dans l'URL.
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

          {serverError ? (
            <p
              role="alert"
              className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger"
            >
              {serverError}
            </p>
          ) : null}

          <BoutonMarque enCours={isSubmitting} libelleEnCours="Envoi…">
            Recevoir le lien
          </BoutonMarque>
        </form>
      )}
    </EcranMarque>
  );
}
