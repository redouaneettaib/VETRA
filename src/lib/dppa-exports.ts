import ExcelJS from 'exceljs';
import { formatHorizonLabel } from './analytics';
import type { ConsolidatedServiceItem } from './consolidated-export';
import {
  dppaRubricLabels,
  formatDeltaPct,
  formatDppa,
  formatVariationLabel,
  type DppaAnalysis,
} from './dppa-analytics';
import {
  renderColumnComboChartSvg,
  renderHorizontalBarChartSvg,
  renderTrendChartSvg,
  svgToPngBuffer,
} from './bi-charts-svg';
import { DPPA_SECTION_TITLES } from './dppa-canevas';
import {
  calculateDppa,
  dppaDynamicRowsForRubric,
  dppaFields,
  DPPA_I_CERTS,
  DPPA_I_SITES,
  DPPA_I_SPECIES,
  DPPA_II_FIELDS,
  DPPA_III_DYNAMIC_FIELDS,
  DPPA_IVB_ROWS,
  DPPA_IX_ROWS,
  DPPA_V_BLOCKS,
  DPPA_V_COLS,
  DPPA_VI_DESTINATIONS,
  DPPA_VI_ROWS,
  DPPA_VII_ROWS,
  DPPA_VIII_ROWS,
  DPPA_X_ROWS,
  formatDppaValue,
  readDppaNumber,
} from './dppa-forms';
import { buildDppaSynthesis } from './dppa-indicators';
import { attachment, pdfTables, type PdfKpiCard } from './pdf-tables';
import { formatReportStatus } from './status';

type DppaReport = {
  year: number;
  month: number;
  status: string;
  revokedByRole?: string | null;
  data: unknown;
  service: { name: string; kind: string };
};

