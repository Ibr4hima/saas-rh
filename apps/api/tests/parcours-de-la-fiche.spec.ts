/**
 * La fiche de suivi de la DCH (ADR-0347) : où en est l'évaluation d'un
 * agent, dans les mots de la DCH, depuis quand, qui la fiche attend, et le
 * parcours. Transmise pour signature, la fiche attend la validation de
 * l'agent et celle de la partie réservée par le N+1, dans l'ordre que
 * chacun veut ; validée des deux, elle part au N+2 quand le N+1 l'a choisi,
 * sinon à la DCH (ADR-0417).
 */
import { describe, expect, it } from 'vitest';
import { parcoursDeLaFiche, STATUTS_DE_LA_FICHE, type FaitsDuParcours } from '@teranga/contracts';

const RIEN: FaitsDuParcours = {
  autoTransmiseLe: null,
  evaluationCommencee: false,
  evaluationTransmiseLe: null,
  valideeLe: null,
  reserveeValideeLe: null,
  n2ApresSignature: false,
  envoyeeAuN2Le: null,
  commentairesDuN2Le: null,
  repriseAuN2Le: null,
  transmiseALaDCHLe: null,
  objectifsCorrigesLe: null,
  avantLaCorrection: null,
};
/** L'évaluation transmise le 5 décembre à l'agent, pour signature. */
const EN_SIGNATURE: FaitsDuParcours = {
  ...RIEN,
  autoTransmiseLe: '2026-11-20',
  evaluationCommencee: true,
  evaluationTransmiseLe: '2026-12-05',
};
/** La même, que le N+1 enverra au N+2 une fois validée des deux. */
const PROMISE_AU_N2: FaitsDuParcours = { ...EN_SIGNATURE, n2ApresSignature: true };
/** Validée de l'agent et du N+1, arrivée chez le N+2 le 9 décembre. */
const CHEZ_LE_N2: FaitsDuParcours = {
  ...PROMISE_AU_N2,
  valideeLe: '2026-12-07',
  reserveeValideeLe: '2026-12-09',
  envoyeeAuN2Le: '2026-12-09',
};

const lu = (f: Partial<FaitsDuParcours>) => parcoursDeLaFiche({ ...RIEN, ...f });
const etats = (f: Partial<FaitsDuParcours>) => lu(f).etapes.map((e) => [e.cle, e.etat]);

