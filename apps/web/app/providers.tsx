'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { LogoContext } from '../components/brand-mark';
import { ThemeProvider } from '../components/preferences';
import { echecPassager, isUnauthorized } from '../lib/api';
import { useGardeDeSession } from '../lib/session';

export function Providers({
  children,
  logo,
}: {
  children: React.ReactNode;
  /** Le logo installé, trouvé au serveur ; null sans fichier. */
  logo: string | null;
}) {
  const [client] = useState(() => {
    // Une lecture ou un geste refusés faute de session : /me se relit, et la
    // page passe à la connexion, qui dit que la session a pris fin. Sans
    // cela, une session échue en silence laissait la page sur un refus
    // (ADR-0394).
    const sessionRefusee = (erreur: unknown, cle?: readonly unknown[]) => {
      if (!isUnauthorized(erreur) || cle?.[0] === 'me') return;
      // Une session que /me vient de refuser ne se redemande pas : l'écran de
      // connexion est en route. Une page ouverte sans session lit ses données
      // avec /me (ADR-0451) ; leur refus, arrivé après le sien, relançait /me.
      const moi = nouveau.getQueryState(['me']);
      if (moi?.status === 'error' && isUnauthorized(moi.error)) return;
      // Une relecture déjà partie suffit.
      void nouveau.invalidateQueries({ queryKey: ['me'] }, { cancelRefetch: false });
    };
    const nouveau: QueryClient = new QueryClient({
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
          // Un refus ne se relance pas : la page le dit tout de suite, au lieu
          // d'attendre trois essais (ADR-0396).
          retry: (essais, erreur) => essais < 2 && echecPassager(erreur),
        },
      },
      queryCache: new QueryCache({ onError: (e, requete) => sessionRefusee(e, requete.queryKey) }),
      mutationCache: new MutationCache({ onError: (e) => sessionRefusee(e) }),
    });
    return nouveau;
  });
  useGardeDeSession(client);
  return (
    <QueryClientProvider client={client}>
      <LogoContext.Provider value={logo}>
        <ThemeProvider>{children}</ThemeProvider>
      </LogoContext.Provider>
    </QueryClientProvider>
  );
}
