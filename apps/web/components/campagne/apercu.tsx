'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { Button, Card, EmptyState } from '@teranga/ui';
import { enregistrerFichier, lireFichier } from '../../lib/fichiers';
import { messageDe } from './saisie';
import { Icon } from '../icons';
import { Modal } from '../modal';
import { PdfEnLargeur } from '../pdf-viewer';
import { BOUTON_DU_BANDEAU } from './fiche';

/**
 * Une fiche en PDF, telle que « Valider » la montre, à la largeur de la
 * page, comme un document généré : la partie de l'agent, avant de la
 * transmettre au N+1 (ADR-0241), ou la fiche que remplit le N+1, avant de
 * la transmettre à l'agent (ADR-0260). Le PDF suit ce que montre la saisie,
 * enregistré ou non : `corps` part en POST à `chemin`, et rien ne
 * s'enregistre.
 */
export function ApercuEnPdf({
  chemin,
  corps,
  cle,
  titre,
}: {
  chemin: string;
  corps: unknown;
  /** Où ranger le PDF dans le cache ; la saisie s'y ajoute. */
  cle: QueryKey;
  titre: string;
}) {
  const pdf = useQuery({
    queryKey: [...cle, 'apercu', corps],
    queryFn: ({ signal }) => lireFichier(chemin, { signal, corps }),
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (pdf.isError) {
    return <FicheIntrouvable erreur={pdf.error} onReessayer={() => void pdf.refetch()} />;
  }
  if (pdf.data) return <PdfEnLargeur data={pdf.data} titre={titre} />;
  return <FeuilleEnAttente />;
}

/**
 * « Télécharger », dans le bandeau bleu de la page, le bouton blanc de ses
 * gestes, à côté de « Modifier » (ADR-0350) : la fiche s'ouvre d'abord en
 * aperçu, dans une fenêtre un peu plus large que celle d'un formulaire, pour
 * que la fiche se lise sans effort (ADR-0304) ; le « Télécharger » du pied de
 * la fenêtre l'enregistre sur le poste. Le PDF se relit à chaque ouverture :
 * il suit la fiche telle qu'elle est. La fenêtre s'ouvre hors du bandeau, à
 * la racine de la page : le bleu ne la teinte pas et ne l'enferme pas.
 */
export function TelechargerApresApercu({
  chemin,
  nom,
  titre,
}: {
  /** Le PDF, servi par l'API. */
  chemin: string;
  /** Le nom du fichier enregistré. */
  nom: string;
  /** Le titre de la fenêtre. */
  titre: string;
}) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <>
      <button type="button" className={BOUTON_DU_BANDEAU} onClick={() => setOuverte(true)}>
        <Icon name="download" size={17} />
        Télécharger
      </button>
      {ouverte
        ? createPortal(
            <FenetreDApercu
              chemin={chemin}
              nom={nom}
              titre={titre}
              onClose={() => setOuverte(false)}
            />,
            document.body,
          )
        : null}
    </>
  );
}

function FenetreDApercu({
  chemin,
  nom,
  titre,
  onClose,
}: {
  chemin: string;
  nom: string;
  titre: string;
  onClose: () => void;
}) {
  const pdf = useQuery({
    queryKey: ['fichier', chemin],
    queryFn: ({ signal }) => lireFichier(chemin, { signal }),
    retry: false,
    refetchOnWindowFocus: false,
    // Rien ne se garde une fois la fenêtre fermée : la suivante relit la fiche.
    gcTime: 0,
  });
  const contenu = pdf.data;
  return (
    <Modal
      open
      onClose={onClose}
      title={titre}
      maxWidth="max-w-4xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          <Button
            disabled={!contenu}
            onClick={() => {
              if (contenu) {
                enregistrerFichier(new Blob([contenu], { type: 'application/pdf' }), nom);
              }
            }}
          >
            <Icon name="download" size={17} />
            Télécharger
          </Button>
        </>
      }
    >
      {pdf.isError ? (
        <FicheIntrouvable erreur={pdf.error} onReessayer={() => void pdf.refetch()} />
      ) : contenu ? (
        <PdfEnLargeur data={contenu} titre={titre} />
      ) : (
        <FeuilleEnAttente />
      )}
    </Modal>
  );
}

/** Le PDF n'a pas pu venir : ce que l'API a dit, et « Réessayer ». */
function FicheIntrouvable({ erreur, onReessayer }: { erreur: Error; onReessayer: () => void }) {
  return (
    <Card>
      <EmptyState
        className="py-12"
        icon={<Icon name="error" size={22} />}
        title={messageDe(erreur, 'Impossible d’afficher la fiche')}
        action={
          <Button size="sm" variant="secondary" onClick={onReessayer}>
            Réessayer
          </Button>
        }
      />
    </Card>
  );
}

/** Une feuille blanche, le temps que le PDF arrive : rien ne saute à son arrivée. */
function FeuilleEnAttente() {
  return (
    <div className="grid aspect-[595/842] place-items-center rounded-bloc bg-white shadow-xs ring-1 ring-card-line">
      <span className="size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    </div>
  );
}
