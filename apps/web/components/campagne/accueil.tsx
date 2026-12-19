'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  dateEnLettres,
  LIBELLES_DU_PERSONNEL,
  periodeDEvaluationEnLettres,
  type AgentACommenter,
  type AgentAObjectifs,
  type AgentDeLEquipe,
  type CopieFinale,
  type ObjectifsDeLAccueil,
  type ObjectifsTransmis,
  type PeriodeDeLaCampagne,
} from '@teranga/contracts';
import { Card, cn, EmptyState, Skeleton } from '@teranga/ui';
import { BandeauDeLAgent, BandeauDeLaCampagne, TitreDeSection, TuileDePilotage } from './charte';
import { BoutonMAutoEvaluer, BoutonValiderMonEvaluation, jourCourt, statutDeLAgent } from './fiche';
import { TableauDesObjectifs } from './objectifs';
import { MesEvaluationsPassees } from './fiches-passees';
import { CarteDeLaPeriode } from './periode';
import { Icon } from '../icons';
import { Onglets } from '../onglets';
import { ApiError } from '../../lib/api';
import { memoireDeLaSession, retenirPourLaSession } from '../../lib/session';
import {
  ACCUEIL_DE_LA_CAMPAGNE,
  ADMINISTRATION_DE_LA_CAMPAGNE,
  ficheDuN2,
  objectifsDeLAgent,
  useAccueilDeLaCampagne,
} from '../../lib/campagne';
import { LectureImpossible } from './lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   L'accueil de la campagne d'évaluation annuelle (ADR-0211), à la charte
   de l'APIX (ADR-0227).

   En tête, le bandeau de la personne, sur le bleu de la charte : ses
   initiales, son nom et son poste ; à droite, le bouton « M’auto-évaluer »
   tant que l'auto-évaluation est ouverte (ADR-0214), « Continuer mon
   auto-évaluation » une fois commencée (ADR-0280), puis « Valider mon
   évaluation » quand le N+1 l'a transmise (ADR-0217). Un filet orange, bien
   droit, le ferme (ADR-0228) ; dessous, ses repères, comme sur la fiche de
   son dossier : direction, département, service, supérieur hiérarchique,
   statut (ADR-0224).
   Pour un compte d'administration, la tuile de l'administration juste
   dessous (ADR-0222) ; le suivi des évaluations, lui, s'ouvre depuis la
   barre du haut (ADR-0256).
   Puis des sections titrées en Anton : la période d'évaluation annuelle et
   ses deux temps, numérotés, chacun avec sa période, ce qu'il demande, et
   la coche bleue une fois fait (ADR-0220). Le DG, qui évalue sans être
   évalué, n'y voit que les deux temps et leurs dates (ADR-0439). Si la
   personne évalue des agents, « À évaluer », une carte par agent, comme
   celles des événements de la plateforme de l'APIX (ADR-0234), et à côté
   du titre des onglets qui disent où en est chaque agent, avec leur
   nombre (ADR-0388, ADR-0418) ;
   pour le N+2, à droite sur la même ligne, l'onglet « À valider » et son
   drapeau, ses fiches et ses copies finales (ADR-0418). Chaque
   carte ouvre la page de l'agent : son évaluation par le N+1 une fois
   l'auto-évaluation faite (ADR-0216), son en-tête et ses étapes seulement
   avant (ADR-0257). Ni point ni fiche sur ces cartes : l'onglet, ou le
   groupe sous « Tout », dit où en est l'agent (ADR-0250), et la carte, la
   date de l'auto-évaluation, à la place du statut (ADR-0257). Sans équipe à
   évaluer, le N+2 trouve « À valider » en section à part.
   Une fois la fixation des objectifs ouverte (ADR-0274), ses sections
   passent devant celles de l'évaluation : « Mes objectifs », ceux que le
   N+1 a transmis, en lecture ; puis, pour qui a une équipe dans
   l'organigramme, une carte par agent, qui ouvre la page où le N+1 fixe
   ses objectifs. Avant, rien ne les annonce.
   Les blocs montent l'un après l'autre à l'arrivée sur la page.

   Dans la plateforme complète, hors campagne, la même page est « Mon
   évaluation », avec le menu ; « Mon équipe › Évaluations » n'en garde que
   l'équipe : les objectifs à fixer, les agents à évaluer, les fiches à
   commenter (ADR-0315).
   ──────────────────────────────────────────────────────────────── */

