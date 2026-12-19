'use client';

import type * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  civilite,
  estSecretariatGeneral,
  ORG_UNIT_PARENT_TYPES,
  orgUnitLabel,
  type OrgUnitView,
  uniteAvecArticle,
} from '@teranga/contracts';
import { cn } from '@teranga/ui';
import { Icon } from './icons';

/**
 * L'organigramme, dessiné comme un organigramme.
 *
 * On le lisait jusqu'ici comme une liste à puces indentée : les directions
 * empilées les unes sous les autres, leurs départements décalés de seize
 * pixels. Une liste dit « ceci vient après cela » ; un organigramme doit dire
 * « ceci dépend de cela », et c'est une information de forme, pas d'ordre.
 *
 * Le dessin est donc un ARBRE DESCENDANT : un bloc au sommet, un trait qui
 * descend, une barre qui s'ouvre sur les enfants, un trait par enfant. Tout
 * est en CSS — pas de canevas, pas de calcul de coordonnées : chaque nœud est
 * une colonne centrée sur ses enfants, et les traits sont des bordures. La
 * structure reste donc du HTML sélectionnable, imprimable, et lisible par un
 * lecteur d'écran dans son ordre logique.
 *
 * Un tel arbre est LARGE : c'est sa nature, pas un défaut. Il se tient donc
 * dans un canevas, à 90 % et sans réglage : on l'attrape à la souris pour le
 * balader, et le cadre s'ouvre sur le sommet plutôt que sur le bord gauche
 * (voir `useCanevas`).
 */

/**
 * Le gabarit d'un bloc.
 *
 * Une hauteur pour tous, celle d'un nom de deux lignes : c'est elle qui fait
 * la régularité d'une rangée. La largeur, elle, est celle qui coupe
 * « Direction des Passations de Marchés » après « Passations » — et celle-là
 * seule, un pixel de plus casserait au mot suivant.
 *
 * `CHROME` est ce que le bloc consomme AUTOUR du texte : rembourrage gauche et
 * droit (28), pastille (32), gouttière (10) et les deux bordures (2) — que
 * `box-sizing: border-box` prend DANS la largeur, et qu'on oubliait. Le reste
 * est la colonne où le nom se plie.
 */
/**
 * Les types sous lesquels une autre unité peut se ranger. Rien ne se range
 * sous un service ni sous un projet (ADR-0361) : leur bloc n'a pas de « + ».
 */
const TYPES_QUI_ACCUEILLENT = new Set(Object.values(ORG_UNIT_PARENT_TYPES).flat());

const HAUTEUR_BLOC = 80;
const LARGEUR_BLOC = 230;
const CHROME_BLOC = 72;
/** Aucun nom ne justifie une carte plus large que cela : au-delà, on coupe. */
const LARGEUR_BLOC_MAX = 470;

/**
 * L'échelle de l'arbre, fixe : 90 %, la taille de lecture. L'arbre déborde
 * souvent : on le balade, on ne le rapetisse pas, et rien ne la règle.
 */
const ZOOM = 0.9;

/**
 * Une trame de points, très pâle, derrière l'arbre : elle dit « ceci est un
 * plan », pas « ceci est un formulaire », et donne au déplacement un repère
 * visuel. Le point emprunte la couleur des filets, donc il suit le thème.
 */
const FOND_CANEVAS: React.CSSProperties = {
  backgroundImage:
    'radial-gradient(color-mix(in oklab, var(--color-line) 60%, transparent) 1px, transparent 1px)',
  backgroundSize: '22px 22px',
};

export interface ActionsNoeud {
  /** Ouvrir le panneau de détail. */
  onOuvrir: (u: OrgUnitView) => void;
  /**
   * Le bloc est survolé, pris au doigt ou atteint au clavier : la fiche peut
   * se charger d'avance, et s'ouvrir complète au clic.
   */
  onApprocher?: (u: OrgUnitView) => void;
  /** Créer une unité rattachée à celle-ci. */
  onAjouter?: (parent: OrgUnitView) => void;
}

