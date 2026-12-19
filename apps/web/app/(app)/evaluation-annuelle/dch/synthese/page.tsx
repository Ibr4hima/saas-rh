'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  correspond,
  LIBELLES_DU_PERSONNEL,
  moyenneDesComptes,
  NOTE_SUR,
  PERSONNELS_DE_LA_FICHE,
  TITRE_DE_LA_FICHE,
  type DirecteurPercu,
  type FicheDeLaSynthese,
  type PersonnelDeLaFiche,
  type SyntheseDesEvaluations,
} from '@teranga/contracts';
import {
  Card,
  cn,
  EmptyState,
  Select,
  Skeleton,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '@teranga/ui';
import { BandeauDePage, OuiNonEnTexte } from '../../../../../components/campagne/charte';
import { BOUTON_DU_BANDEAU, RetourALAccueil } from '../../../../../components/campagne/fiche';
import { ResumeDeLEvaluation } from '../../../../../components/campagne/resume-de-l-evaluation';
import { messageDe } from '../../../../../components/campagne/saisie';
import {
  BarreDeNote,
  BarreDeRepartition,
  BarresComparees,
  ChoixAccoles,
  ComptesEnLignes,
  comptesEnPhrase,
  GrapheEnBarres,
  LegendeAutoEtN1,
  LegendeDesNiveaux,
  Tuile,
  type LigneDuGraphe,
} from '../../../../../components/campagne/synthese';
import { Repere } from '../../../../../components/fiche';
import { Icon, type IconName } from '../../../../../components/icons';
import { Onglets, type Onglet } from '../../../../../components/onglets';
import {
  RechercheDuTableau,
  ThFiltre,
  ThTri,
  useTriLocal,
  type ChoixDuFiltre,
} from '../../../../../components/tableau';
import { ApiError } from '../../../../../lib/api';
import { ficheDeLaDCH, lectureDeLaSynthese, SUIVI_DE_LA_DCH } from '../../../../../lib/campagne';
import { enregistrerFichier, lireFichier, TYPE_XLSX } from '../../../../../lib/fichiers';
import { useMe } from '../../../../../lib/hooks';
import {
  aAccompagner,
  arrondi,
  aValoriser,
  besoinsEnFormation,
  chiffre,
  classement,
  chiffresDe,
  comptesDuDirecteur,
  directionDe,
  directionsDes,
  filtrer,
  groupesDesDirections,
  groupesDuPersonnel,
  lignesDesCompetences,
  lignesDuDirecteur,
  NOTE_DES_OBJECTIFS_ATTEINTS,
  noteEnPourCent,
  partiesComparees,
  SEUIL_A_ACCOMPAGNER,
  SEUIL_A_VALORISER,
  totalDes,
  type Groupe,
  type LigneDeNiveaux,
} from '../../../../../lib/synthese';
import { LectureImpossible } from '../../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0332, simplifiée par l'ADR-0334), pour
   la personne qui dirige la DCH, ouverte depuis « Synthèse des
   évaluations » sur le suivi.

   Trois onglets (ADR-0358, ADR-0368). La vue d'ensemble réunit tout ce
   qui se lit des fiches : les grands nombres, la note obtenue par direction
   et par catégorie de personnel, les compétences, l'auto-évaluation face
   au N+1, puis les agents à valoriser et à accompagner. Le classement range
   les agents évalués de la meilleure note à la plus basse. L'évaluation des
   personnes qui dirigent une direction (ADR-0344) garde son onglet. Les
   filtres de la page, la direction et le personnel, valent pour la vue
   d'ensemble ; la direction, aussi pour l'évaluation des Directeurs. Ils
   ont la mesure des onglets. Le classement filtre dans l'en-tête de ses
   colonnes. L'onglet et les filtres restent dans l'adresse : le retour
   depuis une fiche les retrouve, et l'adresse d'un ancien onglet ouvre la
   vue d'ensemble.
   ──────────────────────────────────────────────────────────────── */

const ONGLETS = [
  { cle: 'ensemble', label: 'Vue d’ensemble' },
  { cle: 'classement', label: 'Classement' },
  { cle: 'directeurs', label: 'Évaluation des Directeurs' },
] as const satisfies readonly Onglet[];

type CleDOnglet = (typeof ONGLETS)[number]['cle'];

const ongletDe = (cle: string | null): CleDOnglet =>
  ONGLETS.find((o) => o.cle === cle)?.cle ?? 'ensemble';

