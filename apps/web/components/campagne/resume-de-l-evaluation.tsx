'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  BILAN_GENERAL_DU_N1,
  dateEnLettres,
  LIBELLES_DES_PARTS,
  LIBELLES_DU_PERSONNEL,
  moyenneEnChiffres,
  NOTE_SUR,
  noteObtenue,
  SYNTHESE_GENERALE,
  type FicheDeLaSynthese,
  type FichePourLaDCH,
  type PartDeLaNote,
} from '@teranga/contracts';
import { Button, classesDeBouton, cn, Skeleton } from '@teranga/ui';
import { api, ApiError } from '../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH } from '../../lib/campagne';
import { Icon } from '../icons';
import { Modal, ModalSection } from '../modal';
import { NoteDonnee } from './notes';
import { NiveauDonne } from './saisie';

/* ────────────────────────────────────────────────────────────────
   Le résumé de l'évaluation d'un agent, ouvert d'un clic sur sa ligne du
   classement de la synthèse (ADR-0377). D'abord ses notes sur 4, celles
   de la note obtenue : les objectifs quand l'année en a, les compétences
   tech. et soft skills, les capacités managériales quand l'agent encadre
   une équipe, puis la note obtenue. Ensuite la note de chaque objectif, la
   synthèse générale du N+1 (compréhension et tenue du poste), son bilan
   général, et les commentaires du N+2. La fiche entière s'ouvre de là.
   La fiche est celle que lit la DCH, transmise : la même lecture, le même
   cache que sa page.
   ──────────────────────────────────────────────────────────────── */

export function ResumeDeLEvaluation({
  fiche: f,
  onClose,
}: {
  fiche: FicheDeLaSynthese;
  onClose: () => void;
}) {
  const vue = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch', f.employeeId, null],
    queryFn: () => api<FichePourLaDCH>(`/campagne/dch/${f.employeeId}`),
    retry: false,
  });
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="max-w-2xl"
      title={`${f.prenom} ${f.nom}`}
      subtitle={[f.poste, f.directionNom ?? f.direction, LIBELLES_DU_PERSONNEL[f.personnel]]
        .filter(Boolean)
        .join(' · ')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          <Link href={ficheDeLaDCH(f.employeeId)} className={classesDeBouton('primary')}>
            Ouvrir la fiche complète
            <Icon name="arrow_forward" size={16} />
          </Link>
        </>
      }
    >
      {vue.data ? (
        <Resume v={vue.data} />
      ) : vue.isError ? (
        <p
          role="alert"
          className="flex gap-2.5 rounded-bloc border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] leading-relaxed text-ink-strong"
        >
          <Icon name="error" size={18} className="mt-px shrink-0 text-danger" />
          <span>
            {vue.error instanceof ApiError
              ? vue.error.message
              : 'Le résumé ne s’ouvre pas pour l’instant. Réessayez dans un moment.'}
          </span>
        </p>
      ) : (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-[94px] w-full rounded-bloc" />
          <Skeleton className="h-40 w-full rounded-bloc" />
          <Skeleton className="h-28 w-full rounded-bloc" />
        </div>
      )}
    </Modal>
  );
}

/** Les colonnes des tuiles, sur un écran assez large : autant que de notes. */
const COLONNES: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-4',
};

