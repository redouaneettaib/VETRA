import { describe, expect, it } from 'vitest';
import {
  canAccessDivision,
  canDecideDivisionWorkflow,
  canEditDivisionReport,
  canViewDcaWorkspace,
  defaultWorkspaceForUser,
  resolveUserAllowedDivisions,
} from '../src/lib/divisions';
import {
  calculateDppa,
  defaultDppaRubricsForKind,
  effectiveDppaRubrics,
} from '../src/lib/dppa-forms';
import { buildDppaSynthesis } from '../src/lib/dppa-indicators';
import {
  dppaEditableRubrics,
  evaluateDppaBusinessRules,
  isValidDppaCompletedProgression,
  normalizeDppaCompletedList,
  sanitizeAndValidateDppaPayload,
} from '../src/lib/dppa-validation';
import { DPPA_RUBRIC_IDS } from '../src/lib/dppa-canevas';
import { planDemoReport } from '../src/lib/demo-presentation';
import { planDppaDemoReport } from '../src/lib/demo-dppa';
import { analyzeDppa, parseDppaFilters } from '../src/lib/dppa-analytics';
import { analyzeDcaOverview } from '../src/lib/dca-analytics';
import { exportDppaAnalysis, exportDppaReport } from '../src/lib/dppa-exports';
import { exportDcaOverview } from '../src/lib/dca-exports';
import { getPreviewStore } from '../src/lib/preview-store';