const PERSONNELS: readonly { valeur: PersonnelDeLaFiche | 'tous'; libelle: string }[] = [
  { valeur: 'tous', libelle: 'Tous' },
  { valeur: 'cadre', libelle: 'Cadres' },
  { valeur: 'non_cadre', libelle: 'Non-cadres' },
];

const pluriel = (n: number, mot: string, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;

export default function SyntheseDesEvaluationsPage() {
  const me = useMe();
  const dirige = me.data?.dirigeLaDCH === true;
  const synthese = useQuery({ ...lectureDeLaSynthese(), enabled: dirige });
  const v = synthese.data;
  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil
        libelle="Suivi des évaluations"
        href={SUIVI_DE_LA_DCH}
        horsCampagne={{ href: SUIVI_DE_LA_DCH }}
      />
      {!me.data ? null : !dirige ? (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="lock" size={22} />}
            title="La synthèse est réservée à la personne qui dirige la DCH"
          />
        </Card>
      ) : synthese.error ? (
        <LectureImpossible
          icone="trending_up"
          titre={
            synthese.error instanceof ApiError
              ? synthese.error.problem.title
              : 'Impossible d’afficher la synthèse des évaluations'
          }
          erreur={synthese.error}
          enCours={synthese.isFetching}
          onReessayer={() => void synthese.refetch()}
        />
      ) : (
        <>
          <BandeauDePage
            icone="trending_up"
            titre="Synthèse des évaluations"
            sousTitre={v ? `${TITRE_DE_LA_FICHE} ${v.annee}` : TITRE_DE_LA_FICHE}
            action={v ? <TelechargerLeClasseur annee={v.annee} /> : undefined}
            reperes={
              v
                ? [
                    <Repere key="agents" label="Agents à évaluer" valeur={String(v.agents)} />,
                    <Repere
                      key="transmises"
                      label="Fiches transmises"
                      valeur={String(v.fiches.length)}
                    />,
                  ]
                : undefined
            }
          />
          {v ? <Synthese synthese={v} /> : <Chargement />}
        </>
      )}
    </div>
  );
}

/**
 * « Excel », dans le bandeau bleu, le bouton blanc de ses gestes (ADR-0386,
 * ADR-0423) : le classeur Excel de la synthèse, lu avec la session puis
 * enregistré sur le poste. Pas d'aperçu : un classeur ne se lit pas dans la
 * page. Le classeur se prépare à chaque clic : il suit les fiches telles
 * qu'elles sont. Un échec se dit sous le bouton, sur le bleu.
 */
function TelechargerLeClasseur({ annee }: { annee: number }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const telecharger = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      const contenu = await lireFichier('/campagne/dch/synthese/classeur');
      enregistrerFichier(
        new Blob([contenu], { type: TYPE_XLSX }),
        `Synthèse des évaluations ${annee}.xlsx`,
      );
    } catch (e) {
      setErreur(messageDe(e, 'Impossible de télécharger le classeur, réessayez.'));
    } finally {
      setEnCours(false);
    }
  };
  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <button
        type="button"
        className={cn(BOUTON_DU_BANDEAU, 'disabled:cursor-progress')}
        title="Le classeur Excel de la synthèse"
        aria-label="Télécharger la synthèse en Excel"
        disabled={enCours}
        aria-busy={enCours}
        onClick={() => void telecharger()}
      >
        {enCours ? (
          <span
            aria-hidden
            className="size-[17px] animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : (
          <Icon name="table" size={17} />
        )}
        Excel
      </button>
      {erreur ? (
        <p role="alert" className="max-w-72 text-[12.5px] leading-snug text-white sm:text-right">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}

function Chargement() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-10 w-full max-w-[34rem] rounded-groupe" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-bloc" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-bloc" />
    </div>
  );
}

