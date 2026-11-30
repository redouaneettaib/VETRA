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

  it('prend en charge la sélection multi-paramètres Qlik/Power BI, sans xSplit mobile ni balises <text>', async () => {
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
});

