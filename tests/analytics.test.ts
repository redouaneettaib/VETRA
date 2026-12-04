import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import { analyze, parseFilters } from '../src/lib/analytics';
import { exportAnalysis } from '../src/lib/reporting-export';

const services = [
  { id: 's1', name: 'Service 1', region: { id: 'r1', name: 'Région 1' } },
  { id: 's2', name: 'Service 2', region: { id: 'r2', name: 'Région 2' } },
];
const reports = [
  { serviceId: 's1', year: 2025, month: 12, data: { B9: 3 } },
  {
    serviceId: 's1',
    year: 2026,
    month: 1,
    data: {
      B9: 0,
      K297: 5,
      __tables: [
        { rubric: 'I.D', values: [2, 4] },
        { rubric: 'I.D', values: [1, 3] },
      ],
    },
  },
  { serviceId: 's1', year: 2026, month: 3, data: { B9: 6, K297: 10 } },
  { serviceId: 's2', year: 2026, month: 1, data: { B9: 9 } },
  { serviceId: 'private', year: 2026, month: 1, data: { B9: 999 } },
];
const analyzeWith = (query: string) =>
  analyze(
    parseFilters(new URLSearchParams('year=2026&month=1&' + query)),
    services,
    reports,
  );

describe('Reporting VETRA', () => {
  it('compare les régions par mois et retrouve décembre comme période précédente', () => {
    const analysis = analyzeWith(
      'group=region&id=r1&id=r2&rubric=I.A.1&metric=H9',
    );
    expect(analysis.results.map((group) => group.current.values.H9)).toEqual([
      0, 9,
    ]);
    expect(analysis.results[0].previous.values.H9).toBe(3);
    expect(analysis.results[0].trend[1].values.H9).toBeNull();
    expect(analysis.results[0].trend[2].values.H9).toBe(6);
  });
  it('consolide les valeurs annuelles sans exposer les services hors périmètre', () => {
    const analysis = analyzeWith('mode=year&trend=years&span=3&metric=H9');
    expect(analysis.results[0].current).toMatchObject({
      count: 3,
      values: { H9: 15, K297: null, 'I.D:0': 3, 'I.D:1': 7 },
    });
    expect(analysis.results[0].trend.map((period) => period.values.H9)).toEqual(
      [null, 3, 15],
    );
  });
  it('garde un taux saisi isolé sans additionner de pourcentages', () => {
    const analysis = analyzeWith('group=service&id=s1&rubric=VI.B&metric=K297');
    expect(analysis.results[0].current.values.K297).toBe(5);
    expect(analysis.indicators.map((field) => field.id)).toEqual(['K297']);
  });
  it('rejette les filtres invalides et produit les deux pièces jointes', async () => {
    expect(() =>
      parseFilters(new URLSearchParams('year=2026&month=13')),
    ).toThrow();
    const analysis = analyzeWith(
      'mode=year&trend=years&group=service&id=s1&id=s2&rubric=I.A.1&metric=H9',
    );
    const xlsx = await exportAnalysis(analysis, 'xlsx');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await xlsx.arrayBuffer());
    expect(book.getWorksheet('I.A.1')?.rowCount).toBeGreaterThan(1);
    expect(book.getWorksheet('VI.B')).toBeUndefined();
    expect(
      book.getWorksheet('Évolution')?.getRow(1).getCell(3).value,
    ).toContain('Service 1');
    const pdf = await exportAnalysis(analysis, 'pdf');
    expect(
      (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);
  });
});

it('distingue les rapports transmis des brouillons et conserve les chiffres validés', () => {
  const result = analyze(
    parseFilters(new URLSearchParams('year=2026&month=1')),
    services,
    reports,
    [
      { serviceId: 's1', year: 2026, month: 1, status: 'SOUMIS' },
      { serviceId: 's2', year: 2026, month: 1, status: 'BROUILLON' },
      { serviceId: 'private', year: 2026, month: 1, status: 'VALIDE' },
    ],
  );
  expect(result.operational).toMatchObject({
    expected: 2,
    transmitted: 1,
    validated: 0,
    pending: 1,
    correction: 0,
  });
  expect(result.operational.byMonth[0].count).toBe(1);
  expect(result.operational.toReview[0]).toMatchObject({
    serviceId: 's1',
    status: 'SOUMIS',
  });
  expect(result.results[0].current.values.H9).toBe(9);
});

