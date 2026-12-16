'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import {
  dateEnLettres,
  parcoursDeLaFiche,
  tauxEnPourCent,
  type BilanDUnEvaluateur,
  type FicheSuivie,
} from '@teranga/contracts';
import { Button, cn } from '@teranga/ui';
import { ficheDeLaDCH } from '../../lib/campagne';
import { Icon } from '../icons';
import { Modal, ModalSection } from '../modal';
import { WorkflowDeLaFiche } from './fiche-de-suivi';

/* ────────────────────────────────────────────────────────────────
   Le détail d'un évaluateur, ouvert d'un clic sur sa ligne du bilan des
   évaluateurs (ADR-0379) : ses chiffres, puis ses fiches transmises à la
   DCH, datées, et celles qui ne le sont pas encore. Une fiche en cours dit
   où elle en est ; son chevron déplie le workflow, daté, de la fiche de
   suivi (ADR-0352).
   ──────────────────────────────────────────────────────────────── */

export function BilanDeLEvaluateur({
  bilan: b,
  onClose,
}: {
  bilan: BilanDUnEvaluateur;
  onClose: () => void;
}) {
  const e = b.evaluateur;
  const fiches = b.transmises.length + b.nonTransmises.length;
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      title={`${e.prenom} ${e.nom}`}
      subtitle={[e.poste, e.direction ?? e.directionNom].filter(Boolean).join(' · ')}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fermer
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Chiffre libelle="À évaluer" valeur={String(fiches)} />
        <Chiffre libelle="Évalué" valeur={String(b.transmises.length)} />
        <Chiffre libelle="Non évalué" valeur={String(b.nonTransmises.length)} />
        <Chiffre
          libelle="Taux de complétude"
          valeur={tauxEnPourCent(b.transmises.length, fiches)}
          part={b.taux}
          forte
        />
      </div>
      <ModalSection title="Transmis à la DCH" extra={<Compte n={b.transmises.length} />}>
        {b.transmises.length === 0 ? (
          <p className="text-[13px] text-ink-muted">Aucune fiche transmise pour l’instant.</p>
        ) : (
          <ul className="-my-2.5 divide-y divide-line-soft">
            {b.transmises.map((f) => (
              <FicheTransmise key={f.employeeId} fiche={f} />
            ))}
          </ul>
        )}
      </ModalSection>
      <ModalSection title="Non encore transmis" extra={<Compte n={b.nonTransmises.length} />}>
        {b.nonTransmises.length === 0 ? (
          <p className="text-[13px] text-ink-muted">Toutes ses fiches sont transmises à la DCH.</p>
        ) : (
          <ul className="-my-2.5 divide-y divide-line-soft">
            {b.nonTransmises.map((f) => (
              <FicheEnCours key={f.employeeId} fiche={f} />
            ))}
          </ul>
        )}
      </ModalSection>
    </Modal>
  );
}

/**
 * La jauge d'un taux de complétude : un rail bleu pâle, la part transmise
 * en bleu. Le taux s'écrit à côté, en chiffres : la jauge ne le dit qu'aux
 * yeux.
 */
export function Jauge({ part, className }: { part: number; className?: string }) {
  const largeur = Math.min(100, Math.max(0, part * 100));
  return (
    <span
      aria-hidden
      className={cn('block h-1.5 overflow-hidden rounded-full bg-primary/15', className)}
    >
      <span className="block h-full rounded-full bg-primary" style={{ width: `${largeur}%` }} />
    </span>
  );
}

/** Un chiffre de l'évaluateur, en tuile ; le taux, en bleu, ferme la rangée. */
function Chiffre({
  libelle,
  valeur,
  part,
  forte = false,
}: {
  libelle: string;
  valeur: string;
  part?: number;
  forte?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col justify-between gap-2.5 rounded-bloc border px-3.5 py-3',
        forte ? 'border-primary/20 bg-primary-soft' : 'border-line-soft bg-surface-raised',
      )}
    >
      <p
        className={cn(
          'text-[10px] leading-snug font-bold tracking-[0.1em] uppercase',
          forte ? 'text-primary' : 'text-ink-muted',
        )}
      >
        {libelle}
      </p>
      <div>
        <p
          className={cn(
            'text-[22px] leading-none font-extrabold whitespace-nowrap tabular-nums',
            forte ? 'text-primary' : 'text-ink-strong',
          )}
        >
          {valeur}
        </p>
        {part !== undefined ? <Jauge part={part} className="mt-2.5" /> : null}
      </div>
    </div>
  );
}

/** Le nombre de fiches d'une section, à droite de son titre. */
function Compte({ n }: { n: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-soft px-1.5 text-[11px] font-bold text-primary tabular-nums">
      {n}
    </span>
  );
}

/**
 * Une fiche transmise à la DCH : une coche verte pleine (ADR-0372), l'agent,
 * son matricule et le jour de la transmission ; la flèche ouvre la fiche.
 */
function FicheTransmise({ fiche: f }: { fiche: FicheSuivie }) {
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-success-ink"
      >
        <Icon name="check" size={13} weight={600} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] leading-snug font-semibold text-ink-strong">{nom}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-ink-muted">
          <span className="font-mono">{f.matricule}</span>
          {f.transmiseLe ? (
            <>
              {' '}
              ·{' '}
              <span className="whitespace-nowrap">transmise le {dateEnLettres(f.transmiseLe)}</span>
            </>
          ) : null}
        </p>
      </div>
      {f.ouvrable ? (
        <Link
          href={ficheDeLaDCH(f.employeeId)}
          aria-label={`Ouvrir la fiche de ${nom}`}
          title="Ouvrir la fiche"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-hover hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
        >
          <Icon name="arrow_forward" size={17} />
        </Link>
      ) : null}
    </li>
  );
}

/**
 * Une fiche pas encore transmise : l'agent, son matricule, et où en est la
 * fiche, dans les mots de la DCH (ADR-0347). Le chevron déplie son workflow.
 */
function FicheEnCours({ fiche: f }: { fiche: FicheSuivie }) {
  const [ouverte, setOuverte] = useState(false);
  const id = useId();
  const p = parcoursDeLaFiche(f.parcours, { avecN2: f.n2 !== null });
  return (
    <li>
      <button
        type="button"
        aria-expanded={ouverte}
        aria-controls={id}
        onClick={() => setOuverte((o) => !o)}
        className="group flex w-full items-center gap-3 rounded-controle-sm py-2.5 text-left focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
      >
        <span
          aria-hidden
          className="flex size-5 shrink-0 items-center justify-center text-ink-muted transition-colors group-hover:text-primary"
        >
          <Icon
            name="chevron_right"
            size={18}
            className={cn('transition-transform duration-150', ouverte && 'rotate-90')}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] leading-snug font-semibold text-ink-strong">
            {f.prenom} {f.nom}
          </span>
          <span className="mt-0.5 block font-mono text-[12px] leading-snug text-ink-muted">
            {f.matricule}
          </span>
        </span>
        <span className="max-w-[48%] text-right text-[12px] leading-snug font-semibold text-primary">
          {p.libelle}
        </span>
      </button>
      <div id={id} hidden={!ouverte} className="pt-1 pb-4 pl-8">
        <WorkflowDeLaFiche parcours={p} />
      </div>
    </li>
  );
}
