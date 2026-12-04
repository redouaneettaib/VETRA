import ExcelJS from 'exceljs';
import { format } from './analytics';
import {
  renderHorizontalBarChartSvg,
  renderTrendChartSvg,
  svgToPngBuffer,
} from './bi-charts-svg';
import type { DcaOverview } from './dca-analytics';
import { formatDppaValue } from './dppa-forms';
import { attachment, pdfTables } from './pdf-tables';
import { formatReportStatus } from './status';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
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

export async function exportDcaOverview(
  overview: DcaOverview,
  type: 'pdf' | 'xlsx',
) {
  const filename = `e-Reporting_DCA_Transversal_${overview.filters.year}${overview.filters.mode === 'month' ? '-' + String(overview.filters.month).padStart(2, '0') : ''}.${type}`;
  const title = `Pilotage transversal DCA · ${overview.periodLabel}`;
  const subtitle = `${overview.scopeLabel} · ${overview.totalRegions} DR · ${overview.totalServices} SV · Taux global de transmission : ${overview.divisionSummaries.global.transmissionRate} %`;

  if (type === 'pdf') {
    const pdf = await pdfTables(title, subtitle);
    pdf.sectionBanner(
      '1. Synthèse transversale DCA — Remontées DPA & DPPA',
      'Indicateurs de pilotage consolidés (les grandeurs métiers DPA et DPPA sont présentées séparément sans additionner d’unités hétérogènes)',
    );
    pdf.kpiCards([
      {
        label: 'Transmission globale DCA',
        value: `${overview.divisionSummaries.global.transmissionRate} %`,
        sub: `${overview.divisionSummaries.global.transmitted}/${overview.divisionSummaries.global.expected} rapports`,
        accent: 'navy',
      },
      {
        label: 'Validation globale DCA',
        value: `${overview.divisionSummaries.global.validationRate} %`,
        sub: `${overview.divisionSummaries.global.validated} validés`,
        accent: 'emerald',
      },
      {
        label: 'DPA · Produits Animaux',
        value: `${overview.divisionSummaries.dpa.transmissionRate} %`,
        sub: `${overview.divisionSummaries.dpa.validated} validés · ${overview.divisionSummaries.dpa.missing} manquants`,
        accent: 'teal',
      },
      {
        label: 'DPPA · Pêche & Aquaculture',
        value: `${overview.divisionSummaries.dppa.transmissionRate} %`,
        sub: `${overview.divisionSummaries.dppa.validated} validés · ${overview.divisionSummaries.dppa.missing} manquants`,
        accent: 'blue',
      },
    ]);

    pdf.chart(
      'Évolution comparée des taux de transmission DPA vs DPPA (%)',
      overview.trendSeries.map((t) => t.label),
      [
        {
          name: 'DPA — Taux de transmission (%)',
          values: overview.trendSeries.map((t) => t.dpaTransmissionRate),
        },
        {
          name: 'DPPA — Taux de transmission (%)',
          values: overview.trendSeries.map((t) => t.dppaTransmissionRate),
        },
      ],
      true,
    );

    pdf.barChart(
      'Comparaison régionale des taux de transmission (%) — DPA vs DPPA',
      overview.regions.map((r) => ({
        label: r.name,
        primary: r.dpaTransmissionRate,
        secondary: r.dppaTransmissionRate,
        suffix: '%',
      })),
      ['DPA (%)', 'DPPA (%)'],
    );

    pdf.table(
      'Comparatif consolidé par Direction régionale (DPA & DPPA)',
      [
        'Direction régionale',
        'SV',
        'DPA Transmis',
        'DPA Validés',
        'DPA (%)',
        'DPPA Transmis',
        'DPPA Validés',
        'DPPA (%)',
      ],
      overview.regions.map((r) => [
        r.name,
        String(r.serviceCount),
        `${r.dpaTransmitted}/${r.dpaExpected}`,
        String(r.dpaValidated),
        `${r.dpaTransmissionRate} %`,
        `${r.dppaTransmitted}/${r.dppaExpected}`,
        String(r.dppaValidated),
        `${r.dppaTransmissionRate} %`,
      ]),
    );

    pdf.sectionBanner(
      '2. Indicateurs métiers par division (sans cumul hétérogène)',
      'DPA (Produits Animaux) à gauche · DPPA (Pêche & Aquaculture) séparé',
    );
    pdf.kpiCards([
      {
        label: 'DPA · PAOA marché local',
        value: `${format(overview.segregatedKpis.dpa.localControleT)} t`,
        sub: `Sorties : ${format(overview.segregatedKpis.dpa.sorties)}`,
        accent: 'teal',
      },
      {
        label: 'DPA · Import / Export PAOA',
        value: `${format(overview.segregatedKpis.dpa.importT)} / ${format(overview.segregatedKpis.dpa.exportT)} t`,
        sub: `Agréments II.B : ${format(overview.segregatedKpis.dpa.agrements)}`,
        accent: 'teal',
      },
      {
        label: 'DPPA · Pêche marchés & quais',
        value: `${formatDppaValue(overview.segregatedKpis.dppa.localInspecteT, 'decimal')} T`,
        sub: `Étab. PP/PDP : ${formatDppaValue(overview.segregatedKpis.dppa.etabInspectesT, 'decimal')} T`,
        accent: 'blue',
      },
      {
        label: 'DPPA · Import / Export & Certif.',
        value: `${formatDppaValue(overview.segregatedKpis.dppa.importAdmisT, 'decimal')} / ${formatDppaValue(overview.segregatedKpis.dppa.exportControleT, 'decimal')} T`,
        sub: `Certificats IX : ${formatDppaValue(overview.segregatedKpis.dppa.certificatsTotal, 'integer')}`,
        accent: 'blue',
      },
    ]);

    if (overview.missingReports.length > 0) {
      pdf.table(
        `Reportings manquants ou non transmis (${overview.missingReports.length})`,
        ['Division', 'Direction régionale', 'Service vétérinaire', 'Statut actuel'],
        overview.missingReports.slice(0, 60).map((m) => [
          m.divisionCode,
          m.regionName,
          m.serviceName,
          m.statusLabel,
        ]),
      );
    }

    return attachment(new Uint8Array(await pdf.save()), filename, type);
  }

  // Excel Workbook DCA
  const book = new ExcelJS.Workbook();
  book.creator = 'ONSSA — Direction du Contrôle de l’Alimentation (DCA)';

  // Sheet 1: Synthèse DCA
  const ws1 = book.addWorksheet('Synthèse DCA', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: 'FF0F2D47' } },
  });
  ws1.columns = [
    { width: 34 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
  ];
  ws1.mergeCells('A1:G1');
  ws1.mergeCells('A2:G2');
  ws1.getRow(1).height = 30;
  ws1.getRow(2).height = 22;
  ws1.getCell('A1').value = safeCell(
    `ONSSA · TABLEAU DE BORD TRANSVERSAL DCA (${overview.periodLabel.toUpperCase()})`,
  );
  ws1.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  ws1.getCell('A1').alignment = { vertical: 'middle', indent: 1 };
  ws1.getCell('A2').value = safeCell(subtitle);
  ws1.getCell('A2').font = { bold: true, size: 10.5, color: { argb: 'FFDBEAFE' } };
  ws1.getCell('A2').alignment = { vertical: 'middle', indent: 1 };
  for (const rNum of [1, 2]) {
    for (let c = 1; c <= 7; c++) {
      ws1.getRow(rNum).getCell(c).fill = solidFill(
        rNum === 1 ? 'FF0F2D47' : 'FF1E3A8A',
      );
    }
  }

  const h1 = ws1.getRow(4);
  h1.height = 24;
  h1.values = [
    'Division / Périmètre',
    'Attendus',
    'Transmis',
    'Validés',
    'Manquants',
    'Taux transmission (%)',
    'Taux validation (%)',
  ];
  for (let c = 1; c <= 7; c++) {
    h1.getCell(c).fill = solidFill('FF0F2D47');
    h1.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h1.getCell(c).border = THIN_BORDER;
  }

  const divRows = [
    {
      label: 'DPA — Division des Produits Animaux',
      ...overview.divisionSummaries.dpa,
    },
    {
      label: 'DPPA — Division des Produits de la Pêche et de l’Aquaculture',
      ...overview.divisionSummaries.dppa,
    },
    {
      label: 'DCA — Consolidation globale (DPA + DPPA)',
      ...overview.divisionSummaries.global,
    },
  ];
  divRows.forEach((d, idx) => {
    const row = ws1.getRow(5 + idx);
    row.height = 22;
    row.values = [
      d.label,
      d.expected,
      d.transmitted,
      d.validated,
      d.missing,
      d.transmissionRate,
      d.validationRate,
    ];
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).border = THIN_BORDER;
      if (idx === 2) {
        row.getCell(c).fill = solidFill('FFE2E8F0');
        row.getCell(c).font = { bold: true };
      }
      if (c >= 2 && c <= 5) row.getCell(c).numFmt = '#,##0';
      if (c >= 6) row.getCell(c).numFmt = '0.0" %"';
    }
  });

  // Segregated operational KPIs section (no cross-division summing)
  ws1.getRow(9).height = 22;
  ws1.getCell('A9').value =
    'INDICATEURS MÉTIERS PAR DIVISION (UNITÉS SÉPARÉES — SANS CUMUL HÉTÉROGÈNE)';
  ws1.getCell('A9').font = { bold: true, size: 11, color: { argb: 'FF0F2D47' } };

  const kpiHead = ws1.getRow(10);
  kpiHead.height = 22;
  kpiHead.values = ['Division', 'Indicateur', 'Valeur', 'Unité'];
  for (let c = 1; c <= 4; c++) {
    kpiHead.getCell(c).fill = solidFill('FF334155');
    kpiHead.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    kpiHead.getCell(c).border = THIN_BORDER;
  }

  const segRows: [string, string, number, string, 'int' | 'dec'][] = [
    ['DPA', 'Quantités contrôlées PAOA (Marché local)', overview.segregatedKpis.dpa.localControleT, 't', 'int'],
    ['DPA', 'Quantités saisies PAOA (Marché local)', overview.segregatedKpis.dpa.localSaisiesT, 't', 'int'],
    ['DPA', 'Sorties de contrôle & inspections', overview.segregatedKpis.dpa.sorties, 'sorties', 'int'],
    ['DPA', 'Importations / Exportations PAOA', overview.segregatedKpis.dpa.importT + overview.segregatedKpis.dpa.exportT, 't', 'int'],
    ['DPPA', 'Quantités inspectées (Quais, halles, MG)', overview.segregatedKpis.dppa.localInspecteT, 'T', 'dec'],
    ['DPPA', 'Établissements PP, PDP & Aquaculture', overview.segregatedKpis.dppa.etabInspectesT, 'T', 'dec'],
    ['DPPA', 'Importations admises / Export contrôlé', overview.segregatedKpis.dppa.importAdmisT + overview.segregatedKpis.dppa.exportControleT, 'T', 'dec'],
    ['DPPA', 'Certificats sanitaires émis (Section IX)', overview.segregatedKpis.dppa.certificatsTotal, 'certif.', 'int'],
  ];
  segRows.forEach(([div, lbl, val, unit, kind], idx) => {
    const r = ws1.getRow(11 + idx);
    r.height = 20;
    r.values = [div, lbl, val, unit];
    for (let c = 1; c <= 4; c++) {
      r.getCell(c).border = THIN_BORDER;
      r.getCell(c).fill = solidFill(div === 'DPA' ? 'FFF0FDFA' : 'FFF0F9FF');
    }
    r.getCell(1).font = { bold: true };
    r.getCell(3).numFmt = kind === 'dec' ? '#,##0.00' : '#,##0';
    void idx;
  });

  const chartTrend = renderTrendChartSvg({
    title: 'Évolution comparée de la transmission DPA vs DPPA (%)',
    subtitle: overview.scopeLabel,
    labels: overview.trendSeries.map((t) => t.label),
    percent: true,
    series: [
      {
        name: 'DPA · Transmission (%)',
        values: overview.trendSeries.map((t) => t.dpaTransmissionRate),
        color: '#0B6E69',
      },
      {
        name: 'DPPA · Transmission (%)',
        values: overview.trendSeries.map((t) => t.dppaTransmissionRate),
        color: '#0369A1',
      },
    ],
  });
  const chartBars = renderHorizontalBarChartSvg({
    title: 'Taux de transmission par Direction régionale (%)',
    subtitle: overview.periodLabel,
    items: overview.regions.map((r) => ({
      label: r.name,
      primary: r.dpaTransmissionRate,
      secondary: r.dppaTransmissionRate,
    })),
    primaryLabel: 'DPA (%)',
    secondaryLabel: 'DPPA (%)',
    primaryColor: '#0B6E69',
    secondaryColor: '#0369A1',
  });
  const [pngT, pngB] = await Promise.all([
    svgToPngBuffer(chartTrend),
    svgToPngBuffer(chartBars),
  ]);
  ws1.addImage(
    book.addImage({
      buffer: pngT as unknown as ExcelJS.Buffer,
      extension: 'png',
    }),
    { tl: { col: 0, row: 20 }, ext: { width: 540, height: 250 } },
  );
  ws1.addImage(
    book.addImage({
      buffer: pngB as unknown as ExcelJS.Buffer,
      extension: 'png',
    }),
    { tl: { col: 3, row: 20 }, ext: { width: 540, height: 250 } },
  );

  // Sheet 2: Comparatif Régional
  const ws2 = book.addWorksheet('Comparatif Régions', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws2.columns = [
    { header: 'Direction régionale', width: 30 },
    { header: 'Services', width: 10 },
    { header: 'DPA Transmis', width: 14 },
    { header: 'DPA Validés', width: 14 },
    { header: 'DPA (%)', width: 12 },
    { header: 'DPPA Transmis', width: 14 },
    { header: 'DPPA Validés', width: 14 },
    { header: 'DPPA (%)', width: 12 },
    { header: 'Global DCA (%)', width: 14 },
  ];
  const h2 = ws2.getRow(1);
  h2.height = 24;
  for (let c = 1; c <= 9; c++) {
    h2.getCell(c).fill = solidFill('FF0F2D47');
    h2.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h2.getCell(c).border = THIN_BORDER;
  }
  overview.regions.forEach((reg, idx) => {
    const row = ws2.addRow([
      reg.name,
      reg.serviceCount,
      reg.dpaTransmitted,
      reg.dpaValidated,
      reg.dpaTransmissionRate,
      reg.dppaTransmitted,
      reg.dppaValidated,
      reg.dppaTransmissionRate,
      reg.combinedTransmissionRate,
    ]);
    for (let c = 1; c <= 9; c++) {
      row.getCell(c).border = THIN_BORDER;
      if (idx % 2 === 1) row.getCell(c).fill = solidFill('FFF8FAFC');
      if ([5, 8, 9].includes(c)) row.getCell(c).numFmt = '0.0" %"';
    }
  });

  // Sheet 3: Matrice Services & Manquants
  const ws3 = book.addWorksheet('Suivi Services & Manquants', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws3.columns = [
    { header: 'Direction régionale', width: 28 },
    { header: 'Service vétérinaire', width: 42 },
    { header: 'Type', width: 14 },
    { header: 'Statut DPA', width: 20 },
    { header: 'Complétude DPA (%)', width: 18 },
    { header: 'Statut DPPA', width: 20 },
    { header: 'Complétude DPPA (%)', width: 18 },
  ];
  const h3 = ws3.getRow(1);
  h3.height = 24;
  for (let c = 1; c <= 7; c++) {
    h3.getCell(c).fill = solidFill('FF0F2D47');
    h3.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h3.getCell(c).border = THIN_BORDER;
  }
  overview.serviceMatrix.forEach((s, idx) => {
    const row = ws3.addRow([
      s.regionName,
      s.serviceName,
      s.serviceKind === 'FRONTALIER' ? 'Frontalier' : 'Provincial',
      s.dpaStatus === 'NON_INTRODUIT'
        ? 'Non introduit'
        : formatReportStatus(s.dpaStatus, s.dpaRevokedByRole),
      s.dpaCompletion,
      s.dppaStatus === 'NON_INTRODUIT'
        ? 'Non introduit'
        : formatReportStatus(s.dppaStatus, s.dppaRevokedByRole),
      s.dppaCompletion,
    ]);
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).border = THIN_BORDER;
      if (idx % 2 === 1) row.getCell(c).fill = solidFill('FFF8FAFC');
    }
  });

  const buffer = new Uint8Array((await book.xlsx.writeBuffer()) as ArrayBuffer);
  return attachment(buffer, filename, type);
}
