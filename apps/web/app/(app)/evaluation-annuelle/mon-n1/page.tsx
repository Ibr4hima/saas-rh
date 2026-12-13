'use client';

import { momentEnLettres } from '@teranga/contracts';
import { Card, EmptyState, Skeleton } from '@teranga/ui';
import { BandeauDePage } from '../../../../components/campagne/charte';
import { RetourALAccueil } from '../../../../components/campagne/fiche';
import { Icon } from '../../../../components/icons';
import { useAccueilDeLaCampagne } from '../../../../lib/campagne';

/* ────────────────────────────────────────────────────────────────
   L'évaluation de son N+1 (ADR-0326), ouverte depuis « Évaluer mon N+1 »
   dans la barre, tant que la personne qui dirige la DCH la tient ouverte.
   Elle est anonyme : ni la DCH ni le N+1 ne sauront qui a répondu quoi.
   Les questions viendront plus tard ; la page présente le N+1, l'anonymat,
   et jusqu'à quand l'évaluation reste ouverte.
   ──────────────────────────────────────────────────────────────── */

export default function EvaluerMonN1Page() {
  const accueil = useAccueilDeLaCampagne();
  const a = accueil.data;
  if (!a) {
    return accueil.error ? (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Icon name="rate_review" size={22} />}
          title="Impossible d’afficher l’évaluation de votre N+1"
        />
      </Card>
    ) : (
      <Skeleton className="h-64 w-full rounded-bloc" />
    );
  }
  const e = a.evaluationDuN1;
  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil libelle="Accueil" />
      {e ? (
        <>
          <BandeauDePage
            icone="rate_review"
            titre="Évaluer mon N+1"
            sousTitre={`${e.n1.prenom} ${e.n1.nom}${e.n1.poste ? `, ${e.n1.poste}` : ''}`}
          />
          <Card>
            <div className="flex gap-3.5 px-5 py-5 sm:px-6">
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
              >
                <Icon name="lock" size={20} />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] leading-snug font-bold text-ink-strong">
                  Votre évaluation est anonyme
                </p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-ink">
                  Vos réponses sont enregistrées sans votre nom : ni votre N+1 ni la DCH ne pourront
                  savoir qui a répondu quoi. L’évaluation reste ouverte jusqu’au{' '}
                  {momentEnLettres(e.fermeture)}.
                </p>
              </div>
            </div>
          </Card>
          <Card>
            <EmptyState
              className="py-12"
              icon={<Icon name="quiz" size={22} />}
              title="Les questions arrivent bientôt"
              description="Elles s’afficheront ici."
            />
          </Card>
        </>
      ) : (
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="lock" size={22} />}
            title="L’évaluation des N+1 n’est pas ouverte"
          />
        </Card>
      )}
    </div>
  );
}
