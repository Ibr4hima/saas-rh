'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  parcoursDeLaFiche,
  tauxEnPourCent,
  TITRE_DE_LA_FICHE,
  type FicheSuivie,
  type SuiviDeLaDCH,
} from '@teranga/contracts';
import { classesDeBouton, cn, EmptyState, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { ActionDeLaBarre, BoutonDeLaBarre } from '../../../../components/campagne/coque';
import { BOUTON_DU_BANDEAU, RetourALAccueil } from '../../../../components/campagne/fiche';
import { messageDe } from '../../../../components/campagne/saisie';
import { Repere, RepereEnAttente } from '../../../../components/fiche';
import {
  BandeauDePage,
  OuiNonEnTexte,
  TitreDeSection,
} from '../../../../components/campagne/charte';
import { FicheDeSuivi } from '../../../../components/campagne/fiche-de-suivi';
import { CartePleine, CorpsDefilant } from '../../../../components/gabarit';
import { Icon } from '../../../../components/icons';
import {
  RechercheDuTableau,
  SqueletteTableau,
  ThFiltre,
  type ChoixDuFiltre,
} from '../../../../components/tableau';
import { api, ApiError } from '../../../../lib/api';
import { enregistrerFichier, lireFichier } from '../../../../lib/fichiers';
import {
  BILAN_DES_EVALUATEURS,
  CLE_CAMPAGNE,
  SYNTHESE_DES_EVALUATIONS,
} from '../../../../lib/campagne';
import { useMe } from '../../../../lib/hooks';
import { LectureImpossible } from '../../../../components/campagne/lecture-impossible';

/* ────────────────────────────────────────────────────────────────
   Le suivi des évaluations (ADR-0221, ADR-0256) : chaque agent à évaluer
   cette année, et où en est sa fiche. En tête, les agents à évaluer, puis
   trois parts : le taux de complétude, le taux d'auto-évalués, et les
   fiches en attente d'évaluation (ADR-0381) ; dessous, la liste, qu'on
   cherche par nom ou matricule. Pour chaque agent,
   son matricule, sa direction, son évaluateur, et deux réponses, OUI ou
   NON : l'auto-évaluation est-elle faite, l'évaluation transmise à la DCH
   (ADR-0307) ? Le chevron de ces deux colonnes les filtre (ADR-0309).
   Chaque ligne s'ouvre sur la fiche de suivi de l'agent : ses signataires
   et le workflow de sa fiche (ADR-0347, ADR-0352) ; une fiche transmise
   s'ouvre de là en entier, avec celles des années passées (ADR-0319). La
   page demande l'habilitation « Tableau de bord » ; elle s'ouvre depuis le
   bouton « Suivi des évaluations » de la barre du haut.
   Pour la personne qui dirige la DCH, ce bouton laisse ici la place à
   « Synthèse des évaluations » (ADR-0326, ADR-0327).
   À gauche de la recherche, « Bilan des évaluateurs » mène au bilan de
   chaque évaluateur : ses fiches à évaluer, évaluées, et son taux de
   complétude (ADR-0379). Dans le bandeau, « Télécharger les fiches »
   enregistre toutes les fiches transmises à la DCH, en PDF, dans une
   archive rangée par direction et par projet (ADR-0419).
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
  // La fiche de suivi ouverte, par son agent : elle suit le suivi relu.
  const [ouverte, setOuverte] = useState<string | null>(null);
  const v = suivi.data;

  if (suivi.error) {
    return (
      <div className="flex flex-col gap-4">
        <RetourALAccueil libelle="Accueil" horsCampagne={null} />
        <LectureImpossible
          icone="folder_managed"
          titre={
            suivi.error instanceof ApiError
              ? suivi.error.problem.title
              : 'Impossible d’afficher le suivi des évaluations'
          }
          erreur={suivi.error}
          enCours={suivi.isFetching}
          onReessayer={() => void suivi.refetch()}
        />
      </div>
    );
  }

  const fiches = v?.fiches ?? [];
  // Les parts du bandeau (ADR-0381), sur les agents à évaluer, leurs
  // nombres en seconde ligne.
  const total = fiches.length;
  const transmises = fiches.filter(evaluationFaite).length;
  const autoEvalues = fiches.filter(autoFaite).length;
  // L'auto-évaluation transmise, et rien d'écrit encore par le N+1, ni
  // évaluation ni partie réservée : « Chez le N+1 pour évaluation », comme le
  // dit la fiche de suivi (ADR-0347).
  const enAttente = fiches.filter(
    (f) => parcoursDeLaFiche(f.parcours).statut === 'chez_le_n1',
  ).length;
  const sur = (n: number) => `${n.toLocaleString('fr-FR')} sur ${total.toLocaleString('fr-FR')}`;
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
        // L'année de la campagne, dès la session : le sous-titre ne change
        // pas de longueur quand le suivi arrive (ADR-0396).
        sousTitre={`${TITRE_DE_LA_FICHE} ${v?.annee ?? me.data?.campagne ?? ''}`.trimEnd()}
        action={v ? <TelechargerLesFiches annee={v.annee} fiches={transmises} /> : undefined}
        reperes={
          v
            ? [
                <Repere key="agents" label="Agents à évaluer" valeur={String(total)} />,
                <Repere
                  key="completude"
                  label="Taux de complétude"
                  valeur={tauxEnPourCent(transmises, total)}
                >
                  {sur(transmises)}
                </Repere>,
                <Repere
                  key="autos"
                  label="Taux d’auto-évalués"
                  valeur={tauxEnPourCent(autoEvalues, total)}
                >
                  {sur(autoEvalues)}
                </Repere>,
                <Repere
                  key="attente"
                  label="En attente d’évaluation"
                  valeur={tauxEnPourCent(enAttente, total)}
                >
                  {sur(enAttente)}
                </Repere>,
              ]
            : [
                <RepereEnAttente key="agents" label="Agents à évaluer" />,
                <RepereEnAttente key="completude" label="Taux de complétude" secondeLigne />,
                <RepereEnAttente key="autos" label="Taux d’auto-évalués" secondeLigne />,
                <RepereEnAttente key="attente" label="En attente d’évaluation" secondeLigne />,
              ]
        }
      />

      {/* Les fiches de l'année : le titre en Anton, la recherche à sa
          droite, le tableau dans la carte (ADR-0233). */}
      <section aria-labelledby="fiches-de-l-annee" className="mt-5 flex flex-col gap-4">
        <TitreDeSection
          id="fiches-de-l-annee"
          droite={
            <>
              {/* Le bilan des évaluateurs, à gauche de la recherche (ADR-0379). */}
              <Link
                href={BILAN_DES_EVALUATEURS}
                className={cn(classesDeBouton('secondary', 'sm'), 'h-8')}
              >
                <Icon name="groups" size={16} />
                Bilan des évaluateurs
              </Link>
              <RechercheDuTableau
                valeur={recherche}
                onChange={setRecherche}
                placeholder="Nom ou matricule…"
                libelle="Rechercher un agent"
              />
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
                  visibles.map((f) => (
                    <Ligne key={f.employeeId} fiche={f} onOuvrir={() => setOuverte(f.employeeId)} />
                  ))
                )}
              </TBody>
            </Table>
          )}
        </CartePleine>
      </section>
      {fiches.map((f) =>
        f.employeeId === ouverte ? (
          <FicheDeSuivi key={f.employeeId} fiche={f} onClose={() => setOuverte(null)} />
        ) : null,
      )}
    </div>
  );
}

