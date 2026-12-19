'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@teranga/ui';
import { ServeurInjoignable } from '../components/serveur-injoignable';
import { isUnauthorized } from '../lib/api';
import { accueilDuCompte } from '../lib/campagne';
import { useMe } from '../lib/hooks';

export default function HomePage() {
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    // La page du compte : l'évaluation annuelle en campagne, sinon le
    // tableau de bord ou son espace (cf. `accueilDuCompte`).
    if (me.data) router.replace(accueilDuCompte(me.data));
    else if (me.isError && isUnauthorized(me.error)) router.replace('/login');
  }, [me.data, me.isError, me.error, router]);

  if (me.isError && !isUnauthorized(me.error)) {
    return <ServeurInjoignable onReessayer={() => void me.refetch()} />;
  }

  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <Skeleton className="mb-4 h-8 w-48" />
      <Skeleton className="h-4 w-full" />
    </main>
  );
}
