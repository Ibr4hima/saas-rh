'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { premierDuMois } from '@teranga/contracts';
import { cn, Skeleton } from '@teranga/ui';
import {
  ACCUEIL_DE_LA_CAMPAGNE,
  EVALUER_MON_N1,
  SUIVI_DE_LA_DCH,
  useAccueilDeLaCampagne,
} from '../../lib/campagne';
import { isUnauthorized } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { majuscule } from '../../lib/mots';
import { BrandMark } from '../brand-mark';
import { ANCRE_ACTIONS } from '../entete';
import { Icon } from '../icons';
import { MenuCompte } from '../menu-compte';
import { ServeurInjoignable } from '../serveur-injoignable';

/* ────────────────────────────────────────────────────────────────
   La coque de la campagne d'évaluation annuelle (ADR-0211, ADR-0212).

   Ni menu ni espace : la plateforme ne montre que l'évaluation. En haut,
   posée sur le fond comme celle de la plateforme, une barre avec le logo,
   « Évaluation annuelle 2026 » en grand, en Anton et en capitales,
   le bouton « Suivi des évaluations » pour qui suit les fiches de l'année
   (ADR-0256), « Évaluer mon N+1 » pendant l'évaluation des N+1 (ADR-0326),
   le geste de la page quand elle en a un, comme « Valider mon évaluation »
   (ADR-0285), la date du jour et le menu du compte (le thème, la sortie).
   Sur téléphone, le titre descend en tête de la page ; sous un grand écran,
   les boutons et le geste de la page aussi, à droite.
   Dessous, la page, plafonnée à la largeur des pages de la plateforme, la
   barre alignée sur elle.
   ──────────────────────────────────────────────────────────────── */

/**
 * Les deux places du geste de la page : la barre, sur un grand écran ; la
 * tête de la page, en dessous. La coque les réserve, et compte les gestes
 * posés pour ouvrir la tête de la page quand il y en a un.
 */
interface Places {
  barre: HTMLElement | null;
  page: HTMLElement | null;
  compter: (n: 1 | -1) => void;
}
const PlacesDuGeste = createContext<Places | null>(null);

/**
 * Le titre de la campagne, en Anton et en capitales, comme les titres de la
 * charte et ceux des sections de l'accueil (ADR-0231), à peine plus grand
 * que le salut des accueils de la plateforme : Anton est serrée (ADR-0232).
 */
const TITRE = 'font-titre leading-[1.1] tracking-[0.015em] text-ink-strong uppercase';

