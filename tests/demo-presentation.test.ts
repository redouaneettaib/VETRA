import { describe, expect, it } from 'vitest';
import {
  buildProvincialDemoReportData,
  isFullReportingPeriod,
  planDemoReport,
  PRESENTATION_CHEF_ACCOUNTS,
  PRESENTATION_SERVICES,
  REGION_NAMES,
} from '../src/lib/demo-presentation';
import {
  cellRubric,
  defaultRubricsForKind,
  numericCells,
  reportCompletionPercent,
} from '../src/lib/forms';
import { analyze, type Filters } from '../src/lib/analytics';
import { regionalProgress } from '../src/lib/regional-progress';
import { getPreviewStore } from '../src/lib/preview-store';

describe('Jeu de données de présentation Direction Générale (12 régions)', () => {
  it('représente les 12 directions régionales avec 71 SV territoriaux + 5 SV frontaliers DCSP (76 services), 5 profils Directeurs DCSP et des comptes Chef de service', async () => {
    const {
      OFFICIAL_DCSP_SERVICES,
      OFFICIAL_VETERINARY_SERVICES,
      PRESENTATION_DCSP_DIRECTORS,
    } = await import('../src/lib/demo-presentation');
    expect(REGION_NAMES).toHaveLength(12);
    expect(OFFICIAL_VETERINARY_SERVICES).toHaveLength(71);
    expect(OFFICIAL_DCSP_SERVICES).toHaveLength(5);
    expect(PRESENTATION_SERVICES).toHaveLength(76);
    expect(PRESENTATION_DCSP_DIRECTORS).toHaveLength(5);

    const officialPerRegion = new Map<string, number>();
    for (const s of OFFICIAL_VETERINARY_SERVICES) {
      officialPerRegion.set(
        s.regionName,
        (officialPerRegion.get(s.regionName) ?? 0) + 1,
      );
    }
    expect(Object.fromEntries(officialPerRegion)).toEqual({
      'Tanger-Tétouan-Al Hoceïma': 8,
      'L’Oriental': 8,
      'Fès-Meknès': 9,
      'Rabat-Salé-Kénitra': 7,
      'Béni Mellal-Khénifra': 5,
      'Casablanca-Settat': 8,
      'Marrakech-Safi': 7,
      'Drâa-Tafilalet': 5,
      'Souss-Massa': 5,
      'Guelmim-Oued Noun': 4,
      'Laâyoune-Sakia El Hamra': 3,
      'Dakhla-Oued Ed-Dahab': 2,
    });
    expect(
      OFFICIAL_DCSP_SERVICES.every((s) => s.kind === 'FRONTALIER'),
    ).toBe(true);
    expect(
      OFFICIAL_DCSP_SERVICES.map((s) => s.regionName),
    ).toEqual([
      'Casablanca-Settat',
      'Tanger-Tétouan-Al Hoceïma',
      'Souss-Massa',
      'L’Oriental',
      'Dakhla-Oued Ed-Dahab',
    ]);

    const allNames = PRESENTATION_SERVICES.map((s) => s.name);
    expect(allNames.some((n) => /Médiouna-Nouaceur/i.test(n))).toBe(true);
    expect(allNames.some((n) => /Rehamna/i.test(n))).toBe(false);
    expect(allNames.some((n) => /Inezgane/i.test(n))).toBe(false);
    expect(allNames.some((n) => /Tarfaya/i.test(n))).toBe(false);

    const coveredAccountRegions = new Set(
      PRESENTATION_CHEF_ACCOUNTS.map((a) => a.regionName),
    );
    for (const region of REGION_NAMES) {
      expect(coveredAccountRegions.has(region)).toBe(true);
    }
    const allEmails = [
      ...PRESENTATION_CHEF_ACCOUNTS.map((a) => a.email),
      ...PRESENTATION_DCSP_DIRECTORS.map((a) => a.email),
    ];
    expect(new Set(allEmails).size).toBe(allEmails.length);

    const store = getPreviewStore();
    expect(store.services).toHaveLength(76);
    const dcspUsers = store.users.filter((u) => u.role === 'DIRECTEUR_DCSP');
    expect(dcspUsers).toHaveLength(5);
    for (const dir of dcspUsers) {
      expect(dir.serviceId).toBeTruthy();
      expect(dir.regionId).toBeTruthy();
      expect(dir.divisionId).toBeTruthy();
      const srv = store.services.find((s) => s.id === dir.serviceId);
      expect(srv?.kind).toBe('FRONTALIER');
      expect(srv?.divisionId).toBe(dir.divisionId);
    }
  });

  it('ne génère que des cellules éditables valides et strictement limitées aux rubriques complétées', () => {
    const partial = defaultRubricsForKind('PROVINCIAL').slice(0, 4);
    const data = buildProvincialDemoReportData(
      2,
      2026,
      11,
      partial,
      'Marrakech-Safi',
    );
    const cellKeys = Object.keys(data).filter((k) => !k.startsWith('__'));
    expect(cellKeys.length).toBeGreaterThan(0);
    for (const key of cellKeys) {
      expect(numericCells.has(key)).toBe(true);
      expect(partial.includes(cellRubric(key)!)).toBe(true);
    }
  });

  it('met tous les 12 mois de 2025 ainsi que août et octobre de l’année en cours à 100 % sur les 12 régions', () => {
    const store = getPreviewStore();
    const regionById = new Map(store.regions.map((r) => [r.id, r]));
    const divisionById = new Map(store.divisions.map((d) => [d.id, d]));
    const services = store.services.map((s) => {
      const div = divisionById.get(s.divisionId)!;
      const reg = regionById.get(div.regionId)!;
      return { id: s.id, name: s.name, region: reg };
    });

    const currentYear = new Date().getFullYear();
    const prevYear = currentYear - 1;

    // 1. Tous les 12 mois de 2025 à 100 % (transmis & validés)
    for (let month = 1; month <= 12; month++) {
      expect(isFullReportingPeriod(prevYear, month, currentYear)).toBe(true);
      const analysis = analyze(
        {
          year: prevYear,
          month,
          mode: 'month',
          trend: 'months',
          span: 5,
          group: 'all',
          ids: [],
          rubrics: [],
          metric: '',
        },
        services,
        store.reports.filter((r) => r.status === 'VALIDE'),
        store.reports,
      );
      expect(analysis.operational.regions).toHaveLength(12);
      expect(analysis.operational.expected).toBe(store.services.length);
      expect(analysis.operational.transmitted).toBe(store.services.length);
      expect(analysis.operational.validated).toBe(store.services.length);
    }

    // 2. Août (8) et Octobre (10) de l'année en cours à 100 % sur les 12 régions
    for (const month of [8, 10]) {
      const filters: Filters = {
        year: currentYear,
        month,
        mode: 'month',
        trend: 'months',
        span: 5,
        group: 'all',
        ids: [],
        rubrics: [],
        metric: '',
      };
      const analysis = analyze(
        filters,
        services,
        store.reports.filter((r) => r.status === 'VALIDE'),
        store.reports,
      );
      expect(analysis.operational.regions).toHaveLength(12);
      expect(analysis.operational.transmitted).toBe(store.services.length);
      expect(analysis.operational.validated).toBe(store.services.length);
      for (const region of analysis.operational.regions) {
        expect(region.transmitted).toBe(region.expected);
      }
    }
  });

  it('produit de vrais pourcentages régionaux intermédiaires (non binaires 0/100) sur les mois incomplets (ex. septembre)', () => {
    const store = getPreviewStore();
    const divisionById = new Map(store.divisions.map((d) => [d.id, d]));
    const regionalServices = store.services.map((s) => ({
      id: s.id,
      kind: s.kind,
      division: { regionId: divisionById.get(s.divisionId)!.regionId },
    }));
    const currentYear = new Date().getFullYear();

    for (const month of [1, 3, 6, 9]) {
      const recordedIds = new Set(
        store.reports
          .filter((r) => r.year === currentYear && r.month === month)
          .map((r) => r.serviceId),
      );
      const progress = regionalProgress(
        store.regions,
        regionalServices,
        recordedIds,
        null,
      );
      expect(progress).toHaveLength(12);
      const rates = progress.map((p) => p.rate);
      const intermediate = rates.filter((rate) => rate > 0 && rate < 100);
      // La grande majorité des régions affichent des taux intermédiaires (25 %, 33 %, 50 %, 67 %, 75 %)
      expect(intermediate.length).toBeGreaterThanOrEqual(8);
      // Au moins 3 tranches de couleurs différentes (1-49 %, 50-74 %, 75-99 % ou 100 %)
      const buckets = new Set(
        rates.map((r) =>
          r === 0 ? '0' : r < 50 ? '1-49' : r < 75 ? '50-74' : r < 100 ? '75-99' : '100',
        ),
      );
      expect(buckets.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('calcule correctement reportCompletionPercent selon le statut et les rubriques complétées', () => {
    const provincialRubrics = defaultRubricsForKind('PROVINCIAL');
    expect(reportCompletionPercent(null, [], 'PROVINCIAL')).toBe(0);
    expect(
      reportCompletionPercent({ status: 'VALIDE', data: {} }, [], 'PROVINCIAL'),
    ).toBe(100);
    expect(
      reportCompletionPercent({ status: 'SOUMIS', data: {} }, [], 'PROVINCIAL'),
    ).toBe(100);
    expect(
      reportCompletionPercent(
        {
          status: 'BROUILLON',
          data: { __completed: provincialRubrics.slice(0, 4) },
        },
        [],
        'PROVINCIAL',
      ),
    ).toBe(Math.round((4 / provincialRubrics.length) * 100));

    // Vérifie planDemoReport pour un service personnalisé en 2025 et en août 2026
    const custom2025 = planDemoReport({
      serviceName: 'Service vétérinaire personnalisé',
      serviceIndex: 44,
      serviceIndexInRegion: 0,
      regionServiceCount: 3,
      serviceKind: 'PROVINCIAL',
      regionName: 'Souss-Massa',
      year: 2025,
      month: 3,
      currentYear: 2026,
      currentMonth: 11,
      permittedRubrics: provincialRubrics,
    });
    expect(custom2025?.status).toBe('VALIDE');
    expect(custom2025?.completedRubrics).toHaveLength(provincialRubrics.length);
  });

  it('laisse le mois de décembre 2026 totalement vide (0 rapport) pour les tests utilisateurs', () => {
    const store = getPreviewStore();
    const dec2026Reports = store.reports.filter(
      (r) => r.year === 2026 && r.month === 12,
    );
    expect(dec2026Reports).toHaveLength(0);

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
        permittedRubrics: defaultRubricsForKind('PROVINCIAL'),
      }),
    ).toBeNull();

    expect(
      planDemoReport({
        serviceName: 'Service vétérinaire frontalier (DCSP) — Casablanca',
        serviceIndex: 71,
        serviceIndexInRegion: 8,
        regionServiceCount: 9,
        serviceKind: 'FRONTALIER',
        regionName: 'Casablanca-Settat',
        year: 2026,
        month: 12,
        currentYear: 2026,
        currentMonth: 12,
        permittedRubrics: defaultRubricsForKind('FRONTALIER'),
      }),
    ).toBeNull();
  });

  it('couvre 5 années complètes (2022 à 2026) avec progression annuelle DPA/DCSP/DPPA et garde Casablanca Décembre 2026 vide', async () => {
    const { buildDcspDemoReportData } = await import('../src/lib/demo-dcsp');
    const { buildDppaProvincialDemoReportData } = await import('../src/lib/demo-dppa');
    const { defaultDppaRubricsForKind } = await import('../src/lib/dppa-forms');

    const store = getPreviewStore();
    const years = [2022, 2023, 2024, 2025, 2026];
    for (const div of ['DPA', 'DPPA'] as const) {
      for (const year of years) {
        const count = store.reports.filter(
          (r) => r.divisionCode === div && r.year === year,
        ).length;
        expect(count).toBeGreaterThan(0);
      }
    }

    // 2022 à 2025 ont tous les 12 mois à 100 % VALIDE pour DPA et DPPA
    for (const year of [2022, 2023, 2024, 2025]) {
      for (let month = 1; month <= 12; month++) {
        const dpaValid = store.reports.filter(
          (r) =>
            r.divisionCode === 'DPA' &&
            r.year === year &&
            r.month === month &&
            r.status === 'VALIDE',
        );
        const dppaValid = store.reports.filter(
          (r) =>
            r.divisionCode === 'DPPA' &&
            r.year === year &&
            r.month === month &&
            r.status === 'VALIDE',
        );
        expect(dpaValid).toHaveLength(store.services.length);
        expect(dppaValid).toHaveLength(store.services.length);
      }
    }

    // Les valeurs évoluent distinctement sur les 5 années (2022 -> 2026)
    const provincialRubrics = defaultRubricsForKind('PROVINCIAL');
    const dppaRubrics = defaultDppaRubricsForKind('PROVINCIAL');
    const dpaSampleValues = years.map(
      (y) =>
        buildProvincialDemoReportData(1, y, 5, provincialRubrics, 'Casablanca-Settat')
          .B9 as number,
    );
    const dcspSampleValues = years.map(
      (y) => buildDcspDemoReportData(0, y, 5).C182 as number,
    );
    const dppaSampleValues = years.map(
      (y) =>
        buildDppaProvincialDemoReportData(
          0,
          y,
          5,
          dppaRubrics,
          'Service vétérinaire préfectoral de Casablanca',
          'Casablanca-Settat',
        ).I_quais_poissons_insp as number,
    );
    expect(new Set(dpaSampleValues).size).toBe(5);
    expect(new Set(dcspSampleValues).size).toBe(5);
    expect(new Set(dppaSampleValues).size).toBe(5);

    // Le Service vétérinaire préfectoral de Casablanca n'a aucun rapport en décembre 2026 (DPA & DPPA)
    const casaSrv = store.services.find(
      (s) => s.name === 'Service vétérinaire préfectoral de Casablanca',
    );
    expect(casaSrv).toBeDefined();
    const casaDec2026 = store.reports.filter(
      (r) => r.serviceId === casaSrv!.id && r.year === 2026 && r.month === 12,
    );
    expect(casaDec2026).toHaveLength(0);
  });
});

