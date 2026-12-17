'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  bilanDesEvaluateurs,
  tauxDeCompletude,
  tauxEnPourCent,
  TITRE_DE_LA_FICHE,
  type BilanDUnEvaluateur,
  type EvaluateurDuSuivi,
  type SuiviDeLaDCH,
} from '@teranga/contracts';
import { cn, EmptyState, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { BilanDeLEvaluateur } from '../../../../../components/campagne/bilan-de-l-evaluateur';
import { Jauge } from '../../../../../components/campagne/chiffres-en-tete';
import { BandeauDePage, TitreDeSection } from '../../../../../components/campagne/charte';
import { RetourALAccueil } from '../../../../../components/campagne/fiche';
import { Repere } from '../../../../../components/fiche';
import { CartePleine, CorpsDefilant } from '../../../../../components/gabarit';
import { Icon } from '../../../../../components/icons';
import {
  SqueletteTableau,
  ThFiltre,
  ThTri,
  useTriLocal,
  type ChoixDuFiltre,
} from '../../../../../components/tableau';
import { api, ApiError } from '../../../../../lib/api';
import { CLE_CAMPAGNE, SUIVI_DE_LA_DCH } from '../../../../../lib/campagne';
import { LectureImpossible } from '../../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   Le bilan des évaluateurs (ADR-0379), ouvert du suivi des évaluations :
   les évaluateurs de la campagne, leur direction, et leurs fiches de
   l'année, à évaluer, évaluées (transmises à la DCH) ou non, avec le taux
   de complétude. L'en-tête « Direction » filtre le tableau, comme au
   classement (ADR-0368) ; les autres en-têtes le trient. La dernière ligne
   fait le total des lignes montrées. Chaque ligne ouvre le détail de
   l'évaluateur. Sur un téléphone, le tableau garde l'évaluateur, sa
   direction et son taux : les nombres sont dans le détail. Le bilan lit
   le suivi : la même habilitation, les mêmes données.
   ──────────────────────────────────────────────────────────────── */

type Colonne = 'evaluateur' | 'aEvaluer' | 'evalues' | 'nonEvalues' | 'taux';

/** Le filtre des directions : « Tout », puis chaque direction des évaluateurs. */
const TOUT = 'tout';

/** La direction d'un évaluateur, telle que le tableau l'écrit : son abrégé, sinon son nom. */
const directionDe = (e: EvaluateurDuSuivi) => e.direction ?? e.directionNom;

const fichesDe = (b: BilanDUnEvaluateur) => b.transmises.length + b.nonTransmises.length;

export default function BilanDesEvaluateursPage() {
  const suivi = useQuery({
    queryKey: [...CLE_CAMPAGNE, 'dch'],
    queryFn: () => api<SuiviDeLaDCH>('/campagne/dch'),
    retry: false,
  });
  const [filtre, setFiltre] = useState<string>(TOUT);
  // Le détail ouvert, par son évaluateur : il suit le suivi relu.
  const [ouvert, setOuvert] = useState<string | null>(null);
  const v = suivi.data;
  const bilan = v ? bilanDesEvaluateurs(v) : null;
  const evaluateurs = bilan?.evaluateurs ?? [];

  const directions: ChoixDuFiltre<string>[] = [
    { valeur: TOUT, libelle: 'Tout' },
    ...[...new Set(evaluateurs.flatMap((b) => directionDe(b.evaluateur) ?? []))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
      .map((d) => ({ valeur: d, libelle: d })),
  ];
  // Une direction disparue du bilan relu ne filtre plus rien.
  const direction = directions.some((d) => d.valeur === filtre) ? filtre : TOUT;
  const tri = useTriLocal<BilanDUnEvaluateur, Colonne>(
    evaluateurs.filter((b) => direction === TOUT || directionDe(b.evaluateur) === direction),
    {
      evaluateur: (b) => `${b.evaluateur.nom} ${b.evaluateur.prenom}`,
      aEvaluer: fichesDe,
      evalues: (b) => b.transmises.length,
      nonEvalues: (b) => b.nonTransmises.length,
      taux: (b) => b.taux,
    },
    { colonne: 'evaluateur' },
    // Les plus en retard d'abord : le taux monte, les fiches restantes descendent.
    { aEvaluer: 'desc', evalues: 'desc', nonEvalues: 'desc', taux: 'asc' },
  );

  if (suivi.error) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil
          libelle="Suivi des évaluations"
          href={SUIVI_DE_LA_DCH}
          horsCampagne={{ href: SUIVI_DE_LA_DCH }}
        />
        <LectureImpossible
          icone="groups"
          titre={
            suivi.error instanceof ApiError
              ? suivi.error.problem.title
              : 'Impossible d’afficher le bilan des évaluateurs'
          }
          erreur={suivi.error}
          enCours={suivi.isFetching}
          onReessayer={() => void suivi.refetch()}
        />
      </div>
    );
  }

  const fiches = v?.fiches ?? [];
  const transmises = fiches.filter((f) => f.etape === 'transmise').length;
  const total = tri.lignes.reduce(
    (t, b) => ({ fiches: t.fiches + fichesDe(b), transmises: t.transmises + b.transmises.length }),
    { fiches: 0, transmises: 0 },
  );
  const sansEvaluateur = bilan?.sansEvaluateur.length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <RetourALAccueil
        libelle="Suivi des évaluations"
        href={SUIVI_DE_LA_DCH}
        horsCampagne={{ href: SUIVI_DE_LA_DCH }}
      />
      <BandeauDePage
        icone="groups"
        titre="Bilan des évaluateurs"
        sousTitre={v ? `${TITRE_DE_LA_FICHE} ${v.annee}` : TITRE_DE_LA_FICHE}
        reperes={
          v
            ? [
                <Repere
                  key="evaluateurs"
                  label="Évaluateurs"
                  valeur={String(evaluateurs.length)}
                />,
                <Repere key="agents" label="Agents à évaluer" valeur={String(fiches.length)} />,
                <Repere key="evalues" label="Agents évalués" valeur={String(transmises)} />,
                <Repere
                  key="taux"
                  label="Taux de complétude"
                  valeur={tauxEnPourCent(transmises, fiches.length)}
                />,
              ]
            : undefined
        }
      />

      <section aria-labelledby="evaluateurs" className="mt-5 flex flex-col gap-4">
        <TitreDeSection id="evaluateurs" nombre={v ? tri.lignes.length : undefined}>
          Évaluateurs
        </TitreDeSection>
        <CartePleine>
          {!v ? (
            <CorpsDefilant>
              <SqueletteTableau />
            </CorpsDefilant>
          ) : evaluateurs.length === 0 ? (
            <CorpsDefilant className="grid place-items-center py-10">
              <EmptyState icon={<Icon name="groups" size={22} />} title="Aucun évaluateur" />
            </CorpsDefilant>
          ) : (
            <Table>
              <THead>
                <tr>
                  <ThTri
                    label="Évaluateur"
                    colonne="evaluateur"
                    courant={tri.colonne}
                    sens={tri.sens}
                    onTrier={tri.trier}
                  />
                  <ThFiltre
                    label="Direction"
                    valeur={direction}
                    choix={directions}
                    onChoisir={setFiltre}
                  />
                  <ThTri
                    label="À évaluer"
                    colonne="aEvaluer"
                    courant={tri.colonne}
                    sens={tri.sens}
                    onTrier={tri.trier}
                    droite
                    className="max-sm:hidden"
                  />
                  <ThTri
                    label="Évalué"
                    colonne="evalues"
                    courant={tri.colonne}
                    sens={tri.sens}
                    onTrier={tri.trier}
                    droite
                    className="max-sm:hidden"
                  />
                  <ThTri
                    label="Non évalué"
                    colonne="nonEvalues"
                    courant={tri.colonne}
                    sens={tri.sens}
                    onTrier={tri.trier}
                    droite
                    className="max-sm:hidden"
                  />
                  <ThTri
                    label={
                      <>
                        <span className="max-sm:hidden">Taux de complétude</span>
                        {/* Sur un téléphone, l'intitulé court : le taux reste à l'écran. */}
                        <span className="sm:hidden">
                          Taux<span className="sr-only"> de complétude</span>
                        </span>
                      </>
                    }
                    colonne="taux"
                    courant={tri.colonne}
                    sens={tri.sens}
                    onTrier={tri.trier}
                    droite
                  />
                  <Th className="w-12 max-sm:hidden">
                    <span className="sr-only">Détail</span>
                  </Th>
                </tr>
              </THead>
              <TBody>
                {/* Rien ne correspond : les en-têtes restent, c'est là qu'on
                    retire le filtre. */}
                {tri.lignes.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        className="py-10"
                        icon={<Icon name="groups" size={22} />}
                        title="Aucun résultat"
                      />
                    </td>
                  </tr>
                ) : (
                  tri.lignes.map((b) => (
                    <Ligne
                      key={b.evaluateur.employeeId}
                      bilan={b}
                      onOuvrir={() => setOuvert(b.evaluateur.employeeId)}
                    />
                  ))
                )}
              </TBody>
              {tri.lignes.length > 0 ? (
                <tfoot>
                  <tr className="border-t border-line bg-surface-raised">
                    <Td colSpan={2} className="font-bold text-ink-strong">
                      Total
                      {direction !== TOUT ? (
                        <span className="font-semibold text-ink-muted"> · {direction}</span>
                      ) : null}
                    </Td>
                    <Td className="text-right font-bold text-ink-strong tabular-nums max-sm:hidden">
                      {total.fiches}
                    </Td>
                    <Td className="text-right font-bold text-ink-strong tabular-nums max-sm:hidden">
                      {total.transmises}
                    </Td>
                    <Td className="text-right font-bold text-ink-strong tabular-nums max-sm:hidden">
                      {total.fiches - total.transmises}
                    </Td>
                    <Td>
                      <Taux transmises={total.transmises} fiches={total.fiches} fort />
                    </Td>
                    <Td className="max-sm:hidden" />
                  </tr>
                </tfoot>
              ) : null}
            </Table>
          )}
        </CartePleine>
        {/* Une fiche sans évaluateur n'a personne à qui revenir : elle ne
            compte dans aucune ligne, et la page le dit. */}
        {sansEvaluateur > 0 ? (
          <p className="flex gap-2 text-[12.5px] leading-relaxed text-ink-muted">
            <Icon name="info_i" size={16} className="mt-0.5 shrink-0" />
            <span>
              {sansEvaluateur === 1
                ? 'Une fiche sans évaluateur n’entre pas dans ce bilan : l’administration de la campagne l’attribue dans « Qui évalue qui ».'
                : `${sansEvaluateur} fiches sans évaluateur n’entrent pas dans ce bilan : l’administration de la campagne les attribue dans « Qui évalue qui ».`}
            </span>
          </p>
        ) : null}
      </section>
      {evaluateurs.map((b) =>
        b.evaluateur.employeeId === ouvert ? (
          <BilanDeLEvaluateur
            key={b.evaluateur.employeeId}
            bilan={b}
            onClose={() => setOuvert(null)}
          />
        ) : null,
      )}
    </div>
  );
}