function Synthese({ synthese: s }: { synthese: SyntheseDesEvaluations }) {
  const params = useSearchParams();
  const [onglet, setOnglet] = useState<CleDOnglet>(() => ongletDe(params.get('onglet')));
  const [direction, setDirection] = useState<string | null>(() => {
    const d = params.get('direction');
    return d !== null && directionsDes(s.fiches).some((x) => x.abrege === d) ? d : null;
  });
  const [personnel, setPersonnel] = useState<PersonnelDeLaFiche | null>(
    () => PERSONNELS_DE_LA_FICHE.find((p) => p === params.get('personnel')) ?? null,
  );

  // L'onglet et les filtres passent dans l'adresse, sans recharger la page.
  useEffect(() => {
    const p = new URLSearchParams();
    if (onglet !== 'ensemble') p.set('onglet', onglet);
    if (direction !== null) p.set('direction', direction);
    if (personnel !== null) p.set('personnel', personnel);
    const q = p.toString();
    window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
  }, [onglet, direction, personnel]);

  const fiches = filtrer(s.fiches, { direction, personnel });
  const directeurs = s.directeurs.filter(
    (d) => direction === null || (d.direction ?? 'Sans direction') === direction,
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {/* Sur un téléphone, les onglets passent à la ligne : aucun ne reste caché. */}
        <Onglets
          onglets={[...ONGLETS]}
          courant={onglet}
          onChange={(cle) => setOnglet(ongletDe(cle))}
          label="Parties de la synthèse"
          className="flex-wrap max-sm:w-full sm:w-max"
        />
        {/* Le classement filtre dans l'en-tête de ses colonnes (ADR-0368). */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-2.5 max-sm:w-full',
            onglet === 'classement' && 'hidden',
          )}
        >
          <div className="min-w-0 max-sm:basis-full sm:w-56">
            {/* La mesure des onglets : 36 px de haut, le texte en 12,5 px (ADR-0358). */}
            <Select
              aria-label="Direction"
              className="h-9 text-[12.5px] font-semibold"
              value={direction ?? ''}
              onChange={(e) => setDirection(e.target.value || null)}
            >
              <option value="">Toutes les directions</option>
              {directionsDes(s.fiches).map((d) => (
                <option key={d.abrege} value={d.abrege} label={d.abrege}>
                  {d.nom && d.nom !== d.abrege ? `${d.abrege} · ${d.nom}` : d.abrege}
                </option>
              ))}
            </Select>
          </div>
          {onglet !== 'directeurs' ? (
            <ChoixAccoles
              libelle="Personnel"
              valeur={personnel ?? 'tous'}
              choix={PERSONNELS}
              onChoisir={(p) => setPersonnel(p === 'tous' ? null : p)}
            />
          ) : null}
        </div>
      </div>

      <div
        role="tabpanel"
        aria-label={ONGLETS.find((o) => o.cle === onglet)?.label}
        className="flex flex-col gap-4"
      >
        {onglet === 'directeurs' ? (
          <OngletDesDirecteurs directeurs={directeurs} personnel={personnel} />
        ) : onglet === 'classement' && s.fiches.length > 0 ? (
          <Classement fiches={s.fiches} />
        ) : (onglet === 'classement' ? s.fiches : fiches).length === 0 ? (
          <Card>
            <EmptyState
              className="py-12"
              icon={<Icon name="rate_review" size={22} />}
              title={
                s.fiches.length === 0
                  ? 'Aucune fiche transmise à la DCH pour l’instant'
                  : 'Aucune fiche pour ce filtre'
              }
            />
          </Card>
        ) : (
          <VueDEnsemble
            toutes={s.fiches}
            fiches={fiches}
            direction={direction}
            personnel={personnel}
          />
        )}
      </div>
    </>
  );
}

// ──────────────────────────────────────────────── vue d'ensemble

/**
 * Les grands nombres, puis la note obtenue par direction et par catégorie
 * de personnel. Un graphique qui compare les directions les montre toutes,
 * celle du filtre en couleur ; de même pour les cadres et les non-cadres.
 * Suivent, dans l'ordre des anciens onglets (ADR-0358), les compétences et
 * l'auto-évaluation face au N+1 ; puis les besoins en formation exprimés, et
 * les agents à valoriser et à accompagner (ADR-0423).
 */
