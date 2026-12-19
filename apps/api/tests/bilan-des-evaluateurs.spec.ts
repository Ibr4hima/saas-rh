/**
 * Le bilan des évaluateurs (ADR-0379) : les fiches du suivi rangées sous leur
 * évaluateur, transmises à la DCH ou pas encore, et la part des fiches
 * transmises. Sans évaluateur, une fiche n'entre dans aucun bilan.
 */
import { describe, expect, it } from 'vitest';
import {
  bilanDesEvaluateurs,
  tauxDeCompletude,
  tauxEnPourCent,
  type EtapeDeLaFiche,
  type EvaluateurDuSuivi,
  type FicheSuivie,
} from '@teranga/contracts';

const evaluateur = (employeeId: string, nom: string, direction: string): EvaluateurDuSuivi => ({
  employeeId,
  prenom: 'Prénom',
  nom,
  poste: null,
  direction,
  directionNom: null,
});

const fiche = (nom: string, evaluateurId: string | null, etape: EtapeDeLaFiche): FicheSuivie => ({
  employeeId: `agent-${nom}`,
  prenom: 'Prénom',
  nom,
  matricule: nom,
  poste: null,
  direction: null,
  directionNom: null,
  n1: evaluateurId ? { prenom: 'Prénom', nom: evaluateurId, poste: null } : null,
  evaluateurId,
  n2: null,
  etape,
  parcours: {
    autoTransmiseLe: null,
    evaluationCommencee: false,
    evaluationTransmiseLe: null,
    valideeLe: null,
    reserveeValideeLe: null,
    n2ApresSignature: false,
    envoyeeAuN2Le: null,
    commentairesDuN2Le: null,
    repriseAuN2Le: null,
    transmiseALaDCHLe: etape === 'transmise' ? '2026-12-10' : null,
    objectifsCorrigesLe: null,
    avantLaCorrection: null,
  },
  transmiseLe: etape === 'transmise' ? '2026-12-10' : null,
  ouvrable: etape === 'transmise',
});

const EVALUATEURS = [evaluateur('a', 'ALPHA', 'DAF'), evaluateur('b', 'BRAVO', 'DCH')];

describe('le bilan des évaluateurs', () => {
  it('range les fiches sous leur évaluateur, transmises ou non, dans l’ordre du suivi', () => {
    const bilan = bilanDesEvaluateurs({
      evaluateurs: EVALUATEURS,
      fiches: [
        fiche('AW', 'b', 'transmise'),
        fiche('BA', 'a', 'chez_le_n1'),
        fiche('CI', 'a', 'transmise'),
        fiche('DO', 'b', 'chez_le_n2'),
        fiche('EL', 'a', 'auto_non_faite'),
        fiche('FA', 'b', 'transmise'),
      ],
    });
    expect(
      bilan.evaluateurs.map((b) => [
        b.evaluateur.nom,
        b.transmises.map((f) => f.nom),
        b.nonTransmises.map((f) => f.nom),
        b.taux,
      ]),
    ).toEqual([
      ['ALPHA', ['CI'], ['BA', 'EL'], 1 / 3],
      ['BRAVO', ['AW', 'FA'], ['DO'], 2 / 3],
    ]);
    expect(bilan.sansEvaluateur).toEqual([]);
  });

  it('seule la transmission à la DCH compte : une fiche en validation reste non évaluée', () => {
    const etapes: EtapeDeLaFiche[] = ['auto_non_faite', 'chez_le_n1', 'en_signature', 'chez_le_n2'];
    const bilan = bilanDesEvaluateurs({
      evaluateurs: EVALUATEURS.slice(0, 1),
      fiches: etapes.map((etape, i) => fiche(`F${i}`, 'a', etape)),
    });
    expect(bilan.evaluateurs[0]).toMatchObject({ taux: 0 });
    expect(bilan.evaluateurs[0]?.transmises).toEqual([]);
    expect(bilan.evaluateurs[0]?.nonTransmises).toHaveLength(4);
  });

  it('met de côté les fiches sans évaluateur, ou dont l’évaluateur manque au suivi', () => {
    const bilan = bilanDesEvaluateurs({
      evaluateurs: EVALUATEURS,
      fiches: [
        fiche('AW', null, 'auto_non_faite'),
        fiche('BA', 'a', 'transmise'),
        fiche('CI', 'z', 'chez_le_n1'),
      ],
    });
    expect(bilan.evaluateurs.map((b) => b.evaluateur.nom)).toEqual(['ALPHA']);
    expect(bilan.sansEvaluateur.map((f) => f.nom)).toEqual(['AW', 'CI']);
  });

  it('ne présente pas un évaluateur sans fiche', () => {
    expect(bilanDesEvaluateurs({ evaluateurs: EVALUATEURS, fiches: [] })).toEqual({
      evaluateurs: [],
      sansEvaluateur: [],
    });
  });

  it('le taux de complétude : la part des fiches transmises, 0 sans fiche', () => {
    expect(tauxDeCompletude(3, 4)).toBe(0.75);
    expect(tauxDeCompletude(4, 4)).toBe(1);
    expect(tauxDeCompletude(0, 0)).toBe(0);
  });

  it('le taux en pour cent : au dixième, sans zéro inutile, et un arrondi qui ne trompe pas', () => {
    const espace = '\u202f';
    expect(tauxEnPourCent(2, 3)).toBe(`66,7${espace}%`);
    expect(tauxEnPourCent(1, 2)).toBe(`50${espace}%`);
    expect(tauxEnPourCent(4, 4)).toBe(`100${espace}%`);
    expect(tauxEnPourCent(0, 4)).toBe(`0${espace}%`);
    expect(tauxEnPourCent(0, 0)).toBe(`0${espace}%`);
    // Une fiche manque encore : pas de 100 % ; une fiche est transmise : pas de 0 %.
    expect(tauxEnPourCent(2999, 3000)).toBe(`99,9${espace}%`);
    expect(tauxEnPourCent(1, 3000)).toBe(`0,1${espace}%`);
  });
});
