import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { classeurXlsx, lettreDeColonne, type Classeur } from '../src/common/classeur-xlsx';
import { lirePremiereFeuille } from '../src/common/xlsx';

/** Les parties d'une archive zip, lues par son répertoire central, en texte. */
function parties(buf: Buffer): Map<string, string> {
  const fin = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const nombre = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  const lues = new Map<string, string>();
  for (let i = 0; i < nombre; i++) {
    const methode = buf.readUInt16LE(p + 10);
    const taille = buf.readUInt32LE(p + 20);
    const longueurNom = buf.readUInt16LE(p + 28);
    const suite = longueurNom + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const locale = buf.readUInt32LE(p + 42);
    const nom = buf.toString('utf8', p + 46, p + 46 + longueurNom);
    const debut = locale + 30 + buf.readUInt16LE(locale + 26) + buf.readUInt16LE(locale + 28);
    const brut = buf.subarray(debut, debut + taille);
    lues.set(nom, (methode === 8 ? inflateRawSync(brut) : brut).toString('utf8'));
    p += 46 + suite;
  }
  return lues;
}

const CLASSEUR: Classeur = {
  titre: 'Synthèse des évaluations 2026',
  auteur: 'Direction du Capital Humain',
  feuilles: [
    {
      nom: 'Synthèse',
      colonnesFigees: 2,
      colonnes: [
        { titre: 'Direction', largeur: 12 },
        { titre: 'Évalué', largeur: 26 },
        { titre: 'Objectifs (sur 4)', largeur: 13, format: 'note' },
        { titre: 'Compréhension du poste', largeur: 38 },
      ],
      lignes: [
        ['DCH', 'Awa DIOP & « Cie » <test>', 3.25, 'Connaît parfaitement le poste de travail.'],
        ['DSI', 'Moussa SARR', { texte: 'Aucun objectif', discret: true }, null],
      ],
    },
    {
      nom: 'Management',
      colonnes: [
        { titre: 'Manager', largeur: 26 },
        { titre: 'Moyenne', largeur: 12, format: 'pourCent' },
        { titre: 'Réponses', largeur: 11, format: 'entier' },
      ],
      lignes: [['Ibou NDIAYE', 0.756, 12]],
    },
  ],
};