export function AccueilDeLaCampagne({ vue = 'accueil' }: { vue?: 'accueil' | 'equipe' }) {
  const accueil = useAccueilDeLaCampagne();
  const v = accueil.data;

  if (accueil.error) {
    return (
      <LectureImpossible
        icone="rate_review"
        titre={
          accueil.error instanceof ApiError
            ? accueil.error.problem.title
            : 'Impossible d’afficher l’évaluation annuelle'
        }
        erreur={accueil.error}
        enCours={accueil.isFetching}
        onReessayer={() => void accueil.refetch()}
      />
    );
  }
  if (!v) return <Squelette />;

  if (vue === 'equipe') {
    const sections = [
      v.objectifs && v.objectifs.equipe.length > 0 ? (
        <ObjectifsDeLEquipe key="objectifs" objectifs={v.objectifs} />
      ) : null,
      <EvaluationsDeLEquipe
        key="equipe"
        equipe={v.equipe}
        aValider={v.aCommenter}
        copiesFinales={v.copiesFinales}
      />,
    ].filter((x) => x !== null);
    const vide =
      sections.length === 1 &&
      v.equipe.length === 0 &&
      v.aCommenter.length === 0 &&
      v.copiesFinales.length === 0;
    if (vide) {
      return (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="groups" size={22} />}
            title="Aucun agent à évaluer"
          />
        </Card>
      );
    }
    return (
      <div className="flex flex-col gap-8 sm:gap-10">
        {sections.map((section, rang) => (
          <Bloc key={section.key} rang={rang}>
            {section}
          </Bloc>
        ))}
      </div>
    );
  }

  if (!v.moi) {
    // Un compte sans dossier d'agent, l'administration : la campagne, ses
    // pages ; le suivi des évaluations s'ouvre depuis la barre (ADR-0256).
    if (v.administration || v.dch) {
      return (
        <div className="flex flex-col gap-8 sm:gap-10">
          <Bloc rang={0}>
            <BandeauDeLaCampagne titre={`Évaluation annuelle ${v.annee}`} periode={v.periode} />
          </Bloc>
          {v.administration ? (
            <Bloc rang={1}>
              <Administration periode={v.periode} />
            </Bloc>
          ) : null}
        </div>
      );
    }
    return (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Icon name="person" size={22} />}
          title="Aucun dossier d’agent n’est relié à ce compte"
        />
      </Card>
    );
  }
  const auto = v.moi.auto;
  const recue = v.monEvaluation;
  const transmise = auto?.etat === 'transmise';
  // Le bouton, tant que l'auto-évaluation est ouverte et pas encore transmise ;
  // puis, l'évaluation du N+1 arrivée, celui qui l'ouvre pour la valider, tant
  // que la campagne n'est pas terminée (ADR-0273). Rendue par une correction
  // des objectifs, elle se complète jusqu'à la fin de la campagne (ADR-0441).
  const aFaire =
    auto !== null &&
    !transmise &&
    (v.phase === 'auto_evaluation' || (auto.aCompleter && v.phase === 'evaluation'));
  const action = aFaire ? (
    <BoutonMAutoEvaluer commencee={auto.etat === 'en_cours'} aCompleter={auto.aCompleter} />
  ) : recue?.etat === 'a_valider' && v.phase !== 'terminee' ? (
    <BoutonValiderMonEvaluation />
  ) : null;
  const objectifs = v.objectifs;
  // Évaluer des agents, sans être évalué : le DG (ADR-0439).
  const evalueDesAgents =
    v.equipe.length > 0 || v.aCommenter.length > 0 || v.copiesFinales.length > 0;
  let rang = 0;
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <Bloc rang={rang++}>
        <BandeauDeLAgent agent={v.moi} action={action} />
      </Bloc>
      {v.administration ? (
        <Bloc rang={rang++}>
          <Administration periode={v.periode} />
        </Bloc>
      ) : null}
      {objectifs?.miens ? (
        <Bloc rang={rang++}>
          <MesObjectifs objectifs={objectifs} transmis={objectifs.miens.transmis} />
        </Bloc>
      ) : null}
      {objectifs && objectifs.equipe.length > 0 ? (
        <Bloc rang={rang++}>
          <ObjectifsDeLEquipe objectifs={objectifs} />
        </Bloc>
      ) : null}
      {auto || evalueDesAgents ? (
        <Bloc rang={rang++}>
          <CarteDeLaPeriode annee={v.annee} periode={v.periode} auto={auto} recue={recue} />
        </Bloc>
      ) : null}
      {v.mesFichesPassees.length > 0 ? (
        <Bloc rang={rang++}>
          <MesEvaluationsPassees fiches={v.mesFichesPassees} matricule={v.moi.matricule} />
        </Bloc>
      ) : null}
      {evalueDesAgents ? (
        <Bloc rang={rang++}>
          <EvaluationsDeLEquipe
            equipe={v.equipe}
            aValider={v.aCommenter}
            copiesFinales={v.copiesFinales}
          />
        </Bloc>
      ) : null}
    </div>
  );
}

