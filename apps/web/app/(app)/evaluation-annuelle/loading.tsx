import { Skeleton } from '@teranga/ui';

/**
 * Le temps qu'une page de l'évaluation annuelle arrive : sa silhouette, dès
 * le clic, à la place de la page d'avant qui restait figée (ADR-0396). Le
 * retour, le bandeau, puis le corps, aux tailles des pages elles-mêmes.
 */
export default function ChargementDeLEvaluation() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-5 w-28 rounded-controle" />
      <Skeleton className="h-[212px] w-full rounded-barre" />
      <Skeleton className="mt-5 h-72 w-full rounded-bloc" />
    </div>
  );
}
