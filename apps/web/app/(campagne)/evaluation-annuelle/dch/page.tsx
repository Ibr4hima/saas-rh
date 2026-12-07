'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  TITRE_DE_LA_FICHE,
  type EtapeDeLaFiche,
  type FicheSuivie,
  type SuiviDeLaDCH,
} from '@teranga/contracts';
import { Badge, Card, EmptyState, Select, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { RetourALAccueil } from '../../../../components/campagne/fiche';
import { Repere } from '../../../../components/fiche';
import { BandeauDePage, TitreDeSection } from '../../../../components/campagne/charte';
import { CartePleine, CorpsDefilant } from '../../../../components/gabarit';
import { Icon } from '../../../../components/icons';
import { RechercheDuTableau, SqueletteTableau } from '../../../../components/tableau';
import { api, ApiError } from '../../../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH } from '../../../../lib/campagne';

/* ────────────────────────────────────────────────────────────────
   Le suivi des évaluations (ADR-0221, ADR-0256) : chaque agent à évaluer
   cette année, et où en est sa fiche. En tête, les grands nombres ;
   dessous, la liste, qu'on cherche par nom ou matricule. Pour chaque agent,
   son évaluateur, et deux réponses, Oui ou Non : l'auto-évaluation est-elle
   faite, l'évaluation transmise à la DCH ? Le filtre montre qui n'a pas
   fait l'une ou l'autre (ADR-0307). Une fiche transmise s'ouvre en entier.
   La page demande l'habilitation « Tableau de bord » ; elle s'ouvre depuis
   le bouton « Suivi des évaluations » de la barre du haut.
   ──────────────────────────────────────────────────────────────── */

/** L'auto-évaluation est faite : transmise au N+1 (ADR-0226). */
const autoFaite = (f: FicheSuivie) => f.etape !== 'auto_non_faite';

/** L'évaluation est faite : la fiche est transmise à la DCH. */
const evaluationFaite = (f: FicheSuivie) => f.etape === 'transmise';

/** Ce que le filtre montre : toutes les fiches, ou celles où il manque l'une ou l'autre. */
type Filtre = 'toutes' | 'sans_auto' | 'sans_evaluation';
const FILTRES: Record<Filtre, { libelle: string; garde: (f: FicheSuivie) => boolean }> = {
  toutes: { libelle: 'Toutes les fiches', garde: () => true },
  sans_auto: { libelle: 'Auto-évaluation non faite', garde: (f) => !autoFaite(f) },
  sans_evaluation: { libelle: 'Évaluation non faite', garde: (f) => !evaluationFaite(f) },
};

/** Un nom ou un matricule, sans accents ni capitales, pour la recherche. */
const plat = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function SuiviDeLaDCHPage() {
  const suivi = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch'],
    queryFn: () => api<SuiviDeLaDCH>('/campagne/dch'),
    retry: false,
  });
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('toutes');
  const v = suivi.data;

  if (suivi.error) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" />
        <Card>
          <EmptyState
            className="py-12"
            icon={<Icon name="folder_managed" size={22} />}
            title={
              suivi.error instanceof ApiError
                ? suivi.error.problem.title
                : 'Impossible d’afficher le suivi des évaluations'
            }
          />
        </Card>
      </div>
    );
  }

  const fiches = v?.fiches ?? [];
  const compte = (...etapes: EtapeDeLaFiche[]) =>
    fiches.filter((f) => etapes.includes(f.etape)).length;
  const cherche = plat(recherche.trim());
  const visibles = fiches.filter(
    (f) =>
      FILTRES[filtre].garde(f) &&
      (!cherche ||
        plat(`${f.prenom} ${f.nom}`).includes(cherche) ||
        plat(f.matricule).includes(cherche)),
  );

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil libelle="Accueil" />
      <BandeauDePage
        icone="folder_managed"
        titre="Suivi des évaluations"
        sousTitre={v ? `${TITRE_DE_LA_FICHE} ${v.annee}` : TITRE_DE_LA_FICHE}
        reperes={
          v
            ? [
                <Repere key="agents" label="Agents à évaluer" valeur={String(fiches.length)} />,
                <Repere
                  key="autos"
                  label="Auto-évaluations faites"
                  valeur={String(fiches.length - compte('auto_non_faite'))}
                />,
                <Repere
                  key="validees"
                  label="Validées par l’agent"
                  valeur={String(compte('chez_le_n2', 'a_transmettre', 'transmise'))}
                />,
                <Repere
                  key="transmises"
                  label="Transmises à la DCH"
                  valeur={String(compte('transmise'))}
                />,
              ]
            : undefined
        }
      />

      {/* Les fiches de l'année : le titre en Anton, la recherche et le filtre
          à sa droite, le tableau dans la carte (ADR-0233). */}
      <section aria-labelledby="fiches-de-l-annee" className="mt-5 flex flex-col gap-4">
        <TitreDeSection
          id="fiches-de-l-annee"
          droite={
            <>
              <RechercheDuTableau
                valeur={recherche}
                onChange={setRecherche}
                placeholder="Nom ou matricule…"
                libelle="Rechercher un agent"
              />
              <Select
                aria-label="Filtrer les fiches"
                value={filtre}
                onChange={(e) => setFiltre(e.target.value as Filtre)}
                className="h-8 w-auto text-[12.5px]"
              >
                {(Object.keys(FILTRES) as Filtre[]).map((cle) => (
                  <option key={cle} value={cle}>
                    {FILTRES[cle].libelle}
                  </option>
                ))}
              </Select>
            </>
          }
        >
          Fiches de l’année
        </TitreDeSection>
        <CartePleine>
          {!v ? (
            <CorpsDefilant>
              <SqueletteTableau />
            </CorpsDefilant>
          ) : visibles.length === 0 ? (
            <CorpsDefilant className="grid place-items-center py-10">
              <EmptyState
                icon={<Icon name="rate_review" size={22} />}
                title={fiches.length === 0 ? 'Aucun agent à évaluer' : 'Aucun résultat'}
              />
            </CorpsDefilant>
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Agent</Th>
                  <Th className="max-md:hidden">Direction</Th>
                  <Th className="max-lg:hidden">Évaluateur</Th>
                  <Th className="max-sm:hidden">Auto-évaluation</Th>
                  <Th className="max-sm:hidden">Évaluation</Th>
                  <Th>
                    <span className="sr-only">Fiche</span>
                  </Th>
                </tr>
              </THead>
              <TBody>
                {visibles.map((f) => (
                  <Ligne key={f.employeeId} fiche={f} />
                ))}
              </TBody>
            </Table>
          )}
        </CartePleine>
      </section>
    </div>
  );
}