/** Un bloc de l'accueil, qui monte à son tour : 60 ms après le précédent. */
function Bloc({ rang, children }: { rang: number; children: React.ReactNode }) {
  return (
    <div className="bloc-monte" style={{ '--retard': `${rang * 0.06}s` } as React.CSSProperties}>
      {children}
    </div>
  );
}

/**
 * La tuile de l'administration de la campagne, avec ses dates, pour un
 * compte d'administration (ADR-0222). Le suivi des évaluations, lui, n'a
 * plus de tuile : il s'ouvre depuis la barre du haut (ADR-0256).
 */
function Administration({ periode }: { periode: PeriodeDeLaCampagne | null }) {
  return (
    <nav aria-label="Pilotage de la campagne">
      <TuileDePilotage
        href={ADMINISTRATION_DE_LA_CAMPAGNE}
        icone="settings"
        titre="Administration de la campagne"
        texte={periodeEnBref(periode)}
      />
    </nav>
  );
}

/** Où en est un agent de « À évaluer » (ADR-0388). */
type EtapeDeLAgent = 'auto' | 'evaluation' | 'evalue';

/**
 * Les étapes, dans l'ordre de la campagne : chacune son onglet et ce que
 * dit l'onglet resté vide (ADR-0418).
 */
const ETAPES: readonly { cle: EtapeDeLAgent; libelle: string; vide: string }[] = [
  {
    cle: 'auto',
    libelle: 'Auto-évaluation en cours',
    vide: 'Aucune auto-évaluation en cours.',
  },
  {
    cle: 'evaluation',
    libelle: 'À évaluer',
    vide: 'Aucun agent à évaluer pour l’instant.',
  },
  {
    cle: 'evalue',
    libelle: 'Évalué',
    vide: 'Aucune fiche transmise à la DCH pour l’instant.',
  },
];

/** L'onglet des fiches que le N+2 valide, à part des étapes (ADR-0418). */
const A_VALIDER = 'a_valider';
type OngletDeLEquipe = EtapeDeLAgent | typeof A_VALIDER;

/**
 * L'étape d'un agent : son auto-évaluation pas encore transmise au N+1 ;
 * transmise, sa fiche pas encore transmise à la DCH ; transmise à la DCH,
 * évalué.
 */
function etapeDe(a: AgentDeLEquipe): EtapeDeLAgent {
  if (a.dch === 'transmise') return 'evalue';
  return a.auto.etat === 'transmise' ? 'evaluation' : 'auto';
}

/**
 * L'onglet choisi se garde le temps de la session : la page d'un agent
 * ouverte puis quittée, on retrouve l'onglet d'où l'on venait (ADR-0388).
 * Chaque connexion l'oublie (ADR-0446).
 */
const CLE_DE_L_ONGLET = 'a-evaluer.onglet';

function ongletGarde(): OngletDeLEquipe | null {
  const o = memoireDeLaSession(CLE_DE_L_ONGLET);
  return o === 'auto' || o === 'evaluation' || o === 'evalue' || o === A_VALIDER ? o : null;
}

