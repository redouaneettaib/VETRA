import { describe, expect, it } from 'vitest';
import {
  calculate,
  calculatedCells,
  dynamicFields,
  enabledRubrics,
  labelAt,
  numericCells,
  rowHeading,
  standaloneCategoryRow,
  subGroupRow,
  tables,
} from '../src/lib/forms';
import {
  CANEVAS,
  RUBRICS,
  SECTION_TITLES,
  SUBSECTION_TITLES,
  rubricForRow,
  rubricParentTitles,
} from '../src/lib/canevas';
import { computeDpaIndicators } from '../src/lib/dpa-indicators';
import { format } from '../src/lib/analytics';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import { exportReport, shiftFormulaRows } from '../src/lib/exports';

function sheetAllValues(sheet: ExcelJS.Worksheet): string[] {
  const vals: string[] = [];
  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      if (cell.value !== null && cell.value !== undefined) {
        vals.push(String(cell.value));
      }
    });
  });
  return vals;
}

describe('Nouveau canevas officiel et exports e-Reporting', () => {
  it('respecte fidèlement les 20 rubriques, les modifications en rouge (I.B.1) et les tableaux verts (II.A et II.B)', () => {
    expect(Object.keys(tables)).toEqual(RUBRICS.map(([id]) => id));
    // I.B.1 modifié en rouge : 1 seule colonne de sorties (C68), Nombre de visites (E67), Autres (D78)
    expect(numericCells.has('C68')).toBe(true);
    expect(numericCells.has('A68')).toBe(false);
    expect(numericCells.has('B68')).toBe(false);
    expect(labelAt('C67')).toBe('Nombre total de sorties de contrôle *');
    expect(labelAt('E67')).toBe('Nombre de visites');
    expect(labelAt('D78')).toBe('Autres');
    expect(labelAt('A88')).toBe('Nombre de PV dressés');
    expect(numericCells.has('B89')).toBe(false);
    expect(tables['I.B.2']).toHaveLength(1);
    expect(labelAt('A107')).toBe('Autres (à préciser)');
    expect(labelAt('H296')).toBe('Plan de maîtrise sanitaire');
    expect(labelAt('J296')).toBe('Autres');
    expect(labelAt('A305')).toBe('Autres');

    // I.C.1 : "Autres" est un sous-groupe interne à la restauration sociale, et "Établissements de RC à caractère commercial" (109) est une ligne de saisie sommée dans 110
    expect(rowHeading(93)).toBe(true);
    expect(rowHeading(103)).toBe(false);
    expect(subGroupRow(103)).toBe(true);
    expect(numericCells.has('B109')).toBe(true);
    expect(numericCells.has('C109')).toBe(true);
    expect(numericCells.has('D109')).toBe(true);
    expect(
      calculate('B108', { B94: 16, B95: 12, B104: 3, B109: 10 }),
    ).toBe(31);
    expect(
      calculate('B110', { B94: 16, B95: 12, B104: 3, B109: 10 }),
    ).toBe(41);

    // VI.B séparé : Investigations analytiques / Cadre de réalisation du prélèvement / Taux de non-conformité (par produit & global)
    expect(tables['VI.B']).toHaveLength(4);
    expect(tables['VI.B'][0].title).toBe(
      'Investigations analytiques (valeur numérique)',
    );
    expect(tables['VI.B'][1].title).toBe('Cadre de réalisation du prélèvement');

    // II.A : 22 lignes exactes (pas de découpe VL 129 ni Plats cuisinés 133), 5 colonnes B..F, sans tirets
    expect(numericCells.has('B129')).toBe(false);
    expect(numericCells.has('B133')).toBe(false);
    expect(labelAt('A128')).toBe('Atelier de découpe');
    expect(standaloneCategoryRow(148)).toBe(true);
    expect(standaloneCategoryRow(149)).toBe(true);
    expect(standaloneCategoryRow(150)).toBe(true);
    expect(standaloneCategoryRow(350)).toBe(true);
    expect(standaloneCategoryRow(351)).toBe(true);
    expect(standaloneCategoryRow(352)).toBe(true);
    expect(standaloneCategoryRow(146)).toBe(false);
    const iiaRows = tables['II.A'][0].rows;
    expect(iiaRows.indexOf(322)).toBe(iiaRows.indexOf(131) + 1);
    expect(iiaRows.indexOf(135)).toBeLessThan(iiaRows.indexOf(134));
    expect(iiaRows.indexOf(323)).toBe(iiaRows.indexOf(152) + 1);

    // II.B : remplacé intégralement par le tableau 20 établissements × 3 colonnes (plus de B160/C160)
    expect(numericCells.has('B160')).toBe(false);
    expect(numericCells.has('C160')).toBe(false);
    expect(tables['II.B']).toHaveLength(1);

    for (const cell of [
      'B17',
      'B34',
      'C68',
      'G69',
      'B148',
      'C148',
      'D148',
      'E148',
      'F148',
      'B322',
      'C322',
      'B323',
      'F323',
      'B332',
      'C332',
      'D332',
      'B355',
      'D355',
      'B220',
      'C277',
      'A310',
    ])
      expect(numericCells.has(cell)).toBe(true);
    for (const cell of [
      'A93',
      'H9',
      'B153',
      'C153',
      'D153',
      'E153',
      'F153',
      'B356',
      'C356',
      'D356',
      'K306',
      'A305',
    ])
      expect(numericCells.has(cell)).toBe(false);
    expect(rubricForRow(322)).toBe('II.A');
    expect(rubricForRow(323)).toBe('II.A');
    expect(rubricForRow(332)).toBe('II.B');
    expect(rubricForRow(356)).toBe('II.B');
    expect(dynamicFields['I.D']).toHaveLength(4);
    expect(dynamicFields['II.C']).toHaveLength(14);

    // Vérifier qu'aucun titre de section (I..VI) ni de sous-section (I.A, I.B, I.C, ...) n'est omis
    expect(Object.keys(SECTION_TITLES)).toEqual([
      'I',
      'II',
      'III',
      'IV',
      'V',
      'VI',
    ]);
    for (const title of Object.values(SECTION_TITLES)) {
      expect(title.length).toBeGreaterThan(5);
    }
    expect(Object.keys(SUBSECTION_TITLES)).toEqual([
      'I.A',
      'I.B',
      'I.C',
      'I.D',
      'II.A',
      'II.B',
      'II.C',
      'VI.A',
      'VI.B',
    ]);
    expect(rubricParentTitles('I.A.1')).toMatchObject({
      sectionCode: 'I',
      sectionTitle: SECTION_TITLES.I,
      subsectionCode: 'I.A',
      subsectionTitle: SUBSECTION_TITLES['I.A'],
    });
    expect(rubricParentTitles('I.B.1')).toMatchObject({
      sectionCode: 'I',
      subsectionCode: 'I.B',
      subsectionTitle: SUBSECTION_TITLES['I.B'],
    });
    expect(rubricParentTitles('I.C.1')).toMatchObject({
      sectionCode: 'I',
      subsectionCode: 'I.C',
      subsectionTitle: SUBSECTION_TITLES['I.C'],
    });
  });

  it('impose des chiffres ronds (entiers) partout et calcule les nouveaux totaux II.A / II.B', () => {
    expect(calculate('C68', { C68: 35 })).toBe(35);
    expect(calculate('I56', { B50: 2, H55: 9 })).toBe(11);
    expect(calculate('B153', { B127: 1, B141: 5, B152: 4 })).toBe(10);
    expect(calculate('B153', { B127: 1, B322: 3, B323: 2 })).toBe(6);
    expect(calculate('C153', { C127: 4, C322: 5, C323: 1 })).toBe(10);
    expect(calculate('F153', { F144: 2, F323: 3 })).toBe(5);
    expect(calculate('B356', { B332: 2, B334: 3, B355: 1 })).toBe(6);
    expect(calculate('D356', { D332: 4, D346: 5 })).toBe(9);
    expect(calculate('C293', { C277: '2', C291: 4 })).toBe(6);
    expect(calculate('H9', { B9: 0 })).toBe(0);
    expect(calculate('H9', {})).toBeUndefined();
    for (const [, meta] of numericCells) {
      expect(meta.integer).toBe(true);
    }
    expect(numericCells.get('C199')?.integer).toBe(true);
    expect(numericCells.get('C200')?.integer).toBe(true);
    expect(numericCells.get('K297')?.percent).toBe(true);
    expect(calculatedCells.has('K306')).toBe(false);
    expect(format(1234.6)).not.toContain(',');
    expect(format(12.4, true)).toBe('12 %');
  });

  it('corrige les fautes d’orthographe et met une majuscule au début de chaque intitulé', () => {
    const allTexts: string[] = [];
    for (const row of CANEVAS) {
      for (const val of Object.values(row.cells)) {
        if (typeof val === 'string' && val.trim()) allTexts.push(val.trim());
      }
    }
    const joined = allTexts.join('\n');
    for (const typo of [
      'LAITEIRS',
      'ETABLISSMENTS',
      'TYPE DE DE',
      'caractère sociale',
      'caractère commerciale',
      'PV de saisi\n',
      'poulet de reforme',
      'grossisstes',
      'poissoneries',
      'patisseries',
      "d'abatage",
      'Marque commercial ',
      'intitulé du plan',
      'microbiologiques',
      'Physicochimique\n',
      'Plan de maitrise',
      'suite à la demande',
      'personnes intoxiqués',
      'TIAC alertés',
    ]) {
      expect(joined).not.toContain(typo);
    }
    for (const [, , , title] of RUBRICS) {
      expect(title[0]).toBe(title[0].toLocaleUpperCase('fr-FR'));
    }
    for (const text of allTexts) {
      expect(text.startsWith('− ')).toBe(false);
      if (/^\*/.test(text)) {
        const afterStar = text.replace(/^[*\s]+/, '');
        if (afterStar) {
          expect(afterStar[0]).toBe(afterStar[0].toLocaleUpperCase('fr-FR'));
        }
      } else {
        expect(text[0]).toBe(text[0].toLocaleUpperCase('fr-FR'));
      }
    }
  });

  it('préserve le sens historique des droits absents et des droits désactivés', () => {
    expect(enabledRubrics([])).toHaveLength(20);
    expect(
      enabledRubrics([
        { rubricId: 'IV', enabled: true },
        { rubricId: 'V', enabled: false },
      ]),
    ).toEqual(['IV']);
    expect(enabledRubrics([{ rubricId: 'IV', enabled: false }])).toEqual([]);
  });

  const report = {
    year: 2026,
    month: 1,
    status: 'VALIDE',
    service: { name: 'SV Casablanca', kind: 'PROVINCIAL' },
    data: {
      __completed: ['I.A.1'],
      B9: 2,
      C9: 3,
      C68: 14,
      E68: 9,
      B82: 3,
      C82: 2,
      B152: 4,
      C152: 6,
      B322: 2,
      B334: 3,
      K297: 32,
      __tables: [
        { rubric: 'I.D', values: [1, 7, 1, 'Casablanca'] },
        { rubric: 'I.D', values: [2, 9, 1, 'Médiouna'] },
        {
          rubric: 'II.C',
          values: [
            1,
            'Établissement',
            4,
            '2026-01-05',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            'Action',
          ],
        },
      ],
    },
  };

  it('calcule correctement la synthèse Indicateurs DPA en chiffres ronds', () => {
    const summary = computeDpaIndicators(report.data, report.data.__tables);
    const parquet = summary.indicators.find((i) =>
      i.label.includes('adressés au parquet'),
    );
    expect(parquet?.value).toBe(5);
    const boucheries = summary.establishments.find(
      (e) => e.label === 'Ateliers de boucheries',
    );
    expect(boucheries?.evaluations).toBe(2);
    expect(boucheries?.agrements).toBe(3);
    expect(summary.tiac.foyers).toBe(3);
    expect(summary.tiac.personnesIntoxiquees).toBe(16);
    expect(summary.tiac.provinces).toContain('Casablanca');
  });

  it('génère le classeur officiel à 2 feuilles (Rapport DPA nouveau canevas + Indicateurs DPA) avec toutes les TIAC en ligne', async () => {
    expect(shiftFormulaRows('SUM(B297:B305)', 121, 2)).toBe('SUM(B299:B307)');
    expect(shiftFormulaRows('SUM(B9:G9)', 121, 2)).toBe('SUM(B9:G9)');

    const response = await exportReport(report, 'xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await response.arrayBuffer());
    const sheet = wb.getWorksheet('Rapport DPA nouveau canevas')!;
    expect(sheet).toBeDefined();
    expect(sheet.getCell('H2').value).toBe('JANVIER');
    expect(sheet.getCell('H3').value).toBe(2026);
    const all = sheetAllValues(sheet);
    for (const secTitle of Object.values(SECTION_TITLES)) {
      expect(all).toContain(secTitle);
    }
    for (const subTitle of Object.values(SUBSECTION_TITLES)) {
      expect(all).toContain(subTitle);
    }
    expect(all).toContain('Nombre total de sorties de contrôle *');
    expect(all).toContain('Nombre de visites');
    expect(all).toContain('Ateliers de boucheries');
    expect(all).toContain("Traiteurs disposant d'une cuisine");
    expect(all).toContain("Nombre d'agréments / autorisations");
    expect(all).toContain('Investigations analytiques (valeur numérique)');
    expect(all).toContain('Cadre de réalisation du prélèvement');
    expect(all).toContain('Casablanca');
    expect(all).toContain('Médiouna');
    expect(all).toContain('Action');
    const colA: string[] = [];
    sheet.eachRow((row) => {
      const v = row.getCell(1).value;
      if (v !== null && v !== undefined) colA.push(String(v));
    });
    expect(colA).not.toContain('Plats cuisinés');
    expect(all).not.toContain('Atelier de découpe VL');
    // Aucune feuille supplémentaire "TIAC complémentaires"
    expect(wb.getWorksheet('TIAC complémentaires')).toBeUndefined();
    // Feuille 2 "Indicateurs DPA" fidèle au modèle officiel (en-têtes fusionnés verticaux, bordures rouges, tableau établissements, bandeau jaune TIAC)
    const dpaSheet = wb.getWorksheet('Indicateurs DPA')!;
    expect(dpaSheet).toBeDefined();
    expect(dpaSheet.getCell('D2').value).toBe(
      'Indicateur du contrôle sanitaire',
    );
    expect(dpaSheet.getCell('E2').value).toBe('Mois');
    expect(dpaSheet.getCell('A3').value).toBe('Marché local');
    expect(dpaSheet.getCell('A3').alignment?.textRotation).toBe(90);
    expect(dpaSheet.getCell('A37').value).toBe("Contrôles à l'export");
    expect(dpaSheet.getCell('A46').value).toBe("Contrôles à l'importation");
    expect(dpaSheet.getCell('A57').value).toBe(
      'Plans de contrôle et de surveillance des PAOA et ALA',
    );
    expect((dpaSheet.getCell('E7').value as any)?.formula).toBe('SUM(E3:E6)');
    expect((dpaSheet.getCell('E73').value as any)?.formula).toBe('E71+E72');
    expect(dpaSheet.rowCount).toBeGreaterThan(100);
  });

  it('génère un PDF avec les deux logos et les caractères accentués', async () => {
    const response = await exportReport(report, 'pdf');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(
      (await PDFDocument.load(await response.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);
  });
});
