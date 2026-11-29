import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import {
  aggregateReportsData,
  describeConsolidatedScope,
  evaluateConsolidatedGate,
  filterReportsForConsolidation,
  parseConsolidatedParams,
  sanitizeFilenamePart,
} from '../src/lib/consolidated-export';
import { calculate } from '../src/lib/forms';
import { exportConsolidatedReport } from '../src/lib/exports';
import { formatReportStatus, revocationOriginLabel } from '../src/lib/status';

describe('Consolidation multi-services (Total des rapports)', () => {
  it('additionne les indicateurs numériques, préserve la précision et concatène les tableaux dynamiques', () => {
    const reports = [
      {
        data: {
          __completed: ['I.A.1', 'II.A'],
          __demo: true,
          B9: 12,
          C9: 8,
          B152: 3,
          G69: 12,
          K297: 15,
          K298: 5,
          __tables: [
            { rubric: 'I.D', values: [1, 5, 0, 'Casablanca'] },
            {
              rubric: 'II.C',
              values: [
                2,
                'Unité A',
                11,
                '2026-11-04',
                '',
                '',
                '',
                1,
                0,
                0,
                '',
                '',
                '',
                'Retrait',
              ],
            },
          ],
        },
      },
      {
        data: {
          __completed: ['I.A.1', 'II.A'],
          B9: 5,
          C9: 7,
          B152: 4,
          G69: 8,
          K297: 25,
          __tables: [
            { rubric: 'I.D', values: [2, 9, 1, 'Mohammedia'] },
            {
              rubric: 'II.C',
              values: [
                1,
                'Unité B',
                5,
                '2026-11-08',
                '',
                '',
                '',
                2,
                0,
                0,
                '',
                '',
                '',
                'Rappel',
              ],
            },
          ],
        },
      },
    ];

    const aggregated = aggregateReportsData(reports);
    expect(aggregated.data.B9).toBe(17);
    expect(aggregated.data.C9).toBe(15);
    expect(aggregated.data.B152).toBe(7);
    expect(aggregated.data.G69).toBe(20);
    // Les pourcentages présents sur >= 2 services ne sont jamais additionnés
    expect(aggregated.data.K297).toBeUndefined();
    // Un pourcentage présent sur un seul service est conservé en chiffre rond
    expect(aggregated.data.K298).toBe(5);
    // Les formules dérivées recalculent exactement le total
    expect(calculate('H9', aggregated.data)).toBe(32);
    // Les tableaux dynamiques sont concaténés
    expect(aggregated.dynamicRowCount).toBe(4);
    expect(Array.isArray(aggregated.data.__tables)).toBe(true);
    expect((aggregated.data.__tables as unknown[]).length).toBe(4);
    // Les métadonnées internes ne fuitent pas
    expect(aggregated.data.__completed).toBeUndefined();
    expect(aggregated.data.__demo).toBeUndefined();
  });

  it('valide les paramètres de consolidation et rejette les valeurs invalides', () => {
    const ok = parseConsolidatedParams(
      new URLSearchParams('year=2026&month=11&status=VALIDE&regionId=reg-2'),
    );
    expect(ok).toEqual({
      year: 2026,
      month: 11,
      status: 'VALIDE',
      regionId: 'reg-2',
    });

    const defaults = parseConsolidatedParams(
      new URLSearchParams('year=2026&month=5'),
    );
    expect(defaults.status).toBe('TOUS');
    expect(defaults.regionId).toBe('');

    expect(() =>
      parseConsolidatedParams(new URLSearchParams('year=2026&month=13')),
    ).toThrow(/Période invalide/);
    expect(() =>
      parseConsolidatedParams(
        new URLSearchParams('year=2026&month=11&status=NON%20INTRODUIT'),
      ),
    ).toThrow(/Filtre d’état invalide/);
  });

  it('filtre les rapports selon le statut demandé', () => {
    const list = [
      { id: '1', status: 'VALIDE' },
      { id: '2', status: 'SOUMIS' },
      { id: '3', status: 'BROUILLON' },
    ];
    expect(filterReportsForConsolidation(list, 'TOUS')).toHaveLength(3);
    expect(filterReportsForConsolidation(list, 'SAISIS')).toHaveLength(3);
    expect(filterReportsForConsolidation(list, 'VALIDE').map((r) => r.id)).toEqual([
      '1',
    ]);
    expect(filterReportsForConsolidation(list, 'SOUMIS').map((r) => r.id)).toEqual([
      '2',
    ]);
  });

  it('construit un intitulé, un sous-titre et un nom de fichier sûr selon le rôle', () => {
    expect(sanitizeFilenamePart('Fès-Meknès / L’Oriental')).toBe(
      'FES_MEKNES_L_ORIENTAL',
    );

    const centralAll = describeConsolidatedScope({
      role: 'DIRECTION_CENTRALE',
      year: 2026,
      month: 11,
      statusFilter: 'TOUS',
      includedCount: 8,
      totalServiceCount: 8,
    });
    expect(centralAll.filenameSlug).toBe('TOTAL_NATIONAL');
    expect(centralAll.subtitle).toContain('8/8 services inclus');

    const centralRegion = describeConsolidatedScope({
      role: 'DIRECTION_CENTRALE',
      year: 2026,
      month: 11,
      statusFilter: 'VALIDE',
      includedCount: 3,
      totalServiceCount: 4,
      regionFilterName: 'Casablanca-Settat',
    });
    expect(centralRegion.filenameSlug).toBe('TOTAL_CASABLANCA_SETTAT_VALIDES');
    expect(centralRegion.subtitle).toContain('Rapports validés uniquement');

    const dr = describeConsolidatedScope({
      role: 'DIRECTEUR_REGIONAL',
      year: 2026,
      month: 11,
      statusFilter: 'TOUS',
      includedCount: 4,
      totalServiceCount: 4,
      regionName: 'Casablanca-Settat',
    });
    expect(dr.filenameSlug).toBe('TOTAL_DR_CASABLANCA_SETTAT');

    const div = describeConsolidatedScope({
      role: 'CHEF_DIVISION',
      year: 2026,
      month: 11,
      statusFilter: 'SOUMIS',
      includedCount: 1,
      totalServiceCount: 4,
      divisionName: 'Division vétérinaire — Casablanca-Settat',
    });
    expect(div.filenameSlug).toContain('TOTAL_DIV_');
    expect(div.filenameSlug).toContain('_SOUMIS');
  });

  it('génère des exports consolidés Excel (XLSX) et PDF valides avec la somme exacte', async () => {
    const input = {
      year: 2026,
      month: 11,
      scopeLabel: 'Direction régionale · Casablanca-Settat',
      subtitle:
        'Direction régionale · Casablanca-Settat · 2/2 services inclus · Tous les rapports introduits',
      filenameSlug: 'TOTAL_DR_CASABLANCA_SETTAT',
      statusLabel: 'Tous les rapports introduits',
      totalServiceCount: 2,
      reports: [
        {
          data: {
            B9: 10,
            C9: 4,
            B152: 2,
            __tables: [
              { rubric: 'I.D', values: [1, 6, 1, 'Casablanca'] },
              { rubric: 'I.D', values: [1, 4, 0, 'El Jadida'] },
            ],
          },
        },
        {
          data: {
            B9: 6,
            C9: 5,
            B152: 3,
            __tables: [{ rubric: 'I.D', values: [2, 11, 1, 'Mohammedia'] }],
          },
        },
      ],
      services: [
        {
          serviceId: 'srv-1',
          serviceName: 'SV Préfectoral Casablanca',
          serviceKind: 'PROVINCIAL',
          divisionName: 'Division Casablanca',
          regionName: 'Casablanca-Settat',
          status: 'VALIDE',
        },
        {
          serviceId: 'srv-2',
          serviceName: 'SV Mohammedia',
          serviceKind: 'PROVINCIAL',
          divisionName: 'Division Casablanca',
          regionName: 'Casablanca-Settat',
          status: 'SOUMIS',
        },
      ],
    };

    const xlsxResponse = await exportConsolidatedReport(input, 'xlsx');
    expect(xlsxResponse.headers.get('Content-Disposition')).toContain(
      'e-Reporting_TOTAL_DR_CASABLANCA_SETTAT_2026_11.xlsx',
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await xlsxResponse.arrayBuffer());
    const main = wb.getWorksheet('Rapport DPA nouveau canevas')!;
    expect(main).toBeDefined();
    expect(main.getCell('H2').value).toBe('NOVEMBRE');
    expect(main.getCell('H3').value).toBe(2026);
    expect(String(main.getCell('A2').value)).toBe(
      "Direction régionale de l'ONSSA de : Casablanca-Settat",
    );
    const values: string[] = [];
    const ib1FontColors: string[] = [];
    const redFontCells: string[] = [];
    main.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.font?.color?.argb === 'FFC00000') {
          redFontCells.push(cell.address);
        }
        if (cell.value !== null && cell.value !== undefined) {
          const text = String(cell.value);
          values.push(text);
          if (
            [
              'Points de vente (PV) contrôlés',
              'Produits contrôlés',
              'Boucheries',
              'Grandes et moyennes surfaces',
              "Viandes rouges issues de l'abattage clandestin",
            ].includes(text)
          ) {
            ib1FontColors.push(cell.font?.color?.argb ?? '');
          }
        }
      }),
    );
    // Police noire obligatoire sur le tableau I.B.1 et aucune police rouge FFC00000 sur la feuille
    expect(redFontCells).toEqual([]);
    expect(ib1FontColors.length).toBeGreaterThanOrEqual(5);
    for (const color of ib1FontColors) {
      expect(color).toBe('FF000000');
    }
    // Toutes les 3 TIAC consolidées dans la même feuille, sans feuille séparée
    expect(values).toContain('Casablanca');
    expect(values).toContain('El Jadida');
    expect(values).toContain('Mohammedia');
    expect(wb.getWorksheet('TIAC complémentaires')).toBeUndefined();
    expect(wb.getWorksheet('Indicateurs DPA')).toBeDefined();
    const summarySheet = wb.getWorksheet('Périmètre consolidé');
    expect(summarySheet).toBeDefined();
    expect(summarySheet!.rowCount).toBeGreaterThanOrEqual(5);

    const pdfResponse = await exportConsolidatedReport(input, 'pdf');
    expect(pdfResponse.headers.get('Content-Type')).toBe('application/pdf');
    expect(pdfResponse.headers.get('Content-Disposition')).toContain(
      'e-Reporting_TOTAL_DR_CASABLANCA_SETTAT_2026_11.pdf',
    );
    const pdfBytes = new Uint8Array(await pdfResponse.arrayBuffer());
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii')).toBe(
      '%PDF-',
    );
    const parsedPdf = await PDFDocument.load(pdfBytes);
    expect(parsedPdf.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it('supprime la mention "Direction régionale de l\'ONSSA de" pour le fichier Excel national', async () => {
    const nationalMeta = describeConsolidatedScope({
      role: 'DIRECTION_CENTRALE',
      year: 2026,
      month: 11,
      statusFilter: 'VALIDE',
      includedCount: 2,
      totalServiceCount: 2,
    });
    expect(nationalMeta.isNational).toBe(true);

    const xlsxResponse = await exportConsolidatedReport(
      {
        year: 2026,
        month: 11,
        scopeLabel: nationalMeta.scopeLabel,
        subtitle: nationalMeta.subtitle,
        filenameSlug: nationalMeta.filenameSlug,
        statusLabel: nationalMeta.statusLabel,
        totalServiceCount: 2,
        isNational: nationalMeta.isNational,
        reports: [{ data: { B9: 4 } }, { data: { B9: 6 } }],
        services: [
          {
            serviceId: 's1',
            serviceName: 'SV Casablanca',
            serviceKind: 'PROVINCIAL',
            divisionName: 'Division Casablanca',
            regionName: 'Casablanca-Settat',
            status: 'VALIDE',
          },
          {
            serviceId: 's2',
            serviceName: 'SV Rabat',
            serviceKind: 'PROVINCIAL',
            divisionName: 'Division Rabat',
            regionName: 'Rabat-Salé-Kénitra',
            status: 'VALIDE',
          },
        ],
      },
      'xlsx',
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await xlsxResponse.arrayBuffer());
    const main = wb.getWorksheet('Rapport DPA nouveau canevas')!;
    const a2 = String(main.getCell('A2').value ?? '');
    expect(a2).not.toMatch(/Direction régionale de l'ONSSA de/i);
    expect(a2).toBe('Périmètre national · Ensemble des directions régionales');
  });

  it('applique strictement la condition de validation complète selon le rôle', () => {
    expect(
      evaluateConsolidatedGate({
        role: 'CHEF_SERVICE',
        validatedCount: 0,
        totalServiceCount: 1,
      }).allowed,
    ).toBe(false);
    expect(
      evaluateConsolidatedGate({
        role: 'CHEF_SERVICE',
        validatedCount: 1,
        totalServiceCount: 1,
      }).allowed,
    ).toBe(true);

    const divBlocked = evaluateConsolidatedGate({
      role: 'CHEF_DIVISION',
      validatedCount: 4,
      totalServiceCount: 5,
    });
    expect(divBlocked.allowed).toBe(false);
    expect(divBlocked.reason).toContain('4/5 validés');

    expect(
      evaluateConsolidatedGate({
        role: 'DIRECTEUR_REGIONAL',
        validatedCount: 5,
        totalServiceCount: 5,
      }).allowed,
    ).toBe(true);

    const dcBlocked = evaluateConsolidatedGate({
      role: 'DIRECTION_CENTRALE',
      validatedCount: 80,
      totalServiceCount: 85,
      regionFiltered: false,
    });
    expect(dcBlocked.allowed).toBe(false);
    expect(dcBlocked.reason).toContain('toutes régions confondues');

    expect(
      evaluateConsolidatedGate({
        role: 'ADMIN_NATIONAL',
        validatedCount: 85,
        totalServiceCount: 85,
        regionFiltered: false,
      }).allowed,
    ).toBe(true);
  });

  it('distingue explicitement REVOQUE DV et REVOQUE DC selon l’auteur de la révocation', () => {
    expect(formatReportStatus('REVOQUE', 'CHEF_DIVISION')).toBe('REVOQUE DV');
    expect(formatReportStatus('REVOQUE', 'DIRECTION_CENTRALE')).toBe(
      'REVOQUE DC',
    );
    expect(formatReportStatus('REVOQUE', null)).toBe('REVOQUE');
    expect(formatReportStatus('VALIDE', 'CHEF_DIVISION')).toBe('VALIDE');
    expect(formatReportStatus(null, null)).toBe('NON INTRODUIT');
    expect(revocationOriginLabel('CHEF_DIVISION')).toContain('DV');
    expect(revocationOriginLabel('DIRECTION_CENTRALE')).toContain('DC');
  });
});
