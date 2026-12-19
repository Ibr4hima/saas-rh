'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import {
  BILAN_GENERAL_DU_N1,
  ceQuiManqueALaPartieReservee,
  competencesDe,
  dateEnLettres,
  LONGUEURS_DE_LA_FICHE,
  MAXIMUMS_DE_LA_FICHE,
  NIVEAUX,
  NIVEAUX_DE_COMPETENCE,
  pointsDuBilan,
  sansLignesVides,
  SYNTHESE_GENERALE,
  UNE_PHRASE,
  type AppreciationDuN1,
  type AutoEvaluation,
  type EcritureDeLEvaluation,
  type EvaluationDuN1,
  type Niveau,
  type ObjectifEvalue,
  type PartieReservee,
  type PersonneDeLaCampagne,
} from '@teranga/contracts';
import { Card, Checkbox, cn, DateInput, Field } from '@teranga/ui';
import { BoutonAjouter } from '../bouton-ajouter';
import { ChoixDesFormations } from './choix-des-formations';
import { ChoixDeNiveau, MinimumDeCaracteres, NiveauDonne, ZoneDeTexte } from './saisie';
import { Icon } from '../icons';
import {
  AppreciationDeLAgentEnLecture,
  AucunObjectif,
  AutresRealisationsEnLecture,
  CarteDeLaFiche,
  DeuxParDeux,
  EnTeteDeLObjectif,
  GrilleDesCompetences,
  PAR_L_AGENT,
  PAR_LE_N1,
  PHRASES_DU_N1,
  Question,
  RecapitulatifEnLecture,
  Reponse,
  SouhaitsEnLecture,
} from './auto-evaluation';
import type { Changement } from './enregistrement';
import { ChoixDeLaNote, NoteDonnee, NoteObtenue, ReleveDesNotes } from './notes';

/* ────────────────────────────────────────────────────────────────
   L'évaluation par le N+1, sur la fiche S1/EN05 (ADR-0216) : la fiche
   entière, dans son ordre, les parties de l'agent en lecture, celles du N+1
   à remplir. Pour chaque objectif, l'auto-évaluation de l'agent et
   l'appréciation du N+1 côte à côte sur un grand écran. Puis les
   compétences, la synthèse que la grille remplit (ADR-0292), les besoins
   en formation (ADR-0272), les préoccupations et les souhaits de l'agent.
   Puis la partie réservée à la hiérarchie, que le N+1 remplit avec
   l'évaluation, hors de la présence de l'agent (ADR-0422), et la
   confirmation de l'entretien, qui ferme la fiche avant la transmission
   pour signature (ADR-0424). Les intitulés sont ceux de la fiche de la DCH.
   Transmise, la même fiche se lit.
   ──────────────────────────────────────────────────────────────── */

/** Une modification de l'évaluation, hors de la partie réservée. */
type MiseAJour = (maj: (e: EvaluationDuN1) => EvaluationDuN1) => void;

const appreciationVide = (): AppreciationDuN1 => ({ note: null, commentaire: '' });

/**
 * La fiche du N+1. Obligatoires, et marqués d'un astérisque : la note de
 * chaque objectif, de 100 à 25 (ADR-0323), la justification d'une moyenne
 * arrondie à 50, chaque compétence (les cinq compétences managériales
 * comprises quand l'agent encadre une équipe, ADR-0295), puis la
 * compréhension et la tenue du poste, et le bilan général. Sans `onChange`,
 * la fiche se lit ; avec, la partie réservée s'écrit avec le reste, avant
 * la transmission pour signature (ADR-0422). Sans `reservee`, elle
 * s'arrête avant la partie réservée : c'est celle de l'agent (ADR-0217).
 * Avec `onChangeDeLaReservee`, la partie réservée seule s'écrit : celle
 * d'une fiche transmise sans elle, avant l'ADR-0422 (ADR-0356). Les
 * commentaires du N+2, en lecture ou à écrire, ferment la partie réservée
 * (ADR-0218). Les commentaires de l'agent, à écrire avant de valider ou en
 * lecture une fois validée, ferment la fiche (ADR-0294).
 */
