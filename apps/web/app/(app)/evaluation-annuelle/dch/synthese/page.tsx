'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  momentEnLettres,
  moyenneDesComptes,
  PERSONNELS_DE_LA_FICHE,
  TITRE_DE_LA_FICHE,
  type EvaluationDesN1,
  type FicheDeLaSynthese,
  type ManagerPercu,
  type PersonnelDeLaFiche,
  type SyntheseDesEvaluations,
} from '@teranga/contracts';
import { Badge, Card, EmptyState, Select, Skeleton } from '@teranga/ui';
import { BandeauDePage } from '../../../../../components/campagne/charte';
import { RetourALAccueil } from '../../../../../components/campagne/fiche';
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
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH, SUIVI_DE_LA_DCH } from '../../../../../lib/campagne';
import { useMe } from '../../../../../lib/hooks';
import {
  aAccompagner,
  aValoriser,
  chiffre,
  chiffresDe,
  comptesDuN1,
  directionDe,
  directionsDes,
  ECART_PROCHE,
  excellentes,
  filtrer,
  groupesDesDirections,
  groupesDuPersonnel,
  lignesDeLAvisDesAgents,
  lignesDesCompetences,
  partiesComparees,
  raisonsDAccompagner,
  sensDesEcarts,
  totalDes,
  type Groupe,
  type LigneDeNiveaux,
} from '../../../../../lib/synthese';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0332, simplifiée par l'ADR-0334), pour
   la personne qui dirige la DCH, ouverte depuis « Synthèse des
   évaluations » sur le suivi.

   Cinq onglets, un sujet chacun : la vue d'ensemble, les compétences,
   l'auto-évaluation face au N+1, l'avis des agents sur leur N+1, puis les
   agents à valoriser et à accompagner. Les filtres, la direction et le
   personnel, valent pour tous les onglets. L'onglet et les filtres restent
   dans l'adresse : le retour depuis une fiche les retrouve.
   ──────────────────────────────────────────────────────────────── */

