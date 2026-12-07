'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DUREES_DE_L_ENTRETIEN,
  HEURE_DEBUT_JOURNEE,
  HEURE_FIN_JOURNEE,
  LIEU_MAX,
  dureeDeLEntretien,
  heureEnLettres,
  minutesEntre,
  premierDuMois,
  type DureeDeLEntretien,
  type EntretienPlanifie,
  type EvaluationDeLAgent,
  type ModeDeLEntretien,
} from '@teranga/contracts';
import { Button, Card, cn, Field, Input, Select } from '@teranga/ui';
import { api } from '../../lib/api';
import { CLE_CAMPAGNE } from '../../lib/campagne';
import { aujourdhui } from '../../lib/temps';
import { Erreur, messageDe } from '../grille-evaluation';
import { Icon } from '../icons';
import { Modal } from '../modal';

/* ────────────────────────────────────────────────────────────────
   L'entretien d'évaluation (ADR-0301). Le N+1 le fixe sur la page de
   l'agent, une fois l'auto-évaluation transmise : le jour, l'heure, la
   durée, le lieu ; puis le modifie ou l'annule tant que l'évaluation n'est
   pas transmise. À chaque fois, l'agent et le N+1 reçoivent l'invitation
   pour leur calendrier. L'agent le lit sur son accueil.
   ──────────────────────────────────────────────────────────────── */

/** Les heures de début, de quart d'heure en quart d'heure, dans la journée de travail. */
const HEURES = Array.from(
  { length: minutesEntre(HEURE_DEBUT_JOURNEE, HEURE_FIN_JOURNEE) / 15 },
  (_, i) => {
    const minutes = Number(HEURE_DEBUT_JOURNEE.slice(0, 2)) * 60 + i * 15;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  },
);

