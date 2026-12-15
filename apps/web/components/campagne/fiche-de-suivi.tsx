'use client';

import Link from 'next/link';
import {
  dateEnLettres,
  parcoursDeLaFiche,
  type EtapeDuParcours,
  type FicheSuivie,
  type ParcoursDeLaFiche,
  type PeriodeDeLaCampagne,
  type PersonneDeLaCampagne,
} from '@teranga/contracts';
import { Button, classesDeBouton, cn } from '@teranga/ui';
import { ficheDeLaDCH } from '../../lib/campagne';
import { aujourdhui } from '../../lib/temps';
import { Icon } from '../icons';
import { Modal, ModalSection } from '../modal';

/* ────────────────────────────────────────────────────────────────
   La fiche de suivi d'un agent, ouverte d'un clic sur sa ligne du suivi
   des évaluations (ADR-0347). En tête, où en est son évaluation, dans les
   mots de la DCH, depuis quand, et la date limite de l'étape ; puis son
   N+1 et son N+2 ; puis le parcours en quatre étapes, daté. Sans N+2 (les
   personnes qui dirigent une direction), la validation ne passe que par
   l'agent ; sans N+1, la fiche le dit : elle ne peut pas avancer. Une
   fiche transmise s'ouvre de là en entier, avec celles des années passées
   (ADR-0319).
   ──────────────────────────────────────────────────────────────── */

export function FicheDeSuivi({
  fiche: f,
  periode,
  onClose,
}: {
  fiche: FicheSuivie;
  periode: PeriodeDeLaCampagne | null;
  onClose: () => void;
}) {
  const p = parcoursDeLaFiche(f.parcours, { avecN2: f.n2 !== null });
  const transmise = p.statut === 'transmise';
  // La date limite de l'étape : l'auto-évaluation a la sienne, le reste
  // court jusqu'à la fin de la période.
  const limite =
    transmise || !periode
      ? null
      : p.statut === 'auto_en_cours'
        ? (periode.autoAu ?? periode.au)
        : periode.au;
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      avatar={
        <span
          aria-hidden
          className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-[14px] font-bold text-primary uppercase"
        >
          {f.prenom[0]}
          {f.nom[0]}
        </span>
      }
      title={nom}
      subtitle={[f.matricule, f.poste, f.direction ?? f.directionNom].filter(Boolean).join(' · ')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          {f.ouvrable ? (
            <Link href={ficheDeLaDCH(f.employeeId)} className={classesDeBouton('primary')}>
              {transmise ? 'Ouvrir la fiche' : 'Fiches des années passées'}
              <Icon name="arrow_forward" size={16} />
            </Link>
          ) : null}
        </>
      }
    >
      <Statut parcours={p} limite={limite} />
      {/* Personne pour l'évaluer : rien ne bouge tant que l'administration
          n'a pas désigné d'évaluateur. */}
      {f.n1 === null && !transmise ? (
        <p
          role="status"
          className="flex gap-2.5 rounded-bloc border border-warning/30 bg-warning-soft px-4 py-3 text-[13px] leading-relaxed text-ink-strong"
        >
          <Icon name="warning" size={18} className="mt-px shrink-0 text-warning" />
          <span>
            Aucun N+1 n’est désigné pour cet agent : sa fiche ne peut pas être évaluée.
            L’administration de la campagne désigne l’évaluateur dans « Qui évalue qui ».
          </span>
        </p>
      ) : null}
      <ModalSection title="Signataires">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Signataire role="N+1" personne={f.n1} absence={{ libelle: 'Aucun N+1' }} />
          <Signataire role="N+2" personne={n2Lu(f)} absence={absenceDuN2(f)} />
        </div>
      </ModalSection>
      <ModalSection title="Parcours de la fiche">
        <ol>
          {p.etapes.map((e, i) => (
            <Etape key={e.cle} etape={e} derniere={i === p.etapes.length - 1} />
          ))}
        </ol>
      </ModalSection>
    </Modal>
  );
}

/**
 * Le N+2 à montrer : la personne qui a reçu la fiche ; avant la
 * transmission, la personne qui la recevrait. Transmise à l'agent sans le
 * N+2, la fiche n'a pas de N+2 à montrer.
 */
const n2Lu = (f: FicheSuivie): PersonneDeLaCampagne | null =>
  f.parcours.envoyeeAuN2Le || !f.parcours.evaluationTransmiseLe ? f.n2 : null;

/** Sans N+2 à montrer, pourquoi : il n'y en a pas, ou la fiche n'a pas été envoyée au N+2. */
function absenceDuN2(f: FicheSuivie): { libelle: string; precision: string } {
  if (f.n2 && f.parcours.evaluationTransmiseLe && !f.parcours.envoyeeAuN2Le) {
    return { libelle: 'Non sollicité', precision: 'La fiche n’a pas été envoyée au N+2.' };
  }
  return { libelle: 'Aucun N+2', precision: 'La validation ne passe que par l’agent.' };
}

