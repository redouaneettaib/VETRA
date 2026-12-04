import ExcelJS from 'exceljs';
import {
  format,
  formatDeltaPct,
  formatHorizonLabel,
  formatVariationLabel,
  rubricLabels,
  type Analysis,
} from './analytics';
import {
  renderColumnComboChartSvg,
  renderHorizontalBarChartSvg,
  renderTrendChartSvg,
  svgToPngBuffer,
} from './bi-charts-svg';
import { attachment, pdfTables, type PdfKpiCard } from './pdf-tables';

const CHART_PALETTE = [
  '#0B6E69',
  '#1D4ED8',
  '#D97706',
  '#BE123C',
  '#4F46E5',
  '#0F766E',
  '#7C3AED',
  '#334155',
];

function safeCell(value: unknown): string {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function calcRowHeight(
  texts: { text: string; colWidth: number }[],
  minHeight = 22,
): number {
  let maxLines = 1;
  for (const { text, colWidth } of texts) {
    const clean = String(text ?? '');
    if (!clean) continue;
    const charsPerLine = Math.max(8, Math.floor(colWidth * 0.92));
    const lines = clean
      .split('\n')
      .reduce(
        (sum, seg) => sum + Math.max(1, Math.ceil(seg.length / charsPerLine)),
        0,
      );
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, Math.min(84, Math.round(maxLines * 14.5 + 8)));
}

function trendBadge(
  current: number | null,
  previous: number | null,
  pct: number | null,
): string {
  if (current == null || previous == null) return '—';
  const delta = current - previous;
  const label = formatVariationLabel(current, previous, pct);
  if (delta > 0) return `▲ ${label}`;
  if (delta < 0) return `▼ ${label}`;
  return '● Stable';
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  left: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  bottom: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  right: { style: 'thin', color: { argb: 'FFD5E0EA' } },
};

function styleHeaderRow(row: ExcelJS.Row, bgArgb = 'FF075456') {
  row.height = 30;
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgArgb },
    };
    cell.font = {
      name: 'Calibri',
      size: 10.5,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.alignment = {
      wrapText: true,
      vertical: 'middle',
      horizontal: 'left',
    };
    cell.border = THIN_BORDER;
  });
}

function styleDataCell(
  cell: ExcelJS.Cell,
  options: {
    numeric?: boolean;
    percent?: boolean;
    zebra?: boolean;
    bold?: boolean;
    fillArgb?: string;
    fontColor?: string;
    align?: 'left' | 'center' | 'right';
  } = {},
) {
  cell.font = {
    name: 'Calibri',
    size: 10,
    bold: Boolean(options.bold),
    color: { argb: options.fontColor ?? 'FF102A43' },
  };
  cell.border = THIN_BORDER;
  cell.alignment = {
    vertical: 'middle',
    wrapText: !options.numeric,
    horizontal: options.align ?? (options.numeric ? 'right' : 'left'),
  };
  if (options.fillArgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options.fillArgb },
    };
  } else if (options.zebra) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF7FAFC' },
    };
  }
  if (options.numeric && typeof cell.value === 'number') {
    cell.numFmt = options.percent ? '0.0" %"' : '#,##0';
  }
}

function configureLandscapePrint(ws: ExcelJS.Worksheet) {
  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
}

