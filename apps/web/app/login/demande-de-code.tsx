'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  DOMAINE_COURRIEL_PRO,
  saisieDeLaPartieLocale,
  type AttenteDuCode,
} from '@teranga/contracts';
import { BoutonMarque } from '../../components/bouton-marque';
import { ChampMarque, EcranMarque, SaisieMarque } from '../../components/ecran-marque';
import { api, ApiError } from '../../lib/api';
import {
  memoire,
  nomEnCapitales,
  useEcranDeConnexion,
  versLEcran,
  type MOT_DE_PASSE_OUBLIE,
  type PREMIERE_CONNEXION,
} from './connexion';

/* ────────────────────────────────────────────────────────────────
   La demande d'un code (ADR-0204), pour la première connexion comme pour
   le mot de passe oublié (ADR-0321) : le nom de famille et l'adresse
   professionnelle. Si elles correspondent à un compte, un code part à
   cette adresse ; l'écran suivant le demande, puis le mot de passe.
   L'écran suivant dit la même chose que le couple soit juste ou non : le
   serveur ne le dit pas non plus.
   ──────────────────────────────────────────────────────────────── */

/** Un lien discret sous le bouton. */
export const LIEN_DISCRET =
  'mx-auto -mt-1 text-[13px] font-semibold text-ink-muted underline-offset-4 hover:text-primary hover:underline disabled:opacity-60';

export const DOMAINE = `@${DOMAINE_COURRIEL_PRO}`;

/**
 * La saisie du nom passée en capitales, sans accents, le curseur laissé où
 * il était. Le champ est corrigé sur-le-champ, curseur compris : React, qui
 * y trouve déjà la bonne valeur, ne la réécrit pas, ce qui renverrait le
 * curseur au bout. Rien n'attend la frappe suivante.
 */
function enCapitales(champ: HTMLInputElement): string {
  const valeur = nomEnCapitales(champ.value);
  if (valeur !== champ.value) {
    const { selectionStart, selectionEnd } = champ;
    champ.value = valeur;
    champ.setSelectionRange(selectionStart, selectionEnd);
  }
  return valeur;
}

/**
 * Le champ de l'adresse professionnelle : la partie avant « @ » seule, le
 * domaine posé dans le champ, sans les propositions du navigateur
 * (ADR-0230). « @ », les espaces et ce qu'une adresse ne porte pas ne s'y
 * écrivent pas ; une adresse collée n'y laisse que sa partie locale
 * (ADR-0354).
 */
export function ChampAdresseProfessionnelle({
  valeur,
  onChange,
  autoFocus,
}: {
  valeur: string;
  onChange: (locale: string) => void;
  autoFocus?: boolean;
}) {
  // Pendant une composition (une touche morte, le clavier d'un téléphone),
  // la saisie reste telle quelle : la corriger la romprait. Elle se corrige
  // à la fin, depuis la valeur d'avant.
  const avantLaComposition = useRef<string | null>(null);
  /** Ce qui a été tapé de « @apix.sn » au bout du champ, sans s'écrire. */
  const domaine = useRef<number | null>(null);

  /**
   * Le champ corrigé sur-le-champ, curseur compris : React, qui y trouve
   * déjà la bonne valeur, ne la réécrit pas, ce qui renverrait le curseur
   * au bout (comme le nom, ADR-0229).
   */
  const corriger = (champ: HTMLInputElement, avant: string) => {
    const {
      valeur: corrigee,
      curseur,
      domaine: suite,
    } = saisieDeLaPartieLocale(avant, champ.value, domaine.current);
    domaine.current = suite;
    if (corrigee !== champ.value) {
      champ.value = corrigee;
      champ.setSelectionRange(curseur, curseur);
    }
    onChange(corrigee);
  };

  return (
    <ChampMarque id="email" label="Email professionnel" icone="mail">
      <SaisieMarque
        id="email"
        type="text"
        inputMode="email"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        data-1p-ignore
        data-lpignore="true"
        maxLength={254}
        autoFocus={autoFocus}
        aria-describedby="email-domaine"
        className="pr-24"
        value={valeur}
        onCompositionStart={() => {
          avantLaComposition.current = valeur;
        }}
        onChange={(e) => {
          if ((e.nativeEvent as InputEvent).isComposing) onChange(e.target.value);
          else corriger(e.currentTarget, valeur);
        }}
        onCompositionEnd={(e) => {
          corriger(e.currentTarget, avantLaComposition.current ?? valeur);
          avantLaComposition.current = null;
        }}
        // Hors du champ, le domaine en cours s'oublie : au retour, la frappe écrit la partie locale.
        onBlur={() => {
          domaine.current = null;
        }}
      />
      <span
        id="email-domaine"
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[14.5px] text-ink-muted"
      >
        {DOMAINE}
      </span>
    </ChampMarque>
  );
}

