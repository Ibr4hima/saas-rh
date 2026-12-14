'use client';

import { Fragment, useId } from 'react';
import {
  arrondiPossible,
  competencesDe,
  LIBELLES_DES_NOTES,
  LIBELLES_DES_PARTS,
  LONGUEURS_DE_LA_FICHE,
  MOYENNE_D_ATTEINTE,
  moyenneEnChiffres,
  NIVEAUX,
  NOTE_DE_LA_LETTRE,
  NOTE_SUR,
  NOTES_D_ATTEINTE,
  noteObtenue,
  POINTS_DE_LA_NOTE,
  poidsDeLaCompetence,
  poidsEnChiffres,
  releveDesCompetences,
  releveDesObjectifs,
  type AutoEvaluation,
  type CleDeCompetence,
  type EvaluationDuN1,
  type Niveau,
  type NoteDObjectif,
  type ObjectifEvalue,
} from '@teranga/contracts';
import { Checkbox, cn, Field, Table, TBody, Td, Th, THead, Tr } from '@teranga/ui';
import { ChoixDeNiveau, NiveauDonne, ZoneDeTexte } from './saisie';

/* ────────────────────────────────────────────────────────────────
   Les notes des objectifs (ADR-0275, ADR-0276), à la place des lettres A à
   D : l'agent note chaque objectif dans son auto-évaluation, le N+1 après
   l'entretien. Elles se disent en points, 100, 75, 50 ou 25 (ADR-0323), et
   gardent la couleur de la lettre qu'elles remplacent : 100 en vert comme A,
   jusqu'à 25 en rouge comme D. Sous les objectifs, le relevé des notes
   obtenues, comme celui de l'ancienne grille du personnel non cadre : la
   note de chaque objectif, puis la moyenne, sur 100. Une moyenne de 50
   atteint les objectifs de l'année ; de 37,5 à moins de 50, le N+1 peut
   l'arrondir à 50, en le justifiant.
   ──────────────────────────────────────────────────────────────── */

/** La lettre dont chaque note prend la couleur. */
const LETTRE_DE_LA_NOTE: Record<NoteDObjectif, Niveau> = { 4: 'A', 3: 'B', 2: 'C', 1: 'D' };

/** Ce que dit chaque note, rangé sous sa lettre : « Excellent » sous A, pour 100 points. */
const LIBELLES = Object.fromEntries(
  NIVEAUX.map((n) => [n, NOTES_D_ATTEINTE[NOTE_DE_LA_LETTRE[n]]]),
) as Record<Niveau, string>;

/** Les points de la note dans la pastille de sa lettre : 100 pour A, 25 pour D. */
const MARQUES = Object.fromEntries(
  NIVEAUX.map((n) => [n, String(POINTS_DE_LA_NOTE[NOTE_DE_LA_LETTRE[n]])]),
) as Record<Niveau, string>;

/** Les quatre notes d'un objectif, de 100 à 25, à cocher : chacune avec ce qu'elle veut dire. */
export function ChoixDeLaNote({
  legende,
  valeur,
  onChange,
}: {
  legende: string;
  valeur: NoteDObjectif | null;
  onChange: (note: NoteDObjectif | null) => void;
}) {
  return (
    <ChoixDeNiveau
      legende={legende}
      valeur={valeur === null ? null : LETTRE_DE_LA_NOTE[valeur]}
      libelles={LIBELLES}
      marques={MARQUES}
      court
      onChange={(n) => onChange(n === null ? null : NOTE_DE_LA_LETTRE[n])}
    />
  );
}

/** Une note donnée, en lecture : ses points dans leur pastille, puis ce qu'ils veulent dire. */
export function NoteDonnee({ note }: { note: NoteDObjectif | null }) {
  if (note === null) return <NiveauDonne niveau={null} />;
  return (
    <NiveauDonne
      niveau={LETTRE_DE_LA_NOTE[note]}
      libelle={NOTES_D_ATTEINTE[note]}
      marque={String(POINTS_DE_LA_NOTE[note])}
    />
  );
}

/** Ce que le N+1 écrit de l'arrondi : la case, puis sa justification. */
type MiseAJourDeLArrondi = (
  maj: Partial<Pick<EvaluationDuN1, 'arrondi' | 'justificationDeLArrondi'>>,
) => void;

