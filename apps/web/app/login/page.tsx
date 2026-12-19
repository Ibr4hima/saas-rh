'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  adresseProfessionnelle,
  CLES_D_ACCES_OUVERTES,
  DOMAINE_COURRIEL_PRO,
  type OptionsDeConnexion,
  type SessionUser,
} from '@teranga/contracts';
import { cn } from '@teranga/ui';
import { BoutonMarque } from '../../components/bouton-marque';
import { BoutonOeil, ChampMarque, EcranMarque, SaisieMarque } from '../../components/ecran-marque';
import { api, ApiError } from '../../lib/api';
import { anticiperLaPage, useAnneeDeLaCampagne } from '../../lib/campagne';
import {
  clesPossibles,
  gesteAnnule,
  presenterUneCle,
  signalerUneCleInconnue,
} from '../../lib/cles-d-acces';
import { useSaisieDAvantLaPage } from '../../lib/saisie-avant-la-page';
import { ouvrirSession } from '../../lib/session';
import {
  memoire,
  MOT_DE_PASSE_OUBLIE,
  oublierLaConnexion,
  pageAttendue,
  pageDeRetour,
  PREMIERE_CONNEXION,
  useEcranDeConnexion,
} from './connexion';
import {
  ChampAdresseProfessionnelle,
  DOMAINE,
  LIEN_DISCRET,
  MessageDErreur,
} from './demande-de-code';

/* ────────────────────────────────────────────────────────────────
   La connexion (ADR-0321) : l'adresse professionnelle et le mot de passe,
   ou la clé d'accès (ADR-0247). Le mot de passe se crée à la première
   connexion, après un code reçu par email ; oublié, il se change de la
   même façon.

   L'écran s'ouvre toujours sur l'adresse et le mot de passe, même sur un
   appareil qui a déjà servi une clé (ADR-0431). La clé reste à un geste,
   sous le bouton : celle de l'appareil, d'un téléphone, ou synchronisée
   depuis un autre appareil. Pour le moment, les clés sont retirées
   (ADR-0434) : l'écran n'a que l'adresse et le mot de passe.
   ──────────────────────────────────────────────────────────────── */

