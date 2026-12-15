/**
 * La fiche de suivi de la DCH (ADR-0347) : où en est l'évaluation d'un
 * agent, dans les mots de la DCH, depuis quand, qui la fiche attend, et le
 * parcours en quatre étapes. La validation se dit de l'agent et du N+2
 * ensemble, d'ordinaire ; de l'un des deux seulement quand l'autre a déjà
 * validé ou n'y prend pas part (sans N+2, ou sans envoi au N+2).
 */
import { describe, expect, it } from 'vitest';
import { parcoursDeLaFiche, STATUTS_DE_LA_FICHE, type FaitsDuParcours } from '@teranga/contracts';

const RIEN: FaitsDuParcours = {
  autoTransmiseLe: null,
  evaluationCommencee: false,
  evaluationTransmiseLe: null,
  envoyeeAuN2Le: null,
  valideeLe: null,
  commentairesDuN2Le: null,
  repriseAuN2Le: null,
  transmiseALaDCHLe: null,
};
/** L'évaluation transmise le 5 décembre, à l'agent et au N+2. */
const CHEZ_L_AGENT_ET_LE_N2: FaitsDuParcours = {
  ...RIEN,
  autoTransmiseLe: '2026-11-20',
  evaluationCommencee: true,
  evaluationTransmiseLe: '2026-12-05',
  envoyeeAuN2Le: '2026-12-05',
};

const lu = (f: Partial<FaitsDuParcours>, avecN2 = true) =>
  parcoursDeLaFiche({ ...RIEN, ...f }, { avecN2 });
const etats = (f: Partial<FaitsDuParcours>, avecN2 = true) =>
  lu(f, avecN2).etapes.map((e) => [e.cle, e.etat]);