/** Oui en vert, ce qui est fait ; Non en orange, ce qui reste à faire. */
function OuiNon({ fait, libelle }: { fait: boolean; libelle?: string }) {
  const reponse = fait ? 'Oui' : 'Non';
  return (
    <Badge tone={fait ? 'vert' : 'orange'}>{libelle ? `${libelle} : ${reponse}` : reponse}</Badge>
  );
}

/**
 * Un agent du suivi : son nom et son matricule, sa direction, son
 * évaluateur, son auto-évaluation et son évaluation, faites ou non.
 */
function Ligne({ fiche: f }: { fiche: FicheSuivie }) {
  // Transmise, la fiche s'ouvre ; sa propre fiche, non (ADR-0289).
  const transmise = f.ouvrable;
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <Tr>
      <Td>
        {transmise ? (
          <Link
            href={ficheDeLaDCH(f.employeeId)}
            className="block font-semibold text-ink-strong hover:text-primary"
          >
            {nom}
          </Link>
        ) : (
          <span className="block font-semibold text-ink-strong">{nom}</span>
        )}
        <span className="font-mono text-[11px] tracking-tight text-ink-muted">{f.matricule}</span>
        {/* Sur un téléphone, les deux colonnes n'ont pas la place : elles passent sous le nom. */}
        <div className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
          <OuiNon fait={autoFaite(f)} libelle="Auto-évaluation" />
          <OuiNon fait={evaluationFaite(f)} libelle="Évaluation" />
        </div>
      </Td>
      <Td className="max-md:hidden">{f.direction}</Td>
      <Td className="max-lg:hidden">{f.n1 ? `${f.n1.prenom} ${f.n1.nom}` : null}</Td>
      <Td className="max-sm:hidden">
        <OuiNon fait={autoFaite(f)} />
      </Td>
      <Td className="max-sm:hidden">
        <OuiNon fait={evaluationFaite(f)} />
      </Td>
      <Td className="w-12 text-right">
        {transmise ? (
          <Link
            href={ficheDeLaDCH(f.employeeId)}
            aria-label={`Fiche de ${nom}`}
            title="Ouvrir la fiche"
            className="inline-flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-primary/[0.08] hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
          >
            <Icon name="chevron_right" size={18} />
          </Link>
        ) : null}
      </Td>
    </Tr>
  );
}
