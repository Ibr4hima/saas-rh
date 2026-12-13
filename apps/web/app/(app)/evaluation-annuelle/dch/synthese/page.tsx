'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  COMPETENCES,
  LIBELLES_DES_PARTS,
  momentEnLettres,
  moyenneDesComptes,
  NIVEAUX_DE_COMPETENCE,
  TITRE_DE_LA_FICHE,
  type EvaluationDesN1,
  type FicheDeLaSynthese,
  type ManagerPercu,
  type NotesComparees,
  type PersonnelDeLaFiche,
  type SyntheseDesEvaluations,
} from '@teranga/contracts';
import { Badge, Card, EmptyState, Select, Skeleton } from '@teranga/ui';
import { BandeauDePage, TitreDeSection } from '../../../../../components/campagne/charte';
import { RetourALAccueil } from '../../../../../components/campagne/fiche';
import {
  AxeDesHalteres,
  BarreDeRepartition,
  BarreDesNiveaux,
  Bulle,
  CarteDeChaleur,
  ChoixAccoles,
  Ecart,
  GrapheDesNiveaux,
  Haltere,
  LegendeDesHalteres,
  LegendeDesNiveaux,
  NuageDesNotes,
  ORDRE_DES_NIVEAUX,
  TableauDesNiveaux,
  TableauDesNotes,
  Tuile,
  useBulle,
  VUES,
  type LigneDeLaCarte,
  type Vue,
} from '../../../../../components/campagne/synthese';
import { Repere } from '../../../../../components/fiche';
import { Icon, type IconName } from '../../../../../components/icons';
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH, SUIVI_DE_LA_DCH } from '../../../../../lib/campagne';
import { useMe } from '../../../../../lib/hooks';
import {
  aAccompagner,
  aTravailler,
  aValoriser,
  chiffre,
  chiffresDe,
  comptesDuN1,
  directionDe,
  directionsDes,
  ECART_PROCHE,
  ecartEnChiffres,
  ecartEntre,
  excellentes,
  filtrer,
  groupesDuPersonnel,
  lignesDeLAvisDesAgents,
  lignesDesCompetences,
  moyenne,
  moyenneDeLaCompetence,
  partsDe,
  raisonsDAccompagner,
  sensDesEcarts,
  type Groupe,
} from '../../../../../lib/synthese';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0332), pour la personne qui dirige la
   DCH, ouverte depuis « Synthèse des évaluations » sur le suivi.

   En tête, les repères de l'année ; dessous, une ligne de filtres, la
   direction et le personnel, que suivent tous les graphiques. Puis : les
   grands nombres ; la grille des compétences, telle que les N+1 l'ont
   remplie ; l'écart entre l'auto-évaluation et l'évaluation du N+1 ; l'avis
   des agents sur leur N+1, une fois l'évaluation des N+1 fermée ; les
   cadres face aux non-cadres ; les directions ; enfin les agents à
   valoriser et les agents à accompagner. Chaque graphique a sa vue en
   tableau.
   ──────────────────────────────────────────────────────────────── */

const PERSONNELS: readonly { valeur: PersonnelDeLaFiche | 'tous'; libelle: string }[] = [
  { valeur: 'tous', libelle: 'Tous' },
  { valeur: 'cadre', libelle: 'Cadres' },
  { valeur: 'non_cadre', libelle: 'Non-cadres' },
];

/** Les lignes de la carte de chaleur : la note obtenue, puis les dix compétences de la grille. */
const LIGNES_DE_LA_CARTE: readonly LigneDeLaCarte[] = [
  {
    cle: 'note',
    intitule: 'Note obtenue',
    valeur: (fiches) => moyenne(fiches.map((f) => f.note.n1)),
    forte: true,
  },
  ...COMPETENCES.filter((c) => !c.manageriale).map((c) => ({
    cle: c.cle,
    intitule: c.intitule,
    valeur: (fiches: readonly FicheDeLaSynthese[]) => moyenneDeLaCompetence(fiches, c.cle),
  })),
];

