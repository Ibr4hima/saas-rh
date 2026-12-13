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
import { Card, EmptyState, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { ActionDeLaBarre, BoutonDeLaBarre } from '../../../../components/campagne/coque';
import { BoutonDeLEvaluationDesN1 } from '../../../../components/campagne/evaluation-des-n1';
import { RetourALAccueil } from '../../../../components/campagne/fiche';
import { Repere } from '../../../../components/fiche';
import { BandeauDePage, TitreDeSection } from '../../../../components/campagne/charte';
import { CartePleine, CorpsDefilant } from '../../../../components/gabarit';
import { Icon } from '../../../../components/icons';
import {
  RechercheDuTableau,
  SqueletteTableau,
  ThFiltre,
  type ChoixDuFiltre,
} from '../../../../components/tableau';
import { api, ApiError } from '../../../../lib/api';
import { CLE_CAMPAGNE, ficheDeLaDCH, SYNTHESE_DES_EVALUATIONS } from '../../../../lib/campagne';
import { useMe } from '../../../../lib/hooks';

/* ────────────────────────────────────────────────────────────────
   Le suivi des évaluations (ADR-0221, ADR-0256) : chaque agent à évaluer
   cette année, et où en est sa fiche. En tête, les grands nombres ;
   dessous, la liste, qu'on cherche par nom ou matricule. Pour chaque agent,
   son matricule, sa direction, son évaluateur, et deux réponses, OUI ou
   NON : l'auto-évaluation est-elle faite, l'évaluation transmise à la DCH
   (ADR-0307) ? Le chevron de ces deux colonnes les filtre (ADR-0309). Une
   fiche transmise s'ouvre en entier, avec celles des années passées
   (ADR-0319). La page demande l'habilitation « Tableau de bord » ; elle
   s'ouvre depuis le bouton « Suivi des évaluations » de la barre du haut.
   Pour la personne qui dirige la DCH, ce bouton laisse ici la place à
   « Synthèse des évaluations », et le bandeau porte « Évaluation des N+1 »,
   qui l'ouvre et la ferme (ADR-0326, ADR-0327).
   ──────────────────────────────────────────────────────────────── */

/** L'auto-évaluation est faite : transmise au N+1 (ADR-0226). */
const autoFaite = (f: FicheSuivie) => f.etape !== 'auto_non_faite';

/** L'évaluation est faite : la fiche est transmise à la DCH. */
const evaluationFaite = (f: FicheSuivie) => f.etape === 'transmise';

/** Le filtre d'une colonne Oui ou Non : tout, les Oui ou les Non (ADR-0309). */
type Reponse = 'tout' | 'oui' | 'non';
const REPONSES: readonly ChoixDuFiltre<Reponse>[] = [
  { valeur: 'tout', libelle: 'Tout' },
  { valeur: 'oui', libelle: 'Oui' },
  { valeur: 'non', libelle: 'Non' },
];
const garde = (filtre: Reponse, fait: boolean) => filtre === 'tout' || fait === (filtre === 'oui');

/** Un nom ou un matricule, sans accents ni capitales, pour la recherche. */
const plat = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function SuiviDeLaDCHPage() {
  const me = useMe();
  const suivi = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch'],
    queryFn: () => api<SuiviDeLaDCH>('/campagne/dch'),
    retry: false,
  });
  const [recherche, setRecherche] = useState('');
  const [filtreAuto, setFiltreAuto] = useState<Reponse>('tout');
  const [filtreEvaluation, setFiltreEvaluation] = useState<Reponse>('tout');
  const v = suivi.data;

  if (suivi.error) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={null} />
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
      garde(filtreAuto, autoFaite(f)) &&
      garde(filtreEvaluation, evaluationFaite(f)) &&
      (!cherche ||
        plat(`${f.prenom} ${f.nom}`).includes(cherche) ||
        plat(f.matricule).includes(cherche)),
  );

  return (
    <div className="flex flex-col gap-4">
      {me.data?.dirigeLaDCH ? (
        <ActionDeLaBarre>
          <BoutonDeLaBarre href={SYNTHESE_DES_EVALUATIONS}>
            Synthèse des évaluations
          </BoutonDeLaBarre>
        </ActionDeLaBarre>
      ) : null}
      <RetourALAccueil libelle="Accueil" horsCampagne={null} />
      <BandeauDePage
        icone="folder_managed"
        titre="Suivi des évaluations"
        sousTitre={v ? `${TITRE_DE_LA_FICHE} ${v.annee}` : TITRE_DE_LA_FICHE}
        action={
          v?.evaluationDesN1 ? (
            <BoutonDeLEvaluationDesN1 evaluation={v.evaluationDesN1} />
          ) : undefined
        }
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

      {/* Les fiches de l'année : le titre en Anton, la recherche à sa
          droite, le tableau dans la carte (ADR-0233). */}
      <section aria-labelledby="fiches-de-l-annee" className="mt-5 flex flex-col gap-4">
        <TitreDeSection
          id="fiches-de-l-annee"
          droite={
            <RechercheDuTableau
              valeur={recherche}
              onChange={setRecherche}
              placeholder="Nom ou matricule…"
              libelle="Rechercher un agent"
            />
          }
        >
          Fiches de l’année
        </TitreDeSection>
        <CartePleine>
          {!v ? (
            <CorpsDefilant>
              <SqueletteTableau />
            </CorpsDefilant>
          ) : fiches.length === 0 ? (
            <CorpsDefilant className="grid place-items-center py-10">
              <EmptyState
                icon={<Icon name="rate_review" size={22} />}
                title="Aucun agent à évaluer"
              />
            </CorpsDefilant>
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Matricule</Th>
                  <Th>Agent</Th>
                  <Th className="max-md:hidden">Direction</Th>
                  <Th className="max-lg:hidden">Évaluateur</Th>
                  <ThFiltre
                    label="Auto-évaluation"
                    valeur={filtreAuto}
                    choix={REPONSES}
                    onChoisir={setFiltreAuto}
                  />
                  <ThFiltre
                    label="Évaluation"
                    valeur={filtreEvaluation}
                    choix={REPONSES}
                    onChoisir={setFiltreEvaluation}
                  />
                  <Th>
                    <span className="sr-only">Fiche</span>
                  </Th>
                </tr>
              </THead>
              <TBody>
                {/* Rien ne correspond : les en-têtes restent, c'est là qu'on
                    retire le filtre. */}
                {visibles.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        className="py-10"
                        icon={<Icon name="rate_review" size={22} />}
                        title="Aucun résultat"
                      />
                    </td>
                  </tr>
                ) : (
                  visibles.map((f) => <Ligne key={f.employeeId} fiche={f} />)
                )}
              </TBody>
            </Table>
          )}
        </CartePleine>
      </section>
    </div>
  );
}