export function Organigramme({
  unites,
  selectionId,
  actions,
}: {
  unites: OrgUnitView[];
  selectionId: string | null;
  actions: ActionsNoeud;
}) {
  const [replies, setReplies] = useState<Set<string>>(new Set());

  const parEnfant = useMemo(() => {
    const m = new Map<string | null, OrgUnitView[]>();
    for (const u of unites) {
      const l = m.get(u.parentId) ?? [];
      l.push(u);
      m.set(u.parentId, l);
    }
    // Les directions d'abord, puis l'alphabet : l'ordre d'un organigramme ne
    // doit pas dépendre de l'ordre de saisie.
    for (const l of m.values()) {
      l.sort((a, b) => {
        const rang = (u: OrgUnitView) =>
          ({ direction: 0, department: 1, service: 2, project: 3 })[u.unitType];
        return rang(a) - rang(b) || orgUnitLabel(a).localeCompare(orgUnitLabel(b), 'fr');
      });
    }
    return m;
  }, [unites]);

  const basculer = (id: string) =>
    setReplies((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const racines = parEnfant.get(null) ?? [];
  const largeurs = useLargeursDesBlocs(unites);
  const { cadre, arbre, taille, deborde, glisser } = useCanevas();

  return (
    // Le canevas prend la hauteur que la carte lui donne — un plan de service
    // n'est pas un paragraphe : il occupe la table sur laquelle on l'étale.
    <div className="relative flex h-full min-h-0 flex-col">
      {/* L'arbre se déplace dans SON cadre — jamais dans la page : le reste de
          l'écran ne doit pas bouger quand on le balade. */}
      <div
        ref={cadre}
        style={FOND_CANEVAS}
        className={cn(
          // `overflow-auto` sur les DEUX axes : le cadre ne fait plus la
          // hauteur de l'arbre, c'est l'arbre qui doit pouvoir défiler dans
          // le cadre — sinon un organigramme de six rangs se coupe en bas.
          'min-h-0 flex-1 overflow-auto px-4 pt-6 pb-6',
          deborde && 'cursor-grab active:cursor-grabbing',
        )}
        {...glisser}
      >
        {/* Une cale aux dimensions de l'arbre UNE FOIS MIS À L'ÉCHELLE : une
            transformation ne change pas la boîte de mise en page, donc sans
            elle le cadre garderait la hauteur et la largeur de l'arbre à
            taille réelle — d'où un grand vide en bas et un défilement pour
            rien. `mx-auto` centre la cale quand l'arbre tient. */}
        <div
          className="relative mx-auto"
          style={
            taille
              ? { width: Math.ceil(taille.w * ZOOM), height: Math.ceil(taille.h * ZOOM) }
              : undefined
          }
        >
          <div
            ref={arbre}
            className="absolute top-0 left-0 flex w-max items-start gap-10 transition-opacity duration-200 ease-out"
            style={{ transform: `scale(${ZOOM})`, transformOrigin: '0 0', opacity: taille ? 1 : 0 }}
          >
            {racines.map((u) => (
              <Branche
                key={u.id}
                unite={u}
                parEnfant={parEnfant}
                largeurs={largeurs}
                selectionId={selectionId}
                replies={replies}
                onBasculer={basculer}
                actions={actions}
                premier
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * La largeur de chaque bloc : le gabarit, ou juste ce qu'il faut de plus.
 *
 * Tous les blocs font la même largeur — c'est ce qui fait une rangée et non
 * une collection de vignettes. Mais deux ou trois noms d'agence ne tiennent
 * pas en deux lignes dans ce gabarit, et les couper serait mentir sur le nom
 * d'une direction. Ceux-là, et EUX SEULS, s'élargissent juste assez pour se
 * plier en deux lignes. La hauteur, elle, ne bouge jamais.
 *
 * La césure est SIMULÉE au lieu d'être constatée : on mesure le texte dans la
 * police réelle, on replie les mots comme le ferait le navigateur, et on
 * cherche la première largeur qui suffit. Laisser le navigateur trancher
 * aurait voulu dire poser le bloc, lire son débordement, l'élargir, relire —
 * une cascade de calculs de mise en page à chaque rendu.
 */
function useLargeursDesBlocs(unites: OrgUnitView[]): Map<string, number> {
  // Les polices arrivent après le premier rendu et changent toutes les
  // mesures : on recompte une fois qu'elles sont là.
  const [policesPretes, setPolicesPretes] = useState(false);
  useEffect(() => {
    let vivant = true;
    void document.fonts?.ready.then(() => vivant && setPolicesPretes(true));
    return () => {
      vivant = false;
    };
  }, []);

  return useMemo(() => {
    const largeurs = new Map<string, number>();
    if (typeof document === 'undefined') return largeurs;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return largeurs;
    // Le nom d'un bloc : gras, 12,5 px, dans la police du produit.
    ctx.font = `700 12.5px ${getComputedStyle(document.body).fontFamily}`;
    const mesurer = (t: string) => ctx.measureText(t).width;
    for (const u of unites) {
      let largeur = LARGEUR_BLOC;
      // Un pixel de marge : le navigateur compose en sous-pixels, et un mot
      // qui tient tout juste dans la simulation peut basculer à la ligne à
      // l'écran. Se tromper d'un pixel ici coûte une troisième ligne.
      while (
        replie(u.name, largeur - CHROME_BLOC - 1, mesurer) > 2 &&
        largeur + 6 <= LARGEUR_BLOC_MAX
      ) {
        largeur += 6;
      }
      if (largeur > LARGEUR_BLOC) largeurs.set(u.id, largeur);
    }
    return largeurs;
    // `policesPretes` ne sert qu'à redemander le calcul quand les métriques
    // changent ; sa valeur n'entre pas dans le résultat.
  }, [unites, policesPretes]);
}

/** Le nombre de lignes qu'un texte prend dans une colonne, mots repliés. */
function replie(texte: string, largeur: number, mesurer: (t: string) => number): number {
  let lignes = 1;
  let courante = '';
  for (const mot of texte.split(/\s+/).filter(Boolean)) {
    const essai = courante ? `${courante} ${mot}` : mot;
    // Un premier mot plus long que la colonne y reste quand même : le
    // navigateur ne le coupe pas non plus.
    if (!courante || mesurer(essai) <= largeur) courante = essai;
    else {
      lignes += 1;
      courante = mot;
    }
  }
  return lignes;
}

/**
 * Le canevas : mesurer l'arbre, le balader.
 *
 * `offsetWidth` ignore les transformations : on lit donc toujours la taille
 * NATURELLE de l'arbre, même déjà réduit — sans quoi chaque mesure mangerait
 * la précédente. L'observateur surveille les deux boîtes : le cadre parce que
 * la fenêtre change, l'arbre parce qu'on replie une branche ou qu'on ajoute
 * une unité.
 */
function useCanevas() {
  const cadre = useRef<HTMLDivElement | null>(null);
  const arbre = useRef<HTMLDivElement | null>(null);
  const [taille, setTaille] = useState<{ w: number; h: number } | null>(null);
  const [dispo, setDispo] = useState(0);

  useEffect(() => {
    const c = cadre.current;
    const a = arbre.current;
    if (!c || !a) return;
    const mesurer = () => {
      const w = a.offsetWidth;
      const h = a.offsetHeight;
      if (w === 0 || h === 0) return;
      setTaille((t) => (t && t.w === w && t.h === h ? t : { w, h }));
      // `clientWidth` comprend le rembourrage du cadre ; l'arbre n'y a pas droit.
      setDispo(c.clientWidth - 32);
    };
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(c);
    ro.observe(a);
    return () => ro.disconnect();
  }, []);

  const deborde = taille !== null && taille.w * ZOOM > dispo + 1;

  // Le cadre s'ouvre sur le MILIEU de l'arbre, là où se tient le sommet. Sans
  // cela il s'ouvrait sur le bord gauche : une colonne de blocs sans racine
  // visible, c'est-à-dire sans hiérarchie lisible. Une seule fois : on ne
  // reprend pas la main sur un déplacement que l'utilisateur a fait sien.
  //
  // Le débordement se CALCULE au lieu de se lire dans `scrollWidth` : l'arbre
  // est posé en absolu, et tant que la mise à l'échelle n'est pas appliquée le
  // navigateur compte encore sa largeur d'origine.
  const centre = useRef(false);
  useEffect(() => {
    const c = cadre.current;
    if (!c || taille === null || centre.current) return;
    centre.current = true;
    const debord = taille.w * ZOOM + 32 - c.clientWidth;
    if (debord > 0) c.scrollLeft = debord / 2;
  }, [taille]);

  /**
   * Attraper l'arbre et le tirer, comme une carte.
   *
   * À la souris seulement : au doigt, le défilement natif fait déjà mieux que
   * tout ce qu'on écrirait, et lui voler ses événements le saccaderait. Un
   * glissement de plus de quatre pixels AVALE le clic qui suit — sans quoi
   * déplacer l'arbre ouvrirait le bloc qu'on a pris comme poignée.
   */
  const prise = useRef<{ x: number; scroll: number } | null>(null);
  const glisse = useRef(false);
  const glisser = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !cadre.current) return;
      prise.current = { x: e.clientX, scroll: cadre.current.scrollLeft };
      glisse.current = false;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const p = prise.current;
      const c = cadre.current;
      if (!p || !c) return;
      const dx = e.clientX - p.x;
      if (!glisse.current) {
        if (Math.abs(dx) < 4) return;
        glisse.current = true;
        c.setPointerCapture(e.pointerId);
      }
      c.scrollLeft = p.scroll - dx;
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (glisse.current) cadre.current?.releasePointerCapture(e.pointerId);
      prise.current = null;
    },
    onPointerCancel: () => {
      prise.current = null;
      glisse.current = false;
    },
    onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => {
      if (!glisse.current) return;
      glisse.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  return {
    cadre,
    arbre,
    taille,
    deborde,
    glisser,
  };
}

/**
 * Une branche : le bloc, puis ses enfants sous une barre de liaison.
 *
 * Les traits sont posés par des boîtes vides plutôt que par un SVG : ils
 * suivent alors la mise en page sans qu'on ait à mesurer quoi que ce soit, y
 * compris quand un nom passe sur trois lignes.
 */
function Branche({
  unite,
  parEnfant,
  largeurs,
  selectionId,
  replies,
  onBasculer,
  actions,
  premier = false,
}: {
  unite: OrgUnitView;
  parEnfant: Map<string | null, OrgUnitView[]>;
  /** Les blocs qui, exceptionnellement, méritent plus que le gabarit. */
  largeurs: Map<string, number>;
  selectionId: string | null;
  replies: Set<string>;
  onBasculer: (id: string) => void;
  actions: ActionsNoeud;
  premier?: boolean;
}) {
  const enfants = parEnfant.get(unite.id) ?? [];
  const replie = replies.has(unite.id);
  const descendants = compterDescendants(parEnfant, unite.id);

  // Le Secrétariat général se tient à l'aplomb de l'unité qui le coiffe, dans
  // le prolongement du trait qui descend. Les autres se partagent de part et
  // d'autre, l'alphabet gardé de gauche à droite ; deux côtés de même largeur
  // le centrent au pixel près, même quand l'un pèse plus que l'autre.
  const sg = enfants.length > 1 ? enfants.find((e) => estSecretariatGeneral(e.name)) : undefined;
  const autres = sg ? enfants.filter((e) => e !== sg) : enfants;
  const coupe = sg ? partage(autres, parEnfant, largeurs) : autres.length;
  const ordre = sg ? [...autres.slice(0, coupe), sg, ...autres.slice(coupe)] : enfants;
  const colonne = (e: OrgUnitView) => {
    const i = ordre.indexOf(e);
    return (
      <div key={e.id} className="relative flex flex-col items-center px-3 pt-7">
        <Connecteur premier={i === 0} dernier={i === ordre.length - 1} />
        <Branche
          unite={e}
          parEnfant={parEnfant}
          largeurs={largeurs}
          selectionId={selectionId}
          replies={replies}
          onBasculer={onBasculer}
          actions={actions}
        />
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center">
      <Bloc
        unite={unite}
        largeur={largeurs.get(unite.id) ?? LARGEUR_BLOC}
        racine={premier}
        selectionne={selectionId === unite.id}
        replie={replie}
        descendants={descendants}
        onBasculer={enfants.length > 0 ? () => onBasculer(unite.id) : undefined}
        actions={actions}
      />

      {enfants.length > 0 && !replie ? (
        <>
          {/* Descente du bloc vers la barre des enfants. */}
          <span aria-hidden className="h-7 w-px bg-line" />
          {sg ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-start">
              <div className="flex items-start justify-end">
                {autres.slice(0, coupe).map(colonne)}
              </div>
              {colonne(sg)}
              <div className="flex items-start">{autres.slice(coupe).map(colonne)}</div>
            </div>
          ) : (
            <div className="flex items-start">{enfants.map(colonne)}</div>
          )}
        </>
      ) : null}
    </div>
  );
}

/**
 * La largeur qu'une branche prend dans sa rangée : son bloc, ou ses enfants
 * côte à côte s'ils débordent, avec la gouttière de sa colonne (`px-3`).
 * Tout déplié : replier une branche ne doit pas faire changer de côté les
 * directions voisines du Secrétariat général.
 */
function largeurBranche(
  u: OrgUnitView,
  parEnfant: Map<string | null, OrgUnitView[]>,
  largeurs: Map<string, number>,
): number {
  const dessous = (parEnfant.get(u.id) ?? []).reduce(
    (somme, e) => somme + largeurBranche(e, parEnfant, largeurs),
    0,
  );
  return 24 + Math.max(largeurs.get(u.id) ?? LARGEUR_BLOC, dessous);
}

/**
 * Où couper la fratrie du Secrétariat général : là où ses deux côtés pèsent
 * le plus pareil, pour que le centrage laisse le moins de vide possible.
 */
function partage(
  autres: OrgUnitView[],
  parEnfant: Map<string | null, OrgUnitView[]>,
  largeurs: Map<string, number>,
): number {
  const poids = autres.map((e) => largeurBranche(e, parEnfant, largeurs));
  const total = poids.reduce((a, b) => a + b, 0);
  let coupe = 0;
  let ecart = Infinity;
  let gauche = 0;
  for (let i = 0; i <= poids.length; i += 1) {
    const d = Math.abs(total - 2 * gauche);
    if (d < ecart) {
      ecart = d;
      coupe = i;
    }
    gauche += poids[i] ?? 0;
  }
  return coupe;
}

/**
 * Le raccord entre la barre du parent et un enfant : demi-barre, coude, chute.
 *
 * Deux boîtes vides posées en ABSOLU sur la colonne, dessinées par leurs
 * bordures. En absolu parce que la barre doit courir jusqu'au bord de la
 * colonne, rembourrage compris, pour rejoindre celle de la voisine — mesurée
 * dans le flux, elle s'arrêtait au bord du CONTENU et laissait un trou de
 * vingt-quatre pixels entre chaque enfant.
 *
 * Par les bordures, et non par des filets d'un pixel, parce qu'une bordure se
 * ceinture : aux deux extrémités de la fratrie, le virage se prend en ARRONDI
 * — c'est la différence entre un schéma et un dessin.
 */
function Connecteur({ premier, dernier }: { premier: boolean; dernier: boolean }) {
  const seul = premier && dernier;
  return (
    <>
      {/* Moitié gauche : la barre qui vient de la sœur précédente, et — pour
          la dernière de la fratrie — le coude qui plonge vers le bloc. Un
          pixel de plus en largeur pour que cette chute tombe exactement dans
          la même colonne de pixels que celle des autres enfants. */}
      {!premier ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-0 left-0 h-7 border-t border-line',
            dernier ? 'w-[calc(50%+1px)] rounded-tr-[12px] border-r' : 'w-1/2',
          )}
        />
      ) : null}
      {/* Moitié droite : la chute vers le bloc, et la barre qui part vers la
          sœur suivante. */}
      {!dernier || seul ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-0 right-0 h-7 w-1/2 border-l border-line',
            !seul && 'border-t',
            premier && !seul && 'rounded-tl-[12px]',
          )}
        />
      ) : null}
    </>
  );
}