function VueDEnsemble({
  toutes,
  fiches,
  direction,
  personnel,
}: {
  toutes: readonly FicheDeLaSynthese[];
  fiches: readonly FicheDeLaSynthese[];
  direction: string | null;
  personnel: PersonnelDeLaFiche | null;
}) {
  const c = chiffresDe(fiches);
  const valoriser = aValoriser(fiches).length;
  const accompagner = aAccompagner(fiches).length;
  const directions = groupesDesDirections(filtrer(toutes, { direction: null, personnel }));
  const personnels = groupesDuPersonnel(filtrer(toutes, { direction, personnel: null }));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tuile
          label="Note moyenne"
          valeur={c.note !== null ? chiffre(c.note) : null}
          unite={`/ ${NOTE_SUR}`}
          detail={c.fiches > 0 ? `Sur ${pluriel(c.fiches, 'évalué')}` : 'Aucun évalué'}
        />
        <Tuile
          label="Objectifs atteints"
          valeur={
            c.objectifs.sur > 0
              ? String(Math.round((c.objectifs.atteints / c.objectifs.sur) * 100))
              : null
          }
          unite="%"
          detail={`Note supérieure ou égale à ${chiffre(NOTE_DES_OBJECTIFS_ATTEINTS)}`}
        />
        <Tuile
          label="À valoriser"
          valeur={String(valoriser)}
          unite={valoriser > 1 ? 'agents' : 'agent'}
          detail={`Note supérieure à ${chiffre(SEUIL_A_VALORISER)}`}
        />
        <Tuile
          label="À accompagner"
          valeur={String(accompagner)}
          unite={accompagner > 1 ? 'agents' : 'agent'}
          detail={`Note inférieure à ${chiffre(SEUIL_A_ACCOMPAGNER)}`}
        />
      </div>
      <CarteDuGraphe titre="Note moyenne par direction">
        <GrapheEnBarres
          colonnes={{ libelle: 'Direction', valeur: 'Note' }}
          lignes={directions.map((g) =>
            ligneDuGroupe(g, direction !== null && g.cle !== direction, false),
          )}
        />
      </CarteDuGraphe>
      <CarteDuGraphe titre="Cadres vs Non-cadres">
        <GrapheEnBarres
          colonnes={{ libelle: 'Personnel', valeur: 'Note' }}
          lignes={personnels.map((g) =>
            ligneDuGroupe(g, personnel !== null && g.cle !== personnel, true),
          )}
        />
      </CarteDuGraphe>
      <Competences fiches={fiches} />
      <EcartDeNotation fiches={fiches} />
      <BesoinsEnFormation fiches={fiches} />
      <Agents fiches={fiches} />
    </>
  );
}

/**
 * Une direction ou une catégorie de personnel : sa note moyenne, en barre.
 * Une direction se lit sans compte ; une catégorie de personnel dit combien
 * d'évalués elle réunit (ADR-0367).
 */
function ligneDuGroupe(g: Groupe, attenuee: boolean, avecLesEvalues: boolean): LigneDuGraphe {
  const note = g.chiffres.note !== null ? chiffre(g.chiffres.note) : null;
  const evalues = !avecLesEvalues
    ? null
    : g.chiffres.fiches > 0
      ? pluriel(g.chiffres.fiches, 'évalué')
      : 'Aucun évalué';
  const nom = g.nom && g.nom !== g.libelle ? g.nom : null;
  return {
    cle: g.cle,
    libelle: g.libelle,
    precision: evalues ?? undefined,
    barre: <BarreDeNote valeur={g.chiffres.note} attenuee={attenuee} />,
    valeur: note,
    resume: `${nom ?? g.libelle} : note moyenne ${note ?? 'aucune'}${evalues ? `, ${evalues}` : ''}`,
    bulle: nom ? (
      <>
        <p className="font-bold text-ink-strong">{nom}</p>
        <p className="mt-1 text-ink-muted">
          Note moyenne{' '}
          <span className="font-semibold text-ink tabular-nums">{note ?? 'aucune'}</span>
        </p>
        {evalues ? <p className="text-ink-muted">{evalues}</p> : null}
      </>
    ) : undefined,
    attenuee,
  };
}

// ──────────────────────────────────────────────── classement

/** OUI, NON ou tout, dans l'en-tête « Est manager ». */
type Reponse = 'tout' | 'oui' | 'non';
const REPONSES: readonly ChoixDuFiltre<Reponse>[] = [
  { valeur: 'tout', libelle: 'Tout' },
  { valeur: 'oui', libelle: 'Oui' },
  { valeur: 'non', libelle: 'Non' },
];
const STATUTS: readonly ChoixDuFiltre<PersonnelDeLaFiche | 'tout'>[] = [
  { valeur: 'tout', libelle: 'Tout' },
  ...PERSONNELS_DE_LA_FICHE.map((p) => ({ valeur: p, libelle: LIBELLES_DU_PERSONNEL[p] })),
];

/**
 * Le classement des agents évalués (ADR-0368), de la meilleure note obtenue
 * à la plus basse. Comme au suivi (ADR-0309), le tableau filtre dans
 * l'en-tête de ses colonnes : la direction, le manager, le statut ; la note
 * se trie dans un sens ou dans l'autre. Le rang se compte parmi les lignes
 * que les filtres retiennent : la meilleure note du filtre a le rang 1
 * (ADR-0369). Le tri, lui, laisse à chaque ligne son rang, comme la
 * recherche, à droite du titre, qui trouve un évalué par son nom, sans
 * casse ni accents (ADR-0428). Toute la ligne ouvre le résumé de
 * l'évaluation de l'agent, comme au suivi ; au clavier, son nom (ADR-0377).
 * La direction dit son nom entier en infobulle.
 */
