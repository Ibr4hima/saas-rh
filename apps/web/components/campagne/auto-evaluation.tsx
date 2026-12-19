'use client';

import { useId, useState, type ReactNode } from 'react';
import {
  competencesDe,
  LONGUEURS_DE_LA_FICHE,
  NIVEAUX,
  NIVEAUX_DE_COMPETENCE,
  pucesDe,
  QUESTIONS_DES_SOUHAITS,
  QUESTIONS_DU_BILAN,
  UNE_PHRASE,
  type AppreciationDeLAgent,
  type AutoEvaluation,
  type ChoixDeLAuto,
  type CleDeCompetence,
  type Competence,
  type Niveau,
  type ObjectifEvalue,
} from '@teranga/contracts';
import { Card, cn, Field } from '@teranga/ui';
import { insecables } from '../../lib/mots';
import {
  CHIFFRES_DES_NIVEAUX,
  ChoixDeNiveau,
  MinimumDeCaracteres,
  NiveauDonne,
  ZoneDeTexte,
} from './saisie';
import { type IconName } from '../icons';
import { OuiNon } from '../saisie-de-fiche';
import { TitreDeSection } from './charte';
import type { Changement } from './enregistrement';
import { ListeAPuces } from './liste-a-puces';
import { ChoixDeLaNote, NoteDonnee, ReleveDesCompetences, ReleveDesNotes } from './notes';

/* ────────────────────────────────────────────────────────────────
   L'auto-évaluation sur la fiche S1/EN05 (ADR-0215) : ce que l'agent
   remplit, dans l'ordre de la fiche, avec les questions de la DCH mot pour
   mot (contrats, entretien-annuel.ts). Quatre cartes : le récapitulatif de
   l'année, l'évaluation des résultats (chaque objectif, puis les autres
   réalisations), l'évaluation de ses compétences (ADR-0297), les
   préoccupations et les souhaits. La même forme se lit une fois transmise.
   Les pièces servent aussi la fiche du N+1 (ADR-0216).
   ──────────────────────────────────────────────────────────────── */

/** Qui remplit une partie de la fiche, comme le dit le PDF. */
export const PAR_L_AGENT = 'Rempli par l’agent';
export const PAR_LE_N1 = 'Rempli par le N+1';

const MAX = LONGUEURS_DE_LA_FICHE.texte;

/** Les réponses en toutes lettres de l'auto-évaluation : tout, sauf les objectifs et les choix. */
type CleDeTexte = Exclude<keyof AutoEvaluation, 'objectifs' | 'competences' | ChoixDeLAuto>;

/**
 * Une question de la fiche et sa forme : du texte, des puces, ou oui ou non
 * puis des puces (ADR-0238).
 */
interface QuestionDeLaFiche {
  cle: CleDeTexte;
  question: string;
  requise: boolean;
  enPuces: boolean;
  /** Le choix oui ou non qui ouvre les puces. */
  choix?: ChoixDeLAuto;
  /** Une phrase au moins (ADR-0320). */
  unePhrase?: boolean;
}

const enQuestion = (
  q: (typeof QUESTIONS_DU_BILAN)[number] | (typeof QUESTIONS_DES_SOUHAITS)[number],
): QuestionDeLaFiche => ({
  cle: q.cle,
  question: 'precision' in q ? `${q.question} (${q.precision})` : q.question,
  requise: true,
  enPuces: 'puces' in q || 'ouiNon' in q,
  ...('ouiNon' in q ? { choix: q.ouiNon } : {}),
  unePhrase: 'unePhrase' in q,
});

/** Les questions du récapitulatif, toutes obligatoires. */
const BILAN: readonly QuestionDeLaFiche[] = QUESTIONS_DU_BILAN.map(enQuestion);

/**
 * Les questions de la carte « Préoccupations et souhaits », toutes
 * obligatoires (ADR-0238), sans « Autres commentaires » (ADR-0345).
 */
const SOUHAITS: readonly QuestionDeLaFiche[] = QUESTIONS_DES_SOUHAITS.map(enQuestion);

