'use client';

import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  LIBELLES_DE_L_IMPORT_DES_OBJECTIFS,
  LIBELLES_DES_SUITES_DE_L_IMPORT,
  type EtatDUneLigneDObjectifs,
  type ImportDesObjectifs,
  type LigneDImportDesObjectifs,
  type SuiteDeLImport,
} from '@teranga/contracts';
import { Button, Checkbox, cn, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { api } from '../../lib/api';
import { CLE_CAMPAGNE } from '../../lib/campagne';
import { Icon, type IconName } from '../icons';
import { Modal, ModalSection } from '../modal';
import { messageDe } from './saisie';
import { Encart, MessageEnLigne } from '../message';

/* ────────────────────────────────────────────────────────────────
   « Importer les objectifs », dans l'administration de la campagne
   (ADR-0389) : un classeur de la DCH, une ligne par agent. Le fichier se
   lit d'abord en aperçu : ce que deviendra chaque ligne, les lignes à
   revoir en tête. Rien ne s'écrit avant « Importer ».

   En cours de campagne, chaque fiche se compare objectif par objectif
   (ADR-0441) : la ligne dit ce qui change et ce que devient la fiche. Un
   intitulé proche d'un ancien passe pour une simple correction, cochée
   d'avance ; décochée, l'aperçu se relit. Une fiche qui revient à son
   agent se confirme avant l'import.
   ──────────────────────────────────────────────────────────────── */

type Etape = 'depot' | 'apercu' | 'confirmation' | 'fait';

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

/** Les suites qui renvoient une fiche déjà transmise à son agent : l'import les fait confirmer. */
const RENVOIENT: readonly SuiteDeLImport[] = ['auto_rendue', 'fiche_rouverte'];

const TON_DE_LA_SUITE: Record<SuiteDeLImport, string> = {
  pose: 'bg-line-soft text-ink-muted',
  brouillon: 'bg-line-soft text-ink-muted',
  en_place: 'bg-line-soft text-ink-muted',
  auto_rendue: 'bg-warning-soft text-warning',
  fiche_rouverte: 'bg-warning-soft text-warning',
};

const compte = (n: number, mot: string, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;

/** Une correction décochée, pour le paramètre `separes` : « ligne-rang ». */
const cleDeLaCorrection = (ligne: number, rang: number) => `${ligne}-${rang}`;

/** Les fiches qui reviennent à leur agent, en une phrase. */
const reviennent = (n: number) =>
  n > 1 ? `${n} fiches reviennent à leur agent` : 'Une fiche revient à son agent';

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
  // Les corrections décochées que reflète le rapport affiché.
  const [separes, setSepares] = useState<ReadonlySet<string>>(new Set());
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);

  const envoyer = async (f: File, apercu: boolean, decochees: ReadonlySet<string>) => {
    setEnCours(true);
    setErreur(null);
    const parametres = [
      apercu ? 'apercu=1' : null,
      decochees.size > 0 ? `separes=${[...decochees].join(',')}` : null,
    ].filter(Boolean);
    try {
      const r = await api<ImportDesObjectifs>(
        `/campagne/administration/objectifs/import${parametres.length > 0 ? `?${parametres.join('&')}` : ''}`,
        { method: 'POST', body: f },
      );
      setRapport(r);
      setSepares(decochees);
      setEtape(apercu ? 'apercu' : 'fait');
      // Les fiches ont changé : l'accueil et l'administration se relisent.
      if (!apercu) await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE });
    } catch (e) {
      setErreur(
        messageDe(e, apercu ? 'Lecture impossible, réessayez.' : 'Import impossible, réessayez.'),
      );
    } finally {
      setEnCours(false);
    }
  };
  const choisir = (f: File | null) => {
    if (!f) return;
    setFichier(f);
    void envoyer(f, true, new Set());
  };
  // Cocher ou décocher une correction relit l'aperçu : la suite de la fiche peut changer.
  const basculer = (ligne: number, rang: number) => {
    if (!fichier) return;
    const cle = cleDeLaCorrection(ligne, rang);
    const suivantes = new Set(separes);
    if (!suivantes.delete(cle)) suivantes.add(cle);
    void envoyer(fichier, true, suivantes);
  };
  const importer = () => {
    if (fichier) void envoyer(fichier, false, separes);
  };

  const lignes = rapport?.lignes ?? [];
  const aPoser = lignes.filter((l) => l.etat === 'a_poser');
  const aRevoir = lignes.filter((l) => A_REVOIR.includes(l.etat));
  const aJour = lignes.filter((l) => l.etat === 'inchanges');
  const renvoyees = aPoser.filter((l) => l.suite !== null && RENVOIENT.includes(l.suite));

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
              onClick={() => (renvoyees.length > 0 ? setEtape('confirmation') : importer())}
            >
              {aPoser.length === 0
                ? 'Rien à importer'
                : `Importer les objectifs de ${compte(aPoser.length, 'agent')}`}
            </Button>
          </>
        ) : etape === 'confirmation' ? (
          <>
            <Button variant="secondary" disabled={enCours} onClick={() => setEtape('apercu')}>
              Revenir à l’aperçu
            </Button>
            <Button loading={enCours} onClick={importer}>
              Confirmer l’import
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{etape === 'fait' ? 'Terminer' : 'Fermer'}</Button>
        )
      }
    >
      {erreur ? <MessageEnLigne className="mb-4">{erreur}</MessageEnLigne> : null}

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
              Les objectifs vont sur la fiche {annee} de chaque agent du fichier, comparés un à un à
              ceux qu’elle porte : un même intitulé garde ses notes, un nouvel objectif est à noter,
              un objectif absent du fichier part avec ses notes. Une fiche déjà transmise revient à
              l’agent pour les seuls nouveaux objectifs, tout le reste gardé. Rien n’est enregistré
              avant que vous ne validiez l’aperçu.
            </p>
          </ModalSection>
        </div>
      ) : rapport && etape === 'confirmation' ? (
        <div className="flex flex-col gap-5">
          <Encart ton="attention">
            <p className="font-bold">{reviennent(renvoyees.length)}</p>
            <p className="mt-1">
              L’auto-évaluation y est déjà transmise. L’agent note les nouveaux objectifs, puis la
              fiche refait son parcours jusqu’à la DCH, chaque personne ne revoyant que ces
              objectifs. Tout le reste est gardé : réponses, notes, commentaires et entretien. Un
              message prévient chaque agent concerné ; jusqu’à son retour à la DCH, la fiche quitte
              la synthèse.
            </p>
          </Encart>
          <Lignes
            titre={`Fiches qui reviennent à l’agent · ${renvoyees.length}`}
            lignes={renvoyees}
          />
        </div>
      ) : rapport ? (
        <div className="flex flex-col gap-5">
          {etape === 'fait' ? (
            <MessageEnLigne ton="succes">
              {aPoser.length === 0
                ? 'Aucun objectif n’a changé.'
                : renvoyees.length === 0
                  ? `Objectifs importés pour ${compte(aPoser.length, 'agent')}.`
                  : `Objectifs importés pour ${compte(aPoser.length, 'agent')}. ${reviennent(
                      renvoyees.length,
                    )} ; un message prévient chaque agent concerné.`}
            </MessageEnLigne>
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
              onBasculer={etape === 'apercu' ? basculer : undefined}
              occupe={enCours}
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
  // Parmi les lignes à importer, les fiches qui reviennent à leur agent.
  const suites = RENVOIENT.map((suite) => ({
    suite,
    n: lignes.filter((l) => l.etat === 'a_poser' && l.suite === suite).length,
  })).filter((s) => s.n > 0);
  if (etats.length === 0) {
    return <p className="text-[13px] text-ink-muted">Le fichier ne porte aucune ligne d’agent.</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ce que deviennent les lignes">
      {etats.map(({ etat, n }) => (
        <Pastille key={etat} ton={TON[etat]} n={n}>
          {LIBELLES_DE_L_IMPORT_DES_OBJECTIFS[etat]}
        </Pastille>
      ))}
      {suites.map(({ suite, n }) => (
        <Pastille key={suite} ton={TON_DE_LA_SUITE[suite]} n={n}>
          {LIBELLES_DES_SUITES_DE_L_IMPORT[suite]}
        </Pastille>
      ))}
    </ul>
  );
}

function Pastille({ ton, n, children }: { ton: string; n: number; children: ReactNode }) {
  return (
    <li
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold',
        ton,
      )}
    >
      {children}
      <span className="tabular-nums">{n}</span>
    </li>
  );
}