type DppaConsolidatedReportInput = {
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

const DPPA_PALETTE = [
  '#0369A1',
  '#0B6E69',
  '#1D4ED8',
  '#D97706',
  '#BE123C',
  '#4F46E5',
];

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

function solidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function safeCell(value: unknown): string {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function monthNameFr(year: number, month: number): string {
  return new Intl.DateTimeFormat('fr-MA', {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function numVal(
  data: Record<string, unknown>,
  key: string,
  kind: 'decimal' | 'integer' = 'decimal',
): number | null {
  const raw = calculateDppa(key, data);
  if (raw === undefined) return null;
  return kind === 'integer' ? Math.round(raw) : round2(raw);
}

export function aggregateDppaReportsData(
  reports: { data: unknown }[],
): Record<string, unknown> {
  const sums: Record<string, number> = {};
  const tables: { rubric: string; values: unknown[] }[] = [];

  for (const report of reports) {
    if (
      !report.data ||
      typeof report.data !== 'object' ||
      Array.isArray(report.data)
    ) {
      continue;
    }
    const raw = report.data as Record<string, unknown>;
    for (const [key, field] of dppaFields) {
      if (field.kind === 'text') continue;
      const val = readDppaNumber(raw[key]);
      if (val === undefined) continue;
      sums[key] =
        field.kind === 'integer'
          ? Math.round((sums[key] ?? 0) + val)
          : round2((sums[key] ?? 0) + val);
    }
    if (Array.isArray(raw.__tables)) {
      for (const entry of raw.__tables) {
        if (
          entry &&
          typeof entry === 'object' &&
          typeof (entry as { rubric?: unknown }).rubric === 'string' &&
          Array.isArray((entry as { values?: unknown }).values)
        ) {
          tables.push({
            rubric: (entry as { rubric: string }).rubric,
            values: (entry as { values: unknown[] }).values,
          });
        }
      }
    }
  }

  // Merge non-empty Section VIII text notes when aggregating
  const out: Record<string, unknown> = { ...sums };
  for (const row of DPPA_VIII_ROWS) {
    const key = `VIII_${row.id}_nature`;
    const notes = new Set<string>();
    for (const report of reports) {
      if (
        report.data &&
        typeof report.data === 'object' &&
        !Array.isArray(report.data)
      ) {
        const txt = String(
          (report.data as Record<string, unknown>)[key] ?? '',
        ).trim();
        if (txt) notes.add(txt);
      }
    }
    if (notes.size > 0) {
      out[key] = [...notes].join(' ; ');
    }
  }
  if (tables.length) {
    out.__tables = tables;
  }
  return out;
}

function buildDppaCanevasWorksheet(
  workbook: ExcelJS.Workbook,
  year: number,
  monthName: string,
  data: Record<string, unknown>,
  scopeName: string,
) {
  const sheet = workbook.addWorksheet('Rapport mensuel DPPA', {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  sheet.columns = [
    { width: 38 },
    { width: 22 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
  ];

  // Header matching official DPPA layout
  sheet.mergeCells('A1:K1');
  sheet.getRow(1).height = 28;
  const h1 = sheet.getCell('A1');
  h1.value =
    "Rapport mensuel synthétique des activités de contrôle sanitaire des Produits de la Pêche et de l'Aquaculture";
  h1.font = {
    name: 'Calibri',
    bold: true,
    size: 13,
    color: { argb: 'FF0F172A' },
  };
  h1.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 1; c <= 11; c++) {
    sheet.getRow(1).getCell(c).fill = solidFill('FF38BDF8');
    sheet.getRow(1).getCell(c).border = THIN_BORDER;
  }

  sheet.mergeCells('A2:F3');
  sheet.getCell('A2').value = safeCell(`DPPA · ${scopeName}`);
  sheet.getCell('A2').font = { name: 'Calibri', bold: true, size: 11 };
  sheet.getCell('A2').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  for (let rIdx = 2; rIdx <= 3; rIdx++) {
    for (let c = 1; c <= 6; c++) {
      sheet.getRow(rIdx).getCell(c).fill = solidFill('FFE0F2FE');
      sheet.getRow(rIdx).getCell(c).border = THIN_BORDER;
    }
  }

  sheet.getCell('G2').value = 'Mois';
  sheet.getCell('G2').font = { bold: true };
  sheet.getCell('G2').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell('G2').fill = solidFill('FFBAE6FD');
  sheet.getCell('G2').border = THIN_BORDER;
  sheet.mergeCells('H2:K2');
  sheet.getCell('H2').value = monthName.toLocaleUpperCase('fr-FR');
  sheet.getCell('H2').font = { bold: true };
  sheet.getCell('H2').alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 8; c <= 11; c++) {
    sheet.getRow(2).getCell(c).fill = solidFill('FFF8FAFC');
    sheet.getRow(2).getCell(c).border = THIN_BORDER;
  }

  sheet.getCell('G3').value = 'Année';
  sheet.getCell('G3').font = { bold: true };
  sheet.getCell('G3').alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell('G3').fill = solidFill('FFBAE6FD');
  sheet.getCell('G3').border = THIN_BORDER;
  sheet.mergeCells('H3:K3');
  sheet.getCell('H3').value = year;
  sheet.getCell('H3').font = { bold: true };
  sheet.getCell('H3').alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 8; c <= 11; c++) {
    sheet.getRow(3).getCell(c).fill = solidFill('FFF8FAFC');
    sheet.getRow(3).getCell(c).border = THIN_BORDER;
  }

  let r = 5;
  const addBanner = (title: string, bgArgb: string, span = 11) => {
    const row = sheet.getRow(r);
    row.height = 24;
    sheet.mergeCells(r, 1, r, span);
    row.getCell(1).value = title;
    row.getCell(1).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
    row.getCell(1).alignment = { vertical: 'middle', indent: 1 };
    for (let c = 1; c <= span; c++) {
      row.getCell(c).fill = solidFill(bgArgb);
      row.getCell(c).border = THIN_BORDER;
    }
    r += 1;
  };

  const setNum = (
    cell: ExcelJS.Cell,
    val: number | null,
    kind: 'decimal' | 'integer',
    bold = false,
    fillArgb?: string,
  ) => {
    cell.value = val;
    cell.numFmt = kind === 'integer' ? '#,##0' : '#,##0.00';
    cell.font = { bold, size: 10 };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    cell.border = THIN_BORDER;
    if (fillArgb) cell.fill = solidFill(fillArgb);
  };

  // SECTION I
  addBanner(DPPA_SECTION_TITLES.I, 'FFCBD5E1', 9);
  const s1H1 = sheet.getRow(r);
  s1H1.height = 22;
  s1H1.getCell(1).value = 'Site de commercialisation';
  sheet.mergeCells(r, 1, r + 1, 1);
  s1H1.getCell(2).value = 'Quantité de produits en Tonne';
  sheet.mergeCells(r, 2, r, 9);
  for (let c = 1; c <= 9; c++) {
    s1H1.getCell(c).fill = solidFill('FFDBEAFE');
    s1H1.getCell(c).font = { bold: true, size: 10 };
    s1H1.getCell(c).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    s1H1.getCell(c).border = THIN_BORDER;
  }
  r += 1;

  const s1H2 = sheet.getRow(r);
  s1H2.height = 26;
  let col = 2;
  for (const sp of DPPA_I_SPECIES) {
    s1H2.getCell(col).value = `${sp.label}\nInspectées`;
    s1H2.getCell(col + 1).value = `${sp.label}\nSaisies`;
    col += 2;
  }
  for (let c = 2; c <= 9; c++) {
    s1H2.getCell(c).fill = solidFill('FFE0F2FE');
    s1H2.getCell(c).font = { bold: true, size: 9.5 };
    s1H2.getCell(c).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    s1H2.getCell(c).border = THIN_BORDER;
  }
  r += 1;

  for (const site of DPPA_I_SITES) {
    const row = sheet.getRow(r);
    row.height = 20;
    row.getCell(1).value = site.label;
    row.getCell(1).font = { bold: true, size: 10 };
    row.getCell(1).border = THIN_BORDER;
    let c = 2;
    for (const sp of DPPA_I_SPECIES) {
      setNum(row.getCell(c++), numVal(data, `I_${site.id}_${sp.id}_insp`, 'decimal'), 'decimal');
      setNum(row.getCell(c++), numVal(data, `I_${site.id}_${sp.id}_sais`, 'decimal'), 'decimal');
    }
    r += 1;
  }

  const s1Tot = sheet.getRow(r);
  s1Tot.height = 21;
  s1Tot.getCell(1).value = 'Total Par Catégorie (T)';
  s1Tot.getCell(1).font = { bold: true };
  s1Tot.getCell(1).fill = solidFill('FFDBEAFE');
  s1Tot.getCell(1).border = THIN_BORDER;
  col = 2;
  for (const sp of DPPA_I_SPECIES) {
    setNum(s1Tot.getCell(col++), numVal(data, `I_tot_${sp.id}_insp`, 'decimal'), 'decimal', true, 'FFDBEAFE');
    setNum(s1Tot.getCell(col++), numVal(data, `I_tot_${sp.id}_sais`, 'decimal'), 'decimal', true, 'FFDBEAFE');
  }
  r += 1;

  for (const [key, label] of [
    ['I_total_inspecte', 'Total Inspecté (T)'],
    ['I_total_saisie', 'Total Saisie (T)'],
  ] as const) {
    const row = sheet.getRow(r++);
    row.height = 20;
    row.getCell(1).value = label;
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 9);
    setNum(row.getCell(2), numVal(data, key, 'decimal'), 'decimal', true, 'FFFEF08A');
    for (let c = 3; c <= 9; c++) {
      row.getCell(c).fill = solidFill('FFFEF08A');
      row.getCell(c).border = THIN_BORDER;
    }
  }

  for (const cert of DPPA_I_CERTS) {
    const row = sheet.getRow(r++);
    row.height = 22;
    row.getCell(1).value = cert.label;
    row.getCell(1).font = { bold: true, size: 9.5 };
    row.getCell(1).fill = solidFill('FFE2E8F0');
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 9);
    setNum(row.getCell(2), numVal(data, cert.key, 'integer'), 'integer');
    for (let c = 3; c <= 9; c++) row.getCell(c).border = THIN_BORDER;
  }
  {
    const row = sheet.getRow(r++);
    row.height = 21;
    row.getCell(1).value = 'Total des certificats /Rapports/Attestations';
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 9);
    setNum(row.getCell(2), numVal(data, 'I_cert_total', 'integer'), 'integer', true, 'FFFEF08A');
    for (let c = 3; c <= 9; c++) {
      row.getCell(c).fill = solidFill('FFFEF08A');
      row.getCell(c).border = THIN_BORDER;
    }
  }
  r += 1;

  // SECTION II
  addBanner(DPPA_SECTION_TITLES.II, 'FF99F6E4', 7);
  const s2H = sheet.getRow(r++);
  s2H.height = 32;
  DPPA_II_FIELDS.forEach((f, idx) => {
    const c = s2H.getCell(idx + 1);
    c.value = f.label;
    c.font = { bold: true, size: 9 };
    c.fill = solidFill('FFCCFBF1');
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  const s2V = sheet.getRow(r++);
  s2V.height = 22;
  DPPA_II_FIELDS.forEach((f, idx) => {
    setNum(s2V.getCell(idx + 1), numVal(data, f.key, f.kind), f.kind, true);
  });
  r += 1;

  // SECTION III
  addBanner(DPPA_SECTION_TITLES.III, 'FFFDBA74', 8);
  const s3H = sheet.getRow(r++);
  s3H.height = 30;
  DPPA_III_DYNAMIC_FIELDS.forEach((f, idx) => {
    const c = s3H.getCell(idx + 1);
    c.value = f.label;
    c.font = { bold: true, size: 9 };
    c.fill = solidFill('FFFED7AA');
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  const recalls = dppaDynamicRowsForRubric(data, 'DPPA.III');
  const recallRowsToRender = recalls.length ? recalls : [Array(8).fill('')];
  let recallTotalQty = 0;
  for (const vals of recallRowsToRender) {
    const row = sheet.getRow(r++);
    row.height = 21;
    DPPA_III_DYNAMIC_FIELDS.forEach((f, idx) => {
      const c = row.getCell(idx + 1);
      c.border = THIN_BORDER;
      if (f.kind === 'decimal') {
        const qty = readDppaNumber(vals[idx]);
        if (qty !== undefined) recallTotalQty = round2(recallTotalQty + qty);
        setNum(c, qty !== undefined ? round2(qty) : null, 'decimal');
      } else {
        const txt = String(vals[idx] ?? '').trim();
        c.value = txt ? safeCell(txt) : null;
        c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
  }
  const s3Tot = sheet.getRow(r++);
  s3Tot.height = 21;
  s3Tot.getCell(1).value = 'Total';
  s3Tot.getCell(1).font = { bold: true };
  s3Tot.getCell(1).fill = solidFill('FFFEF08A');
  s3Tot.getCell(1).border = THIN_BORDER;
  setNum(s3Tot.getCell(2), recallTotalQty, 'decimal', true, 'FFFEF08A');
  for (let c = 3; c <= 8; c++) {
    s3Tot.getCell(c).fill = solidFill('FFFEF08A');
    s3Tot.getCell(c).border = THIN_BORDER;
  }
  r += 1;

  // SECTION IV.A
  addBanner(DPPA_SECTION_TITLES.IV, 'FFF5D0FE', 6);
  const s4aHead = sheet.getRow(r++);
  s4aHead.height = 24;
  [
    'Établissements PDP (Farine & huile)',
    'Inspectés (T)',
    'Saisies (T)',
    'Établissements PP',
    'Inspectés (T)',
    'Saisies (T)',
  ].forEach((lbl, idx) => {
    const c = s4aHead.getCell(idx + 1);
    c.value = lbl;
    c.font = { bold: true, size: 9.5 };
    c.fill = solidFill('FFFAE8FF');
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN_BORDER;
  });
  const s4aPairs: [string, string, string, string, string, string, 'decimal' | 'integer', boolean][] = [
    [
      'Quantités inspectées (marché local / alimentation animale / PP)',
      'IVA_pdp_insp',
      'IVA_pdp_sais',
      'Quantité des PP inspectés dans les établissements PP',
      'IVA_pp_insp',
      'IVA_pp_sais',
      'decimal',
      false,
    ],
    [
      'Total Quantités (PDP)',
      'IVA_pdp_total_insp',
      'IVA_pdp_total_sais',
      'Total Quantités (PP)',
      'IVA_pp_total_insp',
      'IVA_pp_total_sais',
      'decimal',
      true,
    ],
  ];
  for (const [l1, k1, k2, l2, k3, k4, kind, isTot] of s4aPairs) {
    const row = sheet.getRow(r++);
    row.height = 24;
    const fill = isTot ? 'FFFEF08A' : undefined;
    row.getCell(1).value = l1;
    row.getCell(1).font = { bold: isTot, size: 9.5 };
    row.getCell(1).border = THIN_BORDER;
    if (fill) row.getCell(1).fill = solidFill(fill);
    setNum(row.getCell(2), numVal(data, k1, kind), kind, isTot, fill);
    setNum(row.getCell(3), numVal(data, k2, kind), kind, isTot, fill);
    row.getCell(4).value = l2;
    row.getCell(4).font = { bold: isTot, size: 9.5 };
    row.getCell(4).border = THIN_BORDER;
    if (fill) row.getCell(4).fill = solidFill(fill);
    setNum(row.getCell(5), numVal(data, k3, kind), kind, isTot, fill);
    setNum(row.getCell(6), numVal(data, k4, kind), kind, isTot, fill);
  }
  for (const [l1, k1, l2, k2, isTot] of [
    ["Nombre de Certificat Sanitaire d'Origine (PDP)", 'IVA_pdp_cso', "Nombre de CS d'Origine des PP", 'IVA_pp_cso', false],
    ['Nombre de Laissez Passé (PDP)', 'IVA_pdp_lp', 'Nombre de laissez passé des PP', 'IVA_pp_lp', false],
    ['Total Certificats (PDP)', 'IVA_pdp_total_cert', 'Total Certificats des PP', 'IVA_pp_total_cert', true],
  ] as const) {
    const row = sheet.getRow(r++);
    row.height = 21;
    const fill = isTot ? 'FFFEF08A' : 'FFF1F5F9';
    row.getCell(1).value = l1;
    row.getCell(1).font = { bold: true, size: 9.5 };
    row.getCell(1).fill = solidFill(fill);
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 3);
    setNum(row.getCell(2), numVal(data, k1, 'integer'), 'integer', true, fill);
    row.getCell(3).border = THIN_BORDER;
    if (fill) row.getCell(3).fill = solidFill(fill);

    row.getCell(4).value = l2;
    row.getCell(4).font = { bold: true, size: 9.5 };
    row.getCell(4).fill = solidFill(fill);
    row.getCell(4).border = THIN_BORDER;
    sheet.mergeCells(row.number, 5, row.number, 6);
    setNum(row.getCell(5), numVal(data, k2, 'integer'), 'integer', true, fill);
    row.getCell(6).border = THIN_BORDER;
    if (fill) row.getCell(6).fill = solidFill(fill);
  }
  r += 1;

  // SECTION IV.B
  addBanner(DPPA_SECTION_TITLES['IV bis'], 'FFBBF7D0', 4);
  const s4bH = sheet.getRow(r++);
  s4bH.height = 22;
  ['Lieux de provenance des mollusques', 'Inspectés (T)', 'Saisies (T)'].forEach((lbl, idx) => {
    const c = s4bH.getCell(idx + 1);
    c.value = lbl;
    c.font = { bold: true };
    c.fill = solidFill('FFDCFCE7');
    c.border = THIN_BORDER;
    c.alignment = { horizontal: idx === 0 ? 'left' : 'center', vertical: 'middle' };
  });
  for (const rowDef of DPPA_IVB_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 20;
    row.getCell(1).value = rowDef.label;
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, `IVB_${rowDef.id}_insp`, 'decimal'), 'decimal');
    setNum(row.getCell(3), numVal(data, `IVB_${rowDef.id}_sais`, 'decimal'), 'decimal');
  }
  {
    const row = sheet.getRow(r++);
    row.getCell(1).value = 'Total (T)';
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, 'IVB_total_insp', 'decimal'), 'decimal', true, 'FFFEF08A');
    setNum(row.getCell(3), numVal(data, 'IVB_total_sais', 'decimal'), 'decimal', true, 'FFFEF08A');
  }
  for (const [lbl, k, isTot] of [
    ["Nombre de Certificat Sanitaire d'Origine", 'IVB_cso', false],
    ['Nombre de Laissez Passé', 'IVB_lp', false],
    ['Total Certificats', 'IVB_total_cert', true],
  ] as const) {
    const row = sheet.getRow(r++);
    const fill = isTot ? 'FFFEF08A' : 'FFF8FAFC';
    row.getCell(1).value = lbl;
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill(fill);
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 3);
    setNum(row.getCell(2), numVal(data, k, 'integer'), 'integer', isTot, fill);
    row.getCell(3).border = THIN_BORDER;
    row.getCell(3).fill = solidFill(fill);
  }
  r += 1;

  // SECTION V
  addBanner(DPPA_SECTION_TITLES.V, 'FFFDE68A', 6);
  const s5H = sheet.getRow(r++);
  s5H.height = 24;
  ['Catégorie', 'Produit', ...DPPA_V_COLS.map((c) => `${c.group}\n${c.label}`)].forEach((lbl, idx) => {
    const c = s5H.getCell(idx + 1);
    c.value = lbl;
    c.font = { bold: true, size: 9.5 };
    c.fill = solidFill('FFFEF3C7');
    c.border = THIN_BORDER;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  for (const block of DPPA_V_BLOCKS) {
    for (const rowDef of block.rows) {
      const row = sheet.getRow(r++);
      row.height = 20;
      row.getCell(1).value = block.categoryLabel;
      row.getCell(1).font = { bold: true, size: 9 };
      row.getCell(1).border = THIN_BORDER;
      row.getCell(2).value = rowDef.label;
      row.getCell(2).border = THIN_BORDER;
      DPPA_V_COLS.forEach((colDef, ci) => {
        setNum(
          row.getCell(3 + ci),
          numVal(data, `V_${block.id}_${rowDef.id}_${colDef.id}`, 'decimal'),
          'decimal',
        );
      });
    }
    const totRow = sheet.getRow(r++);
    totRow.height = 21;
    totRow.getCell(1).value = block.totalLabel;
    totRow.getCell(1).font = { bold: true };
    totRow.getCell(1).fill = solidFill('FFFEF08A');
    totRow.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(totRow.number, 1, totRow.number, 2);
    totRow.getCell(2).fill = solidFill('FFFEF08A');
    totRow.getCell(2).border = THIN_BORDER;
    DPPA_V_COLS.forEach((colDef, ci) => {
      setNum(
        totRow.getCell(3 + ci),
        numVal(data, `V_${block.id}_total_${colDef.id}`, 'decimal'),
        'decimal',
        true,
        'FFFEF08A',
      );
    });

    const certRow = sheet.getRow(r++);
    certRow.height = 21;
    certRow.getCell(1).value = block.certLabel;
    certRow.getCell(1).font = { bold: true };
    certRow.getCell(1).fill = solidFill('FFCCFBF1');
    certRow.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(certRow.number, 1, certRow.number, 2);
    certRow.getCell(2).fill = solidFill('FFCCFBF1');
    certRow.getCell(2).border = THIN_BORDER;
    DPPA_V_COLS.forEach((colDef, ci) => {
      setNum(
        certRow.getCell(3 + ci),
        numVal(data, `${block.certKeyPrefix}_${colDef.id}`, 'integer'),
        'integer',
        true,
        'FFCCFBF1',
      );
    });
  }
  r += 1;

  // SECTION VI
  addBanner(DPPA_SECTION_TITLES.VI, 'FF93C5FD', 11);
  const s6H = sheet.getRow(r++);
  s6H.height = 24;
  ['Quantités exportées en Tonne', ...DPPA_VI_DESTINATIONS.map((d) => d.label), 'TOTAL'].forEach(
    (lbl, idx) => {
      const c = s6H.getCell(idx + 1);
      c.value = lbl;
      c.font = { bold: true, size: 9.5 };
      c.fill = solidFill('FFDBEAFE');
      c.border = THIN_BORDER;
      c.alignment = { horizontal: idx === 0 ? 'left' : 'center', vertical: 'middle' };
    },
  );
  for (const rowDef of DPPA_VI_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 21;
    row.getCell(1).value = rowDef.label;
    row.getCell(1).font = { bold: true, size: 9.5 };
    row.getCell(1).border = THIN_BORDER;
    DPPA_VI_DESTINATIONS.forEach((dest, di) => {
      setNum(
        row.getCell(2 + di),
        numVal(data, `VI_${rowDef.id}_${dest.id}`, rowDef.kind),
        rowDef.kind,
      );
    });
    setNum(
      row.getCell(2 + DPPA_VI_DESTINATIONS.length),
      numVal(data, `VI_${rowDef.id}_total`, rowDef.kind),
      rowDef.kind,
      true,
      'FFE2E8F0',
    );
  }
  for (const [lbl, k, kind] of [
    ['Total (T) exporté', 'VI_total_t_exporte', 'decimal'],
    ['Total CSE', 'VI_total_cse', 'integer'],
  ] as const) {
    const row = sheet.getRow(r++);
    row.height = 21;
    row.getCell(1).value = lbl;
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    sheet.mergeCells(row.number, 2, row.number, 10);
    for (let c = 2; c <= 10; c++) {
      row.getCell(c).fill = solidFill('FFFEF08A');
      row.getCell(c).border = THIN_BORDER;
    }
    setNum(row.getCell(11), numVal(data, k, kind), kind, true, 'FFFEF08A');
  }
  r += 1;

  // SECTION VII
  addBanner(DPPA_SECTION_TITLES.VII, 'FFBBF7D0', 2);
  const s7H = sheet.getRow(r++);
  s7H.height = 24;
  s7H.getCell(1).value = "Type d'établissement";
  s7H.getCell(2).value = 'Nombre d’inspections partielles';
  [1, 2].forEach((ci) => {
    s7H.getCell(ci).font = { bold: true };
    s7H.getCell(ci).fill = solidFill('FFDCFCE7');
    s7H.getCell(ci).border = THIN_BORDER;
  });
  for (const rowDef of DPPA_VII_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 21;
    row.getCell(1).value = rowDef.label;
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, rowDef.key, 'integer'), 'integer');
  }
  {
    const row = sheet.getRow(r++);
    row.getCell(1).value = 'Total';
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, 'VII_total', 'integer'), 'integer', true, 'FFFEF08A');
  }
  r += 1;

  // SECTION VIII
  addBanner(DPPA_SECTION_TITLES.VIII, 'FFD9F99D', 5);
  const s8H = sheet.getRow(r++);
  s8H.height = 24;
  ['Nature du produit', 'Microbiologie', 'Chimie', 'Nombre de N-C', 'Nature de la Non-conformité'].forEach(
    (lbl, idx) => {
      const c = s8H.getCell(idx + 1);
      c.value = lbl;
      c.font = { bold: true };
      c.fill = solidFill('FFECFCCB');
      c.border = THIN_BORDER;
      c.alignment = { horizontal: idx === 0 || idx === 4 ? 'left' : 'center', vertical: 'middle' };
    },
  );
  for (const rowDef of DPPA_VIII_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 22;
    row.getCell(1).value = rowDef.label;
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, `VIII_${rowDef.id}_microbio`, 'integer'), 'integer');
    setNum(row.getCell(3), numVal(data, `VIII_${rowDef.id}_chimie`, 'integer'), 'integer');
    setNum(row.getCell(4), numVal(data, `VIII_${rowDef.id}_nc`, 'integer'), 'integer');
    const txt = String(data[`VIII_${rowDef.id}_nature`] ?? '').trim();
    row.getCell(5).value = txt ? safeCell(txt) : null;
    row.getCell(5).border = THIN_BORDER;
    row.getCell(5).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  }
  {
    const row = sheet.getRow(r++);
    row.getCell(1).value = 'Total';
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, 'VIII_tot_microbio', 'integer'), 'integer', true, 'FFFEF08A');
    setNum(row.getCell(3), numVal(data, 'VIII_tot_chimie', 'integer'), 'integer', true, 'FFFEF08A');
    setNum(row.getCell(4), numVal(data, 'VIII_tot_nc', 'integer'), 'integer', true, 'FFFEF08A');
    row.getCell(5).fill = solidFill('FFFEF08A');
    row.getCell(5).border = THIN_BORDER;
  }
  r += 1;

  // SECTION IX (auto-computed)
  addBanner(DPPA_SECTION_TITLES.IX, 'FF67E8F9', 2);
  const s9H = sheet.getRow(r++);
  s9H.height = 22;
  s9H.getCell(1).value = 'Nature du certificat';
  s9H.getCell(2).value = 'Nombre total (calcul automatique)';
  [1, 2].forEach((ci) => {
    s9H.getCell(ci).font = { bold: true };
    s9H.getCell(ci).fill = solidFill('FFA5F3FC');
    s9H.getCell(ci).border = THIN_BORDER;
  });
  for (const rowDef of DPPA_IX_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 20;
    const fill = rowDef.isTotal ? 'FFFEF08A' : 'FFCFFAFE';
    row.getCell(1).value = rowDef.label;
    row.getCell(1).font = { bold: rowDef.isTotal };
    row.getCell(1).fill = solidFill(fill);
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, rowDef.key, 'integer') ?? 0, 'integer', rowDef.isTotal, fill);
  }
  r += 1;

  // SECTION X
  addBanner(DPPA_SECTION_TITLES.X, 'FFE2E8F0', 2);
  const s10H = sheet.getRow(r++);
  s10H.height = 22;
  s10H.getCell(1).value = 'Nature des PV dressés';
  s10H.getCell(2).value = 'Nombre total';
  [1, 2].forEach((ci) => {
    s10H.getCell(ci).font = { bold: true };
    s10H.getCell(ci).fill = solidFill('FFF1F5F9');
    s10H.getCell(ci).border = THIN_BORDER;
  });
  for (const rowDef of DPPA_X_ROWS) {
    const row = sheet.getRow(r++);
    row.height = 21;
    row.getCell(1).value = rowDef.label;
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, rowDef.key, 'integer'), 'integer');
  }
  {
    const row = sheet.getRow(r++);
    row.getCell(1).value = 'Total des PV dressés';
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = solidFill('FFFEF08A');
    row.getCell(1).border = THIN_BORDER;
    setNum(row.getCell(2), numVal(data, 'X_total_pv', 'integer'), 'integer', true, 'FFFEF08A');
  }

  return sheet;
}

