import ExcelJS from 'exceljs';
import { RUBRICS, rubricParentTitles } from './canevas';
import {
  calculate,
  columnLabel,
  labelAt,
  tables,
  rowHeading,
  standaloneCategoryRow,
  subItemRow,
  dynamicFields,
  formulas,
  numericCells,
  readNumber,
} from './forms';
import { computeDpaIndicators } from './dpa-indicators';
import { attachment, pdfTables } from './pdf-tables';
import { format } from './analytics';
import {
  aggregateReportsData,
  type ConsolidatedServiceItem,
} from './consolidated-export';

type Report = {
  year: number;
  month: number;
  status: string;
  data: unknown;
  service: { name: string; kind: string };
};

type ConsolidatedReportInput = {
  year: number;
  month: number;
  scopeLabel: string;
  subtitle: string;
  filenameSlug: string;
  statusLabel: string;
  totalServiceCount: number;
  reports: { data: unknown }[];
  services: ConsolidatedServiceItem[];
};

function monthNameFr(year: number, month: number) {
  return new Intl.DateTimeFormat('fr-MA', {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function shiftFormulaRows(
  formula: string,
  fromRow: number,
  delta: number,
): string {
  if (delta === 0) return formula;
  return formula.replace(
    /(\$?[A-Z]+)(\$?)(\d+)/g,
    (match, col: string, absRow: string, rowDigits: string) => {
      const rowNum = Number(rowDigits);
      if (rowNum < fromRow) return match;
      return `${col}${absRow}${rowNum + delta}`;
    },
  );
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF1E293B' } },
};

const LIGHT_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const FILL = {
  blueHead: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD9E1F2' },
  } as ExcelJS.Fill,
  goldHead: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFF2CC' },
  } as ExcelJS.Fill,
  amberHead: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFE699' },
  } as ExcelJS.Fill,
  greyHead: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD9E1F2' },
  } as ExcelJS.Fill,
  greenBanner: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF92D050' },
  } as ExcelJS.Fill,
  subHeading: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' },
  } as ExcelJS.Fill,
  totalRow: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8FAFC' },
  } as ExcelJS.Fill,
  tealHead: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF075456' },
  } as ExcelJS.Fill,
  tealSub: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6F2F2' },
  } as ExcelJS.Fill,
};

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function intOrNull(val: unknown): number | null {
  const num = readNumber(val);
  return num === undefined ? null : Math.round(num);
}

