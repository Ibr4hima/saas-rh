'use client';

import { useId, useState } from 'react';
import {
  LONGUEURS_DE_LA_FICHE,
  QUESTION_DES_COMMENTAIRES,
  type CommentairesDeLAgent,
} from '@teranga/contracts';
import { Field } from '@teranga/ui';
import { ANCRE_DES_COMMENTAIRES } from '../../lib/campagne';
import { insecables } from '../../lib/mots';
import { ZoneDeTexte } from './saisie';
import { OuiNon } from '../saisie-de-fiche';
import { CarteDeLaFiche, PAR_L_AGENT } from './auto-evaluation';

/* ────────────────────────────────────────────────────────────────
   Les commentaires de l'agent sur son évaluation (ADR-0294). Au bas de la
   fiche, avant de la valider, l'agent répond oui ou non, obligatoirement ;
   sur un oui, le bloc de saisie s'ouvre, le curseur dedans. Le N+1, le N+2
   et la DCH lisent la réponse une fois l'évaluation validée. « Valider mon
   évaluation », sur l'accueil, descend jusqu'à la question (ADR-0437).
   ──────────────────────────────────────────────────────────────── */

const TITRE = 'Commentaires de l’agent';
const TEXTE_LU = 'text-[13.5px] leading-relaxed break-words text-ink-strong';

/** La question et le bloc de saisie, pendant que l'agent valide. */
export function SaisieDesCommentaires({
  valeur,
  onChange,
}: {
  valeur: CommentairesDeLAgent;
  onChange: (maj: (c: CommentairesDeLAgent) => CommentairesDeLAgent) => void;
}) {
  const id = useId();
  // Ouvert d'un clic sur « Oui » : le curseur y va ; rouvert avec la page, non.
  const [ouvertALInstant, setOuvertALInstant] = useState(false);
  const oui = valeur.aDesCommentaires;
  return (
    <CarteDeLaFiche titre={TITRE} qui={PAR_L_AGENT} ancre={ANCRE_DES_COMMENTAIRES}>
      <div className="px-5 py-5">
        <Field
          label={insecables(QUESTION_DES_COMMENTAIRES)}
          htmlFor={oui ? id : undefined}
          required
        >
          <div className="flex flex-col gap-3">
            <div className="w-full max-w-56">
              <OuiNon
                libelle={QUESTION_DES_COMMENTAIRES}
                oui={oui}
                onChoisir={(choix) => {
                  setOuvertALInstant(choix);
                  onChange((c) => ({ ...c, aDesCommentaires: choix }));
                }}
              />
            </div>
            {oui ? (
              <ZoneDeTexte
                id={id}
                rows={4}
                autoFocus={ouvertALInstant}
                max={LONGUEURS_DE_LA_FICHE.texte}
                value={valeur.commentaires}
                onChange={(ev) => {
                  const texte = ev.target.value;
                  onChange((c) => ({ ...c, commentaires: texte }));
                }}
              />
            ) : null}
          </div>
        </Field>
      </div>
    </CarteDeLaFiche>
  );
}

/** La réponse de l'agent, en lecture : « Non », ou « Oui » et ses commentaires. */
export function CommentairesLus({ commentaires: c }: { commentaires: CommentairesDeLAgent }) {
  const texte = c.aDesCommentaires ? c.commentaires.trim() : '';
  return (
    <CarteDeLaFiche titre={TITRE} qui={PAR_L_AGENT}>
      <div className="px-5 py-5">
        <p className="text-[12.5px] font-semibold text-ink-muted">
          {insecables(QUESTION_DES_COMMENTAIRES)}
        </p>
        <div className="mt-1.5">
          <p className={TEXTE_LU}>{c.aDesCommentaires ? 'Oui' : 'Non'}</p>
          {texte ? <p className={`${TEXTE_LU} mt-1 whitespace-pre-line`}>{texte}</p> : null}
        </div>
      </div>
    </CarteDeLaFiche>
  );
}