/** Une fiche que le N+2 a encore à valider : arrivée, ni transmise ni reprise (ADR-0417). */
const aValiderParLeN2 = (a: AgentACommenter) =>
  a.commentaires === 'a_commenter' || a.commentaires === 'en_cours';

/**
 * Les agents qu'évalue la personne, sous « À évaluer » (ADR-0388), et les
 * fiches qu'elle valide en N+2 (ADR-0418). À côté du titre, un onglet par
 * étape, avec son nombre : « Auto-évaluation en cours », tant qu'il en
 * reste une, « À évaluer » et « Évalué ». À droite, sur la même ligne,
 * détaché des autres, l'onglet « À valider » du N+2, son drapeau et le
 * nombre de fiches qui l'attendent : sans défiler, la personne voit ce qui
 * réclame sa validation. Il range les fiches arrivées chez le N+2, puis
 * ses copies finales (ADR-0417). Trois cartes par ligne sur un grand
 * écran. Sans équipe, « À valider » est la section elle-même.
 */
function EvaluationsDeLEquipe({
  equipe,
  aValider,
  copiesFinales,
}: {
  equipe: AgentDeLEquipe[];
  aValider: AgentACommenter[];
  copiesFinales: CopieFinale[];
}) {
  const parEtape = (cle: EtapeDeLAgent) => equipe.filter((a) => etapeDe(a) === cle);
  // « Auto-évaluation en cours » s'efface une fois toutes les auto-évaluations faites.
  const etapes = ETAPES.filter((e) => e.cle !== 'auto' || parEtape('auto').length > 0);
  const n2 = aValider.length > 0 || copiesFinales.length > 0;
  const enAttente = aValider.filter(aValiderParLeN2).length;
  const visibles: OngletDeLEquipe[] = [
    ...etapes.map((e) => e.cle),
    ...(n2 ? [A_VALIDER as OngletDeLEquipe] : []),
  ];
  // Sans onglet gardé, celui qui demande un geste : les agents à évaluer,
  // sinon les auto-évaluations en cours, sinon les évalués (ADR-0418,
  // ADR-0446).
  const parDefaut = (): OngletDeLEquipe =>
    parEtape('evaluation').length > 0
      ? 'evaluation'
      : (etapes.find((e) => parEtape(e.cle).length > 0)?.cle ?? etapes[0]?.cle ?? A_VALIDER);
  // L'onglet gardé revient s'il a encore des cartes : vide, il n'a rien à
  // rouvrir et laisse la place à celui qui demande un geste (ADR-0446).
  const [choisi, setChoisi] = useState<OngletDeLEquipe | null>(() => {
    const o = ongletGarde();
    const cartes =
      o === A_VALIDER ? aValider.length + copiesFinales.length : o && parEtape(o).length;
    return o && cartes ? o : null;
  });
  const onglet = choisi && visibles.includes(choisi) ? choisi : parDefaut();
  const choisir = (cle: string) => {
    const o = visibles.find((x) => x === cle);
    if (!o) return;
    setChoisi(o);
    retenirPourLaSession(CLE_DE_L_ONGLET, o);
  };
  // Chaque carte ouvre la page de l'agent, l'auto-évaluation faite ou non
  // (ADR-0257). Ni point ni fiche sur la carte (ADR-0250) : l'onglet dit où
  // en est l'agent. Faite, l'auto-évaluation donne sa date sur la carte, à
  // la place du statut. Évalué, l'agent a ses deux jours côte à côte, dans
  // l'ordre de la campagne : l'auto-évaluation, puis l'évaluation partie à
  // sa signature ; l'adresse prend alors toute sa ligne (ADR-0453).
  const carte = (a: AgentDeLEquipe): CarteDUnAgent => ({
    agent: a,
    reperes:
      etapeDe(a) === 'evalue'
        ? [
            { ...emailDe(a), pleineLargeur: true },
            { libelle: 'Auto-évaluation', valeur: statutDeLAgent(a.auto).libelle },
            {
              libelle: 'Évaluation',
              valeur: a.evaluationTransmiseLe
                ? `Faite le ${jourCourt(a.evaluationTransmiseLe)}`
                : 'Faite',
            },
          ]
        : [
            emailDe(a),
            a.auto.etat === 'transmise'
              ? { libelle: 'Auto-évaluation', valeur: statutDeLAgent(a.auto).libelle }
              : {
                  libelle: 'Statut',
                  valeur: a.personnel ? LIBELLES_DU_PERSONNEL[a.personnel] : null,
                },
          ],
    href: `${ACCUEIL_DE_LA_CAMPAGNE}/equipe/${a.employeeId}`,
  });
  // Les fiches du N+2 : chaque carte dit le N+1 de l'agent (ADR-0218) ; une
  // copie finale, sans l'adresse, le jour de sa transmission à la DCH
  // (ADR-0417, ADR-0418).
  const carteAValider = (a: AgentACommenter): CarteDUnAgent => ({
    agent: a,
    reperes: [emailDe(a), { libelle: 'N+1', valeur: `${a.n1.prenom} ${a.n1.nom}` }],
    href: ficheDuN2(a.employeeId),
  });
  const carteFinale = (c: CopieFinale): CarteDUnAgent => ({
    agent: c,
    reperes: [
      { libelle: 'N+1', valeur: `${c.n1.prenom} ${c.n1.nom}` },
      { libelle: 'Transmise à la DCH', valeur: `Le ${jourCourt(c.transmiseLe)}` },
    ],
    href: ficheDuN2(c.employeeId),
  });
  const groupesDuN2 = [
    { titre: 'À valider', point: 'en_cours' as const, cartes: aValider.map(carteAValider) },
    { titre: 'Copies finales', point: 'faite' as const, cartes: copiesFinales.map(carteFinale) },
  ];

  if (equipe.length === 0) {
    return (
      <SectionDAgents
        id="a-valider"
        titre="À valider"
        groupes={groupesDuN2}
        vide="Aucune fiche à valider pour l’instant."
      />
    );
  }
  const etape = ETAPES.find((e) => e.cle === onglet);
  return (
    <SectionDAgents
      id="a-evaluer"
      titre="À évaluer"
      aCote={
        <Onglets
          pastilles
          label="Où en sont les agents à évaluer"
          className="flex-wrap max-sm:w-full"
          courant={onglet}
          onChange={choisir}
          onglets={etapes.map((e) => ({
            cle: e.cle,
            label: e.libelle,
            compte: parEtape(e.cle).length,
          }))}
        />
      }
      droite={
        n2 ? (
          <OngletAValider
            actif={onglet === A_VALIDER}
            compte={enAttente}
            onClick={() => choisir(A_VALIDER)}
          />
        ) : undefined
      }
      groupes={etape ? [{ cartes: parEtape(etape.cle).map(carte) }] : groupesDuN2}
      vide={etape ? etape.vide : 'Aucune fiche à valider pour l’instant.'}
    />
  );
}