function buildMainCanevasSheet(
  workbook: ExcelJS.Workbook,
  year: number,
  monthName: string,
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[],
  scopeName?: string,
) {
  const sheet = workbook.addWorksheet('Rapport DPA nouveau canevas');
  sheet.columns = [
    { width: 38 },
    { width: 24 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 24 },
  ];

  // En-tête du rapport
  sheet.getCell('A1').value = labelAt('A1');
  sheet.getCell('A1').font = { bold: true, size: 13 };
  sheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.mergeCells('A1:J1');
  sheet.getRow(1).height = 24;

  sheet.getCell('A2').value = scopeName
    ? `${labelAt('A2')} ${scopeName}`
    : labelAt('A2');
  sheet.getCell('A2').font = { bold: true, size: 10 };
  sheet.mergeCells('A2:F2');
  sheet.getCell('G2').value = 'Mois';
  sheet.getCell('G2').font = { bold: true };
  sheet.getCell('G2').alignment = { horizontal: 'center' };
  sheet.getCell('H2').value = monthName.toLocaleUpperCase('fr-MA');
  sheet.getCell('H2').font = { bold: true };

  sheet.getCell('G3').value = 'Année';
  sheet.getCell('G3').font = { bold: true };
  sheet.getCell('G3').alignment = { horizontal: 'center' };
  sheet.getCell('H3').value = year;
  sheet.getCell('H3').font = { bold: true };

  let r = 5;

  const addSectionTitle = (text: string, opts?: { green?: boolean; span?: number }) => {
    const row = sheet.getRow(r);
    row.getCell(1).value = text;
    row.getCell(1).font = { bold: true, size: opts?.green ? 10 : 11 };
    if (opts?.green) {
      const span = opts.span ?? 6;
      sheet.mergeCells(r, 1, r, span);
      for (let c = 1; c <= span; c++) {
        row.getCell(c).fill = FILL.greenBanner;
        row.getCell(c).border = THIN_BORDER;
      }
      row.height = 22;
    }
    r += 1;
  };

  const addNote = (text: string) => {
    const row = sheet.getRow(r);
    row.getCell(1).value = text;
    row.getCell(1).font = { italic: true, size: 9, color: { argb: 'FF334155' } };
    r += 1;
  };

  const renderMatrixTable = (
    rubric: string,
    groupIdx: number,
    headFill: ExcelJS.Fill,
    opts?: { multiCat?: boolean },
  ) => {
    const group = tables[rubric]?.[groupIdx];
    if (!group) return;
    const cols = Array.from(group.columns);
    const editableSet = new Set(Array.from(group.editableColumns));

    // En-tête de colonnes
    const headerRow = sheet.getRow(r);
    headerRow.height = 30;
    cols.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = columnLabel(group, col);
      cell.font = { bold: true, size: 10 };
      cell.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
      cell.border = THIN_BORDER;
      if (i > 0 || cols.length === 1) cell.fill = headFill;
    });
    r += 1;

    // Mapper numéros de ligne source -> ligne courante sur la feuille
    const sourceToSheetRow = new Map<number, number>();
    const startDataRow = r;

    for (const srcRow of group.rows) {
      const excelRow = sheet.getRow(r);
      sourceToSheetRow.set(srcRow, r);

      if (rowHeading(srcRow)) {
        excelRow.getCell(1).value = labelAt('A' + srcRow);
        excelRow.getCell(1).font = { bold: true, underline: true, size: 10 };
        sheet.mergeCells(r, 1, r, cols.length);
        for (let c = 1; c <= cols.length; c++) {
          excelRow.getCell(c).fill = FILL.subHeading;
          excelRow.getCell(c).border = THIN_BORDER;
        }
        r += 1;
        continue;
      }

      const isTotal =
        Array.from(group.editableColumns).length > 0 &&
        Array.from(group.editableColumns).every((c) =>
          Boolean(formulas[c + srcRow]),
        );
      const isStandaloneCat = standaloneCategoryRow(srcRow);
      const isSub = subItemRow(srcRow);

      cols.forEach((col, i) => {
        const srcAddr = col + srcRow;
        const cell = excelRow.getCell(i + 1);
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: 'middle',
          wrapText: true,
          horizontal: editableSet.has(col) ? 'right' : 'left',
          ...(isSub && i === 0 ? { indent: 1 } : {}),
        };
        if (isTotal) {
          cell.font = { bold: true };
          cell.fill = FILL.totalRow;
        } else if (isStandaloneCat) {
          cell.fill = FILL.subHeading;
          if (i === 0) cell.font = { bold: true };
        }

        if (formulas[srcAddr]) {
          // Construire une formule Excel exacte référençant les coordonnées réelles sur la feuille
          const srcFormula = formulas[srcAddr];
          const sumMatch = /^SUM\(([A-Z])(\d+):([A-Z])(\d+)\)$/.exec(srcFormula);
          let excelFormula: string;
          if (sumMatch) {
            const c1 = cols.indexOf(sumMatch[1]) + 1;
            const c2 = cols.indexOf(sumMatch[3]) + 1;
            const r1 = sourceToSheetRow.get(Number(sumMatch[2])) ?? startDataRow;
            const r2 = sourceToSheetRow.get(Number(sumMatch[4])) ?? r - 1;
            excelFormula = `SUM(${colLetter(c1)}${r1}:${colLetter(c2)}${r2})`;
          } else {
            const terms = srcFormula
              .split('+')
              .map((ref) => {
                const m = /^([A-Z]+)(\d+)$/.exec(ref.trim());
                if (!m) return null;
                const colIdx = cols.indexOf(m[1]) + 1;
                const mappedRow = sourceToSheetRow.get(Number(m[2]));
                if (colIdx <= 0 || !mappedRow) return null;
                return `${colLetter(colIdx)}${mappedRow}`;
              })
              .filter(Boolean);
            excelFormula = terms.length ? terms.join('+') : '0';
          }
          const result = Math.round(calculate(srcAddr, data) ?? 0);
          cell.value = { formula: excelFormula, result };
          cell.numFmt = '#,##0';
        } else if (numericCells.has(srcAddr)) {
          cell.value = intOrNull(data[srcAddr]);
          cell.numFmt = '#,##0';
        } else {
          cell.value = labelAt(srcAddr);
          if (!opts?.multiCat && i === 0) {
            cell.font = { bold: isTotal || isStandaloneCat || !isSub };
          }
        }
      });
      r += 1;
    }

    // Fusionner les catégories répétées verticalement pour IV et V (colonne A)
    if (opts?.multiCat) {
      let mergeStart = startDataRow;
      for (let rr = startDataRow + 1; rr <= r; rr++) {
        const hasLabel =
          rr < r && Boolean(sheet.getRow(rr).getCell(1).value);
        if (hasLabel || rr === r) {
          if (rr - 1 > mergeStart) {
            sheet.mergeCells(mergeStart, 1, rr - 1, 1);
            sheet.getRow(mergeStart).getCell(1).alignment = {
              horizontal: 'center',
              vertical: 'middle',
              wrapText: true,
            };
            sheet.getRow(mergeStart).getCell(1).font = { bold: true };
          }
          mergeStart = rr;
        }
      }
    }
  };

  // === SECTION I ===
  addSectionTitle(labelAt('A5'));
  addSectionTitle(labelAt('A6'));

  // I.A.1 .. I.A.4
  addSectionTitle(labelAt('A7'));
  renderMatrixTable('I.A.1', 0, FILL.blueHead);
  r += 1;

  addSectionTitle(labelAt('A15'));
  renderMatrixTable('I.A.2', 0, FILL.blueHead);
  r += 1;

  addSectionTitle(labelAt('A22'));
  renderMatrixTable('I.A.3', 0, FILL.blueHead);
  r += 1;

  addSectionTitle(labelAt('A32'));
  renderMatrixTable('I.A.4', 0, FILL.blueHead);
  r += 1;

  // I.A.5 .. I.A.7
  addSectionTitle(labelAt('A36'));
  renderMatrixTable('I.A.5', 0, FILL.goldHead);
  r += 1;

  addSectionTitle(labelAt('A48'));
  renderMatrixTable('I.A.6', 0, FILL.amberHead);
  r += 1;

  addSectionTitle(labelAt('A58'));
  renderMatrixTable('I.A.7', 0, FILL.totalRow);
  r += 1;

  // === I.B : Points de vente (TABLEAU MODIFIÉ EN ROUGE) ===
  addSectionTitle(labelAt('A64'));
  addSectionTitle(labelAt('A65'));
  const redFont: Partial<ExcelJS.Font> = {
    bold: true,
    color: { argb: 'FFC00000' },
  };
  const ib1GroupRow = sheet.getRow(r);
  ib1GroupRow.getCell(2).value = 'Points de vente (PV) contrôlés';
  sheet.mergeCells(r, 2, r, 3);
  ib1GroupRow.getCell(5).value = 'Produits contrôlés';
  sheet.mergeCells(r, 5, r, 7);
  for (const col of [2, 3, 5, 6, 7]) {
    const c = ib1GroupRow.getCell(col);
    c.fill = FILL.greyHead;
    c.font = redFont;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  }
  r += 1;

  const ib1HeadRow = sheet.getRow(r);
  ib1HeadRow.height = 28;
  const ib1Headers: [number, string][] = [
    [1, labelAt('C67')],
    [2, labelAt('D67')],
    [3, labelAt('E67')],
    [5, labelAt('F67')],
    [6, labelAt('G67')],
    [7, labelAt('H67')],
  ];
  for (const [col, txt] of ib1Headers) {
    const c = ib1HeadRow.getCell(col);
    c.value = txt;
    c.fill = FILL.greyHead;
    c.font = redFont;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  }
  r += 1;

  const ib1Start = r;
  for (let srcRow = 68; srcRow <= 78; srcRow++) {
    const row = sheet.getRow(r);
    row.getCell(2).value = labelAt('D' + srcRow);
    row.getCell(2).font = redFont;
    row.getCell(2).border = THIN_BORDER;
    row.getCell(3).value = intOrNull(data['E' + srcRow]);
    row.getCell(3).numFmt = '#,##0';
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(3).border = THIN_BORDER;

    row.getCell(5).value = labelAt('F' + srcRow);
    row.getCell(5).font = redFont;
    row.getCell(5).border = THIN_BORDER;
    row.getCell(6).value = intOrNull(data['G' + srcRow]);
    row.getCell(6).numFmt = '#,##0';
    row.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(6).border = THIN_BORDER;
    row.getCell(7).value = intOrNull(data['H' + srcRow]);
    row.getCell(7).numFmt = '#,##0';
    row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(7).border = THIN_BORDER;

    row.getCell(1).border = THIN_BORDER;
    r += 1;
  }
  sheet.mergeCells(ib1Start, 1, ib1Start + 10, 1);
  const sortiesCell = sheet.getRow(ib1Start).getCell(1);
  sortiesCell.value = intOrNull(data['C68']);
  sortiesCell.numFmt = '#,##0';
  sortiesCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sortiesCell.font = { bold: true };
  addNote(labelAt('A161'));
  addNote(labelAt('A162'));
  r += 1;

  // I.B.2
  addSectionTitle(labelAt('A80'));
  renderMatrixTable('I.B.2', 0, FILL.greyHead);
  r += 1;

  // === I.C : Restauration collective ===
  addSectionTitle(labelAt('A90'));
  addSectionTitle(labelAt('A91'));
  renderMatrixTable('I.C.1', 0, FILL.greyHead);
  r += 1;

  addSectionTitle(labelAt('A112'));
  renderMatrixTable('I.C.2', 0, FILL.greyHead);
  r += 1;

  // === I.D : Foyers TIAC (TOUTES les lignes insérées directement dans la même feuille) ===
  addSectionTitle(labelAt('A118'));
  const tiacFields = dynamicFields['I.D'] ?? [];
  const tiacHead = sheet.getRow(r);
  tiacHead.height = 28;
  tiacFields.forEach((field, idx) => {
    const c = tiacHead.getCell(idx + 1);
    c.value = field.label;
    c.font = { bold: true };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  r += 1;

  const tiacRows = details.filter(
    (item) => item?.rubric === 'I.D' && Array.isArray(item.values),
  );
  const tiacList = tiacRows.length ? tiacRows : [{ rubric: 'I.D', values: [] }];
  for (const item of tiacList) {
    const row = sheet.getRow(r);
    tiacFields.forEach((field, idx) => {
      const c = row.getCell(idx + 1);
      c.border = THIN_BORDER;
      if (field.kind === 'number') {
        c.value = intOrNull(item.values?.[idx]);
        c.numFmt = '#,##0';
        c.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        const val = item.values?.[idx];
        c.value = val === undefined || val === '' ? null : String(val);
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
    r += 1;
  }
  addNote(labelAt('A121'));
  r += 1;

  // === SECTION II : NOUVEAUX TABLEAUX EN VERT ===
  addSectionTitle(labelAt('A123'));
  addSectionTitle(labelAt('A124'), { green: true, span: 6 });
  renderMatrixTable('II.A', 0, FILL.totalRow);
  addNote(labelAt('A154'));
  addNote(labelAt('A155'));
  r += 1;

  addSectionTitle(labelAt('A158'), { green: true, span: 4 });
  renderMatrixTable('II.B', 0, FILL.totalRow);
  r += 1;

  // === II.C : Retraits / Rappels ===
  addSectionTitle(labelAt('A164'));
  const grpRow = sheet.getRow(r);
  grpRow.getCell(8).value = labelAt('H165');
  sheet.mergeCells(r, 8, r, 10);
  grpRow.getCell(11).value = labelAt('K165');
  sheet.mergeCells(r, 11, r, 12);
  for (const col of [8, 9, 10, 11, 12]) {
    const c = grpRow.getCell(col);
    c.font = { bold: true };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = THIN_BORDER;
  }
  r += 1;

  const retraitFields = dynamicFields['II.C'] ?? [];
  const retraitHead = sheet.getRow(r);
  retraitHead.height = 42;
  retraitFields.forEach((field, idx) => {
    const c = retraitHead.getCell(idx + 1);
    c.value = field.label;
    c.font = { bold: true, size: 9 };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  r += 1;

  const retraitRows = details.filter(
    (item) => item?.rubric === 'II.C' && Array.isArray(item.values),
  );
  const retraitStart = r;
  const retraitRenderCount = Math.max(2, retraitRows.length);
  for (let i = 0; i < retraitRenderCount; i++) {
    const item = retraitRows[i];
    const row = sheet.getRow(r);
    retraitFields.forEach((field, j) => {
      const c = row.getCell(j + 1);
      c.border = THIN_BORDER;
      const val = item?.values?.[j];
      if (field.kind === 'number') {
        c.value = intOrNull(val);
        c.numFmt = '#,##0';
        c.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (
        field.kind === 'date' &&
        /^\d{4}-\d{2}-\d{2}$/.test(String(val))
      ) {
        c.value = new Date(String(val) + 'T00:00:00Z');
        c.numFmt = 'dd/mm/yyyy';
      } else {
        c.value = val === undefined || val === '' ? null : String(val);
      }
    });
    r += 1;
  }
  const retraitEnd = r - 1;
  const retraitTotalRow = sheet.getRow(r);
  retraitTotalRow.getCell(1).value = 'Total';
  for (let c = 1; c <= retraitFields.length; c++) {
    retraitTotalRow.getCell(c).border = THIN_BORDER;
    retraitTotalRow.getCell(c).font = { bold: true };
    retraitTotalRow.getCell(c).fill = FILL.totalRow;
  }
  if (retraitRows.length) {
    for (const colIdx of [0, 2, 7, 8, 9]) {
      const sum = retraitRows.reduce(
        (acc, item) => acc + Math.round(readNumber(item.values?.[colIdx]) ?? 0),
        0,
      );
      const colL = colLetter(colIdx + 1);
      const cell = retraitTotalRow.getCell(colIdx + 1);
      cell.value = {
        formula: `SUM(${colL}${retraitStart}:${colL}${retraitEnd})`,
        result: sum,
      };
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
  }
  r += 1;
  addNote(labelAt('A170'));
  addNote(labelAt('A171'));
  r += 1;

  // === SECTION III ===
  addSectionTitle(labelAt('A173'));
  renderMatrixTable('III', 0, FILL.totalRow);
  addNote(labelAt('A178'));
  r += 1;

  // === SECTION IV : Importation ===
  addSectionTitle(labelAt('A180'));
  renderMatrixTable('IV', 0, FILL.totalRow, { multiCat: true });
  r += 1;
  renderMatrixTable('IV', 1, FILL.totalRow);
  r += 1;

  // === SECTION V : Exportation ===
  addSectionTitle(labelAt('A228'));
  renderMatrixTable('V', 0, FILL.totalRow, { multiCat: true });
  r += 1;
  renderMatrixTable('V', 1, FILL.totalRow);
  r += 1;

  // === SECTION VI : Laboratoire ===
  addSectionTitle(labelAt('A274'));
  addSectionTitle(labelAt('A275'));
  renderMatrixTable('VI.A', 0, FILL.totalRow, { multiCat: true });
  r += 1;

  addSectionTitle(labelAt('A294'));
  // Tableau officiel VI.B avec en-têtes fusionnés (Investigations analytiques / Cadre de réalisation du prélèvement / Taux de non-conformité)
  const vibSuperRow = sheet.getRow(r);
  vibSuperRow.height = 28;
  const vibSubRow = sheet.getRow(r + 1);
  vibSubRow.height = 34;

  vibSuperRow.getCell(1).value = labelAt('A295');
  sheet.mergeCells(r, 1, r + 1, 1);
  vibSuperRow.getCell(2).value = labelAt('B295');
  sheet.mergeCells(r, 2, r + 1, 2);
  vibSuperRow.getCell(3).value = labelAt('C295');
  sheet.mergeCells(r, 3, r, 5);
  vibSuperRow.getCell(6).value = labelAt('F295');
  sheet.mergeCells(r, 6, r, 10);
  vibSuperRow.getCell(11).value = labelAt('K295');
  sheet.mergeCells(r, 11, r, 13);

  const vibCols = 'ABCDEFGHIJKLM';
  for (let i = 0; i < vibCols.length; i++) {
    const colNum = i + 1;
    const sc = vibSuperRow.getCell(colNum);
    sc.font = { bold: true, size: 10 };
    sc.fill = FILL.totalRow;
    sc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    sc.border = THIN_BORDER;

    const sub = vibSubRow.getCell(colNum);
    if (i >= 2) sub.value = labelAt(vibCols[i] + '296');
    sub.font = { bold: true, size: 9 };
    sub.fill = FILL.totalRow;
    sub.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    sub.border = THIN_BORDER;
  }
  r += 2;

  const vibDataStart = r;
  for (let srcRow = 297; srcRow <= 306; srcRow++) {
    const excelRow = sheet.getRow(r);
    const isTot = srcRow === 306;
    for (let i = 0; i < vibCols.length; i++) {
      const col = vibCols[i];
      const addr = col + srcRow;
      const cell = excelRow.getCell(i + 1);
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: i === 0 ? 'left' : 'right',
      };
      if (isTot) {
        cell.font = { bold: true };
        cell.fill = FILL.totalRow;
      }
      if (i === 0) {
        cell.value = labelAt(addr);
        cell.font = { bold: isTot };
      } else if (isTot && i <= 9) {
        const colL = colLetter(i + 1);
        const result = Math.round(calculate(addr, data) ?? 0);
        cell.value = {
          formula: `SUM(${colL}${vibDataStart}:${colL}${vibDataStart + 8})`,
          result,
        };
        cell.numFmt = '#,##0';
      } else if (numericCells.has(addr)) {
        cell.value = intOrNull(data[addr]);
        cell.numFmt = '#,##0';
      }
    }
    r += 1;
  }
  r += 1;
  addSectionTitle(labelAt('A308'));
  renderMatrixTable('VI.B', 3, FILL.totalRow);

  return sheet;
}

function appendDpaIndicatorsSheet(
  workbook: ExcelJS.Workbook,
  monthName: string,
  year: number,
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[],
) {
  const summary = computeDpaIndicators(data, details);
  const ws = workbook.addWorksheet('Indicateurs DPA');
  ws.columns = [
    { width: 34 },
    { width: 34 },
    { width: 52 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 22 },
  ];

  const titleRow = ws.addRow([
    `Indicateurs DPA — ${monthName.charAt(0).toLocaleUpperCase('fr-FR') + monthName.slice(1)} ${year}`,
  ]);
  titleRow.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  ws.mergeCells(titleRow.number, 1, titleRow.number, 9);
  ws.addRow([]);

  // Tableau 1 : Indicateurs du contrôle sanitaire
  const h1 = ws.addRow([
    'Volet',
    'Sous-catégorie',
    'Indicateur du contrôle sanitaire',
    'Mois',
  ]);
  h1.height = 26;
  for (let col = 1; col <= 4; col++) {
    const c = h1.getCell(col);
    c.fill = FILL.tealHead;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', wrapText: true };
    c.border = LIGHT_BORDER;
  }

  for (const item of summary.indicators) {
    const r = ws.addRow([
      item.section,
      item.subsection,
      item.label,
      Math.round(item.value),
    ]);
    for (let col = 1; col <= 4; col++) {
      const c = r.getCell(col);
      c.border = LIGHT_BORDER;
      c.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: col === 4 ? 'right' : 'left',
      };
      if (item.isTotal) {
        c.fill = FILL.totalRow;
        c.font = { bold: true };
      }
      if (col === 4) c.numFmt = '#,##0';
    }
  }

  ws.addRow([]);

  // Tableau 2 : Suivi et agrément des établissements (II.A + II.B)
  const h2Title = ws.addRow([
    'Suivi et agrément des établissements (Rubriques II.A et II.B)',
  ]);
  h2Title.font = { bold: true, size: 11, color: { argb: 'FF075456' } };
  ws.mergeCells(h2Title.number, 1, h2Title.number, 9);

  const h2 = ws.addRow([
    "Type d'établissement",
    "Nombre d'évaluations *",
    "Nombre d'inspections **",
    'Nombre de suspensions',
    'Nombre de retraits',
    'Nombre de rétablissements',
    "Nombre d'agréments / autorisations",
    "Nombre d'évaluations en vue d'agrément / autorisation",
    "Nombre d'évaluations de suivi",
  ]);
  h2.height = 36;
  for (let col = 1; col <= 9; col++) {
    const c = h2.getCell(col);
    c.fill = FILL.tealHead;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = {
      vertical: 'middle',
      horizontal: col === 1 ? 'left' : 'center',
      wrapText: true,
    };
    c.border = LIGHT_BORDER;
  }

  for (const est of summary.establishments) {
    if (est.isHeading) {
      const r = ws.addRow([est.label]);
      ws.mergeCells(r.number, 1, r.number, 9);
      for (let col = 1; col <= 9; col++) {
        const c = r.getCell(col);
        c.fill = FILL.tealSub;
        c.font = { bold: true, color: { argb: 'FF0F172A' } };
        c.border = LIGHT_BORDER;
      }
      continue;
    }
    const r = ws.addRow([
      est.label,
      Math.round(est.evaluations),
      Math.round(est.inspections),
      Math.round(est.suspensions),
      Math.round(est.retraits),
      Math.round(est.retablissements),
      Math.round(est.agrements),
      Math.round(est.evaluationsAgrement),
      Math.round(est.evaluationsSuivi),
    ]);
    for (let col = 1; col <= 9; col++) {
      const c = r.getCell(col);
      c.border = LIGHT_BORDER;
      c.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: col === 1 ? 'left' : 'right',
        ...(col === 1 && !est.isTotal && !est.isTopLevel ? { indent: 1 } : {}),
      };
      if (est.isTotal) {
        c.fill = FILL.totalRow;
        c.font = { bold: true };
      } else if (est.isTopLevel) {
        c.fill = FILL.tealSub;
        c.font = { bold: true, color: { argb: 'FF0F172A' } };
      }
      if (col > 1) c.numFmt = '#,##0';
    }
  }

  ws.addRow([]);

  // Tableau 3 : Foyers TIAC
  const h3Title = ws.addRow([
    'Foyers des toxi-infections alimentaires collectives (TIAC)',
  ]);
  h3Title.font = { bold: true, size: 11, color: { argb: 'FF075456' } };
  ws.mergeCells(h3Title.number, 1, h3Title.number, 4);

  const h3 = ws.addRow([
    'Nombre de foyers de TIAC *',
    'Nombre de personnes intoxiquées déclarées',
    'Nombre de TIAC alertées / CLVS',
    'Lieu de la TIAC (Province)',
  ]);
  h3.height = 28;
  for (let col = 1; col <= 4; col++) {
    const c = h3.getCell(col);
    c.fill = FILL.tealHead;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = LIGHT_BORDER;
  }

  const tiacRow = ws.addRow([
    Math.round(summary.tiac.foyers),
    Math.round(summary.tiac.personnesIntoxiquees),
    Math.round(summary.tiac.tiacAlertees),
    summary.tiac.provinces,
  ]);
  for (let col = 1; col <= 4; col++) {
    const c = tiacRow.getCell(col);
    c.border = LIGHT_BORDER;
    c.alignment = {
      vertical: 'middle',
      horizontal: col < 4 ? 'right' : 'left',
      wrapText: true,
    };
    if (col < 4) c.numFmt = '#,##0';
  }
  const noteRow = ws.addRow(['* Un foyer de TIAC = une alerte TIAC']);
  noteRow.font = { italic: true, size: 9, color: { argb: 'FF475569' } };
}

async function buildExcelWorkbook(
  year: number,
  monthName: string,
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[],
  scopeName?: string,
  consolidatedMeta?: {
    scopeLabel: string;
    statusLabel: string;
    totalServiceCount: number;
    services: ConsolidatedServiceItem[];
  },
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ONSSA – e-Reporting / Reporting DPA';
  workbook.calcProperties.fullCalcOnLoad = true;

  // Feuille 1 : Rapport DPA nouveau canevas (100 % fidèle au nouveau canevas officiel)
  buildMainCanevasSheet(workbook, year, monthName, data, details, scopeName);

  // Feuille 2 : Indicateurs DPA
  appendDpaIndicatorsSheet(workbook, monthName, year, data, details);

  if (consolidatedMeta) {
    const summary = workbook.addWorksheet('Périmètre consolidé');
    summary.columns = [
      { header: 'Direction régionale', width: 28 },
      { header: 'Division vétérinaire', width: 28 },
      { header: 'Service vétérinaire', width: 40 },
      { header: 'Type', width: 18 },
      { header: 'Statut', width: 16 },
    ];
    summary.getRow(1).font = { bold: true };
    summary.views = [{ state: 'frozen', ySplit: 1 }];
    const sorted = [...consolidatedMeta.services].sort(
      (a, b) =>
        a.regionName.localeCompare(b.regionName, 'fr') ||
        a.serviceName.localeCompare(b.serviceName, 'fr'),
    );
    for (const item of sorted) {
      summary.addRow([
        item.regionName,
        item.divisionName,
        item.serviceName,
        item.serviceKind === 'FRONTALIER'
          ? 'Service frontalier'
          : 'Service provincial',
        item.status,
      ]);
    }
    summary.addRow([]);
    summary.addRow([
      'Périmètre',
      consolidatedMeta.scopeLabel,
      'Filtre d’état',
      consolidatedMeta.statusLabel,
      `${sorted.length}/${consolidatedMeta.totalServiceCount} services`,
    ]);
    summary.getRow(summary.rowCount).font = { bold: true };
  }
  return new Uint8Array((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
}

async function buildPdfDocument(
  title: string,
  subtitle: string,
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[],
  consolidatedServices?: ConsolidatedServiceItem[],
) {
  const pdf = await pdfTables(title, subtitle);
  if (consolidatedServices && consolidatedServices.length > 0) {
    const sorted = [...consolidatedServices].sort(
      (a, b) =>
        a.regionName.localeCompare(b.regionName, 'fr') ||
        a.serviceName.localeCompare(b.serviceName, 'fr'),
    );
    pdf.table(
      `Périmètre consolidé · ${sorted.length} service${sorted.length > 1 ? 's' : ''} vétérinaire${sorted.length > 1 ? 's' : ''} inclus`,
      ['Service vétérinaire', 'Direction régionale', 'Type', 'Statut'],
      sorted.map((item) => [
        item.serviceName,
        item.regionName,
        item.serviceKind === 'FRONTALIER' ? 'Frontalier' : 'Provincial',
        item.status,
      ]),
    );
  }
  let populated = false;
  let lastSection = '';
  let lastSubsection = '';
  const emitHierarchy = (rubricId: string) => {
    const parent = rubricParentTitles(rubricId);
    if (parent.sectionTitle && parent.sectionCode !== lastSection) {
      pdf.note(parent.sectionTitle);
      lastSection = parent.sectionCode;
      lastSubsection = '';
    }
    if (
      parent.subsectionCode &&
      parent.subsectionTitle &&
      parent.subsectionCode !== lastSubsection
    ) {
      pdf.note(`${parent.subsectionCode} · ${parent.subsectionTitle}`);
      lastSubsection = parent.subsectionCode;
    }
  };
  for (const [rubric, , , label] of RUBRICS) {
    for (const group of tables[rubric] ?? []) {
      const columns = Array.from(group.columns);
      const rows = group.rows.filter(
        (row) =>
          !rowHeading(row) &&
          columns.some(
            (col) =>
              calculate(col + row, data) !== undefined &&
              group.editableColumns.includes(col),
          ),
      );
      if (!rows.length) continue;
      populated = true;
      emitHierarchy(rubric);
      pdf.table(
        `${rubric} · ${label} / ${group.title}`,
        columns.map((col) => columnLabel(group, col)),
        rows.map((row) =>
          columns.map((col) => {
            const id = col + row;
            return (
              labelAt(id) ||
              format(calculate(id, data), numericCells.get(id)?.percent)
            );
          }),
        ),
      );
    }
    const fields = dynamicFields[rubric];
    if (!fields) continue;
    const rows = details.filter(
      (item) => item?.rubric === rubric && Array.isArray(item.values),
    );
    if (!rows.length) continue;
    populated = true;
    emitHierarchy(rubric);
    for (let start = 0; start < fields.length; start += 6) {
      const subset = fields.slice(start, start + 6);
      pdf.table(
        `${rubric} · ${label}`,
        ['Ligne', ...subset.map((field) => field.label)],
        rows.map((row, index) => [
          index + 1,
          ...subset.map((field, j) =>
            field.kind === 'number'
              ? format(readNumber(row.values![start + j]))
              : row.values![start + j] || '—',
          ),
        ]),
      );
    }
  }
  if (!populated) pdf.note('Aucune donnée renseignée pour cette période.');
  return new Uint8Array(await pdf.save());
}

export async function exportReport(report: Report, type: 'pdf' | 'xlsx') {
  const data = (
    report.data && typeof report.data === 'object' ? report.data : {}
  ) as Record<string, unknown>;
  const details = Array.isArray(data.__tables) ? data.__tables : [];
  const month = monthNameFr(report.year, report.month);
  const title = `Rapport mensuel · ${month} ${report.year}`;
  const filename = `e-Reporting_${report.year}_${String(report.month).padStart(2, '0')}.${type}`;
  const bytes =
    type === 'xlsx'
      ? await buildExcelWorkbook(
          report.year,
          month,
          data,
          details,
          report.service.name,
        )
      : await buildPdfDocument(
          title,
          report.service.name +
            ' · ' +
            (report.service.kind === 'FRONTALIER'
              ? 'Service frontalier'
              : 'Service provincial') +
            ' · ' +
            report.status,
          data,
          details,
        );
  return attachment(bytes, filename, type);
}

export async function exportConsolidatedReport(
  input: ConsolidatedReportInput,
  type: 'pdf' | 'xlsx',
) {
  const { data } = aggregateReportsData(input.reports);
  const details = Array.isArray(data.__tables)
    ? (data.__tables as { rubric?: string; values?: unknown[] }[])
    : [];
  const month = monthNameFr(input.year, input.month);
  const title = `Rapport mensuel consolidé · ${month} ${input.year}`;
  const safeSlug = input.filenameSlug.replace(/[^A-Za-z0-9_]/g, '') || 'TOTAL';
  const filename = `e-Reporting_${safeSlug}_${input.year}_${String(input.month).padStart(2, '0')}.${type}`;
  const bytes =
    type === 'xlsx'
      ? await buildExcelWorkbook(
          input.year,
          month,
          data,
          details,
          input.scopeLabel,
          {
            scopeLabel: input.scopeLabel,
            statusLabel: input.statusLabel,
            totalServiceCount: input.totalServiceCount,
            services: input.services,
          },
        )
      : await buildPdfDocument(
          title,
          input.subtitle,
          data,
          details,
          input.services,
        );
  return attachment(bytes, filename, type);
}