describe('la fiche de suivi de la DCH (ADR-0347)', () => {
  it('dit chaque statut dans les mots de la DCH', () => {
    expect(STATUTS_DE_LA_FICHE).toEqual({
      auto_en_cours: 'Auto-évaluation en cours',
      chez_le_n1: 'Chez le N+1 pour évaluation',
      evaluation_en_cours: 'Évaluation en cours',
      validation_par_l_agent_et_le_n2: 'En attente de l’agent et du N+2 pour validation',
      validation_par_l_agent: 'En attente de l’agent pour validation',
      validation_par_le_n2: 'En attente du N+2 pour validation',
      transmission: 'En attente du N+1 pour transmission à la DCH',
      transmise: 'Transmis à la DCH',
    });
  });

  it('tant que l’agent n’a pas transmis : l’auto-évaluation en cours, brouillon ou reprise', () => {
    const p = lu({});
    expect([p.statut, p.libelle, p.depuis, p.attend]).toEqual([
      'auto_en_cours',
      'Auto-évaluation en cours',
      null,
      ['agent'],
    ]);
    expect(etats({})).toEqual([
      ['auto', 'en_cours'],
      ['evaluation', 'a_venir'],
      ['validation', 'a_venir'],
      ['transmission', 'a_venir'],
    ]);
    expect(p.etapes.every((e) => e.faits.length === 0)).toBe(true);
  });

  it('transmise, chez le N+1 tant que rien n’est écrit ; puis l’évaluation en cours', () => {
    const recue = lu({ autoTransmiseLe: '2026-11-20' });
    expect([recue.libelle, recue.depuis, recue.attend]).toEqual([
      'Chez le N+1 pour évaluation',
      '2026-11-20',
      ['n1'],
    ]);
    expect(recue.etapes[0]).toEqual({
      cle: 'auto',
      titre: 'Auto-évaluation',
      etat: 'faite',
      faits: [{ texte: 'Transmise au N+1', le: '2026-11-20' }],
    });
    expect(etats({ autoTransmiseLe: '2026-11-20' })[1]).toEqual(['evaluation', 'en_cours']);

    // Le N+1 ne date pas son premier mot : pas de « depuis ».
    const commencee = lu({ autoTransmiseLe: '2026-11-20', evaluationCommencee: true });
    expect([commencee.libelle, commencee.depuis, commencee.attend]).toEqual([
      'Évaluation en cours',
      null,
      ['n1'],
    ]);
  });

  it('transmise à l’agent et au N+2 : les deux attendus ensemble, d’ordinaire', () => {
    const p = lu(CHEZ_L_AGENT_ET_LE_N2);
    expect([p.libelle, p.depuis, p.attend]).toEqual([
      'En attente de l’agent et du N+2 pour validation',
      '2026-12-05',
      ['agent', 'n2'],
    ]);
    expect(p.etapes[1]!.faits).toEqual([
      { texte: 'Transmise à l’agent et au N+2', le: '2026-12-05' },
    ]);
    expect(p.etapes[2]).toEqual({
      cle: 'validation',
      titre: 'Validation par l’agent et le N+2',
      etat: 'en_cours',
      faits: [
        { texte: 'Validation de l’agent', le: null },
        { texte: 'Validation du N+2', le: null },
      ],
    });
  });

  it('l’un des deux a validé : la validation n’attend plus que l’autre', () => {
    const parLAgent = lu({ ...CHEZ_L_AGENT_ET_LE_N2, valideeLe: '2026-12-07' });
    // Le N+2 a la fiche depuis l'envoi.
    expect([parLAgent.libelle, parLAgent.depuis, parLAgent.attend]).toEqual([
      'En attente du N+2 pour validation',
      '2026-12-05',
      ['n2'],
    ]);
    expect(parLAgent.etapes[2]!.faits).toEqual([
      { texte: 'Validée par l’agent', le: '2026-12-07' },
      { texte: 'Validation du N+2', le: null },
    ]);

    const parLeN2 = lu({ ...CHEZ_L_AGENT_ET_LE_N2, commentairesDuN2Le: '2026-12-06' });
    expect([parLeN2.libelle, parLeN2.depuis, parLeN2.attend]).toEqual([
      'En attente de l’agent pour validation',
      '2026-12-05',
      ['agent'],
    ]);
    expect(parLeN2.etapes[2]!.faits).toEqual([
      { texte: 'Validation de l’agent', le: null },
      { texte: 'Validée par le N+2', le: '2026-12-06' },
    ]);
  });

  it('les deux ont validé : chez le N+1, depuis le dernier des deux', () => {
    const p = lu({
      ...CHEZ_L_AGENT_ET_LE_N2,
      valideeLe: '2026-12-07',
      commentairesDuN2Le: '2026-12-09',
    });
    expect([p.libelle, p.depuis, p.attend]).toEqual([
      'En attente du N+1 pour transmission à la DCH',
      '2026-12-09',
      ['n1'],
    ]);
    expect(p.etapes.map((e) => [e.cle, e.etat])).toEqual([
      ['auto', 'faite'],
      ['evaluation', 'faite'],
      ['validation', 'faite'],
      ['transmission', 'en_cours'],
    ]);
  });

  it('reprise au N+2 par le N+1 : le N+2 n’est plus attendu', () => {
    const agentEnAttente = lu({ ...CHEZ_L_AGENT_ET_LE_N2, repriseAuN2Le: '2026-12-08' });
    expect(agentEnAttente.libelle).toBe('En attente de l’agent pour validation');
    expect(agentEnAttente.etapes[2]!.faits).toEqual([
      { texte: 'Validation de l’agent', le: null },
      { texte: 'Reprise au N+2 par le N+1', le: '2026-12-08' },
    ]);
    const validee = lu({
      ...CHEZ_L_AGENT_ET_LE_N2,
      valideeLe: '2026-12-07',
      repriseAuN2Le: '2026-12-08',
    });
    expect([validee.libelle, validee.depuis]).toEqual([
      'En attente du N+1 pour transmission à la DCH',
      '2026-12-08',
    ]);
  });

  it('sans envoi au N+2, ou sans N+2 (les personnes qui dirigent une direction) : l’agent, sans N+2', () => {
    const sansN2 = { ...CHEZ_L_AGENT_ET_LE_N2, envoyeeAuN2Le: null };
    for (const avecN2 of [true, false]) {
      const p = lu(sansN2, avecN2);
      expect([p.libelle, p.attend]).toEqual(['En attente de l’agent pour validation', ['agent']]);
      expect(p.etapes[1]!.faits).toEqual([{ texte: 'Transmise à l’agent', le: '2026-12-05' }]);
      expect(p.etapes[2]!.titre).toBe('Validation par l’agent');
      expect(p.etapes[2]!.faits).toEqual([{ texte: 'Validation de l’agent', le: null }]);
      // Validée, la fiche revient au N+1 : le N+2 n'est pas attendu.
      expect(lu({ ...sansN2, valideeLe: '2026-12-07' }, avecN2).libelle).toBe(
        'En attente du N+1 pour transmission à la DCH',
      );
    }
    // Avant la transmission, la validation annoncée suit le N+2 qui recevrait la fiche.
    expect(lu({ autoTransmiseLe: '2026-11-20' }, true).etapes[2]!.titre).toBe(
      'Validation par l’agent et le N+2',
    );
    expect(lu({ autoTransmiseLe: '2026-11-20' }, false).etapes[2]!.titre).toBe(
      'Validation par l’agent',
    );
  });

  it('transmise à la DCH : toutes les étapes faites, plus personne d’attendu', () => {
    const p = lu({
      ...CHEZ_L_AGENT_ET_LE_N2,
      valideeLe: '2026-12-07',
      commentairesDuN2Le: '2026-12-09',
      transmiseALaDCHLe: '2026-12-12',
    });
    expect([p.statut, p.libelle, p.depuis, p.attend]).toEqual([
      'transmise',
      'Transmis à la DCH',
      '2026-12-12',
      [],
    ]);
    expect(p.etapes.every((e) => e.etat === 'faite')).toBe(true);
    expect(p.etapes[3]!.faits).toEqual([{ texte: 'Transmise à la DCH', le: '2026-12-12' }]);
  });
});