/** Une erreur, en tête du bouton. */
export function MessageDErreur({ texte }: { texte: string | null }) {
  return texte ? (
    <p
      role="alert"
      className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger"
    >
      {texte}
    </p>
  ) : null;
}

export function DemandeDeCode({
  depart,
  titre,
  sousTitre,
}: {
  /** Cet écran : le code, expiré ou à corriger, y ramène. */
  depart: typeof PREMIERE_CONNEXION | typeof MOT_DE_PASSE_OUBLIE;
  titre: string;
  sousTitre: string;
}) {
  const router = useRouter();
  const ecran = useEcranDeConnexion();
  // Revenu de l'écran du code (« Modifier mes informations »), le formulaire
  // retrouve ce qui avait été saisi ici.
  const [nom, setNom] = useState(memoire.depart === depart ? memoire.nom : '');
  const [email, setEmail] = useState(memoire.depart === depart ? memoire.email : '');
  const [erreur, setErreur] = useState<string | null>(memoire.erreur);
  const [envoi, setEnvoi] = useState(false);

  // L'erreur rapportée de l'écran du code ne se montre qu'une fois.
  useEffect(() => {
    memoire.erreur = null;
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (!nom.trim() || !email.trim()) return setErreur('Merci de renseigner les deux champs.');
    setEnvoi(true);
    try {
      const attente = await api<AttenteDuCode>('/auth/code/demande', {
        method: 'POST',
        body: { nom, email },
      });
      Object.assign(memoire, { nom, email, attente, depart, codeValide: null });
      router.push(versLEcran('/login/code'));
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : 'Envoi impossible, réessayez.');
      setEnvoi(false);
    }
  };

  return (
    <EcranMarque titre={titre} sousTitre={sousTitre} pied="Contactez la DCH en cas de soucis.">
      {/* En POST : envoyé avant que la page ne soit prête, le formulaire
          n'écrit ni le nom ni l'adresse dans l'URL. */}
      <form method="post" onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        {/* Le nom s'écrit en capitales, sans accents, et le navigateur n'y
            propose rien : ni les noms déjà saisis sur ce poste, ni ceux
            de ses fiches (ADR-0229). */}
        <ChampMarque id="nom" label="Nom de famille" icone="person">
          <SaisieMarque
            id="nom"
            type="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            maxLength={80}
            autoFocus={!nom}
            placeholder="Votre nom de famille"
            value={nom}
            onChange={(e) => {
              setErreur(null);
              // Pendant la composition d'un accent (« ` » puis « e »), la
              // saisie reste telle quelle : la changer romprait la touche morte.
              const composition = (e.nativeEvent as InputEvent).isComposing;
              setNom(composition ? e.target.value : enCapitales(e.currentTarget));
            }}
            onCompositionEnd={(e) => setNom(enCapitales(e.currentTarget))}
          />
        </ChampMarque>

        <ChampAdresseProfessionnelle
          valeur={email}
          onChange={(locale) => {
            setErreur(null);
            setEmail(locale);
          }}
        />

        <MessageDErreur texte={erreur} />

        <BoutonMarque enCours={envoi} libelleEnCours="Envoi du code…">
          Recevoir mon code
        </BoutonMarque>

        <Link href={ecran('/login')} className={LIEN_DISCRET}>
          Retour à la connexion
        </Link>
      </form>
    </EcranMarque>
  );
}
