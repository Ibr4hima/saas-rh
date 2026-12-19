'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LIBELLES_DE_L_AVANCEMENT,
  periodeDEvaluationEnLettres,
  uniteAvecArticle,
  type AdministrationDeLaCampagne,
  type AvancementDeLaFiche,
  type CampagneReinitialisee,
  type EvaluateurDeLAgent,
  type PersonneDesignee,
  type PlacementSousLeN1,
  type ReinitialisationDeLaCampagne,
  type UniteDeLAgent,
} from '@teranga/contracts';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DateInput,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '@teranga/ui';
import { BandeauDePage, TitreDeSection } from '../../../../components/campagne/charte';
import {
  BOUTON_DU_BANDEAU,
  periodeDeLAuto,
  periodeDeLEvaluationDuN1,
  RetourALAccueil,
} from '../../../../components/campagne/fiche';
import { ChoixDUnAgent, type AgentChoisi } from '../../../../components/complements-fiche';
import { Repere, RepereEnAttente } from '../../../../components/fiche';
import { CartePleine, CorpsDefilant } from '../../../../components/gabarit';
import { messageDe } from '../../../../components/campagne/saisie';
import { Icon } from '../../../../components/icons';
import { FenetreImportEmployes } from '../../../../components/import-employes';
import { FenetreImportDesObjectifs } from '../../../../components/campagne/import-des-objectifs';
import { Modal, ModalSection } from '../../../../components/modal';
import { RechercheDuTableau, SqueletteTableau } from '../../../../components/tableau';
import { api, ApiError } from '../../../../lib/api';
import { CLE_CAMPAGNE } from '../../../../lib/campagne';
import { Encart, MessageEnLigne } from '../../../../components/message';

/* ────────────────────────────────────────────────────────────────
   L'administration de la campagne (ADR-0222), réservée aux comptes
   d'administration. En tête, l'année et ses grands nombres, avec l'import
   du fichier du personnel, le même que sur la plateforme, et celui des
   objectifs de l'année, une ligne par agent (ADR-0389). Puis les dates
   de l'évaluation : le début, la fin de l'auto-évaluation, la fin ; et
   celles de la fixation des objectifs de l'année suivante (ADR-0274). Enfin,
   qui évalue qui : chaque agent à évaluer cette année, son N+1 dans
   l'organigramme, et son évaluateur pour la campagne, au choix de
   l'administration. « Définir comme N+1 » en fait aussi le N+1 de
   l'organigramme, et l'agent passe dans son unité (ADR-0310) ; la fenêtre
   dit laquelle avant d'enregistrer, et « Rejoindre l'unité de son N+1 »
   range l'agent dont le N+1 est déjà le bon (ADR-0364). Une fiche
   commencée se remet à zéro depuis sa ligne (ADR-0271) ; toute la campagne,
   depuis « Réinitialiser » sur le bandeau, après un mot tapé (ADR-0455).
   Chaque agent se coche ou se décoche : décochée, la personne ne participe
   pas à l'évaluation de l'année, et son compte reste fermé pendant la
   campagne (ADR-0365).
   ──────────────────────────────────────────────────────────────── */

const CLE = [...CLE_CAMPAGNE, 'administration'] as const;

type Filtre = 'tous' | 'sans' | 'hors' | 'ailleurs' | 'hors_evaluation';

/** Le nom d'une personne désignée. */
const nomDe = (p: PersonneDesignee) => `${p.prenom} ${p.nom}`;

/** Une unité dans une phrase : « dans le département Études », « de la DCH ». */
const uniteDans = (preposition: 'de' | 'dans', u: UniteDeLAgent) =>
  uniteAvecArticle(preposition, { name: u.nom, unitType: u.type, shortName: u.sigle });

/**
 * Ce que la case fait de l'unité de l'agent, en une phrase (ADR-0364) :
 * l'unité rejointe, ou pourquoi l'agent garde la sienne.
 */
function phraseDuPlacement(qui: string, p: PlacementSousLeN1, aussi: boolean): string | null {
  if (p.rejoint) return `${qui} passe ${aussi ? 'aussi ' : ''}${uniteDans('dans', p.rejoint)}.`;
  if (p.reste === 'sans_unite') return `${qui} garde son unité : cette personne n’en a pas.`;
  if (!p.unite) return null;
  if (p.reste === 'tete') return `${qui} reste à la tête ${uniteDans('de', p.unite)}.`;
  if (p.reste === 'meme_unite') {
    return `${qui} reste ${uniteDans('dans', p.unite)}, l’unité de cette personne.`;
  }
  return `${qui} reste ${uniteDans('dans', p.unite)}, qui relève déjà de cette personne.`;
}

/** L'évaluateur de la campagne : le choix de l'administration, sinon le N+1 de l'organigramme. */
const evaluateurDe = (a: EvaluateurDeLAgent) => a.choisi ?? a.organigramme;

/**
 * Un agent coché dont la fiche attend un évaluateur : sans personne pour
 * l'évaluer, ou avec une personne décochée cette année (ADR-0365).
 */
const aDesigner = (a: EvaluateurDeLAgent) => a.evalue && (!evaluateurDe(a) || a.evaluateurDecoche);

/** Coche ou décoche un agent dans « Qui évalue qui » (ADR-0365). */
const participer = (employeeId: string, evalue: boolean) =>
  api<AdministrationDeLaCampagne>(`/campagne/administration/agents/${employeeId}/participation`, {
    method: 'PUT',
    body: { evalue },
  });

/** Le mot à taper pour remettre une fiche à zéro. */
const MOT_DE_LA_REMISE_A_ZERO = 'EFFACER';

/** Le mot à taper pour réinitialiser la campagne, accents et capitales au choix (ADR-0455). */
const MOT_DE_LA_REINITIALISATION = 'RÉINITIALISER';

/**
 * « Réinitialiser » sur le bandeau (ADR-0455) : la taille des deux imports,
 * mais un contour blanc sur le bleu, pour ne pas passer pour le geste
 * ordinaire de la page.
 */