/**
 * L'onglet « À valider » du N+2, détaché des étapes, à droite de leur
 * ligne (ADR-0418) : un drapeau, et le nombre de fiches qui attendent sa
 * validation, en orange, la couleur de ce qui réclame un geste.
 */
function OngletAValider({
  actif,
  compte,
  onClick,
}: {
  actif: boolean;
  compte: number;
  onClick: () => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Fiches de vos N+1 à valider"
      className="flex items-center rounded-groupe border border-line-soft bg-bg p-[3px] max-sm:w-full"
    >
      <button
        type="button"
        role="tab"
        aria-selected={actif}
        onClick={onClick}
        className={cn(
          'flex h-7 items-center gap-2 rounded-controle-sm px-3.5 text-[12.5px] font-bold whitespace-nowrap transition-colors duration-150 max-sm:flex-1 max-sm:justify-center',
          'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
          actif ? 'bg-surface text-primary shadow-sm' : 'text-ink-muted hover:text-ink',
        )}
      >
        <Icon name="flag" size={15} className={cn('shrink-0', compte > 0 && 'text-accent-text')} />À
        valider
        <span
          className={cn(
            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
            compte > 0
              ? 'bg-accent-soft text-accent-text'
              : actif
                ? 'bg-primary-soft text-primary'
                : 'bg-line-soft text-ink-muted',
          )}
        >
          {compte}
        </span>
      </button>
    </div>
  );
}