function Classement({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [direction, setDirection] = useState('tout');
  const [manager, setManager] = useState<Reponse>('tout');
  const [statut, setStatut] = useState<PersonnelDeLaFiche | 'tout'>('tout');
  // Le classement des seules fiches retenues : un filtre renumérote (ADR-0369).
  const retenues = useMemo(
    () =>
      classement(
        fiches.filter(
          (f) =>
            (direction === 'tout' || directionDe(f) === direction) &&
            (manager === 'tout' || f.encadre === (manager === 'oui')) &&
            (statut === 'tout' || f.personnel === statut),
        ),
      ),
    [fiches, direction, manager, statut],
  );
  const tri = useTriLocal(
    retenues,
    { note: (l) => (l.fiche.note.n1 === null ? null : arrondi(l.fiche.note.n1)) },
    { colonne: 'note', sens: 'desc' },
  );
  // Après le classement : la recherche ne renumérote pas.
  const lignes = tri.lignes.filter((l) => correspond(recherche, l.fiche.prenom, l.fiche.nom));
  const directions: ChoixDuFiltre<string>[] = [
    { valeur: 'tout', libelle: 'Tout' },
    ...directionsDes(fiches).map((d) => ({ valeur: d.abrege, libelle: d.abrege })),
  ];
  return (
    <Card className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-4">
        <h3 className="flex items-baseline gap-2 text-[14.5px] font-bold text-ink-strong">
          Classement
          {lignes.length > 0 ? (
            <span className="text-[13px] font-semibold text-ink-muted tabular-nums">
              {pluriel(lignes.length, 'évalué')}
            </span>
          ) : null}
        </h3>
        <RechercheDuTableau
          valeur={recherche}
          onChange={setRecherche}
          placeholder="Nom de l’évalué…"
          libelle="Rechercher un évalué"
        />
      </div>
      <Table>
        <THead>
          <tr>
            <Th className="w-16">Rang</Th>
            <Th>Évalué</Th>
            <ThFiltre
              label="Direction"
              valeur={direction}
              choix={directions}
              onChoisir={setDirection}
            />
            <ThFiltre
              label="Est manager"
              valeur={manager}
              choix={REPONSES}
              onChoisir={setManager}
            />
            <ThFiltre label="Statut" valeur={statut} choix={STATUTS} onChoisir={setStatut} />
            <Th>Évaluateur</Th>
            <ThTri
              label="Note"
              colonne="note"
              courant={tri.colonne}
              sens={tri.sens}
              onTrier={tri.trier}
              droite
            />
            <Th className="w-12">
              <span className="sr-only">Résumé</span>
            </Th>
          </tr>
        </THead>
        <TBody>
          {/* Rien ne correspond : les en-têtes restent, c'est là qu'on retire le filtre. */}
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={8}>
                <EmptyState className="py-10" title="Aucun résultat" />
              </td>
            </tr>
          ) : (
            lignes.map(({ fiche: f, rang }) => (
              <Tr
                key={f.employeeId}
                className="cursor-pointer"
                onClick={() => setOuverte(f.employeeId)}
              >
                <Td className="font-bold text-ink-strong tabular-nums">{rang}</Td>
                <Td className="whitespace-nowrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOuverte(f.employeeId);
                    }}
                    aria-haspopup="dialog"
                    className="rounded-controle-sm text-left font-semibold text-ink-strong hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
                  >
                    {f.prenom} {f.nom}
                  </button>
                </Td>
                <Td title={f.directionNom ?? undefined}>{directionDe(f)}</Td>
                <Td>
                  <OuiNonEnTexte oui={f.encadre} />
                </Td>
                <Td className="whitespace-nowrap">{LIBELLES_DU_PERSONNEL[f.personnel]}</Td>
                <Td className="whitespace-nowrap">
                  {f.evaluateur ? `${f.evaluateur.prenom} ${f.evaluateur.nom}` : null}
                </Td>
                <Td className="text-right font-bold text-ink-strong tabular-nums">
                  {f.note.n1 !== null ? chiffre(f.note.n1) : null}
                </Td>
                {/* Le chevron dit que la ligne s'ouvre ; le nom porte le geste au clavier. */}
                <Td className="w-12 text-right">
                  <span
                    aria-hidden
                    className="inline-flex size-8 items-center justify-center rounded-full text-ink-muted"
                  >
                    <Icon name="chevron_right" size={18} />
                  </span>
                </Td>
              </Tr>
            ))
          )}
        </TBody>
      </Table>
      {fiches.map((f) =>
        f.employeeId === ouverte ? (
          <ResumeDeLEvaluation key={f.employeeId} fiche={f} onClose={() => setOuverte(null)} />
        ) : null,
      )}
    </Card>
  );
}

