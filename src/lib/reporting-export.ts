import ExcelJS from 'exceljs';
import {
  format,
  formatDeltaPct,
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

function safeCell(value: unknown): string {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function fmtPctText(pct: number | null): string {
  if (pct == null) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

function trendLabel(delta: number | null, pct: number | null): string {
  if (delta == null) return '—';
  if (delta > 0) return pct != null ? `▲ +${pct.toFixed(1)} %` : '▲ Hausse';
  if (delta < 0) return pct != null ? `▼ ${pct.toFixed(1)} %` : '▼ Baisse';
  return '● Stable';
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  left: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  bottom: { style: 'thin', color: { argb: 'FFD5E0EA' } },
  right: { style: 'thin', color: { argb: 'FFD5E0EA' } },
};

function styleHeaderRow(row: ExcelJS.Row, bgArgb = 'FF075456') {
  row.height = 28;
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
    horizontal: options.numeric ? 'right' : 'left',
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
  const active = indicators.find((item) => item.id === metric);
  const title = `Reporting BI ${filters.mode === 'year' ? 'annuel' : 'mensuel'} · ${period}`;
  const slugScope = bi.scopeLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const filename = `e-Reporting_BI_${slugScope || 'DPA'}_${filters.year}${filters.mode === 'month' ? '-' + String(filters.month).padStart(2, '0') : ''}.${type}`;
  const selected =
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

  // =========================================================================
  // PDF EXECUTIVE BI DOSSIER
  // =========================================================================
  if (type === 'pdf') {
    const pdf = await pdfTables(title, subtitle);
    pdf.sectionBanner(
      '1. Synthèse exécutive — Indicateurs clés DPA',
      `Périmètre : ${bi.scopeLabel} · Rubriques : ${selected}`,
    );

    const cards: PdfKpiCard[] = bi.kpis.map((kpi) => ({
      label: kpi.shortLabel,
      value: `${format(kpi.current)}${kpi.unit ? ' ' + kpi.unit : ''}`,
      sub: `Préc. ${format(kpi.previous)}`,
      delta:
        kpi.deltaPct != null
          ? fmtPctText(kpi.deltaPct)
          : kpi.delta !== 0
            ? `${kpi.delta > 0 ? '+' : ''}${format(kpi.delta)}`
            : 'Stable',
      positive:
        kpi.delta === 0
          ? null
          : kpi.id === 'local_saisies'
            ? kpi.delta < 0
            : kpi.delta > 0,
      accent: kpi.tone,
    }));
    pdf.kpiCards(cards);

    // Primary BI Trend Curve: Volumes PAOA if populated, otherwise active indicator
    const shortPeriods = periods.map((p) =>
      filters.trend === 'months' ? p.label.slice(0, 3) : p.label,
    );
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
    }

    // Active Indicator Curve (if selected & populated)
    if (active) {
      for (let start = 0; start < results.length; start += 5) {
        const groups = results.slice(start, start + 5);
        pdf.chart(
          `Courbe de l’indicateur · ${active.rubric} · ${active.label}`,
          shortPeriods,
          groups.map((group) => ({
            name: group.name,
            values: group.trend.map((point) => point.values[metric]),
          })),
          active.percent,
        );
      }
    }

    // Section 2: Sector Controls & Comparative Ranking Charts
    pdf.sectionBanner(
      '2. Analyses comparatives, filières d’établissements et couverture',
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
          ? 'Classement comparatif par Direction régionale (volumes contrôlés & sorties)'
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

    // Section 3: Official DPA Synthesis Table
    const dpaRows = bi.dpa.current.indicators
      .map((item, idx) => {
        const prev = bi.dpa.previous.indicators[idx]?.value ?? 0;
        return { item, prev };
      })
      .filter(({ item, prev }) => item.isTotal || item.value > 0 || prev > 0);

    if (dpaRows.length > 0) {
      pdf.sectionBanner(
        '3. Synthèse officielle des indicateurs DPA',
        `Comparaison ${period} vs période précédente`,
      );
      pdf.table(
        'Indicateurs consolidés du contrôle sanitaire (DPA)',
        ['Volet', 'Indicateur DPA', 'Actuel', 'Précédent', 'Écart', 'Var. (%)'],
        dpaRows.map(({ item, prev }) => {
          const delta = item.value - prev;
          const pct = formatDeltaPct(item.value, prev);
          return [
            item.section,
            item.label,
            format(item.value),
            format(prev),
            `${delta > 0 ? '+' : ''}${format(delta)}`,
            fmtPctText(pct),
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

    // Section 4: Detailed Rubric Tables
    const populatedRubrics = Object.entries(rubricLabels).filter(([id]) =>
      indicators.some(
        (item) =>
          item.rubric === id &&
          results.some(
            (r) =>
              r.current.values[item.id] != null ||
              r.previous.values[item.id] != null,
          ),
      ),
    );
    if (populatedRubrics.length > 0) {
      pdf.sectionBanner(
        '4. Détail consolidé par rubrique du canevas',
        `${populatedRubrics.length} rubrique(s) renseignée(s) · ${bi.scopeLabel}`,
      );
      for (const [id, label] of populatedRubrics) {
        const rows = indicators.filter(
          (item) =>
            item.rubric === id &&
            results.some(
              (r) =>
                r.current.values[item.id] != null ||
                r.previous.values[item.id] != null,
            ),
        );
        for (const result of results) {
          pdf.table(
            `${id} · ${label} — ${result.name}`,
            ['Indicateur', 'Période actuelle', 'Précédente', 'Écart', 'Var. (%)'],
            rows.map((item) => {
              const cur = result.current.values[item.id];
              const prev = result.previous.values[item.id];
              const delta = getDelta(cur, prev);
              const pct = formatDeltaPct(cur, prev);
              return [
                item.label,
                format(cur, item.percent),
                format(prev, item.percent),
                delta == null
                  ? '—'
                  : `${delta > 0 ? '+' : ''}${format(delta)}${item.percent ? ' pts' : ''}`,
                fmtPctText(pct),
              ];
            }),
          );
        }
      }
    } else {
      pdf.note('Aucune donnée validée sur cette période.');
    }

    return attachment(new Uint8Array(await pdf.save()), filename, type);
  }

  // =========================================================================
  // EXCEL (.XLSX) — POWER BI EXECUTIVE WORKBOOK WITH EMBEDDED HD CHARTS
  // =========================================================================
  const book = new ExcelJS.Workbook();
  book.creator = 'ONSSA — Reporting Officiel DPA / e-Reporting BI';
  book.created = new Date();
  book.modified = new Date();

  // --- SHEET 1: Tableau de bord BI (Executive Synthesis + Embedded PNG Charts) ---
  const dash = book.addWorksheet('Tableau de bord BI', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: 'FF0F2D47' } },
  });
  configureLandscapePrint(dash);
  dash.columns = [
    { width: 38 }, // A: Indicateur / Libellé
    { width: 22 }, // B: Volet
    { width: 14 }, // C: Unité
    { width: 18 }, // D: Période actuelle
    { width: 18 }, // E: Période précédente
    { width: 15 }, // F: Écart
    { width: 16 }, // G: Évolution (%)
    { width: 16 }, // H: Tendance
  ];

  // Institutional Title Banner (Rows 1–3)
  dash.mergeCells('A1:H1');
  dash.mergeCells('A2:H2');
  dash.mergeCells('A3:H3');
  dash.getRow(1).height = 30;
  dash.getRow(2).height = 20;
  dash.getRow(3).height = 19;

  const titleCell = dash.getCell('A1');
  titleCell.value = `ONSSA · TABLEAU DE BORD BI — REPORTING OFFICIEL DPA (${period.toUpperCase()})`;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const scopeCell = dash.getCell('A2');
  scopeCell.value = safeCell(
    `Périmètre : ${bi.scopeLabel}   |   Type : ${filters.mode === 'year' ? 'Annuel' : 'Mensuel'}   |   Couverture : ${bi.validatedCount}/${bi.expectedCount} rapports validés (${bi.coverageRate} %)`,
  );
  scopeCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFD7F3EE' } };
  scopeCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const metaCell = dash.getCell('A3');
  metaCell.value = safeCell(
    `Rubriques : ${selected}   |   Édité le ${generatedOn}`,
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

  // Section 1 Header: Executive KPI Table
  dash.getRow(4).height = 10;
  dash.mergeCells('A5:H5');
  dash.getRow(5).height = 24;
  const s1 = dash.getCell('A5');
  s1.value = '1. SYNTHÈSE EXÉCUTIVE DES INDICATEURS CLÉS (DPA)';
  s1.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F2D47' } };
  s1.alignment = { vertical: 'middle' };

  const kpiHeadRow = dash.getRow(6);
  kpiHeadRow.values = [
    'Indicateur clé de performance (KPI)',
    'Volet opérationnel',
    'Unité',
    `Période (${period})`,
    'Période précédente',
    'Écart',
    'Variation (%)',
    'Tendance',
  ];
  styleHeaderRow(kpiHeadRow, 'FF075456');

  bi.kpis.forEach((kpi, idx) => {
    const r = dash.getRow(7 + idx);
    r.height = 22;
    r.values = [
      safeCell(kpi.label),
      safeCell(kpi.category),
      safeCell(kpi.unit),
      kpi.current,
      kpi.previous,
      kpi.delta,
      kpi.deltaPct != null ? kpi.deltaPct / 100 : null,
      trendLabel(kpi.delta, kpi.deltaPct),
    ];
    const zebra = idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: true, zebra });
    styleDataCell(r.getCell(2), { zebra });
    styleDataCell(r.getCell(3), { zebra });
    styleDataCell(r.getCell(4), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(5), { numeric: true, zebra });
    styleDataCell(r.getCell(6), { numeric: true, zebra });

    const pctCell = r.getCell(7);
    const isPos =
      kpi.delta === 0 ? null : kpi.id === 'local_saisies' ? kpi.delta < 0 : kpi.delta > 0;
    styleDataCell(pctCell, {
      numeric: true,
      bold: true,
      fillArgb:
        isPos === true ? 'FFE8F7F0' : isPos === false ? 'FFFCECEE' : zebra ? 'FFF7FAFC' : undefined,
      fontColor:
        isPos === true ? 'FF0F764A' : isPos === false ? 'FFB42336' : 'FF475569',
    });
    if (typeof pctCell.value === 'number') {
      pctCell.numFmt = '+0.0%;-0.0%;0.0%';
    } else {
      pctCell.value = '—';
      pctCell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
    styleDataCell(r.getCell(8), {
      bold: true,
      fillArgb:
        isPos === true ? 'FFE8F7F0' : isPos === false ? 'FFFCECEE' : zebra ? 'FFF7FAFC' : undefined,
      fontColor:
        isPos === true ? 'FF0F764A' : isPos === false ? 'FFB42336' : 'FF475569',
    });
    r.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
  });

  // Section 2: Compact Executive Decisions II.B & PV Strip (Rows 16-22)
  dash.getRow(15).height = 10;
  dash.mergeCells('A16:D16');
  dash.mergeCells('E16:H16');
  dash.getRow(16).height = 24;
  dash.getCell('A16').value = '2. DÉCISIONS SANITAIRES (II.B) & TIAC';
  dash.getCell('A16').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F2D47' } };
  dash.getCell('E16').value = '3. PROCÈS-VERBAUX (MARCHÉ LOCAL)';
  dash.getCell('E16').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F2D47' } };

  const subHead = dash.getRow(17);
  subHead.values = [
    'Décision / Alerte sanitaire',
    'Rubrique',
    'Périmètre',
    'Total',
    'Type de procès-verbal (PV)',
    'Volet',
    'Part (%)',
    'Nombre',
  ];
  styleHeaderRow(subHead, 'FF123451');

  const decRows: [string, string, number][] = [
    ['Agréments sanitaires délivrés', 'II.B', bi.decisions.agrements],
    ['Évaluations d’agrément', 'II.B', bi.decisions.evaluationsAgrement],
    ['Évaluations de suivi', 'II.B', bi.decisions.evaluationsSuivi],
    ['Suspensions d’agrément', 'II.A', bi.decisions.suspensions],
    ['Retraits / Rétablissements', 'II.A', bi.decisions.retraits + bi.decisions.retablissements],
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
    r.height = 20;
    const zebra = i % 2 === 1;
    const [dLbl, dRub, dVal] = decRows[i];
    const [pLbl, pVal] = pvRows[i];
    const pvShare = bi.pv.total > 0 ? Math.round((pVal / bi.pv.total) * 1000) / 10 : 0;
    r.values = [
      dLbl,
      dRub,
      safeCell(bi.scopeLabel.slice(0, 26)),
      dVal,
      pLbl,
      'Marché local',
      pvShare,
      pVal,
    ];
    styleDataCell(r.getCell(1), { zebra });
    styleDataCell(r.getCell(2), { zebra });
    styleDataCell(r.getCell(3), { zebra });
    styleDataCell(r.getCell(4), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(5), { zebra });
    styleDataCell(r.getCell(6), { zebra });
    styleDataCell(r.getCell(7), { numeric: true, percent: true, zebra });
    styleDataCell(r.getCell(8), { numeric: true, bold: true, zebra });
  }

  // Section 4: High-Resolution Embedded Power BI Charts (PNG via sharp)
  dash.getRow(24).height = 12;
  dash.mergeCells('A25:H25');
  dash.getRow(25).height = 24;
  dash.getCell('A25').value = '4. GRAPHIQUES ET COURBES D’ANALYSE BI';
  dash.getCell('A25').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F2D47' } };

  const chartLabels = periods.map((p) => p.label);
  const hasVolumeCurve = bi.volumesTrend.some(
    (pt) => pt.localControleT > 0 || pt.importT > 0 || pt.exportT > 0,
  );

  // Chart 1: Evolution Curve (Volumes PAOA or Active Selected Indicator)
  const chart1Svg = hasVolumeCurve
    ? renderTrendChartSvg({
        title: `Évolution des volumes PAOA contrôlés · ${filters.trend === 'months' ? filters.year : `${filters.span} ans`}`,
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
        title: active ? `Courbe d’évolution · ${active.label}` : 'Évolution des activités',
        subtitle: bi.scopeLabel,
        labels: chartLabels,
        percent: active?.percent ?? false,
        series: active
          ? results.slice(0, 4).map((g) => ({
              name: g.name,
              values: g.trend.map((p) => p.values[metric]),
            }))
          : [
              {
                name: 'Rapports transmis',
                values: bi.volumesTrend.map((v) => v.transmitted),
              },
            ],
      });

  // Chart 2: Establishments II.A Controls by Sector OR Active Indicator Comparison
  const sectorsWithData = bi.establishmentSectors.filter(
    (s) => s.evaluations > 0 || s.inspections > 0,
  );
  const chart2Svg =
    sectorsWithData.length > 0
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
  const chart3Svg = renderColumnComboChartSvg({
    title: `Cadence des transmissions & Sorties de contrôle · ${filters.year}`,
    subtitle: bi.scopeLabel,
    labels: analysis.operational.byMonth.map((m) => m.label),
    columns: analysis.operational.byMonth.map((m) => m.count),
    columnLabel: 'Rapports transmis',
    line:
      filters.trend === 'months'
        ? bi.volumesTrend.map((v) => v.sorties)
        : undefined,
    lineLabel: filters.trend === 'months' ? 'Sorties de contrôle' : undefined,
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
            { label: 'Agréments sanitaires (II.B)', primary: bi.decisions.agrements },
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

  // Anchor 2x2 Power BI Chart Grid cleanly below Row 25 (zero overlap!)
  dash.addImage(img1, {
    tl: { col: 0, row: 25.5 },
    ext: { width: 575, height: 272 },
  });
  dash.addImage(img2, {
    tl: { col: 4, row: 25.5 },
    ext: { width: 575, height: 272 },
  });
  dash.addImage(img3, {
    tl: { col: 0, row: 41.5 },
    ext: { width: 575, height: 262 },
  });
  dash.addImage(img4, {
    tl: { col: 4, row: 41.5 },
    ext: { width: 575, height: 262 },
  });

  // --- SHEET 2: Indicateurs DPA (Official Structured Synthesis) ---
  const dpaWs = book.addWorksheet('Indicateurs DPA', {
    properties: { tabColor: { argb: 'FF075456' } },
  });
  configureLandscapePrint(dpaWs);
  dpaWs.columns = [
    { width: 32 },
    { width: 34 },
    { width: 46 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 14 },
  ];
  dpaWs.mergeCells('A1:G1');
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
    size: 12.5,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  dpaWs.getCell('A1').alignment = { vertical: 'middle', indent: 1 };

  const dpaHead = dpaWs.getRow(3);
  dpaHead.values = [
    'Volet',
    'Sous-volet',
    'Indicateur du contrôle sanitaire (DPA)',
    `Actuel (${period})`,
    'Précédent',
    'Écart',
    'Variation (%)',
  ];
  styleHeaderRow(dpaHead, 'FF075456');

  let dpaRowIdx = 4;
  bi.dpa.current.indicators.forEach((item, idx) => {
    const prev = bi.dpa.previous.indicators[idx]?.value ?? 0;
    const delta = item.value - prev;
    const pct = formatDeltaPct(item.value, prev);
    const r = dpaWs.getRow(dpaRowIdx++);
    r.height = item.isTotal ? 22 : 19;
    r.values = [
      safeCell(item.section),
      safeCell(item.subsection),
      safeCell(item.label),
      item.value,
      prev,
      delta,
      pct != null ? pct / 100 : null,
    ];
    const fill = item.isTotal ? 'FFE6F4F1' : undefined;
    const zebra = !item.isTotal && idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(2), { bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(3), { bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(4), { numeric: true, bold: true, fillArgb: fill, zebra });
    styleDataCell(r.getCell(5), { numeric: true, bold: item.isTotal, fillArgb: fill, zebra });
    styleDataCell(r.getCell(6), { numeric: true, bold: item.isTotal, fillArgb: fill, zebra });
    const pc = r.getCell(7);
    styleDataCell(pc, { numeric: true, bold: item.isTotal, fillArgb: fill, zebra });
    if (typeof pc.value === 'number') pc.numFmt = '+0.0%;-0.0%;0.0%';
    else pc.value = '—';
  });

  // Establishments II.A & II.B subtable inside Indicateurs DPA
  dpaRowIdx += 2;
  dpaWs.mergeCells(dpaRowIdx, 1, dpaRowIdx, 9);
  dpaWs.getRow(dpaRowIdx).height = 24;
  dpaWs.getCell(dpaRowIdx, 1).value =
    'ÉTABLISSEMENTS AGROALIMENTAIRES & CONTRÔLES SANITAIRES (II.A & II.B)';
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
  dpaWs.getColumn(8).width = 15;
  dpaWs.getColumn(9).width = 14;

  bi.dpa.current.establishments.forEach((est, idx) => {
    const r = dpaWs.getRow(dpaRowIdx++);
    r.height = est.isHeading || est.isTotal ? 22 : 19;
    if (est.isHeading) {
      dpaWs.mergeCells(r.number, 1, r.number, 9);
      r.getCell(1).value = safeCell(est.label);
      styleDataCell(r.getCell(1), { bold: true, fillArgb: 'FFEAF4F4', fontColor: 'FF075456' });
      return;
    }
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
    const fill = est.isTotal ? 'FFE6F4F1' : est.isTopLevel ? 'FFF0F8F7' : undefined;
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
  dpaWs.views = [{ state: 'frozen', ySplit: 3 }];

  // --- SHEET 3: Synthèse par rubrique (Consolidated Exploitable Master Table) ---
  const synthWs = book.addWorksheet('Synthèse par rubrique', {
    properties: { tabColor: { argb: 'FF1D4ED8' } },
  });
  configureLandscapePrint(synthWs);
  synthWs.columns = [
    { width: 28 }, // Rubrique
    { width: 46 }, // Indicateur
    { width: 34 }, // Périmètre / Service
    { width: 18 }, // Période actuelle
    { width: 18 }, // Période précédente
    { width: 14 }, // Écart
    { width: 15 }, // Variation (%)
    { width: 18 }, // Nature
  ];
  const synthHead = synthWs.getRow(1);
  synthHead.values = [
    'Rubrique',
    'Indicateur',
    'Périmètre / Service',
    `Période (${period})`,
    'Période précédente',
    'Écart',
    'Variation (%)',
    'Nature',
  ];
  styleHeaderRow(synthHead, 'FF075456');
  let synthRowIdx = 2;
  for (const [id, label] of Object.entries(rubricLabels)) {
    const rows = indicators.filter(
      (item) =>
        item.rubric === id &&
        results.some(
          (r) =>
            r.current.values[item.id] != null ||
            r.previous.values[item.id] != null,
        ),
    );
    for (const item of rows) {
      for (const result of results) {
        const now = result.current.values[item.id];
        const prev = result.previous.values[item.id];
        const delta = getDelta(now, prev);
        const pct = formatDeltaPct(now, prev);
        const r = synthWs.getRow(synthRowIdx++);
        const zebra = synthRowIdx % 2 === 1;
        r.height = 20;
        r.values = [
          safeCell(`${id} · ${label}`),
          safeCell(item.label),
          safeCell(result.name),
          now == null ? null : Math.round(now),
          prev == null ? null : Math.round(prev),
          delta,
          pct != null ? pct / 100 : null,
          item.percent ? 'Taux (%)' : 'Valeur du canevas',
        ];
        styleDataCell(r.getCell(1), { zebra });
        styleDataCell(r.getCell(2), { bold: true, zebra });
        styleDataCell(r.getCell(3), { zebra });
        styleDataCell(r.getCell(4), { numeric: true, percent: item.percent, bold: true, zebra });
        styleDataCell(r.getCell(5), { numeric: true, percent: item.percent, zebra });
        styleDataCell(r.getCell(6), { numeric: true, zebra });
        const pc = r.getCell(7);
        styleDataCell(pc, { numeric: true, zebra });
        if (typeof pc.value === 'number') pc.numFmt = '+0.0%;-0.0%;0.0%';
        else pc.value = '—';
        styleDataCell(r.getCell(8), { zebra });
      }
    }
  }
  synthWs.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
  synthWs.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 8 },
  };

  // --- SHEET 4: Couverture ---
  const covWs = book.addWorksheet('Couverture', {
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
    r.height = 20;
    r.values = row;
    const zebra = idx % 2 === 1;
    styleDataCell(r.getCell(1), { bold: true, zebra });
    styleDataCell(r.getCell(2), { numeric: true, bold: true, zebra });
    styleDataCell(r.getCell(3), { numeric: true, zebra });
    styleDataCell(r.getCell(4), { numeric: true, percent: true, bold: true, zebra });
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
      r.height = 19;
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
      styleDataCell(r.getCell(4), { numeric: true, percent: true, bold: true, zebra });
      styleDataCell(r.getCell(5), { numeric: true, zebra });
      styleDataCell(r.getCell(6), { numeric: true, zebra });
    });
  }
  covWs.views = [{ state: 'frozen', ySplit: 1 }];

  // --- SHEET 5: Évolution (Preserves Row 1 = ['Indicateur', 'Période', ...result.names] for tests!) ---
  const evoWs = book.addWorksheet('Évolution');
  configureLandscapePrint(evoWs);
  const evoCols = ['Indicateur', 'Période', ...results.map((r) => safeCell(r.name))];
  evoWs.columns = evoCols.map((_, idx) => ({
    width: idx === 0 ? 46 : idx === 1 ? 16 : 26,
  }));
  const evoHead = evoWs.getRow(1);
  evoHead.values = evoCols;
  styleHeaderRow(evoHead, 'FF075456');

  let evoRowIdx = 2;
  for (const item of indicators) {
    const hasTrend = periods.some((_, pIdx) =>
      results.some((r) => r.trend[pIdx].values[item.id] != null),
    );
    if (!hasTrend) continue;
    periods.forEach((point, pIdx) => {
      const r = evoWs.getRow(evoRowIdx++);
      r.height = 19;
      const zebra = evoRowIdx % 2 === 1;
      r.values = [
        safeCell(`${item.rubric} · ${item.label}`),
        safeCell(point.label),
        ...results.map((result) => {
          const v = result.trend[pIdx].values[item.id];
          return v == null ? null : Math.round(v);
        }),
      ];
      styleDataCell(r.getCell(1), { zebra });
      styleDataCell(r.getCell(2), { zebra });
      for (let c = 3; c <= evoCols.length; c++) {
        styleDataCell(r.getCell(c), { numeric: true, percent: item.percent, zebra });
      }
    });
  }
  evoWs.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
  evoWs.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: evoCols.length },
  };

  // --- SHEETS 6+: Individual Populated Rubric Detail Tabs ---
  for (const [id] of Object.entries(rubricLabels)) {
    const rows = indicators.filter(
      (item) =>
        item.rubric === id &&
        results.some(
          (result) =>
            result.current.values[item.id] != null ||
            result.previous.values[item.id] != null,
        ),
    );
    if (!rows.length) continue;
    const ws = book.addWorksheet(id);
    configureLandscapePrint(ws);
    ws.columns = [
      { width: 48 },
      { width: 34 },
      { width: 20 },
      { width: 20 },
      { width: 15 },
      { width: 15 },
      { width: 18 },
    ];
    const head = ws.getRow(1);
    head.values = [
      'Indicateur',
      'Périmètre / Service',
      `Période (${period})`,
      'Période précédente',
      'Écart',
      'Variation (%)',
      'Nature',
    ];
    styleHeaderRow(head, 'FF075456');

    let rIdx = 2;
    for (const item of rows) {
      for (const result of results) {
        const now = result.current.values[item.id];
        const prev = result.previous.values[item.id];
        const delta = getDelta(now, prev);
        const pct = formatDeltaPct(now, prev);
        const r = ws.getRow(rIdx++);
        r.height = 20;
        const zebra = rIdx % 2 === 1;
        r.values = [
          safeCell(item.label),
          safeCell(result.name),
          now == null ? null : Math.round(now),
          prev == null ? null : Math.round(prev),
          delta,
          pct != null ? pct / 100 : null,
          item.percent ? 'Taux (%)' : 'Valeur du canevas',
        ];
        styleDataCell(r.getCell(1), { bold: true, zebra });
        styleDataCell(r.getCell(2), { zebra });
        styleDataCell(r.getCell(3), { numeric: true, percent: item.percent, bold: true, zebra });
        styleDataCell(r.getCell(4), { numeric: true, percent: item.percent, zebra });
        styleDataCell(r.getCell(5), { numeric: true, zebra });
        const pc = r.getCell(6);
        styleDataCell(pc, { numeric: true, zebra });
        if (typeof pc.value === 'number') pc.numFmt = '+0.0%;-0.0%;0.0%';
        else pc.value = '—';
        styleDataCell(r.getCell(7), { zebra });
      }
    }
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: 7 },
    };
  }

  return attachment(
    new Uint8Array((await book.xlsx.writeBuffer()) as ArrayBuffer),
    filename,
    type,
  );
}