/** OUI ou NON, en texte simple, au style des noms de colonnes (ADR-0309). */
function OuiNon({ fait }: { fait: boolean }) {
  return (
    <span className="text-[9.5px] font-extrabold tracking-[0.12em] text-ink-muted uppercase">
      {fait ? 'Oui' : 'Non'}
    </span>
  );
}

/**
 * Un agent du suivi : son matricule et son nom, sa direction, son
 * évaluateur, son auto-évaluation et son évaluation, faites ou non.
 */
function Ligne({ fiche: f }: { fiche: FicheSuivie }) {
  // La ligne s'ouvre dès qu'une fiche de l'agent est transmise, de l'année ou
  // d'une année passée (ADR-0319) ; sa propre fiche, non (ADR-0289), sauf
  // pour la personne qui dirige la DCH (ADR-0311).
  const ouvrable = f.ouvrable;
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <Tr>
      <Td className="font-mono text-xs whitespace-nowrap text-ink-muted">{f.matricule}</Td>
      <Td>
        {ouvrable ? (
          <Link
            href={ficheDeLaDCH(f.employeeId)}
            className="font-semibold text-ink-strong hover:text-primary"
          >
            {nom}
          </Link>
        ) : (
          <span className="font-semibold text-ink-strong">{nom}</span>
        )}
      </Td>
      {/* L'abrégé, comme au personnel ; le nom entier en infobulle (ADR-0309). */}
      <Td className="max-md:hidden" title={f.directionNom ?? undefined}>
        {f.direction ?? f.directionNom}
      </Td>
      <Td className="max-lg:hidden">{f.n1 ? `${f.n1.prenom} ${f.n1.nom}` : null}</Td>
      <Td>
        <OuiNon fait={autoFaite(f)} />
      </Td>
      <Td>
        <OuiNon fait={evaluationFaite(f)} />
      </Td>
      <Td className="w-12 text-right">
        {ouvrable ? (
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
