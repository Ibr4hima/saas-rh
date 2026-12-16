'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  createOrgUnitSchema,
  nomAbrege,
  ORG_UNIT_PARENT_TYPES,
  ORG_UNIT_ROOT_TYPES,
  orgUnitLabel,
  type ConsequencesHierarchie,
  type CreateOrgUnitInput,
  type MyEmployeeView,
  type OrgUnitMember,
  type OrgUnitType,
  type OrgUnitView,
  peut,
  uniteAvecArticle,
} from '@teranga/contracts';
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  cn,
  DataBlock,
  DataGrid,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
} from '@teranga/ui';
import { api, ApiError } from '../../../lib/api';
import { useMe } from '../../../lib/hooks';
import { ChoixDUnAgent } from '../../../components/choix-d-un-agent';
import { aDesConsequences, ListeConsequences } from '../../../components/consequences-hierarchie';
import {
  DEVENIR_INITIAL,
  DevenirDeLAncien,
  lireLeDevenir,
  type Devenir,
} from '../../../components/devenir-de-l-ancien';
import { useEspace } from '../../../components/espace';
import { Icon } from '../../../components/icons';
import { Modal } from '../../../components/modal';
import { Organigramme } from '../../../components/organigramme';
import { CartePleine, Page } from '../../../components/gabarit';

/**
 * « Direction Financière › Service Comptabilité » : les noms d'unités ne sont
 * uniques QU'ENTRE SŒURS, donc deux « Service Comptabilité » sous deux
 * directions différentes sont légitimes — et indiscernables dans un menu plat.
 */
function pathLabel(units: OrgUnitView[], u: OrgUnitView): string {
  const parent = u.parentId ? units.find((p) => p.id === u.parentId) : null;
  return parent ? `${orgUnitLabel(parent)} › ${orgUnitLabel(u)}` : orgUnitLabel(u);
}

/** Tout le sous-arbre d'une unité, elle comprise. */
function sousArbre(units: OrgUnitView[], id: string): Set<string> {
  const dedans = new Set([id]);
  let bouge = true;
  while (bouge) {
    bouge = false;
    for (const u of units) {
      if (u.parentId && dedans.has(u.parentId) && !dedans.has(u.id)) {
        dedans.add(u.id);
        bouge = true;
      }
    }
  }
  return dedans;
}

/**
 * Parents possibles pour un type donné.
 *
 * Depuis qu'une direction peut relever d'une autre, la liste doit écarter le
 * SOUS-ARBRE de l'unité déplacée : se ranger sous sa propre fille ferait une
 * boucle. Le serveur la refuse, mais une option qu'on ne peut pas choisir n'a
 * rien à faire dans un menu.
 */
/**
 * Les membres d'une unité, et qui peut en prendre la tête : ce que la fiche
 * charge. Les mêmes requêtes servent au préchargement depuis l'organigramme et
 * à la fiche ; chargées depuis moins de trente secondes, elles ne se relancent
 * pas à l'ouverture.
 */
const membresDe = (id: string) => ({
  queryKey: ['org-unit-members', id],
  queryFn: () => api<OrgUnitMember[]>(`/org-units/${id}/members`),
  staleTime: 30_000,
});
const responsablesPossiblesDe = (id: string) => ({
  queryKey: ['org-unit-eligible-managers', id],
  queryFn: () => api<OrgUnitMember[]>(`/org-units/${id}/eligible-managers`),
  staleTime: 30_000,
});

/** Au plus ce délai avant d'ouvrir une fiche dont les membres ne sont pas encore là. */
const ATTENTE_MAX_DE_LA_FICHE = 300;

function parentOptions(units: OrgUnitView[], type: OrgUnitType, excludeId?: string) {
  const allowed = ORG_UNIT_PARENT_TYPES[type];
  const interdits = excludeId ? sousArbre(units, excludeId) : new Set<string>();
  return units.filter((u) => !interdits.has(u.id) && allowed.includes(u.unitType as OrgUnitType));
}

/** Le type le plus naturel pour une unité rattachée à celle-ci. */
function typeEnfantPropose(parent: OrgUnitView): OrgUnitType {
  if (parent.unitType === 'direction') return 'department';
  return 'service';
}

