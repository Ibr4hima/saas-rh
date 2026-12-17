'use client';

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { longueurDUneReponse, NIVEAUX, POINTS_DU_NIVEAU, type Niveau } from '@teranga/contracts';
import { Button, cn, Textarea } from '@teranga/ui';
import { ApiError } from '../../lib/api';
import { Modal } from '../modal';

/*
   Les briques de saisie des fiches de la campagne : les niveaux de A à D, à
   cocher ou en lecture, dits de 4 à 1 dans la fiche (ADR-0338), la zone de texte qui grandit, la fenêtre qui fait
   confirmer un geste, et les messages d'erreur. Elles viennent des écrans
   de l'ancienne grille d'évaluation, retirée (ADR-0316).
*/

/**
 * La couleur de chaque niveau, à l'écran seulement : A vert, B jaune tirant
 * sur le vert, C orange tirant sur le jaune, D rouge, en teintes claires.
 */
const COULEURS_DU_NIVEAU: Record<Niveau, { choix: string; pastille: string; texte: string }> = {
  A: {
    choix: 'border-niveau-a-line bg-niveau-a-soft',
    pastille: 'bg-niveau-a text-niveau-a-ink',
    texte: 'text-niveau-a-text',
  },
  B: {
    choix: 'border-niveau-b-line bg-niveau-b-soft',
    pastille: 'bg-niveau-b text-niveau-b-ink',
    texte: 'text-niveau-b-text',
  },
  C: {
    choix: 'border-niveau-c-line bg-niveau-c-soft',
    pastille: 'bg-niveau-c text-niveau-c-ink',
    texte: 'text-niveau-c-text',
  },
  D: {
    choix: 'border-niveau-d-line bg-niveau-d-soft',
    pastille: 'bg-niveau-d text-niveau-d-ink',
    texte: 'text-niveau-d-text',
  },
};

/**
 * Le chiffre de chaque niveau dans sa pastille, de 4 pour A à 1 pour D : les
 * notes d'objectif et les niveaux des compétences se disent ainsi (ADR-0338).
 */
export const CHIFFRES_DES_NIVEAUX = Object.fromEntries(
  NIVEAUX.map((n) => [n, String(POINTS_DU_NIVEAU[n])]),
) as Record<Niveau, string>;

/**
 * Les quatre niveaux, A à D, à cocher : chacun avec ce qu'il veut dire. Avec
 * `marques`, la pastille porte autre chose que la lettre : le chiffre d'une
 * note, de 4 à 1 (ADR-0338), aux couleurs de A à D.
 */
