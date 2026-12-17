'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PASSWORD_MIN_LENGTH, type AcceptResult, type InvitationInfo } from '@teranga/contracts';
import { Skeleton } from '@teranga/ui';
import { BoutonMarque } from '../../../components/bouton-marque';
import {
  BoutonOeil,
  ChampMarque,
  EcranMarque,
  motDePasseConforme,
  ReglesMotDePasse,
  SaisieMarque,
  SANS_COPIER_COLLER,
} from '../../../components/ecran-marque';
import { api, ApiError } from '../../../lib/api';
import { ouvrirSession } from '../../../lib/session';

/**
 * L'accueil s'accorde avec la personne invitée. Sans genre au dossier, la
 * forme inclusive : mieux vaut « Apixien·ne » qu'un masculin posé au hasard
 * sur quelqu'un dont on n'a pas l'information.
 */
function apixien(gender: 'female' | 'male' | null | undefined): string {
  if (gender === 'female') return 'Apixienne';
  if (gender === 'male') return 'Apixien';
  return 'Apixien·ne';
}

const INVALID_MESSAGES: Record<string, string> = {
  expired: 'Cette invitation a expiré. Demandez à votre service RH de vous en renvoyer une.',
  used: 'Cette invitation a déjà été utilisée. Connectez-vous avec votre compte.',
  not_found: "Ce lien d'invitation n'est pas valide.",
};

export default function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const accept = useMutation({
    mutationFn: () =>
      api<AcceptResult>(`/invitations/${token}/accept`, { method: 'POST', body: { password } }),
    onSuccess: () => {
      ouvrirSession(queryClient);
      router.replace('/moi');
    },
    onError: (err) =>
      setServerError(err instanceof ApiError ? err.message : 'Activation impossible, réessayez.'),
  });

  const info = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api<InvitationInfo>(`/invitations/${token}`),
    retry: false,
    // Acceptée, l'invitation ne se relit plus : l'ouverture de la session
    // vide le cache, et relue, elle répondrait « déjà utilisée » le temps que
    // le portail se charge.
    enabled: accept.isIdle || accept.isError,
  });

  // Ce que l'invitation disait, gardé jusqu'à l'arrivée sur le portail : le
  // cache vidé, la page reste celle qu'on vient de valider.
  const [lue, setLue] = useState<InvitationInfo | null>(null);
  useEffect(() => {
    if (info.data) setLue(info.data);
  }, [info.data]);
  const invitation = info.data ?? lue;

  if (info.isLoading) {
    return (
      <EcranMarque titre="Activation du compte">
        <div className="mt-6 flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </EcranMarque>
    );
  }

  if (!invitation?.valid) {
    return (
      <EcranMarque
        titre="Invitation indisponible"
        sousTitre={INVALID_MESSAGES[invitation?.reason ?? 'not_found']}
        pied={
          <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">
            Aller à la connexion
          </Link>
        }
      >
        <div />
      </EcranMarque>
    );
  }

  const invite = invitation;
  // Un compte en service porte cette adresse : son mot de passe le relie au
  // dossier, sans en choisir un autre.
  const relier = invite.accueil === 'compte';
  const conforme = motDePasseConforme(password, invite.givenName ?? '');
  const discordance = conforme && confirm.length > 0 && password !== confirm;

  return (
    <EcranMarque
      titre={`${invite.accueil === 'retour' ? 'Bon retour' : 'Bienvenue'}, ${invite.givenName}`}
      sousTitre={
        invite.accueil === 'retour' ? (
          'Ravis de vous revoir.'
        ) : relier ? (
          'Reliez votre compte à votre dossier.'
        ) : (
          <>Rejoignez-nous en tant qu’{apixien(invite.gender)}.</>
        )
      }
    >
      {/* En POST, comme la connexion : un envoi avant que la page ne soit
          prête n'écrit rien dans l'adresse. */}
      <form
        method="post"
        className="mt-6 flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setServerError(null);
          accept.mutate();
        }}
      >
        {/* L'identifiant se lit comme les autres champs, mais ne se saisit pas :
            il vient de l'invitation. `readOnly` plutôt que `disabled` — le
            champ reste sélectionnable, copiable et annoncé. */}
        <ChampMarque id="identifiant" label="Votre identifiant" icone="mail">
          <SaisieMarque
            id="identifiant"
            type="email"
            value={invite.email ?? ''}
            readOnly
            aria-readonly
            onFocus={(e) => e.currentTarget.select()}
            className="cursor-default text-ink-muted"
          />
        </ChampMarque>

        {relier ? (
          <ChampMarque id="password" label="Mot de passe de votre compte" icone="lock">
            <SaisieMarque
              id="password"
              type={showPwd ? 'text' : 'password'}
              autoComplete="current-password"
              autoFocus
              placeholder="••••••••"
              className="pr-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <BoutonOeil visible={showPwd} onToggle={() => setShowPwd((v) => !v)} />
          </ChampMarque>
        ) : (
          <>
            <div>
              <ChampMarque id="password" label="Choisissez un mot de passe" icone="lock">
                <SaisieMarque
                  id="password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  autoFocus
                  placeholder={`${PASSWORD_MIN_LENGTH} caractères minimum`}
                  className="pr-11"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    // Redevenu non conforme : la confirmation repart de zéro.
                    if (!motDePasseConforme(e.target.value, invite.givenName ?? '')) setConfirm('');
                  }}
                  {...SANS_COPIER_COLLER}
                />
                <BoutonOeil visible={showPwd} onToggle={() => setShowPwd((v) => !v)} />
              </ChampMarque>
              {/* Les règles verrouillent la confirmation. */}
              <ReglesMotDePasse password={password} prenoms={invite.givenName ?? ''} />
            </div>

            <ChampMarque
              id="confirm"
              label="Confirmez le mot de passe"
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
          </>
        )}

        {serverError ? (
          <p
            role="alert"
            className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger"
          >
            {serverError}
          </p>
        ) : null}

        <BoutonMarque
          enCours={accept.isPending || accept.isSuccess}
          libelleEnCours={relier ? 'Connexion…' : 'Activation…'}
          disabled={
            relier ? password.length === 0 : !conforme || confirm.length === 0 || discordance
          }
        >
          {relier ? 'Relier mon compte' : 'Activer mon compte'}
        </BoutonMarque>
      </form>
    </EcranMarque>
  );
}
