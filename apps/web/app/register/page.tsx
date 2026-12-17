'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  PASSWORD_MIN_LENGTH,
  registerInputSchema,
  type RegisterInput,
  type SessionUser,
} from '@teranga/contracts';
import { BoutonMarque } from '../../components/bouton-marque';
import {
  BoutonOeil,
  ChampMarque,
  EcranMarque,
  motDePasseConforme,
  ReglesMotDePasse,
  SaisieMarque,
  SANS_COPIER_COLLER,
} from '../../components/ecran-marque';
import { api, ApiError } from '../../lib/api';
import { enregistreEnCapitales } from '../../lib/capitales';

export default function RegisterPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirm, setConfirm] = useState('');
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerInputSchema) });
  const { errors, isSubmitting } = form.formState;

  // Suivis en direct pour cocher les règles à la frappe.
  const password = form.watch('password') ?? '';
  const givenName = form.watch('givenName') ?? '';
  // La confirmation ne vit pas dans le schéma : c'est une garde de saisie, pas
  // une donnée que l'API reçoit.
  const conforme = motDePasseConforme(password, givenName);
  const discordance = conforme && confirm.length > 0 && password !== confirm;

  // Les inscriptions ne s'ouvrent que si le serveur le permet : sinon,
  // n'importe qui créerait une organisation sur le domaine de l'APIX.
  const [ouverte, setOuverte] = useState<boolean | null>(null);
  useEffect(() => {
    api<{ ouverte: boolean }>('/auth/inscription')
      .then((r) => setOuverte(r.ouverte))
      .catch(() => setOuverte(false));
  }, []);

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await api<{ user: SessionUser }>('/auth/register', { method: 'POST', body: values });
      router.replace('/');
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Inscription impossible, réessayez.');
    }
  });

  if (ouverte === false) {
    return (
      <EcranMarque
        titre="Les inscriptions sont fermées"
        sousTitre="Les comptes sont créés sur invitation de la Direction du Capital Humain."
      >
        <Link
          href="/login"
          className="mt-6 inline-flex h-[46px] w-full items-center justify-center rounded-controle border border-transparent bg-primary text-[14.5px] font-semibold tracking-[0.01em] text-primary-ink shadow-bouton transition-[background-color,box-shadow] duration-150 hover:bg-primary-hover active:shadow-bouton-enfonce focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Se connecter
        </Link>
      </EcranMarque>
    );
  }
  if (ouverte === null) {
    return (
      <EcranMarque titre="Créer un compte">
        <div aria-busy className="h-40" />
      </EcranMarque>
    );
  }

  return (
    <EcranMarque
      titre="Créer un compte"
      sousTitre={
        <>
          Réservé aux agents disposant d&apos;une adresse{' '}
          <span className="font-semibold text-ink">@apix.sn</span>
        </>
      }
      pied={
        <>
          Déjà un compte ?{' '}
          <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      {/* En POST, comme la connexion : un envoi avant que la page ne soit
          prête n'écrit pas le mot de passe dans l'adresse. */}
      <form method="post" onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <ChampMarque
          id="organizationName"
          label="Organisation"
          icone="folder_managed"
          erreur={errors.organizationName?.message}
        >
          <SaisieMarque
            id="organizationName"
            autoFocus
            placeholder="Ex. : APIX"
            aria-invalid={errors.organizationName ? true : undefined}
            aria-describedby={errors.organizationName ? 'organizationName-erreur' : undefined}
            {...form.register('organizationName')}
          />
        </ChampMarque>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ChampMarque
            id="givenName"
            label="Prénom"
            icone="badge"
            erreur={errors.givenName?.message}
          >
            <SaisieMarque
              id="givenName"
              autoComplete="given-name"
              placeholder="Prénom"
              aria-invalid={errors.givenName ? true : undefined}
              aria-describedby={errors.givenName ? 'givenName-erreur' : undefined}
              {...form.register('givenName')}
            />
          </ChampMarque>
          <ChampMarque
            id="familyName"
            label="Nom"
            icone="badge"
            erreur={errors.familyName?.message}
          >
            <SaisieMarque
              id="familyName"
              autoComplete="family-name"
              placeholder="Nom"
              aria-invalid={errors.familyName ? true : undefined}
              aria-describedby={errors.familyName ? 'familyName-erreur' : undefined}
              {...enregistreEnCapitales(form.register('familyName'))}
            />
          </ChampMarque>
        </div>

        <ChampMarque id="email" label="Adresse email" icone="mail" erreur={errors.email?.message}>
          <SaisieMarque
            id="email"
            type="email"
            autoComplete="email"
            placeholder="Entrez votre adresse email"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-erreur' : undefined}
            {...form.register('email')}
          />
        </ChampMarque>

        <div>
          <ChampMarque
            id="password"
            label="Mot de passe"
            icone="lock"
            erreur={errors.password?.message}
          >
            <SaisieMarque
              id="password"
              type={showPwd ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={`${PASSWORD_MIN_LENGTH} caractères minimum`}
              className="pr-11"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'password-erreur' : undefined}
              {...form.register('password', {
                // Redevenu non conforme : la confirmation repart de zéro.
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  if (!motDePasseConforme(e.target.value, givenName)) setConfirm('');
                },
              })}
              {...SANS_COPIER_COLLER}
            />
            <BoutonOeil visible={showPwd} onToggle={() => setShowPwd((v) => !v)} />
          </ChampMarque>
          <ReglesMotDePasse password={password} prenoms={givenName} />
        </div>

        <ChampMarque
          id="confirm"
          label="Confirmer le mot de passe"
          icone="check_circle"
          erreur={discordance ? 'Les deux mots de passe ne correspondent pas.' : undefined}
        >
          <SaisieMarque
            id="confirm"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            className="pr-11"
            value={confirm}
            disabled={!conforme}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={discordance ? true : undefined}
            aria-describedby={discordance ? 'confirm-erreur' : undefined}
            {...SANS_COPIER_COLLER}
          />
          <BoutonOeil
            visible={showConfirm}
            onToggle={() => setShowConfirm((v) => !v)}
            disabled={!conforme}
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

        <BoutonMarque
          enCours={isSubmitting}
          libelleEnCours="Création…"
          disabled={!conforme || confirm.length === 0 || discordance}
        >
          Créer mon compte
        </BoutonMarque>
      </form>
    </EcranMarque>
  );
}
