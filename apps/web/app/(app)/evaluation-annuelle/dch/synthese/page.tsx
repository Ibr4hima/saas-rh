'use client';

import { TITRE_DE_LA_FICHE } from '@teranga/contracts';
import { Card, EmptyState } from '@teranga/ui';
import { BandeauDePage } from '../../../../../components/campagne/charte';
import { RetourALAccueil } from '../../../../../components/campagne/fiche';
import { Icon } from '../../../../../components/icons';
import { SUIVI_DE_LA_DCH, useAccueilDeLaCampagne } from '../../../../../lib/campagne';
import { useMe } from '../../../../../lib/hooks';

/* ────────────────────────────────────────────────────────────────
   La synthèse des évaluations (ADR-0326), pour la personne qui dirige la
   DCH, ouverte depuis « Synthèse » sur le suivi des évaluations. Son
   contenu viendra plus tard : en attendant, la page l'annonce.
   ──────────────────────────────────────────────────────────────── */

export default function SyntheseDesEvaluationsPage() {
  const me = useMe();
  const annee = useAccueilDeLaCampagne().data?.annee ?? me.data?.campagne ?? null;
  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil
        libelle="Suivi des évaluations"
        href={SUIVI_DE_LA_DCH}
        horsCampagne={{ href: SUIVI_DE_LA_DCH }}
      />
      {me.data?.dirigeLaDCH ? (
        <>
          <BandeauDePage
            icone="trending_up"
            titre="Synthèse des évaluations"
            sousTitre={annee ? `${TITRE_DE_LA_FICHE} ${annee}` : TITRE_DE_LA_FICHE}
          />
          <Card>
            <EmptyState
              className="py-12"
              icon={<Icon name="trending_up" size={22} />}
              title="La synthèse arrive bientôt"
              description="Elle réunira ici les résultats des évaluations de l’année."
            />
          </Card>
        </>
      ) : (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="lock" size={22} />}
            title="La synthèse est réservée à la personne qui dirige la DCH"
          />
        </Card>
      )}
    </div>
  );
}