function appendDppaSynthesisSheet(
  workbook: ExcelJS.Workbook,
  monthName: string,
  year: number,
  data: Record<string, unknown>,
  scopeName: string,
) {
  const syn = buildDppaSynthesis(data);
  const ws = workbook.addWorksheet('Indicateurs DPPA');
  ws.columns = [{ width: 32 }, { width: 52 }, { width: 18 }, { width: 12 }];

  ws.mergeCells('A1:D1');
  ws.getRow(1).height = 26;
  ws.getCell('A1').value = safeCell(
    `SYNTHÈSE DES INDICATEURS DPPA · ${scopeName} · ${monthName.toUpperCase()} ${year}`,
  );
  ws.getCell('A1').fill = solidFill('FF0369A1');
  ws.getCell('A1').font = { bold: true, size: 11.5, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A1').alignment = { vertical: 'middle', indent: 1 };

  const head = ws.getRow(3);
  head.height = 24;
  head.values = ['Section DPPA', 'Indicateur sanitaire', 'Valeur', 'Unité'];
  for (let c = 1; c <= 4; c++) {
    head.getCell(c).fill = solidFill('FF0F2D47');
    head.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.getCell(c).border = THIN_BORDER;
  }

  syn.indicators.forEach((ind, idx) => {
    const row = ws.getRow(4 + idx);
    row.height = 21;
    row.values = [ind.section, ind.label, ind.value, ind.unit ?? ''];
    for (let c = 1; c <= 4; c++) {
      const cell = row.getCell(c);
      cell.border = LIGHT_BORDER;
      cell.font = { bold: Boolean(ind.isTotal), size: 10 };
      if (ind.isTotal) cell.fill = solidFill('FFE0F2FE');
      else if (idx % 2 === 1) cell.fill = solidFill('FFF8FAFC');
    }
    row.getCell(3).numFmt = ind.kind === 'integer' ? '#,##0' : '#,##0.00';
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
  });
}

async function buildDppaPdfDocument(
  title: string,
  subtitle: string,
  data: Record<string, unknown>,
  consolidatedServices?: ConsolidatedServiceItem[],
) {
  const pdf = await pdfTables(title, subtitle);
  const syn = buildDppaSynthesis(data);

  pdf.kpiCards([
    {
      label: 'Marché local & halles inspectés',
      value: `${formatDppaValue(syn.totals.localInspecteT, 'decimal')} T`,
      accent: 'blue',
    },
    {
      label: 'Établissements PP/PDP/Aquaculture',
      value: `${formatDppaValue(syn.totals.etabPpInspecteT + syn.totals.etabPdpInspecteT + syn.totals.aquacultureInspecteT, 'decimal')} T`,
      accent: 'teal',
    },
    {
      label: 'Importations admises / Export contrôlé',
      value: `${formatDppaValue(syn.totals.importAdmisT, 'decimal')} / ${formatDppaValue(syn.totals.exportControleT, 'decimal')} T`,
      accent: 'navy',
    },
    {
      label: 'Certificats sanitaires (Section IX)',
      value: formatDppaValue(syn.totals.certificatsTotal, 'integer'),
      accent: 'emerald',
    },
  ]);

  if (consolidatedServices && consolidatedServices.length > 0) {
    const sorted = [...consolidatedServices].sort(
      (a, b) =>
        a.regionName.localeCompare(b.regionName, 'fr') ||
        a.serviceName.localeCompare(b.serviceName, 'fr'),
    );
    pdf.table(
      `Périmètre consolidé DPPA · ${sorted.length} service(s)`,
      ['Service vétérinaire', 'Direction régionale', 'Type', 'Statut'],
      sorted.map((s) => [
        s.serviceName,
        s.regionName,
        s.serviceKind === 'FRONTALIER' ? 'Frontalier' : 'Provincial',
        formatReportStatus(s.status, s.revokedByRole),
      ]),
    );
  }

  pdf.table(
    'Synthèse officielle des indicateurs DPPA (Sections I à X)',
    ['Section', 'Indicateur', 'Valeur', 'Unité'],
    syn.indicators.map((ind) => [
      ind.section,
      ind.label,
      formatDppaValue(ind.value, ind.kind),
      ind.unit ?? '—',
    ]),
  );

  const activeDest = syn.destinations.filter((d) => d.totalTonnes > 0 || d.totalCerts > 0);
  if (activeDest.length > 0) {
    pdf.table(
      'Section VI — Exportations selon les destinations',
      ['Destination', 'PP (T)', 'CSE PP', 'SPP (T)', 'Aquaculture (T)', 'Total (T)', 'Total CSE'],
      activeDest.map((d) => [
        d.label,
        formatDppaValue(d.ppTonnes, 'decimal'),
        formatDppaValue(d.ppCerts, 'integer'),
        formatDppaValue(d.sppTonnes, 'decimal'),
        formatDppaValue(d.aqTonnes, 'decimal'),
        formatDppaValue(d.totalTonnes, 'decimal'),
        formatDppaValue(d.totalCerts, 'integer'),
      ]),
    );
  }

  const recalls = dppaDynamicRowsForRubric(data, 'DPPA.III');
  if (recalls.length > 0) {
    pdf.table(
      'Section III — Rappels et retraits dans le marché local',
      ['Produit', 'Quantité', 'Unité', 'Motif', 'Lieu', 'Mesures'],
      recalls.map((row) => [
        String(row[0] ?? '—'),
        row[1] != null && row[1] !== ''
          ? formatDppaValue(readDppaNumber(row[1]), 'decimal')
          : '—',
        String(row[2] ?? '—'),
        String(row[3] ?? '—'),
        String(row[4] ?? '—'),
        String(row[7] ?? '—'),
      ]),
    );
  }

  return new Uint8Array(await pdf.save());
}

export async function exportDppaReport(
  report: DppaReport,
  type: 'pdf' | 'xlsx',
) {
  const raw =
    report.data && typeof report.data === 'object' && !Array.isArray(report.data)
      ? (report.data as Record<string, unknown>)
      : {};
  const monthName = monthNameFr(report.year, report.month);
  const slug = report.service.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `reporting-dppa-${slug}-${report.year}-${String(report.month).padStart(2, '0')}.${type}`;

  if (type === 'pdf') {
    const bytes = await buildDppaPdfDocument(
      `Reporting DPPA · ${report.service.name}`,
      `Division des Produits de la Pêche et de l'Aquaculture · ${monthName} ${report.year} · Statut : ${formatReportStatus(report.status, report.revokedByRole)}`,
      raw,
    );
    return attachment(bytes, filename, type);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ONSSA – e-Reporting / DPPA';
  workbook.calcProperties.fullCalcOnLoad = true;
  buildDppaCanevasWorksheet(
    workbook,
    report.year,
    monthName,
    raw,
    report.service.name,
  );
  appendDppaSynthesisSheet(workbook, monthName, report.year, raw, report.service.name);
  const buffer = new Uint8Array(
    (await workbook.xlsx.writeBuffer()) as ArrayBuffer,
  );
  return attachment(buffer, filename, type);
}

export async function exportDppaConsolidatedReport(
  input: DppaConsolidatedReportInput,
  type: 'pdf' | 'xlsx',
) {
  const monthName = monthNameFr(input.year, input.month);
  const merged = aggregateDppaReportsData(input.reports);
  const filename = `reporting-consolide-dppa-${input.filenameSlug}-${input.year}-${String(input.month).padStart(2, '0')}.${type}`;

  if (type === 'pdf') {
    const bytes = await buildDppaPdfDocument(
      `Reporting consolidé DPPA · ${input.scopeLabel}`,
      `${input.subtitle} · ${monthName} ${input.year} · ${input.services.length}/${input.totalServiceCount} services`,
      merged,
      input.services,
    );
    return attachment(bytes, filename, type);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ONSSA – e-Reporting / DPPA Consolidé';
  workbook.calcProperties.fullCalcOnLoad = true;
  buildDppaCanevasWorksheet(
    workbook,
    input.year,
    monthName,
    merged,
    input.scopeLabel,
  );
  appendDppaSynthesisSheet(workbook, monthName, input.year, merged, input.scopeLabel);

  const summary = workbook.addWorksheet('Périmètre consolidé DPPA', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  summary.columns = [
    { header: 'Direction régionale', width: 30 },
    { header: 'Division vétérinaire', width: 30 },
    { header: 'Service vétérinaire', width: 42 },
    { header: 'Type', width: 20 },
    { header: 'Statut DPPA', width: 18 },
  ];
  const h = summary.getRow(1);
  h.height = 24;
  for (let c = 1; c <= 5; c++) {
    h.getCell(c).fill = solidFill('FF0369A1');
    h.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.getCell(c).border = THIN_BORDER;
  }
  const sorted = [...input.services].sort(
    (a, b) =>
      a.regionName.localeCompare(b.regionName, 'fr') ||
      a.serviceName.localeCompare(b.serviceName, 'fr'),
  );
  sorted.forEach((s, idx) => {
    const row = summary.addRow([
      s.regionName,
      s.divisionName,
      s.serviceName,
      s.serviceKind === 'FRONTALIER' ? 'Service frontalier' : 'Service provincial',
      formatReportStatus(s.status, s.revokedByRole),
    ]);
    for (let c = 1; c <= 5; c++) {
      row.getCell(c).border = LIGHT_BORDER;
      if (idx % 2 === 1) row.getCell(c).fill = solidFill('FFF8FAFC');
    }
  });

  const buffer = new Uint8Array(
    (await workbook.xlsx.writeBuffer()) as ArrayBuffer,
  );
  return attachment(buffer, filename, type);
}

export async function exportDppaAnalysis(
  analysis: DppaAnalysis,
  type: 'pdf' | 'xlsx',
) {
  const { filters, period, results, indicators, periods, metric, bi } = analysis;
  const indicatorMap = new Map(indicators.map((item) => [item.id, item]));
  const explicitMetrics = (filters.metrics ?? []).filter((id) =>
    indicatorMap.has(id),
  );
  const selectedIds = (
    explicitMetrics.length
      ? explicitMetrics
      : metric && indicatorMap.has(metric)
        ? [metric]
        : []
  ).slice(0, 12);
  const selectedItems = selectedIds
    .map((id) => indicatorMap.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const horizonLabel = formatHorizonLabel(filters, periods);
  const isCustomComparison = Boolean(
    filters.compareMonths?.length || filters.compareYears?.length,
  );
  const isSeparateLayout =
    filters.layout === 'separate' && selectedItems.length > 1;
  const shortPeriods = periods.map((p) =>
    filters.trend === 'months' && periods.length > 4
      ? p.label.slice(0, 3)
      : p.label,
  );
  const slugScope = bi.scopeLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const filename = `e-Reporting_BI_DPPA_${slugScope || 'DPPA'}_${filters.year}${filters.mode === 'month' ? '-' + String(filters.month).padStart(2, '0') : ''}.${type}`;
  const title = `Reporting BI DPPA ${filters.mode === 'year' ? 'annuel' : 'mensuel'} · ${period}`;
  const subtitle = `${bi.scopeLabel} · ${bi.validatedCount}/${bi.expectedCount} rapports DPPA validés (${bi.coverageRate} %)`;

  const pivotItems = selectedItems.length
    ? selectedItems
    : indicators.slice(0, 10);
  const pivotSeries = pivotItems.map((item, idx) => {
    const sumVals = (vals: (number | null)[]) => {
      const present = vals.filter((v): v is number => v != null);
      if (!present.length) return null;
      const sum = present.reduce((a, b) => a + b, 0);
      return item.kind === 'integer' ? Math.round(sum) : round2(sum);
    };
    const current = sumVals(results.map((r) => r.current.values[item.id] ?? null));
    const previous = sumVals(
      results.map((r) => r.previous.values[item.id] ?? null),
    );
    const trendValues = periods.map((_, pi) =>
      sumVals(results.map((r) => r.trend[pi]?.values[item.id] ?? null)),
    );
    const rawTotal = trendValues.reduce<number>((a, v) => a + (v ?? 0), 0);
    const total =
      item.kind === 'integer' ? Math.round(rawTotal) : round2(rawTotal);
    const nonNullIdxs = trendValues
      .map((v, i) => (v != null ? i : -1))
      .filter((i) => i >= 0);
    const compStart =
      isCustomComparison && nonNullIdxs.length >= 2
        ? trendValues[nonNullIdxs[0]]
        : previous;
    const compEnd =
      isCustomComparison && nonNullIdxs.length >= 2
        ? trendValues[nonNullIdxs[nonNullIdxs.length - 1]]
        : current;
    return {
      item,
      color: DPPA_PALETTE[idx % DPPA_PALETTE.length],
      current,
      previous,
      trendValues,
      total,
      compStart,
      compEnd,
    };
  });

  if (type === 'pdf') {
    const pdf = await pdfTables(title, subtitle);
    pdf.sectionBanner(
      '1. Synthèse exécutive — Indicateurs clés DPPA (Pêche & Aquaculture)',
      `Périmètre : ${bi.scopeLabel} · Horizon : ${horizonLabel}`,
    );
    const cards: PdfKpiCard[] = bi.kpis.map((kpi) => ({
      label: kpi.shortLabel,
      value: formatDppa(kpi.current, kpi.kind, kpi.unit),
      sub: `Préc. ${formatDppa(kpi.previous, kpi.kind)}`,
      delta: formatVariationLabel(kpi.current, kpi.previous, kpi.deltaPct),
      positive:
        kpi.delta === 0
          ? null
          : kpi.id === 'local_saisies'
            ? kpi.delta < 0
            : kpi.delta > 0,
      accent: kpi.tone,
    }));
    pdf.kpiCards(cards);

    if (explicitMetrics.length > 0 && pivotSeries.length > 0) {
      pdf.sectionBanner(
        `2. Analyse comparative multi-paramètres DPPA (${pivotSeries.length})`,
        `${bi.scopeLabel} · Horizon : ${horizonLabel} · ${isSeparateLayout ? 'Fiches séparées' : 'Comparaison superposée'}`,
      );
      if (isSeparateLayout) {
        for (const s of pivotSeries.slice(0, 6)) {
          pdf.chart(
            `${s.item.rubric} · ${s.item.label}`,
            shortPeriods,
            results.length > 1
              ? results.slice(0, 5).map((g) => ({
                  name: g.name,
                  values: g.trend.map((pt) => pt.values[s.item.id] ?? null),
                }))
              : [{ name: s.item.label, values: s.trendValues }],
            false,
          );
        }
      } else {
        pdf.chart(
          `Comparaison des paramètres DPPA · ${horizonLabel}`,
          shortPeriods,
          results.length > 1 && pivotSeries.length === 1
            ? results.slice(0, 5).map((g) => ({
                name: g.name,
                values: g.trend.map(
                  (pt) => pt.values[pivotSeries[0].item.id] ?? null,
                ),
              }))
            : pivotSeries.slice(0, 6).map((s) => ({
                name: `${s.item.rubric} · ${s.item.label}`,
                values: s.trendValues,
              })),
          false,
        );
      }

      const shownIdx = periods
        .map((_, i) => i)
        .slice(-8);
      pdf.table(
        'Tableau croisé comparatif des paramètres DPPA',
        [
          'Paramètre DPPA',
          ...shownIdx.map((i) => shortPeriods[i]),
          ...(shownIdx.length > 1 ? ['Total'] : []),
          'Var.',
        ],
        pivotSeries.map((s) => [
          `${s.item.rubric} · ${s.item.label}`,
          ...shownIdx.map((i) =>
            formatDppa(s.trendValues[i], s.item.kind, s.item.unit),
          ),
          ...(shownIdx.length > 1
            ? [formatDppa(s.total, s.item.kind, s.item.unit)]
            : []),
          formatVariationLabel(
            s.compEnd,
            s.compStart,
            formatDeltaPct(s.compEnd, s.compStart),
          ),
        ]),
      );
    }

    pdf.chart(
      `Évolution des volumes PP & Aquaculture (T) · ${horizonLabel}`,
      shortPeriods,
      [
        { name: 'Marché local & halles (T)', values: bi.volumesTrend.map((v) => v.localInspecteT) },
        { name: 'Importations admises (T)', values: bi.volumesTrend.map((v) => v.importT) },
        { name: 'Exportations contrôlées (T)', values: bi.volumesTrend.map((v) => v.exportT) },
      ],
      false,
    );

    const activeDest = bi.destinationsSummary.filter((d) => d.totalTonnes > 0);
    if (activeDest.length > 0) {
      pdf.barChart(
        'Section VI — Répartition des exportations par destination (T)',
        activeDest.map((d) => ({
          label: d.label,
          primary: d.totalTonnes,
          suffix: 'T',
        })),
        ['Tonnes exportées'],
      );
    }

    if (bi.topEntities.length > 0) {
      pdf.barChart(
        bi.topEntitiesKind === 'region'
          ? 'Classement par Direction régionale (DPPA)'
          : 'Classement par Service vétérinaire (DPPA)',
        bi.topEntities.slice(0, 8).map((e) => ({
          label: e.name,
          primary: round2(e.localInspecteT + e.importExportT),
          suffix: 'T',
        })),
        ['Volumes inspectés & certifiés (T)'],
      );
    }

    pdf.table(
      'Synthèse officielle des indicateurs DPPA',
      ['Section', 'Indicateur DPPA', 'Actuel', 'Précédent', 'Variation'],
      bi.dppa.current.indicators.map((ind, idx) => {
        const prev = bi.dppa.previous.indicators[idx]?.value ?? 0;
        return [
          ind.section,
          ind.label,
          formatDppa(ind.value, ind.kind, ind.unit),
          formatDppa(prev, ind.kind, ind.unit),
          formatVariationLabel(ind.value, prev, formatDeltaPct(ind.value, prev)),
        ];
      }),
    );

    return attachment(new Uint8Array(await pdf.save()), filename, type);
  }

  // Excel BI Workbook for DPPA
  const book = new ExcelJS.Workbook();
  book.creator = 'ONSSA — Reporting Officiel DPPA / BI';

  const dash = book.addWorksheet('Tableau de bord DPPA', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: 'FF0369A1' } },
  });
  dash.columns = [
    { width: 42 },
    { width: 22 },
    { width: 12 },
    { width: 18 },
    { width: 18 },
    { width: 15 },
    { width: 15 },
  ];
  dash.mergeCells('A1:G1');
  dash.mergeCells('A2:G2');
  dash.getRow(1).height = 30;
  dash.getRow(2).height = 22;
  dash.getCell('A1').value = safeCell(
    `ONSSA · TABLEAU DE BORD BI — REPORTING DPPA (${period.toUpperCase()})`,
  );
  dash.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  dash.getCell('A1').alignment = { vertical: 'middle', indent: 1 };
  dash.getCell('A2').value = safeCell(subtitle);
  dash.getCell('A2').font = { bold: true, size: 10.5, color: { argb: 'FFE0F2FE' } };
  dash.getCell('A2').alignment = { vertical: 'middle', indent: 1 };
  for (const rNum of [1, 2]) {
    for (let c = 1; c <= 7; c++) {
      dash.getRow(rNum).getCell(c).fill = solidFill(
        rNum === 1 ? 'FF0F2D47' : 'FF0369A1',
      );
    }
  }

  const head = dash.getRow(4);
  head.height = 26;
  head.values = [
    'Indicateur clé DPPA',
    'Section',
    'Unité',
    `Période (${period})`,
    'Période précédente',
    'Écart',
    'Variation',
  ];
  for (let c = 1; c <= 7; c++) {
    head.getCell(c).fill = solidFill('FF0369A1');
    head.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.getCell(c).border = THIN_BORDER;
  }

  bi.kpis.forEach((kpi, idx) => {
    const row = dash.getRow(5 + idx);
    row.height = 22;
    row.values = [
      kpi.label,
      kpi.category,
      kpi.unit,
      kpi.current,
      kpi.previous,
      kpi.delta,
      formatVariationLabel(kpi.current, kpi.previous, kpi.deltaPct),
    ];
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).border = LIGHT_BORDER;
      if (idx % 2 === 1) row.getCell(c).fill = solidFill('FFF8FAFC');
    }
    const fmt = kpi.kind === 'integer' ? '#,##0' : '#,##0.00';
    row.getCell(4).numFmt = fmt;
    row.getCell(5).numFmt = fmt;
    row.getCell(6).numFmt = fmt;
    row.getCell(4).font = { bold: true };
  });

  const chart1Svg = renderTrendChartSvg({
    title: `Évolution des volumes PP & Aquaculture · ${period}`,
    subtitle: bi.scopeLabel,
    labels: shortPeriods,
    unit: 'T',
    series: [
      {
        name: 'Marché local & halles (T)',
        values: bi.volumesTrend.map((v) => v.localInspecteT),
        color: '#0369A1',
      },
      {
        name: 'Importations admises (T)',
        values: bi.volumesTrend.map((v) => v.importT),
        color: '#0B6E69',
      },
      {
        name: 'Exportations (T)',
        values: bi.volumesTrend.map((v) => v.exportT),
        color: '#D97706',
      },
    ],
  });
  const chart2Svg =
    bi.topEntities.length > 0
      ? renderHorizontalBarChartSvg({
          title:
            bi.topEntitiesKind === 'region'
              ? 'Classement par Direction régionale (DPPA)'
              : 'Classement par Service vétérinaire (DPPA)',
          subtitle: `${period} · Volumes contrôlés & exportés (T)`,
          items: bi.topEntities.slice(0, 8).map((e) => ({
            label: e.name,
            primary: round2(e.localInspecteT + e.importExportT),
          })),
          primaryLabel: 'Tonnage contrôlé / certifié (T)',
          unit: 'T',
          primaryColor: '#0369A1',
        })
      : renderColumnComboChartSvg({
          title: `Cadence des transmissions DPPA · ${filters.year}`,
          subtitle: bi.scopeLabel,
          labels: analysis.operational.byMonth.map((m) => m.label),
          columns: analysis.operational.byMonth.map((m) => m.count),
          columnLabel: 'Rapports transmis',
        });

  const [png1, png2] = await Promise.all([
    svgToPngBuffer(chart1Svg),
    svgToPngBuffer(chart2Svg),
  ]);
  const img1 = book.addImage({
    buffer: png1 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });
  const img2 = book.addImage({
    buffer: png2 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });
  dash.addImage(img1, { tl: { col: 0, row: 15 }, ext: { width: 560, height: 260 } });
  dash.addImage(img2, { tl: { col: 3, row: 15 }, ext: { width: 560, height: 260 } });

  // Sheet 2: Indicateurs DPPA comparatifs
  const synWs = book.addWorksheet('Indicateurs DPPA');
  synWs.columns = [
    { width: 32 },
    { width: 50 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
  ];
  const sHead = synWs.getRow(1);
  sHead.height = 24;
  sHead.values = [
    'Section DPPA',
    'Indicateur',
    `Actuel (${period})`,
    'Précédent',
    'Écart',
    'Variation',
  ];
  for (let c = 1; c <= 6; c++) {
    sHead.getCell(c).fill = solidFill('FF0369A1');
    sHead.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sHead.getCell(c).border = THIN_BORDER;
  }
  bi.dppa.current.indicators.forEach((ind, idx) => {
    const prev = bi.dppa.previous.indicators[idx]?.value ?? 0;
    const delta =
      ind.kind === 'integer'
        ? Math.round(ind.value - prev)
        : round2(ind.value - prev);
    const row = synWs.getRow(2 + idx);
    row.height = 21;
    row.values = [
      ind.section,
      ind.label,
      ind.value,
      prev,
      delta,
      formatVariationLabel(ind.value, prev, formatDeltaPct(ind.value, prev)),
    ];
    const fmt = ind.kind === 'integer' ? '#,##0' : '#,##0.00';
    row.getCell(3).numFmt = fmt;
    row.getCell(4).numFmt = fmt;
    row.getCell(5).numFmt = fmt;
    for (let c = 1; c <= 6; c++) {
      row.getCell(c).border = LIGHT_BORDER;
      if (ind.isTotal) {
        row.getCell(c).fill = solidFill('FFE0F2FE');
        row.getCell(c).font = { bold: true };
      } else if (idx % 2 === 1) {
        row.getCell(c).fill = solidFill('FFF8FAFC');
      }
    }
  });

  // Sheet 3: Analyse multi-paramètres
  const pivotWs = book.addWorksheet('Analyse comparative DPPA');
  pivotWs.columns = [
    { width: 14 },
    { width: 44 },
    ...shortPeriods.map(() => ({ width: 13 })),
    { width: 14 },
    { width: 14 },
  ];
  const pHead = pivotWs.getRow(1);
  pHead.height = 24;
  pHead.values = [
    'Rubrique',
    `Paramètre DPPA (${horizonLabel})`,
    ...shortPeriods,
    'Total',
    'Variation',
  ];
  for (let c = 1; c <= 4 + shortPeriods.length; c++) {
    pHead.getCell(c).fill = solidFill('FF0F2D47');
    pHead.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    pHead.getCell(c).border = THIN_BORDER;
  }
  pivotSeries.forEach((s, idx) => {
    const r = pivotWs.getRow(2 + idx);
    r.height = 21;
    const fmt = s.item.kind === 'integer' ? '#,##0' : '#,##0.00';
    const pct = formatDeltaPct(s.compEnd, s.compStart);
    const varTxt = formatVariationLabel(s.compEnd, s.compStart, pct);
    r.values = [
      s.item.rubric,
      `${dppaRubricLabels[s.item.rubric] ?? s.item.rubric} · ${s.item.label}`,
      ...s.trendValues,
      s.total,
      varTxt,
    ];
    for (let c = 1; c <= 4 + shortPeriods.length; c++) {
      r.getCell(c).border = LIGHT_BORDER;
      if (c >= 3 && c <= 3 + shortPeriods.length) r.getCell(c).numFmt = fmt;
      if (idx % 2 === 1) r.getCell(c).fill = solidFill('FFF8FAFC');
    }
    r.getCell(3 + shortPeriods.length).font = { bold: true };
    r.getCell(4 + shortPeriods.length).font = { bold: true };
    r.getCell(4 + shortPeriods.length).alignment = { horizontal: 'right' };
  });

  if (pivotSeries.length > 0 && shortPeriods.length > 0) {
    const compChartSvg = renderTrendChartSvg({
      title: `Analyse comparative DPPA · ${horizonLabel}`,
      subtitle: bi.scopeLabel,
      labels: periods.map((p) => p.label),
      series: pivotSeries.slice(0, 6).map((s) => ({
        name: `${s.item.rubric} · ${s.item.label}`,
        values: s.trendValues,
        color: s.color,
      })),
    });
    const compPng = await svgToPngBuffer(compChartSvg);
    const compImg = book.addImage({
      buffer: compPng as unknown as ExcelJS.Buffer,
      extension: 'png',
    });
    pivotWs.addImage(compImg, {
      tl: { col: 0, row: pivotSeries.length + 3 },
      ext: { width: 640, height: 280 },
    });
  }

  const buffer = new Uint8Array((await book.xlsx.writeBuffer()) as ArrayBuffer);
  return attachment(buffer, filename, type);
}
