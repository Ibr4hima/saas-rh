import { describe, expect, it } from 'vitest';
import {
  CATALOGUE_DES_FORMATIONS,
  FORMATIONS_DU_CATALOGUE,
  formationDuCatalogue,
  intituleComparable,
  LONGUEURS_DE_LA_FICHE,
} from '@teranga/contracts';

describe('le catalogue des formations (ADR-0385)', () => {
  it('propose plus de deux cents formations, transversales et des métiers de l’investissement', () => {
    expect(FORMATIONS_DU_CATALOGUE.length).toBeGreaterThan(200);
    expect(CATALOGUE_DES_FORMATIONS.every((t) => t.formations.length > 0)).toBe(true);
    const familles = new Set(CATALOGUE_DES_FORMATIONS.map((t) => t.famille));
    expect([...familles].sort()).toEqual(['metier', 'transversale']);
    for (const intitule of [
      'Prise de parole en public',
      'Anglais professionnel',
      'Gestion de projet : les fondamentaux',
      'Promotion de l’investissement direct étranger',
      'Formalités de création d’entreprise',
      'Gestion et exploitation d’une zone économique spéciale',
      'Contrats de travaux FIDIC',
    ]) {
      expect(formationDuCatalogue(intitule)?.intitule).toBe(intitule);
    }
  });

  it('chaque intitulé ne s’écrit qu’une fois, sans blanc en trop, et tient dans la fiche', () => {
    const cles = FORMATIONS_DU_CATALOGUE.map((f) => intituleComparable(f.intitule));
    expect(new Set(cles).size).toBe(cles.length);
    for (const f of FORMATIONS_DU_CATALOGUE) {
      expect(f.intitule).toBe(f.intitule.trim().replace(/\s+/g, ' '));
      expect(f.intitule.length).toBeLessThanOrEqual(LONGUEURS_DE_LA_FICHE.ligne);
      // Ni tiret long ni tiret moyen : la charte des textes.
      expect(f.intitule).not.toMatch(/[\u2013\u2014]/);
    }
    const themes = CATALOGUE_DES_FORMATIONS.map((t) => t.theme);
    expect(new Set(themes).size).toBe(themes.length);
  });

  it('se retrouve sans casse ni accents, et ignore ce qu’il ne connaît pas', () => {
    expect(formationDuCatalogue('  prise de PAROLE en public ')?.theme).toBe(
      'Communication et efficacité professionnelle',
    );
    expect(formationDuCatalogue("Promotion de l'investissement direct etranger")?.famille).toBe(
      'metier',
    );
    expect(formationDuCatalogue('Formation maison')).toBeNull();
  });
});