export default function OrganisationPage() {
  const me = useMe();
  const router = useRouter();
  // Page des deux espaces : on la modifie, et on ouvre les dossiers depuis
  // elle, côté Gestion RH ; dans « Mon espace », on la consulte.
  const gestion = useEspace() === 'gestion';
  const canManage = gestion && peut(me.data, 'organigramme');
  // Ouvrir la fiche d'un agent depuis l'organigramme : qui consulte les dossiers.
  const isStaff = gestion && peut(me.data, 'personnel.consulter');
  const parametres = useSearchParams();
  // L'unité peut être désignée par l'URL (?unite=<id>) : c'est ainsi que le
  // tableau de bord ouvre l'organigramme directement sur elle.
  const uniteUrl = parametres.get('unite');
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /**
   * La fiche se charge dès qu'on approche du bloc, et ne s'ouvre qu'une fois
   * ses membres connus (au plus 300 ms d'attente) : elle apparaît entière, sans
   * grandir sous les yeux. Une autre unité choisie entre-temps l'emporte.
   */
  const precharger = (id: string) => {
    void queryClient.prefetchQuery(membresDe(id));
    if (canManage) void queryClient.prefetchQuery(responsablesPossiblesDe(id));
  };
  const derniereOuverture = useRef(0);
  const ouvrir = async (id: string) => {
    const n = ++derniereOuverture.current;
    precharger(id);
    await Promise.race([
      queryClient.ensureQueryData(membresDe(id)).catch(() => null),
      new Promise((fini) => setTimeout(fini, ATTENTE_MAX_DE_LA_FICHE)),
    ]);
    if (n === derniereOuverture.current) setSelectedId(id);
  };
  useEffect(() => {
    if (uniteUrl) void ouvrir(uniteUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uniteUrl]);
  const fermerPanneau = () => {
    derniereOuverture.current++;
    setSelectedId(null);
    if (uniteUrl) router.replace('/organisation');
  };
  /** Unité en cours de création depuis le « + » d'un bloc : le parent visé. */
  const [creation, setCreation] = useState<{ parent: OrgUnitView | null } | null>(null);
  // L'autre porte d'entrée passe par l'URL (?nouvelle) : le bouton vit dans
  // l'en-tête, qui appartient à la coquille et ne connaît pas cet écran.
  const creationRacine = parametres.get('nouvelle') !== null && canManage;
  const fermerCreation = () => {
    setCreation(null);
    if (creationRacine) router.replace('/organisation');
  };

  const units = useQuery({
    queryKey: ['org-units'],
    queryFn: () => api<OrgUnitView[]>('/org-units'),
  });
  const liste = units.data ?? [];
  const selected = liste.find((u) => u.id === selectedId) ?? null;

  return (
    <Page canevas>
      {/* Ni titre ni bouton ici : la barre supérieure porte déjà le nom de
          l'écran et son unique geste. Les répéter faisait lire deux fois la
          même chose avant d'atteindre l'organigramme. */}
      <CartePleine etiree>
        {units.isLoading ? (
          <CardContent className="min-h-0 flex-1 py-6">
            <Skeleton className="h-full" />
          </CardContent>
        ) : liste.length === 0 ? (
          <EmptyState
            className="min-h-0 flex-1 py-14"
            icon={<Icon name="family_history" size={22} />}
            title="Aucune unité pour le moment"
            description="Commencez par la Direction Générale, puis rattachez-lui les directions métier."
          />
        ) : (
          <Organigramme
            unites={liste}
            selectionId={selectedId}
            actions={{
              onOuvrir: (u) => void ouvrir(u.id),
              onApprocher: (u) => precharger(u.id),
              ...(canManage ? { onAjouter: (parent: OrgUnitView) => setCreation({ parent }) } : {}),
            }}
          />
        )}
      </CartePleine>

      {selected ? (
        <UnitPanel
          key={selected.id}
          unit={selected}
          units={liste}
          canManage={canManage}
          isStaff={isStaff}
          onClose={fermerPanneau}
        />
      ) : null}

      {creation || creationRacine ? (
        <FenetreNouvelleUnite
          units={liste}
          parent={creation?.parent ?? null}
          onClose={fermerCreation}
        />
      ) : null}
    </Page>
  );
}

/** La fiche d'une unité : ses faits, son responsable, ses membres. */
function UnitPanel({
  unit,
  units,
  canManage,
  isStaff,
  onClose,
}: {
  unit: OrgUnitView;
  units: OrgUnitView[];
  canManage: boolean;
  isStaff: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const me = useMe();
  // La DCH et qui la dirige : l'administrateur seul les désigne — qui la
  // dirige a toutes les habilitations.
  const estAdmin = me.data?.role === 'admin';
  // Personne ne se désigne soi-même responsable.
  const moi = useQuery({
    queryKey: ['me-employee'],
    queryFn: () => api<MyEmployeeView>('/me/employee'),
    retry: false,
    enabled: canManage && !estAdmin,
  });
  const [managerId, setManagerId] = useState(unit.managerEmployeeId ?? '');
  // Au sommet, le DGA se désigne à côté du DG (ADR-0126). Le DGA qui prend
  // la tête quitte sa place : le choix suit.
  const adjointEnPlace = unit.adjoint?.employeeId ?? '';
  const [adjointId, setAdjointId] = useState(adjointEnPlace);
  useEffect(() => setAdjointId(adjointEnPlace), [adjointEnPlace]);
  // Sans responsable, l'intérim (ADR-0362) : la case « Intérimaire » ouvre
  // la recherche dans tout le personnel ; décochée, la case y met fin.
  const interimEnPlace = unit.interim?.employeeId ?? null;
  const [enInterim, setEnInterim] = useState(Boolean(interimEnPlace));
  const [interimId, setInterimId] = useState<string | null>(interimEnPlace);
  useEffect(() => {
    setEnInterim(Boolean(interimEnPlace));
    setInterimId(interimEnPlace);
  }, [interimEnPlace]);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const [depuis, setDepuis] = useState(aujourdhui);
  const [devenir, setDevenir] = useState<Devenir>(DEVENIR_INITIAL);
  const [devenirAdjoint, setDevenirAdjoint] = useState<Devenir>(DEVENIR_INITIAL);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(unit.name);
  const [unitType, setUnitType] = useState<OrgUnitType>(unit.unitType as OrgUnitType);
  const [parentId, setParentId] = useState(unit.parentId ?? '');
  const [shortName, setShortName] = useState(unit.shortName ?? '');
  const [personnel, setPersonnel] = useState(unit.directionDuPersonnel);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reassignTo, setReassignTo] = useState('');
  // Le sommet ne se propose qu'à lui-même, ou quand il n'y en a pas encore.
  const sommetLibre =
    ORG_UNIT_ROOT_TYPES.includes(unitType) &&
    (unit.sommet || !units.some((u) => u.sommet && u.id !== unit.id));

  // ——— Toute modification passe d'abord par l'aperçu : le serveur la joue
  // puis l'annule, et dit ce qu'elle changerait dans la chaîne hiérarchique.
  // Les rattachements que la règle fait d'elle-même (un directeur relève du
  // DG…) ne se confirment pas : c'est la logique, on enregistre aussitôt. On
  // n'attend une confirmation que si l'opération laisserait des rattachements
  // à revoir. Rien ne s'affiche après coup : l'unité montre son nouvel état.
  type Corps = Record<string, unknown>;
  const [apercu, setApercu] = useState<{
    corps: Corps;
    consequences: ConsequencesHierarchie;
  } | null>(null);
  const [verification, setVerification] = useState(false);

  const appliquer = useMutation({
    mutationFn: (corps: Corps) =>
      api<ConsequencesHierarchie>(`/org-units/${unit.id}`, { method: 'PATCH', body: corps }),
    onSuccess: () => {
      setError(null);
      setEditing(false);
      setApercu(null);
      setDepuis(new Date().toISOString().slice(0, 10));
      setDevenir(DEVENIR_INITIAL);
      setDevenirAdjoint(DEVENIR_INITIAL);
      void queryClient.invalidateQueries({ queryKey: ['org-units'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['hierarchie-controle'] });
      // Désigné, le responsable est affecté à l'unité : les membres et les
      // candidats changent, ici comme dans l'unité qu'il quitte.
      void queryClient.invalidateQueries({ queryKey: ['org-unit-members'] });
      void queryClient.invalidateQueries({ queryKey: ['org-unit-eligible-managers'] });
      void queryClient.invalidateQueries({ queryKey: ['org-unit-interimaires'] });
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible.'),
  });

  const verifierPuisAppliquer = async (corps: Corps) => {
    setError(null);
    setVerification(true);
    try {
      const consequences = await api<ConsequencesHierarchie>(`/org-units/${unit.id}/apercu`, {
        method: 'POST',
        body: corps,
      });
      if (consequences.aRevoir.length > 0) setApercu({ corps, consequences });
      else appliquer.mutate(corps);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    } finally {
      setVerification(false);
    }
  };

  const corpsEdition = (): Corps => ({
    name,
    unitType,
    parentId: parentId || null,
    shortName: aUnAcronyme(unitType) ? shortName.trim() || null : null,
    ...(personnel !== unit.directionDuPersonnel
      ? { directionDuPersonnel: unitType === 'direction' && personnel }
      : {}),
  });

  const remove = useMutation({
    mutationFn: () =>
      api(`/org-units/${unit.id}${reassignTo ? `?reassignTo=${reassignTo}` : ''}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['org-units'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['hierarchie-controle'] });
      void queryClient.invalidateQueries({ queryKey: ['org-unit-members'] });
      onClose();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Suppression impossible.'),
  });

  const members = useQuery(membresDe(unit.id));
  // Le responsable se choisit dans la direction de l'unité : proposer tout le
  // tenant, c'était offrir des noms que le serveur refuse, et faire découvrir
  // la règle par un 422. Même principe que pour le rattachement.
  const eligible = useQuery({ ...responsablesPossiblesDe(unit.id), enabled: canManage });
  // L'intérim se cherche dans tout le personnel, quelle que soit la direction.
  const interimaires = useQuery({
    queryKey: ['org-unit-interimaires', unit.id],
    queryFn: () => api<OrgUnitMember[]>(`/org-units/${unit.id}/interimaires-possibles`),
    enabled: canManage && enInterim,
  });
  const agentsInterimaires = useMemo(
    () =>
      (interimaires.data ?? [])
        .filter((e) => e.employeeId !== moi.data?.employeeId)
        .map((e) => ({
          cle: e.employeeId,
          nom: nomAbrege(e.givenName, e.familyName),
          detail: [e.employeeNumber, e.positionTitle, e.unite].filter(Boolean).join(' · '),
        })),
    [interimaires.data, moi.data?.employeeId],
  );
  const interimVoulu = enInterim ? interimId : null;
  const changeInterim = !unit.sommet && interimVoulu !== interimEnPlace;

  // La passation s'écrit dans les affectations : le nouveau prend ses
  // fonctions à une date, au plus tôt le début de son affectation en cours ;
  // l'ancien, encore en activité, devient ce jour-là ce qu'on décide
  // (ADR-0038).
  const change = (unit.managerEmployeeId ?? '') !== managerId;
  const candidat = (eligible.data ?? []).find((e) => e.employeeId === managerId);
  const ancienAPlacer = change && Boolean(unit.managerEmployeeId) && unit.managerDepuis !== null;
  const dater = change && (Boolean(managerId) || ancienAPlacer);
  const depuisMin = [candidat?.depuis ?? '', ancienAPlacer ? (unit.managerDepuis ?? '') : '']
    .sort()
    .at(-1);
  const devenirLu = ancienAPlacer
    ? lireLeDevenir(devenir, {
        quittee: unit,
        unites: units,
        ancienId: unit.managerEmployeeId!,
        depuis,
        min: unit.managerDepuis,
      })
    : null;
  const passationPrete =
    (!dater || (depuis >= (depuisMin ?? '') && depuis <= aujourdhui)) &&
    (!ancienAPlacer || Boolean(devenirLu?.corps));

  // La même passation pour la direction générale adjointe : une désignation
  // à la fois, la date et le devenir valent pour celle qui change.
  const changeAdjoint = unit.sommet && adjointEnPlace !== adjointId;
  const candidatAdjoint = (eligible.data ?? []).find((e) => e.employeeId === adjointId);
  const ancienAdjoint = changeAdjoint ? unit.adjoint : null;
  const daterAdjoint = changeAdjoint && (Boolean(adjointId) || Boolean(ancienAdjoint));
  const depuisMinAdjoint = [candidatAdjoint?.depuis ?? '', ancienAdjoint?.depuis ?? '']
    .sort()
    .at(-1);
  const devenirAdjointLu = ancienAdjoint
    ? lireLeDevenir(devenirAdjoint, {
        quittee: unit,
        unites: units,
        ancienId: ancienAdjoint.employeeId,
        depuis,
        min: ancienAdjoint.depuis,
      })
    : null;
  const passationAdjointPrete =
    (!daterAdjoint || (depuis >= (depuisMinAdjoint ?? '') && depuis <= aujourdhui)) &&
    (!ancienAdjoint || Boolean(devenirAdjointLu?.corps));
  // Les titres du sommet suivent le genre de qui les porte ; vacants, ils
  // disent la fonction.
  const titreDuDG = unit.managerGender === 'female' ? 'Directrice Générale' : 'Directeur Général';
  const titreDuDGA =
    unit.adjoint?.genre === 'female' ? 'Directrice Générale Adjointe' : 'Directeur Général Adjoint';
  const responsable = unit.managerShortName ? (
    <>
      {unit.managerShortName}
      {unit.managerNumber ? <span className="text-ink-muted"> · {unit.managerNumber}</span> : null}
    </>
  ) : null;

  // Ce que la dissolution rendrait faux, selon l'unité d'accueil choisie.
  const apercuDissolution = useQuery({
    queryKey: ['org-unit-apercu-suppression', unit.id, reassignTo],
    queryFn: () =>
      api<ConsequencesHierarchie>(
        `/org-units/${unit.id}/apercu-suppression${reassignTo ? `?reassignTo=${reassignTo}` : ''}`,
        { method: 'POST' },
      ),
    enabled: canManage && confirmDelete,
  });

  const direction = unit.unitType === 'direction';
  const parents = parentOptions(units, unitType, unit.id);
  // Où l'unité se range ; le sommet ne le dit pas, il ne se range sous rien.
  const parent = units.find((u) => u.id === unit.parentId);
  const rattachement = parent
    ? `Rattachée ${uniteAvecArticle('à', parent, orgUnitLabel(parent))}`
    : unit.sommet
      ? null
      : 'Non rattachée : à rattacher à la Direction Générale';

  return (
    <Modal
      open
      onClose={onClose}
      avatar={
        <span
          className={cn(
            'flex size-11 items-center justify-center rounded-bloc',
            direction ? 'bg-primary/[0.10] text-primary' : 'bg-bg text-ink-muted',
          )}
        >
          <Icon
            name={direction ? 'family_history' : unit.unitType === 'project' ? 'flag' : 'group'}
            size={20}
          />
        </span>
      }
      title={unit.name}
      // Le nom dit déjà le type (« Département Études ») : dessous, le sigle
      // et le rattachement seulement.
      subtitle={
        unit.shortName || rattachement ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-muted">
            {unit.shortName ? (
              <span className="font-mono font-semibold">{unit.shortName}</span>
            ) : null}
            {unit.shortName && rattachement ? <span>·</span> : null}
            {rattachement ? <span>{rattachement}</span> : null}
          </span>
        ) : undefined
      }
      maxWidth="max-w-2xl"
      footer={
        canManage && !editing && !confirmDelete ? (
          <div className="flex w-full items-center justify-between gap-3">
            {/* Le sommet ne se dissout pas : sans lui, plus de directeur
                général. On le renomme au besoin. */}
            {unit.sommet ? (
              <span />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setConfirmDelete(true);
                }}
                className="text-[12px] font-semibold text-danger transition-colors hover:text-danger/80"
              >
                Supprimer l’unité
              </button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setError(null);
                setEditing(true);
              }}
            >
              Modifier
            </Button>
          </div>
        ) : null
      }
    >
      {apercu ? (
        <Card className="border-primary/30">
          <CardContent className="flex flex-col gap-3 py-4">
            <p className="text-[13px] font-bold text-ink-strong">Avant de valider</p>
            <ListeConsequences consequences={apercu.consequences} />
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={appliquer.isPending}
                onClick={() => appliquer.mutate(apercu.corps)}
              >
                Confirmer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setApercu(null)}>
                Annuler
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {editing ? (
        <Card>
          <CardContent className="flex flex-col gap-3 py-4">
            <Field label="Nom" htmlFor={`edit-name-${unit.id}`} required>
              <Input
                id={`edit-name-${unit.id}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field
              label="Type"
              htmlFor={`edit-type-${unit.id}`}
              required
              hint={unit.sommet ? 'L’unité au sommet doit être une direction.' : undefined}
            >
              <Select
                id={`edit-type-${unit.id}`}
                value={unitType}
                disabled={unit.sommet}
                onChange={(e) => {
                  const next = e.target.value as OrgUnitType;
                  setUnitType(next);
                  // Changer de type invalide le rattachement : un parent
                  // valable pour un service ne l'est pas pour une direction.
                  setParentId('');
                }}
              >
                <option value="direction">Direction</option>
                <option value="department">Département</option>
                <option value="service">Service</option>
                <option value="project">Projet</option>
              </Select>
            </Field>
            <Field
              label="Rattachée à"
              htmlFor={`edit-parent-${unit.id}`}
              hint={
                unit.sommet
                  ? 'La Direction Générale est au sommet de l’organigramme : toutes les directions lui sont rattachées.'
                  : sommetLibre
                    ? 'Laissez vide pour une unité au sommet de l’organigramme.'
                    : undefined
              }
              required={!sommetLibre}
            >
              <Select
                id={`edit-parent-${unit.id}`}
                value={parentId}
                disabled={unit.sommet}
                onChange={(e) => setParentId(e.target.value)}
              >
                <option value="">{sommetLibre ? 'Au sommet' : 'Choisir'}</option>
                {parents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {pathLabel(units, u)}
                  </option>
                ))}
              </Select>
            </Field>
            {aUnAcronyme(unitType) ? (
              <Field
                label="Acronyme"
                htmlFor={`edit-short-${unit.id}`}
                required={unitType === 'direction'}
                hint={unitType === 'project' ? AIDE_ACRONYME_DU_PROJET : undefined}
              >
                <Input
                  id={`edit-short-${unit.id}`}
                  value={shortName}
                  maxLength={12}
                  placeholder={unitType === 'project' ? 'PDT/SL' : 'DCH'}
                  onChange={(e) => setShortName(e.target.value.toUpperCase())}
                />
              </Field>
            ) : null}
            {unitType === 'direction' && estAdmin ? (
              <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px]">
                <Checkbox
                  className="mt-0.5"
                  checked={personnel}
                  onChange={(e) => setPersonnel(e.target.checked)}
                />
                <span>
                  <span className="font-semibold text-ink-strong">Direction du personnel</span>
                  <span className="block text-ink-muted">
                    Cette direction traite les demandes des agents, dont les congés une fois visés
                    par le N+1. La personne qui la dirige a toutes les habilitations de la DCH. Une
                    seule direction peut avoir ce rôle : la cocher ici le retire à l’autre.
                  </span>
                </span>
              </label>
            ) : null}
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={verification || appliquer.isPending}
                disabled={!name.trim() || (unitType === 'direction' && !shortName.trim())}
                onClick={() => void verifierPuisAppliquer(corpsEdition())}
              >
                Enregistrer
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setError(null);
                  setName(unit.name);
                  setUnitType(unit.unitType as OrgUnitType);
                  setParentId(unit.parentId ?? '');
                  setShortName(unit.shortName ?? '');
                }}
              >
                Annuler
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {confirmDelete ? (
        <Card className="border-danger/30">
          <CardContent className="flex flex-col gap-3 py-4">
            <p className="text-[12.5px] text-danger">
              Supprimer « {unit.name} » ? L’unité sera retirée de l’organigramme, mais restera
              visible dans l’historique des affectations.
            </p>
            {unit.attachedEmployees > 0 ? (
              <Field
                label="Réaffecter les membres à"
                htmlFor={`reassign-${unit.id}`}
                hint="Facultatif. Les agents suspendus et les affectations à venir sont aussi concernés."
              >
                <Select
                  id={`reassign-${unit.id}`}
                  value={reassignTo}
                  onChange={(e) => setReassignTo(e.target.value)}
                >
                  <option value="">Aucune (les laisser sans unité)</option>
                  {units
                    .filter((u) => u.id !== unit.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {pathLabel(units, u)}
                      </option>
                    ))}
                </Select>
              </Field>
            ) : null}
            {/* Détacher n'est pas refusé, mais cela ne doit pas se faire par
                surprise : on dit combien de personnes y perdent leur unité, et
                ce qu'elles gardent. */}
            {unit.attachedEmployees > 0 && !reassignTo ? (
              <p className="rounded-md bg-warning-soft px-3 py-2 text-[12px] text-warning">
                {unit.attachedEmployees === 1
                  ? '1 personne n’aura plus d’unité de rattachement : son poste, son dossier et son historique sont conservés, et vous pourrez la rattacher ailleurs depuis sa fiche.'
                  : `${unit.attachedEmployees} personnes n’auront plus d’unité de rattachement : leur poste, leur dossier et leur historique sont conservés, et vous pourrez les rattacher ailleurs depuis leur fiche.`}
              </p>
            ) : null}
            {apercuDissolution.data && aDesConsequences(apercuDissolution.data) ? (
              <ListeConsequences consequences={apercuDissolution.data} />
            ) : null}
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                loading={remove.isPending}
                onClick={() => remove.mutate()}
              >
                Confirmer la suppression
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setConfirmDelete(false);
                  setError(null);
                }}
              >
                Annuler
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="py-4">
          <DataGrid>
            {unit.sommet ? (
              <>
                <DataBlock label={titreDuDG}>{responsable}</DataBlock>
                <DataBlock label={titreDuDGA}>
                  {unit.adjoint ? (
                    <>
                      {unit.adjoint.nomAbrege}
                      <span className="text-ink-muted"> · {unit.adjoint.matricule}</span>
                    </>
                  ) : null}
                </DataBlock>
              </>
            ) : (
              <>
                <DataBlock label="Effectif">
                  {unit.headcount} {unit.headcount > 1 ? 'personnes' : 'personne'}
                </DataBlock>
                {!unit.managerEmployeeId && unit.interim ? (
                  <DataBlock label="Responsable par intérim">
                    {unit.interim.nomAbrege}
                    <span className="text-ink-muted"> · {unit.interim.matricule}</span>
                    {unit.interim.poste ? (
                      <span className="mt-0.5 block text-[11.5px] font-normal text-ink-muted">
                        {unit.interim.poste}
                      </span>
                    ) : null}
                  </DataBlock>
                ) : (
                  <DataBlock label="Responsable">{responsable}</DataBlock>
                )}
              </>
            )}
          </DataGrid>

          {/* Qui dirige la DCH a toutes les habilitations : l'administrateur seul le désigne. */}
          {canManage && (!unit.directionDuPersonnel || estAdmin) ? (
            <div className="mt-3 border-t border-line-soft pt-3">
              {/* Au sommet, le DG et le DGA se désignent côte à côte, une
                  désignation à la fois. */}
              <div className={cn(unit.sommet && 'grid gap-3 sm:grid-cols-2')}>
                <Field
                  label={unit.sommet ? 'Désigner un DG' : 'Désigner un responsable'}
                  htmlFor={enInterim ? 'unit-interim' : 'unit-manager'}
                >
                  {enInterim ? (
                    <ChoixDUnAgent
                      id="unit-interim"
                      label="Désigner un responsable par intérim"
                      agents={agentsInterimaires}
                      valeur={interimId}
                      onChoisir={setInterimId}
                    />
                  ) : (
                    <Select
                      id="unit-manager"
                      aria-label={unit.sommet ? 'Désigner un DG' : 'Désigner un responsable'}
                      value={managerId}
                      disabled={changeAdjoint}
                      onChange={(ev) => setManagerId(ev.target.value)}
                      className="h-[34px]"
                    >
                      <option value="">Aucun</option>
                      {(eligible.data ?? [])
                        .filter((e) => e.employeeId !== moi.data?.employeeId)
                        .map((e) => (
                          <option key={e.employeeId} value={e.employeeId}>
                            {nomAbrege(e.givenName, e.familyName)} · {e.employeeNumber}
                          </option>
                        ))}
                    </Select>
                  )}
                </Field>
                {unit.sommet ? (
                  <Field label="Désigner un DGA" htmlFor="unit-adjoint">
                    <Select
                      id="unit-adjoint"
                      aria-label="Désigner un DGA"
                      value={adjointId}
                      disabled={change}
                      onChange={(ev) => setAdjointId(ev.target.value)}
                      className="h-[34px]"
                    >
                      <option value="">Aucun</option>
                      {(eligible.data ?? [])
                        .filter(
                          (e) =>
                            e.employeeId !== moi.data?.employeeId &&
                            e.employeeId !== unit.managerEmployeeId,
                        )
                        .map((e) => (
                          <option key={e.employeeId} value={e.employeeId}>
                            {nomAbrege(e.givenName, e.familyName)} · {e.employeeNumber}
                          </option>
                        ))}
                    </Select>
                  </Field>
                ) : null}
              </div>
              {/* Une unité sans responsable, hors du sommet : son intérim
                  se confie à n'importe quel agent, qui garde son poste. */}
              {!unit.sommet && !unit.managerEmployeeId && !change ? (
                <label
                  htmlFor="unit-interim-case"
                  className="mt-2 flex w-fit items-center gap-2 text-[12.5px] text-ink"
                >
                  <Checkbox
                    id="unit-interim-case"
                    checked={enInterim}
                    onChange={(ev) => {
                      setEnInterim(ev.target.checked);
                      if (ev.target.checked && !interimId) setInterimId(interimEnPlace);
                    }}
                  />
                  Intérimaire
                </label>
              ) : null}
              {changeInterim ? (
                <div className="mt-3 flex flex-col gap-3">
                  <Button
                    className="self-end"
                    loading={verification || appliquer.isPending}
                    disabled={enInterim && !interimId}
                    onClick={() => void verifierPuisAppliquer({ interimEmployeeId: interimVoulu })}
                  >
                    {interimVoulu ? 'Enregistrer' : 'Mettre fin à l’intérim'}
                  </Button>
                </div>
              ) : null}
              {change ? (
                <div className="mt-3 flex flex-col gap-3">
                  {dater ? (
                    <div className="w-full sm:w-44">
                      <Field
                        label={managerId ? 'Début de fonction' : 'À compter du'}
                        htmlFor="unit-depuis"
                        required
                      >
                        <Input
                          id="unit-depuis"
                          type="date"
                          value={depuis}
                          min={depuisMin || undefined}
                          max={aujourdhui}
                          onChange={(ev) => setDepuis(ev.target.value)}
                        />
                      </Field>
                    </div>
                  ) : null}
                  {ancienAPlacer ? (
                    <DevenirDeLAncien
                      ancien={{
                        id: unit.managerEmployeeId!,
                        nom: unit.managerShortName ?? '',
                        genre: unit.managerGender,
                      }}
                      quittee={unit}
                      unites={units}
                      depuis={depuis}
                      min={unit.managerDepuis}
                      valeur={devenir}
                      onChange={setDevenir}
                      idPrefix="unit-ancien"
                    />
                  ) : null}
                  <Button
                    className="self-end"
                    loading={verification || appliquer.isPending}
                    disabled={!passationPrete}
                    onClick={() =>
                      void verifierPuisAppliquer({
                        managerEmployeeId: managerId || null,
                        ...(dater ? { depuis } : {}),
                        ...(ancienAPlacer && devenirLu?.corps
                          ? { devenirDeLAncien: devenirLu.corps }
                          : {}),
                      })
                    }
                  >
                    Enregistrer
                  </Button>
                </div>
              ) : null}
              {changeAdjoint ? (
                <div className="mt-3 flex flex-col gap-3">
                  {daterAdjoint ? (
                    <div className="w-full sm:w-44">
                      <Field
                        label={adjointId ? 'Début de fonction' : 'À compter du'}
                        htmlFor="unit-adjoint-depuis"
                        required
                      >
                        <Input
                          id="unit-adjoint-depuis"
                          type="date"
                          value={depuis}
                          min={depuisMinAdjoint || undefined}
                          max={aujourdhui}
                          onChange={(ev) => setDepuis(ev.target.value)}
                        />
                      </Field>
                    </div>
                  ) : null}
                  {ancienAdjoint ? (
                    <DevenirDeLAncien
                      ancien={{
                        id: ancienAdjoint.employeeId,
                        nom: ancienAdjoint.nomAbrege,
                        genre: ancienAdjoint.genre,
                      }}
                      quittee={unit}
                      unites={units}
                      depuis={depuis}
                      min={ancienAdjoint.depuis}
                      valeur={devenirAdjoint}
                      onChange={setDevenirAdjoint}
                      idPrefix="unit-ancien-adjoint"
                    />
                  ) : null}
                  <Button
                    className="self-end"
                    loading={verification || appliquer.isPending}
                    disabled={!passationAdjointPrete}
                    onClick={() =>
                      void verifierPuisAppliquer({
                        adjointEmployeeId: adjointId || null,
                        ...(daterAdjoint ? { depuis } : {}),
                        ...(ancienAdjoint && devenirAdjointLu?.corps
                          ? { devenirDeLAncien: devenirAdjointLu.corps }
                          : {}),
                      })
                    }
                  >
                    Enregistrer
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-4">
          <p className="text-[9.5px] font-extrabold tracking-[0.12em] text-ink-muted uppercase">
            Membres
          </p>
          {members.isLoading ? (
            <Skeleton className="mt-2 h-12 w-full" />
          ) : (members.data ?? []).length === 0 ? (
            <p className="mt-2 text-[12.5px] text-ink-muted/70">
              Aucun agent n’est affecté à cette unité à ce jour.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {members.data!.map((m) => (
                <li key={m.employeeId} className="flex items-center gap-2.5 text-[12.5px]">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">
                    {m.givenName[0]}
                    {m.familyName[0]}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {isStaff ? (
                      <Link
                        href={`/employees/${m.employeeId}`}
                        className="font-semibold text-ink-strong hover:underline"
                      >
                        {nomAbrege(m.givenName, m.familyName)}
                      </Link>
                    ) : (
                      <span className="font-semibold text-ink-strong">
                        {nomAbrege(m.givenName, m.familyName)}
                      </span>
                    )}
                    <span className="text-ink-muted"> · {m.employeeNumber}</span>
                    {m.unite ? <span className="text-ink-muted"> · {m.unite}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {error ? (
        <p className="rounded-md bg-danger-soft px-3 py-2 text-[12.5px] text-danger">{error}</p>
      ) : null}
    </Modal>
  );
}

/**
 * Les unités qui ont un acronyme : la direction, qui en a toujours un, et le
 * projet, qui peut avoir le sien (ADR-0363).
 */
function aUnAcronyme(type: OrgUnitType): boolean {
  return type === 'direction' || type === 'project';
}

const AIDE_ACRONYME_DU_PROJET =
  'Facultatif. Le fichier du personnel le donne dans sa colonne « Direction » : ses agents rejoignent le projet.';

/**
 * Créer une unité, depuis le « + » d'un bloc ou depuis l'en-tête.
 *
 * Ouverte depuis un bloc, la fenêtre arrive DÉJÀ REMPLIE : le parent est
 * celui qu'on a survolé, et le type est celui qu'on attend en dessous — un
 * département sous une direction, un service sous un département. C'est le
 * geste entier qui compte : on montre où l'on veut accrocher, on tape un nom.
 */
function FenetreNouvelleUnite({
  units,
  parent,
  onClose,
}: {
  units: OrgUnitView[];
  parent: OrgUnitView | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<CreateOrgUnitInput>({
    resolver: zodResolver(createOrgUnitSchema),
    defaultValues: {
      name: '',
      unitType: parent ? typeEnfantPropose(parent) : 'direction',
      parentId: parent?.id,
    },
  });
  const selectedType = (form.watch('unitType') ?? 'direction') as OrgUnitType;
  const allowedParents = parentOptions(units, selectedType);
  // Un seul sommet : dès qu'il existe, toute nouvelle unité se range dessous.
  const racinePossible = ORG_UNIT_ROOT_TYPES.includes(selectedType) && !units.some((u) => u.sommet);

  // Le champ prend le focus à l'ouverture : la fenêtre n'attend qu'un nom.
  useEffect(() => {
    const t = setTimeout(() => document.getElementById('new-unit-name')?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  const create = useMutation({
    mutationFn: (input: CreateOrgUnitInput) =>
      api<{ id: string }>('/org-units', { method: 'POST', body: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org-units'] });
      onClose();
    },
    onError: (err) =>
      setServerError(err instanceof ApiError ? err.message : 'Création impossible.'),
  });

  const soumettre = form.handleSubmit((v) => {
    setServerError(null);
    create.mutate({ ...v, parentId: v.parentId || undefined });
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Nouvelle unité"
      subtitle={
        parent ? `Rattachée ${uniteAvecArticle('à', parent, orgUnitLabel(parent))}` : undefined
      }
      maxWidth="max-w-lg"
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button size="sm" loading={create.isPending} onClick={() => void soumettre()}>
            Créer
          </Button>
        </div>
      }
    >
      <Card>
        <CardContent className="py-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void soumettre();
            }}
            className="flex flex-col gap-3.5"
            noValidate
          >
            <Field
              label="Nom"
              htmlFor="new-unit-name"
              error={form.formState.errors.name?.message}
              required
            >
              <Input
                id="new-unit-name"
                placeholder="Direction du Capital Humain"
                {...form.register('name')}
              />
            </Field>
            <Field label="Type" htmlFor="new-unit-type" required>
              <Select
                id="new-unit-type"
                {...form.register('unitType', {
                  onChange: () => {
                    // Changer de type invalide le rattachement précédent : un
                    // parent valable pour un service ne l'est pas pour une
                    // direction. On repart d'un choix vide plutôt que d'envoyer
                    // une combinaison que le serveur refusera.
                    form.setValue('parentId', undefined);
                    form.setValue('shortName', undefined);
                  },
                })}
              >
                <option value="direction">Direction</option>
                <option value="department">Département</option>
                <option value="service">Service</option>
                <option value="project">Projet</option>
              </Select>
            </Field>
            <Field
              label="Rattachée à"
              htmlFor="new-unit-parent"
              error={form.formState.errors.parentId?.message}
              hint={
                racinePossible
                  ? 'Laissez vide pour la placer au sommet (la Direction Générale).'
                  : allowedParents.length === 0
                    ? `Créez d’abord ${selectedType === 'department' ? 'une direction' : 'une direction ou un département'}.`
                    : undefined
              }
              required={!racinePossible}
            >
              <Select id="new-unit-parent" {...form.register('parentId')}>
                <option value="">{racinePossible ? 'Au sommet' : 'Choisir'}</option>
                {allowedParents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {pathLabel(units, u)}
                  </option>
                ))}
              </Select>
            </Field>
            {aUnAcronyme(selectedType) ? (
              <Field
                label="Acronyme"
                htmlFor="new-unit-short"
                error={form.formState.errors.shortName?.message}
                hint={selectedType === 'project' ? AIDE_ACRONYME_DU_PROJET : undefined}
                required={selectedType === 'direction'}
              >
                <Input
                  id="new-unit-short"
                  placeholder={selectedType === 'project' ? 'PDT/SL' : 'DCH'}
                  maxLength={12}
                  {...form.register('shortName')}
                  onChange={(e) => form.setValue('shortName', e.target.value.toUpperCase())}
                />
              </Field>
            ) : null}
            {serverError ? (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
                {serverError}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>
    </Modal>
  );
}