export function FicheDuN1({
  annee,
  objectifs,
  encadreUneEquipe,
  auto,
  evaluation: ecrite,
  reservee,
  commentairesDuN2,
  commentairesDeLAgent,
  entretien,
  onChange,
  onChangeDeLaReservee,
}: {
  annee: number;
  objectifs: readonly ObjectifEvalue[];
  /** La grille compte les compétences managériales (ADR-0295). */
  encadreUneEquipe: boolean;
  auto: AutoEvaluation;
  evaluation: EvaluationDuN1;
  reservee: PartieReservee | null;
  commentairesDuN2?: ReactNode;
  /** Les commentaires de l'agent, au bas de la fiche (ADR-0294). */
  commentairesDeLAgent?: ReactNode;
  /**
   * Pendant la saisie : l'agent reçu en entretien, et les bornes de la date
   * de l'entretien, de la transmission de l'auto-évaluation à aujourd'hui
   * (ADR-0265).
   */
  entretien?: SaisieDeLEntretien;
  onChange?: Changement<EcritureDeLEvaluation>;
  /** La partie réservée seule à écrire : une fiche transmise sans elle, avant l'ADR-0422. */
  onChangeDeLaReservee?: Changement<PartieReservee>;
}) {
  // En lecture, les lignes laissées vides d'un tableau ne se montrent pas.
  const evaluation = onChange ? ecrite : sansLignesVides(ecrite);
  const changer: MiseAJour | undefined = onChange
    ? (maj) => onChange((x) => ({ ...x, evaluation: maj(x.evaluation) }))
    : undefined;
  // Avec l'évaluation, avant la transmission (ADR-0422) ; seule, après,
  // sur une fiche transmise sans elle (ADR-0356).
  const reserver = onChangeDeLaReservee
    ? (maj: Partial<PartieReservee>) => onChangeDeLaReservee((r) => ({ ...r, ...maj }))
    : onChange
      ? (maj: Partial<PartieReservee>) =>
          onChange((x) => ({ ...x, reservee: { ...x.reservee, ...maj } }))
      : undefined;

  return (
    <>
      <RecapitulatifEnLecture auto={auto} qui={PAR_L_AGENT} />
      <Resultats
        annee={annee}
        objectifs={objectifs}
        auto={auto}
        evaluation={evaluation}
        onChange={changer}
      />
      <Competences
        encadreUneEquipe={encadreUneEquipe}
        auto={auto}
        evaluation={evaluation}
        onChange={changer}
      />
      <Synthese objectifs={objectifs} encadreUneEquipe={encadreUneEquipe} evaluation={evaluation} />
      <Formations evaluation={evaluation} onChange={changer} />
      <SouhaitsEnLecture auto={auto} qui={PAR_L_AGENT} />
      {/* Après les souhaits de l'agent, la partie réservée, hors de sa
          présence (ADR-0422) ; puis l'entretien, qui ferme la fiche
          (ADR-0424). */}
      {reservee ? (
        <Reservee
          reservee={reservee}
          commentairesDuN2={commentairesDuN2}
          onChange={reserver}
          transmise={Boolean(onChangeDeLaReservee)}
        />
      ) : null}
      <Entretien evaluation={evaluation} saisie={entretien} onChange={changer} />
      {commentairesDeLAgent}
    </>
  );
}

/**
 * Ce que la confirmation de l'entretien sait : l'agent et les bornes de la
 * date (ADR-0265). L'entretien se tient à la convenance de l'agent et du
 * N+1, sans se fixer sur la plateforme (ADR-0348).
 */
export interface SaisieDeLEntretien {
  agent: string;
  du: string | null;
  au: string;
}

/**
 * L'entretien avec l'agent, après ses préoccupations et ses souhaits, et la
 * partie réservée sur la fiche du N+1 : il ferme la fiche (ADR-0265,
 * ADR-0424). Pendant la
 * saisie, le N+1 confirme l'avoir tenu, puis en donne la date, entre la
 * transmission de l'auto-évaluation et le jour même : sans les deux, ni
 * « Valider » ni « Transmettre ». En lecture, la date seule, s'il y en a
 * une.
 */