const pluriel = (n: number, mot: string, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;

export default function SyntheseDesEvaluationsPage() {
  const me = useMe();
  const dirige = me.data?.dirigeLaDCH === true;
  const synthese = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch', 'synthese'],
    queryFn: () => api<SyntheseDesEvaluations>('/campagne/dch/synthese'),
    enabled: dirige,
    retry: false,
  });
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
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="trending_up" size={22} />}
            title={
              synthese.error instanceof ApiError
                ? synthese.error.problem.title
                : 'Impossible d’afficher la synthèse des évaluations'
            }
          />
        </Card>
      ) : (
        <>
          <BandeauDePage
            icone="trending_up"
            titre="Synthèse des évaluations"
            sousTitre={v ? `${TITRE_DE_LA_FICHE} ${v.annee}` : TITRE_DE_LA_FICHE}
            reperes={v ? reperesDe(v) : undefined}
          />
          {v ? <Synthese synthese={v} /> : <Chargement />}
        </>
      )}
    </div>
  );
}

/** Les repères du bandeau : l'année entière, sans filtre. */
function reperesDe(s: SyntheseDesEvaluations): React.ReactElement[] {
  const reperes = [
    <Repere key="agents" label="Agents à évaluer" valeur={String(s.agents)} />,
    <Repere key="transmises" label="Fiches transmises" valeur={String(s.fiches.length)} />,
  ];
  if (s.managers) {
    reperes.push(
      <Repere key="n1" label="N+1 évalués" valeur={String(s.managers.length)} />,
      <Repere
        key="agents-qui-evaluent"
        label="Évaluations des N+1"
        valeur={String(s.managers.reduce((n, m) => n + m.reponses, 0))}
      />,
    );
  }
  return reperes;
}

function Chargement() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-16 rounded-bloc" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-bloc" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-bloc" />
    </div>
  );
}