/**
 * Un agent du suivi : son matricule et son nom, sa direction, son
 * évaluateur, son auto-évaluation et son évaluation, faites ou non. Toute
 * la ligne ouvre sa fiche de suivi (ADR-0347) ; au clavier, son nom.
 */
/**
 * « Télécharger les fiches », dans le bandeau bleu, le bouton blanc de ses
 * gestes (ADR-0419) : l'archive zip « Évaluation annuelle 2026 » des fiches
 * transmises à la DCH, un dossier par direction et par projet rattaché à la
 * Direction générale, lue avec la session puis enregistrée sur le poste.
 * Elle se prépare à chaque clic, une fiche après l'autre : le bouton dit
 * alors « Téléchargement » (ADR-0427), et l'attente se dit sous lui, comme
 * un échec, sur le bleu.
 */
/**
 * L'attente annoncée : un tiers de seconde par fiche environ, pour la
 * dessiner en PDF. Quelques secondes pour une direction, une ou deux
 * minutes pour toute l'APIX.
 */
function preparation(fiches: number): string {
  if (fiches === 1) return 'Préparation de la fiche…';
  const n = fiches.toLocaleString('fr-FR');
  return fiches <= 40
    ? `Préparation des ${n} fiches, quelques secondes…`
    : `Préparation des ${n} fiches, une à deux minutes…`;
}