const appreciationVide = (): AppreciationDeLAgent => ({ note: null, resultats: '' });

/**
 * Une partie de la fiche : son titre en Anton, comme les sections de
 * l'accueil, au-dessus de sa carte (ADR-0233) ; à droite, qui la remplit ;
 * dessous, une phrase qui l'introduit s'il y a lieu. Puis son contenu, dans
 * la carte. Une partie qui en suit une autre s'en écarte un peu plus que
 * les blocs de la page.
 */
export function CarteDeLaFiche({
  titre,
  icone,
  aCote,
  qui,
  chapeau,
  ancre,
  children,
}: {
  titre: string;
  /** Une icône devant le titre : le cadenas de la partie réservée. */
  icone?: IconName;
  /** Juste après le titre : une aide, comme celle des objectifs (ADR-0262). */
  aCote?: ReactNode;
  /** « Rempli par l'agent », « Rempli par le N+1 ». */
  qui?: string;
  chapeau?: ReactNode;
  /**
   * L'identifiant de la section, où la page peut descendre et poser le
   * focus : la partie réservée, après la transmission (ADR-0356). Le
   * décalage laisse la barre de la campagne au-dessus.
   */
  ancre?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      id={ancre}
      tabIndex={ancre ? -1 : undefined}
      aria-labelledby={id}
      className="flex scroll-mt-20 flex-col gap-4 outline-none sm:scroll-mt-24 [&:not(:first-child)]:mt-5"
    >
      <TitreDeSection
        id={id}
        icone={icone}
        aCote={aCote}
        chapeau={chapeau}
        droite={
          qui ? <span className="text-[12px] font-semibold text-ink-muted">{qui}</span> : undefined
        }
      >
        {titre}
      </TitreDeSection>
      <Card>{children}</Card>
    </section>
  );
}

/**
 * Des questions deux par deux sur un grand écran, une par ligne ailleurs.
 * Chacune occupe trois rangées que sa voisine partage (`subgrid`) :
 * l'intitulé, la réponse, la place du compteur. Un intitulé sur deux lignes
 * ne décale donc pas la zone d'à côté, comme dans les fiches de la DCH.
 */
