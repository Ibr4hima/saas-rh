/**
 * Le lecteur de classeurs face aux fichiers piégés (ADR-0391).
 *
 * Chaque cas vient de l'audit de production : une balise jamais fermée qui
 * gelait l'API pendant des secondes (des heures pour un kilooctet de plus),
 * une chaîne partagée citée des milliers de fois qui épuisait la mémoire, une
 * feuille masquée lue à la place de celle qu'Excel montre, un classeur abîmé
 * qui finissait en erreur 500. Les fichiers se fabriquent ici, octet par
 * octet : on choisit ce qu'on éprouve.
 */
import { describe, expect, it } from 'vitest';
import { lirePremiereFeuille, XlsxIllisible } from '../src/common/xlsx';
import {
  importerLesObjectifsDans,
  lireLeClasseurDesObjectifs,
  MAX_LIGNES_D_OBJECTIFS,
} from '../src/modules/campagne/import-des-objectifs';
import { classeur, fabriquerXlsx, RELS, STYLES, WORKBOOK } from './fabrique-xlsx';

const enLigne = (ref: string, texte: string) =>
  `<c r="${ref}" t="inlineStr"><is><t>${texte}</t></is></c>`;

/** Le temps d'une lecture, et ce qu'elle lève. */
function chronometre(buf: Buffer): { ms: number; erreur: unknown } {
  const debut = performance.now();
  let erreur: unknown = null;
  try {
    lirePremiereFeuille(buf);
  } catch (e) {
    erreur = e;
  }
  return { ms: performance.now() - debut, erreur };
}

const FEUILLE_SIMPLE = '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData>';

