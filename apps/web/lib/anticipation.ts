'use client';

import {
  hashKey,
  useQueryClient,
  type FetchQueryOptions,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/* ────────────────────────────────────────────────────────────────
   Les lectures anticipées (ADR-0450).

   Le pointeur s'attarde sur un lien, le doigt se pose, le clavier s'y
   arrête : les données de la page d'arrivée partent avant le clic. La page
   s'ouvre sur ce qui est déjà arrivé, sans un aller-retour de plus.

   Les pages où l'on écrit ne partent que d'une fiche lue pour la visite,
   jamais d'une copie gardée depuis une visite précédente (ADR-0280). Une
   lecture anticipée en est une : demandée par le geste qui ouvre la page,
   quelques secondes au plus avant elle. Au-delà de dix secondes, ou si la
   copie du cache est plus ancienne que la lecture, ou si une écriture l'a
   rendue caduque, la page relit comme avant.
   ──────────────────────────────────────────────────────────────── */

/** Une lecture anticipée sert la page qui s'ouvre dans les dix secondes. */
const FENETRE = 10_000;

/** Deux lectures anticipées d'une même donnée sont espacées d'une seconde et demie au moins. */
const ECART = 1_500;

/** Le temps, au plus, entre le geste qui annonce la page et son ouverture. */
const MARGE = 2_000;

/** Le début de la dernière lecture anticipée, par donnée (l'empreinte de sa clé). */
const debuts = new Map<string, number>();

/** Ce que le cache dit d'une donnée, ce qu'il faut pour juger de sa fraîcheur. */
interface Copie {
  queryHash: string;
  state: { data: unknown; dataUpdatedAt: number; isInvalidated: boolean };
}

/**
 * Lit d'avance une donnée que la page d'arrivée va demander. Rendue quand
 * la lecture est finie, réussie ou non ; `undefined` si une lecture de la
 * même donnée vient de partir, ou si la copie lue d'avance sert encore.
 */
export function anticiper<T, K extends QueryKey>(
  client: QueryClient,
  lecture: Pick<FetchQueryOptions<T, Error, T, K>, 'queryKey' | 'queryFn' | 'retry'>,
): Promise<void> | undefined {
  const empreinte = hashKey(lecture.queryKey);
  const maintenant = Date.now();
  const debut = debuts.get(empreinte);
  if (debut !== undefined) {
    // Une lecture vient de partir : elle servira.
    if (maintenant - debut < ECART) return undefined;
    // La copie lue d'avance sert encore : relire ferait attendre la page
    // pour rien. Il lui reste au moins le temps d'un geste à l'ouverture.
    const copie = client.getQueryCache().get(empreinte);
    if (copie && lectureAnticipee(copie) && maintenant - debut < FENETRE - MARGE) return undefined;
  }
  if (debuts.size > 200) {
    for (const [cle, d] of debuts) if (maintenant - d >= FENETRE) debuts.delete(cle);
  }
  debuts.set(empreinte, maintenant);
  // `staleTime: 0` : la donnée se relit toujours, même présente dans le
  // cache ; une lecture déjà en route sert sans en lancer une autre.
  return client.prefetchQuery({
    queryKey: lecture.queryKey,
    queryFn: lecture.queryFn,
    retry: lecture.retry,
    staleTime: 0,
  });
}

/** La copie du cache vient d'une lecture anticipée de moins de dix secondes, que rien n'a rendue caduque. */
export function lectureAnticipee(copie: Copie): boolean {
  const debut = debuts.get(copie.queryHash);
  return (
    debut !== undefined &&
    Date.now() - debut < FENETRE &&
    copie.state.data !== undefined &&
    copie.state.dataUpdatedAt >= debut &&
    !copie.state.isInvalidated
  );
}

/**
 * À l'ouverture d'une page (`refetchOnMount`) : relire, sauf si la donnée
 * vient d'être lue d'avance pour elle. Les pages où l'on écrit la disent
 * ensuite servie (cf. `useLuePourLaVisite`) ; les autres la gardent les dix
 * secondes, puis relisent à chaque ouverture, en montrant leur copie en
 * attendant.
 */
export const relireALOuverture = (copie: Copie): boolean => !lectureAnticipee(copie);

/** Les lectures anticipées s'oublient avec le cache, à l'ouverture et à la fermeture de session. */
export function oublierLesLecturesAnticipees(): void {
  debuts.clear();
}

/**
 * La page peut montrer sa donnée : lue depuis son ouverture, ou lue d'avance
 * par le geste qui l'a ouverte, jamais une copie d'une visite précédente
 * (ADR-0280). Le constat se fait à l'ouverture, et pour chaque donnée. La
 * lecture anticipée ne sert qu'une fois : la page rouverte relit, sauf si un
 * nouveau geste l'a annoncée. À appeler après `useQuery`, dont l'ouverture
 * décide de relire ou non avant que la lecture ne soit dite servie.
 */
export function useLuePourLaVisite(
  vue: { data: unknown; isFetchedAfterMount: boolean },
  queryKey: QueryKey,
): boolean {
  const client = useQueryClient();
  const empreinte = hashKey(queryKey);
  const constater = () => {
    const copie = client.getQueryCache().get(empreinte);
    return copie !== undefined && lectureAnticipee(copie);
  };
  const [constat, setConstat] = useState(() => ({ empreinte, anticipee: constater() }));
  let anticipee = constat.anticipee;
  if (constat.empreinte !== empreinte) {
    // Une autre donnée sous la même page : un nouveau constat.
    anticipee = constater();
    setConstat({ empreinte, anticipee });
  }
  useEffect(() => {
    if (constat.anticipee) debuts.delete(constat.empreinte);
  }, [constat]);
  return vue.data !== undefined && (vue.isFetchedAfterMount || anticipee);
}
