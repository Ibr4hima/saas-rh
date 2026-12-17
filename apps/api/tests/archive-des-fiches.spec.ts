/**
 * L'archive des fiches de la DCH (ADR-0419), sans base : le rangement par
 * direction et par projet rattaché à la Direction générale, les noms des
 * fichiers, et l'archive zip elle-même, lue comme un outil de
 * décompression la lirait.
 */
import { describe, expect, it } from 'vitest';
import {
  dossierDeLaFiche,
  ecrireLArchive,
  nomDeDossier,
  nomDuFichier,
  prendreLeTourDeLArchive,
  rangerLesFiches,
  SANS_DIRECTION,
  type PlaceDeLaFiche,
} from '../src/modules/campagne/archive-des-fiches';
import { lireLeZip } from './lecture-zip';

const DG = { nom: 'Direction Générale', sigle: 'DG' };

const place = (p: Partial<PlaceDeLaFiche>): PlaceDeLaFiche => ({
  matricule: '1234',
  prenom: 'Awa',
  nom: 'DIOP',
  direction: 'Direction Financière et Comptable',
  directionAbregee: 'DFC',
  projet: null,
  ...p,
});

describe('les noms de l’archive', () => {
  it('« matricule-prenom-nom.pdf », en minuscules, sans accents', () => {
    expect(nomDuFichier({ matricule: '1234', prenom: 'Jean Marc', nom: 'DUPONT' })).toBe(
      '1234-jean-marc-dupont.pdf',
    );
    expect(nomDuFichier({ matricule: 'EMP-07', prenom: 'Rémi Joël', nom: 'L’HÔTE' })).toBe(
      'emp-07-remi-joel-l-hote.pdf',
    );
    expect(nomDuFichier({ matricule: '0042', prenom: 'Cœur', nom: 'ÉLÉONORE' })).toBe(
      '0042-coeur-eleonore.pdf',
    );
  });

  it('un nom de dossier sûr partout : « / » devient « - »', () => {
    expect(nomDeDossier('PDT/SL')).toBe('PDT-SL');
    expect(nomDeDossier('  Projet : « Saly » *2026*.  ')).toBe('Projet « Saly » 2026');
    expect(nomDeDossier('CON')).toBe('CON-');
  });

  it('un dossier par direction, un par projet rattaché à la Direction générale', () => {
    expect(dossierDeLaFiche(place({}), DG)).toBe('DFC');
    // Sans sigle, le nom de la direction.
    expect(dossierDeLaFiche(place({ directionAbregee: null }), DG)).toBe(
      'Direction Financière et Comptable',
    );
    // Rattaché à la Direction générale, sans projet : son dossier, DG.
    expect(dossierDeLaFiche(place({ direction: DG.nom, directionAbregee: DG.sigle }), DG)).toBe(
      'DG',
    );
    // Le projet de la Direction générale a le sien, par son sigle, sinon son nom.
    const projet = { nom: 'Projet de développement touristique', sigle: 'PDT/SL' };
    expect(
      dossierDeLaFiche(place({ direction: DG.nom, directionAbregee: DG.sigle, projet }), DG),
    ).toBe('PDT-SL');
    expect(
      dossierDeLaFiche(
        place({ direction: DG.nom, directionAbregee: 'DG', projet: { ...projet, sigle: null } }),
        DG,
      ),
    ).toBe('Projet de développement touristique');
    // Le sommet renommé depuis la transmission : son sigle suffit.
    expect(
      dossierDeLaFiche(
        place({ direction: 'Direction générale (ancienne)', directionAbregee: 'DG', projet }),
        DG,
      ),
    ).toBe('PDT-SL');
    // Le projet d'une autre direction se range dans cette direction.
    expect(dossierDeLaFiche(place({ projet }), DG)).toBe('DFC');
    // Ni direction ni projet : à part.
    expect(dossierDeLaFiche(place({ direction: null, directionAbregee: null }), DG)).toBe(
      SANS_DIRECTION,
    );
  });

  it('rangées par dossier puis par nom ; deux homonymes ne s’écrasent pas', () => {
    const f = (dossier: string, fichier: string) => ({ dossier, fichier, donnees: null });
    expect(
      rangerLesFiches([
        f('DSI', '9-b.pdf'),
        f('DCH', '2-a.pdf'),
        f('DSI', '10-a.pdf'),
        f('DCH', '2-a.pdf'),
      ]).map((x) => `${x.dossier}/${x.fichier}`),
    ).toEqual(['DCH/2-a.pdf', 'DCH/2-a-2.pdf', 'DSI/9-b.pdf', 'DSI/10-a.pdf']);
  });
});

describe('l’archive zip', () => {
  const fiches = [
    { dossier: 'PDT-SL', fichier: '0007-ibou-ndiaye.pdf', donnees: 'ibou' },
    { dossier: 'DCH', fichier: '0001-awa-diop.pdf', donnees: 'awa' },
    { dossier: 'DCH', fichier: '0003-moussa-sarr.pdf', donnees: 'moussa' },
  ];
  // Un faux PDF par fiche, assez long pour que la compression travaille.
  const dessiner = async (qui: string) => Buffer.from(`%PDF-1.7 ${qui} `.repeat(200));

  it('« Évaluation annuelle 2026 », un dossier par direction, et chaque fiche intacte', async () => {
    const morceaux: Buffer[] = [];
    const complete = await ecrireLArchive(2026, fiches, dessiner, {
      ecrire: async (m) => {
        morceaux.push(m);
      },
      abandonnee: () => false,
    });
    expect(complete).toBe(true);
    const entrees = lireLeZip(Buffer.concat(morceaux));
    expect(entrees.map((e) => [e.nom, e.dossier])).toEqual([
      ['Évaluation annuelle 2026/', true],
      ['Évaluation annuelle 2026/DCH/', true],
      ['Évaluation annuelle 2026/DCH/0001-awa-diop.pdf', false],
      ['Évaluation annuelle 2026/DCH/0003-moussa-sarr.pdf', false],
      ['Évaluation annuelle 2026/PDT-SL/', true],
      ['Évaluation annuelle 2026/PDT-SL/0007-ibou-ndiaye.pdf', false],
    ]);
    expect(entrees.every((e) => e.utf8)).toBe(true);
    expect(entrees[3]!.octets.equals(await dessiner('moussa'))).toBe(true);
  });

  it('s’arrête quand le demandeur part, sans fermer l’archive', async () => {
    const morceaux: Buffer[] = [];
    let ecrites = 0;
    const complete = await ecrireLArchive(
      2026,
      fiches,
      async (qui: string) => {
        ecrites += 1;
        return dessiner(qui);
      },
      {
        ecrire: async (m) => {
          morceaux.push(m);
        },
        abandonnee: () => ecrites >= 1,
      },
    );
    expect([complete, ecrites]).toEqual([false, 1]);
    expect(() => lireLeZip(Buffer.concat(morceaux))).toThrow('Fin d’archive absente');
  });

  it('une archive à la fois sur le serveur', () => {
    const liberer = prendreLeTourDeLArchive();
    expect(liberer).not.toBeNull();
    expect(prendreLeTourDeLArchive()).toBeNull();
    liberer!();
    liberer!();
    const ensuite = prendreLeTourDeLArchive();
    expect(ensuite).not.toBeNull();
    ensuite!();
  });
});