/**
 * Ses objectifs de l'année, une fois leur fixation ouverte (ADR-0274), tels
 * que son N+1 les a transmis, en lecture, avec le jour de leur
 * transmission ; avant, une ligne le dit.
 */
function MesObjectifs({
  objectifs: o,
  transmis,
}: {
  objectifs: ObjectifsDeLAccueil;
  transmis: ObjectifsTransmis | null;
}) {
  const par = transmis?.par ? ` par ${transmis.par.prenom} ${transmis.par.nom}` : '';
  return (
    <section aria-labelledby="mes-objectifs" className="flex flex-col gap-4">
      <TitreDeSection
        id="mes-objectifs"
        droite={
          transmis ? (
            <span className="text-[12px] font-semibold text-ink-muted">
              Transmis{par} le {dateEnLettres(transmis.le)}
            </span>
          ) : undefined
        }
      >
        Mes objectifs {o.annee}
      </TitreDeSection>
      <Card>
        {transmis ? (
          <TableauDesObjectifs annee={o.annee} objectifs={transmis.objectifs} />
        ) : (
          <p className="px-5 py-5 text-[13px] text-ink-muted">
            {o.phase === 'ouverte'
              ? 'Vos objectifs ne vous ont pas encore été transmis.'
              : 'Aucun objectif ne vous a été transmis.'}
          </p>
        )}
      </Card>
    </section>
  );
}

/** Où en sont les objectifs d'un agent, sur sa carte. */
function objectifsEnBref(a: AgentAObjectifs): string {
  switch (a.etat) {
    case 'transmis':
      return a.transmisLe ? `Transmis le ${jourCourt(a.transmisLe)}` : 'Transmis';
    case 'en_cours':
      return 'En cours';
    case 'a_fixer':
      return 'À fixer';
  }
}

/**
 * Son équipe dans l'organigramme, pour la fixation des objectifs (ADR-0274) :
 * d'abord les agents dont les objectifs restent à transmettre, puis les
 * agents qui les ont reçus, comme les groupes de « À évaluer ». Chaque
 * carte ouvre la page où le N+1 fixe les objectifs de l'agent.
 */
function ObjectifsDeLEquipe({ objectifs: o }: { objectifs: ObjectifsDeLAccueil }) {
  const carte = (a: AgentAObjectifs): CarteDUnAgent => ({
    agent: a,
    reperes: [emailDe(a), { libelle: 'Objectifs', valeur: objectifsEnBref(a) }],
    href: objectifsDeLAgent(a.employeeId),
  });
  return (
    <SectionDAgents
      id="objectifs-de-mon-equipe"
      titre={`Objectifs ${o.annee} de mon équipe`}
      groupes={[
        {
          titre: o.phase === 'ouverte' ? 'Objectifs à fixer' : 'Objectifs non transmis',
          point: 'non_faite',
          cartes: o.equipe.filter((a) => a.etat !== 'transmis').map(carte),
        },
        {
          titre: 'Objectifs transmis',
          point: 'faite',
          cartes: o.equipe.filter((a) => a.etat === 'transmis').map(carte),
        },
      ]}
    />
  );
}

/** « Du 15 au 30 décembre 2026 », ou ce qui manque, sur la tuile de l'administration. */
function periodeEnBref(periode: PeriodeDeLaCampagne | null): string {
  if (!periode) return 'Dates de l’évaluation à fixer';
  const texte = periodeDEvaluationEnLettres(periode);
  return texte.charAt(0).toLocaleUpperCase('fr') + texte.slice(1);
}

/** Un agent sur sa carte : ses repères, et la page qu'elle ouvre s'il y a lieu. */
interface CarteDUnAgent {
  agent: Pick<AgentDeLEquipe, 'employeeId' | 'prenom' | 'nom' | 'poste'>;
  /**
   * Les repères sous le filet, deux par ligne : d'abord l'adresse
   * professionnelle (ADR-0234), puis, dans « À évaluer », l'auto-évaluation
   * faite et sa date, sinon le statut, cadre ou non cadre, même inconnu
   * (ADR-0235, ADR-0257) ; évalué, l'adresse seule sur sa ligne, puis les
   * jours de l'auto-évaluation et de l'évaluation (ADR-0453). Pour le N+2,
   * le N+1 de l'agent (ADR-0255) ; une
   * copie finale, sans l'adresse, le N+1 et le jour de la transmission à la
   * DCH (ADR-0418). Pour les objectifs, où ils en sont (ADR-0274).
   */
  reperes: RepereDUneCarte[];
  href?: string;
}