/**
 * Le relevé des notes obtenues, sous les objectifs : la note de chaque
 * objectif, puis la moyenne, sur 100, une fois chaque objectif noté ; avant,
 * des points de suspension tiennent la place. Avec `evaluation`, deux
 * colonnes, l'auto-évaluation et le N+1 ; sans, la note de l'agent seule,
 * dans son auto-évaluation. Il suit la saisie.
 *
 * L'arrondi (ADR-0276) : quand la moyenne du N+1 va de 37,5 à moins de 50,
 * la saisie du N+1 (`onArrondi`) propose « Arrondir à 50 », puis demande sa
 * justification. Arrondie, la moyenne retenue, 50, ferme le tableau ; en
 * lecture, la justification suit.
 */
export function ReleveDesNotes({
  objectifs,
  auto,
  evaluation = null,
  onArrondi,
}: {
  objectifs: readonly ObjectifEvalue[];
  auto: AutoEvaluation;
  evaluation?: EvaluationDuN1 | null;
  onArrondi?: MiseAJourDeLArrondi;
}) {
  const id = useId();
  const idDeLaJustification = useId();
  if (objectifs.length === 0) return null;
  const { lignes, moyennes, arrondi } = releveDesObjectifs(objectifs, auto, evaluation);
  const serre = 'max-sm:px-2.5';
  const attente = <span className="text-ink-muted/60">…</span>;
  const note = (n: NoteDObjectif | null) => (n === null ? attente : POINTS_DE_LA_NOTE[n]);
  // Sur un téléphone, « / 100 » passe sous la moyenne, comme pour les compétences.
  const moyenne = (m: number | null) => (
    <>
      <span className="whitespace-nowrap">{m === null ? attente : moyenneEnChiffres(m)}</span>{' '}
      <span className="whitespace-nowrap">/ {NOTE_SUR}</span>
    </>
  );
  // La note qui compte en dernier, celle du N+1, ressort ; sans N+1, celle de l'agent.
  const forte = 'font-semibold text-ink-strong';
  const enGras = 'text-right font-bold text-ink-strong tabular-nums sm:whitespace-nowrap';
  return (
    <section aria-labelledby={id} className="border-b border-line-soft px-5 py-5">
      <h3 id={id} className="mb-3 text-[13.5px] leading-snug font-bold text-ink-strong">
        Relevé des notes obtenues
      </h3>
      <div className="rounded-bloc border border-line">
        <Table>
          <THead>
            <tr>
              <Th className={serre}>Objectif</Th>
              <Th className={cn(serre, 'text-right')}>
                {evaluation ? (
                  <>
                    <span className="sm:hidden">Agent</span>
                    <span className="max-sm:hidden">Auto-évaluation</span>
                  </>
                ) : (
                  'Note'
                )}
              </Th>
              {evaluation ? <Th className={cn(serre, 'text-right')}>N+1</Th> : null}
            </tr>
          </THead>
          <TBody>
            {lignes.map((l, i) => (
              <Tr key={l.objectif.id}>
                <Td className={cn(serre, 'text-ink-strong')}>
                  <span className="text-ink-muted tabular-nums">{i + 1}.</span>{' '}
                  {l.objectif.intitule}
                </Td>
                <Td className={cn(serre, 'text-right tabular-nums', !evaluation && forte)}>
                  {note(l.agent)}
                </Td>
                {evaluation ? (
                  <Td className={cn(serre, 'text-right tabular-nums', forte)}>{note(l.n1)}</Td>
                ) : null}
              </Tr>
            ))}
            <tr className="border-t border-line">
              <Td className={cn(serre, 'font-bold text-ink-strong')}>Moyenne</Td>
              <Td
                className={cn(
                  serre,
                  evaluation
                    ? 'text-right font-semibold text-ink tabular-nums sm:whitespace-nowrap'
                    : enGras,
                )}
              >
                {moyenne(moyennes.agent)}
              </Td>
              {evaluation ? <Td className={cn(serre, enGras)}>{moyenne(moyennes.n1)}</Td> : null}
            </tr>
            {arrondi ? (
              <tr className="border-t border-line-soft">
                <Td className={cn(serre, 'font-bold text-ink-strong')}>Moyenne retenue</Td>
                <Td className={serre} />
                <Td className={cn(serre, enGras)}>{moyenne(MOYENNE_D_ATTEINTE)}</Td>
              </tr>
            ) : null}
          </TBody>
        </Table>
      </div>
      {evaluation && onArrondi && arrondiPossible(moyennes.n1) ? (
        <div className="mt-4 flex flex-col gap-4">
          <label className="flex cursor-pointer items-start gap-3 self-start">
            <Checkbox
              className="mt-[3px]"
              checked={evaluation.arrondi}
              onChange={(ev) => onArrondi({ arrondi: ev.target.checked })}
            />
            <span className="text-sm leading-relaxed font-medium text-ink-strong">
              Arrondir à {MOYENNE_D_ATTEINTE}
            </span>
          </label>
          {evaluation.arrondi ? (
            <Field label="Justification de l’arrondi" htmlFor={idDeLaJustification} required>
              <ZoneDeTexte
                id={idDeLaJustification}
                max={LONGUEURS_DE_LA_FICHE.texte}
                value={evaluation.justificationDeLArrondi}
                onChange={(ev) => onArrondi({ justificationDeLArrondi: ev.target.value })}
              />
            </Field>
          ) : null}
        </div>
      ) : null}
      {evaluation && !onArrondi && arrondi ? (
        <div className="mt-4">
          <p className="text-[12.5px] font-semibold text-ink-muted">Justification de l’arrondi</p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed break-words whitespace-pre-line text-ink-strong">
            {evaluation.justificationDeLArrondi.trim()}
          </p>
        </div>
      ) : null}
    </section>
  );
}

