'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  HEURES_DE_L_EVALUATION_DES_N1,
  heureEnLettres,
  momentEnLettres,
  type EvaluationDesN1,
  type Moment,
  type PeriodeDeLEvaluationDesN1,
  type SuiviDeLaDCH,
} from '@teranga/contracts';
import { Button, Field, Input, Select } from '@teranga/ui';
import { api } from '../../lib/api';
import { CLE_CAMPAGNE } from '../../lib/campagne';
import { aujourdhui } from '../../lib/temps';
import { Icon } from '../icons';
import { Modal } from '../modal';
import { BOUTON_DU_BANDEAU } from './fiche';
import { Erreur, messageDe } from './saisie';

/* ────────────────────────────────────────────────────────────────
   L'évaluation des N+1, du côté de la DCH (ADR-0326).

   Sur le bandeau du suivi des évaluations, la personne qui dirige la DCH a
   le bouton « Évaluation des N+1 », blanc comme les autres boutons du
   bandeau (ADR-0327) : son cadenas reste fermé tant que l'évaluation n'est
   pas ouverte, et s'ouvre avec elle. Le bouton ouvre la fenêtre « Évaluer
   les N+1 », où se choisissent le jour et l'heure de l'ouverture et de la
   fermeture. Ouverte, l'évaluation s'y ferme aussi, à tout moment ;
   programmée, son ouverture s'y annule.
   ──────────────────────────────────────────────────────────────── */

/**
 * L'état de l'évaluation, pour les lecteurs d'écran : le bouton ne l'écrit
 * pas, son cadenas le montre et la fenêtre le détaille (ADR-0327).
 */
function etatEnLettres({ etat, periode: p }: EvaluationDesN1): string {
  if (etat === 'ouverte' && p) return `Ouverte jusqu’au ${momentEnLettres(p.fermeture)}`;
  if (etat === 'programmee' && p) return `Ouverture le ${momentEnLettres(p.ouverture)}`;
  if (etat === 'fermee' && p) return `Fermée depuis le ${momentEnLettres(p.fermeture)}`;
  return 'Fermée';
}

/** Le bouton du bandeau, et la fenêtre qu'il ouvre. */
export function BoutonDeLEvaluationDesN1({ evaluation: e }: { evaluation: EvaluationDesN1 }) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOuverte(true)}
        aria-haspopup="dialog"
        className={BOUTON_DU_BANDEAU}
      >
        <Icon name={e.etat === 'ouverte' ? 'lock_open' : 'lock'} size={17} />
        Évaluation des N+1
        <span className="sr-only">, {etatEnLettres(e)}</span>
      </button>
      {/* Hors du bandeau : son bleu fait un contexte d'empilement, sous
          lequel la fenêtre passerait derrière l'en-tête du tableau. */}
      {ouverte
        ? createPortal(
            <FenetreDeLEvaluationDesN1 evaluation={e} onClose={() => setOuverte(false)} />,
            document.body,
          )
        : null}
    </>
  );
}