function Resume({ v }: { v: FichePourLaDCH }) {
  const { evaluation, reservee, encadreUneEquipe } = v.fiche;
  const notes = noteObtenue(v.objectifs, evaluation, encadreUneEquipe);
  const noteDe = (part: PartDeLaNote) => notes.parts.find((p) => p.part === part)?.note ?? null;
  const avecObjectifs = v.objectifs.length > 0;
  const tuiles: { cle: string; libelle: string; note: number | null }[] = [
    ...(avecObjectifs
      ? [{ cle: 'objectifs', libelle: LIBELLES_DES_PARTS.objectifs, note: noteDe('objectifs') }]
      : []),
    {
      cle: 'competences',
      libelle: 'Compétences tech. et soft skills',
      note: noteDe('competences'),
    },
    ...(encadreUneEquipe
      ? [
          {
            cle: 'manageriales',
            libelle: LIBELLES_DES_PARTS.manageriales,
            note: noteDe('manageriales'),
          },
        ]
      : []),
  ];

  return (
    <>
      <ModalSection title="Notes sur 4">
        <div className={cn('grid grid-cols-2 gap-2.5', COLONNES[tuiles.length + 1])}>
          {tuiles.map((t) => (
            <Tuile key={t.cle} libelle={t.libelle} note={t.note} />
          ))}
          <Tuile libelle="Note obtenue" note={notes.note} forte />
        </div>
        {avecObjectifs ? null : (
          <p className="mt-3 text-[12px] leading-snug text-ink-muted">
            Aucun objectif fixé pour l’année : la note obtenue repose sur les compétences.
          </p>
        )}
      </ModalSection>

      {avecObjectifs ? (
        <ModalSection title="Objectifs">
          <ol className="flex flex-col">
            {v.objectifs.map((o, i) => (
              <li
                key={o.id}
                className="flex flex-col gap-2 border-t border-line-soft py-3 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
              >
                <p className="flex min-w-0 gap-2 text-[13px] leading-snug font-semibold text-ink-strong">
                  <span className="shrink-0 text-ink-muted tabular-nums">{i + 1}.</span>
                  <span className="min-w-0">{o.intitule}</span>
                </p>
                <div className="shrink-0 sm:w-36">
                  <NoteDonnee note={evaluation.objectifs[o.id]?.note ?? null} />
                </div>
              </li>
            ))}
          </ol>
          {evaluation.arrondi ? (
            <p className="mt-3 border-t border-line-soft pt-3 text-[12px] leading-snug text-ink-muted">
              Moyenne arrondie à 2 par le N+1.
            </p>
          ) : null}
        </ModalSection>
      ) : null}

      <ModalSection title="Synthèse générale du N+1">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          {SYNTHESE_GENERALE.map((c) => {
            const niveau = reservee[c.cle];
            return (
              <div key={c.cle} className="min-w-0">
                <p className="mb-2 text-[12px] font-semibold text-ink-muted">{c.intitule}</p>
                <NiveauDonne niveau={niveau} libelle={niveau ? c.niveaux[niveau] : undefined} />
              </div>
            );
          })}
        </div>
      </ModalSection>

      <ModalSection title={BILAN_GENERAL_DU_N1}>
        <Texte valeur={reservee.observations} />
      </ModalSection>

      <ModalSection title="Commentaires du N+2">
        <CommentairesDuN2 v={v} />
      </ModalSection>
    </>
  );
}

/** Une note sur 4 en tuile ; la note obtenue, en bleu, ferme la rangée. */
function Tuile({
  libelle,
  note,
  forte = false,
}: {
  libelle: string;
  note: number | null;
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
      {note === null ? (
        <p className="text-[13px] text-ink-muted/70">Non renseignée</p>
      ) : (
        <p className="whitespace-nowrap tabular-nums">
          <span
            className={cn(
              'text-[22px] leading-none font-extrabold',
              forte ? 'text-primary' : 'text-ink-strong',
            )}
          >
            {moyenneEnChiffres(note)}
          </span>{' '}
          <span className="text-[12.5px] font-semibold text-ink-muted">/ {NOTE_SUR}</span>
        </p>
      )}
    </div>
  );
}

/** Un texte écrit dans la fiche, ses retours à la ligne gardés ; sinon, rien de renseigné. */
function Texte({ valeur }: { valeur: string }) {
  return valeur.trim() ? (
    <p className="text-[13.5px] leading-relaxed whitespace-pre-line text-ink">{valeur.trim()}</p>
  ) : (
    <p className="text-[13px] text-ink-muted/70">Non renseigné</p>
  );
}

/**
 * Les commentaires du N+2, signés et datés ; sinon, pourquoi il n'y en a
 * pas : pas de N+2, une fiche reprise avant ses commentaires, ou revenue
 * sans un mot.
 */
function CommentairesDuN2({ v }: { v: FichePourLaDCH }) {
  const c = v.commentairesDuN2;
  if (c && c.texte.trim()) {
    return (
      <>
        <Texte valeur={c.texte} />
        <p className="mt-2.5 text-[12px] text-ink-muted">
          {c.par ? `${c.par.prenom} ${c.par.nom}, le ` : 'Le '}
          {dateEnLettres(c.le)}
        </p>
      </>
    );
  }
  const raison =
    v.n2 === null
      ? 'Pas de N+2 pour cette fiche.'
      : v.repriseAuN2Le
        ? `Fiche reprise au N+2 le ${dateEnLettres(v.repriseAuN2Le)}, sans commentaire.`
        : 'Aucun commentaire du N+2.';
  return <p className="text-[13px] text-ink-muted">{raison}</p>;
}