function TelechargerLesFiches({ annee, fiches }: { annee: number; fiches: number }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const telecharger = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      const contenu = await lireFichier('/campagne/dch/archive');
      enregistrerFichier(
        new Blob([contenu], { type: 'application/zip' }),
        `Évaluation annuelle ${annee}.zip`,
      );
    } catch (e) {
      setErreur(messageDe(e, 'Impossible de télécharger les fiches, réessayez.'));
    } finally {
      setEnCours(false);
    }
  };
  const aucune = fiches === 0;
  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <button
        type="button"
        className={cn(
          BOUTON_DU_BANDEAU,
          enCours ? 'disabled:cursor-progress' : 'disabled:cursor-not-allowed disabled:opacity-75',
        )}
        title={
          aucune
            ? 'Aucune fiche transmise à la DCH pour l’instant'
            : 'Les fiches transmises à la DCH, en PDF, dans une archive zip'
        }
        disabled={enCours || aucune}
        aria-busy={enCours}
        onClick={() => void telecharger()}
      >
        {enCours ? (
          <span
            aria-hidden
            className="size-[17px] animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : (
          <Icon name="download" size={17} />
        )}
        {enCours ? 'Téléchargement' : 'Télécharger les fiches'}
      </button>
      {erreur ? (
        <p role="alert" className="max-w-72 text-[12.5px] leading-snug text-white sm:text-right">
          {erreur}
        </p>
      ) : enCours ? (
        <p role="status" className="max-w-72 text-[12.5px] leading-snug text-white sm:text-right">
          {preparation(fiches)}
        </p>
      ) : null}
    </div>
  );
}

function Ligne({ fiche: f, onOuvrir }: { fiche: FicheSuivie; onOuvrir: () => void }) {
  const nom = `${f.prenom} ${f.nom}`;
  return (
    <Tr className="cursor-pointer" onClick={onOuvrir}>
      <Td className="font-mono text-xs whitespace-nowrap text-ink-muted">{f.matricule}</Td>
      <Td>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOuvrir();
          }}
          aria-haspopup="dialog"
          className="rounded-controle-sm text-left font-semibold text-ink-strong hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
        >
          {nom}
        </button>
        {/* Ses objectifs corrigés en cours de campagne : la fiche de suivi dit quand (ADR-0441). */}
        {f.parcours.objectifsCorrigesLe ? (
          <span className="ml-2 inline-flex rounded-full bg-primary-soft px-2 py-0.5 align-middle text-[11px] font-bold whitespace-nowrap text-primary">
            Objectifs corrigés
          </span>
        ) : null}
      </Td>
      {/* L'abrégé, comme au personnel ; le nom entier en infobulle (ADR-0309). */}
      <Td className="max-md:hidden" title={f.directionNom ?? undefined}>
        {f.direction ?? f.directionNom}
      </Td>
      <Td className="max-lg:hidden">{f.n1 ? `${f.n1.prenom} ${f.n1.nom}` : null}</Td>
      <Td>
        <OuiNonEnTexte oui={autoFaite(f)} />
      </Td>
      <Td>
        <OuiNonEnTexte oui={evaluationFaite(f)} />
      </Td>
      {/* Le chevron dit que la ligne s'ouvre ; le nom porte le geste au clavier. */}
      <Td className="w-12 text-right">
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