const BOUTON_DU_BANDEAU_EN_CONTOUR =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-controle bg-white/10 px-5 text-[13.5px] font-bold whitespace-nowrap text-white ring-1 ring-white/45 ring-inset transition-[background-color,transform] duration-150 hover:bg-white/20 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto';

/** L'ordre des étapes d'une fiche : ce qu'une remise à zéro efface en dépend. */
const RANG: Record<AvancementDeLaFiche, number> = {
  auto_commencee: 1,
  auto_transmise: 2,
  evaluation_commencee: 3,
  transmise_a_l_agent: 4,
  validee: 5,
  transmise_a_la_dch: 6,
};

/** Les boutons ronds au bout d'une ligne : remettre à zéro, modifier. */
const BOUTON_DE_LIGNE =
  'inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-primary/[0.08] hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40';

/** Le filtre des directions, quand il les garde toutes. */
const TOUTES_LES_DIRECTIONS = '*';

/** Un nom ou un matricule, sans accents ni capitales, pour la recherche. */
const plat = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * La période d'auto-évaluation passée : une fiche remise à zéro ne se
 * refait plus sans nouvelles dates (ADR-0455).
 */
const autoPassee = (v: AdministrationDeLaCampagne) =>
  v.phase === 'evaluation' || v.phase === 'terminee';

/** Ce que la réinitialisation a fait des fiches, en une phrase (ADR-0455). */
function fichesRemises(n: number): string {
  if (n === 0) return 'Aucune fiche n’était commencée.';
  const s = n > 1 ? 's' : '';
  return `${n} fiche${s} remise${s} à zéro : chacun recommence par son auto-évaluation.`;
}

