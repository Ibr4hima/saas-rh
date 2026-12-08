'use client';

import { useState } from 'react';
import { dateEnLettres, nomDeLaFiche, type FichePassee } from '@teranga/contracts';
import { Card, cn, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { apiUrl } from '../../lib/api';
import { FenetreDocument } from '../fenetre-document';
import { Icon } from '../icons';
import { TitreDeSection } from './charte';

/** Sur un téléphone, des marges plus courtes : l'année, la date et le bouton tiennent dans la largeur. */
const SERRE = 'max-sm:px-2.5';

/**
 * Ses évaluations des années passées, sur son accueil (ADR-0317) : chaque
 * fiche transmise à la DCH, la plus récente d'abord, se relit en PDF, dans
 * la version de l'agent, sans la partie réservée à la hiérarchie. L'année
 * en cours se lit sur ses propres écrans.
 */
export function MesEvaluationsPassees({
  fiches,
  matricule,
}: {
  fiches: FichePassee[];
  matricule: string;
}) {
  const [ouverte, setOuverte] = useState<number | null>(null);
  const chemin = (annee: number) => `/campagne/mon-evaluation/pdf?annee=${annee}`;
  return (
    <section aria-labelledby="mes-evaluations-passees" className="flex flex-col gap-4">
      <TitreDeSection id="mes-evaluations-passees" nombre={fiches.length}>
        Mes évaluations passées
      </TitreDeSection>
      <Card>
        <Table>
          <THead>
            <tr>
              <Th className={SERRE}>Année</Th>
              <Th className={SERRE}>Validée le</Th>
              <Th className={SERRE}>
                <span className="sr-only">PDF</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {fiches.map((f) => (
              <Tr key={f.annee}>
                <Td className={cn(SERRE, 'font-semibold text-ink-strong tabular-nums')}>
                  {f.annee}
                </Td>
                <Td className={cn(SERRE, 'whitespace-nowrap tabular-nums')}>
                  {f.valideeLe ? dateEnLettres(f.valideeLe) : null}
                </Td>
                <Td className={cn(SERRE, 'w-12 text-right')}>
                  <button
                    type="button"
                    onClick={() => setOuverte(f.annee)}
                    aria-label={`Ma fiche d’évaluation ${f.annee}`}
                    title="Voir la fiche"
                    className="inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-primary/[0.08] hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
                  >
                    <Icon name="picture_as_pdf" size={18} />
                  </button>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </Card>
      <FenetreDocument
        doc={
          ouverte === null
            ? null
            : {
                url: apiUrl(`${chemin(ouverte)}&disposition=inline`),
                filename: nomDeLaFiche(ouverte, matricule),
                contentType: 'application/pdf',
                titre: `Ma fiche d’évaluation ${ouverte}`,
              }
        }
        telechargement={ouverte === null ? undefined : apiUrl(chemin(ouverte))}
        onClose={() => setOuverte(null)}
      />
    </section>
  );
}