describe('le lecteur de classeurs face aux fichiers piégés (ADR-0391)', () => {
  it('une balise jamais fermée est refusée aussitôt, sans relire le fichier', () => {
    const pieges = [
      // L'ancienne lecture mettait 7 s pour 400 de ces balises, et le temps
      // croissait comme le cube de leur nombre.
      fabriquerXlsx({
        'xl/workbook.xml': '<workbook><sheets>' + '<sheet name="a" '.repeat(4000),
        'xl/_rels/workbook.xml.rels': RELS,
        'xl/worksheets/sheet1.xml': '<worksheet><sheetData/></worksheet>',
      }),
      classeur(FEUILLE_SIMPLE, { 'xl/sharedStrings.xml': '<sst>' + '<si>'.repeat(40_000) }),
      classeur('<sheetData>' + '<row>'.repeat(40_000)),
      classeur(FEUILLE_SIMPLE, {
        'xl/styles.xml': '<styleSheet><numFmt ' + 'numFmtId="1" '.repeat(40_000),
      }),
      classeur('<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>ouvert'.repeat(5000)),
    ];
    for (const buf of pieges) {
      const { ms, erreur } = chronometre(buf);
      expect(erreur).toBeInstanceOf(XlsxIllisible);
      expect(ms).toBeLessThan(1500);
    }
  });

  it('une chaîne partagée citée des milliers de fois est refusée avant d’épuiser la mémoire', () => {
    const longue = 'ab  '.repeat(8000);
    let lignes = '';
    for (let r = 1; r <= 6; r++) {
      lignes += `<row r="${r}">${'<c t="s"><v>0</v></c>'.repeat(100)}</row>`;
    }
    const buf = classeur(`<sheetData>${lignes}</sheetData>`, {
      'xl/sharedStrings.xml': `<sst><si><t>${longue}</t></si></sst>`,
    });
    expect(buf.length).toBeLessThan(100_000);
    const { ms, erreur } = chronometre(buf);
    expect(erreur).toBeInstanceOf(XlsxIllisible);
    expect((erreur as Error).message).toMatch(/trop volumineux une fois lu/);
    expect(ms).toBeLessThan(1500);
  });

  it('une cellule plus longue qu’Excel ne l’accepte est refusée', () => {
    const trop = 'x'.repeat(32_768);
    expect(() =>
      lirePremiereFeuille(
        classeur(`<sheetData><row r="1">${enLigne('A1', trop)}</row></sheetData>`),
      ),
    ).toThrow(/32 767/);
    expect(() =>
      lirePremiereFeuille(
        classeur(FEUILLE_SIMPLE, { 'xl/sharedStrings.xml': `<sst><si><t>${trop}</t></si></sst>` }),
      ),
    ).toThrow(/32 767/);
    // À la limite, la cellule passe.
    const juste = lirePremiereFeuille(
      classeur(`<sheetData><row r="1">${enLigne('A1', 'y'.repeat(32_767))}</row></sheetData>`),
    );
    expect((juste.lignes[0]![0] as string).length).toBe(32_767);
  });

  it('ce qu’Excel montre est ce qui se lit : la feuille masquée, le commentaire, la phonétique', () => {
    const feuille = (texte: string) =>
      `<worksheet><sheetData><row r="1">${enLigne('A1', 'Matricule')}${enLigne('B1', 'Objectif 1')}</row>` +
      `<row r="2">${enLigne('A2', 'M-1')}${enLigne('B2', texte)}</row></sheetData></worksheet>`;
    for (const etat of ['veryHidden', 'hidden']) {
      const f = lirePremiereFeuille(
        fabriquerXlsx({
          'xl/workbook.xml':
            '<workbook xmlns:r="r"><sheets>' +
            `<sheet name="Cachée" sheetId="1" state="${etat}" r:id="rId1"/>` +
            '<sheet name="Objectifs" sheetId="2" r:id="rId2"/></sheets></workbook>',
          'xl/_rels/workbook.xml.rels':
            '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>' +
            '<Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
          'xl/worksheets/sheet1.xml': feuille('Ce que personne ne voit'),
          'xl/worksheets/sheet2.xml': feuille('Ce que la DCH a relu'),
        }),
      );
      expect(f.nom).toBe('Objectifs');
      expect(f.lignes[1]).toEqual(['M-1', 'Ce que la DCH a relu']);
    }

    const g = lirePremiereFeuille(
      classeur(
        `<sheetData><row r="1">${enLigne('A1', 'M-1')}<!-- ${enLigne('B1', 'glissé en commentaire')} --></row>` +
          `<row r="2"><c r="A2" t="s"><v>0</v></c></row></sheetData>`,
        {
          'xl/sharedStrings.xml':
            '<sst><si><r><t>Visi</t></r><r><t>ble</t></r><rPh sb="0" eb="1"><t> caché</t></rPh></si></sst>',
        },
      ),
    );
    expect(g.lignes[0]).toEqual(['M-1']);
    expect(g.lignes[1]).toEqual(['Visible']);
  });

  it('un classeur abîmé se dit illisible, jamais par une erreur 500', () => {
    const sain = classeur(FEUILLE_SIMPLE, {
      'xl/sharedStrings.xml': '<sst><si><t>a</t></si></sst>',
    });
    expect(lirePremiereFeuille(sain).lignes).toEqual([['a']]);

    const horsDuFichier = Buffer.from(sain);
    horsDuFichier.writeUInt32LE(0x7fffffff, horsDuFichier.length - 22 + 16);
    const entreeHorsDuFichier = Buffer.from(sain);
    // Le premier en-tête local annoncé loin après la fin du fichier.
    const central = entreeHorsDuFichier.readUInt32LE(entreeHorsDuFichier.length - 22 + 16);
    entreeHorsDuFichier.writeUInt32LE(0x7ffffff0, central + 42);
    const tronque = sain.subarray(0, Math.floor(sain.length / 2));
    const avecDoctype = classeur(`<!DOCTYPE x [<!ENTITY a "aaaa">]>${FEUILLE_SIMPLE}`);

    for (const buf of [horsDuFichier, entreeHorsDuFichier, tronque, avecDoctype]) {
      expect(() => lirePremiereFeuille(buf)).toThrow(XlsxIllisible);
    }
  });

  it('une date impossible reste ce que le fichier porte', () => {
    const f = lirePremiereFeuille(
      classeur(
        '<sheetData><row r="1"><c r="A1" s="1"><v>99999999999</v></c><c r="B1" t="d"><v>zzz</v></c>' +
          '<c r="C1" t="d"><v>2026-03-01</v></c><c r="D1" s="2"><v>46082</v></c></row></sheetData>',
      ),
    );
    const [geant, illisible, iso, serie] = f.lignes[0]!;
    expect(geant).toBe(99_999_999_999);
    expect(illisible).toBe('zzz');
    expect((iso as Date).toISOString().slice(0, 10)).toBe('2026-03-01');
    expect((serie as Date).toISOString().slice(0, 10)).toBe('2026-03-01');
  });

  it('le caractère nul et les demi-caractères ne passent pas ; un numéro hors d’Unicode reste écrit', () => {
    const f = lirePremiereFeuille(
      classeur(
        '<sheetData><row r="1">' +
          enLigne('A1', 'a&#0;b&#xD800;c&#x1F600;d') +
          enLigne('B1', 'x\u0001y\u0008z') +
          enLigne('C1', 'au-delà &#x110000; et &#99999999;') +
          enLigne('D1', 'tab\tet\nligne') +
          '</row></sheetData>',
      ),
    );
    expect(f.lignes[0]).toEqual([
      'ab\uFFFDc\u{1F600}d',
      'xyz',
      'au-delà &#x110000; et &#99999999;',
      'tab\tet\nligne',
    ]);
  });

  it('les balises voisines ne se confondent pas ; l’ordre des attributs est libre ; une CDATA reste du texte', () => {
    const f = lirePremiereFeuille(
      classeur(
        '<sheetData><row r="1"><c s="0" t="inlineStr" r="B1"><is><t><![CDATA[a<b & c]]></t></is></c></row>' +
          '</sheetData><rowBreaks count="1" manualBreakCount="1"><brk id="1" max="16383" man="1"/></rowBreaks>',
      ),
    );
    expect(f.lignes).toEqual([[null, 'a<b & c']]);
  });

  it('les classeurs sains se lisent comme avant', () => {
    const f = lirePremiereFeuille(
      fabriquerXlsx({
        'xl/workbook.xml': WORKBOOK,
        'xl/_rels/workbook.xml.rels': RELS,
        'xl/styles.xml': STYLES,
        'xl/sharedStrings.xml':
          '<sst count="2"><si><t xml:space="preserve">Direction du </t></si><si><r><t>Capital</t></r><r><rPr><b/></rPr><t> Humain</t></r></si></sst>',
        'xl/worksheets/sheet1.xml':
          '<worksheet><sheetData><row r="2" spans="1:3"><c r="A2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c>' +
          '<c r="D2" t="b"><v>1</v></c><c r="E2" t="str"><v>Mari&#233;</v></c><c r="F2"><v>12.5</v></c></row></sheetData></worksheet>',
      }),
    );
    expect(f.nom).toBe('Employés');
    expect(f.lignes).toEqual([[], ['Direction du ', null, 'Capital Humain', true, 'Marié', 12.5]]);
  });
});