describe('l’écriture d’un classeur .xlsx (ADR-0386)', () => {
  it('se relit : textes échappés, nombres, cases vides, texte discret', () => {
    const feuille = lirePremiereFeuille(classeurXlsx(CLASSEUR));
    expect(feuille.nom).toBe('Synthèse');
    expect(feuille.lignes).toEqual([
      ['Direction', 'Évalué', 'Objectifs (sur 4)', 'Compréhension du poste'],
      ['DCH', 'Awa DIOP & « Cie » <test>', 3.25, 'Connaît parfaitement le poste de travail.'],
      ['DSI', 'Moussa SARR', 'Aucun objectif', null],
    ]);
  });

  it('porte ses parties, ses onglets, l’en-tête figé et filtrable, l’impression en paysage', () => {
    const p = parties(classeurXlsx(CLASSEUR, new Date('2026-12-16T10:00:00Z')));
    expect([...p.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/core.xml',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
      'xl/styles.xml',
      'xl/sharedStrings.xml',
    ]);
    const classeur = p.get('xl/workbook.xml')!;
    expect([...classeur.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])).toEqual([
      'Synthèse',
      'Management',
    ]);
    expect(classeur).toContain(
      `<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Synthèse'!$A$1:$D$3</definedName>`,
    );
    expect(classeur).toContain(
      `<definedName name="_xlnm.Print_Titles" localSheetId="1">'Management'!$1:$1</definedName>`,
    );
    const synthese = p.get('xl/worksheets/sheet1.xml')!;
    // Les deux premières colonnes et l'en-tête restent à l'écran.
    expect(synthese).toContain(
      '<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>',
    );
    expect(synthese).toContain('<autoFilter ref="A1:D3"/>');
    expect(synthese).toContain('orientation="landscape" fitToWidth="1" fitToHeight="0"');
    // L'ordre du schéma : la feuille d'abord, ses données, puis le filtre et l'impression.
    const ordre = [
      '<sheetPr>',
      '<dimension',
      '<sheetViews>',
      '<cols>',
      '<sheetData>',
      '<autoFilter',
      '<pageMargins',
      '<pageSetup',
      '<headerFooter>',
    ];
    const places = ordre.map((balise) => synthese.indexOf(balise));
    expect(places.every((n) => n >= 0)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
    // Le texte échappé ; une chaîne écrite deux fois ne se partage qu'une fois.
    const chaines = p.get('xl/sharedStrings.xml')!;
    expect(chaines).toContain('Awa DIOP &amp; « Cie » &lt;test&gt;');
    expect(p.get('docProps/core.xml')).toContain(
      '<dcterms:created xsi:type="dcterms:W3CDTF">2026-12-16T10:00:00Z</dcterms:created>',
    );
  });

  it('règle chaque colonne sur son texte le plus long, sans dépasser sa largeur', () => {
    const p = parties(
      classeurXlsx({
        ...CLASSEUR,
        feuilles: [
          {
            nom: 'Largeurs',
            colonnes: [
              { titre: 'Direction', largeur: 30 },
              { titre: 'Bénéficiaires', largeur: 44 },
              { titre: 'Bilan', largeur: 20 },
              { titre: 'Objectifs (sur\u00a04)', largeur: 30, format: 'note' },
            ],
            lignes: [['DCH', 'Awa DIOP (DCH)\nMoussa SARR (DSI)', 'x'.repeat(80), 3.25]],
          },
        ],
      }),
    );
    const feuille = p.get('xl/worksheets/sheet1.xml')!;
    const largeurs = [...feuille.matchAll(/<col min="\d+" max="\d+" width="(\d+)"/g)].map((m) =>
      Number(m[1]),
    );
    // « DCH » est court : le titre fait la largeur, son plus long mot entier
    // à côté du bouton du filtre. Les bénéficiaires, un par ligne : la plus
    // longue des lignes, pas leur suite. Le bilan, trop long : la largeur
    // donnée, et le texte se replie. La note, « 3.25 » : son titre encore.
    expect(largeurs).toEqual([12, 19, 20, 12]);
    // L'en-tête sur deux lignes : « Objectifs » puis « (sur 4) », insécable.
    expect(feuille).toContain('<row r="1" ht="34" customHeight="1">');
  });

  it('écrit les notes au centième et les pour cent au dixième', () => {
    const p = parties(classeurXlsx(CLASSEUR));
    const styles = p.get('xl/styles.xml')!;
    expect(styles).toContain('<numFmt numFmtId="164" formatCode="0.0%"/>');
    const formats = [...styles.split('<cellXfs')[1]!.matchAll(/<xf numFmtId="(\d+)"/g)].map((m) =>
      Number(m[1]),
    );
    const styleDe = (xml: string, ref: string) =>
      Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(xml)?.[1]);
    // La note de la ligne 2 : « 0.00 » ; la moyenne en pour cent : « 0.0% ».
    expect(formats[styleDe(p.get('xl/worksheets/sheet1.xml')!, 'C2')]).toBe(2);
    expect(formats[styleDe(p.get('xl/worksheets/sheet2.xml')!, 'B2')]).toBe(164);
    expect(formats[styleDe(p.get('xl/worksheets/sheet2.xml')!, 'C2')]).toBe(1);
  });

  it('refuse un onglet sans nom possible, et nomme les colonnes comme Excel', () => {
    const avec = (nom: string): Classeur => ({
      ...CLASSEUR,
      feuilles: [{ ...CLASSEUR.feuilles[0]!, nom }],
    });
    expect(() => classeurXlsx(avec('Notes/2026'))).toThrow();
    expect(() => classeurXlsx(avec('x'.repeat(32)))).toThrow();
    expect(() => classeurXlsx({ ...CLASSEUR, feuilles: [] })).toThrow();
    expect([0, 25, 26, 51, 701, 702].map(lettreDeColonne)).toEqual([
      'A',
      'Z',
      'AA',
      'AZ',
      'ZZ',
      'AAA',
    ]);
  });
});
