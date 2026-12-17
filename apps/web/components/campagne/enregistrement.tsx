'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { heureEnLettres } from '@teranga/contracts';
import { Button, Card, cn } from '@teranga/ui';
import { api, ApiError, echecPassager, isUnauthorized } from '../../lib/api';
import {
  compteDe,
  effacerCopie,
  ecrireCopie,
  lireCopie,
  PREFIXE,
  preparerLesCopies,
  purgerLesCopies,
} from '../../lib/copies';
import { useMe } from '../../lib/hooks';
import { messageDe, useGardeDeSaisie } from './saisie';
import { Icon } from '../icons';

/* ────────────────────────────────────────────────────────────────
   L'enregistrement automatique des saisies de la campagne : l'auto-
   évaluation de l'agent (ADR-0215), l'évaluation du N+1 (ADR-0216), les
   commentaires du N+2 (ADR-0218), les objectifs (ADR-0274).

   Ce qui est saisi ne se perd pas (ADR-0280) :
   · chaque modification part au serveur un peu après la dernière frappe,
     et au plus tard quelques secondes après la première, même sans pause ;
   · un envoi qui échoue repart seul, de plus en plus espacé, et dès que le
     réseau revient ;
   · l'onglet caché ou fermé, ce qui reste part quand même ;
   · chaque frappe garde aussi une copie dans le navigateur, propre au
     compte et à la page, chiffrée pour lui (ADR-0404). Au retour, après une
     coupure (ordinateur éteint, réseau tombé), la saisie reprend cette copie
     si le serveur n'a pas bougé depuis, et l'enregistre ; enregistrée, la
     copie s'efface.
   La saisie appartient au compte qui a ouvert la page : un autre compte
   connecté entre-temps dans ce navigateur ne reçoit rien d'elle. Une
   session terminée arrête les envois ; la copie attend la reconnexion. La
   déconnexion enregistre ce qui attend, puis efface les copies du compte
   (ADR-0291).
   Une barre, au bas de la page, dit où en est l'enregistrement et porte
   la transmission (ADR-0241, ADR-0254).
   Chaque envoi rappelle la version de la saisie lue avec la page (ADR-0395) :
   si un autre onglet ou un autre appareil l'a enregistrée entre-temps, la
   fiche refuse le texte (412), les envois s'arrêtent, et la barre propose
   de recharger la dernière version, ou de garder ce qui est écrit ici. La
   transmission la rappelle aussi (`sousSaVersion`, ADR-0403) : elle ne part
   que sur la saisie affichée.
   ──────────────────────────────────────────────────────────────── */

/**
 * Le temps, après la dernière frappe, avant d'enregistrer. La copie gardée
 * dans le navigateur prend chaque frappe ; le serveur, une pause (ADR-0396).
 */
const DELAI = 1500;
/** Le plus long temps sans envoi pendant une frappe continue. */
const DELAI_MAX = 8000;
/** Le temps avant la relance qui suit le n-ième échec : 2 s, 4 s, 8 s… 30 s au plus. */
const relance = (echecs: number) => Math.min(30_000, 2000 * 2 ** Math.max(0, echecs - 1));

export type EtatDeLEnregistrement =
  | { etat: 'au_repos' }
  | { etat: 'a_enregistrer' }
  | { etat: 'en_cours' }
  | { etat: 'enregistre'; heure: string }
  | { etat: 'erreur'; message: string }
  /** La saisie a changé ailleurs : recharger, ou garder ce qui est écrit ici (ADR-0395). */
  | { etat: 'conflit'; garder: () => void };

/** Une modification de la saisie : à partir du dernier état, une à la fois. */
export type Changement<T> = (maj: (valeur: T) => T) => void;

const maintenant = () => {
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, '0');
  return heureEnLettres(`${deux(d.getHours())}:${deux(d.getMinutes())}`);
};

/**
 * L'empreinte d'une valeur : la même pour le même contenu, quel que soit
 * l'ordre de ses clés.
 */
export function empreinte(valeur: unknown): string {
  return JSON.stringify(valeur ?? null, (_cle, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        )
      : v,
  );
}

/** Les saisies ouvertes dans l'onglet : la déconnexion les enregistre d'abord. */
const ouvertes = new Set<() => Promise<void>>();

/**
 * Enregistre ce qui attend dans les saisies ouvertes, avant la
 * déconnexion. Faux si l'une n'a pas pu l'être.
 */
