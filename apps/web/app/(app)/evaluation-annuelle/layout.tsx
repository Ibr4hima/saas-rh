import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Évaluation annuelle · APIX S.A',
};

/**
 * L'évaluation annuelle. Sa coque se choisit dans celle de la plateforme :
 * celle de la campagne, sans menu, en mode campagne (ADR-0211) ; la
 * plateforme, avec son menu, sinon (ADR-0315).
 */
export default function EvaluationAnnuelleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