/**
 * Un évaluateur du bilan : son nom et son poste, sa direction, ses fiches
 * à évaluer, évaluées et non évaluées, son taux de complétude. Toute la
 * ligne ouvre son détail ; au clavier, son nom.
 */
function Ligne({ bilan: b, onOuvrir }: { bilan: BilanDUnEvaluateur; onOuvrir: () => void }) {
  const e = b.evaluateur;
  const fiches = fichesDe(b);
  return (
    <Tr className="cursor-pointer" onClick={onOuvrir}>
      <Td>
        <button
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            onOuvrir();
          }}
          aria-haspopup="dialog"
          className="rounded-controle-sm text-left font-semibold text-ink-strong hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
        >
          {e.prenom} {e.nom}
        </button>
        {e.poste ? (
          <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted max-sm:hidden">
            {e.poste}
          </span>
        ) : null}
      </Td>
      {/* L'abrégé, comme au suivi ; le nom entier en infobulle (ADR-0309). */}
      <Td title={e.directionNom ?? undefined}>{directionDe(e)}</Td>
      <Td className="text-right tabular-nums max-sm:hidden">{fiches}</Td>
      <Td className="text-right tabular-nums max-sm:hidden">{b.transmises.length}</Td>
      <Td className="text-right tabular-nums max-sm:hidden">{b.nonTransmises.length}</Td>
      <Td>
        <Taux transmises={b.transmises.length} fiches={fiches} />
      </Td>
      {/* Le chevron dit que la ligne s'ouvre ; le nom porte le geste au clavier. */}
      <Td className="w-12 text-right max-sm:hidden">
        <span
          aria-hidden
          className="inline-flex size-8 items-center justify-center rounded-full text-ink-muted"
        >
          <Icon name="chevron_right" size={18} />
        </span>
      </Td>
    </Tr>
  );
}

/** Le taux d'une ligne : sa jauge, puis le pour cent, aligné à droite. */
function Taux({
  transmises,
  fiches,
  fort = false,
}: {
  transmises: number;
  fiches: number;
  fort?: boolean;
}) {
  return (
    <span className="flex items-center justify-end gap-2.5">
      <Jauge part={tauxDeCompletude(transmises, fiches)} className="w-16 max-sm:hidden" />
      <span
        className={cn(
          'min-w-[3.25rem] text-right whitespace-nowrap text-ink-strong tabular-nums',
          fort ? 'font-bold' : 'font-semibold',
        )}
      >
        {tauxEnPourCent(transmises, fiches)}
      </span>
    </span>
  );
}