export async function toutEnregistrer(delai = 5000): Promise<boolean> {
  const envois = Promise.allSettled([...ouvertes].map((vider) => vider()));
  // Un réseau qui ne répond plus ne retient pas la déconnexion.
  const fini = await Promise.race([
    envois,
    new Promise<null>((r) => setTimeout(() => r(null), delai)),
  ]);
  return fini !== null && fini.every((e) => e.status === 'fulfilled');
}

/**
 * Un échec qui vaut une relance : le réseau, le serveur. Un refus (une
 * évaluation fermée, transmise…) ne se relance pas, ni une session
 * terminée : la reconnexion reprendra la copie.
 */
const aRelancer = echecPassager;

/** La fiche a refusé le texte : la saisie a changé ailleurs depuis la lecture de la page. */
const modifieeAilleurs = (e: unknown) =>
  e instanceof ApiError &&
  e.problem.status === 412 &&
  // Le brouillon d'une autre partie de la page a son propre refus (ADR-0403).
  e.problem.code !== 'campagne.brouillon_modifie_ailleurs';

/** La version d'une saisie, dans la réponse du serveur. */
const versionDe = (reponse: unknown): string | null => {
  const v = (reponse as { version?: unknown } | null | undefined)?.version;
  return typeof v === 'string' ? v : null;
};

/**
 * L'enregistrement automatique d'une saisie, par `PUT` sur `chemin`, avec
 * le corps que `corps` tire de la saisie ; `lire` retrouve la saisie dans
 * la réponse du serveur. Une modification faite pendant un envoi part juste
 * après. `vider` enregistre sans attendre ce qui ne l'est pas encore, avant
 * la transmission ; en quittant la page, ce qui reste part aussi, et le
 * navigateur prévient avant de fermer une page qui n'a pas tout enregistré.
 * `chemin`, `corps` et `lire` ne changent pas d'un rendu à l'autre ;
 * `initial` est la saisie telle que le serveur vient de la rendre.
 */
