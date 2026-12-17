'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  premierDuMois,
  type CleDuCompte,
  type ClesDuCompte,
  type RetraitDUneCle,
} from '@teranga/contracts';
import { Skeleton } from '@teranga/ui';
import { BoutonMarque } from '../../../components/bouton-marque';
import { CleDAccesExigee } from '../../../components/cle-d-acces-exigee';
import { EcranMarque } from '../../../components/ecran-marque';
import { Icon } from '../../../components/icons';
import { api, ApiError, isUnauthorized } from '../../../lib/api';
import { CLES_DU_COMPTE, clesPossibles, signalerLesClesValables } from '../../../lib/cles-d-acces';
import { useMe } from '../../../lib/hooks';
import { fermerSession } from '../../../lib/session';
import { pageDeRetour, versLaConnexion } from '../../login/connexion';

/* ────────────────────────────────────────────────────────────────
   Les clés d'accès du compte (ADR-0405). Chacune ouvre le compte depuis un
   appareil ; la personne y reconnaît celle d'un appareil perdu, ou laissé
   de côté, et la retire. La clé n'ouvre alors plus rien, et les
   autres sessions du compte se ferment : celle que l'appareil perdu
   gardait ouverte aussi.

   Comme pour en créer une, retirer une clé demande une connexion récente
   (ADR-0288) : sinon, l'écran propose de se reconnecter, et y ramène. Un
   compte qui ne s'ouvre qu'avec une clé (ADR-0399) garde la dernière.

   L'écran est celui de la connexion et de la clé : il sert la plateforme
   comme la campagne, depuis le menu du compte.
   ──────────────────────────────────────────────────────────────── */

const ALERTE =
  'rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-center text-[12.5px] font-medium text-danger';
const NOTE =
  'rounded-lg border border-line-soft bg-surface-raised px-3.5 py-3 text-center text-[12.5px] leading-relaxed text-ink';
const LIEN =
  'mx-auto text-[13px] font-semibold text-ink-muted underline-offset-4 hover:text-primary hover:underline disabled:opacity-60';
const SECONDAIRE =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-controle border border-card-line bg-surface px-4 text-[13.5px] font-semibold text-primary transition-colors duration-150 hover:bg-primary/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60';
const RETIRER =
  'inline-flex min-h-11 items-center justify-center rounded-controle px-3 text-[13px] font-semibold text-danger transition-colors duration-150 hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger disabled:opacity-60';

/** Le jour d'un moment, en toutes lettres : « 1er décembre 2026 ». */
const leJour = (iso: string) =>
  premierDuMois(
    new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
  );

