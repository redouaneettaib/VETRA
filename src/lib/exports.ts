import ExcelJS from 'exceljs';
import path from 'node:path';
import { CANEVAS, RUBRICS } from './canevas';
import {
  calculate,
  columnLabel,
  labelAt,
  tables,
  rowHeading,
  dynamicFields,
  formulas,
  numericCells,
  readNumber,
} from './forms';
import { computeDpaIndicators } from './dpa-indicators';

type Report = {
  year: number;
  month: number;
  status: string;
  data: unknown;
  service: { name: string; kind: string };
};
import { attachment, pdfTables } from './pdf-tables';
import { format } from './analytics';
import {
  aggregateReportsData,
  type ConsolidatedServiceItem,
} from './consolidated-export';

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

function rowNumberOf(address: string): number {
  return Number(/\d+$/.exec(address)?.[0] ?? 0);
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

function insertStyledRowsInSheet(
  sheet: ExcelJS.Worksheet,
  insertAt: number,
  count: number,
  templateRowNumber: number,
  styleColumnCount: number,
) {
  if (count <= 0) return;

  // 1. Capture and unmerge any merged ranges at or below insertAt
  const existingMerges = [...(sheet.model.merges ?? [])];
  const shiftedMerges: string[] = [];
  for (const ref of existingMerges) {
    const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref);
    if (!match) continue;
    const [, col1, topStr, col2, bottomStr] = match;
    const top = Number(topStr);
    const bottom = Number(bottomStr);
    if (bottom < insertAt) continue;
    sheet.unMergeCells(ref);
    const newTop = top >= insertAt ? top + count : top;
    const newBottom = bottom >= insertAt ? bottom + count : bottom;
    shiftedMerges.push(`${col1}${newTop}:${col2}${newBottom}`);
  }

  // 2. Capture template row styles & heights for rows at/below insertAt
  const templateRow = sheet.getRow(templateRowNumber);
  const templateHeight = templateRow.height;
  const templateStyles: Partial<ExcelJS.Style>[] = [];
  for (let col = 1; col <= styleColumnCount; col++) {
    templateStyles.push(structuredClone(templateRow.getCell(col).style));
  }
  const shiftedHeights = new Map<number, number>();
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber >= insertAt && row.height !== undefined) {
      shiftedHeights.set(rowNumber + count, row.height);
    }
  });

  // 3. Splice blank rows into the worksheet
  sheet.spliceRows(
    insertAt,
    0,
    ...Array.from({ length: count }, () => []),
  );

  // 4. Apply template height and borders/fonts/styles to each newly inserted row
  for (let offset = 0; offset < count; offset++) {
    const row = sheet.getRow(insertAt + offset);
    if (templateHeight !== undefined) row.height = templateHeight;
    for (let col = 1; col <= styleColumnCount; col++) {
      row.getCell(col).style = structuredClone(templateStyles[col - 1]);
    }
  }
  for (const [rowNum, height] of shiftedHeights) {
    sheet.getRow(rowNum).height = height;
  }

  // 5. Re-apply shifted merged ranges
  for (const ref of shiftedMerges) {
    sheet.mergeCells(ref);
  }

  // 6. Shift row references inside all formulas
  sheet.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const val = cell.value;
      if (
        val &&
        typeof val === 'object' &&
        'formula' in val &&
        typeof val.formula === 'string'
      ) {
        cell.value = {
          ...val,
          formula: shiftFormulaRows(val.formula, insertAt, count),
        };
      }
    });
  });

  // 7. Shift printArea if defined on the template
  if (sheet.pageSetup?.printArea) {
    sheet.pageSetup.printArea = shiftFormulaRows(
      sheet.pageSetup.printArea,
      insertAt,
      count,
    );
  }
}

