'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  LIBELLES_DE_L_IMPORT_DES_OBJECTIFS,
  type EtatDUneLigneDObjectifs,
  type ImportDesObjectifs,
  type LigneDImportDesObjectifs,
} from '@teranga/contracts';
import { Button, cn, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { api } from '../../lib/api';
import { CLE_CAMPAGNE } from '../../lib/campagne';
import { Icon } from '../icons';
import { Modal, ModalSection } from '../modal';
import { messageDe } from './saisie';

/* ────────────────────────────────────────────────────────────────
   « Importer les objectifs », dans l'administration de la campagne
   (ADR-0389) : un classeur de la DCH, une ligne par agent. Le fichier se
   lit d'abord en aperçu : ce que deviendra chaque ligne, les lignes à
   revoir en tête. Rien ne s'écrit avant « Importer ».
   ──────────────────────────────────────────────────────────────── */

type Etape = 'depot' | 'apercu' | 'fait';

/** Les lignes qui demandent un regard : celles qui ne passent pas, et pourquoi. */
const A_REVOIR: readonly EtatDUneLigneDObjectifs[] = [
  'introuvable',
  'ambigue',
  'invalide',
  'en_double',
  'refusee',
  'hors_evaluation',
  'sans_objectif',
];

const TON: Record<EtatDUneLigneDObjectifs, string> = {
  a_poser: 'bg-primary-soft text-primary',
  inchanges: 'bg-line-soft text-ink-muted',
  refusee: 'bg-warning-soft text-warning',
  introuvable: 'bg-danger-soft text-danger',
  ambigue: 'bg-danger-soft text-danger',
  invalide: 'bg-danger-soft text-danger',
  en_double: 'bg-warning-soft text-warning',
  hors_evaluation: 'bg-line-soft text-ink-muted',
  sans_objectif: 'bg-line-soft text-ink-muted',
};

const compte = (n: number, mot: string, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;

export function FenetreImportDesObjectifs({
  annee,
  onClose,
}: {
  annee: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [etape, setEtape] = useState<Etape>('depot');
  const [fichier, setFichier] = useState<File | null>(null);
  const [rapport, setRapport] = useState<ImportDesObjectifs | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);

  const envoyer = async (f: File, apercu: boolean) => {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await api<ImportDesObjectifs>(
        `/campagne/administration/objectifs/import${apercu ? '?apercu=1' : ''}`,
        { method: 'POST', body: f },
      );
      setRapport(r);
      setEtape(apercu ? 'apercu' : 'fait');
      // Les fiches ont changé : l'accueil et l'administration se relisent.
      if (!apercu) await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE });
    } catch (e) {
      setErreur(messageDe(e, 'Lecture impossible, réessayez.'));
    } finally {
      setEnCours(false);
    }
  };
  const choisir = (f: File | null) => {
    if (!f) return;
    setFichier(f);
    void envoyer(f, true);
  };

  const lignes = rapport?.lignes ?? [];
  const aPoser = lignes.filter((l) => l.etat === 'a_poser');
  const aRevoir = lignes.filter((l) => A_REVOIR.includes(l.etat));
  const aJour = lignes.filter((l) => l.etat === 'inchanges');

  return (
    <Modal
      open
      onClose={onClose}
      title={etape === 'fait' ? 'Objectifs importés' : `Importer les objectifs ${annee}`}
      subtitle={
        etape === 'depot' ? (
          'Le classeur de la DCH : une ligne par agent, ses objectifs de l’année.'
        ) : (
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {fichier?.name}
            {rapport ? ` · feuille «\u00a0${rapport.feuille}\u00a0»` : ''}
          </p>
        )
      }
      maxWidth="max-w-5xl"
      footer={
        etape === 'apercu' ? (
          <>
            <Button variant="secondary" disabled={enCours} onClick={() => setEtape('depot')}>
              Changer de fichier
            </Button>
            <Button
              loading={enCours}
              disabled={aPoser.length === 0}
              onClick={() => fichier && void envoyer(fichier, false)}
            >
              {aPoser.length === 0
                ? 'Rien à importer'
                : `Importer les objectifs de ${compte(aPoser.length, 'agent')}`}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{etape === 'fait' ? 'Terminer' : 'Fermer'}</Button>
        )
      }
    >
      {erreur ? (
        <p
          role="alert"
          className="mb-4 rounded-bloc bg-danger-soft px-3.5 py-2.5 text-[12.5px] font-semibold text-danger"
        >
          {erreur}
        </p>
      ) : null}

      {etape === 'depot' ? (
        <div className="flex flex-col gap-4">
          <label
            htmlFor="import-objectifs"
            onDragOver={(e) => {
              e.preventDefault();
              setSurvol(true);
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSurvol(false);
              choisir(e.dataTransfer.files?.[0] ?? null);
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-2 rounded-bloc border border-dashed px-6 py-10 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/40',
              survol ? 'border-primary bg-primary/[0.04]' : 'border-line hover:border-primary/50',
            )}
          >
            <input
              id="import-objectifs"
              type="file"
              className="sr-only"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                choisir(e.target.files?.[0] ?? null);
                e.currentTarget.value = '';
              }}
            />
            <Icon name={enCours ? 'schedule' : 'upload_file'} size={26} className="text-primary" />
            <span className="text-[13.5px] font-bold text-ink-strong">
              {enCours ? 'Lecture du fichier…' : 'Déposez le fichier, ou cliquez pour le choisir'}
            </span>
            <span className="text-[12px] text-ink-muted">
              Fichier .xlsx · seule la première feuille est lue · 12 Mo maximum
            </span>
          </label>

          <ModalSection title="Ce que le fichier doit contenir">
            <p className="text-[12.5px] leading-relaxed text-ink">
              Une ligne par agent, sous une ligne d’intitulés. Pour relier la ligne à la bonne
              personne : <b>Matricule de l’évalué</b>, <b>Email de l’évalué</b>, <b>Évalué</b>{' '}
              (prénom et nom) et <b>Fonction de l’évalué</b>. Puis une colonne par objectif :{' '}
              <b>Objectif 1</b>, <b>Objectif 2</b>… douze au plus. Les autres colonnes sont
              ignorées.
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">
              Les objectifs vont sur la fiche {annee} de chaque agent. Une fiche dont l’évaluation
              est transmise à l’agent garde les siens. Rien n’est enregistré avant que vous ne
              validiez l’aperçu.
            </p>
          </ModalSection>
        </div>
      ) : rapport ? (
        <div className="flex flex-col gap-5">
          {etape === 'fait' ? (
            <p
              role="status"
              className="flex items-center gap-2 rounded-bloc bg-success-soft px-3.5 py-2.5 text-[13px] font-semibold text-success ring-1 ring-current/15 ring-inset"
            >
              <Icon name="check_circle" size={18} />
              {aPoser.length > 0
                ? `Objectifs importés pour ${compte(aPoser.length, 'agent')}.`
                : 'Aucun objectif n’a changé.'}
            </p>
          ) : null}
          <Bilan lignes={lignes} />
          {aRevoir.length > 0 ? (
            <Lignes
              titre={`Lignes à revoir · ${aRevoir.length}`}
              lignes={aRevoir}
              note="Elles ne changent aucune fiche ; la colonne État dit pourquoi."
            />
          ) : null}
          {aPoser.length > 0 ? (
            <Lignes
              titre={`${etape === 'fait' ? 'Objectifs importés' : 'Objectifs à importer'} · ${aPoser.length}`}
              lignes={aPoser}
            />
          ) : null}
          {aJour.length > 0 ? (
            <Lignes titre={`Déjà à jour · ${aJour.length}`} lignes={aJour} />
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

/** Le compte de chaque état, en pastilles : ce que l'import fera, d'un coup d'œil. */
function Bilan({ lignes }: { lignes: LigneDImportDesObjectifs[] }) {
  const etats = (Object.keys(LIBELLES_DE_L_IMPORT_DES_OBJECTIFS) as EtatDUneLigneDObjectifs[])
    .map((etat) => ({ etat, n: lignes.filter((l) => l.etat === etat).length }))
    .filter((e) => e.n > 0);
  if (etats.length === 0) {
    return <p className="text-[13px] text-ink-muted">Le fichier ne porte aucune ligne d’agent.</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ce que deviennent les lignes">
      {etats.map(({ etat, n }) => (
        <li
          key={etat}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold',
            TON[etat],
          )}
        >
          {LIBELLES_DE_L_IMPORT_DES_OBJECTIFS[etat]}
          <span className="tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  );
}

/** Un tableau de lignes : la ligne du fichier, l'agent de la ligne, ses objectifs, ce qu'il en est. */
function Lignes({
  titre,
  lignes,
  note,
}: {
  titre: string;
  lignes: LigneDImportDesObjectifs[];
  note?: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[11px] font-bold tracking-[0.12em] text-ink-muted uppercase">{titre}</h3>
      {note ? <p className="text-[12px] text-ink-muted">{note}</p> : null}
      <div className="overflow-x-auto rounded-bloc border border-card-line">
        {/* Largeurs fixes : les tableaux de la fenêtre s'alignent l'un sous l'autre. */}
        <Table className="table-fixed">
          <THead>
            <Tr>
              <Th className="w-12 sm:w-16">Ligne</Th>
              <Th className="sm:w-[28%]">Agent</Th>
              <Th className="hidden sm:table-cell">Objectifs</Th>
              <Th className="w-[44%] sm:w-[27%]">État</Th>
            </Tr>
          </THead>
          <TBody>
            {lignes.map((l) => (
              <Tr key={l.ligne}>
                <Td className="align-top tabular-nums text-ink-muted">{l.ligne}</Td>
                <Td className="align-top">
                  {l.agent ? (
                    <>
                      <p className="font-bold text-ink-strong">
                        {l.agent.prenom} {l.agent.nom}
                      </p>
                      <p className="text-[12px] text-ink-muted">
                        {[l.agent.matricule, l.agent.poste].filter(Boolean).join('\u00a0· ')}
                      </p>
                    </>
                  ) : (
                    <p className="text-ink-muted">
                      {[l.evalue, l.matricule, l.email].filter(Boolean).join('\u00a0· ') ||
                        'Sans nom ni matricule'}
                    </p>
                  )}
                  {/* Sur un téléphone, les objectifs passent sous l'agent. */}
                  <div className="mt-1.5 sm:hidden">
                    <ObjectifsDeLaLigne objectifs={l.objectifs} />
                  </div>
                </Td>
                <Td className="hidden align-top sm:table-cell">
                  <ObjectifsDeLaLigne objectifs={l.objectifs} />
                </Td>
                <Td className="align-top">
                  <span
                    className={cn(
                      'inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap',
                      TON[l.etat],
                    )}
                  >
                    {LIBELLES_DE_L_IMPORT_DES_OBJECTIFS[l.etat]}
                  </span>
                  {l.message ? (
                    <p className="mt-1.5 text-[12px] leading-snug text-ink-muted">{l.message}</p>
                  ) : null}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
    </section>
  );
}

/** Les objectifs d'une ligne : leur nombre, qui s'ouvre sur la liste numérotée. */
function ObjectifsDeLaLigne({ objectifs }: { objectifs: string[] }) {
  if (objectifs.length === 0) return <span className="text-ink-muted">Aucun</span>;
  return (
    <details className="group">
      <summary className="cursor-pointer text-[12.5px] font-semibold text-primary select-none">
        {compte(objectifs.length, 'objectif')}
      </summary>
      <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-5 text-[12.5px] leading-snug text-ink">
        {objectifs.map((o, i) => (
          <li key={i} className="whitespace-pre-line">
            {o}
          </li>
        ))}
      </ol>
    </details>
  );
}