export default function ClesDuComptePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  /** Ce navigateur sait créer une clé. Lu après le premier rendu. */
  const [possible, setPossible] = useState(false);
  /** La page d'où l'on vient, par le menu du compte. */
  const [retour, setRetour] = useState('/');
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ erreur: boolean; texte: string } | null>(null);
  /** Le serveur a refusé un retrait : la connexion n'est plus récente. */
  const [aReconnecter, setAReconnecter] = useState(false);

  useEffect(() => {
    setPossible(clesPossibles());
    setRetour(pageDeRetour());
  }, []);

  const ouverte = Boolean(me.data && !me.data.cleDAcces);
  const liste = useQuery({
    queryKey: ['cles-d-acces'],
    queryFn: () => api<ClesDuCompte>('/auth/cles'),
    enabled: ouverte,
    retry: (n, e) => !isUnauthorized(e) && n < 2,
    refetchOnWindowFocus: false,
    // Relue à chaque ouverture, jamais reprise d'une visite précédente : une
    // clé créée entre-temps y paraît aussitôt.
    gcTime: 0,
  });

  // Sans session, la connexion, qui ramène ici.
  const refus = me.error ?? liste.error;
  useEffect(() => {
    if (refus && isUnauthorized(refus)) {
      router.replace(versLaConnexion(me.data !== undefined, me.data?.role === 'admin'));
    }
  }, [refus, me.data, router]);

  /** Une connexion récente, puis le retour ici. */
  const seReconnecter = async () => {
    setEnCours(true);
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    const vers = versLaConnexion(false, me.data?.role === 'admin');
    fermerSession(queryClient);
    router.replace(vers);
  };

  const retirer = async (cle: CleDuCompte) => {
    setEnCours(true);
    setMessage(null);
    try {
      const r = await api<RetraitDUneCle>(`/auth/cles/${cle.id}`, { method: 'DELETE' });
      setARetirer(null);
      setMessage({
        erreur: false,
        texte:
          r.sessionsFermees > 0
            ? 'Clé retirée. Vos autres sessions ouvertes sont fermées.'
            : 'Clé retirée.',
      });
      // L'appareil apprend, de la liste relue au serveur après le retrait,
      // les clés qui valent encore : il cesse de proposer celle-ci. Jamais
      // d'une liste gardée en mémoire, qui oublierait une clé plus récente.
      const relue = await liste.refetch();
      if (relue.data) {
        signalerLesClesValables(
          relue.data.rpId,
          relue.data.poignee,
          relue.data.cles.map((c) => c.identifiant),
        );
      }
    } catch (e) {
      if (e instanceof ApiError && e.problem.code === 'auth.connexion_recente') {
        setAReconnecter(true);
        setARetirer(null);
      }
      if (e instanceof ApiError && e.problem.status === 404) {
        setARetirer(null);
        void liste.refetch();
      }
      setMessage({
        erreur: true,
        texte: e instanceof ApiError ? e.message : 'Retrait impossible, réessayez.',
      });
    } finally {
      setEnCours(false);
    }
  };

  // Un compte d'administration ou de la DCH sans sa clé : il la crée, ou se
  // reconnecte avec elle (ADR-0399).
  if (me.data?.cleDAcces) {
    return <CleDAccesExigee etat={me.data.cleDAcces} administration={me.data.role === 'admin'} />;
  }

  const d = liste.data;
  const recente = Boolean(d?.connexionRecente) && !aReconnecter;
  /** La seule clé d'un compte qui ne s'ouvre qu'avec elle. */
  const gardee = Boolean(d?.obligatoire && d.cles.length === 1);

  return (
    <EcranMarque
      titre="Vos clés d’accès"
      // « Face ID » ne se coupe pas en bout de ligne.
      sousTitre={
        'Chaque clé ouvre votre compte depuis un appareil, avec Face\u00a0ID, votre empreinte ou son code. Retirez celle d’un appareil perdu ou que vous n’utilisez plus.'
      }
      pied={
        <Link
          href={retour}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Retour
        </Link>
      }
    >
      <div className="mt-6 flex flex-col gap-4">
        {message ? (
          <p role={message.erreur ? 'alert' : 'status'} className={message.erreur ? ALERTE : NOTE}>
            {message.texte}
          </p>
        ) : null}

        {!d ? (
          liste.isError && !isUnauthorized(liste.error) ? (
            <div className="flex flex-col gap-3">
              <p role="alert" className={ALERTE}>
                Impossible d’afficher vos clés pour l’instant.
              </p>
              <button
                type="button"
                onClick={() => void liste.refetch()}
                disabled={liste.isFetching}
                className={LIEN}
              >
                Réessayer
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-[74px] w-full" />
              <Skeleton className="h-[74px] w-full" />
            </div>
          )
        ) : (
          <>
            {!recente ? (
              <form
                method="post"
                onSubmit={(e) => {
                  e.preventDefault();
                  void seReconnecter();
                }}
                className="flex flex-col gap-3"
              >
                <p className={NOTE}>
                  Pour ajouter ou retirer une clé, reconnectez-vous : votre connexion date de plus
                  d’un quart d’heure.
                </p>
                <BoutonMarque enCours={enCours} libelleEnCours="Déconnexion…">
                  Me reconnecter
                </BoutonMarque>
              </form>
            ) : null}

            {d.cles.length === 0 ? (
              <p className="text-center text-[13px] text-ink-muted">
                Aucune clé d’accès pour l’instant.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line-soft rounded-lg border border-line-soft">
                {d.cles.map((cle) => (
                  <li key={cle.id} className="px-3.5 py-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/[0.09] text-primary">
                        <Icon name="devices" size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] leading-snug font-semibold text-ink-strong">
                          {cle.appareil ?? 'Appareil non précisé'}
                        </p>
                        {/* Chaque moitié tient sur sa ligne : la coupure se fait après le point. */}
                        <p className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">
                          <span className="whitespace-nowrap">
                            Créée le {leJour(cle.creeeLe)}
                            {'\u00a0·'}
                          </span>{' '}
                          <span className="whitespace-nowrap">
                            {cle.utiliseeLe
                              ? `utilisée le ${leJour(cle.utiliseeLe)}`
                              : 'jamais utilisée'}
                          </span>
                        </p>
                        {cle.synchronisee ? (
                          <p className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">
                            Synchronisée : elle suit vos autres appareils.
                          </p>
                        ) : null}
                      </div>
                      {recente && !gardee && aRetirer !== cle.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMessage(null);
                            setARetirer(cle.id);
                          }}
                          disabled={enCours}
                          className={`${RETIRER} -my-1.5 -mr-1.5 shrink-0`}
                          aria-label={`Retirer la clé ${cle.appareil ?? 'de cet appareil'}`}
                        >
                          Retirer
                        </button>
                      ) : null}
                    </div>

                    {recente && gardee ? (
                      <p className="mt-2 text-[12.5px] leading-snug text-ink-muted">
                        Votre compte ne s’ouvre qu’avec une clé d’accès : ajoutez-en une autre avant
                        de retirer celle-ci.
                      </p>
                    ) : null}

                    {recente && aRetirer === cle.id ? (
                      <div className="mt-3 rounded-lg bg-danger-soft px-3.5 py-3">
                        <p className="text-[12.5px] leading-relaxed text-ink">
                          Retirer cette clé ? Elle n’ouvrira plus votre compte
                          {cle.synchronisee ? ', sur aucun de vos appareils' : ''}, et vos autres
                          sessions ouvertes se fermeront.
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setARetirer(null)}
                            disabled={enCours}
                            className="inline-flex min-h-11 items-center justify-center rounded-controle px-3 text-[13px] font-semibold text-ink-muted hover:text-ink disabled:opacity-60"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            onClick={() => void retirer(cle)}
                            disabled={enCours}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-controle bg-danger px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                          >
                            {enCours ? (
                              <span
                                aria-hidden
                                className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                              />
                            ) : null}
                            Retirer la clé
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {recente && possible ? (
              <button
                type="button"
                disabled={enCours}
                onClick={() =>
                  router.push(
                    `/login/cle?suite=${encodeURIComponent(`${CLES_DU_COMPTE}${window.location.search}`)}`,
                  )
                }
                className={SECONDAIRE}
              >
                <Icon name="add" size={18} />
                Ajouter une clé sur cet appareil
              </button>
            ) : null}
          </>
        )}
      </div>
    </EcranMarque>
  );
}