export default function AdministrationDeLaCampagnePage() {
  const qc = useQueryClient();
  const vue = useQuery({
    queryKey: CLE,
    queryFn: () => api<AdministrationDeLaCampagne>('/campagne/administration'),
    retry: false,
  });
  const [importOuvert, setImportOuvert] = useState(false);
  const [objectifsOuverts, setObjectifsOuverts] = useState(false);
  const [reinitialisationOuverte, setReinitialisationOuverte] = useState(false);
  /** La dernière réinitialisation, dite sous le bandeau (ADR-0455). */
  const [reinitialisee, setReinitialisee] = useState<{ annee: number; fiches: number } | null>(
    null,
  );
  const v = vue.data;

  if (vue.error) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={null} />
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="settings" size={22} />}
            title={
              vue.error instanceof ApiError
                ? vue.error.problem.title
                : 'Impossible d’afficher l’administration de la campagne'
            }
          />
        </Card>
      </div>
    );
  }

  const agents = v?.agents ?? [];
  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil libelle="Accueil" horsCampagne={null} />
      <BandeauDePage
        icone="settings"
        titre="Administration de la campagne"
        sousTitre={v ? `Évaluation annuelle ${v.annee}` : 'Évaluation annuelle'}
        action={
          // Deux imports, deux boutons blancs côte à côte, puis « Réinitialiser »
          // en contour ; l'un sous l'autre sur un téléphone (ADR-0389, ADR-0455).
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              className={BOUTON_DU_BANDEAU}
              title="Importer l’effectif depuis un classeur .xlsx"
              onClick={() => setImportOuvert(true)}
            >
              <Icon name="upload_file" size={17} />
              Importer le personnel
            </button>
            <button
              type="button"
              className={BOUTON_DU_BANDEAU}
              title="Importer les objectifs de l’année depuis un classeur .xlsx"
              disabled={!v}
              onClick={() => setObjectifsOuverts(true)}
            >
              <Icon name="flag" size={17} />
              Importer les objectifs
            </button>
            <button
              type="button"
              className={BOUTON_DU_BANDEAU_EN_CONTOUR}
              title="Faire repartir de zéro l’évaluation de l’année, pour tout le monde"
              disabled={!v}
              onClick={() => {
                setReinitialisee(null);
                setReinitialisationOuverte(true);
              }}
            >
              <Icon name="replay" size={17} />
              Réinitialiser
            </button>
          </div>
        }
        reperes={
          v
            ? [
                <Repere
                  key="agents"
                  label="Agents à évaluer"
                  valeur={String(agents.filter((a) => a.evalue).length)}
                />,
                <Repere
                  key="sans"
                  label="Sans évaluateur"
                  valeur={String(agents.filter(aDesigner).length)}
                  ton={agents.some(aDesigner) ? 'attente' : undefined}
                />,
                <Repere
                  key="hors"
                  label="Évaluations hors organigramme"
                  valeur={String(agents.filter((a) => a.evalue && a.choisi).length)}
                />,
                <Repere
                  key="hors-evaluation"
                  label="Hors évaluation"
                  valeur={String(agents.filter((a) => !a.evalue).length)}
                />,
              ]
            : [
                <RepereEnAttente key="agents" label="Agents à évaluer" />,
                <RepereEnAttente key="sans" label="Sans évaluateur" />,
                <RepereEnAttente key="hors" label="Évaluations hors organigramme" />,
                <RepereEnAttente key="hors-evaluation" label="Hors évaluation" />,
              ]
        }
      />
      {reinitialisee ? (
        <Encart ton="succes" role="status">
          <strong className="font-semibold">
            La campagne {reinitialisee.annee} repart de zéro.
          </strong>{' '}
          {fichesRemises(reinitialisee.fiches)}
          {v && autoPassee(v) ? (
            <> La période d’auto-évaluation est passée : reportez ses dates ci-dessous.</>
          ) : null}
        </Encart>
      ) : null}
      {v ? (
        <>
          <Dates key={JSON.stringify(v.periode)} vue={v} />
          <DatesDesObjectifs key={JSON.stringify(v.objectifs.periode)} vue={v} />
          <QuiEvalueQui vue={v} />
        </>
      ) : (
        // Tant que la vue manque, un seul bloc : les sections arrivent
        // ensemble, sans pousser celles qui s'affichaient déjà (ADR-0396).
        <Skeleton className="mt-5 h-[520px] w-full rounded-bloc" />
      )}
      {objectifsOuverts && v ? (
        <FenetreImportDesObjectifs annee={v.annee} onClose={() => setObjectifsOuverts(false)} />
      ) : null}
      {reinitialisationOuverte && v ? (
        <FenetreReinitialisation
          vue={v}
          onClose={() => setReinitialisationOuverte(false)}
          onFaite={(fiches) => {
            setReinitialisationOuverte(false);
            setReinitialisee({ annee: v.annee, fiches });
          }}
        />
      ) : null}
      {importOuvert ? (
        <FenetreImportEmployes
          onClose={() => {
            setImportOuvert(false);
            // Des agents peuvent arriver, ou changer de N+1.
            void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE });
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Les dates de l'évaluation : le début de la période, la fin de
 * l'auto-évaluation, la fin de la période. Dessous, les deux temps tels que
 * les agents les liront sur leur accueil.
 */
function Dates({ vue: v }: { vue: AdministrationDeLaCampagne }) {
  const qc = useQueryClient();
  const [du, setDu] = useState(v.periode?.du ?? '');
  const [autoAu, setAutoAu] = useState(v.periode?.autoAu ?? '');
  const [au, setAu] = useState(v.periode?.au ?? '');
  const enregistrer = useMutation({
    mutationFn: () =>
      api<AdministrationDeLaCampagne>('/campagne/administration/dates', {
        method: 'PUT',
        body: { du, autoAu, au },
      }),
    onSuccess: async (nouvelle) => {
      qc.setQueryData(CLE, nouvelle);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    },
  });
  const autoAvant = du !== '' && autoAu !== '' && autoAu < du;
  const finAvant = autoAu !== '' && au !== '' && au < autoAu;
  const complete = du !== '' && autoAu !== '' && au !== '' && !autoAvant && !finAvant;
  const change =
    du !== (v.periode?.du ?? '') ||
    autoAu !== (v.periode?.autoAu ?? '') ||
    au !== (v.periode?.au ?? '');
  const apercu = complete ? { du, autoAu, au } : null;

  return (
    <section aria-labelledby="dates-de-l-evaluation" className="mt-5 flex flex-col gap-4">
      <TitreDeSection id="dates-de-l-evaluation">Dates de l’évaluation</TitreDeSection>
      <Card>
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
          <Field label="Début de la période" htmlFor="periode-du" required>
            <DateInput id="periode-du" value={du} onChange={(e) => setDu(e.target.value)} />
          </Field>
          <Field
            label="Fin de l’auto-évaluation"
            htmlFor="periode-auto"
            required
            error={
              autoAvant
                ? 'La fin de l’auto-évaluation doit suivre le début de la période'
                : undefined
            }
          >
            <DateInput
              id="periode-auto"
              min={du || undefined}
              value={autoAu}
              aria-invalid={autoAvant || undefined}
              onChange={(e) => setAutoAu(e.target.value)}
            />
          </Field>
          <Field
            label="Fin de la période"
            htmlFor="periode-au"
            required
            error={
              finAvant ? 'La fin de la période doit suivre la fin de l’auto-évaluation' : undefined
            }
          >
            <DateInput
              id="periode-au"
              min={autoAu || du || undefined}
              value={au}
              aria-invalid={finAvant || undefined}
              onChange={(e) => setAu(e.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-3.5 sm:flex-row sm:items-center sm:gap-5">
          <dl className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-ink-muted">
            {apercu ? (
              <>
                <div>
                  <dt className="inline font-semibold text-ink">Auto-évaluation : </dt>
                  <dd className="inline">{periodeDeLAuto(apercu)}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-ink">Évaluation : </dt>
                  <dd className="inline">{periodeDeLEvaluationDuN1(apercu)}</dd>
                </div>
              </>
            ) : null}
          </dl>
          {enregistrer.error ? (
            <p role="alert" className="text-[12px] text-danger">
              {messageDe(enregistrer.error)}
            </p>
          ) : null}
          <Button
            className="h-9 shrink-0 px-5"
            disabled={!complete || !change}
            loading={enregistrer.isPending}
            onClick={() => enregistrer.mutate()}
          >
            Enregistrer
          </Button>
        </div>
      </Card>
    </section>
  );
}

/**
 * Les dates de la fixation des objectifs de l'année suivante (ADR-0274) :
 * elle commence dans l'année des objectifs, après la fin de l'évaluation.
 * Les deux champs s'alignent sur ceux de l'évaluation, au-dessus.
 */
function DatesDesObjectifs({ vue: v }: { vue: AdministrationDeLaCampagne }) {
  const qc = useQueryClient();
  const { annee, periode } = v.objectifs;
  const [du, setDu] = useState(periode?.du ?? '');
  const [au, setAu] = useState(periode?.au ?? '');
  const enregistrer = useMutation({
    mutationFn: () =>
      api<AdministrationDeLaCampagne>('/campagne/administration/dates-des-objectifs', {
        method: 'PUT',
        body: { du, au },
      }),
    onSuccess: async (nouvelle) => {
      qc.setQueryData(CLE, nouvelle);
      await qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
    },
  });
  const finAvant = du !== '' && au !== '' && au < du;
  const complete = du !== '' && au !== '' && !finAvant;
  const change = du !== (periode?.du ?? '') || au !== (periode?.au ?? '');
  const apercu = complete ? periodeDEvaluationEnLettres({ du, au }) : null;

  return (
    <section aria-labelledby="dates-des-objectifs" className="mt-5 flex flex-col gap-4">
      <TitreDeSection id="dates-des-objectifs">
        Dates de la fixation des objectifs {annee}
      </TitreDeSection>
      <Card>
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
          <Field label="Début de la période" htmlFor="objectifs-du" required>
            <DateInput
              id="objectifs-du"
              min={`${annee}-01-01`}
              max={`${annee}-12-31`}
              value={du}
              onChange={(e) => setDu(e.target.value)}
            />
          </Field>
          <Field
            label="Fin de la période"
            htmlFor="objectifs-au"
            required
            error={finAvant ? 'La fin de la période doit suivre son début' : undefined}
          >
            <DateInput
              id="objectifs-au"
              min={du || `${annee}-01-01`}
              value={au}
              aria-invalid={finAvant || undefined}
              onChange={(e) => setAu(e.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-3.5 sm:flex-row sm:items-center sm:gap-5">
          <dl className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-ink-muted">
            {apercu ? (
              <div>
                <dt className="inline font-semibold text-ink">Fixation des objectifs : </dt>
                <dd className="inline">
                  {apercu.charAt(0).toLocaleUpperCase('fr') + apercu.slice(1)}
                </dd>
              </div>
            ) : null}
          </dl>
          {enregistrer.error ? (
            <p role="alert" className="text-[12px] text-danger">
              {messageDe(enregistrer.error)}
            </p>
          ) : null}
          <Button
            className="h-9 shrink-0 px-5"
            disabled={!complete || !change}
            loading={enregistrer.isPending}
            onClick={() => enregistrer.mutate()}
          >
            Enregistrer
          </Button>
        </div>
      </Card>
    </section>
  );
}

/**
 * Qui évalue qui : chaque agent à évaluer cette année, son N+1 dans
 * l'organigramme, et son évaluateur pour la campagne, par prénom dans
 * l'ordre alphabétique (ADR-0429). On cherche un agent par son nom ou son
 * matricule, on ne garde qu'une direction, et on filtre les agents sans
 * évaluateur, ou les évaluations hors organigramme.
 */
function QuiEvalueQui({ vue: v }: { vue: AdministrationDeLaCampagne | undefined }) {
  const qc = useQueryClient();
  const [recherche, setRecherche] = useState('');
  const [direction, setDirection] = useState(TOUTES_LES_DIRECTIONS);
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const [ouvert, setOuvert] = useState<EvaluateurDeLAgent | null>(null);
  const [aRemettre, setARemettre] = useState<EvaluateurDeLAgent | null>(null);
  const [aRetirer, setARetirer] = useState<EvaluateurDeLAgent | null>(null);
  // Recocher rend l'agent à l'évaluation tout de suite, sans fenêtre (ADR-0365).
  const recocher = useMutation({
    mutationFn: (a: EvaluateurDeLAgent) => participer(a.employeeId, true),
    onSuccess: (nouvelle) => apresLaParticipation(qc, nouvelle),
  });
  const agents = v?.agents ?? [];
  const cherche = plat(recherche.trim());
  // Les directions des agents, dans l'ordre alphabétique ; « » : sans direction.
  const directions = [...new Set(agents.map((a) => a.direction ?? ''))].sort((x, y) =>
    x.localeCompare(y, 'fr'),
  );
  const visibles = agents
    .filter(
      (a) =>
        (direction === TOUTES_LES_DIRECTIONS || (a.direction ?? '') === direction) &&
        (filtre === 'tous' ||
          (filtre === 'sans' && aDesigner(a)) ||
          (filtre === 'hors' && a.evalue && a.choisi) ||
          (filtre === 'ailleurs' && a.evalue && a.uniteDuN1) ||
          (filtre === 'hors_evaluation' && !a.evalue)) &&
        (!cherche ||
          plat(`${a.prenom} ${a.nom}`).includes(cherche) ||
          plat(a.matricule).includes(cherche)),
    )
    // Par prénom, puis par nom, sans casse ni accents (ADR-0429).
    .sort(
      (x, y) =>
        x.prenom.localeCompare(y.prenom, 'fr', { sensitivity: 'base' }) ||
        x.nom.localeCompare(y.nom, 'fr', { sensitivity: 'base' }),
    );

  return (
    <section aria-labelledby="qui-evalue-qui" className="mt-5 flex flex-col gap-4">
      <TitreDeSection
        id="qui-evalue-qui"
        droite={
          <>
            <RechercheDuTableau
              valeur={recherche}
              onChange={setRecherche}
              placeholder="Nom ou matricule…"
              libelle="Rechercher un agent"
            />
            <Select
              aria-label="Direction"
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className="h-8 w-auto text-[12.5px]"
            >
              <option value={TOUTES_LES_DIRECTIONS}>Toutes les directions</option>
              {directions.map((d) => (
                <option key={d} value={d}>
                  {d || 'Sans direction'}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Évaluateur"
              value={filtre}
              onChange={(e) => setFiltre(e.target.value as Filtre)}
              className="h-8 w-auto text-[12.5px]"
            >
              <option value="tous">Tous les agents</option>
              <option value="sans">Sans évaluateur</option>
              <option value="hors">Hors organigramme</option>
              <option value="ailleurs">Hors de l’unité du N+1</option>
              <option value="hors_evaluation">Hors évaluation</option>
            </Select>
          </>
        }
      >
        Qui évalue qui
      </TitreDeSection>
      {recocher.error ? (
        <MessageEnLigne className="text-xs">{messageDe(recocher.error)}</MessageEnLigne>
      ) : null}
      <CartePleine>
        {!v ? (
          <CorpsDefilant>
            <SqueletteTableau />
          </CorpsDefilant>
        ) : visibles.length === 0 ? (
          <CorpsDefilant className="grid place-items-center py-10">
            <EmptyState
              icon={<Icon name="groups" size={22} />}
              title={agents.length === 0 ? 'Aucun agent à évaluer' : 'Aucun résultat'}
            />
          </CorpsDefilant>
        ) : (
          <Table>
            <THead>
              <tr>
                {/* Sur un téléphone, la case suffit : l'en-tête reste pour les lecteurs d'écran. */}
                <Th className="w-0 pr-0 text-center">
                  <span className="max-sm:sr-only">À évaluer</span>
                </Th>
                <Th>Agent</Th>
                <Th className="max-md:hidden">Direction</Th>
                <Th className="max-lg:hidden">N+1 dans l’organigramme</Th>
                <Th className="max-sm:hidden">Évaluateur de la campagne</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {visibles.map((a) => (
                <Ligne
                  key={a.employeeId}
                  agent={a}
                  enCours={recocher.isPending && recocher.variables?.employeeId === a.employeeId}
                  onCocher={() => (a.evalue ? setARetirer(a) : recocher.mutate(a))}
                  onModifier={() => setOuvert(a)}
                  onRemettreAZero={() => setARemettre(a)}
                />
              ))}
            </TBody>
          </Table>
        )}
      </CartePleine>
      {ouvert ? <FenetreEvaluateur agent={ouvert} onClose={() => setOuvert(null)} /> : null}
      {aRemettre ? (
        <FenetreRemiseAZero agent={aRemettre} onClose={() => setARemettre(null)} />
      ) : null}
      {aRetirer && v ? (
        <FenetreRetrait
          agent={aRetirer}
          annee={v.annee}
          equipe={agents.filter(
            (x) => x.evalue && !x.transmise && evaluateurDe(x)?.employeeId === aRetirer.employeeId,
          )}
          onClose={() => setARetirer(null)}
        />
      ) : null}
    </section>
  );
}

/** Après un agent coché ou décoché : la liste, l'accueil et le suivi se relisent. */
function apresLaParticipation(
  qc: ReturnType<typeof useQueryClient>,
  nouvelle: AdministrationDeLaCampagne,
) {
  qc.setQueryData(CLE, nouvelle);
  void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true });
  void qc.invalidateQueries({ queryKey: [...CLE_CAMPAGNE, 'dch'] });
}

/** L'évaluateur d'un agent, dans sa cellule : son nom, et « Hors organigramme » s'il y a lieu. */
function Evaluateur({ agent: a }: { agent: EvaluateurDeLAgent }) {
  // Décochée, la personne n'a pas d'évaluateur cette année (ADR-0365).
  if (!a.evalue) return <Badge tone="gris">Hors évaluation</Badge>;
  const e = evaluateurDe(a);
  if (!e) return <Badge tone="orange">À désigner</Badge>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-semibold text-ink-strong">{nomDe(e)}</span>
      {a.choisi ? <Badge tone="teal">Hors organigramme</Badge> : null}
      {a.evaluateurDecoche ? (
        <Badge tone="orange" title="Cette personne ne participe pas à l’évaluation de l’année">
          À remplacer
        </Badge>
      ) : null}
    </span>
  );
}

function Ligne({
  agent: a,
  enCours,
  onCocher,
  onModifier,
  onRemettreAZero,
}: {
  agent: EvaluateurDeLAgent;
  enCours: boolean;
  onCocher: () => void;
  onModifier: () => void;
  onRemettreAZero: () => void;
}) {
  // Transmise à la DCH, la fiche reste dans l'évaluation de l'année (ADR-0365).
  const fige = a.evalue && a.transmise;
  return (
    <Tr className={a.evalue ? undefined : 'text-ink-muted'}>
      <Td className="w-0 pr-0 text-center">
        <Checkbox
          checked={a.evalue}
          disabled={enCours || fige}
          onChange={onCocher}
          aria-label={`Évaluer ${a.prenom} ${a.nom} cette année`}
          title={
            fige
              ? 'Fiche transmise à la DCH'
              : a.evalue
                ? 'Décocher : hors de l’évaluation de l’année'
                : 'Cocher : à évaluer cette année'
          }
        />
      </Td>
      <Td>
        <span className={`block font-semibold ${a.evalue ? 'text-ink-strong' : 'text-ink-muted'}`}>
          {a.prenom} {a.nom}
        </span>
        <span className="font-mono text-[11px] tracking-tight text-ink-muted">{a.matricule}</span>
        {/* Sur un téléphone, l'évaluateur passe sous le nom. */}
        <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:hidden">
          {a.evalue ? <span className="text-[12px] text-ink-muted">Évaluateur :</span> : null}
          <Evaluateur agent={a} />
        </div>
      </Td>
      <Td className={a.evalue ? 'max-md:hidden' : 'text-ink-muted max-md:hidden'}>
        {a.direction}
        {/* Son département, son service ou son projet, sous la direction (ADR-0364). */}
        {a.unite && a.unite.type !== 'direction' ? (
          <span className="block text-[11.5px] text-ink-muted">{a.unite.nom}</span>
        ) : null}
      </Td>
      <Td className={a.evalue ? 'max-lg:hidden' : 'text-ink-muted max-lg:hidden'}>
        {a.organigramme ? nomDe(a.organigramme) : null}
      </Td>
      <Td className="max-sm:hidden">
        <Evaluateur agent={a} />
      </Td>
      <Td className="w-12 text-right whitespace-nowrap">
        {/* Décochée, la ligne n'a plus d'évaluateur à choisir ni de fiche à
            remettre à zéro ; recocher la case les rend (ADR-0365). */}
        {a.evalue ? (
          <BoutonsDeLaLigne agent={a} onModifier={onModifier} onRemettreAZero={onRemettreAZero} />
        ) : null}
      </Td>
    </Tr>
  );
}

/** Remettre à zéro une fiche commencée, modifier l'évaluateur. */
function BoutonsDeLaLigne({
  agent: a,
  onModifier,
  onRemettreAZero,
}: {
  agent: EvaluateurDeLAgent;
  onModifier: () => void;
  onRemettreAZero: () => void;
}) {
  return (
    <>
      {/* Seule une fiche commencée se remet à zéro (ADR-0271). */}
      {a.avancement ? (
        <button
          type="button"
          onClick={onRemettreAZero}
          aria-label={`Remettre à zéro la fiche de ${a.prenom} ${a.nom}`}
          title="Remettre à zéro"
          className={BOUTON_DE_LIGNE}
        >
          <Icon name="replay" size={17} />
        </button>
      ) : null}
      <button
        type="button"
        onClick={onModifier}
        disabled={a.transmise}
        aria-label={`Évaluateur de ${a.prenom} ${a.nom}`}
        title={a.transmise ? 'Fiche transmise à la DCH' : 'Modifier l’évaluateur'}
        className={BOUTON_DE_LIGNE}
      >
        <Icon name="edit" size={17} />
      </button>
    </>
  );
}

/**
 * Le choix de l'évaluateur d'un agent : tout agent en activité. Revenir à
 * l'organigramme rend la fiche au N+1 de l'organigramme. « Définir comme
 * N+1 » fait aussi de l'évaluateur le N+1 de l'organigramme, et place
 * l'agent dans son unité (ADR-0310).
 */
function FenetreEvaluateur({
  agent: a,
  onClose,
}: {
  agent: EvaluateurDeLAgent;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const actuel = evaluateurDe(a);
  const [choisi, setChoisi] = useState<AgentChoisi | null>(
    actuel ? { id: actuel.employeeId, nom: nomDe(actuel), matricule: actuel.matricule } : null,
  );
  const [commeN1, setCommeN1] = useState(false);
  // Un autre N+1 se définit ; le N+1 déjà en place range l'agent dans son
  // unité, quand l'agent n'y est pas (ADR-0364).
  const nouveauN1 = choisi !== null && choisi.id !== a.organigramme?.employeeId;
  const proposerN1 = nouveauN1 || (choisi !== null && a.uniteDuN1 !== null);
  const definirCommeN1 = commeN1 && proposerN1;
  // Ce que la case ferait de l'unité de l'agent, sous la personne choisie.
  const placement = useQuery({
    queryKey: [...CLE, 'placement', a.employeeId, choisi?.id ?? null],
    queryFn: () =>
      api<PlacementSousLeN1>(
        `/campagne/administration/evaluateurs/${a.employeeId}/placement?n1=${choisi!.id}`,
      ),
    enabled: nouveauN1,
  });
  const qui = `${a.prenom} ${a.nom}`;
  const effet = nouveauN1
    ? placement.data
      ? phraseDuPlacement(qui, placement.data, true)
      : null
    : a.uniteDuN1
      ? phraseDuPlacement(qui, { rejoint: a.uniteDuN1, reste: null, unite: a.unite }, false)
      : null;
  const enregistrer = useMutation({
    mutationFn: ({ id, n1 }: { id: string | null; n1: boolean }) =>
      api<AdministrationDeLaCampagne>(`/campagne/administration/evaluateurs/${a.employeeId}`, {
        method: 'PUT',
        body: { evaluateurEmployeeId: id, ...(n1 ? { definirCommeN1: true } : {}) },
      }),
    onSuccess: async (nouvelle) => {
      qc.setQueryData(CLE, nouvelle);
      await Promise.all([
        qc.invalidateQueries({ queryKey: CLE_CAMPAGNE, exact: true }),
        qc.invalidateQueries({ queryKey: [...CLE_CAMPAGNE, 'dch'] }),
      ]);
      onClose();
    },
  });
  const enCours = (id: string | null) => enregistrer.isPending && enregistrer.variables?.id === id;

  return (
    <Modal
      open
      onClose={onClose}
      title={`Évaluateur de ${a.prenom} ${a.nom}`}
      maxWidth="max-w-md"
      footer={
        <>
          {a.choisi && a.organigramme ? (
            <Button
              variant="secondary"
              className="mr-auto"
              loading={enCours(null)}
              onClick={() => enregistrer.mutate({ id: null, n1: false })}
            >
              Revenir à l’organigramme
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            disabled={!choisi || (choisi.id === actuel?.employeeId && !definirCommeN1)}
            loading={choisi ? enCours(choisi.id) : false}
            onClick={() => choisi && enregistrer.mutate({ id: choisi.id, n1: definirCommeN1 })}
          >
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
          <dt className="text-ink-muted">Matricule</dt>
          <dd className="font-mono tracking-tight text-ink-strong">{a.matricule}</dd>
          <dt className="text-ink-muted">Unité</dt>
          <dd className="text-ink-strong">{a.unite ? a.unite.nom : 'Aucune'}</dd>
          <dt className="text-ink-muted">N+1 dans l’organigramme</dt>
          <dd className="font-semibold text-ink-strong">
            {a.organigramme ? nomDe(a.organigramme) : 'Aucun'}
          </dd>
        </dl>
        <Field label="Évaluateur de la campagne" htmlFor="evaluateur" required>
          <ChoixDUnAgent
            id="evaluateur"
            agent={choisi}
            exclure={a.employeeId}
            onChoisir={setChoisi}
          />
        </Field>
        {proposerN1 ? (
          <div className="flex flex-col gap-1">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-ink-strong">
              <Checkbox checked={commeN1} onChange={(e) => setCommeN1(e.target.checked)} />
              {nouveauN1 ? 'Définir comme N+1' : 'Rejoindre l’unité de son N+1'}
            </label>
            {effet ? (
              <p className="pl-[26px] text-[12px] leading-snug text-ink-muted">{effet}</p>
            ) : null}
          </div>
        ) : null}
        {enregistrer.error ? <ErreurDuChoix erreur={enregistrer.error} /> : null}
      </div>
    </Modal>
  );
}

/**
 * Le refus du choix, en clair : ce qui bloque, puis ce qu'il faut faire,
 * sur deux lignes. Les règles de l'organigramme disent souvent les deux.
 */
function ErreurDuChoix({ erreur }: { erreur: Error }) {
  if (!(erreur instanceof ApiError)) {
    return (
      <p role="alert" className="text-[12px] text-danger">
        {messageDe(erreur)}
      </p>
    );
  }
  const { title, detail } = erreur.problem;
  return (
    <div role="alert" className="text-[12px] leading-relaxed text-danger">
      <p className="font-semibold">{title}</p>
      {detail && detail !== title ? <p>{detail}</p> : null}
    </div>
  );
}

/** Les agents de l'équipe nommés dans la fenêtre, au plus. */
const EQUIPE_NOMMEE = 6;

/**
 * Retirer un agent de l'évaluation de l'année (ADR-0365) : la fenêtre dit
 * ce que cela change, et les agents que la personne évalue, dont les fiches
 * attendent une autre personne. Recocher la case rend l'agent à
 * l'évaluation, sa fiche telle qu'elle était.
 */
function FenetreRetrait({
  agent: a,
  annee,
  equipe,
  onClose,
}: {
  agent: EvaluateurDeLAgent;
  annee: number;
  equipe: EvaluateurDeLAgent[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const retirer = useMutation({
    mutationFn: () => participer(a.employeeId, false),
    onSuccess: (nouvelle) => {
      apresLaParticipation(qc, nouvelle);
      onClose();
    },
  });
  const effets = [
    'Cette personne ne s’auto-évalue pas, et personne ne l’évalue cette année.',
    'Son compte reste fermé pendant la campagne : aucun code de connexion ne part à son adresse, et ses sessions ouvertes se ferment.',
    a.avancement
      ? `Sa fiche, au stade « ${LIBELLES_DE_L_AVANCEMENT[a.avancement]} », est gardée telle quelle.`
      : null,
  ].filter((l): l is string => l !== null);
  const nommes = equipe.slice(0, EQUIPE_NOMMEE);
  const autres = equipe.length - nommes.length;

  return (
    <Modal
      open
      onClose={onClose}
      title={`Retirer ${a.prenom} ${a.nom} de l’évaluation ${annee} ?`}
      subtitle="Recocher la case annule le retrait."
      maxWidth="max-w-lg"
      footer={
        <>
          {retirer.error ? (
            <MessageEnLigne className="min-w-0 flex-1 text-xs">
              {messageDe(retirer.error)}
            </MessageEnLigne>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="danger" loading={retirer.isPending} onClick={() => retirer.mutate()}>
            Retirer de l’évaluation
          </Button>
        </>
      }
    >
      <ModalSection title="Ce qui change">
        <ul className="flex flex-col gap-1.5 text-[12.5px] text-ink">
          {effets.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <Icon name="close" size={14} className="mt-0.5 shrink-0 text-ink-muted" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </ModalSection>
      {equipe.length > 0 ? (
        <ModalSection title={`Les agents que cette personne évalue (${equipe.length})`}>
          <p className="mb-2 text-[12.5px] leading-snug text-ink">
            Leurs fiches attendent une autre personne pour les évaluer, à désigner depuis leur
            ligne, où « À remplacer » s’affiche.
          </p>
          <ul className="flex flex-col gap-1 text-[12.5px] text-ink-strong">
            {nommes.map((x) => (
              <li key={x.employeeId} className="flex items-baseline gap-2">
                <span className="font-semibold">
                  {x.prenom} {x.nom}
                </span>
                <span className="font-mono text-[11px] tracking-tight text-ink-muted">
                  {x.matricule}
                </span>
              </li>
            ))}
            {autres > 0 ? (
              <li className="text-ink-muted">
                et {autres} autre{autres > 1 ? 's' : ''}
              </li>
            ) : null}
          </ul>
        </ModalSection>
      ) : null}
    </Modal>
  );
}

/**
 * Remettre à zéro la fiche d'un agent (ADR-0271) : ce que la campagne y a
 * écrit s'efface, et la fiche repart de l'auto-évaluation. Comme pour vider
 * l'import, la fenêtre dit ce qui part et ce qui reste, et demande un mot à
 * taper.
 */
function FenetreRemiseAZero({
  agent: a,
  onClose,
}: {
  agent: EvaluateurDeLAgent;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [saisie, setSaisie] = useState('');
  const remettre = useMutation({
    mutationFn: () =>
      api<AdministrationDeLaCampagne>(
        `/campagne/administration/fiches/${a.employeeId}/remise-a-zero`,
        { method: 'POST' },
      ),
    onSuccess: (nouvelle) => {
      qc.setQueryData(CLE, nouvelle);
      // Les pages de la campagne relisent la fiche.
      void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE });
      onClose();
    },
  });
  const rang = a.avancement ? RANG[a.avancement] : 0;
  const efface = [
    'L’auto-évaluation',
    rang >= RANG.evaluation_commencee
      ? 'L’évaluation du N+1, avec la partie réservée à la hiérarchie'
      : null,
    rang >= RANG.validee ? 'La validation par l’agent, et les commentaires du N+2' : null,
    rang >= RANG.transmise_a_la_dch ? 'La transmission à la DCH' : null,
  ].filter((l): l is string => l !== null);
  const reste = [
    'Les objectifs de l’année',
    'L’évaluateur de la campagne',
    'Les dates de la campagne et le compte de l’agent',
    'La trace de la remise à zéro, dans le journal d’audit',
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={`Remettre à zéro la fiche de ${a.prenom} ${a.nom} ?`}
      subtitle="Cette action ne peut pas être annulée."
      maxWidth="max-w-lg"
      footer={
        <>
          {remettre.error ? (
            <MessageEnLigne className="min-w-0 flex-1 text-xs">
              {messageDe(remettre.error)}
            </MessageEnLigne>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            disabled={saisie.trim().toUpperCase() !== MOT_DE_LA_REMISE_A_ZERO}
            loading={remettre.isPending}
            onClick={() => remettre.mutate()}
          >
            Remettre à zéro
          </Button>
        </>
      }
    >
      <ModalSection title="La fiche">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
          <dt className="text-ink-muted">Matricule</dt>
          <dd className="font-mono tracking-tight text-ink-strong">{a.matricule}</dd>
          <dt className="text-ink-muted">Avancement</dt>
          <dd className="font-semibold text-ink-strong">
            {a.avancement ? LIBELLES_DE_L_AVANCEMENT[a.avancement] : null}
          </dd>
        </dl>
      </ModalSection>

      <ModalSection title="Ce qui sera effacé">
        <ul className="flex flex-col gap-1.5 text-[12.5px] text-ink">
          {efface.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <Icon name="close" size={14} className="mt-0.5 shrink-0 text-danger" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </ModalSection>

      <ModalSection title="Ce qui reste">
        <ul className="flex flex-col gap-1.5 text-[12.5px] text-ink">
          {reste.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <Icon name="check" size={14} className="mt-0.5 shrink-0 text-ink-muted" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </ModalSection>

      <ModalSection title="Confirmation">
        <label
          htmlFor="remise-a-zero"
          className="mb-2 block text-[12.5px] font-medium text-ink-strong"
        >
          Tapez <span className="font-mono font-bold">{MOT_DE_LA_REMISE_A_ZERO}</span> pour
          confirmer
        </label>
        <Input
          id="remise-a-zero"
          autoComplete="off"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder={MOT_DE_LA_REMISE_A_ZERO}
        />
      </ModalSection>
    </Modal>
  );
}

/**
 * Réinitialiser toute la campagne de l'année (ADR-0455) : chaque fiche
 * commencée repart de zéro, pour tout le monde, comme avec la commande
 * pnpm campagne:reinitialiser (ADR-0270). La fenêtre compte les fiches par
 * étape, dit ce qui part et ce qui reste, prévient quand la période
 * d'auto-évaluation est passée, et demande un mot à taper.
 */
function FenetreReinitialisation({
  vue: v,
  onClose,
  onFaite,
}: {
  vue: AdministrationDeLaCampagne;
  onClose: () => void;
  /** Avec le nombre de fiches que l'API a remises à zéro. */
  onFaite: (fiches: number) => void;
}) {
  const qc = useQueryClient();
  const [saisie, setSaisie] = useState('');
  const reinitialiser = useMutation({
    mutationFn: () =>
      api<CampagneReinitialisee>('/campagne/administration/reinitialisation', {
        method: 'POST',
        // L'année affichée : si la campagne en a changé, l'API refuse.
        body: { annee: v.annee } satisfies ReinitialisationDeLaCampagne,
      }),
    onSuccess: (r) => {
      qc.setQueryData(CLE, r.administration);
      // Les pages de la campagne relisent leurs fiches.
      void qc.invalidateQueries({ queryKey: CLE_CAMPAGNE });
      onFaite(r.fiches);
    },
  });
  const commencees = v.agents.filter((a) => a.avancement !== null);
  const parEtape = (Object.keys(RANG) as AvancementDeLaFiche[])
    .map((etape) => ({ etape, n: commencees.filter((a) => a.avancement === etape).length }))
    .filter((e) => e.n > 0);
  const efface = [
    'Les auto-évaluations, brouillons compris',
    'Les évaluations des N+1, avec la partie réservée à la hiérarchie',
    'Les validations et les commentaires des agents, ceux des N+2',
    'Les transmissions à la DCH',
    'L’évaluation des capacités managériales des directeurs, brouillons compris',
    'Les notifications de la campagne, dans les cloches',
  ];
  const reste = [
    'Le personnel et l’organigramme',
    'Les objectifs de l’année',
    'Qui évalue qui : les évaluateurs, et les agents hors évaluation',
    'Les dates de la campagne et les comptes',
    'La trace de chaque fiche effacée, dans le journal d’audit',
  ];
  const confirme = plat(saisie.trim()) === plat(MOT_DE_LA_REINITIALISATION);

  return (
    <Modal
      open
      onClose={onClose}
      title={`Réinitialiser la campagne ${v.annee} ?`}
      subtitle="Cette action ne peut pas être annulée."
      maxWidth="max-w-lg"
      footer={
        <>
          {reinitialiser.error ? (
            <MessageEnLigne className="min-w-0 flex-1 text-xs">
              {messageDe(reinitialiser.error)}
            </MessageEnLigne>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            disabled={!confirme}
            loading={reinitialiser.isPending}
            onClick={() => reinitialiser.mutate()}
          >
            Réinitialiser la campagne
          </Button>
        </>
      }
    >
      {autoPassee(v) ? (
        <Encart ton="attention">
          La période d’auto-évaluation est passée : sans nouvelles dates, personne ne pourra refaire
          la sienne. Après la réinitialisation, reportez les dates de l’évaluation.
        </Encart>
      ) : null}

      <ModalSection
        title={`Les fiches de ${v.annee}`}
        extra={
          commencees.length > 0 ? (
            <span className="text-[12px] font-semibold text-ink-strong tabular-nums">
              {commencees.length} commencée{commencees.length > 1 ? 's' : ''}
            </span>
          ) : null
        }
      >
        {parEtape.length === 0 ? (
          <p className="text-[12.5px] text-ink-muted">
            Aucune fiche n’est commencée : aucune ne sera effacée.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-[12.5px]">
            {parEtape.map(({ etape, n }) => (
              <li key={etape} className="flex items-baseline justify-between gap-3">
                <span className="text-ink">{LIBELLES_DE_L_AVANCEMENT[etape]}</span>
                <span className="font-semibold text-ink-strong tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </ModalSection>

      <ModalSection title="Ce qui sera effacé, pour tout le monde">
        <ul className="flex flex-col gap-1.5 text-[12.5px] text-ink">
          {efface.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <Icon name="close" size={14} className="mt-0.5 shrink-0 text-danger" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </ModalSection>

      <ModalSection title="Ce qui reste">
        <ul className="flex flex-col gap-1.5 text-[12.5px] text-ink">
          {reste.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <Icon name="check" size={14} className="mt-0.5 shrink-0 text-ink-muted" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </ModalSection>

      <ModalSection title="Confirmation">
        <label
          htmlFor="reinitialisation"
          className="mb-2 block text-[12.5px] font-medium text-ink-strong"
        >
          Tapez <span className="font-mono font-bold">{MOT_DE_LA_REINITIALISATION}</span> pour
          confirmer
        </label>
        <Input
          id="reinitialisation"
          autoComplete="off"
          spellCheck={false}
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder={MOT_DE_LA_REINITIALISATION}
        />
      </ModalSection>
    </Modal>
  );
}