export function CoqueDeLaCampagne({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const ici = usePathname();
  const me = useMe();
  const accueil = useAccueilDeLaCampagne();

  // Sans session, la connexion ramène ici. Un serveur qui ne répond pas
  // ne ferme pas la session (ADR-0291).
  useEffect(() => {
    if (me.isError && isUnauthorized(me.error)) {
      const suite = `${window.location.pathname}${window.location.search}`;
      router.replace(`/login?suite=${encodeURIComponent(suite)}`);
    }
  }, [me.isError, me.error, router]);

  // Le filet sous la barre ne paraît que quand la page passe dessous.
  const [defile, setDefile] = useState(false);
  useEffect(() => {
    const suivre = () => setDefile(window.scrollY > 0);
    suivre();
    window.addEventListener('scroll', suivre, { passive: true });
    return () => window.removeEventListener('scroll', suivre);
  }, []);

  // Les places du geste de la page, et combien de gestes y sont posés (ADR-0285).
  const [barre, setBarre] = useState<HTMLElement | null>(null);
  const [tete, setTete] = useState<HTMLElement | null>(null);
  const [gestes, setGestes] = useState(0);
  const compter = useCallback((n: 1 | -1) => setGestes((g) => g + n), []);
  const places = useMemo(() => ({ barre, page: tete, compter }), [barre, tete, compter]);

  const annee = accueil.data?.annee ?? me.data?.campagne ?? null;
  const titre = `Évaluation annuelle${annee ? ` ${annee}` : ''}`;
  // Le suivi des évaluations, pour qui a l'habilitation « Tableau de bord ».
  // Sur sa propre page, il laisse la place à la synthèse (ADR-0326).
  const suivi = Boolean(me.data && accueil.data?.dch) && ici !== SUIVI_DE_LA_DCH;
  // L'évaluation de son N+1, pendant qu'elle est ouverte (ADR-0326) ;
  // envoyée, elle ne se refait pas, et le bouton s'en va (ADR-0328).
  const monN1 =
    Boolean(me.data && accueil.data?.evaluationDuN1 && !accueil.data.evaluationDuN1.repondu) &&
    ici !== EVALUER_MON_N1;
  // Ce que porte la barre à gauche de la date, dans l'ordre : le suivi,
  // l'évaluation de son N+1, le geste de la page. Sur un grand écran, le
  // premier tient à côté du titre entier ; tous n'y tiennent qu'à partir de
  // 1 280 px. En dessous, ils restent en tête de la page.
  const rangDuN1 = Number(suivi);
  const rangDuGeste = Number(suivi) + Number(monN1);
  const nombre = rangDuGeste + (gestes > 0 ? 1 : 0);
  const dansLaBarre = (rang: number) => (rang === 0 ? 'hidden lg:flex' : 'hidden xl:flex');
  const enTete = (rang: number) => (rang === 0 ? 'flex lg:hidden' : 'flex xl:hidden');

  return (
    <PlacesDuGeste.Provider value={places}>
      <div className="flex min-h-dvh flex-col bg-bg">
        <header
          className={cn(
            'sticky top-0 z-30 border-b bg-bg transition-colors duration-200',
            defile ? 'border-line-soft' : 'border-transparent',
          )}
        >
          <div className="mx-auto flex h-14 w-full max-w-page items-center gap-4 px-4 sm:h-[76px] sm:px-6">
            <Link
              href={ACCUEIL_DE_LA_CAMPAGNE}
              className="flex min-w-0 items-center gap-4 rounded-controle focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              <BrandMark variant="barre" />
              <span aria-hidden className="hidden h-8 w-px shrink-0 bg-line sm:block" />
              <span className={cn(TITRE, 'hidden truncate text-[23px] sm:block lg:text-[26px]')}>
                {titre}
              </span>
            </Link>
            {me.data ? (
              <div className="ml-auto flex shrink-0 items-center gap-4">
                {suivi ? (
                  <BoutonDeLaBarre href={SUIVI_DE_LA_DCH} className={dansLaBarre(0)}>
                    Suivi des évaluations
                  </BoutonDeLaBarre>
                ) : null}
                {monN1 ? (
                  <BoutonDeLaBarre href={EVALUER_MON_N1} className={dansLaBarre(rangDuN1)}>
                    Évaluer mon N+1
                  </BoutonDeLaBarre>
                ) : null}
                <div
                  ref={setBarre}
                  className={rangDuGeste === 0 ? 'hidden lg:contents' : 'hidden xl:contents'}
                />
                <DateDuJour />
                <MenuCompte variante="entete" certificats={false} notifications={false} />
              </div>
            ) : null}
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-page flex-1 flex-col px-4 pt-2 pb-16 sm:px-6 sm:pt-4 sm:pb-12">
          {/* Ce que la barre n'a pas la place de porter : sur téléphone, le
            titre ; sous un grand écran, les boutons et le geste de la page,
            à droite, sous la ligne du titre s'ils ne tiennent pas à côté. */}
          <div
            className={cn(
              'mb-4 flex flex-wrap items-center gap-x-4 gap-y-3',
              nombre >= 2 ? 'xl:hidden' : nombre === 1 ? 'lg:hidden' : 'sm:hidden',
            )}
          >
            <p className={cn(TITRE, 'text-[23px] sm:hidden')}>{titre}</p>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-3">
              {suivi ? (
                <BoutonDeLaBarre href={SUIVI_DE_LA_DCH} className={enTete(0)}>
                  Suivi des évaluations
                </BoutonDeLaBarre>
              ) : null}
              {monN1 ? (
                <BoutonDeLaBarre href={EVALUER_MON_N1} className={enTete(rangDuN1)}>
                  Évaluer mon N+1
                </BoutonDeLaBarre>
              ) : null}
              <div ref={setTete} className="contents" />
            </div>
          </div>
          {me.data ? (
            children
          ) : me.isError && !isUnauthorized(me.error) ? (
            <ServeurInjoignable onReessayer={() => void me.refetch()} />
          ) : (
            <Skeleton className="h-64 w-full rounded-bloc" />
          )}
        </main>
      </div>
    </PlacesDuGeste.Provider>
  );
}

/**
 * Le geste de la page, en haut, à gauche de la date (ADR-0285) : dans la
 * barre sur un grand écran, en tête de la page en dessous. Comme les gestes
 * de l'en-tête de la plateforme (cf. entete.tsx), la page l'écrit par un
 * portail dans la place que la coque lui réserve. Hors campagne, dans la
 * plateforme, c'est l'en-tête de l'écran qui le porte (ADR-0315).
 */
export function ActionDeLaBarre({ children }: { children: React.ReactNode }) {
  const places = useContext(PlacesDuGeste);
  const compter = places?.compter;
  useEffect(() => {
    if (!compter) return;
    compter(1);
    return () => compter(-1);
  }, [compter]);
  const [entete, setEntete] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!places) setEntete(document.getElementById(ANCRE_ACTIONS));
  }, [places]);
  if (!places) return entete ? createPortal(children, entete) : null;
  return (
    <>
      {places.barre ? createPortal(children, places.barre) : null}
      {places.page ? createPortal(children, places.page) : null}
    </>
  );
}

