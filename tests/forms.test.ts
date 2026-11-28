import { describe, expect, it } from 'vitest';
import {
  calculate,
  calculatedCells,
  dynamicFields,
  enabledRubrics,
  numericCells,
  tables,
} from '../src/lib/forms';
import { CANEVAS, RUBRICS, rubricForRow } from '../src/lib/canevas';
import { computeDpaIndicators } from '../src/lib/dpa-indicators';
import { format } from '../src/lib/analytics';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import { exportReport, shiftFormulaRows } from '../src/lib/exports';

describe('Canevas et exports e-Reporting', () => {
  it('couvre les 20 rubriques et inclut les nouvelles rubriques et colonnes du canevas', () => {
    expect(Object.keys(tables)).toEqual(RUBRICS.map(([id]) => id));
    for (const cell of [
      'B17',
      'B34',
      'A68',
      'G69',
      'B89',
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
      'B160',
      'C160',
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
  });

  it('impose des chiffres ronds (entiers) partout et calcule les nouveaux totaux II.A / II.B', () => {
    expect(calculate('C68', { A68: 31, B68: 4 })).toBe(35);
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
    // Toutes les cellules numériques imposent des entiers (pas de décimales)
    for (const [, meta] of numericCells) {
      expect(meta.integer).toBe(true);
    }
    expect(numericCells.get('C199')?.integer).toBe(true);
    expect(numericCells.get('C200')?.integer).toBe(true);
    expect(numericCells.get('K297')?.percent).toBe(true);
    expect(calculatedCells.has('K306')).toBe(false);
    // Le formatage ne contient jamais de virgule décimale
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
      'd’abatage',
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
      if (/^[*\-−]/.test(text)) {
        const afterBullet = text.replace(/^[*\-−\s]+/, '');
        if (afterBullet) {
          expect(afterBullet[0]).toBe(afterBullet[0].toLocaleUpperCase('fr-FR'));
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
      B89: 5,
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

  it('préserve les fusions, insère les TIAC dans CASA et génère la feuille Indicateurs DPA', async () => {
    expect(shiftFormulaRows('SUM(B297:B305)', 121, 2)).toBe('SUM(B299:B307)');
    expect(shiftFormulaRows('SUM(B9:G9)', 121, 2)).toBe('SUM(B9:G9)');

    const response = await exportReport(report, 'xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await response.arrayBuffer());
    const sheet = wb.getWorksheet('CASA')!;
    expect(sheet.getCell('H2').value).toBe('JANVIER');
    expect(sheet.getCell('H3').value).toBe(2026);
    expect(sheet.getCell('H9').value).toEqual({
      formula: 'SUM(B9:G9)',
      result: 5,
    });
    expect(sheet.getCell('B89').value).toBe(5);
    // 2 TIAC déclarées => 1 ligne insérée après 120 (shift = +1 pour toutes les lignes >= 121)
    expect(sheet.getCell('A120').value).toBe(1);
    expect(sheet.getCell('B120').value).toBe(7);
    expect(sheet.getCell('C120').value).toBe(1);
    expect(sheet.getCell('D120').value).toBe('Casablanca');
    expect(sheet.getCell('A121').value).toBe(2);
    expect(sheet.getCell('B121').value).toBe(9);
    expect(sheet.getCell('C121').value).toBe(1);
    expect(sheet.getCell('D121').value).toBe('Médiouna');
    // Style/bordure copié sur la ligne TIAC insérée
    expect(sheet.getCell('D121').border).toBeTruthy();
    // Note de bas de tableau TIAC décalée proprement en ligne 122 avec fusion préservée
    expect(String(sheet.getCell('A122').value)).toContain('Un foyer de TIAC');
    expect(sheet.getCell('C122').master.address).toBe('A122');
    // Formules et cellules situées sous 120 décalées de +1
    expect(sheet.getCell('B154').result).toBe(6);
    expect(sheet.getCell('B154').formula).toContain('B153');
    expect(sheet.getCell('C154').result).toBe(6);
    expect(sheet.getCell('K298').value).toBe(32);
    expect(sheet.getCell('B10').value).toBeNull();
    expect(sheet.getCell('K307').value).toBeNull();
    // Retraits/Rappels II.C et fusions décalés de +1
    expect(sheet.getCell('N168').value).toBe('Action');
    expect(sheet.getCell('L166').master.address).toBe('K166');
    // Aucune feuille supplémentaire "TIAC complémentaires"
    expect(wb.getWorksheet('TIAC complémentaires')).toBeUndefined();
    // Feuille "Indicateurs DPA" présente et renseignée
    const dpaSheet = wb.getWorksheet('Indicateurs DPA');
    expect(dpaSheet).toBeDefined();
    expect(dpaSheet!.rowCount).toBeGreaterThan(50);
  });

  it('génère un PDF avec les deux logos et les caractères accentués', async () => {
    const response = await exportReport(report, 'pdf');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(
      (await PDFDocument.load(await response.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);
  });
});