// ──────────────────────────────────────────────── compétences

/** Les compétences techniques et soft skills, puis les capacités managériales. */
function Competences({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const generales = lignesDesCompetences(fiches, false);
  const manageriales = lignesDesCompetences(fiches, true);
  const encadrent = fiches.filter((f) => f.encadre).length;
  return (
    <>
      <CarteDuGraphe
        titre="Compétences techniques et soft skills"
        precision="Notes données par les N+1"
        aCote={<LegendeDesNiveaux />}
      >
        <GrapheEnBarres
          colonnes={{ libelle: 'Compétence', valeur: 'Moyenne' }}
          lignes={generales.map((l) => ligneDeNiveaux(l, 'fiche', 'repartition'))}
        />
      </CarteDuGraphe>
      {manageriales.length > 0 ? (
        <CarteDuGraphe
          titre="Capacités managériales"
          precision={pluriel(encadrent, 'manager')}
          aCote={<LegendeDesNiveaux />}
        >
          <GrapheEnBarres
            colonnes={{ libelle: 'Compétence', valeur: 'Moyenne' }}
            lignes={manageriales.map((l) => ligneDeNiveaux(l, 'fiche', 'repartition'))}
          />
        </CarteDuGraphe>
      ) : null}
    </>
  );
}

/**
 * Une compétence : la répartition de ses niveaux, ou leur moyenne en barre
 * de note ; le détail des niveaux dans l'infobulle. La moyenne s'écrit sur
 * 4, ou en pour cent pour l'évaluation des Directeurs (ADR-0376).
 */
function ligneDeNiveaux(
  l: LigneDeNiveaux,
  unite: string,
  forme: 'repartition' | 'note',
  enLettres: (moyenne: number) => string = (m) => chiffre(m),
): LigneDuGraphe {
  const moyenne = l.moyenne !== null ? enLettres(l.moyenne) : null;
  return {
    cle: l.cle,
    libelle: l.intitule,
    barre:
      forme === 'repartition' ? (
        <BarreDeRepartition comptes={l.comptes} />
      ) : (
        <BarreDeNote valeur={l.moyenne} />
      ),
    valeur: moyenne,
    resume: `${l.intitule} : ${comptesEnPhrase(l.comptes)}${moyenne ? `, moyenne ${moyenne}` : ''}`,
    bulle: (
      <>
        <p className="font-bold text-ink-strong">{l.intitule}</p>
        <ComptesEnLignes comptes={l.comptes} />
        <p className="mt-2 border-t border-line-soft pt-2 text-ink-muted">
          {pluriel(totalDes(l.comptes), unite)}
        </p>
      </>
    ),
  };
}

// ──────────────────────────────────────────────── auto-évaluation

/**
 * L'écart de notation entre l'auto-évaluation et le N+1 : les deux notes
 * moyennes, partie par partie, et leur écart (ADR-0358, ADR-0367).
 */
function EcartDeNotation({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  return (
    <CarteDuGraphe
      titre="Écart de notation entre auto-évaluation et N+1"
      aCote={<LegendeAutoEtN1 />}
    >
      <BarresComparees parties={partiesComparees(fiches)} />
    </CarteDuGraphe>
  );
}

// ──────────────────────────────────────────────── l'évaluation des directeurs

/**
 * L'évaluation des capacités managériales des personnes qui dirigent une
 * direction (ADR-0344) : une carte par personne, avec la moyenne de chacune
 * des cinq capacités managériales (ADR-0346), et leur moyenne à toutes, en
 * pour cent de la note sur 4 : 3,02 / 4 se lit « 75,6 % » (ADR-0376). Les
 * résultats se lisent dès la première réponse (ADR-0349).
 */
function OngletDesDirecteurs({
  directeurs,
  personnel,
}: {
  directeurs: DirecteurPercu[];
  personnel: PersonnelDeLaFiche | null;
}) {
  if (directeurs.length === 0) {
    return (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Icon name="groups" size={22} />}
          title="Aucune évaluation reçue"
        />
      </Card>
    );
  }
  return (
    <>
      {personnel !== null ? (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-muted">
          <Icon name="lock" size={16} className="shrink-0" />
          Avis anonyme : le filtre du personnel ne s’y applique pas.
        </p>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {directeurs.map((d) => {
          const moyenne = moyenneDesComptes(comptesDuDirecteur(d));
          return (
            <CarteDuGraphe
              key={d.employeeId}
              titre={`${d.prenom} ${d.nom}`}
              precision={[
                // Une direction couverte par intérim le dit (ADR-0384).
                d.direction && d.interim ? `${d.direction} par intérim` : d.direction,
                pluriel(d.reponses, 'réponse'),
              ]
                .filter(Boolean)
                .join(' · ')}
              aCote={
                moyenne !== null ? (
                  <span className="text-[12.5px] text-ink-muted">
                    Moyenne{' '}
                    <span className="text-[13.5px] font-bold text-ink-strong tabular-nums">
                      {noteEnPourCent(moyenne)}
                    </span>
                  </span>
                ) : null
              }
            >
              <GrapheEnBarres
                colonnes={{ libelle: 'Compétence', valeur: 'Moyenne' }}
                lignes={lignesDuDirecteur(d).map((l) =>
                  ligneDeNiveaux(l, 'réponse', 'note', noteEnPourCent),
                )}
              />
            </CarteDuGraphe>
          );
        })}
      </div>
    </>
  );
}

// ──────────────────────────────────────────────── agents

/** Les agents à valoriser et à accompagner, côte à côte sur un grand écran. */
function Agents({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ListeDAgents
        titre="À valoriser"
        icone="workspace_premium"
        critere={`Note obtenue supérieure à ${chiffre(SEUIL_A_VALORISER)}`}
        fiches={aValoriser(fiches)}
        vide={`Aucune note obtenue supérieure à ${chiffre(SEUIL_A_VALORISER)}`}
      />
      <ListeDAgents
        titre="À accompagner"
        icone="flag"
        critere={`Note obtenue inférieure à ${chiffre(SEUIL_A_ACCOMPAGNER)}`}
        fiches={aAccompagner(fiches)}
        vide={`Aucune note obtenue inférieure à ${chiffre(SEUIL_A_ACCOMPAGNER)}`}
      />
    </div>
  );
}

/** Les premiers agents d'une liste, avant « Afficher les x autres ». */
const AGENTS_D_ABORD = 6;

/** Une liste d'agents : à valoriser, ou à accompagner ; six d'abord, puis les autres à la demande. */
function ListeDAgents({
  titre,
  icone,
  critere,
  fiches,
  vide,
}: {
  titre: string;
  icone: IconName;
  critere: string;
  fiches: readonly FicheDeLaSynthese[];
  vide: string;
}) {
  const [tout, setTout] = useState(false);
  const visibles = tout ? fiches : fiches.slice(0, AGENTS_D_ABORD);
  return (
    <Card className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-1 border-b border-line-soft px-5 py-4">
        <h3 className="flex items-baseline gap-2 text-[14.5px] font-bold text-ink-strong">
          {titre}
          <span className="text-[13px] font-semibold text-ink-muted tabular-nums">
            {fiches.length}
          </span>
        </h3>
        <p className="flex items-center gap-1.5 text-[12.5px] leading-snug text-ink-muted">
          <Icon name={icone} size={16} className="shrink-0 text-primary" />
          {critere}
        </p>
      </div>
      {fiches.length === 0 ? (
        <EmptyState className="py-10" title={vide} />
      ) : (
        <ol>
          {visibles.map((f) => (
            <li
              key={f.employeeId}
              className="flex items-center gap-4 border-t border-line-soft px-5 py-3.5 first:border-t-0"
            >
              <div className="min-w-0 flex-1">
                {/* Une ligne par agent, des centaines : la fiche part au geste
                    qui l'annonce, pas à chaque ligne qui défile (ADR-0450). */}
                <Link
                  href={ficheDeLaDCH(f.employeeId)}
                  prefetch={false}
                  className="text-[13.5px] font-semibold text-ink-strong hover:text-primary"
                >
                  {f.prenom} {f.nom}
                </Link>
                <p className="text-[12px] leading-snug text-ink-muted">
                  {f.poste ? `${f.poste} · ` : ''}
                  {directionDe(f)}
                </p>
              </div>
              <span className="shrink-0 font-titre text-[24px] leading-none text-ink-strong">
                {f.note.n1 !== null ? chiffre(f.note.n1) : null}
              </span>
            </li>
          ))}
        </ol>
      )}
      <AfficherLesAutres
        total={fiches.length}
        premiers={AGENTS_D_ABORD}
        tout={tout}
        basculer={() => setTout((t) => !t)}
      />
    </Card>
  );
}

// ──────────────────────────────────────────────── besoins en formation

/** Les premiers besoins en formation, avant « Afficher les x autres » (ADR-0367). */
const BESOINS_D_ABORD = 5;

/**
 * Les besoins en formation que les N+1 ont notés sur les fiches (ADR-0367) :
 * un même intitulé réunit ses agents, et la ligne n'en donne que le nombre.
 * Un clic sur la ligne déplie la liste des agents, un autre la replie. Cinq
 * besoins d'abord, puis les autres à la demande.
 */
function BesoinsEnFormation({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const id = useId();
  const [tout, setTout] = useState(false);
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(() => new Set());
  const besoins = besoinsEnFormation(fiches);
  const visibles = tout ? besoins : besoins.slice(0, BESOINS_D_ABORD);
  const deplier = (cle: string) =>
    setOuverts((avant) => {
      const apres = new Set(avant);
      if (!apres.delete(cle)) apres.add(cle);
      return apres;
    });
  return (
    <Card className="flex min-w-0 flex-col">
      <div className="border-b border-line-soft px-5 py-4">
        <h3 className="flex items-baseline gap-2 text-[14.5px] font-bold text-ink-strong">
          Besoins en formation exprimés
          <span className="text-[13px] font-semibold text-ink-muted tabular-nums">
            {besoins.length}
          </span>
        </h3>
      </div>
      {besoins.length === 0 ? (
        <EmptyState className="py-10" title="Aucun besoin en formation exprimé" />
      ) : (
        <ol>
          {visibles.map((b, i) => {
            const ouvert = ouverts.has(b.cle);
            const liste = `${id}-agents-${i}`;
            return (
              <li key={b.cle} className="border-t border-line-soft first:border-t-0">
                <button
                  type="button"
                  onClick={() => deplier(b.cle)}
                  aria-expanded={ouvert}
                  aria-controls={ouvert ? liste : undefined}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left hover:bg-hover focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-ink-strong">
                    {b.intitule}
                  </span>
                  <span className="shrink-0 text-[12.5px] font-semibold text-ink-muted tabular-nums">
                    {pluriel(b.agents.length, 'agent')}
                  </span>
                  <Icon
                    name="chevron_right"
                    size={18}
                    className={cn(
                      'shrink-0 text-ink-muted transition-transform',
                      ouvert ? '-rotate-90' : 'rotate-90',
                    )}
                  />
                </button>
                {ouvert ? (
                  <ul id={liste} className="flex flex-col gap-1.5 px-5 pb-4">
                    {b.agents.map((a) => (
                      <li key={a.employeeId} className="text-[12.5px] leading-snug">
                        <Link
                          href={ficheDeLaDCH(a.employeeId)}
                          prefetch={false}
                          className="font-semibold text-ink-strong hover:text-primary"
                        >
                          {a.prenom} {a.nom}
                        </Link>
                        <span className="text-ink-muted"> · {a.direction}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      <AfficherLesAutres
        total={besoins.length}
        premiers={BESOINS_D_ABORD}
        tout={tout}
        basculer={() => setTout((t) => !t)}
      />
    </Card>
  );
}

/** Le bas d'une liste trop longue : « Afficher les x autres », puis « Afficher moins ». */
function AfficherLesAutres({
  total,
  premiers,
  tout,
  basculer,
}: {
  total: number;
  premiers: number;
  tout: boolean;
  basculer: () => void;
}) {
  const autres = total - premiers;
  if (autres <= 0) return null;
  return (
    <button
      type="button"
      onClick={basculer}
      aria-expanded={tout}
      className="border-t border-line-soft px-5 py-3 text-left text-[12.5px] font-bold text-primary hover:bg-hover focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
    >
      {tout ? 'Afficher moins' : autres > 1 ? `Afficher les ${autres} autres` : 'Afficher l’autre'}
    </button>
  );
}

// ──────────────────────────────────────────────── pièces communes

/** Une carte qui porte un graphique : son titre, ce qui le précise, la légende à côté. */
function CarteDuGraphe({
  titre,
  precision,
  aCote,
  children,
}: {
  titre: string;
  precision?: string;
  aCote?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-4 px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h3 className="text-[14.5px] font-bold text-ink-strong">
          {titre}
          {precision ? (
            <span className="ml-2 text-[12.5px] font-normal text-ink-muted">{precision}</span>
          ) : null}
        </h3>
        {aCote}
      </div>
      {children}
    </Card>
  );
}