export function DeuxParDeux({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-x-5 px-5 pt-5 *:row-span-3 *:grid *:grid-rows-subgrid *:items-start *:pb-5 lg:grid-cols-2',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Le rang et l'intitulé d'un objectif, comme sur la fiche, sans ses
 * indicateurs (ADR-0324). Ajouté par une correction des objectifs, il le
 * dit : c'est lui qui reste à noter (ADR-0441).
 */
export function EnTeteDeLObjectif({
  objectif: o,
  rang,
  nouveau = false,
}: {
  objectif: ObjectifEvalue;
  rang: number;
  nouveau?: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <p className="text-[10.5px] font-bold tracking-[0.12em] text-accent-text uppercase">
          Objectif {rang}
        </p>
        {nouveau ? (
          <span className="inline-flex rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">
            Nouvel objectif
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-[14px] leading-snug font-bold text-ink-strong">{o.intitule}</p>
    </div>
  );
}

/** Une question et sa zone de réponse, qui grandit avec le texte. */
export function Question({
  question,
  requise = false,
  unePhrase = false,
  valeur,
  onChange,
}: {
  question: string;
  requise?: boolean;
  /**
   * Une réponse en une phrase : 30 caractères au moins (ADR-0320), dits en
   * haut à droite (ADR-0342), et quatre lignes au plus, sans les dire (ADR-0402).
   */
  unePhrase?: boolean;
  valeur: string;
  onChange: (texte: string) => void;
}) {
  const id = useId();
  const minimum = `${id}-minimum`;
  const min = unePhrase ? UNE_PHRASE : undefined;
  return (
    <Field
      label={insecables(question)}
      htmlFor={id}
      required={requise}
      aside={min ? <MinimumDeCaracteres id={minimum} min={min} valeur={valeur} /> : undefined}
    >
      <ZoneDeTexte
        id={id}
        max={unePhrase ? LONGUEURS_DE_LA_FICHE.phrase : MAX}
        compteur={!unePhrase}
        aria-describedby={min ? minimum : undefined}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** Une question qui se répond en puces, une par ligne (ADR-0238). */
export function QuestionEnPuces({
  question,
  requise = false,
  valeur,
  onChange,
}: {
  question: string;
  requise?: boolean;
  valeur: string;
  onChange: (texte: string) => void;
}) {
  const id = useId();
  return (
    <Field label={insecables(question)} htmlFor={id} required={requise}>
      <ListeAPuces id={id} libelle={question} valeur={valeur} onChange={onChange} max={MAX} />
    </Field>
  );
}

/**
 * Une question qui se répond d'abord par oui ou par non, obligatoirement
 * (ADR-0238). Sur un oui, la réponse en puces s'ouvre, le curseur dans sa
 * première puce ; sur un non, elle se replie.
 */
export function QuestionOuiNon({
  question,
  oui,
  onChoisir,
  valeur,
  onChange,
}: {
  question: string;
  oui: boolean | null;
  onChoisir: (oui: boolean) => void;
  valeur: string;
  onChange: (texte: string) => void;
}) {
  const id = useId();
  // Ouverte d'un clic sur « Oui » : le curseur y va ; rouverte avec la page, non.
  const [ouverteALInstant, setOuverteALInstant] = useState(false);
  return (
    <Field label={insecables(question)} htmlFor={oui ? id : undefined} required>
      <div className="flex flex-col gap-3">
        <div className="w-full max-w-56">
          <OuiNon
            libelle={question}
            oui={oui}
            onChoisir={(choix) => {
              setOuverteALInstant(choix);
              onChoisir(choix);
            }}
          />
        </div>
        {oui ? (
          <ListeAPuces
            id={id}
            libelle={question}
            valeur={valeur}
            onChange={onChange}
            max={MAX}
            autoFocus={ouverteALInstant}
          />
        ) : null}
      </div>
    </Field>
  );
}

/** La zone d'une question, selon sa forme : du texte, des puces, ou oui ou non puis des puces. */
function ChampDeLaQuestion({
  q,
  auto,
  onChange,
}: {
  q: QuestionDeLaFiche;
  auto: AutoEvaluation;
  onChange: Changement<AutoEvaluation>;
}) {
  const texte = (v: string) => onChange((a) => ({ ...a, [q.cle]: v }));
  const choix = q.choix;
  if (choix) {
    return (
      <QuestionOuiNon
        question={q.question}
        oui={auto[choix]}
        onChoisir={(oui) => onChange((a) => ({ ...a, [choix]: oui }))}
        valeur={auto[q.cle]}
        onChange={texte}
      />
    );
  }
  if (q.enPuces) {
    return (
      <QuestionEnPuces
        question={q.question}
        requise={q.requise}
        valeur={auto[q.cle]}
        onChange={texte}
      />
    );
  }
  return (
    <Question
      question={q.question}
      requise={q.requise}
      unePhrase={q.unePhrase}
      valeur={auto[q.cle]}
      onChange={texte}
    />
  );
}

/**
 * Le formulaire de l'auto-évaluation. Obligatoires, et marqués d'un
 * astérisque : les deux questions du récapitulatif, pour chaque objectif sa
 * note, de 100 à 25 (ADR-0323), et ses résultats obtenus (ADR-0215), le niveau
 * de chaque compétence (ADR-0297), puis les questions des préoccupations et
 * des souhaits (ADR-0238, ADR-0345). Sous les objectifs,
 * le relevé de ses notes et leur moyenne.
 *
 * Rendue par une correction des objectifs (ADR-0441), elle marque les
 * nouveaux objectifs ; quand eux seuls s'écrivent, le reste se lit, tel
 * qu'il a été transmis.
 */
export function SaisieDeLAuto({
  annee,
  objectifs,
  encadreUneEquipe,
  auto,
  onChange,
  aNoter = null,
  seulementEux = false,
}: {
  annee: number;
  objectifs: readonly ObjectifEvalue[];
  /** Sa grille compte les compétences managériales (ADR-0295). */
  encadreUneEquipe: boolean;
  auto: AutoEvaluation;
  onChange: Changement<AutoEvaluation>;
  /** Les objectifs ajoutés par la correction, à noter ; `null` hors d'un complément. */
  aNoter?: readonly string[] | null;
  /** Seuls les objectifs à noter s'écrivent (ADR-0441). */
  seulementEux?: boolean;
}) {
  const texte = (cle: CleDeTexte) => (v: string) => onChange((a) => ({ ...a, [cle]: v }));
  const objectif =
    (id: string) =>
    (maj: Partial<AppreciationDeLAgent>): void =>
      onChange((a) => ({
        ...a,
        objectifs: {
          ...a.objectifs,
          [id]: { ...appreciationVide(), ...a.objectifs[id], ...maj },
        },
      }));

  return (
    <>
      {seulementEux ? (
        <RecapitulatifEnLecture auto={auto} />
      ) : (
        <CarteDeLaFiche titre="Récapitulatif et faits marquants">
          <DeuxParDeux>
            {BILAN.map((q) => (
              <ChampDeLaQuestion key={q.cle} q={q} auto={auto} onChange={onChange} />
            ))}
          </DeuxParDeux>
        </CarteDeLaFiche>
      )}

      <CarteDeLaFiche
        titre="Évaluation des résultats"
        chapeau={`L’atteinte des objectifs fixés pour ${annee}.`}
      >
        {objectifs.length === 0 ? (
          <AucunObjectif />
        ) : (
          <ol>
            {objectifs.map((o, i) => {
              const a = auto.objectifs[o.id] ?? appreciationVide();
              const changer = objectif(o.id);
              const nouveau = aNoter?.includes(o.id) ?? false;
              // Hors des objectifs à noter, la note et les résultats se lisent.
              if (seulementEux && !nouveau) {
                return (
                  <li
                    key={o.id}
                    className="flex flex-col gap-4 border-b border-line-soft px-5 py-5"
                  >
                    <EnTeteDeLObjectif objectif={o} rang={i + 1} />
                    <AppreciationDeLAgentEnLecture appreciation={auto.objectifs[o.id]} />
                  </li>
                );
              }
              return (
                <li key={o.id} className="flex flex-col gap-4 border-b border-line-soft px-5 py-5">
                  <EnTeteDeLObjectif objectif={o} rang={i + 1} nouveau={nouveau} />
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-ink-strong">
                      Note<span className="text-danger"> *</span>
                    </p>
                    <ChoixDeLaNote
                      legende={`Note de l’objectif ${i + 1}`}
                      valeur={a.note}
                      onChange={(note) => changer({ note })}
                    />
                  </div>
                  {/* Plus de commentaire par objectif : les résultats obtenus suffisent (ADR-0339). */}
                  <Question
                    question="Résultats obtenus"
                    requise
                    valeur={a.resultats}
                    onChange={(resultats) => changer({ resultats })}
                  />
                </li>
              );
            })}
          </ol>
        )}
        {/* La moyenne de ses notes, note après note (ADR-0275). */}
        <ReleveDesNotes objectifs={objectifs} auto={auto} />
        {/* En puces, comme les réponses en liste (ADR-0261). */}
        {seulementEux ? (
          <AutresRealisationsEnLecture auto={auto} />
        ) : (
          <div className="px-5 py-5">
            <QuestionEnPuces
              question="Autres réalisations en dehors des objectifs"
              valeur={auto.autresRealisations}
              onChange={texte('autresRealisations')}
            />
          </div>
        )}
      </CarteDeLaFiche>

      {seulementEux ? (
        Object.keys(auto.competences).length > 0 ? (
          <GrilleDesCompetences
            encadreUneEquipe={encadreUneEquipe}
            niveaux={auto.competences}
            phrases={PHRASES_DE_L_AGENT}
          />
        ) : null
      ) : (
        <GrilleDesCompetences
          encadreUneEquipe={encadreUneEquipe}
          niveaux={auto.competences}
          phrases={PHRASES_DE_L_AGENT}
          onChange={(cle, niveau) =>
            onChange((a) => ({ ...a, competences: { ...a.competences, [cle]: niveau } }))
          }
        />
      )}

      {seulementEux ? (
        <SouhaitsEnLecture auto={auto} />
      ) : (
        <CarteDeLaFiche titre="Préoccupations et souhaits">
          <DeuxParDeux>
            {SOUHAITS.map((q) => (
              <ChampDeLaQuestion key={q.cle} q={q} auto={auto} onChange={onChange} />
            ))}
          </DeuxParDeux>
        </CarteDeLaFiche>
      )}
    </>
  );
}

// ──────────────────────────────────────────────── les compétences (ADR-0297)

/** L'échelle des compétences, comme les colonnes de la fiche : « 4 Excellent »… (ADR-0338) */
export function Echelle() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1.5">
      {NIVEAUX.map((n) => (
        <NiveauDonne
          key={n}
          niveau={n}
          libelle={NIVEAUX_DE_COMPETENCE[n]}
          marque={CHIFFRES_DES_NIVEAUX[n]}
        />
      ))}
    </div>
  );
}

/** Ce que veut dire chaque niveau : dit par l'agent, à la première personne, ou par le N+1. */
export const PHRASES_DE_L_AGENT = (c: Competence) => c.niveauxDeLAgent;
export const PHRASES_DU_N1 = (c: Competence) => c.niveaux;

type NiveauxDesCompetences = Partial<Record<CleDeCompetence, Niveau | null>>;

/**
 * La grille des compétences, à cocher ou en lecture : les dix de tout le
 * personnel, et les cinq compétences managériales quand l'agent encadre une
 * équipe (ADR-0295). L'agent la remplit avec ses phrases, à la première
 * personne, le N+1 avec les siennes (ADR-0297) ; chez le N+1, chaque
 * compétence rappelle le niveau que l'agent s'est donné. Pendant la saisie,
 * chaque compétence est obligatoire, marquée d'un astérisque. Les niveaux
 * se disent de 4 à 1 (ADR-0338). Sous la grille, le relevé des notes, sur 4.
 */
export function GrilleDesCompetences({
  qui,
  encadreUneEquipe,
  niveaux,
  phrases,
  parLAgent,
  onChange,
}: {
  qui?: string;
  encadreUneEquipe: boolean;
  niveaux: NiveauxDesCompetences;
  phrases: (c: Competence) => Record<Niveau, string>;
  /** Les niveaux de l'auto-évaluation, rappelés sous chaque compétence chez le N+1. */
  parLAgent?: NiveauxDesCompetences;
  onChange?: (cle: CleDeCompetence, niveau: Niveau | null) => void;
}) {
  return (
    <CarteDeLaFiche
      titre="Évaluation des compétences et des performances"
      qui={qui}
      chapeau={<Echelle />}
    >
      <ol>
        {competencesDe(encadreUneEquipe).map((c, i) => {
          const niveau = niveaux[c.cle] ?? null;
          const deLAgent = parLAgent?.[c.cle] ?? null;
          return (
            <li
              key={c.cle}
              className={cn(
                'border-b border-line-soft px-5 last:border-b-0',
                // En lecture, la compétence à gauche et son niveau à droite,
                // comme une ligne du tableau de la fiche.
                onChange
                  ? 'py-5'
                  : 'grid grid-cols-1 gap-2 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-6',
              )}
            >
              <div className={cn(onChange && 'mb-3')}>
                <p className="text-[13.5px] leading-snug font-bold text-ink-strong">
                  <span className="mr-1.5 text-ink-muted tabular-nums">{i + 1}.</span>
                  {c.intitule}
                  {onChange ? <span className="text-danger">{'\u00a0'}*</span> : null}
                </p>
                {deLAgent ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-[12px] text-ink-muted">Auto-évaluation de l’agent</span>
                    <NiveauDonne
                      niveau={deLAgent}
                      libelle={NIVEAUX_DE_COMPETENCE[deLAgent]}
                      marque={CHIFFRES_DES_NIVEAUX[deLAgent]}
                    />
                  </div>
                ) : null}
              </div>
              {onChange ? (
                <ChoixDeNiveau
                  legende={c.intitule}
                  valeur={niveau}
                  libelles={phrases(c)}
                  marques={CHIFFRES_DES_NIVEAUX}
                  onChange={(n) => onChange(c.cle, n)}
                />
              ) : (
                <NiveauDonne
                  niveau={niveau}
                  libelle={niveau ? phrases(c)[niveau] : undefined}
                  marque={niveau ? CHIFFRES_DES_NIVEAUX[niveau] : undefined}
                />
              )}
            </li>
          );
        })}
      </ol>
      {/* Les points et la note des compétences, sur 4 (ADR-0338). */}
      <ReleveDesCompetences
        encadreUneEquipe={encadreUneEquipe}
        niveaux={niveaux}
        parLAgent={parLAgent}
      />
    </CarteDeLaFiche>
  );
}

const TEXTE_LU = 'text-[13.5px] leading-relaxed break-words text-ink-strong';

/**
 * Une réponse en lecture : la question, petite et grise, puis le texte, ses
 * puces, ou le oui ou le non d'une question à choix et ses puces (ADR-0238).
 * Dans une grille deux par deux, la question et la réponse tiennent chacune
 * leur rangée, que la voisine partage (`subgrid`) : la réponse forme un seul
 * bloc, le oui et ses puces ensemble, sans quoi les puces tomberaient sous
 * la réponse d'à côté (ADR-0259).
 */
export function Reponse({
  question,
  texte,
  enPuces = false,
  choix,
  vide = 'Non renseigné',
}: {
  question: string;
  texte: string;
  /** Une puce par ligne. */
  enPuces?: boolean;
  /** Le oui ou le non d'une question à choix ; `null` : aucun choix, comme sur une fiche d'avant. */
  choix?: boolean | null;
  /** Sans réponse : « Non renseigné » ; « Néant » pour une liste que la fiche remplit (ADR-0292). */
  vide?: string;
}) {
  const puces = pucesDe(texte);
  let reponse: ReactNode;
  if (choix === false) {
    reponse = <p className={TEXTE_LU}>Non</p>;
  } else if (choix === true) {
    reponse = (
      <>
        <p className={TEXTE_LU}>Oui</p>
        {puces.length > 0 ? <Puces puces={puces} className="mt-1" /> : null}
      </>
    );
  } else if (enPuces && puces.length > 0) {
    reponse = <Puces puces={puces} />;
  } else if (texte.trim()) {
    reponse = <p className={cn(TEXTE_LU, 'whitespace-pre-line')}>{texte.trim()}</p>;
  } else {
    reponse = <p className="text-[13px] text-ink-muted">{vide}</p>;
  }
  return (
    <div>
      <p className="text-[12.5px] font-semibold text-ink-muted">{insecables(question)}</p>
      <div className="mt-1.5">{reponse}</div>
    </div>
  );
}

/**
 * Les puces d'une réponse, en lecture : le point au bord gauche de la
 * réponse, comme les puces de la période (ADR-0259).
 */
function Puces({ puces, className }: { puces: readonly string[]; className?: string }) {
  return (
    <ul className={cn('flex flex-col gap-1', className)}>
      {puces.map((p, i) => (
        <li key={i} className={cn(TEXTE_LU, 'flex gap-2.5')}>
          <span aria-hidden className="mt-[9px] size-1.5 shrink-0 rounded-full bg-ink-muted/60" />
          <span className="min-w-0">{p}</span>
        </li>
      ))}
    </ul>
  );
}

/** Une question de la fiche en lecture, selon sa forme. */
function ReponseALaQuestion({ q, auto }: { q: QuestionDeLaFiche; auto: AutoEvaluation }) {
  return (
    <Reponse
      question={q.question}
      texte={auto[q.cle]}
      enPuces={q.enPuces}
      choix={q.choix ? auto[q.choix] : undefined}
    />
  );
}

/** Le récapitulatif de l'année, en lecture. */
export function RecapitulatifEnLecture({ auto, qui }: { auto: AutoEvaluation; qui?: string }) {
  return (
    <CarteDeLaFiche titre="Récapitulatif et faits marquants" qui={qui}>
      <DeuxParDeux>
        {BILAN.map((q) => (
          <ReponseALaQuestion key={q.cle} q={q} auto={auto} />
        ))}
      </DeuxParDeux>
    </CarteDeLaFiche>
  );
}

/** Ce que l'agent dit d'un objectif, en lecture : la note, puis les résultats obtenus (ADR-0339). */
export function AppreciationDeLAgentEnLecture({
  appreciation,
}: {
  appreciation: AppreciationDeLAgent | undefined;
}) {
  const a = appreciation ?? appreciationVide();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-1.5 text-[12.5px] font-semibold text-ink-muted">Note</p>
        <NoteDonnee note={a.note} />
      </div>
      <Reponse question="Résultats obtenus" texte={a.resultats} />
    </div>
  );
}

/** Les préoccupations et les souhaits de l'agent, en lecture. */
export function SouhaitsEnLecture({ auto, qui }: { auto: AutoEvaluation; qui?: string }) {
  return (
    <CarteDeLaFiche titre="Préoccupations et souhaits" qui={qui}>
      <DeuxParDeux>
        {SOUHAITS.map((q) => (
          <ReponseALaQuestion key={q.cle} q={q} auto={auto} />
        ))}
      </DeuxParDeux>
    </CarteDeLaFiche>
  );
}

/**
 * L'auto-évaluation en lecture : la même forme que le formulaire, les
 * réponses à la place des zones. Une auto-évaluation transmise avant la
 * grille des compétences n'en a pas (ADR-0297) : la carte ne s'affiche pas.
 */
export function AutoEvaluationEnLecture({
  annee,
  objectifs,
  encadreUneEquipe,
  auto,
}: {
  annee: number;
  objectifs: readonly ObjectifEvalue[];
  encadreUneEquipe: boolean;
  auto: AutoEvaluation;
}) {
  return (
    <>
      <RecapitulatifEnLecture auto={auto} />

      <CarteDeLaFiche
        titre="Évaluation des résultats"
        chapeau={`L’atteinte des objectifs fixés pour ${annee}.`}
      >
        {objectifs.length === 0 ? (
          <AucunObjectif />
        ) : (
          <ol>
            {objectifs.map((o, i) => (
              <li key={o.id} className="flex flex-col gap-4 border-b border-line-soft px-5 py-5">
                <EnTeteDeLObjectif objectif={o} rang={i + 1} />
                <AppreciationDeLAgentEnLecture appreciation={auto.objectifs[o.id]} />
              </li>
            ))}
          </ol>
        )}
        <ReleveDesNotes objectifs={objectifs} auto={auto} />
        <AutresRealisationsEnLecture auto={auto} />
      </CarteDeLaFiche>

      {Object.keys(auto.competences).length > 0 ? (
        <GrilleDesCompetences
          encadreUneEquipe={encadreUneEquipe}
          niveaux={auto.competences}
          phrases={PHRASES_DE_L_AGENT}
        />
      ) : null}

      <SouhaitsEnLecture auto={auto} />
    </>
  );
}

/** La fiche d'un agent sans objectif fixé pour l'année. */
export function AucunObjectif() {
  return (
    <p className="px-5 py-5 text-[13px] text-ink-muted">
      Aucun objectif n’a été fixé pour cette année.
    </p>
  );
}

/**
 * Les autres réalisations de l'agent, en lecture, au bas de l'évaluation des
 * résultats : une puce par ligne (ADR-0261).
 */
export function AutresRealisationsEnLecture({ auto }: { auto: AutoEvaluation }) {
  return (
    <div className="px-5 py-5">
      <Reponse
        question="Autres réalisations en dehors des objectifs"
        texte={auto.autresRealisations}
        enPuces
      />
    </div>
  );
}
