'use client';

import { Card, EmptyState, Skeleton } from '@teranga/ui';
import { BandeauDePage } from '../../../../components/campagne/charte';
import {
  Anonymat,
  EvaluationEnvoyee,
  QuestionnaireDuN1,
} from '../../../../components/campagne/evaluer-mon-n1';
import { RetourALAccueil } from '../../../../components/campagne/fiche';
import { Icon } from '../../../../components/icons';
import { useAccueilDeLaCampagne } from '../../../../lib/campagne';
import { compteDe } from '../../../../lib/copies';
import { useMe } from '../../../../lib/hooks';

/* ────────────────────────────────────────────────────────────────
   L'évaluation de son N+1 (ADR-0326, ADR-0328), ouverte depuis « Évaluer
   mon N+1 » dans la barre, tant que la personne qui dirige la DCH la tient
   ouverte. Elle est anonyme : ni la DCH ni le N+1 ne sauront qui a répondu
   quoi. La page présente le N+1, l'anonymat et la fermeture, puis les sept
   compétences à noter, dont le brouillon reste dans le navigateur
   (ADR-0329) ; envoyée, l'évaluation ne laisse qu'un merci.
   ──────────────────────────────────────────────────────────────── */

export default function EvaluerMonN1Page() {
  const accueil = useAccueilDeLaCampagne();
  const me = useMe();
  const a = accueil.data;
  // Le brouillon se range au nom du compte : la page attend de le connaître.
  if (!a || !me.data) {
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
          {e.repondu ? (
            <EvaluationEnvoyee evaluation={e} />
          ) : (
            <>
              <Anonymat fermeture={e.fermeture} />
              <QuestionnaireDuN1 evaluation={e} annee={a.annee} compte={compteDe(me.data)} />
            </>
          )}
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
