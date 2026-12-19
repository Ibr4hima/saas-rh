'use client';

import { useQuery } from '@tanstack/react-query';
import { premierDuMois, type SessionUser } from '@teranga/contracts';
import { api, isUnauthorized } from './api';

export function useMe() {
  return useQuery<SessionUser>({
    queryKey: ['me'],
    queryFn: () => api<SessionUser>('/me'),
    retry: (count, err) => !isUnauthorized(err) && count < 2,
    // Refusée, la session ne se redemande pas à chaque composant qui se
    // monte : la page remontée sur un refus relançait /me, qui la démontait,
    // et ainsi de suite, des centaines de fois par seconde, la page blanche
    // (ADR-0449).
    retryOnMount: false,
    staleTime: 60_000,
  });
}

/** Formatte une date ISO (AAAA-MM-JJ) en français court. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return premierDuMois(
    new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  );
}