describe('Architecture multi-divisionnelle DCA / DPA / DPPA', () => {
  it('applique le RBAC strict entre DPA, DPPA, DCA et les profils mutualisés', () => {
    const dpaCentral = { role: 'DIRECTION_CENTRALE', allowedDivisions: ['DPA', 'DPPA'] };
    expect(resolveUserAllowedDivisions(dpaCentral)).toEqual(['DPA']);
    expect(canAccessDivision(dpaCentral, 'DPA')).toBe(true);
    expect(canAccessDivision(dpaCentral, 'DPPA')).toBe(false);
    expect(canViewDcaWorkspace(dpaCentral)).toBe(false);
    expect(defaultWorkspaceForUser(dpaCentral)).toBe('DPA');

    const dppaCentral = { role: 'DIRECTION_DPPA', allowedDivisions: ['DPA', 'DPPA'] };
    expect(resolveUserAllowedDivisions(dppaCentral)).toEqual(['DPPA']);
    expect(canAccessDivision(dppaCentral, 'DPA')).toBe(false);
    expect(canAccessDivision(dppaCentral, 'DPPA')).toBe(true);
    expect(canViewDcaWorkspace(dppaCentral)).toBe(false);
    expect(defaultWorkspaceForUser(dppaCentral)).toBe('DPPA');

    const dcaDirector = {
      role: 'DIRECTION_DCA',
      allowedDivisions: ['DPA', 'DPPA'],
      dcaCanValidate: false,
      dcaCanRevoke: false,
    };
    expect(resolveUserAllowedDivisions(dcaDirector)).toEqual(['DPA', 'DPPA']);
    expect(canViewDcaWorkspace(dcaDirector)).toBe(true);
    expect(defaultWorkspaceForUser(dcaDirector)).toBe('DCA');
    expect(
      canDecideDivisionWorkflow({
        user: dcaDirector,
        division: 'DPPA',
        action: 'valider',
        serviceDivisionId: 'div-casa',
        reportStatus: 'SOUMIS',
      }),
    ).toBe(false);

    const dcaWithPowers = {
      ...dcaDirector,
      dcaCanValidate: true,
      dcaCanRevoke: true,
    };
    expect(
      canDecideDivisionWorkflow({
        user: dcaWithPowers,
        division: 'DPPA',
        action: 'valider',
        serviceDivisionId: 'div-casa',
        reportStatus: 'SOUMIS',
      }),
    ).toBe(true);
    expect(
      canDecideDivisionWorkflow({
        user: dcaWithPowers,
        division: 'DPA',
        action: 'revoquer',
        serviceDivisionId: 'div-casa',
        reportStatus: 'VALIDE',
      }),
    ).toBe(true);

    // Profil mutualisé (Chef de service) : un seul compte pour DPA et DPPA
    const chefSvc = {
      role: 'CHEF_SERVICE',
      serviceId: 'srv-casa',
      allowedDivisions: ['DPA', 'DPPA'],
    };
    expect(canEditDivisionReport(chefSvc, 'DPA', 'srv-casa')).toBe(true);
    expect(canEditDivisionReport(chefSvc, 'DPPA', 'srv-casa')).toBe(true);
    expect(canEditDivisionReport(chefSvc, 'DPPA', 'srv-autre')).toBe(false);

    // Chef de division valide uniquement sa division régionale, sur DPA ou DPPA
    const chefDiv = {
      role: 'CHEF_DIVISION',
      divisionId: 'div-casa',
      allowedDivisions: ['DPA', 'DPPA'],
    };
    expect(
      canDecideDivisionWorkflow({
        user: chefDiv,
        division: 'DPPA',
        action: 'valider',
        serviceDivisionId: 'div-casa',
        reportStatus: 'SOUMIS',
      }),
    ).toBe(true);
    expect(
      canDecideDivisionWorkflow({
        user: chefDiv,
        division: 'DPPA',
        action: 'valider',
        serviceDivisionId: 'div-rabat',
        reportStatus: 'SOUMIS',
      }),
    ).toBe(false);
  });

  it('calcule fidèlement les totaux DPPA et renseigne automatiquement la section IX', () => {
    const sampleData: Record<string, unknown> = {
      I_quais_poissons_insp: 145.35,
      I_quais_poissons_sais: 2.15,
      I_halles_crustaces_insp: 18.4,
      I_cert_attest_halles_mg: 12,
      I_cert_cso: 5,
      IVA_pp_cso: 7,
      IVA_pdp_cso: 3,
      IVA_pp_lp: 4,
      IVA_pdp_lp: 2,
      IVB_cond_insp: 10.25,
      IVB_cso: 6,
      IVB_lp: 1,
      V_pp_conserves_exp_controle: 80.5,
      V_pp_cert_exp_controle: 9,
      V_pp_cert_imp_admis: 3,
      V_aq_poisson_frais_imp_admis: 4.75,
      V_aq_cert_imp_admis: 2,
      VI_pp_t_ue: 55.25,
      VI_pp_t_afrique: 25.25,
      VI_pp_cert_ue: 6,
      VI_pp_cert_afrique: 3,
      VII_bateaux_cotiers: 14,
      VIII_pp_microbio: 11,
      VIII_pp_chimie: 4,
      VIII_pp_nc: 1,
      X_pv_halles: 2,
      X_pv_points_vente: 1,
      __tables: [
        {
          rubric: 'DPPA.III',
          values: ['Sardines', 1.25, 'T', 'Histamine', 'Halle', 'SV Casa', 'Usine X', 'Destruction'],
        },
      ],
    };

    expect(calculateDppa('I_tot_poissons_insp', sampleData)).toBe(145.35);
    expect(calculateDppa('I_total_inspecte', sampleData)).toBe(163.75);
    expect(calculateDppa('I_total_saisie', sampleData)).toBe(2.15);
    // Section IX calculée automatiquement depuis I, IV.A, IV.B, V
    expect(calculateDppa('IX_cso_halles_pda_mg', sampleData)).toBe(5);
    expect(calculateDppa('IX_attest_halles_mg', sampleData)).toBe(12);
    expect(calculateDppa('IX_total_cso', sampleData)).toBe(33); // 12 + 5 + 7 + 3 + 6
    expect(calculateDppa('IX_total_lp', sampleData)).toBe(7); // 4 + 2 + 1
    expect(calculateDppa('IX_total_cse', sampleData)).toBe(9);
    expect(calculateDppa('IX_total_csi', sampleData)).toBe(5);
    expect(calculateDppa('IX_total_general', sampleData)).toBe(54); // 33 + 7 + 9 + 5
    expect(calculateDppa('VI_pp_t_total', sampleData)).toBe(80.5);
    expect(calculateDppa('VI_total_cse', sampleData)).toBe(9);
    expect(calculateDppa('X_total_pv', sampleData)).toBe(3);

    const synthesis = buildDppaSynthesis(sampleData);
    expect(synthesis.totals.localInspecteT).toBe(163.75);
    expect(synthesis.recallsTotalQty).toBe(1.25);
    expect(synthesis.totals.certificatsTotal).toBe(54);
    expect(synthesis.totals.pvTotal).toBe(3);
  });

  it('valide les décimales 2 chiffres, refuse les champs calculés et rend DPPA.IX non bloquante', () => {
    expect(defaultDppaRubricsForKind('PROVINCIAL')).toHaveLength(11);
    expect(defaultDppaRubricsForKind('FRONTALIER')).toEqual([
      'DPPA.V',
      'DPPA.VI',
      'DPPA.IX',
    ]);
    expect(effectiveDppaRubrics([], 'FRONTALIER')).toEqual([
      'DPPA.V',
      'DPPA.VI',
      'DPPA.IX',
    ]);

    // Progression séquentielle : DPPA.VIII -> DPPA.X autorisé sans devoir valider DPPA.IX manuellement
    const completedToVIII = [
      'DPPA.I',
      'DPPA.II',
      'DPPA.III',
      'DPPA.IV.A',
      'DPPA.IV.B',
      'DPPA.V',
      'DPPA.VI',
      'DPPA.VII',
      'DPPA.VIII',
    ];
    expect(
      isValidDppaCompletedProgression(
        DPPA_RUBRIC_IDS,
        completedToVIII,
        [...completedToVIII, 'DPPA.X'],
      ),
    ).toBe(true);
    expect(
      normalizeDppaCompletedList(DPPA_RUBRIC_IDS, [...completedToVIII, 'DPPA.X']),
    ).toContain('DPPA.IX');
    expect(dppaEditableRubrics(DPPA_RUBRIC_IDS)).not.toContain('DPPA.IX');

    // Refus de saut de section
    expect(
      isValidDppaCompletedProgression(DPPA_RUBRIC_IDS, ['DPPA.I'], ['DPPA.I', 'DPPA.III']),
    ).toBe(false);

    // Refus d'écriture directe d'un champ calculé Section IX
    const badCalc = sanitizeAndValidateDppaPayload({
      expected: DPPA_RUBRIC_IDS,
      previous: {},
      data: { IX_total_general: 99, __completed: ['DPPA.I'] },
    });
    expect(badCalc.ok).toBe(false);

    // Refus de décimale dans un champ entier
    const badInt = sanitizeAndValidateDppaPayload({
      expected: DPPA_RUBRIC_IDS,
      previous: {},
      data: { II_sorties_mixtes: 3.5, __completed: ['DPPA.I'] },
    });
    expect(badInt.ok).toBe(false);

    // Acceptation décimale à 2 décimales pour les tonnages
    const valid = sanitizeAndValidateDppaPayload({
      expected: DPPA_RUBRIC_IDS,
      previous: {},
      data: {
        I_quais_poissons_insp: '12,346',
        II_sorties_mixtes: 4,
        __completed: ['DPPA.I'],
      },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.next.I_quais_poissons_insp).toBe(12.35);
      expect(valid.next.II_sorties_mixtes).toBe(4);
      expect(valid.next.__division).toBe('DPPA');
    }
  });

  it('maintient décembre 2026 vide pour DPA et DPPA tout en alimentant les mois précédents', () => {
    expect(
      planDemoReport({
        serviceName: 'Service vétérinaire préfectoral de Casablanca',
        serviceIndex: 0,
        serviceIndexInRegion: 0,
        regionServiceCount: 9,
        serviceKind: 'PROVINCIAL',
        regionName: 'Casablanca-Settat',
        year: 2026,
        month: 12,
        currentYear: 2026,
        currentMonth: 12,
        permittedRubrics: ['I.A.1'],
      }),
    ).toBeNull();

    expect(
      planDppaDemoReport({
        serviceName: 'Service vétérinaire préfectoral de Casablanca',
        serviceIndex: 0,
        serviceIndexInRegion: 0,
        regionServiceCount: 9,
        serviceKind: 'PROVINCIAL',
        regionName: 'Casablanca-Settat',
        year: 2026,
        month: 12,
        currentYear: 2026,
        currentMonth: 12,
      }),
    ).toBeNull();

    const store = getPreviewStore();
    const dec2026Dpa = store.reports.filter(
      (r) => r.divisionCode === 'DPA' && r.year === 2026 && r.month === 12,
    );
    const dec2026Dppa = store.reports.filter(
      (r) => r.divisionCode === 'DPPA' && r.year === 2026 && r.month === 12,
    );
    expect(dec2026Dpa).toHaveLength(0);
    expect(dec2026Dppa).toHaveLength(0);

    const nov2026Dppa = store.reports.filter(
      (r) => r.divisionCode === 'DPPA' && r.year === 2026 && r.month === 11,
    );
    expect(nov2026Dppa.length).toBeGreaterThan(0);
  });

  it('consolide DCA avec ségrégation stricte des grandeurs DPA/DPPA et génère les exports PDF/XLSX DPPA et DCA', async () => {
    const store = getPreviewStore();
    const services = store.services.map((s) => {
      const div = store.divisions.find((d) => d.id === s.divisionId)!;
      const reg = store.regions.find((r) => r.id === div.regionId)!;
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        divisionName: div.name,
        region: { id: reg.id, name: reg.name },
        rights: s.rights,
      };
    });

    const dpaReports = store.reports.filter((r) => r.divisionCode === 'DPA');
    const dppaReports = store.reports.filter((r) => r.divisionCode === 'DPPA');

    const overview = analyzeDcaOverview({
      division: 'ALL',
      year: 2026,
      month: 11,
      mode: 'month',
      trend: 'months',
      services,
      dpaReports,
      dppaReports,
    });

    expect(overview.divisionSummaries.dpa.expected).toBe(services.length);
    expect(overview.divisionSummaries.dppa.expected).toBe(services.length);
    expect(overview.segregatedKpis.dpa).toBeDefined();
    expect(overview.segregatedKpis.dppa).toBeDefined();
    expect(overview.trendSeries).toHaveLength(12);

    // Décembre 2026 vide -> tous les services manquants
    const decOverview = analyzeDcaOverview({
      division: 'ALL',
      year: 2026,
      month: 12,
      mode: 'month',
      services,
      dpaReports,
      dppaReports,
    });
    expect(decOverview.divisionSummaries.global.transmitted).toBe(0);
    expect(decOverview.missingReports.length).toBe(services.length * 2);

    // Export DCA PDF & XLSX
    const dcaPdf = await exportDcaOverview(overview, 'pdf');
    const dcaPdfBuf = Buffer.from(await dcaPdf.arrayBuffer());
    expect(dcaPdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const dcaXlsx = await exportDcaOverview(overview, 'xlsx');
    const dcaXlsxBuf = Buffer.from(await dcaXlsx.arrayBuffer());
    expect(dcaXlsxBuf.subarray(0, 2).toString('ascii')).toBe('PK');

    // Analyse BI DPPA & Export DPPA (rapport unitaire + dossier BI)
    const sampleDppaReport = dppaReports.find(
      (r) => r.year === 2026 && r.month === 10 && r.status === 'VALIDE',
    )!;
    expect(sampleDppaReport).toBeTruthy();

    const dppaSvc = services.find((s) => s.id === sampleDppaReport.serviceId)!;
    const singleDppaXlsx = await exportDppaReport(
      {
        year: sampleDppaReport.year,
        month: sampleDppaReport.month,
        status: sampleDppaReport.status,
        data: sampleDppaReport.data,
        service: { name: dppaSvc.name, kind: dppaSvc.kind },
      },
      'xlsx',
    );
    expect(
      Buffer.from(await singleDppaXlsx.arrayBuffer()).subarray(0, 2).toString('ascii'),
    ).toBe('PK');

    const singleDppaPdf = await exportDppaReport(
      {
        year: sampleDppaReport.year,
        month: sampleDppaReport.month,
        status: sampleDppaReport.status,
        data: sampleDppaReport.data,
        service: { name: dppaSvc.name, kind: dppaSvc.kind },
      },
      'pdf',
    );
    expect(
      Buffer.from(await singleDppaPdf.arrayBuffer()).subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');

    const dppaAnalysis = analyzeDppa(
      parseDppaFilters(
        new URLSearchParams({ year: '2026', month: '10', mode: 'month', group: 'all' }),
      ),
      services,
      dppaReports.filter((r) => r.status === 'VALIDE'),
      dppaReports,
    );
    const biPdf = await exportDppaAnalysis(dppaAnalysis, 'pdf');
    expect(
      Buffer.from(await biPdf.arrayBuffer()).subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');
    const biXlsx = await exportDppaAnalysis(dppaAnalysis, 'xlsx');
    expect(
      Buffer.from(await biXlsx.arrayBuffer()).subarray(0, 2).toString('ascii'),
    ).toBe('PK');
  });

  it('compare les paramètres DPPA sur une plage de mois, plusieurs mois et 1 à plusieurs années (+ exports)', async () => {
    const store = getPreviewStore();
    const services = store.services.map((s) => {
      const div = store.divisions.find((d) => d.id === s.divisionId)!;
      const reg = store.regions.find((r) => r.id === div.regionId)!;
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        divisionName: div.name,
        region: { id: reg.id, name: reg.name },
        rights: s.rights,
      };
    });
    const dppaReports = store.reports.filter((r) => r.divisionCode === 'DPPA');
    const validated = dppaReports.filter((r) => r.status === 'VALIDE');

    // Plage T1 : Janvier, Février et Mars 2026
    const q1 = analyzeDppa(
      parseDppaFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=months&compareMonth=1&compareMonth=2&compareMonth=3&metric=I_total_inspecte&metric=VI_total_t_exporte',
        ),
      ),
      services,
      validated,
      dppaReports,
    );
    expect(q1.periods.map((p) => p.label)).toEqual(['Janvier', 'Février', 'Mars']);
    expect(q1.selectedMetrics).toEqual(['I_total_inspecte', 'VI_total_t_exporte']);
    expect(q1.bi.volumesTrend.map((v) => v.month)).toEqual([1, 2, 3]);
    expect(q1.results[0].trend).toHaveLength(3);

    const q1Pdf = await exportDppaAnalysis(q1, 'pdf');
    expect(
      Buffer.from(await q1Pdf.arrayBuffer()).subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');
    const q1Xlsx = await exportDppaAnalysis(q1, 'xlsx');
    expect(
      Buffer.from(await q1Xlsx.arrayBuffer()).subarray(0, 2).toString('ascii'),
    ).toBe('PK');

    // Mois non contigus : Janvier, Avril, Octobre 2026
    const customMonths = analyzeDppa(
      parseDppaFilters(
        new URLSearchParams(
          'year=2026&month=1&trend=months&compareMonth=1&compareMonth=4&compareMonth=10&metric=I_total_inspecte',
        ),
      ),
      services,
      validated,
      dppaReports,
    );
    expect(customMonths.periods.map((p) => p.label)).toEqual([
      'Janvier',
      'Avril',
      'Octobre',
    ]);

    // 1 année seule (2026)
    const oneYear = analyzeDppa(
      parseDppaFilters(
        new URLSearchParams(
          'year=2026&month=10&trend=years&compareYear=2026&metric=I_total_inspecte',
        ),
      ),
      services,
      validated,
      dppaReports,
    );
    expect(oneYear.periods.map((p) => p.label)).toEqual(['2026']);

    // Comparaison interannuelle sur un même mois (Octobre 2025 vs Octobre 2026)
    const multiYearsSameMonth = analyzeDppa(
      parseDppaFilters(
        new URLSearchParams(
          'year=2026&month=10&trend=years&compareYear=2025&compareYear=2026&compareYearScope=month&metric=I_total_inspecte&metric=IX_total_general&layout=separate',
        ),
      ),
      services,
      validated,
      dppaReports,
    );
    expect(multiYearsSameMonth.periods.map((p) => p.label)).toEqual([
      'Oct 2025',
      'Oct 2026',
    ]);
    const multiYearsXlsx = await exportDppaAnalysis(multiYearsSameMonth, 'xlsx');
    expect(
      Buffer.from(await multiYearsXlsx.arrayBuffer()).subarray(0, 2).toString('ascii'),
    ).toBe('PK');
    const multiYearsPdf = await exportDppaAnalysis(multiYearsSameMonth, 'pdf');
    expect(
      Buffer.from(await multiYearsPdf.arrayBuffer()).subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');
  });

  it('applique strictement les règles de gestion DPPA (IV.A PDP/PP, IV.B Mollusques, et corrélation V ↔ VI Mauve/Vert/Orange)', () => {
    const upToIvA = ['DPPA.I', 'DPPA.II', 'DPPA.III', 'DPPA.IV.A'];
    const upToIvB = [...upToIvA, 'DPPA.IV.B'];
    const upToV = [...upToIvB, 'DPPA.V'];
    const upToVI = [...upToV, 'DPPA.VI'];

    // --- Photo 1 : Section IV (PDP & PP) ---
    // PDP Inspectés > 0 sans certificat -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: ['DPPA.I', 'DPPA.II', 'DPPA.III'] },
        data: { __completed: upToIvA, IVA_pdp_insp: 15.5 },
      }).ok,
    ).toBe(false);

    // PDP Certificats > 0 sans Inspectés -> bloqué (oblige à revenir remplir Inspectés)
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: ['DPPA.I', 'DPPA.II', 'DPPA.III'] },
        data: { __completed: upToIvA, IVA_pdp_cso: 3 },
      }).ok,
    ).toBe(false);

    // PP Inspectés > 0 sans certificat -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: ['DPPA.I', 'DPPA.II', 'DPPA.III'] },
        data: { __completed: upToIvA, IVA_pp_insp: 42 },
      }).ok,
    ).toBe(false);

    // PP Certificats > 0 sans Inspectés -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: ['DPPA.I', 'DPPA.II', 'DPPA.III'] },
        data: { __completed: upToIvA, IVA_pp_lp: 2 },
      }).ok,
    ).toBe(false);

    // PDP et PP cohérents -> accepté
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: ['DPPA.I', 'DPPA.II', 'DPPA.III'] },
        data: {
          __completed: upToIvA,
          IVA_pdp_insp: 15.5,
          IVA_pdp_cso: 3,
          IVA_pp_insp: 42,
          IVA_pp_cso: 5,
        },
      }).ok,
    ).toBe(true);

    // --- Photo 2 : Section IV bis (Lieux de provenance des mollusques) ---
    // Inspectés > 0 (un des 3 lieux) sans certificat -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: upToIvA },
        data: { __completed: upToIvB, IVB_fermes_insp: 8.25 },
      }).ok,
    ).toBe(false);

    // Certificats > 0 sans aucun des 3 lieux Inspectés -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: upToIvA },
        data: { __completed: upToIvB, IVB_cso: 4 },
      }).ok,
    ).toBe(false);

    // Au moins 1 des 3 lieux Inspectés > 0 + Certificats > 0 -> accepté
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: { __completed: upToIvA },
        data: { __completed: upToIvB, IVB_purif_insp: 4.5, IVB_cso: 2 },
      }).ok,
    ).toBe(true);

    // --- Photo 3 : Corrélation Section V ↔ Section VI (Mauve, Vert, Orange) ---
    const sectionVData = {
      // Mauve (PP)
      V_pp_conserves_exp_controle: 50.25,
      V_pp_frais_exp_controle: 19.75, // Total = 70.00 T
      V_pp_cert_exp_controle: 8,
      // Vert (PDP / SPP)
      V_pdp_huile_exp_controle: 12.5,
      V_pdp_farine_exp_controle: 7.5, // Total = 20.00 T
      V_pdp_cert_exp_controle: 3,
      // Orange (Aquaculture + Naissains/Escargots)
      V_aq_frais_exp_controle: 6.4,
      V_na_alevins_exp_controle: 1.6, // Total = 8.00 T
      V_aq_cert_exp_controle: 2,
      V_na_cert_exp_controle: 1, // Total cert = 3
    };

    // Enregistrer la section V avant d'avoir rempli VI reste autorisé (pas de blocage)
    const savedV = sanitizeAndValidateDppaPayload({
      expected: DPPA_RUBRIC_IDS,
      previous: { __completed: upToIvB },
      data: { __completed: upToV, ...sectionVData },
    });
    expect(savedV.ok).toBe(true);
    const prevAfterV = savedV.ok ? savedV.next : {};

    const matchingVI = {
      // Mauve
      VI_pp_t_ue: 45,
      VI_pp_t_afrique: 25,
      VI_pp_cert_ue: 5,
      VI_pp_cert_afrique: 3,
      // Vert
      VI_spp_t_ue: 20,
      VI_spp_cert_ue: 3,
      // Orange
      VI_aq_t_ue: 5.5,
      VI_aq_t_golfe: 2.5,
      VI_aq_cert_ue: 2,
      VI_aq_cert_golfe: 1,
    };

    // Corrélation complète conforme -> accepté
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI },
      }).ok,
    ).toBe(true);

    // Écart Mauve Tonnes -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_pp_t_ue: 44 },
      }).ok,
    ).toBe(false);

    // Écart Mauve Certificats -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_pp_cert_ue: 4 },
      }).ok,
    ).toBe(false);

    // Écart Vert Tonnes -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_spp_t_ue: 19 },
      }).ok,
    ).toBe(false);

    // Écart Vert Certificats -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_spp_cert_ue: 2 },
      }).ok,
    ).toBe(false);

    // Écart Orange Tonnes -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_aq_t_golfe: 1.5 },
      }).ok,
    ).toBe(false);

    // Écart Orange Certificats -> bloqué
    expect(
      sanitizeAndValidateDppaPayload({
        expected: DPPA_RUBRIC_IDS,
        previous: prevAfterV,
        data: { __completed: upToVI, ...matchingVI, VI_aq_cert_golfe: 0 },
      }).ok,
    ).toBe(false);

    // Tous les rapports DPPA validés générés en démo respectent 100 % des règles de gestion
    const store = getPreviewStore();
    const validatedDppa = store.reports.filter(
      (r) => r.divisionCode === 'DPPA' && r.status === 'VALIDE',
    );
    expect(validatedDppa.length).toBeGreaterThan(0);
    for (const rep of validatedDppa.slice(0, 60)) {
      const violations = evaluateDppaBusinessRules(rep.data, {
        checkCrossVtoVI: true,
      });
      expect(violations).toEqual([]);
    }
  });
});