/** Un tableau de lignes : la ligne du fichier, l'agent de la ligne, ses objectifs, ce qu'il en est. */
function Lignes({
  titre,
  lignes,
  note,
  onBasculer,
  occupe,
}: {
  titre: string;
  lignes: LigneDImportDesObjectifs[];
  note?: string;
  /** Coche ou décoche une correction ; absent, les cases se lisent seulement. */
  onBasculer?: (ligne: number, rang: number) => void;
  /** Pendant que l'aperçu se relit, les cases attendent. */
  occupe?: boolean;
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
            {lignes.map((l) => {
              const objectifs = (
                <>
                  <ObjectifsDeLaLigne objectifs={l.objectifs} />
                  <ChangementsDeLaLigne
                    ligne={l}
                    onBasculer={onBasculer ? (rang) => onBasculer(l.ligne, rang) : undefined}
                    occupe={occupe}
                  />
                </>
              );
              return (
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
                    <div className="mt-1.5 sm:hidden">{objectifs}</div>
                  </Td>
                  <Td className="hidden align-top sm:table-cell">{objectifs}</Td>
                  <Td className="align-top">
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap',
                          TON[l.etat],
                        )}
                      >
                        {LIBELLES_DE_L_IMPORT_DES_OBJECTIFS[l.etat]}
                      </span>
                      {l.suite && l.suite !== 'pose' ? (
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2.5 py-0.5 text-[11.5px] font-bold whitespace-nowrap',
                            TON_DE_LA_SUITE[l.suite],
                          )}
                        >
                          {LIBELLES_DES_SUITES_DE_L_IMPORT[l.suite]}
                        </span>
                      ) : null}
                    </div>
                    {l.message ? (
                      <p className="mt-1.5 text-[12px] leading-snug text-ink-muted">{l.message}</p>
                    ) : null}
                  </Td>
                </Tr>
              );
            })}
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

