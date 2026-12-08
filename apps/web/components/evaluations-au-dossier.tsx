'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  dateEnLettres,
  nomDeLaFiche,
  SYNTHESE_GENERALE,
  type FicheAuDossier,
  type Niveau,
} from '@teranga/contracts';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Skeleton,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '@teranga/ui';
import { api, apiUrl } from '../lib/api';
import { CLE_CAMPAGNE } from '../lib/campagne';
import { FenetreDocument } from './fenetre-document';
import { Icon } from './icons';
import { LoadFailure } from './load-failure';

/** Les deux critères de la synthèse générale du N+1, dans l'ordre de la fiche. */
const [COMPREHENSION, TENUE] = SYNTHESE_GENERALE;

/**
 * Sur un téléphone, des marges plus courtes : l'année, les deux notes et le
 * bouton du PDF tiennent dans la largeur, sans faire défiler le tableau.
 */
const SERRE = 'max-sm:px-2.5';

/** Une note de la synthèse, en toutes lettres, sans le point final de la fiche. */
function Note({ niveau, libelles }: { niveau: Niveau | null; libelles: Record<Niveau, string> }) {
  return niveau ? (
    <>{libelles[niveau].replace(/\.$/, '')}</>
  ) : (
    <span className="text-[12.5px] text-ink-muted/70">Non renseigné</span>
  );
}

/**
 * Les évaluations annuelles de l'agent, à son dossier (ADR-0313) : chaque
 * fiche d'évaluation transmise à la DCH, la plus récente d'abord. L'année,
 * les deux notes de la synthèse générale du N+1, le jour de la
 * transmission, et le PDF complet, partie réservée comprise : l'original de
 * la DCH.
 */
export function CarteDesEvaluationsAnnuelles({
  employeeId,
  nom,
  matricule,
}: {
  employeeId: string;
  nom: string;
  matricule: string | null;
}) {
  const fiches = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dossier', employeeId],
    queryFn: () => api<FicheAuDossier[]>(`/campagne/dossiers/${employeeId}`),
  });
  const [ouverte, setOuverte] = useState<number | null>(null);
  const liste = fiches.data ?? [];
  const chemin = (annee: number) => `/campagne/dch/${employeeId}/pdf?annee=${annee}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Évaluations annuelles</CardTitle>
      </CardHeader>
      {fiches.isPending ? (
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      ) : fiches.isError ? (
        <CardContent>
          <LoadFailure error={fiches.error} onRetry={() => void fiches.refetch()} />
        </CardContent>
      ) : liste.length === 0 ? (
        <CardContent>
          <p className="rounded-bloc border border-dashed border-line bg-surface-raised px-4 py-5 text-center text-[12.5px] text-ink-muted">
            Aucune évaluation transmise à la DCH
          </p>
        </CardContent>
      ) : (
        <Table>
          <THead>
            <tr>
              <Th className={SERRE}>Année</Th>
              {/* Sur un téléphone, « du poste » se sous-entend : les deux notes
                  et le PDF tiennent dans la largeur. */}
              <Th className={SERRE}>
                Compréhension<span className="max-sm:hidden"> du poste</span>
              </Th>
              <Th className={SERRE}>
                Tenue<span className="max-sm:hidden"> du poste</span>
              </Th>
              <Th className="max-md:hidden">Transmise le</Th>
              <Th className={SERRE}>
                <span className="sr-only">PDF</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {liste.map((f) => (
              <Tr key={f.annee}>
                <Td className={cn(SERRE, 'font-semibold text-ink-strong tabular-nums')}>
                  {f.annee}
                </Td>
                <Td className={SERRE}>
                  <Note niveau={f.comprehension} libelles={COMPREHENSION!.niveaux} />
                </Td>
                <Td className={SERRE}>
                  <Note niveau={f.tenue} libelles={TENUE!.niveaux} />
                </Td>
                <Td className="whitespace-nowrap tabular-nums max-md:hidden">
                  {dateEnLettres(f.transmiseLe)}
                </Td>
                <Td className={cn(SERRE, 'w-12 text-right')}>
                  <button
                    type="button"
                    onClick={() => setOuverte(f.annee)}
                    aria-label={`Fiche d’évaluation ${f.annee}`}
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
      )}
      <FenetreDocument
        doc={
          ouverte === null
            ? null
            : {
                url: apiUrl(`${chemin(ouverte)}&disposition=inline`),
                filename: nomDeLaFiche(ouverte, matricule, true),
                contentType: 'application/pdf',
                titre: `Fiche d’évaluation ${ouverte} de ${nom}`,
              }
        }
        telechargement={ouverte === null ? undefined : apiUrl(chemin(ouverte))}
        onClose={() => setOuverte(null)}
      />
    </Card>
  );
}
