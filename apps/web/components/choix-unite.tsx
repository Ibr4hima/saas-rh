'use client';

import { natureDeLUnite, type OrgUnit } from '@teranga/contracts';
import { Field, Select } from '@teranga/ui';

/*
   L'unité d'une affectation, choisie de haut en bas : la direction, puis,
   s'il y en a, un département, un service ou un projet qui en relève
   directement, puis un service ou un projet du département choisi
   (ADR-0361). Ne rien choisir sous la direction, c'est y rester ; sous le
   département, c'est rester au département.

   La valeur est l'unité la plus précise choisie. Les champs sont rendus à
   plat : c'est la grille de l'appelant qui les range.
*/

/** De l'unité jusqu'à sa direction, la direction d'abord. */
function chemin<U extends OrgUnit>(unites: U[], uniteId: string | null | undefined): U[] {
  const parId = new Map(unites.map((u) => [u.id, u]));
  const montee: U[] = [];
  // Une boucle d'unités d'avant la règle ne doit pas figer l'écran.
  const vus = new Set<string>();
  let u = (uniteId && parId.get(uniteId)) || null;
  while (u && !vus.has(u.id)) {
    vus.add(u.id);
    montee.unshift(u);
    if (u.unitType === 'direction') break;
    u = u.parentId ? (parId.get(u.parentId) ?? null) : null;
  }
  return montee[0]?.unitType === 'direction' ? montee : [];
}

/** La direction d'une unité : elle-même, ou sa plus proche aïeule de type direction. */
export function directionDe<U extends OrgUnit>(
  unites: U[],
  uniteId: string | null | undefined,
): U | null {
  return chemin(unites, uniteId)[0] ?? null;
}

/**
 * Dans l'ordre où on les cherche : la Direction Générale, puis par nom. Les
 * listes de choix écrivent le nom seul, sans l'acronyme : l'ordre suit ce
 * qu'on lit.
 */
export function parLibelle<U extends OrgUnit>(unites: U[]): U[] {
  return [...unites].sort(
    (a, b) =>
      Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)) ||
      a.name.localeCompare(b.name, 'fr'),
  );
}

/** « Département », « Service ou projet », « Département, service ou projet » : ce que le niveau propose. */
function libelleDuNiveau(enfants: OrgUnit[]): string {
  const mots = (['department', 'service', 'project'] as const)
    .filter((type) => enfants.some((u) => u.unitType === type))
    .map(natureDeLUnite);
  const texte =
    mots.length > 1 ? `${mots.slice(0, -1).join(', ')} ou ${mots.at(-1)}` : (mots[0] ?? 'service');
  return texte.charAt(0).toLocaleUpperCase('fr') + texte.slice(1);
}

export function ChoixUnite({
  unites,
  value,
  onChange,
  idPrefix,
  libelle = 'Direction',
  requis = false,
  vide = 'Choisir',
}: {
  unites: OrgUnit[];
  /** L'unité la plus précise choisie ; `''` : aucune. */
  value: string;
  onChange: (uniteId: string) => void;
  idPrefix: string;
  libelle?: string;
  /** La direction est obligatoire. */
  requis?: boolean;
  /** L'option vide de la direction. */
  vide?: string;
}) {
  const [direction, niveau2, niveau3] = chemin(unites, value);
  const directions = parLibelle(unites.filter((u) => u.unitType === 'direction'));
  const enfants = direction
    ? parLibelle(unites.filter((u) => u.parentId === direction.id && u.unitType !== 'direction'))
    : [];
  const services =
    niveau2?.unitType === 'department'
      ? parLibelle(
          unites.filter(
            (u) =>
              u.parentId === niveau2.id && (u.unitType === 'service' || u.unitType === 'project'),
          ),
        )
      : [];

  return (
    <>
      <Field label={libelle} htmlFor={`${idPrefix}-direction`} required={requis}>
        <Select
          id={`${idPrefix}-direction`}
          value={direction?.id ?? ''}
          onChange={(ev) => onChange(ev.target.value)}
        >
          {!direction || !requis ? <option value="">{vide}</option> : null}
          {directions.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>
      {direction && enfants.length > 0 ? (
        <Field label={libelleDuNiveau(enfants)} htmlFor={`${idPrefix}-niveau2`}>
          <Select
            id={`${idPrefix}-niveau2`}
            value={niveau2?.id ?? ''}
            onChange={(ev) => onChange(ev.target.value || direction.id)}
          >
            <option value="">Aucun</option>
            {enfants.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {niveau2 && services.length > 0 ? (
        <Field label={libelleDuNiveau(services)} htmlFor={`${idPrefix}-service`}>
          <Select
            id={`${idPrefix}-service`}
            value={niveau3?.id ?? ''}
            onChange={(ev) => onChange(ev.target.value || niveau2.id)}
          >
            <option value="">Aucun</option>
            {services.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </>
  );
}
