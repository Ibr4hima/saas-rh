'use client';

import { Button, Card, EmptyState } from '@teranga/ui';
import { echecPassager } from '../../lib/api';
import { Icon, type IconName } from '../icons';

/* ────────────────────────────────────────────────────────────────
   Une page de la campagne qui n'a pas pu se lire (ADR-0394) : ce que l'API
   a dit, ou la phrase de la page, et, quand l'échec peut passer (le réseau,
   le serveur, une file d'attente), « Réessayer », qui relit la page sans la
   recharger. Un refus (une fiche hors du périmètre, introuvable, une
   session terminée) ne change pas en réessayant : le bouton ne s'offre pas.
   ──────────────────────────────────────────────────────────────── */

export function LectureImpossible({
  icone,
  titre,
  erreur,
  onReessayer,
  enCours = false,
}: {
  icone: IconName;
  titre: string;
  erreur: unknown;
  onReessayer: () => void;
  /** La page se relit. */
  enCours?: boolean;
}) {
  return (
    <Card>
      <EmptyState
        className="py-12"
        icon={<Icon name={icone} size={22} />}
        title={titre}
        action={
          echecPassager(erreur) ? (
            <Button size="sm" variant="secondary" loading={enCours} onClick={onReessayer}>
              Réessayer
            </Button>
          ) : null
        }
      />
    </Card>
  );
}
