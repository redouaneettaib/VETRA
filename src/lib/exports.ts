import ExcelJS from 'exceljs';
import { RUBRICS, rubricParentTitles } from './canevas';
import {
  calculate,
  columnLabel,
  deepSubItemRow,
  labelAt,
  tables,
  rowHeading,
  standaloneCategoryRow,
  subGroupRow,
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
import { formatReportStatus } from './status';

type Report = {
  year: number;
  month: number;
  status: string;
  revokedByRole?: string | null;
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
  isNational?: boolean;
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
  navyBanner: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF142D46' },
  } as ExcelJS.Fill,
  metaBand: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  } as ExcelJS.Fill,
  zebraRow: {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF8FAFC' },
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

function formatMainSheetScopeHeader(
  scopeName?: string,
  isNational?: boolean,
): string {
  const trimmed = (scopeName || '').trim();
  const national =
    Boolean(isNational) || /^périmètre national/i.test(trimmed);
  if (national) {
    return trimmed || 'Périmètre national · Ensemble des directions régionales';
  }
  if (!trimmed) return labelAt('A2');
  const cleanedRegional = trimmed.replace(
    /^Direction régionale\s*[·:-]\s*/i,
    '',
  );
  return `${labelAt('A2')} ${cleanedRegional}`;
}

function buildMainCanevasSheet(
  workbook: ExcelJS.Workbook,
  year: number,
  monthName: string,
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[],
  scopeName?: string,
  isNational?: boolean,
) {
  const sheet = workbook.addWorksheet('Rapport DPA nouveau canevas', {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.45,
        header: 0.25,
        footer: 0.25,
      },
    },
  });
  sheet.columns = [
    { width: 44 },
    { width: 28 },
    { width: 20 },
    { width: 20 },
    { width: 32 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 26 },
  ];

  // En-tête du rapport
  sheet.getCell('A1').value = labelAt('A1');
  sheet.getCell('A1').font = {
    name: 'Calibri',
    bold: true,
    size: 13,
    color: { argb: 'FFFFFFFF' },
  };
  sheet.getCell('A1').alignment = {
    horizontal: 'center',
    vertical: 'middle',
    wrapText: true,
  };
  sheet.mergeCells('A1:J1');
  for (let col = 1; col <= 10; col++) {
    const cell = sheet.getRow(1).getCell(col);
    cell.fill = FILL.navyBanner;
    cell.border = THIN_BORDER;
  }
  sheet.getRow(1).height = 28;

  sheet.getCell('A2').value = formatMainSheetScopeHeader(scopeName, isNational);
  sheet.getCell('A2').font = {
    name: 'Calibri',
    bold: true,
    size: 10.5,
    color: { argb: 'FF000000' },
  };
  sheet.getCell('A2').alignment = {
    horizontal: 'left',
    vertical: 'middle',
    wrapText: true,
  };
  sheet.mergeCells('A2:F3');
  for (let rowIdx = 2; rowIdx <= 3; rowIdx++) {
    for (let col = 1; col <= 6; col++) {
      const c = sheet.getRow(rowIdx).getCell(col);
      c.fill = FILL.metaBand;
      c.border = THIN_BORDER;
    }
  }

  sheet.getCell('G2').value = 'Mois';
  sheet.getCell('G2').font = {
    name: 'Calibri',
    bold: true,
    size: 10,
    color: { argb: 'FF000000' },
  };
  sheet.getCell('G2').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell('G2').fill = FILL.blueHead;
  sheet.getCell('G2').border = THIN_BORDER;

  sheet.getCell('H2').value = monthName.toLocaleUpperCase('fr-MA');
  sheet.getCell('H2').font = {
    name: 'Calibri',
    bold: true,
    size: 10,
    color: { argb: 'FF000000' },
  };
  sheet.getCell('H2').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell('H2').fill = FILL.metaBand;
  sheet.getCell('H2').border = THIN_BORDER;
  sheet.mergeCells('H2:J2');
  for (let col = 8; col <= 10; col++) {
    sheet.getRow(2).getCell(col).fill = FILL.metaBand;
    sheet.getRow(2).getCell(col).border = THIN_BORDER;
  }
  sheet.getRow(2).height = 21;

  sheet.getCell('G3').value = 'Année';
  sheet.getCell('G3').font = {
    name: 'Calibri',
    bold: true,
    size: 10,
    color: { argb: 'FF000000' },
  };
  sheet.getCell('G3').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell('G3').fill = FILL.blueHead;
  sheet.getCell('G3').border = THIN_BORDER;

  sheet.getCell('H3').value = year;
  sheet.getCell('H3').font = {
    name: 'Calibri',
    bold: true,
    size: 10,
    color: { argb: 'FF000000' },
  };
  sheet.getCell('H3').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.mergeCells('H3:J3');
  for (let col = 8; col <= 10; col++) {
    sheet.getRow(3).getCell(col).fill = FILL.metaBand;
    sheet.getRow(3).getCell(col).border = THIN_BORDER;
  }
  sheet.getRow(3).height = 21;
  sheet.getRow(4).height = 8;

  let r = 5;

  const addSectionTitle = (text: string, opts?: { green?: boolean; span?: number }) => {
    const row = sheet.getRow(r);
    row.getCell(1).value = text;
    row.getCell(1).font = {
      name: 'Calibri',
      bold: true,
      size: opts?.green ? 10.5 : 11,
      color: { argb: 'FF000000' },
    };
    row.getCell(1).alignment = { vertical: 'middle', wrapText: true };
    if (opts?.green) {
      const span = opts.span ?? 6;
      sheet.mergeCells(r, 1, r, span);
      for (let c = 1; c <= span; c++) {
        row.getCell(c).fill = FILL.greenBanner;
        row.getCell(c).border = THIN_BORDER;
      }
      row.height = 24;
    } else {
      row.height = 21;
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

      if (subGroupRow(srcRow)) {
        // Sous-groupe interne (ex: « Autres » dans la restauration sociale) : fond blanc, non fusionné comme catégorie séparée
        excelRow.getCell(1).value = labelAt('A' + srcRow);
        excelRow.getCell(1).font = { bold: true, underline: true, size: 10 };
        excelRow.getCell(1).alignment = {
          vertical: 'middle',
          horizontal: 'left',
          indent: 1,
          wrapText: true,
        };
        for (let c = 1; c <= cols.length; c++) {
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
      const isDeepSub = deepSubItemRow(srcRow);

      cols.forEach((col, i) => {
        const srcAddr = col + srcRow;
        const cell = excelRow.getCell(i + 1);
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: 'middle',
          wrapText: true,
          horizontal: editableSet.has(col) ? 'right' : 'left',
          ...(i === 0 && isDeepSub
            ? { indent: 2 }
            : i === 0 && isSub
              ? { indent: 1 }
              : {}),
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

  // === I.B : Points de vente (police noire lisible et uniforme) ===
  addSectionTitle(labelAt('A64'));
  addSectionTitle(labelAt('A65'));
  const ib1HeaderFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 10,
    bold: true,
    color: { argb: 'FF000000' },
  };
  const ib1LabelFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 10,
    bold: true,
    color: { argb: 'FF000000' },
  };
  const ib1ValueFont: Partial<ExcelJS.Font> = {
    name: 'Calibri',
    size: 10,
    color: { argb: 'FF000000' },
  };
  const ib1GroupRow = sheet.getRow(r);
  ib1GroupRow.height = 24;
  ib1GroupRow.getCell(2).value = 'Points de vente (PV) contrôlés';
  sheet.mergeCells(r, 2, r, 3);
  ib1GroupRow.getCell(5).value = 'Produits contrôlés';
  sheet.mergeCells(r, 5, r, 7);
  for (const col of [2, 3, 5, 6, 7]) {
    const c = ib1GroupRow.getCell(col);
    c.fill = FILL.greyHead;
    c.font = ib1HeaderFont;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  }
  r += 1;

  const ib1HeadRow = sheet.getRow(r);
  ib1HeadRow.height = 30;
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
    c.font = ib1HeaderFont;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  }
  r += 1;

  const ib1Start = r;
  for (let srcRow = 68; srcRow <= 78; srcRow++) {
    const row = sheet.getRow(r);
    row.height = 21;
    row.getCell(2).value = labelAt('D' + srcRow);
    row.getCell(2).font = ib1LabelFont;
    row.getCell(2).alignment = {
      horizontal: 'left',
      vertical: 'middle',
      wrapText: true,
    };
    row.getCell(2).border = THIN_BORDER;
    row.getCell(3).value = intOrNull(data['E' + srcRow]);
    row.getCell(3).font = ib1ValueFont;
    row.getCell(3).numFmt = '#,##0';
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(3).border = THIN_BORDER;

    row.getCell(5).value = labelAt('F' + srcRow);
    row.getCell(5).font = ib1LabelFont;
    row.getCell(5).alignment = {
      horizontal: 'left',
      vertical: 'middle',
      wrapText: true,
    };
    row.getCell(5).border = THIN_BORDER;
    row.getCell(6).value = intOrNull(data['G' + srcRow]);
    row.getCell(6).font = ib1ValueFont;
    row.getCell(6).numFmt = '#,##0';
    row.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(6).border = THIN_BORDER;
    row.getCell(7).value = intOrNull(data['H' + srcRow]);
    row.getCell(7).font = ib1ValueFont;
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
  sortiesCell.font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF000000' },
  };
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

  const RED_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFC00000' } },
    left: { style: 'thin', color: { argb: 'FFC00000' } },
    bottom: { style: 'thin', color: { argb: 'FFC00000' } },
    right: { style: 'thin', color: { argb: 'FFC00000' } },
  };
  const BLACK_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };
  const TOTAL_BLACK_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'medium', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };
  const GRAY_CAT_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD9D9D9' },
  };
  const YELLOW_TIAC_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFD966' },
  };

  ws.columns = [
    { width: 8 }, // A : Marché local (vertical) / début Type d'établissement
    { width: 16 }, // B : Contrôles PAOA (vertical) / fin Type d'établissement
    { width: 28 }, // C : Sous-catégorie / Nombre d'évaluations *
    { width: 44 }, // D : Indicateur du contrôle sanitaire / Nombre d'inspections **
    { width: 18 }, // E : Mois / Nombre de suspensions
    { width: 16 }, // F : Nombre de retraits
    { width: 18 }, // G : Nombre de rétablissements
    { width: 20 }, // H : Nombre d'agréments / autorisations
    { width: 22 }, // I : Nombre d'évaluations en vue d'agrément / autorisation
    { width: 20 }, // J : Nombre d'évaluations de suivi
  ];

  // Ligne 1 : période discrète au-dessus du tableau
  const periodCap =
    monthName.charAt(0).toLocaleUpperCase('fr-FR') + monthName.slice(1);
  ws.getRow(1).height = 18;
  const periodCell = ws.getCell('E1');
  periodCell.value = `${periodCap} ${year}`;
  periodCell.font = { italic: true, size: 9, color: { argb: 'FF475569' } };
  periodCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // === PARTIE 1 : TABLEAU DES INDICATEURS DU CONTRÔLE SANITAIRE (BORDURES ROUGES) ===
  const headRow = ws.getRow(2);
  headRow.height = 24;
  headRow.getCell(4).value = 'Indicateur du contrôle sanitaire';
  headRow.getCell(5).value = 'Mois';
  for (const col of [4, 5]) {
    const c = headRow.getCell(col);
    c.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = RED_BORDER;
  }

  // Formules Excel exactes sur les lignes de total de la partie 1 (indices 0..70 -> lignes 3..73)
  const indicatorFormulas: Record<number, string> = {
    7: 'SUM(E3:E6)',
    12: 'SUM(E8:E11)',
    15: 'SUM(E13:E14)',
    19: 'SUM(E17:E18)',
    40: 'SUM(E37:E39)',
    49: 'SUM(E46:E48)',
    71: 'E57+E58+E59+E60+E64+E65+E68+E70',
    72: 'E61+E62+E63+E66+E67+E69',
    73: 'E71+E72',
  };

  summary.indicators.forEach((item, idx) => {
    const rowNum = 3 + idx;
    const row = ws.getRow(rowNum);
    row.height = item.label.length > 48 ? 28 : 19;

    for (let col = 1; col <= 5; col++) {
      row.getCell(col).border = RED_BORDER;
    }

    const labelCell = row.getCell(4);
    labelCell.value = item.label;
    labelCell.font = {
      bold: true,
      size: 9.5,
      color: { argb: 'FF000000' },
    };
    labelCell.alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: true,
    };

    const valCell = row.getCell(5);
    const rounded = Math.round(item.value);
    const f = indicatorFormulas[rowNum];
    valCell.value = f ? { formula: f, result: rounded } : rounded;
    valCell.numFmt = '#,##0';
    valCell.font = {
      bold: Boolean(item.isTotal),
      size: 10,
      color: { argb: 'FF000000' },
    };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Cellules fusionnées verticales (colonnes A et B) — identiques au modèle officiel
  const verticalBlocks: [number, number, number, number, string, number][] = [
    [3, 1, 36, 1, 'Marché local', 90],
    [
      3,
      2,
      25,
      2,
      'Contrôles des PAOA au niveau du marché local (établissement de production, entrepôts…)',
      90,
    ],
    [26, 2, 36, 2, 'Contrôles des PAOA au niveau des points de vente', 90],
    [37, 1, 45, 2, "Contrôles à l'export", 90],
    [46, 1, 56, 2, "Contrôles à l'importation", 90],
    [
      57,
      1,
      73,
      3,
      'Plans de contrôle et de surveillance des PAOA et ALA',
      0,
    ],
  ];

  for (const [r1, c1, r2, c2, text, rotation] of verticalBlocks) {
    ws.mergeCells(r1, c1, r2, c2);
    const cell = ws.getRow(r1).getCell(c1);
    cell.value = text;
    cell.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
      ...(rotation ? { textRotation: rotation } : {}),
    };
    for (let rr = r1; rr <= r2; rr++) {
      for (let cc = c1; cc <= c2; cc++) {
        ws.getRow(rr).getCell(cc).border = RED_BORDER;
      }
    }
  }

  // Cellules fusionnées horizontales de sous-catégories (colonne C) — identiques au modèle officiel
  const subCatBlocks: [number, number, string][] = [
    [
      3,
      12,
      'Quantités contrôlées des PAOA au niveau du marché local (établissement de production, entrepôts…)',
    ],
    [13, 16, 'Nombre de sorties de contrôle'],
    [17, 19, 'Certification sanitaire au marché local'],
    [20, 25, 'Nombre de PV'],
    [26, 27, 'Quantités contrôlées des PAOA au niveau des points de vente'],
    [28, 29, 'Nombre de sorties'],
    [30, 36, 'Nombre de PV'],
    [37, 40, "Quantités contrôlées à l'export"],
    [41, 45, "Certification à l'export"],
    [46, 49, "Quantités contrôlées à l'import"],
    [50, 56, "Certification à l'import"],
  ];

  for (const [r1, r2, text] of subCatBlocks) {
    ws.mergeCells(r1, 3, r2, 3);
    const cell = ws.getRow(r1).getCell(3);
    cell.value = text;
    cell.font = { bold: true, size: 9.5, color: { argb: 'FF000000' } };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    for (let rr = r1; rr <= r2; rr++) {
      ws.getRow(rr).getCell(3).border = RED_BORDER;
    }
  }

  // === PARTIE 2 : TABLEAU SUIVI ET AGRÉMENT DES ÉTABLISSEMENTS (II.A + II.B) ===
  let r = 76;
  const estHeaders = [
    "Type d'établissement",
    "Nombre d'évaluations *",
    "Nombre d'inspections **",
    'Nombre de suspensions',
    'Nombre de retraits',
    'Nombre de rétablissements',
    "Nombre d'agréments / autorisations",
    "Nombre d'évaluations en vue d'agrément / autorisation",
    "Nombre d'évaluations de suivi",
  ];
  const h2 = ws.getRow(r);
  h2.height = 36;
  h2.getCell(1).value = estHeaders[0];
  ws.mergeCells(r, 1, r, 2);
  for (let i = 1; i < estHeaders.length; i++) {
    h2.getCell(i + 2).value = estHeaders[i];
  }
  for (let col = 1; col <= 10; col++) {
    const c = h2.getCell(col);
    c.font = { bold: true, size: 9.5, color: { argb: 'FF000000' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = BLACK_BORDER;
  }
  r += 1;

  const estDataRows: number[] = [];
  for (const est of summary.establishments) {
    const row = ws.getRow(r);
    if (est.isHeading) {
      row.height = 21;
      row.getCell(1).value = est.label;
      ws.mergeCells(r, 1, r, 10);
      for (let col = 1; col <= 10; col++) {
        const c = row.getCell(col);
        c.fill = GRAY_CAT_FILL;
        c.font = {
          bold: true,
          underline: true,
          size: 9.5,
          color: { argb: 'FF000000' },
        };
        c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        c.border = BLACK_BORDER;
      }
      r += 1;
      continue;
    }

    row.height = est.label.length > 36 ? 26 : 20;
    row.getCell(1).value = est.label;
    ws.mergeCells(r, 1, r, 2);

    const nums = [
      Math.round(est.evaluations),
      Math.round(est.inspections),
      Math.round(est.suspensions),
      Math.round(est.retraits),
      Math.round(est.retablissements),
      Math.round(est.agrements),
      Math.round(est.evaluationsAgrement),
      Math.round(est.evaluationsSuivi),
    ];

    if (est.isTotal) {
      for (let i = 0; i < nums.length; i++) {
        const colIdx = i + 3;
        const colL = colLetter(colIdx);
        const formula = estDataRows.length
          ? estDataRows.map((rn) => `${colL}${rn}`).join('+')
          : '0';
        const c = row.getCell(colIdx);
        c.value = { formula, result: nums[i] };
        c.numFmt = '#,##0';
      }
      for (let col = 1; col <= 10; col++) {
        const c = row.getCell(col);
        c.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
        c.border = TOTAL_BLACK_BORDER;
        c.alignment = {
          vertical: 'middle',
          horizontal: col <= 2 ? 'left' : 'right',
          wrapText: true,
        };
      }
    } else {
      estDataRows.push(r);
      for (let i = 0; i < nums.length; i++) {
        const c = row.getCell(i + 3);
        c.value = nums[i];
        c.numFmt = '#,##0';
      }
      for (let col = 1; col <= 10; col++) {
        const c = row.getCell(col);
        c.border = BLACK_BORDER;
        c.font = est.isTopLevel
          ? {
              bold: true,
              underline: col <= 2,
              size: 9.5,
              color: { argb: 'FF000000' },
            }
          : { size: 9.5, color: { argb: 'FF000000' } };
        c.alignment = {
          vertical: 'middle',
          wrapText: true,
          horizontal: col <= 2 ? 'left' : 'right',
          ...(col === 1 && !est.isTopLevel ? { indent: 1 } : {}),
        };
      }
    }
    r += 1;
  }

  // === PARTIE 3 : FOYERS DES TOXI-INFECTIONS ALIMENTAIRES COLLECTIVES (TIAC) — BANDEAU JAUNE ===
  r += 2;
  const tiacTitleRow = ws.getRow(r);
  tiacTitleRow.height = 20;
  tiacTitleRow.getCell(1).value =
    'Foyers des toxi-infections alimentaires collectives (TIAC) :';
  tiacTitleRow.getCell(1).font = {
    bold: true,
    size: 10,
    color: { argb: 'FF000000' },
  };
  ws.mergeCells(r, 1, r, 5);
  r += 1;

  const h3 = ws.getRow(r);
  h3.height = 28;
  h3.getCell(1).value = 'Nombre de foyers de TIAC *';
  ws.mergeCells(r, 1, r, 2);
  h3.getCell(3).value = 'Nombre de personnes intoxiquées déclarées';
  h3.getCell(4).value = 'Nombre de TIAC alertées / CLVS';
  h3.getCell(5).value = 'Lieu de la TIAC (Province)';
  for (let col = 1; col <= 5; col++) {
    const c = h3.getCell(col);
    c.fill = YELLOW_TIAC_FILL;
    c.font = { bold: true, size: 9.5, color: { argb: 'FF000000' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = BLACK_BORDER;
  }
  r += 1;

  const tiacValRow = ws.getRow(r);
  tiacValRow.height = 22;
  tiacValRow.getCell(1).value = Math.round(summary.tiac.foyers);
  ws.mergeCells(r, 1, r, 2);
  tiacValRow.getCell(3).value = Math.round(summary.tiac.personnesIntoxiquees);
  tiacValRow.getCell(4).value = Math.round(summary.tiac.tiacAlertees);
  tiacValRow.getCell(5).value = summary.tiac.provinces;
  for (let col = 1; col <= 5; col++) {
    const c = tiacValRow.getCell(col);
    c.fill = YELLOW_TIAC_FILL;
    c.font = { bold: true, size: 10, color: { argb: 'FF000000' } };
    c.border = BLACK_BORDER;
    c.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    if (col <= 4) c.numFmt = '#,##0';
  }
  r += 1;

  const noteRow = ws.getRow(r);
  noteRow.getCell(1).value = '* Un foyer de TIAC = une alerte TIAC';
  noteRow.getCell(1).font = {
    italic: true,
    size: 9,
    color: { argb: 'FF000000' },
  };
  ws.mergeCells(r, 1, r, 5);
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
    isNational?: boolean;
    services: ConsolidatedServiceItem[];
  },
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ONSSA – e-Reporting / Reporting DPA';
  workbook.calcProperties.fullCalcOnLoad = true;

  // Feuille 1 : Rapport DPA nouveau canevas (100 % fidèle au nouveau canevas officiel)
  buildMainCanevasSheet(
    workbook,
    year,
    monthName,
    data,
    details,
    scopeName,
    consolidatedMeta?.isNational,
  );

  // Feuille 2 : Indicateurs DPA
  appendDpaIndicatorsSheet(workbook, monthName, year, data, details);
  const dpaSheet = workbook.getWorksheet('Indicateurs DPA');
  if (dpaSheet) {
    dpaSheet.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.45,
        header: 0.25,
        footer: 0.25,
      },
    };
  }

  if (consolidatedMeta) {
    const summary = workbook.addWorksheet('Périmètre consolidé', {
      views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      },
    });
    summary.columns = [
      { header: 'Direction régionale', width: 30 },
      { header: 'Division vétérinaire', width: 30 },
      { header: 'Service vétérinaire', width: 42 },
      { header: 'Type', width: 20 },
      { header: 'Statut', width: 18 },
    ];
    const headRow = summary.getRow(1);
    headRow.height = 26;
    for (let col = 1; col <= 5; col++) {
      const c = headRow.getCell(col);
      c.fill = FILL.tealHead;
      c.font = {
        name: 'Calibri',
        bold: true,
        size: 10.5,
        color: { argb: 'FFFFFFFF' },
      };
      c.alignment = {
        horizontal: col === 5 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
      c.border = THIN_BORDER;
    }
    const sorted = [...consolidatedMeta.services].sort(
      (a, b) =>
        a.regionName.localeCompare(b.regionName, 'fr') ||
        a.serviceName.localeCompare(b.serviceName, 'fr'),
    );
    sorted.forEach((item, idx) => {
      const row = summary.addRow([
        item.regionName,
        item.divisionName,
        item.serviceName,
        item.serviceKind === 'FRONTALIER'
          ? 'Service frontalier'
          : 'Service provincial',
        formatReportStatus(item.status, item.revokedByRole),
      ]);
      row.height = 20;
      for (let col = 1; col <= 5; col++) {
        const c = row.getCell(col);
        c.font = {
          name: 'Calibri',
          size: 10,
          bold: col === 5,
          color: { argb: 'FF000000' },
        };
        c.alignment = {
          horizontal: col === 5 ? 'center' : 'left',
          vertical: 'middle',
          wrapText: true,
        };
        if (idx % 2 === 1) c.fill = FILL.zebraRow;
        c.border = LIGHT_BORDER;
      }
    });
    summary.addRow([]);
    const footerRow = summary.addRow([
      'Périmètre',
      consolidatedMeta.scopeLabel,
      'Filtre d’état',
      consolidatedMeta.statusLabel,
      `${sorted.length}/${consolidatedMeta.totalServiceCount} services`,
    ]);
    footerRow.height = 24;
    for (let col = 1; col <= 5; col++) {
      const c = footerRow.getCell(col);
      c.fill = FILL.tealSub;
      c.font = {
        name: 'Calibri',
        bold: true,
        size: 10,
        color: { argb: 'FF000000' },
      };
      c.alignment = {
        horizontal: col === 5 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
      c.border = THIN_BORDER;
    }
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
        formatReportStatus(item.status, item.revokedByRole),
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
          !subGroupRow(row) &&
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
            formatReportStatus(report.status, report.revokedByRole),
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
  const isNational =
    input.isNational ?? /^périmètre national/i.test(input.scopeLabel.trim());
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
            isNational,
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