type NiveauxDesCompetences = Partial<Record<CleDeCompetence, Niveau | null>>;

/**
 * Le relevé des notes des compétences, sous leur grille (ADR-0322) : les
 * points de chaque niveau (A 100, B 75, C 50, D 25), le poids de la
 * compétence en pour cent (ADR-0336), puis la note sur 100 de son groupe, une fois chaque
 * compétence du groupe notée ; avant, des points de suspension tiennent la
 * place. Les capacités managériales ont leur propre note. Avec `parLAgent`,
 * deux colonnes, l'auto-évaluation et le N+1 ; sans, une seule. Il suit la
 * saisie.
 */
export function ReleveDesCompetences({
  encadreUneEquipe,
  niveaux,
  parLAgent,
}: {
  encadreUneEquipe: boolean;
  niveaux: NiveauxDesCompetences;
  parLAgent?: NiveauxDesCompetences;
}) {
  const id = useId();
  // Une fiche d'avant l'auto-évaluation des compétences (ADR-0297) n'a que
  // les niveaux du N+1 : une seule colonne.
  const agent =
    parLAgent && competencesDe(encadreUneEquipe).some((c) => parLAgent[c.cle]) ? parLAgent : null;
  const groupes = agent
    ? releveDesCompetences(agent, niveaux, encadreUneEquipe)
    : releveDesCompetences(niveaux, null, encadreUneEquipe);
  const deux = agent !== null;
  const serre = 'max-sm:px-2.5';
  const attente = <span className="text-ink-muted/60">…</span>;
  const points = (p: number | null) => (p === null ? attente : p);
  // Sur un téléphone, « / 100 » passe sous la note plutôt que de pousser la
  // colonne du N+1 hors de l'écran.
  const note = (n: number | null) => (
    <>
      <span className="whitespace-nowrap">{n === null ? attente : moyenneEnChiffres(n)}</span>{' '}
      <span className="whitespace-nowrap">/ {NOTE_SUR}</span>
    </>
  );
  // Comme pour les objectifs : la note du N+1 ressort ; sans N+1, la seule.
  const forte = 'font-semibold text-ink-strong';
  const enGras = 'text-right font-bold text-ink-strong tabular-nums sm:whitespace-nowrap';
  return (
    <section aria-labelledby={id} className="border-t border-line-soft px-5 py-5">
      <h3 id={id} className="mb-3 text-[13.5px] leading-snug font-bold text-ink-strong">
        Relevé des notes obtenues
      </h3>
      <div className="rounded-bloc border border-line">
        <Table>
          <THead>
            <tr>
              <Th className={serre}>Compétence</Th>
              <Th className={cn(serre, 'text-right')}>Poids</Th>
              <Th className={cn(serre, 'text-right')}>
                {deux ? (
                  <>
                    <span className="sm:hidden">Agent</span>
                    <span className="max-sm:hidden">Auto-évaluation</span>
                  </>
                ) : (
                  'Note'
                )}
              </Th>
              {deux ? <Th className={cn(serre, 'text-right')}>N+1</Th> : null}
            </tr>
          </THead>
          <TBody>
            {groupes.map((g) => (
              <Fragment key={g.note}>
                {g.lignes.map((l) => (
                  <Tr key={l.competence.cle}>
                    <Td className={cn(serre, 'text-ink-strong')}>
                      <span className="text-ink-muted tabular-nums">{l.rang}.</span>{' '}
                      {l.competence.intitule}
                    </Td>
                    <Td
                      className={cn(
                        serre,
                        'text-right whitespace-nowrap text-ink-muted tabular-nums',
                      )}
                    >
                      {poidsEnChiffres(poidsDeLaCompetence(l.competence))}
                    </Td>
                    <Td className={cn(serre, 'text-right tabular-nums', !deux && forte)}>
                      {points(l.agent)}
                    </Td>
                    {deux ? (
                      <Td className={cn(serre, 'text-right tabular-nums', forte)}>
                        {points(l.n1)}
                      </Td>
                    ) : null}
                  </Tr>
                ))}
                <tr className="border-t border-line not-last:border-b">
                  <Td colSpan={2} className={cn(serre, 'font-bold text-ink-strong')}>
                    {LIBELLES_DES_NOTES[g.note]}
                  </Td>
                  <Td
                    className={cn(
                      serre,
                      deux
                        ? 'text-right font-semibold text-ink tabular-nums sm:whitespace-nowrap'
                        : enGras,
                    )}
                  >
                    {note(g.notes.agent)}
                  </Td>
                  {deux ? <Td className={cn(serre, enGras)}>{note(g.notes.n1)}</Td> : null}
                </tr>
              </Fragment>
            ))}
          </TBody>
        </Table>
      </div>
    </section>
  );
}