/** Le bloc d'une unité : ce qu'on lit, et ce qu'on peut en faire. */
function Bloc({
  unite: u,
  largeur,
  racine,
  selectionne,
  replie,
  descendants,
  onBasculer,
  actions,
}: {
  unite: OrgUnitView;
  largeur: number;
  racine: boolean;
  selectionne: boolean;
  replie: boolean;
  descendants: number;
  onBasculer?: () => void;
  actions: ActionsNoeud;
}) {
  const direction = u.unitType === 'direction';
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => actions.onOuvrir(u)}
        onPointerEnter={() => actions.onApprocher?.(u)}
        onPointerDown={() => actions.onApprocher?.(u)}
        onFocus={() => actions.onApprocher?.(u)}
        // Le gabarit coupe les noms à rallonge et les responsables aux
        // prénoms multiples : l'infobulle rend l'un et l'autre en entier, et
        // la fenêtre de détail aussi.
        title={`${u.name}\n${
          u.managerName
            ? [civilite(u.managerGender), u.managerName].filter(Boolean).join(' ')
            : u.interim
              ? `Intérim : ${[civilite(u.interim.genre), u.interim.nomAbrege].filter(Boolean).join(' ')}`
              : 'Responsable : Non désigné'
        }`}
        style={{ width: largeur, height: HAUTEUR_BLOC }}
        className={cn(
          // Gabarit unique (cf. HAUTEUR_BLOC / LARGEUR_BLOC) : la hauteur ne
          // bouge jamais, la largeur ne bouge que pour les rares noms qui ne
          // se plieraient pas en deux lignes.
          'flex items-center gap-2.5 rounded-bloc border px-3.5 text-left transition-all duration-200',
          'hover:-translate-y-0.5 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
          // Le sommet se distingue sans crier : un fond teinté suffit à dire
          // « tout part d'ici » là où une couleur pleine écraserait le reste.
          // Un fond OPAQUE, mélangé et non transparent : posé sur la trame de
          // points, un aplat translucide laisserait les points traverser le
          // bloc.
          racine
            ? 'border-primary/25 bg-[color-mix(in_oklab,var(--color-primary)_6%,var(--color-surface))]'
            : 'bg-surface',
          selectionne
            ? 'border-primary ring-1 ring-primary/25'
            : racine
              ? 'hover:border-primary/45'
              : 'border-card-line hover:border-card-line-hover',
        )}
      >
        {/* Le type se lit à la couleur de la pastille avant de se lire dans
            le nom : sur trente blocs, l'œil trie par étage. Le dire EN PLUS
            en toutes lettres — « Direction », « Département » — répétait ce
            que le nom de l'unité annonce déjà. */}
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-bloc',
            direction ? 'bg-primary/[0.10] text-primary' : 'bg-bg text-ink-muted',
          )}
        >
          <Icon
            name={direction ? 'family_history' : u.unitType === 'project' ? 'flag' : 'group'}
            size={16}
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          {/* Deux lignes au plus : au-delà, le nom complet reste à portée par
              l'infobulle du bloc et par la fenêtre de détail. Mieux vaut une
              rangée droite qu'un nom entier qui déforme sa carte. */}
          <span className="line-clamp-2 text-[12.5px] leading-[1.28] font-bold text-ink-strong">
            {u.name}
          </span>
          <span className="block truncate text-[11.5px] leading-tight text-ink-muted">
            {u.managerName ? (
              // La civilité dans l'encre de « Responsable », le nom dans celle
              // de « Non désigné » : « M. Abdoulaye Diallo ». Le nom est abrégé,
              // « Mouhamadou Moustapha Salih Niang » ne tient pas dans un bloc,
              // et c'est le NOM DE FAMILLE qu'on y perdrait.
              <>
                {civilite(u.managerGender) ? <>{civilite(u.managerGender)}&nbsp;</> : null}
                <span className="text-ink-muted/70">{u.managerShortName ?? u.managerName}</span>
              </>
            ) : u.interim ? (
              // Sans responsable, qui en assure l'intérim (ADR-0362).
              <>
                Intérim&nbsp;:{' '}
                {civilite(u.interim.genre) ? <>{civilite(u.interim.genre)}&nbsp;</> : null}
                <span className="text-ink-muted/70">{u.interim.nomAbrege}</span>
              </>
            ) : (
              <>
                Responsable&nbsp;: <span className="text-ink-muted/70">Non désigné</span>
              </>
            )}
          </span>
        </span>
      </button>

      {/* Les commandes n'apparaissent qu'au survol du bloc : trente croix
          permanentes feraient un écran de boutons, pas un organigramme. */}
      {actions.onAjouter && TYPES_QUI_ACCUEILLENT.has(u.unitType) ? (
        <button
          type="button"
          onClick={() => actions.onAjouter?.(u)}
          aria-label={`Rattacher une unité ${uniteAvecArticle('à', u, u.name)}`}
          title="Rattacher une unité"
          className={cn(
            'absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border border-card-line bg-surface text-ink-muted shadow-sm transition-all',
            'hover:border-primary/40 hover:bg-primary hover:text-primary-ink',
            'focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
            'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100',
          )}
        >
          <Icon name="add" size={14} />
        </button>
      ) : null}

      {/* Replier une branche : le compte prend la place du sous-arbre, pour
          qu'on sache ce qu'on a caché. */}
      {onBasculer ? (
        <button
          type="button"
          onClick={onBasculer}
          aria-expanded={!replie}
          aria-label={replie ? `Déplier ${u.name}` : `Replier ${u.name}`}
          className={cn(
            'absolute -bottom-2.5 left-1/2 flex h-5 -translate-x-1/2 items-center gap-0.5 rounded-full border border-card-line bg-surface px-1.5 text-[10px] font-bold text-ink-muted transition-colors',
            'hover:border-primary/40 hover:text-primary',
            'focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
          )}
        >
          <Icon name={replie ? 'add' : 'remove'} size={12} />
          {replie ? descendants : null}
        </button>
      ) : null}
    </div>
  );
}

/** Tout ce qui pend sous une unité, à tous les étages. */
function compterDescendants(parEnfant: Map<string | null, OrgUnitView[]>, id: string): number {
  const enfants = parEnfant.get(id) ?? [];
  return enfants.reduce((n, e) => n + 1 + compterDescendants(parEnfant, e.id), 0);
}