const ONGLETS = [
  { cle: 'ensemble', label: 'Vue d’ensemble' },
  { cle: 'competences', label: 'Compétences' },
  { cle: 'auto-evaluation', label: 'Auto-évaluation' },
  { cle: 'n1', label: 'N+1' },
  { cle: 'agents', label: 'Agents' },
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
  const managers =
    s.managers?.filter(
      (m) => direction === null || (m.direction ?? 'Sans direction') === direction,
    ) ?? null;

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
        <div className="flex flex-wrap items-center gap-2.5 max-sm:w-full">
          <div className="min-w-0 max-sm:basis-full sm:w-56">
            <Select
              aria-label="Direction"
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
          {onglet !== 'n1' ? (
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
        {onglet === 'n1' ? (
          <OngletDesN1
            managers={managers}
            evaluation={s.evaluationDesN1}
            fiches={s.fiches}
            personnel={personnel}
          />
        ) : fiches.length === 0 ? (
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
        ) : onglet === 'ensemble' ? (
          <VueDEnsemble
            toutes={s.fiches}
            fiches={fiches}
            direction={direction}
            personnel={personnel}
          />
        ) : onglet === 'competences' ? (
          <OngletDesCompetences fiches={fiches} />
        ) : onglet === 'auto-evaluation' ? (
          <OngletDeLAutoEvaluation fiches={fiches} />
        ) : (
          <OngletDesAgents fiches={fiches} />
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
          label="Note obtenue"
          valeur={c.note !== null ? chiffre(c.note) : null}
          unite="/ 100"
          detail={`Moyenne sur ${pluriel(c.fiches, 'fiche')}`}
        />
        <Tuile
          label="Objectifs atteints"
          valeur={
            c.objectifs.sur > 0
              ? String(Math.round((c.objectifs.atteints / c.objectifs.sur) * 100))
              : null
          }
          unite="%"
          detail={
            c.objectifs.sur > 0
              ? `${pluriel(c.objectifs.atteints, 'fiche')} sur ${c.objectifs.sur}`
              : 'Aucune fiche avec objectifs'
          }
        />
        <Tuile
          label="À valoriser"
          valeur={String(valoriser)}
          unite={valoriser > 1 ? 'agents' : 'agent'}
          detail="Note de 87,5 et plus"
        />
        <Tuile
          label="À accompagner"
          valeur={String(accompagner)}
          unite={accompagner > 1 ? 'agents' : 'agent'}
          detail="Note sous 62,5 ou points à travailler"
        />
      </div>
      <CarteDuGraphe titre="Note obtenue par direction">
        <GrapheEnBarres
          colonnes={{ libelle: 'Direction', valeur: 'Note' }}
          lignes={directions.map((g) =>
            ligneDuGroupe(g, direction !== null && g.cle !== direction),
          )}
        />
      </CarteDuGraphe>
      <CarteDuGraphe titre="Cadres et non-cadres">
        <GrapheEnBarres
          colonnes={{ libelle: 'Personnel', valeur: 'Note' }}
          lignes={personnels.map((g) =>
            ligneDuGroupe(g, personnel !== null && g.cle !== personnel),
          )}
        />
      </CarteDuGraphe>
    </>
  );
}

/** Une direction ou une catégorie de personnel : sa note obtenue moyenne, en barre. */
function ligneDuGroupe(g: Groupe, attenuee: boolean): LigneDuGraphe {
  const note = g.chiffres.note !== null ? chiffre(g.chiffres.note) : null;
  const fiches = g.chiffres.fiches > 0 ? pluriel(g.chiffres.fiches, 'fiche') : 'Aucune fiche';
  const nom = g.nom && g.nom !== g.libelle ? g.nom : null;
  return {
    cle: g.cle,
    libelle: g.libelle,
    precision: fiches,
    barre: <BarreDeNote valeur={g.chiffres.note} attenuee={attenuee} />,
    valeur: note,
    resume: `${nom ?? g.libelle} : note obtenue moyenne ${note ?? 'aucune'}, ${fiches}`,
    bulle: nom ? (
      <>
        <p className="font-bold text-ink-strong">{nom}</p>
        <p className="mt-1 text-ink-muted">
          Note obtenue moyenne{' '}
          <span className="font-semibold text-ink tabular-nums">{note ?? 'aucune'}</span>
        </p>
        <p className="text-ink-muted">{fiches}</p>
      </>
    ) : undefined,
    attenuee,
  };
}

// ──────────────────────────────────────────────── compétences

function OngletDesCompetences({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const generales = lignesDesCompetences(fiches, false);
  const manageriales = lignesDesCompetences(fiches, true);
  const encadrent = fiches.filter((f) => f.encadre).length;
  return (
    <>
      <CarteDuGraphe
        titre="Compétences techniques et soft skills"
        precision={`Niveaux donnés par les N+1, ${pluriel(fiches.length, 'fiche')}`}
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
          precision={pluriel(encadrent, 'agent qui encadre', 'agents qui encadrent')}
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
 * de note ; le détail des niveaux dans l'infobulle.
 */
function ligneDeNiveaux(
  l: LigneDeNiveaux,
  unite: string,
  forme: 'repartition' | 'note',
): LigneDuGraphe {
  const moyenne = l.moyenne !== null ? chiffre(l.moyenne) : null;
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

function OngletDeLAutoEvaluation({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  const sens = sensDesEcarts(fiches);
  return (
    <>
      <CarteDuGraphe titre="Les agents face à leur N+1" precision={pluriel(fiches.length, 'fiche')}>
        <dl className="grid grid-cols-3 gap-x-3">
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
      <CarteDuGraphe titre="En moyenne, sur 100" aCote={<LegendeAutoEtN1 />}>
        <BarresComparees parties={partiesComparees(fiches)} />
        <p className="border-t border-line-soft pt-3 text-[12px] leading-snug text-ink-muted">
          L’écart se compte en points : la note de l’auto-évaluation moins celle du N+1.
        </p>
      </CarteDuGraphe>
    </>
  );
}

/**
 * Un nombre d'agents : son libellé, le nombre, sa précision. Les trois
 * lignes s'alignent d'une colonne à l'autre, même quand un libellé passe
 * à la ligne.
 */
function Compte({ valeur, libelle, detail }: { valeur: number; libelle: string; detail: string }) {
  return (
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1.5">
      <dt className="self-end text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
        {libelle}
      </dt>
      <dd className="font-titre text-[30px] leading-none text-ink-strong">{valeur}</dd>
      <dd className="text-[11.5px] leading-snug text-ink-muted">{detail}</dd>
    </div>
  );
}

// ──────────────────────────────────────────────── N+1

/**
 * L'avis des agents sur leur N+1 : chaque N+1, puis les sept compétences
 * sur l'ensemble des N+1. Rien avant la fermeture de l'évaluation des N+1.
 */
function OngletDesN1({
  managers,
  evaluation,
  fiches,
  personnel,
}: {
  managers: ManagerPercu[] | null;
  evaluation: EvaluationDesN1;
  fiches: readonly FicheDeLaSynthese[];
  personnel: PersonnelDeLaFiche | null;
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
  const reponses = managers.reduce((n, m) => n + m.reponses, 0);
  const transmises = new Set(fiches.map((f) => f.employeeId));
  const lignes = managers
    .map((m) => {
      const comptes = comptesDuN1(m);
      return { m, comptes, avis: moyenneDesComptes(comptes) };
    })
    .sort((a, b) => (b.avis ?? 0) - (a.avis ?? 0));
  return (
    <>
      {personnel !== null ? (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-muted">
          <Icon name="lock" size={16} className="shrink-0" />
          Avis anonyme : le filtre du personnel ne s’y applique pas.
        </p>
      ) : null}
      <CarteDuGraphe
        titre="L’avis des agents sur chaque N+1"
        precision={pluriel(reponses, 'réponse')}
      >
        <GrapheEnBarres
          colonnes={{ libelle: 'N+1', valeur: 'Moyenne' }}
          lignes={lignes.map(({ m, comptes, avis }) => {
            const moyenne = avis !== null ? chiffre(avis) : null;
            return {
              cle: m.employeeId,
              libelle: transmises.has(m.employeeId) ? (
                <Link href={ficheDeLaDCH(m.employeeId)} className="hover:text-primary">
                  {m.prenom} {m.nom}
                </Link>
              ) : (
                `${m.prenom} ${m.nom}`
              ),
              precision: `${m.direction ? `${m.direction} · ` : ''}${pluriel(m.reponses, 'réponse')}`,
              barre: <BarreDeNote valeur={avis} />,
              valeur: moyenne,
              resume: `${m.prenom} ${m.nom} : moyenne ${moyenne ?? 'aucune'}, ${comptesEnPhrase(comptes)}`,
              bulle: (
                <>
                  <p className="font-bold text-ink-strong">
                    {m.prenom} {m.nom}
                  </p>
                  <p className="text-ink-muted">
                    {pluriel(m.reponses, 'réponse')} sur les sept compétences
                  </p>
                  <ComptesEnLignes comptes={comptes} />
                </>
              ),
            };
          })}
        />
      </CarteDuGraphe>
      <CarteDuGraphe
        titre="Les sept compétences, sur l’ensemble des N+1"
        precision={pluriel(reponses, 'réponse')}
      >
        <GrapheEnBarres
          colonnes={{ libelle: 'Compétence', valeur: 'Moyenne' }}
          lignes={lignesDeLAvisDesAgents(managers).map((l) => ligneDeNiveaux(l, 'réponse', 'note'))}
        />
      </CarteDuGraphe>
    </>
  );
}

// ──────────────────────────────────────────────── agents

function OngletDesAgents({ fiches }: { fiches: readonly FicheDeLaSynthese[] }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ListeDAgents
        titre="À valoriser"
        icone="workspace_premium"
        critere="Note obtenue de 87,5 et plus"
        fiches={aValoriser(fiches)}
        vide="Aucune note obtenue de 87,5 ou plus"
        detail={(f) => {
          const n = excellentes(f);
          return n === 0
            ? null
            : n === 1
              ? 'Une compétence excellente'
              : `${n} compétences excellentes`;
        }}
      />
      <ListeDAgents
        titre="À accompagner"
        icone="flag"
        critere="Note sous 62,5, objectifs non atteints ou compétence non acceptable"
        fiches={aAccompagner(fiches)}
        vide="Aucun agent à accompagner"
        detail={(f) => (
          <span className="flex flex-wrap gap-1.5">
            {raisonsDAccompagner(f).map((r) => (
              <Badge key={r} tone="orange" size="sm">
                {r}
              </Badge>
            ))}
          </span>
        )}
      />
    </div>
  );
}

/** Une liste d'agents : à valoriser, ou à accompagner ; six d'abord, puis les autres à la demande. */
function ListeDAgents({
  titre,
  icone,
  critere,
  fiches,
  vide,
  detail,
}: {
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
                <div className="mt-1.5 text-[12px] leading-snug text-ink-muted empty:hidden">
                  {detail(f)}
                </div>
              </div>
              <span className="shrink-0 font-titre text-[24px] leading-none text-ink-strong">
                {f.note.n1 !== null ? chiffre(f.note.n1) : null}
              </span>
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