describe('le classeur des objectifs (ADR-0391)', () => {
  /** Une transaction sans agents : la lecture est éprouvée, pas le rapprochement. */
  const sansAgents = { execute: async () => ({ rows: [] }) } as never;
  const lieu = { tenantId: 't', annee: 2026 };

  it('illisible : 422, avant toute transaction', () => {
    const piege = classeur('<sheetData>' + '<row>'.repeat(10_000));
    let erreur: unknown = null;
    try {
      lireLeClasseurDesObjectifs(piege);
    } catch (e) {
      erreur = e;
    }
    expect(erreur).toMatchObject({ problem: { status: 422, code: 'import.illisible' } });
  });

  it('plus de 5 000 lignes : à découper, 422', async () => {
    let lignes = `<row r="1">${enLigne('A1', 'Matricule')}${enLigne('B1', 'Objectif 1')}</row>`;
    for (let r = 2; r <= MAX_LIGNES_D_OBJECTIFS + 2; r++) {
      lignes += `<row r="${r}">${enLigne(`A${r}`, `M-${r}`)}${enLigne(`B${r}`, 'Un objectif')}</row>`;
    }
    const feuille = lireLeClasseurDesObjectifs(classeur(`<sheetData>${lignes}</sheetData>`));
    await expect(importerLesObjectifsDans(sansAgents, lieu, feuille, false)).rejects.toMatchObject({
      problem: { status: 422, code: 'campagne.objectifs_trop_de_lignes' },
    });
  });

  it('l’aperçu renvoie de quoi reconnaître la ligne, pas des cellules entières ; les objectifs, entiers', async () => {
    const nom = 'N'.repeat(5000);
    // Un objectif porte ce que porte une cellule (ADR-0435) : il revient entier.
    const objectif = 'o'.repeat(2000);
    const feuille = lireLeClasseurDesObjectifs(
      classeur(
        `<sheetData><row r="1">${enLigne('A1', 'Évalué')}${enLigne('B1', 'Objectif 1')}${enLigne('C1', 'Objectif 2')}</row>` +
          `<row r="2">${enLigne('A2', nom)}${enLigne('B2', objectif)}${enLigne('C2', 'Court \u{1F600}')}</row></sheetData>`,
      ),
    );
    const r = await importerLesObjectifsDans(sansAgents, lieu, feuille, false);
    const [ligne] = r.lignes;
    expect(ligne!.etat).toBe('introuvable');
    expect(ligne!.evalue).toBe(`${'N'.repeat(200)}…`);
    expect(ligne!.objectifs).toEqual([objectif, 'Court \u{1F600}']);
  });
});