export function useEnregistrementAuto<T>(
  chemin: string,
  initial: T,
  corps: (valeur: T) => unknown,
  options: {
    lire: (reponse: unknown) => T;
    /** Après chaque enregistrement réussi. */
    apresEnregistrement?: () => void;
    /**
     * La version de la saisie lue avec la page (ADR-0395) : chaque envoi la
     * rappelle ; la réponse donne la suivante. Sans elle, pas de condition.
     */
    version?: string;
  },
) {
  const [valeur, setValeur] = useState(initial);
  const [etat, setEtat] = useState<EtatDeLEnregistrement>({ etat: 'au_repos' });
  const dernier = useRef(initial);
  const enregistre = useRef(initial);
  /** L'empreinte de la saisie telle que le serveur la garde. */
  const base = useRef<string | null>(null);
  if (base.current === null) base.current = empreinte(initial);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Le moment de la première modification pas encore partie. */
  const premiere = useRef<number | null>(null);
  const echecs = useRef(0);
  const enVol = useRef<Promise<unknown> | null>(null);
  /** La version de la saisie telle que le serveur la garde (ADR-0395). */
  const version = useRef<string | null>(options.version ?? null);
  /**
   * Le refus de la saisie changée ailleurs : plus d'envoi, jusqu'à ce que la
   * personne choisisse ; une transmission demandée entre-temps le reçoit.
   */
  const conflit = useRef<unknown>(null);
  const entetes = () => (version.current ? { 'If-Match': `"${version.current}"` } : undefined);
  const lire = useRef(options.lire);
  const apres = useRef(options.apresEnregistrement);
  apres.current = options.apresEnregistrement;
  // La saisie appartient au compte qui a ouvert la page ; sa copie aussi.
  const me = useMe();
  const queryClient = useQueryClient();
  const proprietaire = useRef<string | null>(null);
  if (proprietaire.current === null && me.data) proprietaire.current = compteDe(me.data);
  const compteActuel = useRef<string | null>(null);
  compteActuel.current = me.data ? compteDe(me.data) : null;
  /** Le compte connecté est encore celui qui a ouvert la page. */
  const memeCompte = useCallback(
    () => proprietaire.current !== null && compteActuel.current === proprietaire.current,
    [],
  );
  const cle = proprietaire.current ? `${PREFIXE}${proprietaire.current}:${chemin}` : null;
  const cleCourante = useRef(cle);
  cleCourante.current = cle;
  useGardeDeSaisie(
    etat.etat === 'a_enregistrer' ||
      etat.etat === 'en_cours' ||
      etat.etat === 'erreur' ||
      etat.etat === 'conflit',
  );

  const garderLaCopie = useCallback(() => {
    const k = cleCourante.current;
    const compte = proprietaire.current;
    if (k && compte && memeCompte()) {
      void ecrireCopie(compte, k, {
        contenu: dernier.current,
        base: base.current ?? '',
        le: Date.now(),
      });
    }
  }, [memeCompte]);

  const vider = useCallback(
    async (keepalive = false): Promise<void> => {
      clearTimeout(minuterie.current);
      while (enVol.current) await enVol.current;
      const contenu = dernier.current;
      if (contenu === enregistre.current) return;
      // En conflit, rien ne part tant que la personne n'a pas choisi.
      if (conflit.current) throw conflit.current;
      // Un autre compte s'est connecté dans ce navigateur : la saisie ne part
      // pas sous son nom.
      if (!memeCompte()) return;
      premiere.current = null;
      setEtat({ etat: 'en_cours' });
      const envoi = api(chemin, {
        method: 'PUT',
        body: corps(contenu),
        keepalive,
        entetes: entetes(),
      });
      enVol.current = envoi.catch(() => undefined);
      try {
        const reponse = await envoi;
        enregistre.current = contenu;
        version.current = versionDe(reponse) ?? version.current;
        base.current = empreinte(reponse === undefined ? contenu : lire.current(reponse));
        echecs.current = 0;
        if (dernier.current === contenu) {
          const k = cleCourante.current;
          if (k) effacerCopie(k);
          setEtat({ etat: 'enregistre', heure: maintenant() });
        } else {
          garderLaCopie();
          setEtat({ etat: 'a_enregistrer' });
        }
        apres.current?.();
      } catch (e) {
        if (modifieeAilleurs(e)) {
          // Un autre onglet, un autre appareil : le texte d'ici ne part plus
          // en silence par-dessus. La copie reste, la personne choisit.
          conflit.current = e;
          clearTimeout(minuterie.current);
          garderLaCopie();
          setEtat({ etat: 'conflit', garder: garderIci });
          throw e;
        }
        if (isUnauthorized(e)) {
          // La session a pris fin : plus d'envoi. La copie reste, et la page
          // la reprendra après la reconnexion, que /me relu va demander.
          clearTimeout(minuterie.current);
          setEtat({ etat: 'erreur', message: 'Votre session a expiré : reconnectez-vous.' });
          void queryClient.invalidateQueries({ queryKey: ['me'] });
        } else if (aRelancer(e)) {
          // La saisie reste à envoyer : nouvel essai, de plus en plus espacé.
          echecs.current += 1;
          clearTimeout(minuterie.current);
          minuterie.current = setTimeout(
            () => void viderRef.current().catch(() => undefined),
            relance(echecs.current),
          );
          setEtat({
            etat: 'erreur',
            message: 'Enregistrement impossible pour l’instant, nouvel essai automatique.',
          });
        } else {
          setEtat({ etat: 'erreur', message: messageDe(e, 'Enregistrement impossible.') });
        }
        throw e;
      } finally {
        enVol.current = null;
      }
    },
    [chemin, corps, garderLaCopie, memeCompte, queryClient],
  );
  const viderRef = useRef(vider);
  viderRef.current = vider;

  /**
   * Garder ce qui est écrit ici, en connaissance de cause : le prochain envoi
   * part sans condition, et la version qu'il reçoit reprend la suite.
   */
  function garderIci() {
    conflit.current = null;
    version.current = null;
    void viderRef.current().catch(() => undefined);
  }

  // La déconnexion enregistre d'abord ce qui attend ici.
  useEffect(() => {
    const avantDeSeDeconnecter = () => viderRef.current();
    ouvertes.add(avantDeSeDeconnecter);
    return () => {
      ouvertes.delete(avantDeSeDeconnecter);
    };
  }, []);

  const changer: Changement<T> = useCallback(
    (maj) => {
      const suivant = maj(dernier.current);
      dernier.current = suivant;
      setValeur(suivant);
      // La copie d'abord : si tout s'arrête maintenant, la frappe est gardée.
      garderLaCopie();
      setEtat({ etat: 'a_enregistrer' });
      const depuis = premiere.current ?? Date.now();
      premiere.current = depuis;
      const attente = Math.max(0, Math.min(DELAI, DELAI_MAX - (Date.now() - depuis)));
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => void viderRef.current().catch(() => undefined), attente);
    },
    [garderLaCopie],
  );

  // Au retour, la copie laissée par une coupure reprend la saisie, si le
  // serveur n'a pas bougé depuis ; sinon, le serveur fait foi.
  const reprise = useRef(false);
  useEffect(() => {
    const compte = proprietaire.current;
    if (!cle || !compte || reprise.current) return;
    reprise.current = true;
    purgerLesCopies();
    // La clé dès l'ouverture : les frappes d'un réseau tombé ensuite ont leur copie.
    preparerLesCopies(compte);
    void lireCopie<T>(compte, cle).then((copie) => {
      // Une frappe pendant le déchiffrement l'emporte sur la copie.
      if (!copie || dernier.current !== enregistre.current) return;
      const serveur = base.current ?? '';
      if (empreinte(copie.contenu) === serveur || copie.base !== serveur) {
        effacerCopie(cle);
        return;
      }
      dernier.current = copie.contenu;
      setValeur(copie.contenu);
      setEtat({ etat: 'a_enregistrer' });
      void viderRef.current().catch(() => undefined);
    });
  }, [cle]);

  // Le réseau revenu, ce qui attend repart ; l'onglet caché ou fermé aussi.
  useEffect(() => {
    const enAttente = () => dernier.current !== enregistre.current;
    const enLigne = () => {
      if (enAttente()) void viderRef.current().catch(() => undefined);
    };
    const cache = () => {
      if (document.visibilityState === 'hidden' && enAttente()) {
        void viderRef.current(true).catch(() => undefined);
      }
    };
    const fermee = () => {
      if (enAttente()) void viderRef.current(true).catch(() => undefined);
    };
    window.addEventListener('online', enLigne);
    document.addEventListener('visibilitychange', cache);
    window.addEventListener('pagehide', fermee);
    return () => {
      window.removeEventListener('online', enLigne);
      document.removeEventListener('visibilitychange', cache);
      window.removeEventListener('pagehide', fermee);
    };
  }, []);

  // En quittant la page par un lien, ce qui n'est pas encore parti part ;
  // arrivé, sa copie s'efface.
  useEffect(
    () => () => {
      clearTimeout(minuterie.current);
      if (dernier.current === enregistre.current || !memeCompte() || conflit.current) return;
      const contenu = dernier.current;
      const k = cleCourante.current;
      const compte = proprietaire.current;
      // Après l'envoi en cours, s'il y en a un : il donne la version à rappeler.
      void (enVol.current ?? Promise.resolve())
        .then(() => {
          if (contenu === enregistre.current || conflit.current) return;
          return api(chemin, {
            method: 'PUT',
            body: corps(contenu),
            keepalive: true,
            entetes: entetes(),
          }).then(async () => {
            const copie = k && compte ? await lireCopie(compte, k) : null;
            if (k && copie && empreinte(copie.contenu) === empreinte(contenu)) effacerCopie(k);
          });
        })
        .catch(() => undefined);
    },
    [chemin, corps, memeCompte],
  );

  /** Enregistrer tout de suite ce qui ne l'est pas encore : avant une transmission. */
  const viderMaintenant = useCallback(() => vider(), [vider]);

  /**
   * Une transmission sous la version de la saisie (ADR-0403) : ce qui attend
   * part d'abord, puis `envoi` reçoit l'en-tête `If-Match` de la version que
   * le serveur vient de rendre. Si un autre onglet ou un autre appareil a
   * écrit entre-temps, la fiche refuse (412) : la saisie passe en conflit,
   * comme un enregistrement refusé, et rien n'est transmis.
   */
  const sousSaVersion = useCallback(
    async <R,>(envoi: (entetes: Record<string, string> | undefined) => Promise<R>): Promise<R> => {
      await vider();
      try {
        return await envoi(entetes());
      } catch (e) {
        if (modifieeAilleurs(e)) {
          conflit.current = e;
          clearTimeout(minuterie.current);
          setEtat({ etat: 'conflit', garder: garderIci });
        }
        throw e;
      }
    },
    // `entetes` et `garderIci` lisent les références de la saisie : stables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vider],
  );
  return {
    valeur,
    etat,
    changer,
    vider: viderMaintenant,
    sousSaVersion,
    contenu: () => dernier.current,
  };
}