describe('la fiche de suivi de la DCH (ADR-0347, ADR-0417)', () => {
  it('dit chaque statut dans les mots de la DCH', () => {
    expect(STATUTS_DE_LA_FICHE).toEqual({
      auto_en_cours: 'Auto-évaluation en cours',
      chez_le_n1: 'Chez le N+1 pour évaluation',
      evaluation_en_cours: 'Évaluation en cours',
      validation_par_l_agent_et_le_n1: 'En attente de l’agent et du N+1 pour validation',
      validation_par_l_agent: 'En attente de l’agent pour validation',
      validation_par_le_n1: 'En attente du N+1 pour validation',
      chez_le_n2: 'Chez le N+2 pour commentaires',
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

  it('transmise pour signature : l’agent et le N+1 attendus ensemble', () => {
    const p = lu(EN_SIGNATURE);
    expect([p.libelle, p.depuis, p.attend]).toEqual([
      'En attente de l’agent et du N+1 pour validation',
      '2026-12-05',
      ['agent', 'n1'],
    ]);
    expect(p.etapes[1]!.faits).toEqual([
      { texte: 'Transmise à l’agent pour signature', le: '2026-12-05' },
    ]);
    expect(p.etapes[2]).toEqual({
      cle: 'validation',
      titre: 'Validation par l’agent et le N+1',
      etat: 'en_cours',
      faits: [
        { texte: 'Validation de l’agent', le: null },
        { texte: 'Validation de la partie réservée par le N+1', le: null },
      ],
    });
    // Sans envoi au N+2, pas d'étape du N+2.
    expect(p.etapes.map((e) => e.cle)).toEqual([
      'auto',
      'evaluation',
      'validation',
      'transmission',
    ]);
  });

  it('l’un des deux a validé : la validation n’attend plus que l’autre', () => {
    const parLAgent = lu({ ...EN_SIGNATURE, valideeLe: '2026-12-07' });
    expect([parLAgent.libelle, parLAgent.depuis, parLAgent.attend]).toEqual([
      'En attente du N+1 pour validation',
      '2026-12-07',
      ['n1'],
    ]);
    expect(parLAgent.etapes[2]!.faits).toEqual([
      { texte: 'Validée par l’agent', le: '2026-12-07' },
      { texte: 'Validation de la partie réservée par le N+1', le: null },
    ]);

    const parLeN1 = lu({ ...EN_SIGNATURE, reserveeValideeLe: '2026-12-06' });
    expect([parLeN1.libelle, parLeN1.depuis, parLeN1.attend]).toEqual([
      'En attente de l’agent pour validation',
      '2026-12-05',
      ['agent'],
    ]);
    expect(parLeN1.etapes[2]!.faits).toEqual([
      { texte: 'Validation de l’agent', le: null },
      { texte: 'Partie réservée validée par le N+1', le: '2026-12-06' },
    ]);
  });

  it('promise au N+2 : son étape attend la fiche validée, puis l’attend, lui', () => {
    expect(etats(PROMISE_AU_N2)).toEqual([
      ['auto', 'faite'],
      ['evaluation', 'faite'],
      ['validation', 'en_cours'],
      ['n2', 'a_venir'],
      ['transmission', 'a_venir'],
    ]);
    expect(lu(PROMISE_AU_N2).etapes[3]).toEqual({
      cle: 'n2',
      titre: 'Commentaires du N+2',
      etat: 'a_venir',
      faits: [],
    });

    const p = lu(CHEZ_LE_N2);
    expect([p.statut, p.libelle, p.depuis, p.attend]).toEqual([
      'chez_le_n2',
      'Chez le N+2 pour commentaires',
      '2026-12-09',
      ['n2'],
    ]);
    expect(etats(CHEZ_LE_N2)).toEqual([
      ['auto', 'faite'],
      ['evaluation', 'faite'],
      ['validation', 'faite'],
      ['n2', 'en_cours'],
      ['transmission', 'a_venir'],
    ]);
    expect(p.etapes[3]!.faits).toEqual([
      { texte: 'Reçue par le N+2', le: '2026-12-09' },
      { texte: 'Commentaires du N+2', le: null },
    ]);
  });

  it('transmise par le N+2 : toutes les étapes faites, plus personne d’attendu', () => {
    const p = lu({
      ...CHEZ_LE_N2,
      commentairesDuN2Le: '2026-12-12',
      transmiseALaDCHLe: '2026-12-12',
    });
    expect([p.statut, p.libelle, p.depuis, p.attend]).toEqual([
      'transmise',
      'Transmis à la DCH',
      '2026-12-12',
      [],
    ]);
    expect(p.etapes.every((e) => e.etat === 'faite')).toBe(true);
    expect(p.etapes[3]!.faits).toEqual([
      { texte: 'Reçue par le N+2', le: '2026-12-09' },
      { texte: 'Transmise par le N+2', le: '2026-12-12' },
    ]);
    expect(p.etapes[4]!.faits).toEqual([{ texte: 'Transmise à la DCH', le: '2026-12-12' }]);
  });

  it('reprise au N+2 par le N+1, avant ou après son arrivée : le N+2 n’est plus attendu', () => {
    const avant = lu({ ...PROMISE_AU_N2, repriseAuN2Le: '2026-12-06' });
    expect(avant.libelle).toBe('En attente de l’agent et du N+1 pour validation');
    expect(avant.etapes[3]).toMatchObject({
      cle: 'n2',
      etat: 'faite',
      faits: [{ texte: 'Reprise au N+2 par le N+1', le: '2026-12-06' }],
    });
    const apres = lu({
      ...CHEZ_LE_N2,
      repriseAuN2Le: '2026-12-10',
      transmiseALaDCHLe: '2026-12-10',
    });
    expect(apres.libelle).toBe('Transmis à la DCH');
    expect(apres.etapes[3]!.faits).toEqual([
      { texte: 'Reçue par le N+2', le: '2026-12-09' },
      { texte: 'Reprise au N+2 par le N+1', le: '2026-12-10' },
    ]);
  });

  it('sans envoi au N+2, validée des deux, elle est à la DCH', () => {
    const p = lu({
      ...EN_SIGNATURE,
      valideeLe: '2026-12-07',
      reserveeValideeLe: '2026-12-08',
      transmiseALaDCHLe: '2026-12-08',
    });
    expect([p.statut, p.depuis]).toEqual(['transmise', '2026-12-08']);
    expect(p.etapes.map((e) => e.cle)).toEqual([
      'auto',
      'evaluation',
      'validation',
      'transmission',
    ]);
  });

  it('partie à la DCH avant l’ADR-0417 : sans validation de la partie réservée, rien d’attendu', () => {
    const p = lu({
      ...EN_SIGNATURE,
      valideeLe: '2026-12-07',
      transmiseALaDCHLe: '2026-12-08',
    });
    expect(p.etapes[2]).toMatchObject({
      etat: 'faite',
      faits: [{ texte: 'Validée par l’agent', le: '2026-12-07' }],
    });
  });

  it('rendue par une correction des objectifs, la fiche refait son parcours, l’historique gardé (ADR-0441)', () => {
    // Transmise à la DCH le 10 décembre, rendue à l'agent le 12.
    const rendue: Partial<FaitsDuParcours> = {
      evaluationCommencee: true,
      n2ApresSignature: true,
      objectifsCorrigesLe: '2026-12-12',
      avantLaCorrection: {
        autoTransmiseLe: '2026-11-20',
        evaluationTransmiseLe: '2026-12-05',
        valideeLe: '2026-12-07',
        commentairesDuN2Le: '2026-12-10',
        transmiseALaDCHLe: '2026-12-10',
      },
    };
    const p = lu(rendue);
    expect([p.statut, p.attend]).toEqual(['auto_en_cours', ['agent']]);
    expect(p.etapes.map((e) => [e.cle, e.etat, e.faits.map((f) => f.texte)])).toEqual([
      ['auto', 'en_cours', ['Transmise au N+1 avant la correction', 'Objectifs corrigés']],
      ['evaluation', 'a_venir', ['Transmise à l’agent avant la correction']],
      ['validation', 'a_venir', ['Validée par l’agent avant la correction']],
      ['n2', 'a_venir', ['Transmise par le N+2 avant la correction']],
      ['transmission', 'a_venir', ['Transmise à la DCH avant la correction']],
    ]);
    // Revenue chez le N+1 : les jours d'avant, puis ceux d'après.
    const revenue = lu({ ...rendue, autoTransmiseLe: '2026-12-13' });
    expect([revenue.statut, revenue.depuis]).toEqual(['evaluation_en_cours', null]);
    expect(revenue.etapes[0]!.faits).toEqual([
      { texte: 'Transmise au N+1 avant la correction', le: '2026-11-20' },
      { texte: 'Objectifs corrigés', le: '2026-12-12' },
      { texte: 'Transmise au N+1', le: '2026-12-13' },
    ]);
  });

  it('un objectif retiré après la transmission : la correction se lit à son jour (ADR-0441)', () => {
    const p = lu({ ...EN_SIGNATURE, objectifsCorrigesLe: '2026-12-06' });
    expect(p.statut).toBe('validation_par_l_agent_et_le_n1');
    expect(p.etapes[0]!.faits).toEqual([
      { texte: 'Transmise au N+1', le: '2026-11-20' },
      { texte: 'Objectifs corrigés', le: '2026-12-06' },
    ]);
  });
});