/** « 14:30 » : la demi-heure en cours. Par défaut, l'évaluation s'ouvre tout de suite. */
function demiHeureEnCours(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${d.getMinutes() < 30 ? '00' : '30'}`;
}

/** Pour comparer deux moments : « 2026-12-15T08:30 ». */
const enClair = (m: Moment) => `${m.date}T${m.heure}`;

/**
 * La fenêtre « Évaluer les N+1 ». Ouverte, l'évaluation garde son jour
 * d'ouverture : seule sa fermeture change, ou se fait tout de suite.
 */
function FenetreDeLEvaluationDesN1({
  evaluation: e,
  onClose,
}: {
  evaluation: EvaluationDesN1;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const p = e.periode;
  const enCours = (e.etat === 'ouverte' || e.etat === 'programmee') && p !== null;
  const [ouverture, setOuverture] = useState<Moment>(
    enCours ? p.ouverture : { date: aujourdhui(), heure: demiHeureEnCours() },
  );
  const [fermeture, setFermeture] = useState<Moment>(
    enCours ? p.fermeture : { date: '', heure: '' },
  );

  const apres = (v: EvaluationDesN1) => {
    qc.setQueryData<SuiviDeLaDCH>([...CLE_CAMPAGNE, 'dch'], (s) =>
      s ? { ...s, evaluationDesN1: v } : s,
    );
    // L'accueil, qui porte « Évaluer mon N+1 » pendant l'évaluation.
    void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    onClose();
  };
  const fixer = useMutation({
    mutationFn: () =>
      api<EvaluationDesN1>('/campagne/dch/evaluation-des-n1', {
        method: 'PUT',
        body: { ouverture, fermeture } satisfies PeriodeDeLEvaluationDesN1,
      }),
    onSuccess: apres,
  });
  const fermer = useMutation({
    mutationFn: () =>
      api<EvaluationDesN1>('/campagne/dch/evaluation-des-n1/fermeture', { method: 'POST' }),
    onSuccess: apres,
  });

  const complet = Boolean(ouverture.date && ouverture.heure && fermeture.date && fermeture.heure);
  const dansLOrdre = complet && enClair(ouverture) < enClair(fermeture);
  // Une ouverture déjà passée ouvre l'évaluation tout de suite : le bouton le
  // dit dès qu'elle est choisie, sans attendre la fermeture (ADR-0327).
  const toutDeSuite =
    Boolean(ouverture.date && ouverture.heure) && new Date(enClair(ouverture)) <= new Date();
  const erreur = fixer.error ?? fermer.error;

  return (
    <Modal
      open
      onClose={onClose}
      title="Évaluer les N+1"
      subtitle={`Évaluation annuelle ${e.annee}`}
      maxWidth="max-w-lg"
      footer={
        <>
          {enCours ? (
            <Button
              variant="secondary"
              className="mr-auto"
              loading={fermer.isPending}
              disabled={fixer.isPending}
              onClick={() => fermer.mutate()}
            >
              {e.etat === 'ouverte' ? 'Fermer maintenant' : 'Annuler l’ouverture'}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            loading={fixer.isPending}
            disabled={!dansLOrdre || fermer.isPending}
            onClick={() => fixer.mutate()}
          >
            {enCours ? 'Enregistrer' : toutDeSuite ? 'Ouvrir' : 'Programmer'}
          </Button>
        </>
      }
    >
      {erreur ? <Erreur>{messageDe(erreur)}</Erreur> : null}
      <div className="grid gap-4">
        {e.etat === 'programmee' && p ? (
          <p className="text-[13px] leading-snug font-semibold text-ink-strong">
            Ouverture programmée le {momentEnLettres(p.ouverture)}.
          </p>
        ) : null}
        {e.etat === 'fermee' && p ? (
          <p className="text-[12.5px] leading-snug text-ink-muted">
            Dernière ouverture du {momentEnLettres(p.ouverture)} au {momentEnLettres(p.fermeture)}.
          </p>
        ) : null}
        {e.etat === 'ouverte' && p ? (
          <p className="text-[13px] leading-snug font-semibold text-ink-strong">
            Ouverte depuis le {momentEnLettres(p.ouverture)}.
          </p>
        ) : (
          <ChoixDuMoment
            id="ouverture"
            titre="Ouverture"
            heure="Heure de l’ouverture"
            valeur={ouverture}
            min={aujourdhui()}
            onChange={setOuverture}
          />
        )}
        <ChoixDuMoment
          id="fermeture"
          titre="Fermeture"
          heure="Heure de la fermeture"
          valeur={fermeture}
          min={e.etat === 'ouverte' ? aujourdhui() : ouverture.date || aujourdhui()}
          onChange={setFermeture}
        />
        {complet && !dansLOrdre ? (
          <p className="text-[12.5px] font-semibold text-danger">
            La fermeture doit venir après l’ouverture.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** L'ouverture ou la fermeture : un jour et une heure, côte à côte, sous leur titre. */
function ChoixDuMoment({
  id,
  titre,
  heure,
  valeur,
  min,
  onChange,
}: {
  id: string;
  titre: string;
  /** Le nom de la liste des heures, pour les lecteurs d'écran : « Heure de la fermeture ». */
  heure: string;
  valeur: Moment;
  min: string;
  onChange: (m: Moment) => void;
}) {
  return (
    <fieldset className="grid min-w-0 grid-cols-[minmax(0,1fr)_8.5rem] gap-x-3 gap-y-2">
      <legend className="col-span-2 mb-2 text-[13px] font-bold text-ink-strong">{titre}</legend>
      <Field label="Jour" htmlFor={`${id}-jour`} required>
        <Input
          id={`${id}-jour`}
          type="date"
          value={valeur.date}
          min={min}
          onChange={(x) => onChange({ ...valeur, date: x.target.value })}
        />
      </Field>
      <Field label="Heure" htmlFor={`${id}-heure`} required>
        <Select
          id={`${id}-heure`}
          // Le libellé désigne le `<select>` caché ; la liste visible a besoin du sien.
          aria-label={heure}
          value={valeur.heure}
          onChange={(x) => onChange({ ...valeur, heure: x.target.value })}
        >
          <option value="">Choisir</option>
          {HEURES_DE_L_EVALUATION_DES_N1.map((h) => (
            <option key={h} value={h}>
              {heureEnLettres(h)}
            </option>
          ))}
        </Select>
      </Field>
    </fieldset>
  );
}
