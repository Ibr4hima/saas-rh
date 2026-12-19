/**
 * Les réponses en une phrase au moins (ADR-0320) tiennent en quatre lignes
 * au plus (ADR-0402) : 350 caractères, à l'écriture seulement. L'écran ne
 * l'affiche pas ; l'API refuse au-delà. La lecture garde la limite des
 * textes : une réponse écrite avant la règle se relit toujours.
 */
import { describe, expect, it } from 'vitest';
import {
  autoEvaluationSchema,
  autoEvaluationVide,
  ecritureDeLAutoSchema,
  ecritureDeLEvaluationSchema,
  evaluationDuN1Vide,
  LONGUEURS_DE_LA_FICHE,
  partieReserveeEcriteSchema,
  partieReserveeSchema,
  transmissionDeLAutoSchema,
} from '@teranga/contracts';

const OBJECTIF = '0193a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6b';
const juste = 'a'.repeat(LONGUEURS_DE_LA_FICHE.phrase);
const deTrop = 'a'.repeat(LONGUEURS_DE_LA_FICHE.phrase + 1);
const reservee = (observations: string) => ({ comprehension: null, tenue: null, observations });

describe('la longueur d’une réponse en une phrase (ADR-0402)', () => {
  it('vaut quatre lignes de son champ : 350 caractères', () => {
    expect(LONGUEURS_DE_LA_FICHE.phrase).toBe(350);
  });

  it('borne le vécu de l’année et l’avenir professionnel de l’agent', () => {
    for (const cle of ['vecu', 'avenir'] as const) {
      const auto = (texte: string) => ({ auto: { ...autoEvaluationVide(), [cle]: texte } });
      expect(ecritureDeLAutoSchema.safeParse(auto(juste)).success, cle).toBe(true);
      expect(ecritureDeLAutoSchema.safeParse(auto(deTrop)).success, cle).toBe(false);
      expect(transmissionDeLAutoSchema.safeParse(auto(deTrop)).success, cle).toBe(false);
    }
  });

  it('laisse aux autres réponses la limite des textes', () => {
    const auto = { ...autoEvaluationVide(), difficultes: 'a'.repeat(LONGUEURS_DE_LA_FICHE.texte) };
    expect(ecritureDeLAutoSchema.safeParse({ auto }).success).toBe(true);
  });

  it('borne le commentaire du N+1 sur chaque objectif, et le bilan général', () => {
    const ecriture = (commentaire: string, observations: string) => ({
      evaluation: {
        ...evaluationDuN1Vide(),
        objectifs: { [OBJECTIF]: { note: 3, commentaire } },
      },
      reservee: reservee(observations),
    });
    expect(ecritureDeLEvaluationSchema.safeParse(ecriture(juste, juste)).success).toBe(true);
    expect(ecritureDeLEvaluationSchema.safeParse(ecriture(deTrop, juste)).success).toBe(false);
    expect(ecritureDeLEvaluationSchema.safeParse(ecriture(juste, deTrop)).success).toBe(false);
    expect(partieReserveeEcriteSchema.safeParse(reservee(deTrop)).success).toBe(false);
  });

  it('ne s’applique pas à la lecture : une réponse plus longue, écrite avant, se relit', () => {
    const longue = 'a'.repeat(LONGUEURS_DE_LA_FICHE.texte);
    expect(autoEvaluationSchema.safeParse({ ...autoEvaluationVide(), vecu: longue }).success).toBe(
      true,
    );
    expect(partieReserveeSchema.safeParse(reservee(longue)).success).toBe(true);
  });
});