function writeDynamicRowValues(
  row: ExcelJS.Row,
  fields: { label: string; kind: 'number' | 'text' | 'date' }[],
  values: unknown[],
) {
  fields.forEach((field, j) => {
    const value = values[j];
    const cell = row.getCell(j + 1);
    if (field.kind === 'number') {
      const num = readNumber(value);
      cell.value = num === undefined ? null : Math.round(num);
    } else if (
      field.kind === 'date' &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(value))
    ) {
      cell.value = new Date(String(value) + 'T00:00:00Z');
      cell.style = { ...cell.style, numFmt: 'dd/mm/yyyy' };
    } else {
      cell.value = value === undefined || value === '' ? null : String(value);
    }
  });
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

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF075456' },
  };
  const subHeaderFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE6F2F2' },
  };
  const totalFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  // Titre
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
    'Valeur (Mois)',
  ]);
  h1.height = 26;
  for (let col = 1; col <= 4; col++) {
    const c = h1.getCell(col);
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', wrapText: true };
    c.border = thinBorder;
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
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: col === 4 ? 'right' : 'left',
      };
      if (item.isTotal) {
        c.fill = totalFill;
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
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = {
      vertical: 'middle',
      horizontal: col === 1 ? 'left' : 'center',
      wrapText: true,
    };
    c.border = thinBorder;
  }

  for (const est of summary.establishments) {
    if (est.isHeading) {
      const r = ws.addRow([est.label]);
      ws.mergeCells(r.number, 1, r.number, 9);
      for (let col = 1; col <= 9; col++) {
        const c = r.getCell(col);
        c.fill = subHeaderFill;
        c.font = { bold: true, color: { argb: 'FF0F172A' } };
        c.border = thinBorder;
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
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: col === 1 ? 'left' : 'right',
      };
      if (est.isTotal) {
        c.fill = totalFill;
        c.font = { bold: true };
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
    c.fill = headerFill;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = thinBorder;
  }

  const tiacRow = ws.addRow([
    Math.round(summary.tiac.foyers),
    Math.round(summary.tiac.personnesIntoxiquees),
    Math.round(summary.tiac.tiacAlertees),
    summary.tiac.provinces,
  ]);
  for (let col = 1; col <= 4; col++) {
    const c = tiacRow.getCell(col);
    c.border = thinBorder;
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
  consolidatedMeta?: {
    scopeLabel: string;
    statusLabel: string;
    totalServiceCount: number;
    services: ConsolidatedServiceItem[];
  },
) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(
    path.join(process.cwd(), 'canevas_CASA_original.xlsx'),
  );
  const sheet = workbook.getWorksheet('CASA');
  if (!sheet) throw Error('Feuille CASA introuvable');
  sheet.getCell('H2').value = monthName.toLocaleUpperCase('fr-MA');
  sheet.getCell('H3').value = year;
  sheet.eachRow((row) =>
    row.eachCell((cell) => {
      if (cell.type === ExcelJS.ValueType.Number && cell.address !== 'H3')
        cell.value = null;
    }),
  );

  // Synchroniser les intitulés corrigés (orthographe + majuscules) et les nouveaux en-têtes (B89, II.A C..F) sur CASA
  for (const rowObj of CANEVAS) {
    if (rowObj.row > 310) continue;
    for (const [address, text] of Object.entries(rowObj.cells)) {
      if (typeof text !== 'string' || !text.trim()) continue;
      if (address === 'H2' || address === 'H3') continue;
      sheet.getCell(address).value = text;
    }
  }

  // Appliquer les styles sur la ligne 89 (PV adressés au parquet) et sur les colonnes C..F de II.A (lignes 125..153)
  sheet.getCell('A89').style = structuredClone(sheet.getCell('A87').style);
  sheet.getCell('B89').style = structuredClone(sheet.getCell('B87').style);
  for (let r = 125; r <= 153; r++) {
    const baseStyle = sheet.getCell('B' + r).style;
    for (const col of ['C', 'D', 'E', 'F']) {
      sheet.getCell(col + r).style = structuredClone(baseStyle);
    }
  }

  for (const [address] of numericCells) {
    if (rowNumberOf(address) > 310) continue;
    const num = readNumber(data[address]);
    sheet.getCell(address).value = num === undefined ? null : Math.round(num);
  }
  for (const address of ['K306', 'L306', 'M306'])
    sheet.getCell(address).value = null;
  for (const [address, formula] of Object.entries(formulas)) {
    if (rowNumberOf(address) > 319) continue;
    // Sur la feuille CASA, ne référencer que les lignes <= 319 dans la formule Excel pour éviter les références hors tableau
    const casaFormula = formula.replace(/\+[A-Z](?:32[23]|3[3-5]\d)/g, '');
    sheet.getCell(address).value = {
      formula: casaFormula,
      result: Math.round(calculate(address, data) ?? 0),
    };
  }
  workbook.calcProperties.fullCalcOnLoad = true;

  // I.D (TIAC) : toutes les lignes sont insérées directement dans le tableau de la feuille CASA
  const tiacFields = dynamicFields['I.D'] ?? [];
  const tiacRows = details.filter(
    (item) => item?.rubric === 'I.D' && Array.isArray(item.values),
  );
  const tiacExtraRows = Math.max(0, tiacRows.length - 1);
  if (tiacExtraRows > 0) {
    insertStyledRowsInSheet(
      sheet,
      121,
      tiacExtraRows,
      120,
      tiacFields.length || 4,
    );
  }
  tiacRows.forEach((item, index) => {
    writeDynamicRowValues(sheet.getRow(120 + index), tiacFields, item.values!);
  });

  // II.C (Retraits / Rappels) : coordonnées ajustées si des lignes TIAC ont été insérées au-dessus
  const retraitFields = dynamicFields['II.C'] ?? [];
  const retraitRows = details.filter(
    (item) => item?.rubric === 'II.C' && Array.isArray(item.values),
  );
  const retraitStaticRows = [167 + tiacExtraRows, 168 + tiacExtraRows];
  retraitRows.slice(0, retraitStaticRows.length).forEach((item, index) => {
    writeDynamicRowValues(
      sheet.getRow(retraitStaticRows[index]),
      retraitFields,
      item.values!,
    );
  });
  if (retraitRows.length) {
    const totalRowNumber = 169 + tiacExtraRows;
    for (const col of [0, 2, 7, 8, 9]) {
      const values = retraitRows
        .map((item) => readNumber(item.values![col]))
        .filter((value) => value !== undefined);
      sheet.getRow(totalRowNumber).getCell(col + 1).value = values.length
        ? Math.round(values.reduce((a, b) => a + b, 0))
        : null;
    }
  }
  if (retraitRows.length > retraitStaticRows.length) {
    const extra = workbook.addWorksheet('Retraits complémentaires');
    extra.columns = retraitFields.map((field) => ({
      header: field.label,
      width: 30,
    }));
    extra.getRow(1).font = { bold: true };
    extra.getRow(1).alignment = { wrapText: true };
    extra.views = [{ state: 'frozen', ySplit: 1 }];
    for (const item of retraitRows.slice(retraitStaticRows.length))
      extra.addRow(
        retraitFields.map((field, index) => {
          if (field.kind === 'number') {
            const num = readNumber(item.values![index]);
            return num === undefined ? null : Math.round(num);
          }
          return String(item.values![index] ?? '');
        }),
      );
  }

  // Feuille 2 : Indicateurs DPA (synthèse complète du nouveau canevas)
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
      ? await buildExcelWorkbook(report.year, month, data, details)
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
      ? await buildExcelWorkbook(input.year, month, data, details, {
          scopeLabel: input.scopeLabel,
          statusLabel: input.statusLabel,
          totalServiceCount: input.totalServiceCount,
          services: input.services,
        })
      : await buildPdfDocument(
          title,
          input.subtitle,
          data,
          details,
          input.services,
        );
  return attachment(bytes, filename, type);
}
