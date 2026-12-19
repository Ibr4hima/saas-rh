'use client';

import Link from 'next/link';
import {
  dateEnLettres,
  parcoursDeLaFiche,
  type EtapeDuParcours,
  type FicheSuivie,
  type ParcoursDeLaFiche,
  type PersonneDeLaCampagne,
} from '@teranga/contracts';
import { Button, classesDeBouton, cn } from '@teranga/ui';
import { ficheDeLaDCH } from '../../lib/campagne';
import { Icon } from '../icons';
import { Modal, ModalSection } from '../modal';
import { Encart } from '../message';

/* ────────────────────────────────────────────────────────────────
   La fiche de suivi d'un agent, ouverte d'un clic sur sa ligne du suivi
   des évaluations (ADR-0347) : son N+1 et son N+2, puis le workflow, daté
   (ADR-0352) : l'auto-évaluation, l'évaluation par le N+1, la validation
   par l'agent et le N+1, les commentaires du N+2 quand le N+1 lui envoie la
   fiche, la transmission à la DCH (ADR-0417). L'étape en cours dit où en
   est l'évaluation, dans les mots de la DCH, et depuis quand. Sans N+1, la
   fiche le dit : elle ne peut pas avancer. Une fiche transmise s'ouvre de
   là en entier, avec celles des années passées (ADR-0319).
   ──────────────────────────────────────────────────────────────── */

export function FicheDeSuivi({ fiche: f, onClose }: { fiche: FicheSuivie; onClose: () => void }) {
  const p = parcoursDeLaFiche(f.parcours);
  const transmise = p.statut === 'transmise';
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      // Le nom de l'agent seul en tête, sans ses initiales (ADR-0372).
      title={nom}
      subtitle={[f.matricule, f.poste, f.direction ?? f.directionNom].filter(Boolean).join(' · ')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          {f.ouvrable ? (
            <Link href={ficheDeLaDCH(f.employeeId)} prefetch className={classesDeBouton('primary')}>
              {transmise ? 'Ouvrir la fiche' : 'Fiches des années passées'}
              <Icon name="arrow_forward" size={16} />
            </Link>
          ) : null}
        </>
      }
    >
      {/* Personne pour l'évaluer : rien ne bouge tant que l'administration
          n'a pas désigné d'évaluateur. */}
      {f.n1 === null && !transmise ? (
        <Encart ton="attention" role="status">
          Aucun N+1 n’est désigné pour cet agent : sa fiche ne peut pas être évaluée.
          L’administration de la campagne désigne l’évaluateur dans « Qui évalue qui ».
        </Encart>
      ) : null}
      <ModalSection title="Signataires">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Signataire role="N+1" personne={f.n1} absence={{ libelle: 'Aucun N+1' }} />
          <Signataire role="N+2" personne={n2Lu(f)} absence={absenceDuN2(f)} />
        </div>
      </ModalSection>
      <ModalSection title="Workflow">
        <WorkflowDeLaFiche parcours={p} />
      </ModalSection>
    </Modal>
  );
}

/**
 * Le workflow d'une fiche, daté (ADR-0352) : ses quatre étapes sur le fil ;
 * sous l'étape en cours, où en est la fiche et depuis quand. La fiche de
 * suivi le montre ; le bilan des évaluateurs le déplie (ADR-0379).
 */
export function WorkflowDeLaFiche({ parcours: p }: { parcours: ParcoursDeLaFiche }) {
  return (
    <ol>
      {p.etapes.map((e, i) => (
        <Etape
          key={e.cle}
          etape={e}
          derniere={i === p.etapes.length - 1}
          // L'étape en cours dit où en est la fiche (ADR-0352).
          statut={e.etat === 'en_cours' ? { libelle: p.libelle, depuis: p.depuis } : null}
        />
      ))}
    </ol>
  );
}

/**
 * Le N+2 à montrer : la personne à qui le N+1 envoie la fiche ; avant la
 * transmission pour signature, la personne qui la recevrait. Transmise à
 * l'agent sans envoi au N+2, la fiche n'a pas de N+2 à montrer (ADR-0417).
 */
const n2Lu = (f: FicheSuivie): PersonneDeLaCampagne | null =>
  f.parcours.n2ApresSignature || !f.parcours.evaluationTransmiseLe ? f.n2 : null;

/**
 * Sans N+2 à montrer, pourquoi : il n'y en a pas, ou la fiche ne passe pas
 * par le N+2, qui en a ou en aura la copie finale (ADR-0417). « Aucun N+2 »
 * se suffit (ADR-0353).
 */
function absenceDuN2(f: FicheSuivie): { libelle: string; precision?: string } {
  if (f.n2 && f.parcours.evaluationTransmiseLe && !f.parcours.n2ApresSignature) {
    return {
      libelle: 'Non sollicité',
      precision: f.parcours.transmiseALaDCHLe
        ? 'La fiche n’est pas passée par le N+2, qui en a reçu la copie finale.'
        : 'La fiche ne passe pas par le N+2, qui en recevra la copie finale.',
    };
  }
  return { libelle: 'Aucun N+2' };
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
 * Une étape du workflow, sur le fil : faite, une coche pleine ; en cours,
 * un cercle de la marque ; à venir, un cercle gris. Sous l'étape en cours,
 * le statut de la fiche et depuis quand ; puis ses faits, datés, une coche
 * verte pleine devant (ADR-0372), et ce qu'elle attend encore.
 */
function Etape({
  etape: e,
  derniere,
  statut,
}: {
  etape: EtapeDuParcours;
  derniere: boolean;
  statut: { libelle: string; depuis: string | null } | null;
}) {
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
        {statut ? (
          <p className="mt-0.5 text-[12.5px] leading-snug font-semibold text-primary">
            {statut.libelle}
            {statut.depuis ? (
              <>
                {' '}
                {/* « depuis le 8 décembre 2026 » ne se coupe pas : il part entier à la ligne. */}
                <span className="font-normal whitespace-nowrap text-ink-muted">
                  · depuis le {dateEnLettres(statut.depuis)}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
        {e.faits.length > 0 ? (
          <ul className="mt-1.5 flex flex-col gap-1">
            {e.faits.map((fait) => (
              <li
                key={fait.texte}
                className="flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-snug"
              >
                {fait.le ? (
                  // Fait : une coche blanche sur un rond vert plein, comme
                  // la coche des étapes faites sur le bleu (ADR-0372).
                  <span
                    aria-hidden
                    className="flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-success-ink"
                  >
                    <Icon name="check" size={12} weight={600} />
                  </span>
                ) : (
                  <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
                    <Icon name="schedule" size={14} className="text-ink-muted" />
                  </span>
                )}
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