/**
 * Un repère de la carte. `surUneLigne` : trop longue, la valeur s'arrête sur
 * « … ». `pleineLargeur` : le repère prend toute sa ligne.
 */
interface RepereDUneCarte {
  libelle: string;
  valeur: string | null;
  surUneLigne?: boolean;
  pleineLargeur?: boolean;
}

/** L'adresse professionnelle, premier repère de la carte (ADR-0234), sur une ligne. */
function emailDe(a: Pick<AgentDeLEquipe, 'email'>): RepereDUneCarte {
  return { libelle: 'Email professionnel', valeur: a.email, surUneLigne: true };
}

/** Le point devant le titre d'un groupe : rouge, orange, vert. */
type PointDUnGroupe = 'non_faite' | 'en_cours' | 'faite';

const COULEUR_DU_POINT: Record<PointDUnGroupe, string> = {
  non_faite: 'bg-danger',
  en_cours: 'bg-warning',
  faite: 'bg-success',
};

/**
 * Une section d'agents, sous son titre en Anton et leur nombre, en groupes
 * l'un sous l'autre, séparés d'un filet. Un groupe vide ne s'affiche pas ;
 * un groupe sans titre, ses cartes seules.
 * Sous « À valider » (ADR-0418), le titre d'un groupe porte un point devant
 * lui : orange, à valider ; vert, copies finales. De même pour les
 * objectifs : vert, transmis ; rouge, pas encore (ADR-0274). Les cartes,
 * elles, n'en ont pas (ADR-0250).
 * Avec `aCote` (les onglets de « À évaluer »), le titre perd son nombre :
 * chaque onglet porte le sien ; `droite` se range à droite de la même
 * ligne (l'onglet « À valider »). Sans aucune carte, `vide` le dit.
 */
function SectionDAgents({
  id,
  titre,
  aCote,
  droite,
  groupes,
  vide,
}: {
  id: string;
  titre: string;
  aCote?: React.ReactNode;
  droite?: React.ReactNode;
  groupes: readonly {
    titre?: string;
    point?: PointDUnGroupe;
    cartes: CarteDUnAgent[];
  }[];
  vide?: string;
}) {
  const pleins = groupes.filter((g) => g.cartes.length > 0);
  const total = pleins.reduce((n, g) => n + g.cartes.length, 0);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <TitreDeSection id={id} nombre={aCote ? undefined : total} aCote={aCote} droite={droite}>
        {titre}
      </TitreDeSection>
      {pleins.length === 0 && vide ? (
        <p className="rounded-bloc border border-dashed border-card-line px-5 py-6 text-center text-[13px] text-ink-muted">
          {vide}
        </p>
      ) : null}
      {pleins.map((g, i) => (
        <div
          key={g.titre ?? i}
          className={cn('flex flex-col gap-3', i > 0 && 'border-t border-line-soft pt-5')}
        >
          {g.titre ? (
            <h3 className="flex items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-ink-muted uppercase">
              {g.point ? (
                <span
                  aria-hidden
                  className={cn('size-2 shrink-0 rounded-full', COULEUR_DU_POINT[g.point])}
                />
              ) : null}
              {g.titre}
              <span className="tabular-nums">{g.cartes.length}</span>
            </h3>
          ) : null}
          <Grille>
            {g.cartes.map((c) => (
              <CarteAgent key={c.agent.employeeId} carte={c} />
            ))}
          </Grille>
        </div>
      ))}
    </section>
  );
}

/** Autant de cartes par ligne que la place en laisse, chacune de 20 rem au moins : trois sur un grand écran. */
function Grille({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] gap-3.5">
      {children}
    </div>
  );
}

/**
 * Un repère de la carte : le libellé en petites capitales, la valeur en gras
 * dessous, ou « Non renseigné ». `surUneLigne` : trop longue, la valeur
 * s'arrête sur « … », et le survol la donne en entier.
 */