/** Le statut, en grand : depuis quand, et la date limite de l'étape. */
function Statut({ parcours: p, limite }: { parcours: ParcoursDeLaFiche; limite: string | null }) {
  const transmise = p.statut === 'transmise';
  const depassee = limite !== null && limite < aujourdhui();
  return (
    <section
      aria-label="Où en est la fiche"
      className="rounded-bloc border border-line-soft bg-surface px-4 py-4 sm:px-[18px]"
    >
      <p className="mb-3 text-[10.5px] font-extrabold tracking-[0.14em] text-primary uppercase">
        Où en est la fiche
      </p>
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            transmise ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary',
          )}
        >
          <Icon name={transmise ? 'task_alt' : 'schedule'} size={21} />
        </span>
        <div className="min-w-0 pt-px">
          <p className="text-[17px] leading-snug font-bold text-balance text-ink-strong">
            {p.libelle}
          </p>
          {p.depuis ? (
            <p className="mt-1 text-[13px] text-ink-muted">
              {transmise ? 'Le' : 'Depuis le'} {dateEnLettres(p.depuis)}
            </p>
          ) : null}
          {limite ? (
            <p
              className={cn(
                'mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold',
                depassee ? 'text-warning' : 'text-ink-muted',
              )}
            >
              <Icon name="event" size={15} className="shrink-0" />
              {depassee ? 'Période close le' : 'Date limite :'} {dateEnLettres(limite)}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Un signataire : son rôle, son nom et son poste ; sans signataire, pourquoi. */
function Signataire({
  role,
  personne,
  absence,
}: {
  role: string;
  personne: PersonneDeLaCampagne | null;
  absence: { libelle: string; precision?: string };
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-extrabold tracking-[0.12em] text-ink-muted uppercase">
        {role}
      </p>
      {personne ? (
        <>
          <p className="mt-1 text-[14px] font-semibold text-ink-strong">
            {personne.prenom} {personne.nom}
          </p>
          {personne.poste ? (
            <p className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{personne.poste}</p>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-1 text-[14px] font-semibold text-ink-muted">{absence.libelle}</p>
          {absence.precision ? (
            <p className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{absence.precision}</p>
          ) : null}
        </>
      )}
    </div>
  );
}

const ETATS: Record<EtapeDuParcours['etat'], string> = {
  faite: 'faite',
  en_cours: 'en cours',
  a_venir: 'à venir',
};

/**
 * Une étape du parcours, sur le fil : faite, une coche pleine ; en cours,
 * un cercle de la marque ; à venir, un cercle gris. Dessous, ses faits,
 * datés, et ce qu'elle attend encore.
 */
function Etape({ etape: e, derniere }: { etape: EtapeDuParcours; derniere: boolean }) {
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0">
      {/* Le fil jusqu'à l'étape suivante, plein derrière une étape faite. */}
      {!derniere ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-7 bottom-1 left-[13px] w-0.5 rounded-full',
            e.etat === 'faite' ? 'bg-primary' : 'bg-line-soft',
          )}
        />
      ) : null}
      <span
        aria-hidden
        className={cn(
          'relative flex size-7 shrink-0 items-center justify-center rounded-full',
          e.etat === 'faite' && 'bg-primary text-primary-ink',
          e.etat === 'en_cours' && 'bg-surface text-primary ring-2 ring-primary ring-inset',
          e.etat === 'a_venir' && 'bg-surface ring-2 ring-line-soft ring-inset',
        )}
      >
        {e.etat === 'faite' ? <Icon name="check" size={16} /> : null}
        {e.etat === 'en_cours' ? <span className="size-2.5 rounded-full bg-primary" /> : null}
      </span>
      <div className="min-w-0 flex-1 pt-[3px]">
        <p
          className={cn(
            'text-[14px] leading-snug font-bold',
            e.etat === 'a_venir' ? 'text-ink-muted' : 'text-ink-strong',
          )}
        >
          {e.titre}
          <span className="sr-only"> : {ETATS[e.etat]}</span>
        </p>
        {e.faits.length > 0 ? (
          <ul className="mt-1.5 flex flex-col gap-1">
            {e.faits.map((fait) => (
              <li
                key={fait.texte}
                className="flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-snug"
              >
                <Icon
                  name={fait.le ? 'check_circle' : 'schedule'}
                  size={14}
                  className={cn('shrink-0', fait.le ? 'text-success' : 'text-ink-muted')}
                />
                <span className="text-ink">{fait.texte}</span>
                <span aria-hidden className="text-ink-muted">
                  ·
                </span>
                <span className={fait.le ? 'text-ink-muted' : 'font-semibold text-ink-muted'}>
                  {fait.le ? dateEnLettres(fait.le) : 'En attente'}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}