export default function ConnexionPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const ecran = useEcranDeConnexion();
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  // Tapé avant que la page ne soit prête, le mot de passe reste (ADR-0450).
  const champMotDePasse = useRef<HTMLInputElement>(null);
  useSaisieDAvantLaPage(champMotDePasse, motDePasse, setMotDePasse);
  const [visible, setVisible] = useState(false);
  const [majuscules, setMajuscules] = useState(false);
  // Ce que l'écran précédent avait à dire (une saisie perdue à la
  // déconnexion, une session terminée), une fois (ADR-0394).
  const [erreur, setErreur] = useState<string | null>(() => memoire.erreur);
  const [envoi, setEnvoi] = useState(false);
  /** Le navigateur sait se servir des clés d'accès. Lu après le premier rendu. */
  const [cles, setCles] = useState(false);
  const [parCle, setParCle] = useState(false);

  useEffect(() => {
    memoire.erreur = null;
  }, []);

  useEffect(() => {
    setCles(clesPossibles());
  }, []);

  // La page d'après se charge pendant la saisie : la session ouverte, il ne
  // reste plus que ses données à lire (ADR-0450).
  const annee = useAnneeDeLaCampagne();
  useEffect(() => {
    if (annee === undefined) return;
    const page = pageAttendue(annee !== null);
    if (page) router.prefetch(page);
  }, [annee, router]);

  /**
   * La session ouverte : rien de ce qu'un autre compte a lu dans cet onglet
   * ne lui survit. La page du compte, directement, et ses données lues en
   * même temps qu'elle s'affiche (ADR-0450).
   */
  const entrer = (compte: SessionUser) => {
    oublierLaConnexion();
    ouvrirSession(queryClient, compte);
    const page = pageDeRetour(compte);
    router.replace(page);
    // Après la remise à zéro que l'ouverture de session déclenche quand le
    // compte change (cf. useGardeDeSession).
    queueMicrotask(() => anticiperLaPage(queryClient, page));
  };

  /** La clé de l'appareil, ou d'un téléphone à côté : le système demande laquelle. */
  const seConnecterAvecUneCle = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErreur(null);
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
      entrer(user);
    } catch (err) {
      setParCle(false);
      // Fenêtre du système fermée : rien à dire.
      if (gesteAnnule(err)) return;
      if (err instanceof ApiError && err.problem.code === 'auth.cle_inconnue') {
        // Une clé retirée (ADR-0405) : l'appareil cesse de la proposer.
        if (presentee) signalerUneCleInconnue(presentee.rpId, presentee.identifiant);
      }
      setErreur(err instanceof ApiError ? err.message : 'Connexion impossible, réessayez.');
    }
  };

  const seConnecter = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    const adresse = adresseProfessionnelle(email);
    if (adresse === null) {
      return setErreur(`Utilisez votre adresse professionnelle @${DOMAINE_COURRIEL_PRO}.`);
    }
    if (!adresse || !motDePasse) return setErreur('Merci de renseigner les deux champs.');
    setEnvoi(true);
    try {
      const { user } = await api<{ user: SessionUser }>('/auth/login', {
        method: 'POST',
        body: { email: adresse, password: motDePasse },
      });
      entrer(user);
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Connexion impossible, réessayez.');
      setEnvoi(false);
    }
  };

  const sousTitre = (
    <>
      Accédez à votre espace avec votre compte{' '}
      <span className="font-semibold text-ink">{DOMAINE}</span>
    </>
  );

  return (
    <EcranMarque
      titre="Connexion"
      sousTitre={sousTitre}
      pied={
        // Sur un petit écran, l'un sous l'autre : le point ne reste pas en bout de ligne.
        <span className="flex flex-col items-center gap-1.5 sm:flex-row sm:justify-center sm:gap-2.5">
          <Link
            href={ecran(PREMIERE_CONNEXION)}
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Première connexion
          </Link>
          <span aria-hidden className="hidden sm:inline">
            ·
          </span>
          <Link
            href={ecran(MOT_DE_PASSE_OUBLIE)}
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Mot de passe oublié ?
          </Link>
        </span>
      }
    >
      {/* En POST : envoyé avant que la page ne soit prête, le formulaire
          n'écrit ni l'adresse ni le mot de passe dans l'URL. */}
      <form method="post" onSubmit={seConnecter} className="mt-6 flex flex-col gap-4" noValidate>
        <ChampAdresseProfessionnelle
          valeur={email}
          autoFocus
          onChange={(locale) => {
            setErreur(null);
            setEmail(locale);
          }}
        />

        <ChampMarque
          id="password"
          label="Mot de passe"
          icone="lock"
          ton="alerte"
          indication={majuscules ? 'Verrouillage majuscules activé sur votre clavier.' : undefined}
        >
          <SaisieMarque
            ref={champMotDePasse}
            id="password"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
            className="pr-11"
            maxLength={128}
            aria-describedby={majuscules ? 'password-indication' : undefined}
            value={motDePasse}
            onChange={(e) => {
              setErreur(null);
              setMotDePasse(e.target.value);
            }}
            // Le verrouillage majuscules est LA cause silencieuse d'échec sur
            // un champ masqué : le mot de passe est juste, la casse ne l'est pas.
            onKeyUp={(e) => setMajuscules(e.getModifierState?.('CapsLock') ?? false)}
          />
          <BoutonOeil visible={visible} onToggle={() => setVisible((v) => !v)} />
        </ChampMarque>

        <MessageDErreur texte={erreur} />

        <BoutonMarque enCours={envoi} disabled={parCle} libelleEnCours="Connexion…">
          Se connecter
        </BoutonMarque>

        {/* Sa place est gardée dès le premier rendu : le lien n'apparaît
            qu'une fois le navigateur sondé, sans faire sauter la carte
            (ADR-0396). Les clés retirées, ni lien ni place (ADR-0434). */}
        {CLES_D_ACCES_OUVERTES ? (
          <button
            type="button"
            disabled={!cles || parCle || envoi}
            aria-hidden={!cles || undefined}
            tabIndex={cles ? undefined : -1}
            onClick={() => void seConnecterAvecUneCle()}
            className={cn(LIEN_DISCRET, !cles && 'invisible')}
          >
            {parCle ? 'Connexion…' : 'Se connecter avec une clé d’accès'}
          </button>
        ) : null}
      </form>
    </EcranMarque>
  );
}