export async function exportAnalysis(analysis: Analysis, type: 'pdf' | 'xlsx') {
  const { filters, period, results, indicators, periods, metric, bi } = analysis;
  const indicatorMap = new Map(indicators.map((item) => [item.id, item]));
  const explicitMetrics = (filters.metrics ?? []).filter((id) =>
    indicatorMap.has(id),
  );
  const selectedIds =
    explicitMetrics.length > 0
      ? explicitMetrics
      : analysis.selectedMetrics?.length
        ? analysis.selectedMetrics
        : metric && indicatorMap.has(metric)
          ? [metric]
          : [];
  const selectedItems = selectedIds
    .map((id) => indicatorMap.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const active = selectedItems[0] ?? indicatorMap.get(metric);
  const isSeparateLayout =
    filters.layout === 'separate' && selectedItems.length > 1;

  const title = `Reporting BI ${filters.mode === 'year' ? 'annuel' : 'mensuel'} · ${period}`;
  const slugScope = bi.scopeLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const filename = `e-Reporting_BI_${slugScope || 'DPA'}_${filters.year}${filters.mode === 'month' ? '-' + String(filters.month).padStart(2, '0') : ''}.${type}`;
  const selectedRubricsLabel =
    filters.rubrics.map((id) => rubricLabels[id]).join(' · ') ||
    'Toutes les rubriques';
  const generatedOn = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const subtitle = `${bi.scopeLabel} · ${bi.validatedCount}/${bi.expectedCount} rapports validés (${bi.coverageRate} %) · Généré le ${generatedOn}`;

  const getDelta = (now: number | null, prev: number | null) =>
    now == null || prev == null ? null : Math.round(now - prev);

  // Helper to aggregate a parameter across results for a single trend point or period
  const aggregateValues = (
    vals: (number | null)[],
    percent: boolean,
  ): number | null => {
    const present = vals.filter((v): v is number => v != null);
    if (!present.length) return null;
    const total = present.reduce((sum, v) => sum + v, 0);
    return percent ? Math.round(total / present.length) : Math.round(total);
  };

  // Pick concise executive list of parameters for Comparative Pivot & Évolution sheets
  // (never a 500-row blank raw dump!)
  const pivotItems = (() => {
    if (selectedItems.length > 0) return selectedItems.slice(0, 12);
    // Otherwise pick up to 10 most active non-zero indicators
    return indicators
      .filter((item) =>
        results.some(
          (r) =>
            (r.current.values[item.id] ?? 0) > 0 ||
            r.trend.some((p) => (p.values[item.id] ?? 0) > 0),
        ),
      )
      .slice(0, 10);
  })();

  const horizonLabel = formatHorizonLabel(filters, periods);
  const isCustomComparison = Boolean(
    filters.compareMonths?.length || filters.compareYears?.length,
  );

  const pivotSeries = pivotItems.map((item, idx) => {
    const current = aggregateValues(
      results.map((r) => r.current.values[item.id] ?? null),
      item.percent,
    );
    const previous = aggregateValues(
      results.map((r) => r.previous.values[item.id] ?? null),
      item.percent,
    );
    const trendValues = periods.map((_, pIdx) =>
      aggregateValues(
        results.map((r) => r.trend[pIdx]?.values[item.id] ?? null),
        item.percent,
      ),
    );
    const total = trendValues.reduce<number>((s, v) => s + (v ?? 0), 0);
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
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      current,
      previous,
      trendValues,
      total,
      compStart,
      compEnd,
    };
  });

  const coverageHead = [
    'Périmètre / Service',
    'Rapports validés',
    'Rapports attendus',
    'Taux de couverture (%)',
    'Période précédente',
    'Écart',
  ];
  const coverage = results.map((result) => {
    const expected = result.services * (filters.mode === 'year' ? 12 : 1);
    const rate = expected
      ? Math.round((result.current.count / expected) * 1000) / 10
      : 0;
    return [
      safeCell(result.name),
      result.current.count,
      expected,
      rate,
      result.previous.count,
      result.current.count - result.previous.count,
    ];
  });

  const shortPeriods = periods.map((p) =>
    filters.trend === 'months' && periods.length > 4
      ? p.label.slice(0, 3)
      : p.label,
  );

  // =========================================================================
  // PDF EXECUTIVE BI DOSSIER
  // =========================================================================
  if (type === 'pdf') {
    const pdf = await pdfTables(title, subtitle);
    pdf.sectionBanner(
      '1. Synthèse exécutive — Indicateurs clés DPA',
      `Périmètre : ${bi.scopeLabel} · Rubriques : ${selectedRubricsLabel}`,
    );

    const cards: PdfKpiCard[] = bi.kpis.map((kpi) => ({
      label: kpi.shortLabel,
      value: `${format(kpi.current)}${kpi.unit ? ' ' + kpi.unit : ''}`,
      sub: `Préc. ${format(kpi.previous)}`,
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

    // Multi-Parameter Power BI Selection Section in PDF
    if (pivotSeries.length > 0 && explicitMetrics.length > 0) {
      pdf.sectionBanner(
        `2. Analyse comparative multi-paramètres (${pivotSeries.length} paramètre${pivotSeries.length > 1 ? 's' : ''})`,
        `${bi.scopeLabel} · Horizon : ${horizonLabel} · Affichage : ${isSeparateLayout ? 'Fiches séparées' : 'Comparaison superposée'}`,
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
            s.item.percent,
          );
        }
      } else {
        pdf.chart(
          `Comparaison des paramètres sélectionnés · ${bi.scopeLabel}`,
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
          pivotSeries.every((s) => s.item.percent),
        );
      }

      // Concise Executive Pivot Table for the selected parameters
      const nonEmptyIdx = periods
        .map((_, idx) => idx)
        .filter((idx) => pivotSeries.some((s) => s.trendValues[idx] != null));
      const shownIdx = nonEmptyIdx.length
        ? nonEmptyIdx.slice(-8)
        : periods.map((_, idx) => idx).slice(-6);
      pdf.table(
        'Tableau croisé comparatif des paramètres sélectionnés',
        [
          'Paramètre',
          ...shownIdx.map((i) => shortPeriods[i]),
          ...(shownIdx.length > 1 ? ['Total'] : []),
          'Var.',
        ],
        pivotSeries.map((s) => [
          `${s.item.rubric} · ${s.item.label}`,
          ...shownIdx.map((i) => format(s.trendValues[i], s.item.percent)),
          ...(shownIdx.length > 1
            ? [s.item.percent ? format(s.current, true) : format(s.total)]
            : []),
          formatVariationLabel(
            s.compEnd,
            s.compStart,
            formatDeltaPct(s.compEnd, s.compStart),
          ),
        ]),
      );
    } else {
      const hasBiVolumeData = bi.volumesTrend.some(
        (pt) => pt.localControleT > 0 || pt.importT > 0 || pt.exportT > 0,
      );
      if (hasBiVolumeData) {
        pdf.chart(
          `Évolution des volumes PAOA contrôlés (tonnes) · ${bi.scopeLabel}`,
          shortPeriods,
          [
            {
              name: 'Marché local contrôlé (t)',
              values: bi.volumesTrend.map((v) => v.localControleT),
            },
            {
              name: 'Importations (t)',
              values: bi.volumesTrend.map((v) => v.importT),
            },
            {
              name: 'Exportations (t)',
              values: bi.volumesTrend.map((v) => v.exportT),
            },
          ],
          false,
        );
      } else if (active) {
        pdf.chart(
          `Courbe de l’indicateur · ${active.rubric} · ${active.label}`,
          shortPeriods,
          results.slice(0, 5).map((group) => ({
            name: group.name,
            values: group.trend.map((point) => point.values[active.id]),
          })),
          active.percent,
        );
      }
    }

    // Section: Sector Controls & Comparative Ranking Charts
    pdf.sectionBanner(
      'Analyses sectorielles, classement territorial et couverture',
      `${bi.scopeLabel} · ${period}`,
    );

    const activeSectors = bi.establishmentSectors.filter(
      (s) => s.evaluations > 0 || s.inspections > 0 || s.agrements > 0,
    );
    if (activeSectors.length > 0) {
      pdf.barChart(
        'Contrôles sanitaires par filière d’établissement (II.A)',
        activeSectors.map((s) => ({
          label: s.sector,
          primary: s.evaluations,
          secondary: s.inspections,
        })),
        ['Évaluations sanitaires', 'Inspections sanitaires'],
      );
    }

    if (bi.topEntities.length > 0) {
      const entityTitle =
        bi.topEntitiesKind === 'region'
          ? 'Classement comparatif par Direction régionale'
          : 'Classement comparatif par Service vétérinaire';
      const hasVol = bi.topEntities.some((e) => e.controleT + e.importExportT > 0);
      pdf.barChart(
        entityTitle,
        bi.topEntities.slice(0, 8).map((e) => ({
          label: e.name,
          primary: hasVol ? e.controleT + e.importExportT : e.validated,
          suffix: hasVol ? 't' : 'rapp.',
        })),
        [hasVol ? 'Volumes contrôlés PAOA (t)' : 'Rapports validés'],
      );
    } else if (bi.pv.total > 0 || bi.decisions.agrements > 0) {
      pdf.barChart(
        'Répartition des procès-verbaux (PV) & décisions sanitaires',
        [
          { label: 'PV constatation d’infraction', primary: bi.pv.constatation },
          { label: 'PV consignation', primary: bi.pv.consignation },
          { label: 'PV saisie', primary: bi.pv.saisie },
          { label: 'PV destruction', primary: bi.pv.destruction },
          { label: 'PV prélèvement analytique', primary: bi.pv.prelevement },
          { label: 'PV mise en demeure', primary: bi.pv.miseEnDemeure },
          { label: 'Agréments délivrés (II.B)', primary: bi.decisions.agrements },
        ].filter((item) => item.primary > 0),
        ['Nombre d’actes'],
      );
    }

    pdf.table(
      'Couverture des remontées validées',
      coverageHead,
      coverage.map((row) => [
        row[0],
        format(Number(row[1])),
        format(Number(row[2])),
        `${row[3]} %`,
        format(Number(row[4])),
        `${Number(row[5]) > 0 ? '+' : ''}${format(Number(row[5]))}`,
      ]),
    );

    // Active-only Official DPA Synthesis Table (no zero-noise!)
    const dpaRows = bi.dpa.current.indicators
      .map((item, idx) => {
        const prev = bi.dpa.previous.indicators[idx]?.value ?? 0;
        return { item, prev };
      })
      .filter(({ item, prev }) => item.isTotal || item.value > 0 || prev > 0);

    if (dpaRows.length > 0) {
      pdf.sectionBanner(
        'Synthèse officielle des indicateurs DPA (actifs)',
        `Comparaison ${period} vs période précédente`,
      );
      pdf.table(
        'Indicateurs consolidés du contrôle sanitaire (DPA)',
        ['Volet', 'Indicateur DPA', 'Actuel', 'Précédent', 'Écart', 'Var.'],
        dpaRows.map(({ item, prev }) => {
          const delta = item.value - prev;
          const pct = formatDeltaPct(item.value, prev);
          return [
            item.section,
            item.label,
            format(item.value),
            format(prev),
            `${delta > 0 ? '+' : ''}${format(delta)}`,
            formatVariationLabel(item.value, prev, pct),
          ];
        }),
      );
    }

    const activeEstRows = bi.dpa.current.establishments.filter(
      (est) =>
        est.isTotal ||
        (!est.isHeading &&
          (est.evaluations > 0 ||
            est.inspections > 0 ||
            est.agrements > 0 ||
            est.suspensions > 0 ||
            est.retraits > 0)),
    );
    if (activeEstRows.length > 1) {
      pdf.table(
        'Synthèse des établissements (II.A & II.B)',
        [
          'Type d’établissement',
          'Éval.',
          'Insp.',
          'Susp.',
          'Retr.',
          'Rétab.',
          'Agrém.',
        ],
        activeEstRows.map((est) => [
          est.label,
          format(est.evaluations),
          format(est.inspections),
          format(est.suspensions),
          format(est.retraits),
          format(est.retablissements),
          format(est.agrements),
        ]),
      );
    }

    return attachment(new Uint8Array(await pdf.save()), filename, type);
  }

  // =========================================================================
  // EXCEL (.XLSX) — EXECUTIVE POWER BI WORKBOOK (MOBILE & DESKTOP READY)
  // Zero xSplit freeze panes, auto-fitted row heights, zero raw clutter dumps,
  // pure vector-glyph PNG charts (0 tofu boxes on any OS).
  // =========================================================================
  const book = new ExcelJS.Workbook();
  book.creator = 'ONSSA — Reporting Officiel DPA / e-Reporting BI';
  book.created = new Date();
  book.modified = new Date();

  // --- SHEET 1: Tableau de bord BI ---
  const dash = book.addWorksheet('Tableau de bord BI', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: 'FF0F2D47' } },
  });
  configureLandscapePrint(dash);
  const dashColWidths = [40, 22, 13, 17, 17, 14, 15, 16];
  dash.columns = dashColWidths.map((width) => ({ width }));

  // Institutional Banner (Rows 1–3)
  dash.mergeCells('A1:H1');
  dash.mergeCells('A2:H2');
  dash.mergeCells('A3:H3');
  dash.getRow(1).height = 32;
  dash.getRow(2).height = 22;
  dash.getRow(3).height = 20;

  const titleCell = dash.getCell('A1');
  titleCell.value = `ONSSA · TABLEAU DE BORD BI — REPORTING OFFICIEL DPA (${period.toUpperCase()})`;
  titleCell.font = {
    name: 'Calibri',
    size: 14.5,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const scopeCell = dash.getCell('A2');
  scopeCell.value = safeCell(
    `Périmètre : ${bi.scopeLabel}   |   Type : ${filters.mode === 'year' ? 'Annuel' : 'Mensuel'}   |   Couverture : ${bi.validatedCount}/${bi.expectedCount} rapports validés (${bi.coverageRate} %)`,
  );
  scopeCell.font = {
    name: 'Calibri',
    size: 10.5,
    bold: true,
    color: { argb: 'FFD7F3EE' },
  };
  scopeCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const metaCell = dash.getCell('A3');
  metaCell.value = safeCell(
    `Rubriques : ${selectedRubricsLabel}   |   Édité le ${generatedOn}`,
  );
  metaCell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FFCBD5E1' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  for (let r = 1; r <= 3; r++) {
    for (let c = 1; c <= 8; c++) {
      dash.getRow(r).getCell(c).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: r === 1 ? 'FF0F2D47' : 'FF143A59' },
      };
    }
  }

  // Section 1: Executive KPI Synthesis Table
  dash.getRow(4).height = 10;
  dash.mergeCells('A5:H5');
  dash.getRow(5).height = 24;
  dash.getCell('A5').value = '1. SYNTHÈSE EXÉCUTIVE DES INDICATEURS CLÉS (DPA)';
  dash.getCell('A5').font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF0F2D47' },
  };
  dash.getCell('A5').alignment = { vertical: 'middle' };

  const kpiHeadRow = dash.getRow(6);
  kpiHeadRow.values = [
    'Indicateur clé de performance (KPI)',
    'Volet opérationnel',
    'Unité',
    `Période (${period})`,
    'Période précédente',
    'Écart',
    'Variation',
    'Tendance',
  ];
  styleHeaderRow(kpiHeadRow, 'FF075456');

  bi.kpis.forEach((kpi, idx) => {
    const r = dash.getRow(7 + idx);
    const varTxt = formatVariationLabel(kpi.current, kpi.previous, kpi.deltaPct);
    r.height = calcRowHeight([{ text: kpi.label, colWidth: dashColWidths[0] }], 23);
    r.values = [
      safeCell(kpi.label),
      safeCell(kpi.category),
      safeCell(kpi.unit),
      kpi.current,
      kpi.previous,
      kpi.delta,
      varTxt,
      trendBadge(kpi.current, kpi.previous, kpi.deltaPct),
    ];
    const zebra = idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: true, zebra });
    styleDataCell(r.getCell(2), { zebra });
    styleDataCell(r.getCell(3), { align: 'center', zebra });
    styleDataCell(r.getCell(4), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(5), { numeric: true, zebra });
    styleDataCell(r.getCell(6), { numeric: true, zebra });

    const isPos =
      kpi.delta === 0
        ? null
        : kpi.id === 'local_saisies'
          ? kpi.delta < 0
          : kpi.delta > 0;
    const badgeFill =
      isPos === true
        ? 'FFE8F7F0'
        : isPos === false
          ? 'FFFCECEE'
          : zebra
            ? 'FFF7FAFC'
            : undefined;
    const badgeColor =
      isPos === true ? 'FF0F764A' : isPos === false ? 'FFB42336' : 'FF475569';
    styleDataCell(r.getCell(7), {
      bold: true,
      align: 'right',
      fillArgb: badgeFill,
      fontColor: badgeColor,
    });
    styleDataCell(r.getCell(8), {
      bold: true,
      align: 'center',
      fillArgb: badgeFill,
      fontColor: badgeColor,
    });
  });

  // Section 2 & 3: Clean Non-Clipped Decisions & PV Strip (NO truncated Périmètre column!)
  dash.getRow(15).height = 10;
  dash.mergeCells('A16:D16');
  dash.mergeCells('E16:H16');
  dash.getRow(16).height = 24;
  dash.getCell('A16').value = '2. DÉCISIONS SANITAIRES (II.A / II.B) & TIAC';
  dash.getCell('A16').font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF0F2D47' },
  };
  dash.getCell('E16').value = '3. PROCÈS-VERBAUX (MARCHÉ LOCAL)';
  dash.getCell('E16').font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF0F2D47' },
  };

  const subHead = dash.getRow(17);
  subHead.values = [
    'Décision / Alerte sanitaire',
    'Rubrique',
    'Statut',
    'Total',
    'Type de procès-verbal (PV)',
    'Part (%)',
    'Nombre',
    'Volet',
  ];
  styleHeaderRow(subHead, 'FF123451');

  const decRows: [string, string, number][] = [
    ['Agréments sanitaires délivrés', 'II.B', bi.decisions.agrements],
    ['Évaluations d’agrément', 'II.B', bi.decisions.evaluationsAgrement],
    ['Évaluations de suivi', 'II.B', bi.decisions.evaluationsSuivi],
    ['Suspensions d’agrément', 'II.A', bi.decisions.suspensions],
    [
      'Retraits / Rétablissements',
      'II.A',
      bi.decisions.retraits + bi.decisions.retablissements,
    ],
    ['Foyers TIAC signalés', 'I.D', bi.dpa.current.tiac.foyers],
  ];
  const pvRows: [string, number][] = [
    ['PV de constatation d’infraction', bi.pv.constatation],
    ['PV de consignation', bi.pv.consignation],
    ['PV de saisie', bi.pv.saisie],
    ['PV de destruction', bi.pv.destruction],
    ['PV de prélèvement analytique', bi.pv.prelevement],
    ['PV de mise en demeure', bi.pv.miseEnDemeure],
  ];

  for (let i = 0; i < 6; i++) {
    const r = dash.getRow(18 + i);
    const zebra = i % 2 === 1;
    const [dLbl, dRub, dVal] = decRows[i];
    const [pLbl, pVal] = pvRows[i];
    const pvShare =
      bi.pv.total > 0 ? Math.round((pVal / bi.pv.total) * 1000) / 10 : 0;
    r.height = calcRowHeight(
      [
        { text: dLbl, colWidth: dashColWidths[0] },
        { text: pLbl, colWidth: dashColWidths[4] },
      ],
      24,
    );
    r.values = [
      dLbl,
      dRub,
      dVal > 0 ? 'Actif' : 'Aucun',
      dVal,
      pLbl,
      pvShare,
      pVal,
      'Marché local',
    ];
    styleDataCell(r.getCell(1), { zebra });
    styleDataCell(r.getCell(2), { align: 'center', zebra });
    styleDataCell(r.getCell(3), {
      align: 'center',
      zebra,
      fontColor: dVal > 0 ? 'FF0F764A' : 'FF64748B',
    });
    styleDataCell(r.getCell(4), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(5), { zebra });
    styleDataCell(r.getCell(6), { numeric: true, percent: true, zebra });
    styleDataCell(r.getCell(7), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(8), { align: 'center', zebra });
  }

  // Section 4: High-Resolution Vector-Glyph Charts (0 OS font dependency!)
  dash.getRow(24).height = 12;
  dash.mergeCells('A25:H25');
  dash.getRow(25).height = 24;
  dash.getCell('A25').value = '4. GRAPHIQUES ET COURBES D’ANALYSE BI';
  dash.getCell('A25').font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF0F2D47' },
  };

  const chartLabels = periods.map((p) => p.label);
  const hasVolumeCurve = bi.volumesTrend.some(
    (pt) => pt.localControleT > 0 || pt.importT > 0 || pt.exportT > 0,
  );

  // Chart 1: Exact Power BI selected parameters if chosen, otherwise PAOA volumes
  const chart1Svg =
    explicitMetrics.length > 0 && pivotSeries.length > 0
      ? renderTrendChartSvg({
          title:
            pivotSeries.length === 1
              ? `Évolution · ${pivotSeries[0].item.rubric} · ${pivotSeries[0].item.label}`
              : `Comparaison multi-paramètres (${pivotSeries.length}) · ${horizonLabel}`,
          subtitle: bi.scopeLabel,
          labels: chartLabels,
          percent: pivotSeries.every((s) => s.item.percent),
          series:
            results.length > 1 && pivotSeries.length === 1
              ? results.slice(0, 5).map((g, idx) => ({
                  name: g.name,
                  values: g.trend.map(
                    (pt) => pt.values[pivotSeries[0].item.id] ?? null,
                  ),
                  color: CHART_PALETTE[idx % CHART_PALETTE.length],
                }))
              : pivotSeries.slice(0, 6).map((s) => ({
                  name: `${s.item.rubric} · ${s.item.label}`,
                  values: s.trendValues,
                  color: s.color,
                })),
        })
      : hasVolumeCurve
        ? renderTrendChartSvg({
            title: `Évolution des volumes PAOA contrôlés · ${horizonLabel}`,
            subtitle: bi.scopeLabel,
            labels: chartLabels,
            unit: 'tonnes',
            series: [
              {
                name: 'Marché local contrôlé (t)',
                values: bi.volumesTrend.map((v) => v.localControleT),
                color: '#0B6E69',
              },
              {
                name: 'Importations (t)',
                values: bi.volumesTrend.map((v) => v.importT),
                color: '#1D4ED8',
              },
              {
                name: 'Exportations (t)',
                values: bi.volumesTrend.map((v) => v.exportT),
                color: '#D97706',
              },
            ],
          })
        : renderTrendChartSvg({
            title: active
              ? `Courbe d’évolution · ${active.label}`
              : 'Évolution des activités',
            subtitle: bi.scopeLabel,
            labels: chartLabels,
            percent: active?.percent ?? false,
            series: active
              ? results.slice(0, 4).map((g) => ({
                  name: g.name,
                  values: g.trend.map((p) => p.values[active.id]),
                }))
              : [
                  {
                    name: 'Rapports transmis',
                    values: bi.volumesTrend.map((v) => v.transmitted),
                  },
                ],
          });

  // Chart 2: Establishments II.A Controls OR Selected Multi-Parameter Totals Bar
  const sectorsWithData = bi.establishmentSectors.filter(
    (s) => s.evaluations > 0 || s.inspections > 0,
  );
  const chart2Svg =
    explicitMetrics.length > 1 && pivotSeries.length > 1
      ? renderHorizontalBarChartSvg({
          title: `Comparatif cumulé des paramètres sélectionnés · ${period}`,
          subtitle: bi.scopeLabel,
          items: pivotSeries.slice(0, 8).map((s) => ({
            label: `${s.item.rubric} · ${s.item.label}`,
            primary: s.current ?? 0,
            secondary: s.previous ?? 0,
          })),
          primaryLabel: `Actuel (${period})`,
          secondaryLabel: 'Période précédente',
        })
      : sectorsWithData.length > 0
        ? renderHorizontalBarChartSvg({
            title: 'Contrôles sanitaires par filière d’établissement (II.A)',
            subtitle: `${bi.scopeLabel} · ${period}`,
            items: sectorsWithData.map((s) => ({
              label: s.sector,
              primary: s.evaluations,
              secondary: s.inspections,
            })),
            primaryLabel: 'Évaluations sanitaires',
            secondaryLabel: 'Inspections sanitaires',
          })
        : renderHorizontalBarChartSvg({
            title: 'Synthèse des indicateurs clés DPA',
            subtitle: `${bi.scopeLabel} · ${period}`,
            items: bi.kpis.slice(0, 6).map((k) => ({
              label: `${k.shortLabel} (${k.unit})`,
              primary: k.current,
            })),
            primaryLabel: `Période ${period}`,
          });

  // Chart 3: Monthly Transmission Cadence + Field Activity Combo Chart
  const fullYearSorties =
    filters.trend === 'months' && bi.volumesTrend.length === 12
      ? analysis.operational.byMonth.map(
          (_, idx) =>
            bi.volumesTrend.find((v) => v.month === idx + 1)?.sorties ?? 0,
        )
      : undefined;
  const chart3Svg = renderColumnComboChartSvg({
    title: `Cadence des transmissions & Sorties de contrôle · ${filters.year}`,
    subtitle: bi.scopeLabel,
    labels: analysis.operational.byMonth.map((m) => m.label),
    columns: analysis.operational.byMonth.map((m) => m.count),
    columnLabel: 'Rapports transmis',
    line: fullYearSorties,
    lineLabel: fullYearSorties ? 'Sorties de contrôle' : undefined,
  });

  // Chart 4: Comparative Ranking (Regions/Services) OR PV & Decisions Breakdown
  const chart4Svg =
    bi.topEntities.length > 0
      ? renderHorizontalBarChartSvg({
          title:
            bi.topEntitiesKind === 'region'
              ? 'Classement comparatif par Direction régionale'
              : 'Classement comparatif par Service vétérinaire',
          subtitle: `${period} · Classement par volume contrôlé & activité`,
          items: bi.topEntities.slice(0, 8).map((e) => ({
            label: e.name,
            primary:
              bi.topEntities.some((x) => x.controleT + x.importExportT > 0)
                ? e.controleT + e.importExportT
                : e.validated,
          })),
          primaryLabel: bi.topEntities.some(
            (x) => x.controleT + x.importExportT > 0,
          )
            ? 'Volumes PAOA contrôlés (t)'
            : 'Rapports validés',
          unit: bi.topEntities.some((x) => x.controleT + x.importExportT > 0)
            ? 't'
            : '',
          primaryColor: '#1D4ED8',
        })
      : renderHorizontalBarChartSvg({
          title: 'Répartition des procès-verbaux & décisions sanitaires',
          subtitle: `${bi.scopeLabel} · ${period}`,
          items: [
            { label: 'PV constatation infraction', primary: bi.pv.constatation },
            { label: 'PV consignation', primary: bi.pv.consignation },
            { label: 'PV saisie', primary: bi.pv.saisie },
            { label: 'PV destruction', primary: bi.pv.destruction },
            { label: 'PV prélèvement analytique', primary: bi.pv.prelevement },
            { label: 'PV mise en demeure', primary: bi.pv.miseEnDemeure },
            {
              label: 'Agréments sanitaires (II.B)',
              primary: bi.decisions.agrements,
            },
          ],
          primaryLabel: 'Nombre d’actes enregistrés',
          primaryColor: '#0F2D47',
        });

  const [png1, png2, png3, png4] = await Promise.all([
    svgToPngBuffer(chart1Svg),
    svgToPngBuffer(chart2Svg),
    svgToPngBuffer(chart3Svg),
    svgToPngBuffer(chart4Svg),
  ]);

  const img1 = book.addImage({
    buffer: png1 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });
  const img2 = book.addImage({
    buffer: png2 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });
  const img3 = book.addImage({
    buffer: png3 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });
  const img4 = book.addImage({
    buffer: png4 as unknown as ExcelJS.Buffer,
    extension: 'png',
  });

  dash.addImage(img1, {
    tl: { col: 0, row: 26 },
    ext: { width: 575, height: 272 },
  });
  dash.addImage(img2, {
    tl: { col: 4, row: 26 },
    ext: { width: 575, height: 272 },
  });
  dash.addImage(img3, {
    tl: { col: 0, row: 42 },
    ext: { width: 575, height: 262 },
  });
  dash.addImage(img4, {
    tl: { col: 4, row: 42 },
    ext: { width: 575, height: 262 },
  });

  // --- SHEET 2: Analyse comparative (Executive Power BI Pivot Table) ---
  const pivotWs = book.addWorksheet('Analyse comparative', {
    views: [{ showGridLines: true, state: 'frozen', ySplit: 3 }],
    properties: { tabColor: { argb: 'FF0B6E69' } },
  });
  configureLandscapePrint(pivotWs);

  const pivotColCount = 2 + shortPeriods.length + 2;
  pivotWs.columns = [
    { width: 12 }, // Rubrique
    { width: 42 }, // Paramètre
    ...shortPeriods.map(() => ({ width: 11 })),
    { width: 14 }, // Total
    { width: 14 }, // Variation
  ];

  pivotWs.mergeCells(1, 1, 1, pivotColCount);
  pivotWs.getRow(1).height = 28;
  pivotWs.getCell(1, 1).value = safeCell(
    `ANALYSE COMPARATIVE MULTI-PARAMÈTRES (POWER BI) · ${bi.scopeLabel} · ${period}`,
  );
  pivotWs.getCell(1, 1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F2D47' },
  };
  pivotWs.getCell(1, 1).font = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  pivotWs.getCell(1, 1).alignment = { vertical: 'middle', indent: 1 };

  const pivotHead = pivotWs.getRow(3);
  pivotHead.values = [
    'Rubrique',
    'Paramètre analysé',
    ...shortPeriods,
    'Total',
    'Variation',
  ];
  styleHeaderRow(pivotHead, 'FF075456');

  let pivotRowIdx = 4;
  pivotSeries.forEach((s, idx) => {
    const r = pivotWs.getRow(pivotRowIdx++);
    const pct = formatDeltaPct(s.compEnd, s.compStart);
    const varTxt = formatVariationLabel(s.compEnd, s.compStart, pct);
    const zebra = idx % 2 === 1;
    r.height = calcRowHeight([{ text: s.item.label, colWidth: 42 }], 22);
    r.values = [
      safeCell(s.item.rubric),
      safeCell(s.item.label),
      ...s.trendValues.map((v) => (v == null ? null : Math.round(v))),
      s.item.percent ? s.current : s.total,
      varTxt,
    ];
    styleDataCell(r.getCell(1), { bold: true, align: 'center', zebra });
    styleDataCell(r.getCell(2), { bold: true, zebra });
    for (let c = 3; c <= 2 + shortPeriods.length; c++) {
      styleDataCell(r.getCell(c), {
        numeric: true,
        percent: s.item.percent,
        zebra,
      });
    }
    styleDataCell(r.getCell(3 + shortPeriods.length), {
      numeric: true,
      percent: s.item.percent,
      bold: true,
      fillArgb: 'FFE6F4F1',
    });
    const delta =
      s.compEnd != null && s.compStart != null ? s.compEnd - s.compStart : 0;
    styleDataCell(r.getCell(4 + shortPeriods.length), {
      bold: true,
      align: 'right',
      zebra,
      fontColor:
        delta > 0 ? 'FF0F764A' : delta < 0 ? 'FFB42336' : 'FF475569',
    });
  });

  // If Separate layout selected, embed individual crisp vector-glyph charts below the pivot table!
  if (isSeparateLayout && pivotSeries.length > 1) {
    const separateCharts = await Promise.all(
      pivotSeries.slice(0, 6).map((s) =>
        svgToPngBuffer(
          renderTrendChartSvg({
            title: `${s.item.rubric} · ${s.item.label}`,
            subtitle: `${bi.scopeLabel} · ${horizonLabel}`,
            labels: chartLabels,
            percent: s.item.percent,
            series: [{ name: s.item.label, values: s.trendValues, color: s.color }],
            width: 680,
            height: 310,
          }),
        ),
      ),
    );
    const startRow = pivotRowIdx + 1;
    separateCharts.forEach((pngBuf, idx) => {
      const imgId = book.addImage({
        buffer: pngBuf as unknown as ExcelJS.Buffer,
        extension: 'png',
      });
      const colOffset = idx % 2 === 0 ? 0 : 6;
      const rowOffset = startRow + Math.floor(idx / 2) * 15;
      pivotWs.addImage(imgId, {
        tl: { col: colOffset, row: rowOffset },
        ext: { width: 520, height: 238 },
      });
    });
  }

  // --- SHEET 3: Indicateurs DPA (Grouped cleanly by Section, Zero-Noise Filtered!) ---
  const dpaWs = book.addWorksheet('Indicateurs DPA', {
    views: [{ state: 'frozen', ySplit: 3 }],
    properties: { tabColor: { argb: 'FF075456' } },
  });
  configureLandscapePrint(dpaWs);
  const dpaColWidths = [34, 48, 16, 16, 14, 15];
  dpaWs.columns = dpaColWidths.map((width) => ({ width }));

  dpaWs.mergeCells('A1:F1');
  dpaWs.getRow(1).height = 28;
  dpaWs.getCell('A1').value = safeCell(
    `SYNTHÈSE OFFICIELLE INDICATEURS DPA · ${bi.scopeLabel} · ${period}`,
  );
  dpaWs.getCell('A1').fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F2D47' },
  };
  dpaWs.getCell('A1').font = {
    name: 'Calibri',
    size: 12,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  dpaWs.getCell('A1').alignment = { vertical: 'middle', indent: 1 };

  const dpaHead = dpaWs.getRow(3);
  dpaHead.values = [
    'Sous-volet',
    'Indicateur du contrôle sanitaire (DPA)',
    `Actuel (${period})`,
    'Précédent',
    'Écart',
    'Variation',
  ];
  styleHeaderRow(dpaHead, 'FF075456');

  let dpaRowIdx = 4;
  let lastDpaSection = '';
  const activeDpaItems = bi.dpa.current.indicators
    .map((item, idx) => ({
      item,
      prev: bi.dpa.previous.indicators[idx]?.value ?? 0,
    }))
    .filter(({ item, prev }) => item.isTotal || item.value > 0 || prev > 0);

  activeDpaItems.forEach(({ item, prev }, idx) => {
    if (item.section !== lastDpaSection) {
      lastDpaSection = item.section;
      const secRow = dpaWs.getRow(dpaRowIdx++);
      secRow.height = 24;
      dpaWs.mergeCells(secRow.number, 1, secRow.number, 6);
      secRow.getCell(1).value = safeCell(item.section.toUpperCase());
      styleDataCell(secRow.getCell(1), {
        bold: true,
        fillArgb: 'FFEAF4F4',
        fontColor: 'FF075456',
      });
    }
    const delta = item.value - prev;
    const pct = formatDeltaPct(item.value, prev);
    const varTxt = formatVariationLabel(item.value, prev, pct);
    const r = dpaWs.getRow(dpaRowIdx++);
    r.height = calcRowHeight(
      [
        { text: item.subsection, colWidth: dpaColWidths[0] },
        { text: item.label, colWidth: dpaColWidths[1] },
      ],
      item.isTotal ? 24 : 21,
    );
    r.values = [
      safeCell(item.subsection),
      safeCell(item.label),
      item.value,
      prev,
      delta,
      varTxt,
    ];
    const fill = item.isTotal ? 'FFE6F4F1' : undefined;
    const zebra = !item.isTotal && idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(2), { bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(3), {
      numeric: true,
      bold: true,
      fillArgb: fill,
      zebra,
    });
    styleDataCell(r.getCell(4), {
      numeric: true,
      bold: item.isTotal,
      fillArgb: fill,
      zebra,
    });
    styleDataCell(r.getCell(5), {
      numeric: true,
      bold: item.isTotal,
      fillArgb: fill,
      zebra,
    });
    styleDataCell(r.getCell(6), {
      bold: item.isTotal,
      align: 'right',
      fillArgb: fill,
      zebra,
      fontColor:
        delta > 0 ? 'FF0F764A' : delta < 0 ? 'FFB42336' : 'FF475569',
    });
  });

  // Active-only Establishments II.A & II.B subtable
  const filteredEstablishments = bi.dpa.current.establishments.filter(
    (est) =>
      est.isTotal ||
      est.isHeading ||
      est.evaluations > 0 ||
      est.inspections > 0 ||
      est.suspensions > 0 ||
      est.retraits > 0 ||
      est.retablissements > 0 ||
      est.agrements > 0 ||
      est.evaluationsAgrement > 0 ||
      est.evaluationsSuivi > 0,
  );
  // Drop headings that have no active child right after them
  const cleanEstablishments = filteredEstablishments.filter((est, i, arr) => {
    if (!est.isHeading) return true;
    const next = arr[i + 1];
    return Boolean(next && !next.isHeading && !next.isTotal);
  });

  if (cleanEstablishments.length > 0) {
    dpaRowIdx += 2;
    dpaWs.mergeCells(dpaRowIdx, 1, dpaRowIdx, 9);
    dpaWs.getRow(dpaRowIdx).height = 24;
    dpaWs.getCell(dpaRowIdx, 1).value =
      'ÉTABLISSEMENTS AGROALIMENTAIRES & CONTRÔLES SANITAIRES ACTIFS (II.A & II.B)';
    dpaWs.getCell(dpaRowIdx, 1).font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FF0F2D47' },
    };
    dpaRowIdx++;

    const estHead = dpaWs.getRow(dpaRowIdx++);
    estHead.values = [
      'Type d’établissement',
      'Évaluations',
      'Inspections',
      'Suspensions',
      'Retraits',
      'Rétablissements',
      'Agréments',
      'Éval. agrément',
      'Éval. suivi',
    ];
    styleHeaderRow(estHead, 'FF123451');
    dpaWs.getColumn(7).width = 13;
    dpaWs.getColumn(8).width = 15;
    dpaWs.getColumn(9).width = 13;

    cleanEstablishments.forEach((est, idx) => {
      const r = dpaWs.getRow(dpaRowIdx++);
      if (est.isHeading) {
        r.height = 23;
        dpaWs.mergeCells(r.number, 1, r.number, 9);
        r.getCell(1).value = safeCell(est.label);
        styleDataCell(r.getCell(1), {
          bold: true,
          fillArgb: 'FFEAF4F4',
          fontColor: 'FF075456',
        });
        return;
      }
      r.height = calcRowHeight([{ text: est.label, colWidth: 34 }], 22);
      r.values = [
        safeCell(est.label),
        est.evaluations,
        est.inspections,
        est.suspensions,
        est.retraits,
        est.retablissements,
        est.agrements,
        est.evaluationsAgrement,
        est.evaluationsSuivi,
      ];
      const fill = est.isTotal
        ? 'FFE6F4F1'
        : est.isTopLevel
          ? 'FFF0F8F7'
          : undefined;
      const zebra = !fill && idx % 2 === 1;
      styleDataCell(r.getCell(1), {
        bold: Boolean(est.isTotal || est.isTopLevel),
        fillArgb: fill,
        zebra,
      });
      for (let c = 2; c <= 9; c++) {
        styleDataCell(r.getCell(c), {
          numeric: true,
          bold: Boolean(est.isTotal),
          fillArgb: fill,
          zebra,
        });
      }
    });
  }

  // --- SHEET 4: Synthèse par rubrique (Concise Active-Only Master Table, NO xSplit!) ---
  const synthWs = book.addWorksheet('Synthèse par rubrique', {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { tabColor: { argb: 'FF1D4ED8' } },
  });
  configureLandscapePrint(synthWs);
  const synthColWidths = [30, 46, 36, 17, 17, 13, 14];
  synthWs.columns = synthColWidths.map((width) => ({ width }));
  const synthHead = synthWs.getRow(1);
  synthHead.values = [
    'Rubrique',
    'Indicateur actif',
    'Périmètre / Service',
    `Période (${period})`,
    'Période précédente',
    'Écart',
    'Variation',
  ];
  styleHeaderRow(synthHead, 'FF075456');

  let synthRowIdx = 2;
  for (const [id, label] of Object.entries(rubricLabels)) {
    const rubricRows = indicators.filter(
      (item) =>
        item.rubric === id &&
        results.some(
          (r) =>
            r.current.values[item.id] != null ||
            r.previous.values[item.id] != null,
        ),
    );
    if (!rubricRows.length) continue;
    // Skip pure-zero clutter rows when there are active non-zero indicators in this rubric
    const nonZeroRows = rubricRows.filter((item) =>
      results.some(
        (r) =>
          (r.current.values[item.id] ?? 0) !== 0 ||
          (r.previous.values[item.id] ?? 0) !== 0,
      ),
    );
    const chosenRows = nonZeroRows.length > 0 ? nonZeroRows : rubricRows;

    for (const item of chosenRows) {
      for (const result of results) {
        const now = result.current.values[item.id];
        const prev = result.previous.values[item.id];
        const delta = getDelta(now, prev);
        const pct = formatDeltaPct(now, prev);
        const varTxt = formatVariationLabel(now, prev, pct);
        const r = synthWs.getRow(synthRowIdx++);
        const zebra = synthRowIdx % 2 === 1;
        const rubText = `${id} · ${label}`;
        r.height = calcRowHeight(
          [
            { text: rubText, colWidth: synthColWidths[0] },
            { text: item.label, colWidth: synthColWidths[1] },
            { text: result.name, colWidth: synthColWidths[2] },
          ],
          22,
        );
        r.values = [
          safeCell(rubText),
          safeCell(item.label),
          safeCell(result.name),
          now == null ? null : Math.round(now),
          prev == null ? null : Math.round(prev),
          delta,
          varTxt,
        ];
        styleDataCell(r.getCell(1), { zebra });
        styleDataCell(r.getCell(2), { bold: true, zebra });
        styleDataCell(r.getCell(3), { zebra });
        styleDataCell(r.getCell(4), {
          numeric: true,
          percent: item.percent,
          bold: true,
          zebra,
        });
        styleDataCell(r.getCell(5), {
          numeric: true,
          percent: item.percent,
          zebra,
        });
        styleDataCell(r.getCell(6), { numeric: true, zebra });
        styleDataCell(r.getCell(7), {
          align: 'right',
          bold: true,
          zebra,
          fontColor:
            delta != null && delta > 0
              ? 'FF0F764A'
              : delta != null && delta < 0
                ? 'FFB42336'
                : 'FF475569',
        });
      }
    }
  }
  synthWs.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 7 },
  };

  // --- SHEET 5: Couverture ---
  const covWs = book.addWorksheet('Couverture', {
    views: [{ state: 'frozen', ySplit: 1 }],
    properties: { tabColor: { argb: 'FF0F766E' } },
  });
  configureLandscapePrint(covWs);
  covWs.columns = [
    { width: 42 },
    { width: 18 },
    { width: 18 },
    { width: 22 },
    { width: 18 },
    { width: 14 },
  ];
  const covHeadRow = covWs.getRow(1);
  covHeadRow.values = coverageHead;
  styleHeaderRow(covHeadRow, 'FF075456');
  coverage.forEach((row, idx) => {
    const r = covWs.getRow(2 + idx);
    r.height = calcRowHeight([{ text: String(row[0]), colWidth: 42 }], 22);
    r.values = row;
    const zebra = idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: true, zebra });
    styleDataCell(r.getCell(2), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(3), { numeric: true, zebra });
    styleDataCell(r.getCell(4), {
      numeric: true,
      percent: true,
      bold: true,
      zebra,
    });
    styleDataCell(r.getCell(5), { numeric: true, zebra });
    styleDataCell(r.getCell(6), { numeric: true, zebra });
  });
  if (bi.topEntities.length > 0) {
    const startR = coverage.length + 4;
    const subH = covWs.getRow(startR);
    subH.values = [
      bi.topEntitiesKind === 'region'
        ? 'Direction régionale'
        : 'Service vétérinaire',
      'Rapports validés',
      'Attendus',
      'Couverture (%)',
      'Volumes PAOA (t)',
      'Sorties contrôle',
    ];
    styleHeaderRow(subH, 'FF123451');
    bi.topEntities.forEach((entity, idx) => {
      const r = covWs.getRow(startR + 1 + idx);
      r.height = calcRowHeight([{ text: entity.name, colWidth: 42 }], 21);
      const zebra = idx % 2 === 1;
      r.values = [
        safeCell(entity.name),
        entity.validated,
        entity.expected,
        entity.coverageRate,
        entity.controleT + entity.importExportT,
        entity.sorties,
      ];
      styleDataCell(r.getCell(1), { zebra });
      styleDataCell(r.getCell(2), { numeric: true, zebra });
      styleDataCell(r.getCell(3), { numeric: true, zebra });
      styleDataCell(r.getCell(4), {
        numeric: true,
        percent: true,
        bold: true,
        zebra,
      });
      styleDataCell(r.getCell(5), { numeric: true, zebra });
      styleDataCell(r.getCell(6), { numeric: true, zebra });
    });
  }

  // --- SHEET 6: Évolution (Focused ONLY on Selected/Key Indicators + Non-Empty Periods, NO xSplit!) ---
  const evoWs = book.addWorksheet('Évolution', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  configureLandscapePrint(evoWs);
  const evoCols = [
    'Indicateur',
    'Période',
    ...results.map((r) => safeCell(r.name)),
  ];
  evoWs.columns = evoCols.map((_, idx) => ({
    width: idx === 0 ? 48 : idx === 1 ? 15 : 26,
  }));
  const evoHead = evoWs.getRow(1);
  evoHead.values = evoCols;
  styleHeaderRow(evoHead, 'FF075456');

  let evoRowIdx = 2;
  const evoItems = pivotItems.length > 0 ? pivotItems : indicators.slice(0, 8);
  for (const item of evoItems) {
    periods.forEach((point, pIdx) => {
      const hasAnyValue = results.some(
        (r) => r.trend[pIdx]?.values[item.id] != null,
      );
      if (!hasAnyValue) return;
      const r = evoWs.getRow(evoRowIdx++);
      const zebra = evoRowIdx % 2 === 1;
      const labelTxt = `${item.rubric} · ${item.label}`;
      r.height = calcRowHeight([{ text: labelTxt, colWidth: 48 }], 21);
      r.values = [
        safeCell(labelTxt),
        safeCell(point.label),
        ...results.map((result) => {
          const v = result.trend[pIdx].values[item.id];
          return v == null ? null : Math.round(v);
        }),
      ];
      styleDataCell(r.getCell(1), { zebra });
      styleDataCell(r.getCell(2), { align: 'center', zebra });
      for (let c = 3; c <= evoCols.length; c++) {
        styleDataCell(r.getCell(c), {
          numeric: true,
          percent: item.percent,
          zebra,
        });
      }
    });
  }
  evoWs.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: evoCols.length },
  };

  // --- SHEETS 7+: Individual Populated Rubric Detail Tabs (ONLY when explicitly filtered by rubrics, or top populated tabs without clutter) ---
  const rubricsForTabs = filters.rubrics.length
    ? Object.entries(rubricLabels).filter(([id]) =>
        filters.rubrics.includes(id),
      )
    : Object.entries(rubricLabels);

  for (const [id] of rubricsForTabs) {
    const allRubricRows = indicators.filter(
      (item) =>
        item.rubric === id &&
        results.some(
          (result) =>
            result.current.values[item.id] != null ||
            result.previous.values[item.id] != null,
        ),
    );
    if (!allRubricRows.length) continue;
    const nonZero = allRubricRows.filter((item) =>
      results.some(
        (r) =>
          (r.current.values[item.id] ?? 0) !== 0 ||
          (r.previous.values[item.id] ?? 0) !== 0,
      ),
    );
    const rows = nonZero.length > 0 ? nonZero : allRubricRows;

    const ws = book.addWorksheet(id, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    configureLandscapePrint(ws);
    const tabColWidths = [48, 36, 18, 18, 14, 14];
    ws.columns = tabColWidths.map((width) => ({ width }));
    const head = ws.getRow(1);
    head.values = [
      'Indicateur',
      'Périmètre / Service',
      `Période (${period})`,
      'Période précédente',
      'Écart',
      'Variation',
    ];
    styleHeaderRow(head, 'FF075456');

    let rIdx = 2;
    for (const item of rows) {
      for (const result of results) {
        const now = result.current.values[item.id];
        const prev = result.previous.values[item.id];
        const delta = getDelta(now, prev);
        const pct = formatDeltaPct(now, prev);
        const varTxt = formatVariationLabel(now, prev, pct);
        const r = ws.getRow(rIdx++);
        r.height = calcRowHeight(
          [
            { text: item.label, colWidth: tabColWidths[0] },
            { text: result.name, colWidth: tabColWidths[1] },
          ],
          22,
        );
        const zebra = rIdx % 2 === 1;
        r.values = [
          safeCell(item.label),
          safeCell(result.name),
          now == null ? null : Math.round(now),
          prev == null ? null : Math.round(prev),
          delta,
          varTxt,
        ];
        styleDataCell(r.getCell(1), { bold: true, zebra });
        styleDataCell(r.getCell(2), { zebra });
        styleDataCell(r.getCell(3), {
          numeric: true,
          percent: item.percent,
          bold: true,
          zebra,
        });
        styleDataCell(r.getCell(4), {
          numeric: true,
          percent: item.percent,
          zebra,
        });
        styleDataCell(r.getCell(5), { numeric: true, zebra });
        styleDataCell(r.getCell(6), {
          align: 'right',
          bold: true,
          zebra,
          fontColor:
            delta != null && delta > 0
              ? 'FF0F764A'
              : delta != null && delta < 0
                ? 'FFB42336'
                : 'FF475569',
        });
      }
    }
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: 6 },
    };
  }

  return attachment(
    new Uint8Array((await book.xlsx.writeBuffer()) as ArrayBuffer),
    filename,
    type,
  );
}