/** « 11:30 » : l'heure de fin, du début et de la durée. */
function heureDeFin(e: Pick<EntretienPlanifie, 'heure' | 'duree'>): string {
  const minutes = Number(e.heure.slice(0, 2)) * 60 + Number(e.heure.slice(3, 5)) + e.duree;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** « Mardi 15 décembre 2026 » : le jour de l'entretien, en toutes lettres. */
export function jourDeLEntretien(date: string): string {
  const jour = premierDuMois(
    new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  );
  return jour.charAt(0).toUpperCase() + jour.slice(1);
}

/** « 10 h – 11 h 30 ». */
export const heuresDeLEntretien = (e: EntretienPlanifie) =>
  `${heureEnLettres(e.heure)} – ${heureEnLettres(heureDeFin(e))}`;

/** « En présentiel · Bureau 204 », « Sur Microsoft Teams ». */
export const lieuDeLEntretien = (e: EntretienPlanifie) =>
  e.mode === 'teams' ? 'Sur Microsoft Teams' : `En présentiel · ${e.lieu ?? ''}`;

/**
 * L'entretien sur la page de l'agent, pour son N+1 : fixé, il se lit, se
 * modifie et s'annule ; sinon, il se fixe. L'évaluation transmise, il se
 * lit seulement.
 */
export function CarteDeLEntretien({ vue: v }: { vue: EvaluationDeLAgent }) {
  const [fenetre, setFenetre] = useState<'fixer' | 'annuler' | null>(null);
  const e = v.entretien;
  if (!e && !v.modifiable) return null;
  return (
    <Card className="flex flex-wrap items-center gap-x-5 gap-y-4 p-5 sm:px-7">
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"
      >
        <Icon name="event" size={22} />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="text-[15px] leading-tight font-bold text-ink-strong">
          Entretien d’évaluation
        </h2>
        {e ? (
          <>
            <p className="mt-1.5 text-[13.5px] leading-snug font-semibold text-primary">
              {jourDeLEntretien(e.date)} ·{' '}
              <span className="whitespace-nowrap">{heuresDeLEntretien(e)}</span>
            </p>
            <p className="mt-1 text-[13px] leading-snug break-words text-ink-muted">
              {lieuDeLEntretien(e)}
            </p>
            {e.lienTeams ? <LienTeams lien={e.lienTeams} /> : null}
            {v.entretienHorsOutlook ? (
              <p className="mt-2 flex items-start gap-1.5 text-[12.5px] leading-snug text-ink-muted">
                <Icon name="info_i" size={16} className="mt-px shrink-0" />
                {e.mode === 'teams' && !e.lienTeams
                  ? 'Le calendrier Outlook n’a pas pu être mis à jour : l’invitation est partie par courriel, sans lien Teams.'
                  : 'Le calendrier Outlook n’a pas pu être mis à jour : l’invitation est partie par courriel.'}
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-1.5 text-[13px] leading-tight font-semibold text-ink-muted">À fixer</p>
        )}
      </div>
      {v.modifiable ? (
        <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
          {e ? (
            <Button variant="secondary" onClick={() => setFenetre('annuler')}>
              Annuler l’entretien
            </Button>
          ) : null}
          <Button onClick={() => setFenetre('fixer')}>
            {e ? 'Modifier' : 'Fixer l’entretien'}
          </Button>
        </div>
      ) : null}
      {fenetre === 'fixer' ? (
        <FenetreDeLEntretien vue={v} onClose={() => setFenetre(null)} />
      ) : null}
      {fenetre === 'annuler' && e ? (
        <AnnulationDeLEntretien vue={v} entretien={e} onClose={() => setFenetre(null)} />
      ) : null}
    </Card>
  );
}

/** La mise à jour de la page après un changement : la fiche de l'agent et l'accueil. */
function useApresLEntretien(v: EvaluationDeLAgent, onClose: () => void) {
  const qc = useQueryClient();
  return async (vue: EvaluationDeLAgent) => {
    qc.setQueryData([...CLE_CAMPAGNE, 'equipe', v.agent.employeeId], vue);
    await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    onClose();
  };
}

/** Le jour, l'heure, la durée et le lieu de l'entretien, à fixer ou à modifier. */
function FenetreDeLEntretien({
  vue: v,
  onClose,
}: {
  vue: EvaluationDeLAgent;
  onClose: () => void;
}) {
  const e = v.entretien;
  const [date, setDate] = useState(e?.date ?? '');
  const [heure, setHeure] = useState(e?.heure ?? '');
  const [duree, setDuree] = useState<DureeDeLEntretien>(e?.duree ?? 60);
  const [mode, setMode] = useState<ModeDeLEntretien>(
    e?.mode === 'teams' && v.teamsDisponible ? 'teams' : 'presentiel',
  );
  const [lieu, setLieu] = useState(e?.lieu ?? '');
  const apres = useApresLEntretien(v, onClose);
  const complet = Boolean(date && heure && (mode === 'teams' || lieu.trim()));
  const fixer = useMutation({
    mutationFn: () =>
      api<EvaluationDeLAgent>(`/campagne/equipe/${v.agent.employeeId}/entretien`, {
        method: 'PUT',
        body: { date, heure, duree, mode, lieu: mode === 'presentiel' ? lieu : '' },
      }),
    onSuccess: apres,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={e ? 'Modifier l’entretien' : 'Fixer l’entretien'}
      subtitle={`${v.agent.prenom} ${v.agent.nom}`}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={fixer.isPending} disabled={!complet} onClick={() => fixer.mutate()}>
            {e ? 'Enregistrer' : 'Fixer l’entretien'}
          </Button>
        </>
      }
    >
      {fixer.error ? <Erreur>{messageDe(fixer.error)}</Erreur> : null}
      <div className="grid gap-4">
        <Field label="Date" htmlFor="date-de-l-entretien" required>
          <Input
            id="date-de-l-entretien"
            type="date"
            value={date}
            min={aujourdhui()}
            max={v.periode?.au}
            onChange={(x) => setDate(x.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Heure" htmlFor="heure-de-l-entretien" required>
            <Select
              id="heure-de-l-entretien"
              value={heure}
              onChange={(x) => setHeure(x.target.value)}
            >
              <option value="">Choisir</option>
              {HEURES.map((h) => (
                <option key={h} value={h}>
                  {heureEnLettres(h)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Durée" htmlFor="duree-de-l-entretien" required>
            <Select
              id="duree-de-l-entretien"
              value={String(duree)}
              onChange={(x) => setDuree(Number(x.target.value) as DureeDeLEntretien)}
            >
              {DUREES_DE_L_ENTRETIEN.map((d) => (
                <option key={d} value={String(d)}>
                  {dureeDeLEntretien(d)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {v.teamsDisponible ? (
          <Field label="Où" required>
            <ModeDeLEntretien mode={mode} onChoisir={setMode} />
          </Field>
        ) : null}
        {mode === 'presentiel' ? (
          <Field label="Lieu" htmlFor="lieu-de-l-entretien" required>
            <Input
              id="lieu-de-l-entretien"
              value={lieu}
              maxLength={LIEU_MAX}
              onChange={(x) => setLieu(x.target.value)}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/** En présentiel ou sur Microsoft Teams, à la mesure des onglets, comme Oui ou Non. */
function ModeDeLEntretien({
  mode,
  onChoisir,
}: {
  mode: ModeDeLEntretien;
  onChoisir: (m: ModeDeLEntretien) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Où se tient l’entretien"
      className="flex gap-1 rounded-groupe border border-line-soft bg-bg p-[3px]"
    >
      {(
        [
          ['presentiel', 'En présentiel'],
          ['teams', 'Sur Microsoft Teams'],
        ] as const
      ).map(([m, libelle]) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          onClick={() => onChoisir(m)}
          className={cn(
            'h-8 flex-1 rounded-controle-sm px-3 text-[12.5px] font-bold whitespace-nowrap transition-colors',
            'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
            mode === m ? 'bg-surface text-primary shadow-sm' : 'text-ink-muted hover:text-ink',
          )}
        >
          {libelle}
        </button>
      ))}
    </div>
  );
}

/** L'annulation de l'entretien, confirmée. */
function AnnulationDeLEntretien({
  vue: v,
  entretien: e,
  onClose,
}: {
  vue: EvaluationDeLAgent;
  entretien: EntretienPlanifie;
  onClose: () => void;
}) {
  const apres = useApresLEntretien(v, onClose);
  const annuler = useMutation({
    mutationFn: () =>
      api<EvaluationDeLAgent>(`/campagne/equipe/${v.agent.employeeId}/entretien`, {
        method: 'DELETE',
      }),
    onSuccess: apres,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title="Annuler l’entretien ?"
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Garder l’entretien
          </Button>
          <Button loading={annuler.isPending} onClick={() => annuler.mutate()}>
            Annuler l’entretien
          </Button>
        </>
      }
    >
      {annuler.error ? <Erreur>{messageDe(annuler.error)}</Erreur> : null}
      <p className="text-[13px] leading-relaxed text-ink">
        L’entretien du {jourDeLEntretien(e.date).toLowerCase()} à {heureEnLettres(e.heure)} sera
        annulé, et l’annulation envoyée à {v.agent.prenom} {v.agent.nom}.
      </p>
    </Modal>
  );
}

/** L'entretien, sur l'accueil de l'agent, sous l'évaluation par le N+1. */
export function EntretienDeLAgent({ entretien: e }: { entretien: EntretienPlanifie }) {
  return (
    <div className="mt-5 flex items-start gap-3 rounded-bloc border border-line-soft bg-bg px-4 py-3.5">
      <Icon name="event" size={18} className="mt-px shrink-0 text-primary" />
      <div className="min-w-0">
        <p className="text-[13px] leading-snug font-bold text-ink-strong">
          Votre entretien d’évaluation
        </p>
        <p className="mt-1 text-[13px] leading-snug font-semibold text-primary">
          {jourDeLEntretien(e.date)} ·{' '}
          <span className="whitespace-nowrap">{heuresDeLEntretien(e)}</span>
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug break-words text-ink-muted">
          {lieuDeLEntretien(e)}
        </p>
        {e.lienTeams ? <LienTeams lien={e.lienTeams} /> : null}
      </div>
    </div>
  );
}

/** Le lien de la réunion Teams, dans un nouvel onglet (ADR-0302). */
function LienTeams({ lien }: { lien: string }) {
  return (
    <a
      href={lien}
      target="_blank"
      rel="noreferrer"
      className="group mt-2 -ml-0.5 inline-flex items-center gap-1 rounded-controle px-0.5 text-[13px] font-semibold text-primary transition-colors duration-150 hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
    >
      Rejoindre la réunion Teams
      <Icon
        name="arrow_forward"
        size={16}
        className="transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </a>
  );
}