/**
 * La note obtenue, dans la synthèse de l'évaluation (ADR-0323) : chaque part,
 * son poids et sa note, puis la note obtenue, sur 100, une fois chaque part
 * notée ; avant, des points de suspension tiennent la place. Elle suit la
 * saisie du N+1.
 */
export function NoteObtenue({
  objectifs,
  evaluation,
  encadreUneEquipe,
}: {
  objectifs: readonly ObjectifEvalue[];
  evaluation: EvaluationDuN1;
  encadreUneEquipe: boolean;
}) {
  const { parts, note } = noteObtenue(objectifs, evaluation, encadreUneEquipe);
  const serre = 'max-sm:px-2.5';
  const attente = <span className="text-ink-muted/60">…</span>;
  const surCent = (n: number | null) => (
    <>
      <span className="whitespace-nowrap">{n === null ? attente : moyenneEnChiffres(n)}</span>{' '}
      <span className="whitespace-nowrap">/ {NOTE_SUR}</span>
    </>
  );
  return (
    <div className="px-5 pt-4 pb-5">
      <div className="rounded-bloc border border-line">
        <Table>
          <THead>
            <tr>
              <Th className={serre}>Partie</Th>
              <Th className={cn(serre, 'text-right')}>Poids</Th>
              <Th className={cn(serre, 'text-right')}>Note</Th>
            </tr>
          </THead>
          <TBody>
            {parts.map((p) => (
              <Tr key={p.part}>
                <Td className={cn(serre, 'text-ink-strong')}>{LIBELLES_DES_PARTS[p.part]}</Td>
                <Td
                  className={cn(serre, 'text-right whitespace-nowrap text-ink-muted tabular-nums')}
                >
                  {poidsEnChiffres(p.poids)}
                </Td>
                <Td
                  className={cn(
                    serre,
                    'text-right font-semibold text-ink-strong tabular-nums sm:whitespace-nowrap',
                  )}
                >
                  {surCent(p.note)}
                </Td>
              </Tr>
            ))}
            <tr className="border-t border-line">
              <Td colSpan={2} className={cn(serre, 'font-bold text-ink-strong')}>
                Note obtenue
              </Td>
              <Td
                className={cn(
                  serre,
                  'text-right font-bold text-ink-strong tabular-nums sm:whitespace-nowrap',
                )}
              >
                {surCent(note)}
              </Td>
            </tr>
          </TBody>
        </Table>
      </div>
    </div>
  );
}