/**
 * La barre au bas de la page, après la saisie : elle ne se voit qu'au bout
 * du défilement (ADR-0241). Où en est l'enregistrement, et le bouton qui
 * transmet, actif une fois tout l'obligatoire rempli ; elle ne dresse pas la
 * liste de ce qui manque (ADR-0254). À sa gauche, s'il y a lieu, un autre
 * geste (`avant`) : « Valider », « Modifier ».
 */
export function BarreDeTransmission({
  etat,
  manque,
  libelle,
  enCours,
  onTransmettre,
  avant,
  indication,
}: {
  etat: EtatDeLEnregistrement;
  manque: readonly string[];
  libelle: string;
  enCours: boolean;
  onTransmettre: () => void;
  avant?: ReactNode;
  /** Sous l'enregistrement : pourquoi le bouton attend, quand ce n'est pas la saisie (ADR-0356). */
  indication?: ReactNode;
}) {
  const incomplete = manque.length > 0;
  // La liste de ce qui manque ne s'affiche pas d'office (ADR-0254) : le
  // bouton, grisé, la donne à qui le touche, et elle se retire une fois
  // tout rempli (ADR-0394).
  const [aMontrer, setAMontrer] = useState(false);
  useEffect(() => {
    if (!incomplete) setAMontrer(false);
  }, [incomplete]);
  const idDuManque = useId();
  return (
    <Card className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-5">
      <div className="min-w-0 flex-1 text-[12px] leading-relaxed">
        <EtatEcrit etat={etat} />
        {indication}
        {aMontrer && incomplete ? (
          <p id={idDuManque} role="status" className="text-ink">
            {phraseDuManque(manque)}
          </p>
        ) : null}
      </div>
      {/* Sur un téléphone, les gestes l'un sous l'autre, sur toute la largeur. */}
      <div className="flex flex-col gap-2 *:w-full sm:flex-row sm:items-center sm:*:w-auto">
        {avant}
        <Button
          className={cn('h-9 shrink-0 px-5', incomplete && 'opacity-50')}
          disabled={enCours}
          aria-disabled={incomplete || undefined}
          aria-describedby={aMontrer && incomplete ? idDuManque : undefined}
          onClick={() => (incomplete ? setAMontrer(true) : onTransmettre())}
        >
          {libelle}
        </Button>
      </div>
    </Card>
  );
}