function RepereDeLaCarte({
  libelle,
  valeur,
  surUneLigne = false,
  pleineLargeur = false,
}: {
  libelle: string;
  valeur: string | null;
  surUneLigne?: boolean;
  pleineLargeur?: boolean;
}) {
  return (
    <div className={cn('min-w-0', pleineLargeur && 'col-span-2')}>
      <dt className="text-[10px] leading-none font-extrabold tracking-[0.12em] text-ink-muted uppercase">
        {libelle}
      </dt>
      <dd
        title={surUneLigne ? (valeur ?? undefined) : undefined}
        className={cn(
          'mt-1.5 text-[12.5px] leading-snug font-bold text-ink-strong',
          surUneLigne && 'truncate',
          !valeur && 'font-medium text-ink-muted',
        )}
      >
        {valeur ?? 'Non renseigné'}
      </dd>
    </div>
  );
}

/**
 * Un agent, en une carte, comme celles des événements de la plateforme de
 * l'APIX (ADR-0234) : son nom en gras, son poste dessous, la précision s'il y
 * en a une. Sous un filet, ses repères : son email professionnel, son statut
 * à droite dans « À évaluer » (ADR-0235) et, pour le N+2, son N+1 ; une
 * copie finale, sans l'email (ADR-0418). Sans point de couleur (ADR-0250).
 * Avec `href`, toute la carte s'ouvre et se soulève au survol.
 */
function CarteAgent({ carte: { agent: a, reperes, href } }: { carte: CarteDUnAgent }) {
  const contenu = (
    <>
      <div className="min-w-0">
        <p className="truncate text-[15.5px] leading-[1.35] font-extrabold tracking-[-0.01em] text-ink-strong">
          {a.prenom} {a.nom}
        </p>
        {/* Le poste seul, sans le matricule, sur deux lignes au plus (ADR-0225). */}
        {a.poste ? (
          <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink-muted">{a.poste}</p>
        ) : null}
      </div>
      {/* Les repères, deux par ligne, comme la date et le lieu d'un
          événement (ADR-0235) : l'adresse, puis, dans « À évaluer »,
          l'auto-évaluation faite ou le statut (ADR-0257) ; évalué, les jours
          de l'auto-évaluation et de l'évaluation sous l'adresse (ADR-0453) ;
          pour le N+2, le N+1 (ADR-0255) ; une copie finale, le N+1 et sa
          transmission. */}
      <dl
        className={cn(
          'mt-auto grid gap-x-5 gap-y-3 border-t border-line-soft pt-3.5',
          reperes.length > 1 && 'grid-cols-2',
        )}
      >
        {reperes.map((r) => (
          <RepereDeLaCarte
            key={r.libelle}
            libelle={r.libelle}
            valeur={r.valeur}
            surUneLigne={r.surUneLigne}
            pleineLargeur={r.pleineLargeur}
          />
        ))}
      </dl>
    </>
  );
  const forme =
    '@container flex h-full flex-col gap-3.5 rounded-bloc border border-card-line bg-surface px-5 pt-[18px] pb-4 text-left shadow-xs';
  return href ? (
    // La page de la carte part complète dès l'accueil affiché, son code
    // compris : au geste qui l'ouvre, elle n'attend plus que ses données
    // (ADR-0450).
    <Link
      href={href}
      prefetch
      className={cn(
        forme,
        'transition-[box-shadow,transform,border-color] duration-[180ms] hover:-translate-y-0.5 hover:border-card-line-hover hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0',
      )}
    >
      {contenu}
    </Link>
  ) : (
    <div className={forme}>{contenu}</div>
  );
}

/** La page en attendant ses données : les mêmes blocs, à leur taille. */
function Squelette() {
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <Skeleton className="h-[236px] w-full rounded-barre" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-7 w-full max-w-80 rounded-controle" />
        <Skeleton className="h-[264px] w-full rounded-bloc" />
      </div>
      <Grille>
        <Skeleton className="h-[140px] w-full rounded-bloc" />
        <Skeleton className="h-[140px] w-full rounded-bloc" />
        <Skeleton className="h-[140px] w-full rounded-bloc" />
      </Grille>
    </div>
  );
}