/** La liste, sans une occurrence de chacun des intitulés donnés. */
function sauf(liste: readonly string[], aRetirer: readonly string[]): string[] {
  const reste = [...liste];
  for (const intitule of aRetirer) {
    const i = reste.indexOf(intitule);
    if (i >= 0) reste.splice(i, 1);
  }
  return reste;
}

/**
 * Ce que la ligne change sur une fiche qui portait déjà des objectifs
 * (ADR-0441) : les objectifs ajoutés, retirés, et les intitulés proches
 * d'un ancien, chacun avec sa case.
 */
function ChangementsDeLaLigne({
  ligne: l,
  onBasculer,
  occupe = false,
}: {
  ligne: LigneDImportDesObjectifs;
  onBasculer?: (rang: number) => void;
  occupe?: boolean;
}) {
  const c = l.changements;
  if (!c || l.objectifsAvant === 0) return null;
  // Décochée, une correction retire l'ancien intitulé et ajoute le nouveau :
  // elle ne se lit qu'une fois, sous sa case.
  const separees = c.corrections.filter((k) => !k.gardeLesNotes);
  const ajoutes = sauf(
    c.ajoutes,
    separees.map((k) => k.apres),
  );
  const retires = sauf(
    c.retires,
    separees.map((k) => k.avant),
  );
  if (ajoutes.length === 0 && retires.length === 0 && c.corrections.length === 0) return null;
  return (
    <ul
      aria-label="Ce qui change sur la fiche"
      className="mt-2 flex flex-col gap-2 border-t border-line-soft pt-2 text-[12.5px] leading-snug text-ink"
    >
      {ajoutes.map((o, i) => (
        <Changement
          key={`a${i}`}
          icone="add"
          couleur="text-primary"
          quoi="Nouvel objectif, à noter"
        >
          {o}
        </Changement>
      ))}
      {retires.map((o, i) => (
        <Changement
          key={`r${i}`}
          icone="remove"
          couleur="text-danger"
          quoi="Retiré, avec ses notes"
        >
          {o}
        </Changement>
      ))}
      {c.corrections.map((k) => (
        <Changement
          key={`c${k.rang}`}
          icone="edit"
          couleur="text-ink-muted"
          quoi={`Objectif ${k.rang}, intitulé proche de l’ancien`}
        >
          <span className="block text-ink-muted">Avant : {k.avant}</span>
          <span className="block">Après : {k.apres}</span>
          <label
            className={cn(
              'mt-1.5 inline-flex items-center gap-2 font-semibold text-ink-strong',
              onBasculer && !occupe ? 'cursor-pointer' : 'cursor-default',
            )}
          >
            <Checkbox
              checked={k.gardeLesNotes}
              disabled={!onBasculer || occupe}
              onChange={() => onBasculer?.(k.rang)}
            />
            Simple correction, garder les notes
          </label>
          {!k.gardeLesNotes ? (
            <span className="mt-1 block text-ink-muted">
              L’ancien objectif part avec ses notes ; le nouveau est à noter.
            </span>
          ) : null}
        </Changement>
      ))}
    </ul>
  );
}

function Changement({
  icone,
  couleur,
  quoi,
  children,
}: {
  icone: IconName;
  couleur: string;
  quoi: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-1.5">
      <Icon name={icone} size={15} className={cn('mt-px shrink-0', couleur)} />
      <div className="min-w-0 whitespace-pre-line">
        <span className="block font-bold text-ink-strong">{quoi}</span>
        {children}
      </div>
    </li>
  );
}