/**
 * Un bouton de la barre, à gauche de la date : « Suivi des évaluations »
 * pour qui a l'habilitation « Tableau de bord » (ADR-0256), « Évaluer mon
 * N+1 » pendant l'évaluation des N+1, « Synthèse des évaluations » sur le
 * suivi, pour la personne qui dirige la DCH (ADR-0326, ADR-0327). Le bleu de
 * la charte le jour, le blanc la nuit, sans icône, à la hauteur de la date.
 * Sous un grand écran, la barre n'a pas toujours la place de son libellé :
 * il descend en tête de la page.
 */
export function BoutonDeLaBarre({
  href,
  className = 'flex',
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'h-9 shrink-0 items-center rounded-controle bg-bouton-de-barre px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-bouton-de-barre-ink shadow-bouton-borde transition-colors duration-150 hover:bg-bouton-de-barre-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/**
 * La date du jour, à gauche du compte, comme dans la barre de la plateforme,
 * dans le même cadre : son filet, son fond, ses coins, sa hauteur (ADR-0243).
 * Mais sans le calendrier des jours fériés derrière elle : en campagne, rien
 * d'autre que l'évaluation ne s'ouvre, et la date se lit sans se cliquer
 * (ADR-0219) ; le survol ne la change donc pas. Sur un téléphone, en court.
 */
function DateDuJour() {
  const jour = new Date();
  const enLettres = (o: Intl.DateTimeFormatOptions) =>
    premierDuMois(jour.toLocaleDateString('fr-FR', o));
  const deux = (n: number) => String(n).padStart(2, '0');
  return (
    <time
      dateTime={`${jour.getFullYear()}-${deux(jour.getMonth() + 1)}-${deux(jour.getDate())}`}
      className="flex h-9 shrink-0 items-center gap-2 rounded-controle border border-card-line bg-surface px-3 text-[12.5px] font-semibold whitespace-nowrap text-ink shadow-bouton-borde"
    >
      <Icon name="calendar_month" size={18} />
      <span className="sm:hidden">
        {enLettres({ day: 'numeric', month: 'short', year: 'numeric' })}
      </span>
      <span className="hidden sm:inline">
        {majuscule(enLettres({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}
      </span>
    </time>
  );
}