/** Ce qui reste à remplir, en une phrase : les trois premiers, puis le compte des autres. */
export function phraseDuManque(manque: readonly string[]): string {
  const premiers = manque.slice(0, 3);
  const autres = manque.length - premiers.length;
  const liste =
    autres > 0
      ? `${premiers.join(', ')} et ${autres === 1 ? 'un autre élément' : `${autres} autres éléments`}`
      : premiers.length > 1
        ? `${premiers.slice(0, -1).join(', ')} et ${premiers[premiers.length - 1]}`
        : premiers[0];
  return `Il reste à compléter : ${liste}.`;
}

/** Où en est l'enregistrement de la saisie : aussi dans la barre vers la DCH (ADR-0356). */
export function EtatEcrit({ etat }: { etat: EtatDeLEnregistrement }) {
  switch (etat.etat) {
    case 'au_repos':
      return null;
    case 'a_enregistrer':
    case 'en_cours':
      return <p className="text-ink-muted">Enregistrement…</p>;
    case 'enregistre':
      return (
        <p className="flex items-center gap-1.5 font-semibold text-ink-muted">
          <Icon name="check" size={14} />
          Brouillon enregistré à {etat.heure}
        </p>
      );
    case 'erreur':
      return (
        <p role="alert" className="text-danger">
          {etat.message}
        </p>
      );
    case 'conflit':
      return (
        <div role="alert" className="text-danger">
          <p>
            Cette fiche a été modifiée dans un autre onglet ou sur un autre appareil : ce qui est
            écrit ici n’est plus enregistré.
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
            <button
              type="button"
              className="text-primary underline-offset-4 hover:underline"
              onClick={() => window.location.reload()}
            >
              Recharger la dernière version
            </button>
            <button
              type="button"
              className="text-primary underline-offset-4 hover:underline"
              onClick={etat.garder}
            >
              Garder ce qui est écrit ici
            </button>
          </p>
        </div>
      );
  }
}