describe('Reporting BI officiel & nommage du périmètre', () => {
  it('affiche le nom exact du service pour un service unique et jamais Périmètre autorisé', async () => {
    const singleService = [
      {
        id: 'sv-casa',
        name: 'Service vétérinaire préfectoral de Casablanca',
        region: { id: 'r-casa', name: 'Casablanca-Settat' },
      },
    ];
    const singleReports = [
      {
        serviceId: 'sv-casa',
        year: 2026,
        month: 1,
        data: { B9: 120, H10: 45000, B46: 18, B127: 5, C127: 12, B332: 2 },
      },
    ];
    const analysis = analyze(
      parseFilters(new URLSearchParams('year=2026&month=1&mode=month')),
      singleService,
      singleReports,
    );
    expect(analysis.results[0].name).toBe(
      'Service vétérinaire préfectoral de Casablanca',
    );
    expect(analysis.bi.scopeLabel).toBe(
      'Service vétérinaire préfectoral de Casablanca',
    );
    expect(analysis.bi.kpis.length).toBeGreaterThanOrEqual(6);

    const xlsx = await exportAnalysis(analysis, 'xlsx');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await xlsx.arrayBuffer());
    expect(book.worksheets[0]?.name).toBe('Tableau de bord BI');
    expect(book.getWorksheet('Indicateurs DPA')).toBeDefined();
    expect(book.getWorksheet('Synthèse par rubrique')).toBeDefined();
    expect(book.model.media.length).toBeGreaterThanOrEqual(4);

    // Vérifie qu'aucune cellule ne contient "Périmètre autorisé"
    const synthSheet = book.getWorksheet('Synthèse par rubrique')!;
    let foundServiceName = false;
    synthSheet.eachRow((row) => {
      row.eachCell((cell) => {
        const text = String(cell.value ?? '');
        expect(text).not.toContain('Périmètre autorisé');
        if (text === 'Service vétérinaire préfectoral de Casablanca') {
          foundServiceName = true;
        }
      });
    });
    expect(foundServiceName).toBe(true);

    const pdf = await exportAnalysis(analysis, 'pdf');
    expect(
      (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);
  });

  it('nomme explicitement la Direction régionale pour un périmètre mono-régional', () => {
    const regionalServices = [
      {
        id: 'sv1',
        name: 'SV Casablanca',
        region: { id: 'r-casa', name: 'Casablanca-Settat' },
      },
      {
        id: 'sv2',
        name: 'SV Mohammedia',
        region: { id: 'r-casa', name: 'Casablanca-Settat' },
      },
    ];
    const analysis = analyze(
      parseFilters(new URLSearchParams('year=2026&month=1')),
      regionalServices,
      [],
    );
    expect(analysis.bi.scopeLabel).toBe(
      'Direction régionale · Casablanca-Settat',
    );
    expect(analysis.bi.topEntitiesKind).toBe('service');
    expect(analysis.bi.topEntities.length).toBe(2);
  });

  it('prend en charge la sélection multi-paramètres Power BI, sans xSplit mobile ni balises <text>', async () => {
    const { formatVariationLabel } = await import('../src/lib/analytics');
    const { renderTrendChartSvg } = await import('../src/lib/bi-charts-svg');

    expect(formatVariationLabel(250, 0)).toBe('Nouveau');
    expect(formatVariationLabel(901115, 10)).toBe('> +999 %');
    expect(formatVariationLabel(120, 100)).toBe('+20 %');

    const svg = renderTrendChartSvg({
      title: 'Évolution contrôles PAOA',
      subtitle: 'Service vétérinaire préfectoral de Casablanca',
      labels: ['Janvier', 'Février', 'Mars'],
      series: [{ name: 'Viandes rouges', values: [120, 180, 210] }],
    });
    expect(svg).not.toContain('<text');
    expect(svg).toContain('<path');

    const analysis = analyze(
      parseFilters(
        new URLSearchParams(
          'year=2026&month=1&mode=year&trend=months&metric=H9&metric=B9&layout=separate',
        ),
      ),
      services,
      reports,
    );
    expect(analysis.selectedMetrics).toEqual(['H9', 'B9']);

    const xlsx = await exportAnalysis(analysis, 'xlsx');
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await xlsx.arrayBuffer());
    expect(book.getWorksheet('Analyse comparative')).toBeDefined();
    // Aucune feuille ne doit bloquer le défilement horizontal sur Excel mobile (xSplit)
    for (const ws of book.worksheets) {
      for (const view of ws.views ?? []) {
        expect((view as { xSplit?: number }).xSplit ?? 0).toBe(0);
      }
    }
    // 4 graphiques dashboard + 2 graphiques séparés dans Analyse comparative
    expect(book.model.media.length).toBeGreaterThanOrEqual(6);

    const pdf = await exportAnalysis(analysis, 'pdf');
    expect(
      (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);
  });

  it('compare les paramètres sur une plage de mois, des mois au choix, ou 1 à plusieurs années (DPA + exports)', async () => {
    const multiYearReports = [
      { serviceId: 's1', year: 2024, month: 1, data: { B9: 4, K297: 8 } },
      { serviceId: 's1', year: 2024, month: 5, data: { B9: 11 } },
      { serviceId: 's1', year: 2025, month: 1, data: { B9: 7 } },
      { serviceId: 's1', year: 2025, month: 12, data: { B9: 3 } },
      { serviceId: 's1', year: 2026, month: 1, data: { B9: 10, K297: 5 } },
      { serviceId: 's1', year: 2026, month: 2, data: { B9: 12 } },
      { serviceId: 's1', year: 2026, month: 3, data: { B9: 6, K297: 10 } },
      { serviceId: 's2', year: 2026, month: 1, data: { B9: 9 } },
    ];

    // 1. Plage donnée : Janvier, Février et Mars 2026
    const rangeFilters = parseFilters(
      new URLSearchParams(
        'year=2026&month=1&trend=months&compareMonth=1&compareMonth=2&compareMonth=3&metric=H9&metric=B9',
      ),
    );
    const rangeAnalysis = analyze(rangeFilters, services, multiYearReports);
    expect(rangeAnalysis.periods.map((p) => p.label)).toEqual([
      'Janvier',
      'Février',
      'Mars',
    ]);
    expect(rangeAnalysis.bi.volumesTrend).toHaveLength(3);
    expect(rangeAnalysis.bi.volumesTrend.map((v) => v.month)).toEqual([1, 2, 3]);
    expect(rangeAnalysis.results[0].trend.map((t) => t.values.B9)).toEqual([
      19, 12, 6,
    ]);

    const rangeXlsx = await exportAnalysis(rangeAnalysis, 'xlsx');
    const rangeBook = new ExcelJS.Workbook();
    await rangeBook.xlsx.load(await rangeXlsx.arrayBuffer());
    expect(rangeBook.getWorksheet('Analyse comparative')).toBeDefined();
    const rangePdf = await exportAnalysis(rangeAnalysis, 'pdf');
    expect(
      (await PDFDocument.load(await rangePdf.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);

    // 2. Plusieurs mois non contigus de l'année (Janvier & Mars)
    const sparseMonthsAnalysis = analyze(
      parseFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=months&compareMonth=1&compareMonth=3&metric=B9',
        ),
      ),
      services,
      multiYearReports,
    );
    expect(sparseMonthsAnalysis.periods.map((p) => p.label)).toEqual([
      'Janvier',
      'Mars',
    ]);
    expect(
      sparseMonthsAnalysis.results[0].trend.map((t) => t.values.B9),
    ).toEqual([19, 6]);

    // 3. Comparaison sur 1 année seule (2026)
    const oneYearAnalysis = analyze(
      parseFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=years&compareYear=2026&metric=B9',
        ),
      ),
      services,
      multiYearReports,
    );
    expect(oneYearAnalysis.periods.map((p) => p.label)).toEqual(['2026']);
    expect(oneYearAnalysis.results[0].trend[0].values.B9).toBe(37);

    // 4. Comparaison entre 2 années choisies (2024 et 2026) — année complète
    const twoYearsAnalysis = analyze(
      parseFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=years&compareYear=2024&compareYear=2026&metric=B9',
        ),
      ),
      services,
      multiYearReports,
    );
    expect(twoYearsAnalysis.periods.map((p) => p.label)).toEqual([
      '2024',
      '2026',
    ]);
    expect(twoYearsAnalysis.results[0].trend.map((t) => t.values.B9)).toEqual([
      15, 37,
    ]);

    // 5. Comparaison interannuelle sur un même mois (Janvier 2024, 2025, 2026)
    const sameMonthYearsAnalysis = analyze(
      parseFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=years&compareYear=2024&compareYear=2025&compareYear=2026&compareYearScope=month&metric=B9',
        ),
      ),
      services,
      multiYearReports,
    );
    expect(sameMonthYearsAnalysis.periods.map((p) => p.label)).toEqual([
      'Jan 2024',
      'Jan 2025',
      'Jan 2026',
    ]);
    expect(
      sameMonthYearsAnalysis.results[0].trend.map((t) => t.values.B9),
    ).toEqual([4, 7, 19]);

    const yearsXlsx = await exportAnalysis(sameMonthYearsAnalysis, 'xlsx');
    expect(
      Buffer.from(await yearsXlsx.arrayBuffer()).subarray(0, 2).toString('ascii'),
    ).toBe('PK');
    const yearsPdf = await exportAnalysis(sameMonthYearsAnalysis, 'pdf');
    expect(
      (await PDFDocument.load(await yearsPdf.arrayBuffer())).getPageCount(),
    ).toBeGreaterThan(0);

    // 6. Rejet des paramètres temporels invalides
    expect(() =>
      parseFilters(new URLSearchParams('year=2026&month=1&compareMonth=13')),
    ).toThrow();
    expect(() =>
      parseFilters(new URLSearchParams('year=2026&month=1&compareYear=1800')),
    ).toThrow();
  });
});