function Entretien({
  evaluation: e,
  saisie,
  onChange,
}: {
  evaluation: EvaluationDuN1;
  saisie?: SaisieDeLEntretien;
  onChange?: MiseAJour;
}) {
  const id = useId();
  if (!onChange || !saisie) {
    return e.dateDeLEntretien ? (
      <Card className="mt-5 px-5 py-4">
        <LibelleLu>Date de l’entretien</LibelleLu>
        <p className="text-[13.5px] font-semibold text-ink-strong">
          {dateEnLettres(e.dateDeLEntretien)}
        </p>
      </Card>
    ) : null;
  }
  return (
    <Card className="mt-5 flex flex-col gap-4 px-5 py-5">
      <label className="flex cursor-pointer items-start gap-3">
        <Checkbox
          className="mt-[3px]"
          checked={e.entretienConfirme}
          onChange={(ev) => {
            const coche = ev.target.checked;
            // Décochée, la case emporte la date avec elle.
            onChange((x) => ({
              ...x,
              entretienConfirme: coche,
              dateDeLEntretien: coche ? x.dateDeLEntretien : null,
            }));
          }}
        />
        <span className="text-sm leading-relaxed font-medium text-ink-strong">
          Je confirme avoir eu un entretien avec {saisie.agent} pour échanger sur son évaluation.
          <span className="text-danger"> *</span>
        </span>
      </label>
      {e.entretienConfirme ? (
        <Field label="Date de l’entretien" htmlFor={id} required className="max-w-xs">
          <DateInput
            id={id}
            value={e.dateDeLEntretien ?? ''}
            min={saisie.du ?? undefined}
            max={saisie.au}
            onChange={(ev) => {
              const le = ev.target.value || null;
              onChange((x) => ({ ...x, dateDeLEntretien: le }));
            }}
          />
        </Field>
      ) : null}
    </Card>
  );
}

// ──────────────────────────────────────────────── les pièces

/** L'intitulé d'un choix, au-dessus de lui, comme celui d'un champ. */
function Libelle({ children, requise = false }: { children: ReactNode; requise?: boolean }) {
  return (
    <p className="mb-1.5 text-sm font-medium text-ink-strong">
      {children}
      {requise ? <span className="text-danger"> *</span> : null}
    </p>
  );
}