export const ChoixDeNiveau = memo(function ChoixDeNiveau({
  legende,
  valeur,
  libelles,
  marques,
  onChange,
  court = false,
}: {
  legende: string;
  valeur: Niveau | null;
  libelles: Record<Niveau, string>;
  marques?: Record<Niveau, string>;
  /**
   * Un nouveau clic, à la souris ou au doigt, sur le niveau coché le retire,
   * mais pas le second d'un double-clic, ni Espace au clavier.
   */
  onChange: (n: Niveau | null) => void;
  /** Des libellés d'un ou deux mots : les quatre niveaux tiennent sur une ligne. */
  court?: boolean;
}) {
  const nom = useId();
  // L'heure du dernier choix : le clic qui le suit de près est celui d'un
  // double-clic, il ne retire rien.
  const choisiA = useRef(0);
  // Espace au clavier : le clic qui suit ne retire rien, comme toute case
  // radio (ADR-0397). Un repère plutôt que le compte du clic : celui qu'un
  // libellé transmet à sa case est à zéro aussi, souris comprise.
  const parEspace = useRef(false);
  return (
    // `relative` : la légende, cachée, se place dans son cadre ; sans lui,
    // elle débordait de la zone qui défile et faisait défiler la page entière.
    // `@container` : les quatre niveaux courts se mettent sur une ligne selon
    // la place de leur zone, pas celle de l'écran ; dans une colonne étroite,
    // ils passent deux par deux plutôt que de couper « Partiellement », puis
    // l'un sous l'autre sous 17,5 rem.
    <fieldset className="relative min-w-0 @container">
      <legend className="sr-only">{legende}</legend>
      <div
        className={cn(
          'grid gap-2',
          court
            ? 'grid-cols-1 @[17.5rem]:grid-cols-2 @[36rem]:grid-cols-4'
            : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
        )}
      >
        {NIVEAUX.map((n) => {
          const choisi = valeur === n;
          return (
            <label
              key={n}
              onPointerDown={() => {
                parEspace.current = false;
              }}
              // `relative` : la case radio, cachée, se place dans son libellé.
              // Sans parent positionné, la focaliser faisait défiler la
              // coquille entière pour aller la chercher.
              className={cn(
                'relative flex cursor-pointer items-start gap-2.5 rounded-controle border px-3 py-2.5 transition-colors duration-150',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
                choisi
                  ? COULEURS_DU_NIVEAU[n].choix
                  : 'border-line bg-surface hover:border-ink-muted/40 hover:bg-hover',
              )}
            >
              <input
                type="radio"
                name={nom}
                value={n}
                checked={choisi}
                onChange={() => {
                  choisiA.current = Date.now();
                  onChange(n);
                }}
                onKeyDown={(e) => {
                  if (e.key === ' ') parEspace.current = true;
                }}
                onBlur={() => {
                  parEspace.current = false;
                }}
                onClick={() => {
                  const auClavier = parEspace.current;
                  parEspace.current = false;
                  if (choisi && !auClavier && Date.now() - choisiA.current > 600) onChange(null);
                }}
                className="sr-only"
              />
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold transition-colors duration-150',
                  choisi ? COULEURS_DU_NIVEAU[n].pastille : 'bg-line-soft text-ink-strong',
                )}
              >
                {marques?.[n] ?? n}
              </span>
              <span
                className={cn(
                  'min-w-0 pt-[3px] text-[12px] leading-snug',
                  choisi ? cn('font-semibold', COULEURS_DU_NIVEAU[n].texte) : 'text-ink',
                )}
              >
                {libelles[n]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
});

/**
 * Un niveau donné, en lecture : la lettre dans sa pastille, puis ce qu'elle
 * veut dire. Avec `marque`, la pastille porte le chiffre d'une note, de 4 à 1
 * (ADR-0338).
 */
export function NiveauDonne({
  niveau,
  libelle,
  marque,
}: {
  niveau: Niveau | null;
  libelle?: string;
  marque?: string;
}) {
  if (!niveau) return <NonRenseigne />;
  return (
    <span className="flex items-start gap-2.5">
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold',
          COULEURS_DU_NIVEAU[niveau].pastille,
        )}
      >
        {marque ?? niveau}
      </span>
      {libelle ? (
        <span className="min-w-0 pt-[3px] text-[12.5px] leading-snug font-semibold text-ink-strong">
          {libelle}
        </span>
      ) : null}
    </span>
  );
}

function NonRenseigne() {
  return <span className="text-[12.5px] text-ink-muted">Non renseigné</span>;
}

/**
 * Ce qu'une réponse en une phrase demande encore (ADR-0320, ADR-0342), en
 * haut à droite de son champ, sur la ligne du libellé : « Min 30 caractères »
 * tant qu'elle est vide, puis, dès la première frappe, « Encore 12
 * caractères » ; plus rien une fois le minimum atteint. La zone de texte la
 * cite dans sa description (`aria-describedby`) : un lecteur d'écran la lit
 * en entrant dans le champ, sans l'annoncer à chaque frappe.
 */
export function MinimumDeCaracteres({
  id,
  min,
  valeur,
}: {
  id: string;
  /** Le nombre de caractères attendus au moins, comptés comme l'API les compte. */
  min: number;
  valeur: string;
}) {
  const longueur = longueurDUneReponse(valeur);
  const reste = min - longueur;
  return (
    <span id={id} className="shrink-0 text-[11px] whitespace-nowrap text-ink-muted tabular-nums">
      {reste <= 0
        ? null
        : longueur === 0
          ? `Min ${min} caractères`
          : `Encore ${reste} caractère${reste > 1 ? 's' : ''}`}
    </span>
  );
}

/**
 * Une zone de texte qui grandit avec ce qu'on y écrit : on relit tout son
 * texte sans faire défiler une petite boîte. Près de sa limite, celle de la
 * place que le texte a sur le PDF, elle compte ses caractères, sous la zone :
 * dans un long texte, c'est là qu'on écrit. Le minimum d'une réponse en une
 * phrase s'affiche au-dessus, avec `MinimumDeCaracteres` (ADR-0342) ; son
 * maximum ne s'affiche pas (`compteur={false}`, ADR-0402) : la zone s'arrête.
 */
export function ZoneDeTexte({
  max,
  compteur = true,
  value,
  className,
  ...props
}: Omit<ComponentProps<typeof Textarea>, 'maxLength' | 'minLength' | 'value'> & {
  max: number;
  /** `false` : la limite tient, sans compter les caractères à l'écran. */
  compteur?: boolean;
  value: string;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const ajuster = useCallback(() => {
    const zone = cadre.current?.querySelector('textarea');
    if (!zone) return;
    zone.style.height = 'auto';
    // La hauteur du texte, plus les deux filets du cadre.
    zone.style.height = `${zone.scrollHeight + 2}px`;
  }, []);
  useLayoutEffect(ajuster, [value, ajuster]);
  // Plus étroite, la zone remet ses lignes à la ligne : elle se remesure.
  useEffect(() => {
    window.addEventListener('resize', ajuster);
    return () => window.removeEventListener('resize', ajuster);
  }, [ajuster]);
  return (
    <div ref={cadre}>
      <Textarea
        rows={2}
        maxLength={max}
        value={value}
        className={cn('min-h-[58px] resize-none overflow-hidden text-[12.5px]', className)}
        {...props}
      />
      {compteur && value.length >= max * 0.8 ? (
        <p className="mt-1 text-right text-[11px] text-ink-muted tabular-nums">
          {value.length} / {max}
        </p>
      ) : null}
    </div>
  );
}

/** Un geste qu'on ne reprend pas : la fenêtre le fait confirmer. */
export function Confirmation({
  titre,
  libelle,
  enCours,
  erreur,
  desactive = false,
  onConfirmer,
  onClose,
  children,
}: {
  titre: string;
  libelle: string;
  enCours: boolean;
  erreur: string | null;
  /** Le geste attend encore quelque chose : un mot à écrire. */
  desactive?: boolean;
  onConfirmer: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      title={titre}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={enCours} disabled={desactive} onClick={onConfirmer}>
            {libelle}
          </Button>
        </>
      }
    >
      {erreur ? <Erreur>{erreur}</Erreur> : null}
      <div className="text-[13px] leading-relaxed text-ink">{children}</div>
    </Modal>
  );
}

export function Erreur({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mb-3 rounded-bloc bg-danger-soft px-3 py-2 text-[12.5px] leading-relaxed text-danger"
    >
      {children}
    </p>
  );
}

/** Le message d'une erreur de l'API, ou celui qu'on donne à défaut. */
export function messageDe(erreur: unknown, defaut = 'Action impossible, réessayez.'): string {
  if (!(erreur instanceof ApiError)) return defaut;
  const { title, detail } = erreur.problem;
  return detail && detail !== title ? `${title} : ${detail}` : title;
}

/** Garde la page tant qu'une saisie n'est pas enregistrée : le navigateur le rappelle. */
export function useGardeDeSaisie(modifie: boolean) {
  useEffect(() => {
    if (!modifie) return;
    const avant = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avant);
    return () => window.removeEventListener('beforeunload', avant);
  }, [modifie]);
}
