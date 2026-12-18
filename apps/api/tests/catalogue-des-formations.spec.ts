import { describe, expect, it } from 'vitest';
import {
  CATALOGUE_DES_FORMATIONS,
  FORMATIONS_DU_CATALOGUE,
  formationDuCatalogue,
  intituleComparable,
  LONGUEURS_DE_LA_FICHE,
} from '@teranga/contracts';

describe('le catalogue des formations (ADR-0385, ADR-0421)', () => {
  it('est la liste de la DCH : 124 formations en 19 thèmes, transversales et des métiers', () => {
    expect(FORMATIONS_DU_CATALOGUE).toHaveLength(124);
    expect(CATALOGUE_DES_FORMATIONS).toHaveLength(19);
    expect(CATALOGUE_DES_FORMATIONS.every((t) => t.formations.length > 0)).toBe(true);
    const familles = new Set(CATALOGUE_DES_FORMATIONS.map((t) => t.famille));
    expect([...familles].sort()).toEqual(['metier', 'transversale']);
    // Les thèmes dans l'ordre de la liste : les transversaux, puis les métiers.
    expect(CATALOGUE_DES_FORMATIONS.map((t) => [t.theme, t.formations.length])).toEqual([
      ['Communication et efficacité professionnelle', 14],
      ['Langues', 3],
      ['Management et leadership', 4],
      ['Gestion de projet', 2],
      ['Bureautique et outils numériques', 8],
      ['Informatique et systèmes d’information', 7],
      ['Finance, comptabilité et fiscalité', 9],
      ['Audit, contrôle interne et risques', 6],
      ['Droit et affaires juridiques', 10],
      ['Achats, marchés publics et logistique', 6],
      ['Ressources humaines', 5],
      ['Qualité, stratégie et performance', 7],
      ['Communication institutionnelle et marketing', 8],
      ['Promotion de l’investissement', 11],
      ['Création d’entreprise et guichet unique', 3],
      ['Accompagnement et facilitation de l’investissement', 8],
      ['Zones économiques spéciales et parcs industriels', 9],
      ['Grands travaux et infrastructures', 2],
      ['Sauvegardes environnementales et sociales', 2],
    ]);
    for (const intitule of [
      'Prise de parole en public',
      'Anglais professionnel',
      'Management',
      'Gestion de projet',
      'Excel',
      'Les fondamentaux de l’intelligence artificielle',
      'Promotion de l’investissement direct étranger',
      'Formalités de création d’entreprise',
      'Gestion et exploitation d’une ZES',
      'Suivi et contrôle des travaux',
      'Normes environnementales et sociales des bailleurs',
    ]) {
      expect(formationDuCatalogue(intitule)?.intitule).toBe(intitule);
    }
    // Ce que la DCH a retiré n'y est plus, thème « Santé et sécurité au travail » compris.
    for (const intitule of [
      'Communication interpersonnelle',
      'Arabe professionnel',
      'Gestion de projet : les fondamentaux',
      'Excel : les bases',
      'Contrats de travaux FIDIC',
      'Secourisme et premiers secours',
    ]) {
      expect(formationDuCatalogue(intitule)).toBeNull();
    }
    expect(CATALOGUE_DES_FORMATIONS.map((t) => t.theme)).not.toContain(
      'Santé et sécurité au travail',
    );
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