/** L'intitulé d'une valeur en lecture, petit et gris. */
function LibelleLu({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-[12.5px] font-semibold text-ink-muted">{children}</p>;
}

/** Un texte en lecture, sans intitulé. */
function TexteLu({ texte }: { texte: string }) {
  return texte.trim() ? (
    <p className="text-[13.5px] leading-relaxed break-words whitespace-pre-line text-ink-strong">
      {texte.trim()}
    </p>
  ) : (
    <p className="text-[13px] text-ink-muted">Non renseigné</p>
  );
}

/** Une partie d'une carte, sous son titre, séparée de la suivante par un filet. */
function SousPartie({
  titre,
  chapeau,
  requise = false,
  aside,
  children,
}: {
  titre: string;
  chapeau?: string;
  /** Marquée d'un astérisque, comme un champ obligatoire. */
  requise?: boolean;
  /** À droite du titre, sur sa ligne : ce qu'il reste à écrire (ADR-0342). */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const intitule = (
    <h3 className="min-w-0 text-[13.5px] leading-snug font-bold text-ink-strong">
      {titre}
      {requise ? <span className="text-danger"> *</span> : null}
    </h3>
  );
  return (
    <section className="border-b border-line-soft last:border-b-0">
      <div className="px-5 pt-5">
        {aside ? (
          <div className="flex items-baseline justify-between gap-3">
            {intitule}
            {aside}
          </div>
        ) : (
          intitule
        )}
        {chapeau ? <p className="mt-1 text-[12.5px] text-ink-muted">{chapeau}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Un volet de l'évaluation d'un objectif : celui de l'agent, en lecture, sur
 * le fond des données lues ; celui du N+1, à côté.
 */
function Volet({
  titre,
  lecture = false,
  children,
}: {
  titre: string;
  lecture?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-bloc border p-4',
        lecture ? 'border-bloc-line bg-bloc' : 'border-line-soft bg-surface',
      )}
    >
      <h3 className="-mb-1 text-[9.5px] font-bold tracking-[0.11em] text-ink-muted uppercase">
        {titre}
      </h3>
      {children}
    </section>
  );
}

// ──────────────────────────────────────────────── 2. les résultats

function Resultats({
  annee,
  objectifs,
  auto,
  evaluation: e,
  onChange,
}: {
  annee: number;
  objectifs: readonly ObjectifEvalue[];
  auto: AutoEvaluation;
  evaluation: EvaluationDuN1;
  onChange?: MiseAJour;
}) {
  const changer = (id: string, maj: Partial<AppreciationDuN1>) =>
    onChange?.((x) => ({
      ...x,
      objectifs: { ...x.objectifs, [id]: { ...appreciationVide(), ...x.objectifs[id], ...maj } },
    }));
  return (
    <CarteDeLaFiche
      titre="Évaluation des résultats"
      chapeau={`L’atteinte des objectifs fixés pour ${annee}.`}
    >
      {objectifs.length === 0 ? (
        <AucunObjectif />
      ) : (
        <ol>
          {objectifs.map((o, i) => {
            const n1 = e.objectifs[o.id] ?? appreciationVide();
            return (
              <li key={o.id} className="flex flex-col gap-4 border-b border-line-soft px-5 py-5">
                <EnTeteDeLObjectif objectif={o} rang={i + 1} />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Volet titre="Auto-évaluation de l’agent" lecture>
                    <AppreciationDeLAgentEnLecture appreciation={auto.objectifs[o.id]} />
                  </Volet>
                  <Volet titre="Appréciation du N+1">
                    {onChange ? (
                      <>
                        <div>
                          <Libelle requise>Note</Libelle>
                          <ChoixDeLaNote
                            legende={`Note de l’objectif ${i + 1}`}
                            valeur={n1.note}
                            onChange={(note) => changer(o.id, { note })}
                          />
                        </div>
                        {/* Obligatoire, en une phrase au moins (ADR-0339). */}
                        <Question
                          question="Commentaire"
                          requise
                          unePhrase
                          valeur={n1.commentaire}
                          onChange={(commentaire) => changer(o.id, { commentaire })}
                        />
                      </>
                    ) : (
                      <>
                        <div>
                          <LibelleLu>Note</LibelleLu>
                          <NoteDonnee note={n1.note} />
                        </div>
                        <Reponse question="Commentaire" texte={n1.commentaire} />
                      </>
                    )}
                  </Volet>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {/* Les notes de l'agent et du N+1, leurs moyennes, et l'arrondi à 2 (ADR-0276, ADR-0338). */}
      <ReleveDesNotes
        objectifs={objectifs}
        auto={auto}
        evaluation={e}
        onArrondi={onChange ? (maj) => onChange((x) => ({ ...x, ...maj })) : undefined}
      />
      <AutresRealisationsEnLecture auto={auto} />
    </CarteDeLaFiche>
  );
}

// ──────────────────────────────────────────────── 3. les compétences

/**
 * La grille du N+1, ses phrases, et sous chaque compétence le niveau que
 * l'agent s'est donné dans son auto-évaluation (ADR-0297).
 */
function Competences({
  encadreUneEquipe,
  auto,
  evaluation: e,
  onChange,
}: {
  encadreUneEquipe: boolean;
  auto: AutoEvaluation;
  evaluation: EvaluationDuN1;
  onChange?: MiseAJour;
}) {
  return (
    <GrilleDesCompetences
      qui={PAR_LE_N1}
      encadreUneEquipe={encadreUneEquipe}
      niveaux={e.competences}
      phrases={PHRASES_DU_N1}
      parLAgent={auto.competences}
      onChange={
        onChange
          ? (cle, niveau) =>
              onChange((x) => ({ ...x, competences: { ...x.competences, [cle]: niveau } }))
          : undefined
      }
    />
  );
}

// ──────────────────────────────────────────────── 4. la synthèse

/**
 * La note obtenue (ADR-0323), puis le bilan global, que la grille des
 * compétences remplit (ADR-0292) : les compétences notées A en points forts,
 * celles notées C ou D en points faibles, en puces. Les deux suivent la
 * saisie du N+1, et se relisent tels quels.
 */
function Synthese({
  objectifs,
  encadreUneEquipe,
  evaluation: e,
}: {
  objectifs: readonly ObjectifEvalue[];
  encadreUneEquipe: boolean;
  evaluation: EvaluationDuN1;
}) {
  const points = pointsDuBilan(e.competences, encadreUneEquipe);
  return (
    <CarteDeLaFiche titre="Synthèse de l’évaluation" qui={PAR_LE_N1}>
      <SousPartie titre="Note obtenue">
        <NoteObtenue objectifs={objectifs} evaluation={e} encadreUneEquipe={encadreUneEquipe} />
      </SousPartie>
      <SousPartie titre="Bilan global">
        <DeuxParDeux className="pt-4">
          <Reponse question="Points forts" texte={points.forts.join('\n')} enPuces vide="Néant" />
          <Reponse
            question="Points faibles"
            texte={points.faibles.join('\n')}
            enPuces
            vide="Néant"
          />
        </DeuxParDeux>
      </SousPartie>
    </CarteDeLaFiche>
  );
}

// ──────────────────────────────────────────────── 5. les besoins en formation

/**
 * Les besoins en formation, que remplit le N+1 (ADR-0272, ADR-0292) : la
 * liste des formations souhaitées, sans justification (ADR-0357), choisies
 * dans le catalogue (ADR-0385). Les objectifs de l'année suivante ne se
 * fixent plus pendant l'évaluation.
 */
function Formations({
  evaluation: e,
  onChange,
}: {
  evaluation: EvaluationDuN1;
  onChange?: MiseAJour;
}) {
  return (
    <CarteDeLaFiche
      titre="Besoins en formation"
      chapeau={
        onChange
          ? 'Les formations que le N+1 juge nécessaires, à choisir dans la liste.'
          : 'Les formations que le N+1 juge nécessaires.'
      }
      qui={PAR_LE_N1}
    >
      <div className="pt-2">
        <ChoixDesFormations
          formations={e.formations}
          max={MAXIMUMS_DE_LA_FICHE.formations}
          onChange={onChange ? (formations) => onChange((x) => ({ ...x, formations })) : undefined}
        />
      </div>
    </CarteDeLaFiche>
  );
}

// ──────────────────────────────────────────────── les tableaux

/** Ce qu'une case reçoit de son tableau : son identifiant, son nom pour les lecteurs d'écran. */
export interface AttributsDeCase {
  id: string;
  'aria-label': string;
  autoFocus?: boolean;
}

/** Une case de texte d'un tableau : une ligne, qui s'allonge avec ce qu'on y écrit. */
export function CelluleDeTexte({
  valeur,
  max,
  onChange,
  ...attrs
}: AttributsDeCase & { valeur: string; max: number; onChange: (texte: string) => void }) {
  return (
    <ZoneDeTexte
      {...attrs}
      rows={1}
      max={max}
      value={valeur}
      onChange={(ev) => onChange(ev.target.value)}
      className="min-h-10 py-2"
    />
  );
}

/**
 * Un tableau de la fiche à remplir, ligne par ligne : les formations, et
 * les objectifs de l'année que fixe le N+1 (ADR-0274). Sur une zone large, une ligne par entrée sous les titres des colonnes, comme
 * sur la fiche ; sur une zone étroite, chaque entrée s'empile, chaque case
 * sous son titre ; d'une seule colonne, comme les formations, la case suit
 * le titre de l'entrée (ADR-0357). Sans `onChange`, le tableau se lit ; vide, il dit
 * « Néant », comme le PDF. Avec un minimum, il montre d'emblée autant de
 * lignes à remplir, qui ne s'enregistrent qu'à la première frappe, et n'en
 * retire pas en dessous (ADR-0239). Avec `requises`, pendant la saisie, le
 * titre de chaque colonne porte l'astérisque d'un champ obligatoire.
 */
export function Tableau<L>({
  nom,
  leNom,
  colonnes,
  requises = false,
  gabarit,
  lignes: ecrites,
  min = 0,
  max,
  ajouter,
  vide,
  lecture,
  saisie,
  onChange,
}: {
  /** « Action » : le titre d'une entrée sur une zone étroite. */
  nom: string;
  /** « l'action » : pour retirer une entrée. */
  leNom: string;
  colonnes: readonly string[];
  /** Chaque case à remplir : son titre porte un astérisque pendant la saisie. */
  requises?: boolean;
  /** Les colonnes, sur une zone large : le numéro, les cases, le retrait. */
  gabarit: string;
  lignes: readonly L[];
  /** Les lignes que le tableau montre au moins pendant la saisie. */
  min?: number;
  max: number;
  ajouter: string;
  vide: () => L;
  lecture: (l: L) => string[];
  saisie: (
    l: L,
    changer: (maj: Partial<L>) => void,
    attrs: (colonne: number) => AttributsDeCase,
  ) => ReactNode[];
  onChange?: (lignes: L[]) => void;
}) {
  const uid = useId();
  // Pendant la saisie, des lignes vides jusqu'au minimum.
  const lignes: readonly L[] =
    onChange && ecrites.length < min
      ? [...ecrites, ...Array.from({ length: min - ecrites.length }, vide)]
      : ecrites;
  // Une clé par ligne, qui la suit quand une ligne au-dessus se retire.
  const suivante = useRef(lignes.length);
  const [cles, setCles] = useState(() => lignes.map((_, i) => i));
  const [nouvelle, setNouvelle] = useState<number | null>(null);
  const cleDe = (i: number) => (cles.length === lignes.length ? cles[i]! : i);
  const etoile =
    requises && onChange ? (
      <span aria-hidden className="text-danger">
        {' '}
        *
      </span>
    ) : null;

  if (!onChange && lignes.length === 0) {
    return <p className="px-5 pt-3 pb-5 text-[13px] text-ink-muted">Néant</p>;
  }

  const ajouterUneLigne = () => {
    const cle = suivante.current++;
    setCles((c) => [...c, cle]);
    setNouvelle(cle);
    onChange?.([...lignes, vide()]);
  };
  const retirer = (i: number) => {
    setCles((c) => c.filter((_, k) => k !== i));
    onChange?.(lignes.filter((_, k) => k !== i));
  };

  return (
    <div className="@container px-5 pt-3 pb-5">
      {lignes.length > 0 ? (
        <>
          <div
            aria-hidden
            className={cn('hidden gap-x-3 border-b border-line-soft pb-2 @[46rem]:grid', gabarit)}
          >
            <span className={TITRE_DE_COLONNE}>N°</span>
            {colonnes.map((c) => (
              <span key={c} className={TITRE_DE_COLONNE}>
                {c}
                {etoile}
              </span>
            ))}
          </div>
          <ol>
            {lignes.map((l, i) => {
              const cle = cleDe(i);
              const attrs = (colonne: number): AttributsDeCase => ({
                id: `${uid}-${cle}-${colonne}`,
                'aria-label': `${colonnes[colonne]}, ${nom.toLocaleLowerCase('fr')} ${i + 1}`,
                autoFocus: colonne === 0 && cle === nouvelle ? true : undefined,
              });
              const cases = onChange
                ? saisie(
                    l,
                    (maj) => onChange(lignes.map((x, k) => (k === i ? { ...x, ...maj } : x))),
                    attrs,
                  )
                : lecture(l).map((texte, k) => <CaseLue key={k} texte={texte} />);
              return (
                <li
                  key={cle}
                  className={cn(
                    'grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2.5 border-b border-line-soft py-3 last:border-b-0 @[46rem]:gap-y-0',
                    gabarit,
                  )}
                >
                  <p className="text-[10.5px] font-bold tracking-[0.12em] text-accent-text uppercase @[46rem]:pt-2.5 @[46rem]:text-[12.5px] @[46rem]:tracking-normal @[46rem]:text-ink-muted @[46rem]:tabular-nums">
                    <span className="@[46rem]:sr-only">{nom} </span>
                    {i + 1}
                  </p>
                  {cases.map((c, k) => (
                    <div key={k} className="col-span-2 min-w-0 @[46rem]:col-span-1">
                      {/* Une seule colonne : le titre de l'entrée la nomme déjà (ADR-0357). */}
                      {colonnes.length > 1 ? (
                        <p
                          aria-hidden
                          className="mb-1 text-[12px] font-semibold text-ink-muted @[46rem]:hidden"
                        >
                          {colonnes[k]}
                          {etoile}
                        </p>
                      ) : null}
                      {c}
                    </div>
                  ))}
                  {onChange && lignes.length > min ? (
                    <button
                      type="button"
                      aria-label={`Retirer ${leNom} ${i + 1}`}
                      title="Retirer"
                      onClick={() => retirer(i)}
                      className="col-start-2 row-start-1 grid size-7 place-items-center self-start rounded-full text-ink-muted/70 transition-colors duration-150 outline-none hover:bg-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-primary/35 @[46rem]:col-start-auto @[46rem]:row-start-auto @[46rem]:mt-1.5"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
      {onChange && lignes.length < max ? (
        <BoutonAjouter
          libelle={ajouter}
          onClick={ajouterUneLigne}
          className={lignes.length > 0 ? 'mt-3' : undefined}
        />
      ) : null}
    </div>
  );
}

const TITRE_DE_COLONNE = 'text-[9.5px] font-bold tracking-[0.1em] text-ink-muted uppercase';

/** Une case d'un tableau en lecture. */
function CaseLue({ texte }: { texte: string }) {
  return texte.trim() ? (
    <p className="text-[13px] leading-relaxed break-words whitespace-pre-line text-ink-strong @[46rem]:pt-2">
      {texte.trim()}
    </p>
  ) : (
    <p className="text-[13px] text-ink-muted @[46rem]:pt-2">Non renseigné</p>
  );
}

// ──────────────────────────────────────────────── 8. la partie réservée

/**
 * La partie strictement réservée à la hiérarchie : la synthèse générale et
 * le bilan général du N+1, puis les commentaires du N+2. Chaque partie dit
 * qui l'écrit, comme sur la fiche. Le bilan tient en une phrase au moins
 * (ADR-0320) : ce qu'il lui manque s'affiche à droite de son titre (ADR-0342).
 * Le N+1 la remplit avec l'évaluation, avant de la transmettre pour
 * signature (ADR-0422) ; une fiche transmise sans elle, avant, la reçoit
 * après, puis le N+1 la valide (ADR-0356, ADR-0417). Tant qu'elle n'est pas
 * complète, la carte le dit en tête, à l'écriture comme à la lecture.
 */
function Reservee({
  reservee: r,
  commentairesDuN2,
  onChange,
  transmise,
}: {
  reservee: PartieReservee;
  commentairesDuN2?: ReactNode;
  onChange?: (maj: Partial<PartieReservee>) => void;
  /** L'évaluation déjà transmise pour signature, sans elle (avant l'ADR-0422). */
  transmise: boolean;
}) {
  const choisir = (cle: 'comprehension' | 'tenue', niveau: Niveau | null) =>
    onChange?.(cle === 'comprehension' ? { comprehension: niveau } : { tenue: niveau });
  const minimumDuBilan = `${useId()}-minimum`;
  const complete = ceQuiManqueALaPartieReservee(r).length === 0;
  return (
    <CarteDeLaFiche
      titre="Partie strictement réservée à la hiérarchie"
      icone="lock"
      // Avec les commentaires du N+2, la carte a deux auteurs : chaque partie
      // dit le sien.
      qui={commentairesDuN2 ? undefined : PAR_LE_N1}
    >
      {complete ? null : onChange ? (
        <p className="flex gap-2.5 border-b border-line-soft px-5 py-3.5 text-[13px] leading-relaxed text-ink-strong">
          <Icon name="visibility_off" size={18} className="mt-px shrink-0 text-primary" />
          {transmise ? (
            // Le texte de l'APIX (ADR-0357), et la validation qui suit (ADR-0417).
            <span>
              Évaluation transmise pour signature. Remplissez cette partie réservée à la hiérarchie,
              puis validez-la au bas de la page.
            </span>
          ) : (
            // La note de la saisie, tant que la partie n'est pas complète (ADR-0443).
            <span>
              Remplissez cette partie hors de la présence de l’agent, avant de transmettre pour
              signature.
            </span>
          )}
        </p>
      ) : (
        <p className="flex gap-2.5 border-b border-line-soft px-5 py-3.5 text-[13px] leading-relaxed text-ink-muted">
          <Icon name="schedule" size={18} className="mt-px shrink-0" />
          <span>Pas encore complète : le N+1 la remplit après la transmission pour signature.</span>
        </p>
      )}
      <SousPartie titre="Synthèse générale du N+1">
        <div className="flex flex-col gap-5 px-5 pt-4 pb-5">
          {SYNTHESE_GENERALE.map((c) => {
            const niveau = r[c.cle];
            return onChange ? (
              <div key={c.cle}>
                <Libelle requise>{c.intitule}</Libelle>
                <ChoixDeNiveau
                  legende={c.intitule}
                  valeur={niveau}
                  libelles={c.niveaux}
                  onChange={(n) => choisir(c.cle, n)}
                />
              </div>
            ) : (
              <div key={c.cle}>
                <LibelleLu>{c.intitule}</LibelleLu>
                <NiveauDonne niveau={niveau} libelle={niveau ? c.niveaux[niveau] : undefined} />
              </div>
            );
          })}
        </div>
      </SousPartie>
      <SousPartie
        titre={BILAN_GENERAL_DU_N1}
        requise={Boolean(onChange)}
        aside={
          onChange ? (
            <MinimumDeCaracteres id={minimumDuBilan} min={UNE_PHRASE} valeur={r.observations} />
          ) : undefined
        }
      >
        <div className="px-5 pt-3 pb-5">
          {onChange ? (
            <ZoneDeTexte
              aria-label={BILAN_GENERAL_DU_N1}
              aria-required
              aria-describedby={minimumDuBilan}
              max={LONGUEURS_DE_LA_FICHE.phrase}
              compteur={false}
              value={r.observations}
              onChange={(ev) => onChange({ observations: ev.target.value })}
            />
          ) : (
            <TexteLu texte={r.observations} />
          )}
        </div>
      </SousPartie>
      {commentairesDuN2 ? (
        <SousPartie titre="Commentaires du N+2">
          <div className="px-5 pt-3 pb-5">{commentairesDuN2}</div>
        </SousPartie>
      ) : null}
    </CarteDeLaFiche>
  );
}

/**
 * Les commentaires du N+2, en lecture, et dessous qui les a transmis, et
 * quand, comme la signature de la fiche. Sans un mot, la fiche porte
 * « Néant », comme le PDF.
 */
export function CommentairesDuN2Lus({
  texte,
  par,
  le,
}: {
  texte: string;
  par?: PersonneDeLaCampagne | null;
  le?: string | null;
}) {
  return (
    <>
      {texte.trim() ? (
        <TexteLu texte={texte} />
      ) : (
        <p className="text-[13px] text-ink-muted">Néant</p>
      )}
      {par && le ? (
        <p className="mt-2.5 text-[12px] text-ink-muted">
          {par.prenom} {par.nom}, le {dateEnLettres(le)}
        </p>
      ) : null}
    </>
  );
}
