'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type {
  EmployeeDetail,
  EmployeeListItem,
  EmployeeListPage,
  OrgUnitView,
  UpdateEmployeeInput,
} from '@teranga/contracts';
import { LIBELLES_PERSONNEL, PERSONNELS, peut, uniteAvecArticle } from '@teranga/contracts';
import { Button, Field, Input, Select, Skeleton } from '@teranga/ui';
import { api, ApiError } from '../lib/api';
import { enregistreEnCapitales } from '../lib/capitales';
import { COUNTRIES } from '../lib/countries';
import { useMe } from '../lib/hooks';
import { maritalLabels, maxBirthDate } from '../lib/person';
import {
  libelleResponsable,
  n1DOffice,
  superieurImpose,
  useResponsablesPossibles,
} from '../lib/responsables';
import {
  ChampDeLaPieceDIdentite,
  ChampDuNumeroDeLaCni,
  ChampsDeLAdresse,
  ChampsDeLaNaissance,
  ChampsDeLEmploi,
  ChampTelephone,
  cniIncomplete,
  complementsDe,
  complementsModifies,
  epousesIncompletes,
  remunerationDe,
  remunerationModifiee,
  SectionContactDUrgence,
  SectionFamille,
  SectionRemuneration,
} from './complements-fiche';
import { ribEnCours } from './champs-du-rib';
import { Modal, ModalGrid, ModalSection } from './modal';
import { composeWorkEmail, localWorkEmail, WorkEmailInput } from './work-email-input';

/**
 * Formulaire à plat (chaînes vides pour « vide »), re-mappé à l'envoi :
 * seuls les champs modifiés partent en PATCH — '' devient null (effacement).
 */
interface FormValues {
  givenName: string;
  familyName: string;
  gender: string;
  birthDate: string;
  birthPlace: string;
  maritalStatus: string;
  nationalId: string;
  idDocumentIssuedOn: string;
  idDocumentExpiresOn: string;
  personalEmail: string;
  phone: string;
  addressLine: string;
  employeeNumber: string;
  hiredOn: string;
  workEmail: string;
  workPhone: string;
  status: string;
  managerEmployeeId: string;
  personnel: string;
}

const PERSON_KEYS = [
  'givenName',
  'familyName',
  'gender',
  'birthDate',
  'birthPlace',
  'maritalStatus',
  'nationalId',
  'idDocumentIssuedOn',
  'idDocumentExpiresOn',
  'personalEmail',
  'phone',
  'addressLine',
] as const;
const EMPLOYEE_KEYS = [
  'employeeNumber',
  'hiredOn',
  'workEmail',
  'workPhone',
  'status',
  'managerEmployeeId',
  'personnel',
] as const;
const REQUIRED_KEYS = new Set(['givenName', 'familyName', 'employeeNumber', 'hiredOn', 'status']);

function toDefaults(e: EmployeeDetail): FormValues {
  return {
    givenName: e.person.givenName,
    familyName: e.person.familyName,
    gender: e.person.gender ?? '',
    birthDate: e.person.birthDate ?? '',
    birthPlace: e.person.birthPlace ?? '',
    maritalStatus: e.person.maritalStatus ?? '',
    // Les chiffres de la CNI ; un passeport d'avant l'ADR-0201 ne s'y
    // recopie pas : un numéro saisi le remplace par une CNI.
    nationalId:
      e.person.idDocumentType === 'passport' ? '' : (e.person.nationalId ?? '').replace(/\D/g, ''),
    idDocumentIssuedOn: e.person.idDocumentIssuedOn ?? '',
    idDocumentExpiresOn: e.person.idDocumentExpiresOn ?? '',
    personalEmail: e.person.personalEmail ?? '',
    phone: e.person.phone ?? '',
    addressLine: e.person.addressLine ?? '',
    employeeNumber: e.employeeNumber,
    hiredOn: e.hiredOn,
    workEmail: localWorkEmail(e.workEmail),
    workPhone: e.workPhone ?? '',
    status: e.status,
    // Vidé, le champ vaut « plus de manager » : c'est bien un effacement.
    managerEmployeeId: e.managerId ?? '',
    personnel: e.personnel ?? '',
  };
}

/**
 * Modification d'un employé, en fenêtre sur sa fiche.
 *
 * Le formulaire n'est monté qu'une fois le dossier chargé : react-hook-form
 * fige ses valeurs par défaut au montage, et un formulaire monté sur un
 * dossier vide resterait vide même après l'arrivée des données.
 */
