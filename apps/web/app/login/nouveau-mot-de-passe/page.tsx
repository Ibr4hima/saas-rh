'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  PASSWORD_MIN_LENGTH,
  type CodeValide,
  type EtatDeLAttente,
  type SessionUser,
} from '@teranga/contracts';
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
import { clesPossibles } from '../../../lib/cles-d-acces';
import { ouvrirSession } from '../../../lib/session';
import { memoire, oublierLaConnexion, pageDeRetour, versLEcran } from '../connexion';
import { MessageDErreur } from '../demande-de-code';

/* ────────────────────────────────────────────────────────────────
   Le mot de passe, après le code juste (ADR-0321) : à créer à la première
   connexion, à changer quand il a été oublié. Il est obligatoire : la
   session s'ouvre une fois qu'il est enregistré. Puis, sur un appareil qui
   le permet, la clé d'accès, facultative (ADR-0247) ; retirée pour le
   moment, la session ouverte mène droit à la suite (ADR-0434).
   ──────────────────────────────────────────────────────────────── */

const PIED = 'Contactez la DCH en cas de soucis.';

export default function NouveauMotDePassePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [valide, setValide] = useState<CodeValide | null>(memoire.codeValide);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  /** La connexion a pris fin : retour à l'écran de la demande, avec ce qu'il faut dire. */
  const recommencer = (message: string | null) => {
    memoire.erreur = message;
    router.replace(versLEcran(memoire.depart));
  };

  // La connexion en cours, telle que le serveur la garde : la page rechargée
  // la retrouve ; le code pas encore juste, retour à son écran.
  useEffect(() => {
    let actif = true;
    api<EtatDeLAttente>('/auth/code')
      .then((etat) => {
        if (!actif) return;
        if (!etat.enAttente) return recommencer(null);
        if (etat.etape === 'code') return router.replace(versLEcran('/login/code'));
        setValide({
          motDePasse: etat.motDePasse,
          identifiant: etat.identifiant,
          prenoms: etat.prenoms,
        });
      })
      .catch(() => undefined);
    return () => {
      actif = false;
    };
    // Une fois, à l'arrivée sur l'écran.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!valide) {
    return (
      <EcranMarque titre="Votre mot de passe" pied={PIED}>
        <div className="mt-6 flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </EcranMarque>
    );
  }

  const email = valide.identifiant;
  const prenoms = valide.prenoms;
  const conforme = motDePasseConforme(password, prenoms);
  const discordance = conforme && confirm.length > 0 && password !== confirm;

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (!conforme || confirm !== password) return;
    setEnvoi(true);
    try {
      const { user } = await api<{ user: SessionUser }>('/auth/code/mot-de-passe', {
        method: 'POST',
        body: { password },
      });
      oublierLaConnexion();
      // Rien de ce qu'un autre compte a lu dans cet onglet ne lui survit.
      ouvrirSession(queryClient, user);
      // Sur un appareil qui le permet, la clé d'accès, facultative (ADR-0247),
      // quand les clés ne sont pas retirées (ADR-0434).
      router.replace(clesPossibles() ? versLEcran('/login/cle') : pageDeRetour(user));
    } catch (err) {
      if (err instanceof ApiError && err.problem.code === 'auth.connexion_expiree') {
        return recommencer(err.message);
      }
      setErreur(err instanceof ApiError ? err.message : 'Enregistrement impossible, réessayez.');
      setEnvoi(false);
    }
  };

  return (
    <EcranMarque
      titre={valide.motDePasse === 'a_creer' ? 'Créez votre mot de passe' : 'Nouveau mot de passe'}
      sousTitre="Choisissez un mot de passe robuste."
      pied={PIED}
    >
      {/* En POST, comme la connexion : un envoi avant que la page ne soit
          prête n'écrit rien dans l'adresse. */}
      <form method="post" onSubmit={enregistrer} className="mt-6 flex flex-col gap-4" noValidate>
        {/* L'identifiant, pour le gestionnaire de mots de passe du navigateur. */}
        <ChampMarque id="identifiant" label="Votre identifiant" icone="mail">
          <SaisieMarque
            id="identifiant"
            type="email"
            value={email}
            readOnly
            aria-readonly
            autoComplete="username"
            onFocus={(e) => e.currentTarget.select()}
            className="cursor-default text-ink-muted"
          />
        </ChampMarque>

        <div>
          <ChampMarque id="password" label="Mot de passe" icone="lock">
            <SaisieMarque
              id="password"
              type={showPwd ? 'text' : 'password'}
              autoComplete="new-password"
              autoFocus
              placeholder={`${PASSWORD_MIN_LENGTH} caractères minimum`}
              className="pr-11"
              maxLength={128}
              value={password}
              onChange={(e) => {
                setErreur(null);
                setPassword(e.target.value);
                // Redevenu non conforme : la confirmation repart de zéro.
                if (!motDePasseConforme(e.target.value, prenoms)) setConfirm('');
              }}
              {...SANS_COPIER_COLLER}
            />
            <BoutonOeil visible={showPwd} onToggle={() => setShowPwd((v) => !v)} />
          </ChampMarque>
          <ReglesMotDePasse password={password} prenoms={prenoms} />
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
            maxLength={128}
            value={confirm}
            disabled={!conforme}
            onChange={(e) => {
              setErreur(null);
              setConfirm(e.target.value);
            }}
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

        <MessageDErreur texte={erreur} />

        <BoutonMarque
          enCours={envoi}
          libelleEnCours="Enregistrement…"
          disabled={!conforme || confirm.length === 0 || discordance}
        >
          Enregistrer mon mot de passe
        </BoutonMarque>
      </form>
    </EcranMarque>
  );
}