function Synthese({ synthese: s }: { synthese: SyntheseDesEvaluations }) {
  const router = useRouter();
  const [direction, setDirection] = useState<string | null>(null);
  const [personnel, setPersonnel] = useState<PersonnelDeLaFiche | null>(null);
  const [vueDesCompetences, setVueDesCompetences] = useState<Vue>('graphique');
  const [vueDesNotes, setVueDesNotes] = useState<Vue>('graphique');
  const [vueDeLAvis, setVueDeLAvis] = useState<Vue>('graphique');

  const fiches = filtrer(s.fiches, { direction, personnel });
  // Un graphique qui compare les directions les montre toutes ; celui qui
  // compare les cadres et les non-cadres, les deux.
  const toutesLesDirections = filtrer(s.fiches, { direction: null, personnel });
  const toutLePersonnel = filtrer(s.fiches, { direction, personnel: null });
  const chiffres = chiffresDe(fiches);
  const generales = lignesDesCompetences(fiches, false);
  const manageriales = lignesDesCompetences(fiches, true);
  const managers =
    s.managers?.filter(
      (m) => direction === null || (m.direction ?? 'Sans direction') === direction,
    ) ?? null;

  return (
    <>
      <Filtres
        directions={directionsDes(s.fiches)}
        direction={direction}
        onDirection={setDirection}
        personnel={personnel}
        onPersonnel={setPersonnel}
        fiches={fiches.length}
      />

      {s.fiches.length === 0 || fiches.length === 0 ? (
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
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tuile
              label="Note obtenue moyenne"
              valeur={chiffres.note !== null ? chiffre(chiffres.note) : null}
              unite="/ 100"
              detail={`Évaluation du N+1, ${pluriel(chiffres.fiches, 'fiche')}`}
            />
            <Tuile
              label="Auto-évaluation moyenne"
              valeur={chiffres.auto !== null ? chiffre(chiffres.auto) : null}
              unite="/ 100"
              detail="La même note, sur l’auto-évaluation"
            />
            <Tuile
              label="Écart moyen"
              valeur={chiffres.ecart !== null ? ecartEnChiffres(chiffres.ecart) : null}
              unite="points"
              detail={
                chiffres.ecart === null
                  ? undefined
                  : Math.abs(chiffres.ecart) <= ECART_PROCHE
                    ? 'Les agents et leur N+1 s’accordent'
                    : chiffres.ecart > 0
                      ? 'Les agents se notent plus haut que leur N+1'
                      : 'Les agents se notent plus bas que leur N+1'
              }
            />
            <Tuile
              label="Objectifs atteints"
              valeur={
                chiffres.objectifs.sur > 0
                  ? String(Math.round((chiffres.objectifs.atteints / chiffres.objectifs.sur) * 100))
                  : null
              }
              unite="%"
              detail={
                chiffres.objectifs.sur > 0
                  ? `${chiffres.objectifs.atteints} sur ${pluriel(chiffres.objectifs.sur, 'fiche')} avec objectifs`
                  : 'Aucune fiche avec objectifs'
              }
            />
          </div>

          <Section
            id="competences"
            titre="Évaluation des compétences et des performances"
            droite={
              <ChoixAccoles
                libelle="Vue des compétences"
                valeur={vueDesCompetences}
                choix={VUES}
                onChoisir={setVueDesCompetences}
              />
            }
          >
            <CarteDuGraphe
              titre="Compétences techniques et soft skills"
              aCote={vueDesCompetences === 'graphique' ? <LegendeDesNiveaux /> : null}
            >
              {vueDesCompetences === 'graphique' ? (
                <GrapheDesNiveaux
                  lignes={generales}
                  avecAuto
                  libelleDeLaMoyenne="N+1"
                  compte={(n) => pluriel(n, 'fiche')}
                />
              ) : (
                <TableauDesNiveaux lignes={generales} avecAuto libelleDeLaMoyenne="N+1" />
              )}
            </CarteDuGraphe>
            {manageriales.length > 0 ? (
              <CarteDuGraphe
                titre="Capacités managériales"
                precision={pluriel(
                  fiches.filter((f) => f.encadre).length,
                  'agent qui encadre',
                  'agents qui encadrent',
                )}
              >
                {vueDesCompetences === 'graphique' ? (
                  <GrapheDesNiveaux
                    lignes={manageriales}
                    avecAuto
                    libelleDeLaMoyenne="N+1"
                    compte={(n) => pluriel(n, 'fiche')}
                  />
                ) : (
                  <TableauDesNiveaux lignes={manageriales} avecAuto libelleDeLaMoyenne="N+1" />
                )}
              </CarteDuGraphe>
            ) : null}
          </Section>

          <Section
            id="ecarts"
            titre="Auto-évaluation et évaluation du N+1"
            droite={
              <ChoixAccoles
                libelle="Vue des notes"
                valeur={vueDesNotes}
                choix={VUES}
                onChoisir={setVueDesNotes}
              />
            }
          >
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              <CarteDuGraphe titre="La note obtenue, fiche par fiche">
                {vueDesNotes === 'graphique' ? (
                  <NuageDesNotes fiches={fiches} onOuvrir={(id) => router.push(ficheDeLaDCH(id))} />
                ) : (
                  <TableauDesNotes fiches={fiches} />
                )}
              </CarteDuGraphe>
              <EcartsParPartie fiches={fiches} />
            </div>
          </Section>
        </>
      )}

      <Section
        id="avis"
        titre="L’avis des agents sur leur N+1"
        droite={
          managers && managers.length > 0 ? (
            <ChoixAccoles
              libelle="Vue de l’avis des agents"
              valeur={vueDeLAvis}
              choix={VUES}
              onChoisir={setVueDeLAvis}
            />
          ) : undefined
        }
      >
        <AvisDesAgents
          managers={managers}
          evaluation={s.evaluationDesN1}
          fiches={s.fiches}
          vue={vueDeLAvis}
        />
      </Section>

      {fiches.length > 0 ? (
        <>
          <Section id="personnel" titre="Cadres et non-cadres" droite={<LegendeDesNiveaux />}>
            <div className="grid gap-4 md:grid-cols-2">
              {groupesDuPersonnel(toutLePersonnel).map((g) => (
                <CarteDuGroupe key={g.cle} groupe={g} />
              ))}
            </div>
          </Section>

          <Section id="directions" titre="Par direction" droite={<LegendeDesNiveaux />}>
            <Card className="px-4 py-4 sm:px-5">
              <CarteDeChaleur fiches={toutesLesDirections} lignes={LIGNES_DE_LA_CARTE} />
            </Card>
          </Section>

          <div className="mt-5 grid gap-x-4 gap-y-9 lg:grid-cols-2">
            <ListeDAgents
              id="a-valoriser"
              titre="À valoriser"
              icone="workspace_premium"
              critere="Note obtenue de 87,5 et plus"
              fiches={aValoriser(fiches)}
              vide="Aucune note obtenue de 87,5 ou plus"
              detail={(f) => {
                const n = excellentes(f);
                return n > 0 ? (
                  <Badge tone="bleu" size="sm">
                    {n === 1 ? 'Une compétence excellente' : `${n} compétences excellentes`}
                  </Badge>
                ) : null;
              }}
            />
            <ListeDAgents
              id="a-accompagner"
              titre="À accompagner"
              icone="flag"
              critere="Note sous 62,5, objectifs non atteints ou compétence non acceptable"
              fiches={aAccompagner(fiches)}
              vide="Aucun agent à accompagner"
              detail={(f) => {
                const competences = aTravailler(f);
                return (
                  <>
                    <span className="flex flex-wrap gap-1.5">
                      {raisonsDAccompagner(f).map((r) => (
                        <Badge key={r} tone="orange" size="sm">
                          {r}
                        </Badge>
                      ))}
                    </span>
                    {competences.length > 0 ? (
                      <span className="mt-1.5 block text-[12px] leading-snug text-ink-muted">
                        À travailler : {competences.slice(0, 3).join(', ')}
                        {competences.length > 3 ? `, et ${competences.length - 3} de plus` : ''}
                      </span>
                    ) : null}
                  </>
                );
              }}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

/** La ligne des filtres, au-dessus des graphiques : la direction, le personnel. */
function Filtres({
  directions,
  direction,
  onDirection,
  personnel,
  onPersonnel,
  fiches,
}: {
  directions: { abrege: string; nom: string | null }[];
  direction: string | null;
  onDirection: (d: string | null) => void;
  personnel: PersonnelDeLaFiche | null;
  onPersonnel: (p: PersonnelDeLaFiche | null) => void;
  fiches: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-bloc border border-card-line bg-surface px-4 py-3 shadow-xs sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5 max-sm:w-full">
        <span className="shrink-0 text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          Direction
        </span>
        <div className="min-w-0 flex-1 sm:w-60 sm:flex-none">
          <Select
            aria-label="Direction"
            value={direction ?? ''}
            onChange={(e) => onDirection(e.target.value || null)}
          >
            <option value="">Toutes les directions</option>
            {directions.map((d) => (
              <option key={d.abrege} value={d.abrege} label={d.abrege}>
                {d.nom && d.nom !== d.abrege ? `${d.abrege} · ${d.nom}` : d.abrege}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="shrink-0 text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          Personnel
        </span>
        <ChoixAccoles
          libelle="Personnel"
          valeur={personnel ?? 'tous'}
          choix={PERSONNELS}
          onChoisir={(p) => onPersonnel(p === 'tous' ? null : p)}
        />
      </div>
      <span className="text-[12.5px] text-ink-muted sm:ml-auto">{pluriel(fiches, 'fiche')}</span>
    </div>
  );
}

function Section({
  id,
  titre,
  droite,
  children,
}: {
  id: string;
  titre: string;
  droite?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-5 flex flex-col gap-4">
      <TitreDeSection id={id} droite={droite}>
        {titre}
      </TitreDeSection>
      {children}
    </section>
  );
}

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

/** L'écart entre l'agent et le N+1, part par part, puis combien se notent plus haut ou plus bas. */
function EcartsParPartie({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const parts = partsDe(fiches);
  const lignes: { cle: string; libelle: string; notes: NotesComparees; forte?: boolean }[] = [
    {
      cle: 'note',
      libelle: 'Note obtenue',
      notes: {
        agent: moyenne(fiches.map((f) => f.note.agent)),
        n1: moyenne(fiches.map((f) => f.note.n1)),
      },
      forte: true,
    },
    { cle: 'objectifs', libelle: LIBELLES_DES_PARTS.objectifs, notes: parts.objectifs },
    { cle: 'competences', libelle: LIBELLES_DES_PARTS.competences, notes: parts.competences },
    { cle: 'manageriales', libelle: LIBELLES_DES_PARTS.manageriales, notes: parts.manageriales },
  ].filter((l) => l.notes.agent !== null || l.notes.n1 !== null);
  const sens = sensDesEcarts(fiches);
  return (
    <CarteDuGraphe titre="Écart par partie de la note" aCote={<LegendeDesHalteres />}>
      <ul className="flex flex-col gap-4">
        {lignes.map((l) => (
          <li key={l.cle} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className={classeDuLibelle(l.forte)}>{l.libelle}</span>
              <NotesEnLettres notes={l.notes} />
            </div>
            <Haltere agent={l.notes.agent} n1={l.notes.n1} />
          </li>
        ))}
      </ul>
      <AxeDesHalteres />
      <dl className="grid grid-cols-3 gap-x-3 border-t border-line-soft pt-4">
        <Compte
          valeur={sens.plus_haut}
          libelle="Se notent plus haut"
          detail={`De plus de ${ECART_PROCHE} points`}
        />
        <Compte
          valeur={sens.proche}
          libelle="S’accordent"
          detail={`À ${ECART_PROCHE} points près`}
        />
        <Compte
          valeur={sens.plus_bas}
          libelle="Se notent plus bas"
          detail={`De plus de ${ECART_PROCHE} points`}
        />
      </dl>
    </CarteDuGraphe>
  );
}

const classeDuLibelle = (forte?: boolean) =>
  forte ? 'text-[13px] font-bold text-ink-strong' : 'text-[13px] font-semibold text-ink';

/** Les deux notes d'une part, l'auto-évaluation puis le N+1 en gras, et leur écart. */
function NotesEnLettres({ notes }: { notes: NotesComparees }) {
  const ecart = ecartEntre(notes.agent, notes.n1);
  return (
    <span className="text-[12.5px] whitespace-nowrap text-ink-muted tabular-nums">
      Auto {notes.agent !== null ? chiffre(notes.agent) : 'aucune'}
      {' · '}N+1{' '}
      <span className="font-bold text-ink-strong">
        {notes.n1 !== null ? chiffre(notes.n1) : 'aucune'}
      </span>
      {ecart !== null ? (
        <>
          {' · '}
          <Ecart valeur={ecart} className="text-ink" />
        </>
      ) : null}
    </span>
  );
}

/**
 * Un nombre de fiches : son libellé, le nombre, sa précision. Les trois
 * lignes s'alignent d'une colonne à l'autre, même quand un libellé passe
 * à la ligne.
 */
function Compte({ valeur, libelle, detail }: { valeur: number; libelle: string; detail: string }) {
  return (
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1.5">
      <dt className="self-end text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
        {libelle}
      </dt>
      <dd className="font-titre text-[26px] leading-none text-ink-strong">{valeur}</dd>
      <dd className="text-[11.5px] leading-snug text-ink-muted">{detail}</dd>
    </div>
  );
}

/** Les cadres ou les non-cadres : leurs notes, la répartition de leurs notes, leurs parts. */
function CarteDuGroupe({ groupe: g }: { groupe: Groupe }) {
  const c = g.chiffres;
  return (
    <Card className="flex flex-col gap-5 px-5 py-5 sm:px-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-bold text-ink-strong">{g.libelle}</h3>
        <span className="text-[12.5px] text-ink-muted">{pluriel(c.fiches, 'fiche')}</span>
      </div>
      {c.fiches === 0 ? (
        <p className="text-[13px] text-ink-muted">Aucune fiche transmise</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-x-3">
            <ChiffreDuGroupe
              label="Note obtenue"
              valeur={c.note !== null ? chiffre(c.note) : null}
            />
            <ChiffreDuGroupe
              label="Auto-évaluation"
              valeur={c.auto !== null ? chiffre(c.auto) : null}
            />
            <ChiffreDuGroupe
              label="Écart"
              valeur={c.ecart !== null ? ecartEnChiffres(c.ecart) : null}
            />
          </dl>
          <div>
            <p className="mb-2 text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
              Notes obtenues, par niveau
            </p>
            <BarreDeRepartition comptes={g.niveaux} />
          </div>
          <ul className="flex flex-col gap-3.5">
            {(['objectifs', 'competences', 'manageriales'] as const)
              .filter((p) => g.parts[p].n1 !== null || g.parts[p].agent !== null)
              .map((p) => (
                <li key={p} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[12.5px] font-semibold text-ink">
                      {LIBELLES_DES_PARTS[p]}
                    </span>
                    <NotesEnLettres notes={g.parts[p]} />
                  </div>
                  <Haltere agent={g.parts[p].agent} n1={g.parts[p].n1} />
                </li>
              ))}
          </ul>
          <AxeDesHalteres />
          <LegendeDesHalteres />
        </>
      )}
    </Card>
  );
}

/** Un grand nombre d'un groupe ; les nombres s'alignent même quand un libellé passe à la ligne. */
function ChiffreDuGroupe({ label, valeur }: { label: string; valeur: string | null }) {
  return (
    <div className="row-span-2 grid min-w-0 grid-rows-subgrid gap-y-1.5">
      <dt className="self-end text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
        {label}
      </dt>
      <dd
        className={
          valeur === null
            ? 'font-titre text-[26px] leading-none text-ink-muted/45'
            : 'font-titre text-[26px] leading-none text-ink-strong'
        }
      >
        {valeur ?? 'Aucune'}
      </dd>
    </div>
  );
}

/**
 * L'avis des agents sur leur N+1 : les sept compétences, tous N+1 réunis,
 * puis chaque N+1, avec la note de ses capacités managériales sur sa
 * propre fiche, s'il y a lieu. Rien avant la fermeture de l'évaluation.
 */
function AvisDesAgents({
  managers,
  evaluation,
  fiches,
  vue,
}: {
  managers: ManagerPercu[] | null;
  evaluation: EvaluationDesN1;
  fiches: readonly FicheDeLaSynthese[];
  vue: Vue;
}) {
  if (managers === null) {
    const p = evaluation.periode;
    return (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Icon name="lock" size={22} />}
          title={
            evaluation.etat === 'non_ouverte'
              ? 'L’évaluation des N+1 n’est pas encore ouverte'
              : 'L’avis des agents s’affichera à la fermeture de l’évaluation des N+1'
          }
          description={
            evaluation.etat === 'ouverte' && p
              ? `Fermeture le ${momentEnLettres(p.fermeture)}`
              : evaluation.etat === 'programmee' && p
                ? `Ouverture le ${momentEnLettres(p.ouverture)}`
                : undefined
          }
        />
      </Card>
    );
  }
  if (managers.length === 0) {
    return (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Icon name="groups" size={22} />}
          title="Aucune évaluation reçue sur les N+1"
        />
      </Card>
    );
  }
  const lignes = lignesDeLAvisDesAgents(managers);
  const agents = managers.reduce((n, m) => n + m.reponses, 0);
  return (
    <>
      <CarteDuGraphe
        titre="Les sept compétences, tous N+1 réunis"
        precision={pluriel(agents, 'agent')}
        aCote={vue === 'graphique' ? <LegendeDesNiveaux /> : null}
      >
        {vue === 'graphique' ? (
          <GrapheDesNiveaux
            lignes={lignes}
            avecAuto={false}
            libelleDeLaMoyenne="Moyenne"
            compte={(n) => pluriel(n, 'agent')}
          />
        ) : (
          <TableauDesNiveaux lignes={lignes} avecAuto={false} libelleDeLaMoyenne="Moyenne" />
        )}
      </CarteDuGraphe>
      <CarteDuGraphe titre="Chaque N+1" precision={pluriel(managers.length, 'N+1', 'N+1')}>
        <ListeDesN1 managers={managers} fiches={fiches} vue={vue} />
      </CarteDuGraphe>
    </>
  );
}

/** Chaque N+1 évalué : ses niveaux en une barre, leur moyenne, et sa note managériale. */
function ListeDesN1({
  managers,
  fiches,
  vue,
}: {
  managers: readonly ManagerPercu[];
  fiches: readonly FicheDeLaSynthese[];
  vue: Vue;
}) {
  const { cadre, bulle, montrer, cacher } = useBulle();
  const lignes = managers
    .map((m) => {
      const comptes = comptesDuN1(m);
      const fiche = fiches.find((f) => f.employeeId === m.employeeId) ?? null;
      return {
        m,
        comptes,
        avis: moyenneDesComptes(comptes),
        fiche,
        managerial: fiche?.parts.manageriales?.n1 ?? null,
      };
    })
    .sort((a, b) => (b.avis ?? 0) - (a.avis ?? 0));
  const nom = (l: (typeof lignes)[number]) =>
    l.fiche ? (
      <Link
        href={ficheDeLaDCH(l.m.employeeId)}
        className="font-semibold text-ink-strong hover:text-primary"
      >
        {l.m.prenom} {l.m.nom}
      </Link>
    ) : (
      <span className="font-semibold text-ink-strong">
        {l.m.prenom} {l.m.nom}
      </span>
    );
  if (vue === 'tableau') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
              <th className="py-2 pr-3">N+1</th>
              <th className="py-2 pr-3">Direction</th>
              <th className="py-2 pr-3 text-right">Agents</th>
              {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
                <th key={n} className="py-2 pr-3 text-right max-md:hidden">
                  {NIVEAUX_DE_COMPETENCE[n]}
                </th>
              ))}
              <th className="py-2 pr-3 text-right">Moyenne</th>
              <th className="py-2 text-right">Sur sa fiche</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.m.employeeId} className="border-t border-line-soft">
                <td className="py-2.5 pr-3">{nom(l)}</td>
                <td className="py-2.5 pr-3">{l.m.direction ?? ''}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{l.m.reponses}</td>
                {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
                  <td key={n} className="py-2.5 pr-3 text-right tabular-nums max-md:hidden">
                    {l.comptes[n]}
                  </td>
                ))}
                <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                  {l.avis !== null ? chiffre(l.avis) : null}
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {l.managerial !== null ? chiffre(l.managerial) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div ref={cadre} className="@container relative">
      <div className="hidden grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4.5rem_6rem] items-end gap-x-4 pb-1.5 @[46rem]:grid">
        <span className="text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          N+1
        </span>
        <span />
        <span className="text-right text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
          Moyenne
        </span>
        <span
          className="text-right text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase"
          title="La note de ses capacités managériales, sur sa propre fiche"
        >
          Sur sa fiche
        </span>
      </div>
      <ol>
        {lignes.map((l) => {
          const contenu = (
            <>
              <p className="font-bold text-ink-strong">
                {l.m.prenom} {l.m.nom}
              </p>
              <p className="text-ink-muted">
                {pluriel(l.m.reponses, 'agent')} ·{' '}
                {pluriel(l.m.reponses * 7, 'niveau donné', 'niveaux donnés')}
              </p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {[...ORDRE_DES_NIVEAUX].reverse().map((n) => (
                  <li key={n} className="flex justify-between gap-4">
                    <span>{NIVEAUX_DE_COMPETENCE[n]}</span>
                    <span className="font-semibold tabular-nums">{l.comptes[n]}</span>
                  </li>
                ))}
              </ul>
            </>
          );
          return (
            <li
              key={l.m.employeeId}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-soft py-3 first:border-t-0 @[46rem]:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4.5rem_6rem]"
            >
              <div className="col-start-1 row-start-1 min-w-0">
                <p className="text-[13px] leading-snug">{nom(l)}</p>
                <p className="text-[12px] text-ink-muted">
                  {l.m.direction ? `${l.m.direction} · ` : ''}
                  {pluriel(l.m.reponses, 'agent')}
                </p>
              </div>
              <div
                tabIndex={0}
                role="img"
                aria-label={`${l.m.prenom} ${l.m.nom} : ${[...ORDRE_DES_NIVEAUX]
                  .reverse()
                  .map((n) => `${NIVEAUX_DE_COMPETENCE[n]} ${l.comptes[n]}`)
                  .join(', ')}`}
                onMouseEnter={(e) => montrer(e.currentTarget, contenu)}
                onMouseLeave={cacher}
                onFocus={(e) => montrer(e.currentTarget, contenu)}
                onBlur={cacher}
                className="relative col-span-2 row-start-2 mt-2 rounded-[4px] py-1 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none @[46rem]:col-span-1 @[46rem]:col-start-2 @[46rem]:row-start-1 @[46rem]:mt-0"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line"
                />
                <BarreDesNiveaux comptes={l.comptes} />
              </div>
              <span className="col-start-2 row-start-1 text-right text-[13.5px] font-bold text-ink-strong tabular-nums @[46rem]:col-start-3">
                {l.avis !== null ? chiffre(l.avis) : null}
              </span>
              <span className="hidden text-right text-[13px] text-ink-muted tabular-nums @[46rem]:col-start-4 @[46rem]:row-start-1 @[46rem]:block">
                {l.managerial !== null ? chiffre(l.managerial) : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <Bulle etat={bulle} />
    </div>
  );
}

/** Une liste d'agents : à valoriser, ou à accompagner ; six d'abord, puis les autres à la demande. */
function ListeDAgents({
  id,
  titre,
  icone,
  critere,
  fiches,
  vide,
  detail,
}: {
  id: string;
  titre: string;
  icone: IconName;
  critere: string;
  fiches: readonly FicheDeLaSynthese[];
  vide: string;
  detail: (f: FicheDeLaSynthese) => React.ReactNode;
}) {
  const [tout, setTout] = useState(false);
  const visibles = tout ? fiches : fiches.slice(0, 6);
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <TitreDeSection id={id} nombre={fiches.length}>
        {titre}
      </TitreDeSection>
      <Card className="flex flex-col">
        <p className="flex items-center gap-2 border-b border-line-soft px-5 py-3 text-[12.5px] text-ink-muted">
          <Icon name={icone} size={18} className="shrink-0 text-primary" />
          {critere}
        </p>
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
                  <Link
                    href={ficheDeLaDCH(f.employeeId)}
                    className="text-[13.5px] font-semibold text-ink-strong hover:text-primary"
                  >
                    {f.prenom} {f.nom}
                  </Link>
                  <p className="text-[12px] leading-snug text-ink-muted">
                    {f.poste ? `${f.poste} · ` : ''}
                    {directionDe(f)}
                  </p>
                  <div className="mt-1.5 empty:hidden">{detail(f)}</div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block font-titre text-[24px] leading-none text-ink-strong">
                    {f.note.n1 !== null ? chiffre(f.note.n1) : null}
                  </span>
                  <span className="mt-1 block text-[11.5px] text-ink-muted tabular-nums">
                    Auto {f.note.agent !== null ? chiffre(f.note.agent) : 'aucune'}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
        {fiches.length > 6 ? (
          <button
            type="button"
            onClick={() => setTout((t) => !t)}
            className="border-t border-line-soft px-5 py-3 text-left text-[12.5px] font-bold text-primary hover:bg-hover focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
          >
            {tout ? 'Afficher moins' : `Afficher les ${fiches.length - 6} autres`}
          </button>
        ) : null}
      </Card>
    </section>
  );
}