export function EmployeeEditModal({
  open,
  onClose,
  employeeId,
}: {
  open: boolean;
  onClose: () => void;
  employeeId: string;
}) {
  const detail = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: () => api<EmployeeDetail>(`/employees/${employeeId}`),
    enabled: open,
  });

  if (!open) return null;
  if (!detail.data) {
    const message =
      detail.error instanceof ApiError ? detail.error.message : 'Chargement impossible.';
    return (
      <Modal open onClose={onClose} title="Modifier la fiche">
        <ModalSection title="Dossier">
          {detail.isError ? (
            <p className="text-sm text-danger">{message}</p>
          ) : (
            <Skeleton className="h-40 w-full" />
          )}
        </ModalSection>
      </Modal>
    );
  }
  return <EditForm employee={detail.data} onClose={onClose} />;
}

function EditForm({ employee, onClose }: { employee: EmployeeDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  // Sans les données sensibles, le numéro de la pièce est masqué : il ne se
  // modifie pas non plus.
  const voitSensible = peut(useMe().data, 'personnel.sensible');
  const [serverError, setServerError] = useState<string | null>(null);

  // C'est dans cette fenêtre qu'on corrige les dossiers signalés par le
  // bandeau de la chaîne hiérarchique : elle doit guider, pas piéger.
  // L'affectation qui fait foi — en cours, sinon la prochaine —, comme au
  // serveur : un agent qui n'a pas encore pris son poste est déjà de sa
  // direction, et son n+1 s'y choisit.
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const affectation =
    employee.assignments.find((a) => a.current) ??
    [...employee.assignments]
      .filter((a) => a.validFrom > aujourdhui)
      .sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0];
  const direction = affectation?.directionName ?? null;
  // D'abord l'affectation, ensuite la hiérarchie : sans direction, le n+1 ne
  // se choisit pas — et le directeur général n'en a jamais. Dans ces deux
  // cas, le champ ne garde que le n+1 actuel, pour qu'on puisse le RETIRER :
  // c'est ainsi qu'on corrige un dossier signalé. Un directeur, lui, ne
  // relève que du directeur général : c'est le seul choix proposé.
  const unites = useQuery({
    queryKey: ['org-units'],
    queryFn: () => api<OrgUnitView[]>('/org-units'),
  });
  const estDG = (unites.data ?? []).some((u) => u.sommet && u.managerEmployeeId === employee.id);
  const estDirecteur = (unites.data ?? []).some(
    (u) => u.unitType === 'direction' && !u.sommet && u.managerEmployeeId === employee.id,
  );
  const { options: possibles } = useResponsablesPossibles(
    affectation?.directionShortName ?? affectation?.directionName ?? null,
    employee.id,
    estDirecteur,
  );
  const peutChoisir = Boolean(direction) && !estDG;
  // Le chef d'un département ou d'un service relève de l'unité au-dessus de
  // la sienne : c'est le seul choix proposé.
  const impose = superieurImpose(unites.data ?? [], employee.id);
  // Dans une direction pourvue, personne n'est sans n+1 : vidé, le champ
  // reviendrait d'office au directeur. On ne propose donc pas de le vider.
  const dOffice = n1DOffice(unites.data ?? [], affectation?.orgUnitId, employee.id);
  const actuel =
    employee.managerId && employee.managerName
      ? { id: employee.managerId, nom: employee.managerName, matricule: employee.managerNumber }
      : null;
  const choix = impose ? [impose] : possibles;
  const managers = peutChoisir
    ? [...choix, ...(actuel && !choix.some((m) => m.id === actuel.id) ? [actuel] : [])]
    : actuel
      ? [actuel]
      : [];

  const form = useForm<FormValues>({ defaultValues: toDefaults(employee) });
  const errors = form.formState.errors;
  const watchedGender = form.watch('gender');
  const marital = maritalLabels(watchedGender || undefined);
  // Le reste de ce que la DCH tient sur l'agent (ADR-0158), tenu à part : il
  // part en comparant à ce qu'il était, comme les champs du formulaire.
  const [complementsDepart] = useState(() => complementsDe(employee));
  const [complements, setComplements] = useState(complementsDepart);
  const [remunerationDepart] = useState(() => remunerationDe(employee.remuneration));
  const [remuneration, setRemuneration] = useState(remunerationDepart);
  const epousesPossibles = watchedGender === 'male' && form.watch('maritalStatus') === 'married';
  const numeroDeLaCni = form.watch('nationalId');
  const bloque =
    (epousesPossibles && epousesIncompletes(complements)) ||
    cniIncomplete(numeroDeLaCni) ||
    ribEnCours(remuneration);

  const onSubmit = form.handleSubmit(async (v) => {
    setServerError(null);
    const dirty = form.formState.dirtyFields;
    const pick = (keys: readonly (keyof FormValues)[]) => {
      const out: Record<string, string | null> = {};
      for (const k of keys) {
        if (!dirty[k]) continue;
        const value = v[k].trim();
        // L'adresse professionnelle se saisit sans son domaine ; on la
        // recompose ici. Non modifiée, elle n'entre pas dans le lot et reste
        // exactement ce qu'elle était en base.
        const final = k === 'workEmail' ? (composeWorkEmail(value) ?? '') : value;
        out[k] = final === '' && !REQUIRED_KEYS.has(k) ? null : final;
      }
      return Object.keys(out).length > 0 ? out : undefined;
    };
    // Une femme, ou un homme qui n'est pas marié, n'a pas d'épouse déclarée.
    const plus = complementsModifies(
      complementsDepart,
      epousesPossibles ? complements : { ...complements, epouses: [] },
    );
    const ensemble = (a: Record<string, unknown> | undefined, b: Record<string, unknown>) =>
      a || Object.keys(b).length > 0 ? { ...a, ...b } : undefined;
    // La pièce d'un dossier est la CNI (ADR-0201) : un numéro saisi l'est,
    // des dates posées sur une fiche sans pièce aussi ; vidée de tout, la
    // fiche n'en a plus.
    const datesDeLaPiece = Boolean(v.idDocumentIssuedOn || v.idDocumentExpiresOn);
    const typeDeLaPiece = dirty.nationalId
      ? v.nationalId.trim()
        ? { idDocumentType: 'cni' }
        : datesDeLaPiece
          ? {}
          : { idDocumentType: null }
      : !employee.person.idDocumentType &&
          (dirty.idDocumentIssuedOn || dirty.idDocumentExpiresOn) &&
          datesDeLaPiece
        ? { idDocumentType: 'cni' }
        : {};
    const body: UpdateEmployeeInput = {
      person: ensemble(pick(PERSON_KEYS), {
        ...plus.person,
        ...typeDeLaPiece,
      }) as UpdateEmployeeInput['person'],
      employee: ensemble(pick(EMPLOYEE_KEYS), plus.employee) as UpdateEmployeeInput['employee'],
      remuneration: voitSensible
        ? remunerationModifiee(remunerationDepart, remuneration)
        : undefined,
    };
    // Rien de modifié : refermer suffit, inutile d'aller déranger le serveur.
    if (!body.person && !body.employee && !body.remuneration) {
      onClose();
      return;
    }
    try {
      await api(`/employees/${employee.id}`, { method: 'PATCH', body });
      await queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      // Le bandeau de la chaîne hiérarchique se recompte : un rattachement
      // vient peut-être de disparaître de ses anomalies.
      await queryClient.invalidateQueries({ queryKey: ['hierarchie-controle'] });
      onClose();
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Modifier la fiche"
      subtitle={`${employee.person.givenName} ${employee.person.familyName}`}
      footer={
        <>
          {serverError ? (
            <p
              role="alert"
              className="min-w-0 flex-1 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger"
            >
              {serverError}
            </p>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={onSubmit} loading={form.formState.isSubmitting} disabled={bloque}>
            Enregistrer
          </Button>
        </>
      }
    >
      <ModalSection title="État civil">
        <ModalGrid>
          <Field label="Prénom" htmlFor="givenName" error={errors.givenName?.message} required>
            <Input
              id="givenName"
              {...form.register('givenName', { required: 'Le prénom est requis' })}
            />
          </Field>
          <Field label="Nom" htmlFor="familyName" error={errors.familyName?.message} required>
            <Input
              id="familyName"
              {...enregistreEnCapitales(
                form.register('familyName', { required: 'Le nom est requis' }),
              )}
            />
          </Field>
          <Field label="Sexe" htmlFor="gender">
            <Select id="gender" {...form.register('gender')}>
              <option value="">Choisir</option>
              <option value="male">Masculin</option>
              <option value="female">Féminin</option>
            </Select>
          </Field>
          <Field label="Situation matrimoniale" htmlFor="maritalStatus">
            <Select id="maritalStatus" {...form.register('maritalStatus')}>
              <option value="">Choisir une situation</option>
              <option value="single">{marital.single}</option>
              <option value="married">{marital.married}</option>
              <option value="divorced">{marital.divorced}</option>
              <option value="widowed">{marital.widowed}</option>
            </Select>
          </Field>
          <Field label="Date de naissance" htmlFor="birthDate">
            <Input
              id="birthDate"
              type="date"
              max={maxBirthDate()}
              {...form.register('birthDate')}
            />
          </Field>
          <Field label="Pays de naissance" htmlFor="birthPlace">
            <Select id="birthPlace" {...form.register('birthPlace')}>
              <option value="">Choisir un pays</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <ChampsDeLaNaissance valeur={complements} onChange={setComplements} />
          <ChampDeLaPieceDIdentite />
          <ChampDuNumeroDeLaCni
            id="nationalId"
            numero={numeroDeLaCni}
            masque={!voitSensible}
            onSaisir={(c) => form.setValue('nationalId', c, { shouldDirty: true })}
          />
          <Field label="Date de délivrance" htmlFor="idDocumentIssuedOn">
            <Input id="idDocumentIssuedOn" type="date" {...form.register('idDocumentIssuedOn')} />
          </Field>
          <Field label="Date d'expiration" htmlFor="idDocumentExpiresOn">
            <Input id="idDocumentExpiresOn" type="date" {...form.register('idDocumentExpiresOn')} />
          </Field>
          <Field label="Téléphone" htmlFor="phone">
            <ChampTelephone
              id="phone"
              stocke={employee.person.phone}
              onChange={(v) => form.setValue('phone', v, { shouldDirty: true })}
            />
          </Field>
          {/* Toute la ligne : la pièce d'identité et ses trois champs laissent
              l'adresse électronique seule de sa rangée (ADR-0201). */}
          <div className="sm:col-span-2">
            <Field label="Email personnel" htmlFor="personalEmail">
              <Input id="personalEmail" type="email" {...form.register('personalEmail')} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Adresse" htmlFor="addressLine">
              <Input id="addressLine" {...form.register('addressLine')} />
            </Field>
          </div>
          <ChampsDeLAdresse valeur={complements} onChange={setComplements} />
        </ModalGrid>
      </ModalSection>

      <SectionFamille
        valeur={complements}
        onChange={setComplements}
        epousesPossibles={epousesPossibles}
      />
      <SectionContactDUrgence valeur={complements} onChange={setComplements} />

      <ModalSection title="Emploi">
        <ModalGrid>
          <Field
            label="Matricule"
            htmlFor="employeeNumber"
            error={errors.employeeNumber?.message}
            hint={employee.matriculeProvisoire ? 'Matricule provisoire' : undefined}
            required
          >
            <Input
              id="employeeNumber"
              // Passé 30 jours, le matricule reste à la personne.
              className={
                employee.matriculeFige
                  ? 'cursor-default bg-bg text-ink-muted uppercase focus:border-line'
                  : 'uppercase'
              }
              readOnly={employee.matriculeFige}
              {...form.register('employeeNumber', {
                required: 'Le matricule est requis',
                setValueAs: (v: string) => v.toUpperCase(),
              })}
            />
          </Field>
          <Field
            label="N+1"
            htmlFor="managerEmployeeId"
            hint={
              estDG
                ? 'Le DG ne relève de personne.'
                : estDirecteur
                  ? 'Les responsables de direction ont le DG pour N+1.'
                  : impose
                    ? 'Les responsables d’unité ont pour N+1 le responsable de l’unité supérieure.'
                    : direction
                      ? `Les agents ${uniteAvecArticle('de', { name: direction, unitType: 'direction' }, direction)}, et le DG.`
                      : 'Affectez d’abord l’agent à une direction.'
            }
          >
            <Select id="managerEmployeeId" {...form.register('managerEmployeeId')}>
              {peutChoisir && dOffice ? null : (
                <option value="">{peutChoisir ? 'À désigner plus tard' : 'Aucun'}</option>
              )}
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {libelleResponsable(m)}
                </option>
              ))}
            </Select>
          </Field>
          {/* La date d'embauche, et elle seule : le début d'un contrat se
              corrige sur le contrat, dans le bloc Contrats de la fiche. */}
          <Field
            label="Date d’embauche"
            htmlFor="hiredOn"
            error={errors.hiredOn?.message}
            hint={employee.entreeAuMois ? 'Connue au mois près' : undefined}
            required
          >
            <Input
              id="hiredOn"
              type="date"
              {...form.register('hiredOn', { required: 'La date d’embauche est requise' })}
            />
          </Field>
          <Field label="Email professionnel" htmlFor="workEmail">
            <WorkEmailInput
              id="workEmail"
              value={form.watch('workEmail')}
              onChange={(local) => form.setValue('workEmail', local, { shouldDirty: true })}
            />
          </Field>
          <Field label="Téléphone professionnel" htmlFor="workPhone">
            <ChampTelephone
              id="workPhone"
              stocke={employee.workPhone}
              onChange={(v) => form.setValue('workPhone', v, { shouldDirty: true })}
            />
          </Field>
          {/* Cadre ou non : la grille d'évaluation de l'agent en dépend (ADR-0149). */}
          <Field label="Personnel" htmlFor="personnel">
            <Select id="personnel" {...form.register('personnel')}>
              <option value="">À renseigner</option>
              {PERSONNELS.map((p) => (
                <option key={p} value={p}>
                  {LIBELLES_PERSONNEL[p]}
                </option>
              ))}
            </Select>
          </Field>
          <ChampsDeLEmploi valeur={complements} onChange={setComplements} exclure={employee.id} />
        </ModalGrid>
      </ModalSection>

      {voitSensible ? (
        <SectionRemuneration valeur={remuneration} onChange={setRemuneration} />
      ) : null}
    </Modal>
  );
}
