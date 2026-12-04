import {
  formatDeltaPct,
  formatVariationLabel,
  months,
  resolveGlobalScopeLabel,
  type BiKpi,
  type Entity,
  type Filters,
  type Service,
  type Validated,
} from './analytics';
import { DPPA_RUBRIC_DEFS, DPPA_RUBRIC_LABELS, DPPA_SECTION_TITLES } from './dppa-canevas';
import {
  calculateDppa,
  dppaCalculated,
  dppaFields,
  formatDppaValue,
  readDppaNumber,
} from './dppa-forms';
import {
  buildDppaSynthesis,
  type DppaDestinationRow,
  type DppaEstablishmentInspectionRow,
  type DppaSynthesis,
} from './dppa-indicators';
import { sortRegionsOfficial } from './regional-progress';

export { months as dppaMonths, formatDeltaPct, formatVariationLabel };

export const dppaRubricLabels: Record<string, string> = { ...DPPA_RUBRIC_LABELS };

export type DppaMetricDef = {
  rubric: string;
  label: string;
  kind: 'decimal' | 'integer';
  unit?: string;
  calculated: boolean;
};

export const dppaMetrics = new Map<string, DppaMetricDef>();
for (const [id, field] of dppaFields) {
  if (field.kind === 'text') continue;
  dppaMetrics.set(id, {
    rubric: field.rubric,
    label: field.label,
    kind: field.kind,
    unit: field.unit,
    calculated: false,
  });
}
for (const [id, calc] of dppaCalculated) {
  dppaMetrics.set(id, {
    rubric: calc.rubric,
    label: calc.label,
    kind: calc.kind,
    unit: calc.unit,
    calculated: true,
  });
}

export function formatDppa(
  value: number | null | undefined,
  kind: 'decimal' | 'integer' = 'decimal',
  unit?: string,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const num = formatDppaValue(value, kind);
  return unit ? `${num} ${unit}` : num;
}

type WorkflowReport = Omit<Validated, 'data'> & { status: string };
const transmittedStatuses = new Set(['SOUMIS', 'REVOQUE', 'CORRIGE', 'VALIDE']);

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function parseDppaFilters(params: URLSearchParams): Filters {
  const year = Number(params.get('year'));
  const month = Number(params.get('month') ?? 1);
  const span = Number(params.get('span') ?? 5);
  if (
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    ![3, 5, 10].includes(span)
  ) {
    throw Error('Période invalide');
  }
  const rubrics = [...new Set(params.getAll('rubric'))];
  if (rubrics.some((id) => !Object.hasOwn(dppaRubricLabels, id))) {
    throw Error('Rubrique DPPA invalide');
  }
  const group = params.get('group') ?? 'all';
  if (group !== 'all' && group !== 'region' && group !== 'service') {
    throw Error('Comparaison invalide');
  }
  const requestedMetrics = [
    ...new Set(params.getAll('metric').map((m) => m.trim()).filter(Boolean)),
  ];
  if (requestedMetrics.some((id) => !dppaMetrics.has(id))) {
    throw Error('Indicateur DPPA invalide');
  }
  const metric = requestedMetrics[0] ?? '';
  const layout: 'combined' | 'separate' =
    params.get('layout') === 'separate' ? 'separate' : 'combined';
  return {
    year,
    month,
    span,
    group,
    rubrics,
    metric,
    metrics: requestedMetrics,
    layout,
    ids: [...new Set(params.getAll('id'))],
    mode: params.get('mode') === 'year' ? 'year' : 'month',
    trend: params.get('trend') === 'years' ? 'years' : 'months',
  };
}

type DppaBucket = { count: number; values: Record<string, number | null> };

function summarizeDppaReports(
  reports: Validated[],
  selectedKeys: string[],
): DppaBucket {
  const sums: Record<string, number> = {};
  for (const report of reports) {
    if (!report.data || typeof report.data !== 'object') continue;
    const data = report.data as Record<string, unknown>;
    for (const [key, field] of dppaFields) {
      if (field.kind === 'text') continue;
      const val = readDppaNumber(data[key]);
      if (val === undefined) continue;
      sums[key] =
        field.kind === 'integer'
          ? Math.round((sums[key] ?? 0) + val)
          : round2((sums[key] ?? 0) + val);
    }
  }
  const values: Record<string, number | null> = {};
  for (const key of selectedKeys) {
    const def = dppaMetrics.get(key);
    const val = calculateDppa(key, sums);
    values[key] =
      val === undefined
        ? null
        : def?.kind === 'integer'
          ? Math.round(val)
          : round2(val);
  }
  return { count: reports.length, values };
}

export function aggregateDppaSynthesisFromReports(
  reports: Validated[],
): DppaSynthesis {
  const sums: Record<string, number> = {};
  const tables: { rubric?: string; values?: unknown[] }[] = [];
  for (const report of reports) {
    if (!report.data || typeof report.data !== 'object') continue;
    const data = report.data as Record<string, unknown>;
    for (const [key, field] of dppaFields) {
      if (field.kind === 'text') continue;
      const val = readDppaNumber(data[key]);
      if (val === undefined) continue;
      sums[key] =
        field.kind === 'integer'
          ? Math.round((sums[key] ?? 0) + val)
          : round2((sums[key] ?? 0) + val);
    }
    if (Array.isArray(data.__tables)) {
      for (const row of data.__tables) {
        if (row && typeof row === 'object') {
          tables.push(row as { rubric?: string; values?: unknown[] });
        }
      }
    }
  }
  if (tables.length) {
    sums.__tables = tables as unknown as number;
  }
  return buildDppaSynthesis({ ...sums, __tables: tables });
}

export type DppaBiVolumePoint = {
  label: string;
  localInspecteT: number;
  localSaisiesT: number;
  importT: number;
  exportT: number;
  sorties: number;
  inspectionsPartielles: number;
  certificats: number;
  prelevements: number;
  transmitted: number;
};

export type DppaBiEntityRank = {
  id: string;
  name: string;
  regionName: string;
  validated: number;
  expected: number;
  coverageRate: number;
  localInspecteT: number;
  saisiesT: number;
  sorties: number;
  inspectionsPartielles: number;
  importExportT: number;
  certificats: number;
};

export type DppaBiSynthesis = {
  scopeLabel: string;
  scopeType: 'service' | 'region' | 'national' | 'comparison';
  serviceCount: number;
  regionCount: number;
  validatedCount: number;
  expectedCount: number;
  coverageRate: number;
  kpis: (BiKpi & { kind: 'decimal' | 'integer' })[];
  volumesTrend: DppaBiVolumePoint[];
  destinationsSummary: DppaDestinationRow[];
  establishmentsSummary: DppaEstablishmentInspectionRow[];
  topEntities: DppaBiEntityRank[];
  topEntitiesKind: 'region' | 'service' | 'none';
  dppa: {
    current: DppaSynthesis;
    previous: DppaSynthesis;
  };
};

export type DppaAnalysis = ReturnType<typeof analyzeDppa>;

export function analyzeDppa(
  filters: Filters,
  services: Service[],
  reports: Validated[],
  workflow: WorkflowReport[] = reports.map((r) => ({ ...r, status: 'VALIDE' })),
) {
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const globalScopeLabel = resolveGlobalScopeLabel(services);
  const catalog =
    filters.group === 'region'
      ? [...new Map(services.map((s) => [s.region.id, s.region])).values()]
      : services.map((s) => ({
          id: s.id,
          name: `${s.name} · ${s.region.name}`,
        }));

  const groups: Entity[] =
    filters.group === 'all'
      ? [{ id: 'all', name: globalScopeLabel }]
      : catalog
          .filter((e) => filters.ids.includes(e.id))
          .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  const periods =
    filters.trend === 'months'
      ? months.map((label, index) => ({
          label,
          year: filters.year,
          month: index + 1,
        }))
      : Array.from(
          { length: filters.span },
          (_, index) => filters.year - filters.span + 1 + index,
        )
          .filter((year) => year >= 1900)
          .map((year) => ({ label: String(year), year, month: 0 }));

  const indicators = [...dppaMetrics].filter(
    ([, field]) =>
      !filters.rubrics.length || filters.rubrics.includes(field.rubric),
  );
  const keys = indicators.map(([id]) => id);

  const periodReports = <T extends Pick<Validated, 'year' | 'month'>>(
    data: T[],
    year: number,
    month: number,
  ) =>
    data.filter(
      (report) => report.year === year && (!month || report.month === month),
    );

  const results = groups.map((group) => {
    const members = services.filter(
      (service) =>
        filters.group === 'all' ||
        (filters.group === 'region' ? service.region.id : service.id) ===
          group.id,
    );
    const scoped = reports.filter((report) => {
      const service = serviceMap.get(report.serviceId);
      return (
        service &&
        (filters.group === 'all' ||
          (filters.group === 'region' ? service.region.id : service.id) ===
            group.id)
      );
    });
    const current = periodReports(
      scoped,
      filters.year,
      filters.mode === 'year' ? 0 : filters.month,
    );
    const previous =
      filters.mode === 'year'
        ? periodReports(scoped, filters.year - 1, 0)
        : periodReports(
            scoped,
            filters.year - (filters.month === 1 ? 1 : 0),
            filters.month === 1 ? 12 : filters.month - 1,
          );
    return {
      ...group,
      services: members.length,
      current: summarizeDppaReports(current, keys),
      previous: summarizeDppaReports(previous, keys),
      trend: periods.map((p) =>
        summarizeDppaReports(periodReports(scoped, p.year, p.month), keys),
      ),
    };
  });

  const activeServices = services.filter(
    (service) =>
      filters.group === 'all' ||
      filters.ids.includes(
        filters.group === 'region' ? service.region.id : service.id,
      ),
  );
  const activeServiceIds = new Set(activeServices.map((s) => s.id));
  const scopedReportsAll = reports.filter((r) =>
    activeServiceIds.has(r.serviceId),
  );
  const scopedWorkflow = workflow.filter((r) =>
    activeServiceIds.has(r.serviceId),
  );
  const workflowNow = periodReports(
    scopedWorkflow,
    filters.year,
    filters.mode === 'year' ? 0 : filters.month,
  );

  const regional = new Map<
    string,
    { id: string; name: string; expected: number; transmitted: number }
  >();
  for (const service of activeServices) {
    const region = regional.get(service.region.id) ?? {
      ...service.region,
      expected: 0,
      transmitted: 0,
    };
    region.expected += filters.mode === 'year' ? 12 : 1;
    regional.set(region.id, region);
  }
  for (const report of workflowNow) {
    const svc = serviceMap.get(report.serviceId);
    const region = svc ? regional.get(svc.region.id) : undefined;
    if (region && transmittedStatuses.has(report.status)) {
      region.transmitted += 1;
    }
  }

  const operational = {
    regions: sortRegionsOfficial([...regional.values()]),
    expected: [...regional.values()].reduce((sum, r) => sum + r.expected, 0),
    validated: workflowNow.filter((r) => r.status === 'VALIDE').length,
    pending: workflowNow.filter((r) => r.status === 'SOUMIS').length,
    correction: workflowNow.filter(
      (r) => r.status === 'REVOQUE' || r.status === 'CORRIGE',
    ).length,
    transmitted: workflowNow.filter((r) => transmittedStatuses.has(r.status))
      .length,
    toReview: workflowNow
      .filter((r) => ['SOUMIS', 'REVOQUE', 'CORRIGE'].includes(r.status))
      .map((report) => {
        const service = serviceMap.get(report.serviceId)!;
        return {
          serviceId: service.id,
          region: service.region.name,
          service: service.name,
          month: report.month,
          status: report.status,
        };
      })
      .sort(
        (a, b) =>
          b.month - a.month ||
          a.region.localeCompare(b.region, 'fr') ||
          a.service.localeCompare(b.service, 'fr'),
      ),
    byMonth: months.map((label, index) => ({
      label,
      count: periodReports(scopedWorkflow, filters.year, index + 1).filter(
        (report) => transmittedStatuses.has(report.status),
      ).length,
    })),
  };

  const currentScopedReports = periodReports(
    scopedReportsAll,
    filters.year,
    filters.mode === 'year' ? 0 : filters.month,
  );
  const previousScopedReports =
    filters.mode === 'year'
      ? periodReports(scopedReportsAll, filters.year - 1, 0)
      : periodReports(
          scopedReportsAll,
          filters.year - (filters.month === 1 ? 1 : 0),
          filters.month === 1 ? 12 : filters.month - 1,
        );

  const currentDppa = aggregateDppaSynthesisFromReports(currentScopedReports);
  const previousDppa = aggregateDppaSynthesisFromReports(previousScopedReports);

  const volumesTrend: DppaBiVolumePoint[] = periods.map((p) => {
    const pReports = periodReports(scopedReportsAll, p.year, p.month);
    const pSyn = aggregateDppaSynthesisFromReports(pReports);
    const pTransmitted = periodReports(scopedWorkflow, p.year, p.month).filter(
      (r) => transmittedStatuses.has(r.status),
    ).length;
    return {
      label: p.label,
      localInspecteT: round2(
        pSyn.totals.localInspecteT + pSyn.totals.restaurationQteT,
      ),
      localSaisiesT: round2(
        pSyn.totals.localSaisiesT + pSyn.totals.restaurationSaisiesT,
      ),
      importT: pSyn.totals.importAdmisT,
      exportT: pSyn.totals.exportControleT,
      sorties: pSyn.totals.restaurationSorties,
      inspectionsPartielles: pSyn.totals.inspectionsPartiellesTotal,
      certificats: pSyn.totals.certificatsTotal,
      prelevements: pSyn.totals.prelevementsTotal,
      transmitted: pTransmitted,
    };
  });

  const makeKpi = (
    id: string,
    label: string,
    shortLabel: string,
    category: string,
    unit: string,
    kind: 'decimal' | 'integer',
    current: number,
    previous: number,
    sparkline: number[],
    tone: BiKpi['tone'],
    metricId?: string,
  ): BiKpi & { kind: 'decimal' | 'integer' } => ({
    id,
    label,
    shortLabel,
    category,
    unit,
    kind,
    current: kind === 'integer' ? Math.round(current) : round2(current),
    previous: kind === 'integer' ? Math.round(previous) : round2(previous),
    delta:
      kind === 'integer'
        ? Math.round(current - previous)
        : round2(current - previous),
    deltaPct: formatDeltaPct(current, previous),
    sparkline,
    tone,
    metricId,
  });

  const curEtabTotal = round2(
    currentDppa.totals.etabPpInspecteT +
      currentDppa.totals.etabPdpInspecteT +
      currentDppa.totals.aquacultureInspecteT,
  );
  const prevEtabTotal = round2(
    previousDppa.totals.etabPpInspecteT +
      previousDppa.totals.etabPdpInspecteT +
      previousDppa.totals.aquacultureInspecteT,
  );

  const kpis = [
    makeKpi(
      'local_inspecte',
      'Quantités inspectées (Quais, halles, MG & R.C.)',
      'Marché local & halles',
      'Section I & II',
      'T',
      'decimal',
      round2(
        currentDppa.totals.localInspecteT + currentDppa.totals.restaurationQteT,
      ),
      round2(
        previousDppa.totals.localInspecteT +
          previousDppa.totals.restaurationQteT,
      ),
      volumesTrend.map((v) => v.localInspecteT),
      'blue',
      'I_total_inspecte',
    ),
    makeKpi(
      'local_saisies',
      'Quantités saisies (Quais, halles & points de vente)',
      'Saisies PP',
      'Section I & II',
      'T',
      'decimal',
      round2(
        currentDppa.totals.localSaisiesT +
          currentDppa.totals.restaurationSaisiesT,
      ),
      round2(
        previousDppa.totals.localSaisiesT +
          previousDppa.totals.restaurationSaisiesT,
      ),
      volumesTrend.map((v) => v.localSaisiesT),
      'rose',
      'I_total_saisie',
    ),
    makeKpi(
      'etab_inspectes',
      'Établissements PP, PDP & Aquaculture inspectés',
      'Établissements PP/PDP',
      'Section IV & IV bis',
      'T',
      'decimal',
      curEtabTotal,
      prevEtabTotal,
      volumesTrend.map((v) => v.localInspecteT),
      'teal',
      'IVA_pp_insp',
    ),
    makeKpi(
      'import_admis',
      'Importations admises (PP, PDP & Aquaculture)',
      'Importations admises',
      'Section V',
      'T',
      'decimal',
      currentDppa.totals.importAdmisT,
      previousDppa.totals.importAdmisT,
      volumesTrend.map((v) => v.importT),
      'navy',
      'V_pp_total_imp_admis',
    ),
    makeKpi(
      'export_controle',
      'Exportations contrôlées (PP, PDP & Aquaculture)',
      'Exportations',
      'Section V & VI',
      'T',
      'decimal',
      currentDppa.totals.exportControleT,
      previousDppa.totals.exportControleT,
      volumesTrend.map((v) => v.exportT),
      'emerald',
      'VI_total_t_exporte',
    ),
    makeKpi(
      'inspections_partielles',
      'Inspections partielles des établissements & flottilles',
      'Suivi établissements',
      'Section VII',
      'visites',
      'integer',
      currentDppa.totals.inspectionsPartiellesTotal,
      previousDppa.totals.inspectionsPartiellesTotal,
      volumesTrend.map((v) => v.inspectionsPartielles),
      'blue',
      'VII_total',
    ),
    makeKpi(
      'certificats_total',
      'Total certificats sanitaires (CSO, LP, CSE, CSI)',
      'Certification auto',
      'Section IX',
      'certif.',
      'integer',
      currentDppa.totals.certificatsTotal,
      previousDppa.totals.certificatsTotal,
      volumesTrend.map((v) => v.certificats),
      'teal',
      'IX_total_general',
    ),
    makeKpi(
      'prelevements_total',
      'Prélèvements officiels (Microbiologie + Chimie)',
      'Prélèvements labo',
      'Section VIII',
      'éch.',
      'integer',
      currentDppa.totals.prelevementsTotal,
      previousDppa.totals.prelevementsTotal,
      volumesTrend.map((v) => v.prelevements),
      'amber',
      'VIII_tot_microbio',
    ),
  ];

  const uniqueActiveRegions = [
    ...new Map(activeServices.map((s) => [s.region.id, s.region])).values(),
  ];
  const topEntitiesKind: DppaBiSynthesis['topEntitiesKind'] =
    uniqueActiveRegions.length > 1
      ? 'region'
      : activeServices.length > 1
        ? 'service'
        : 'none';

  const topEntities: DppaBiEntityRank[] = [];
  if (topEntitiesKind === 'region') {
    for (const region of sortRegionsOfficial(uniqueActiveRegions)) {
      const regServices = activeServices.filter(
        (s) => s.region.id === region.id,
      );
      const regIds = new Set(regServices.map((s) => s.id));
      const regReports = currentScopedReports.filter((r) =>
        regIds.has(r.serviceId),
      );
      const syn = aggregateDppaSynthesisFromReports(regReports);
      const expected = regServices.length * (filters.mode === 'year' ? 12 : 1);
      const validated = regReports.length;
      topEntities.push({
        id: region.id,
        name: region.name,
        regionName: region.name,
        validated,
        expected,
        coverageRate: expected
          ? Math.round((validated / expected) * 1000) / 10
          : 0,
        localInspecteT: round2(
          syn.totals.localInspecteT + syn.totals.restaurationQteT,
        ),
        saisiesT: round2(
          syn.totals.localSaisiesT + syn.totals.restaurationSaisiesT,
        ),
        sorties: syn.totals.restaurationSorties,
        inspectionsPartielles: syn.totals.inspectionsPartiellesTotal,
        importExportT: round2(
          syn.totals.importAdmisT + syn.totals.exportControleT,
        ),
        certificats: syn.totals.certificatsTotal,
      });
    }
  } else if (topEntitiesKind === 'service') {
    for (const svc of activeServices) {
      const svcReports = currentScopedReports.filter(
        (r) => r.serviceId === svc.id,
      );
      const syn = aggregateDppaSynthesisFromReports(svcReports);
      const expected = filters.mode === 'year' ? 12 : 1;
      const validated = svcReports.length;
      topEntities.push({
        id: svc.id,
        name: svc.name,
        regionName: svc.region.name,
        validated,
        expected,
        coverageRate: expected
          ? Math.round((validated / expected) * 1000) / 10
          : 0,
        localInspecteT: round2(
          syn.totals.localInspecteT + syn.totals.restaurationQteT,
        ),
        saisiesT: round2(
          syn.totals.localSaisiesT + syn.totals.restaurationSaisiesT,
        ),
        sorties: syn.totals.restaurationSorties,
        inspectionsPartielles: syn.totals.inspectionsPartiellesTotal,
        importExportT: round2(
          syn.totals.importAdmisT + syn.totals.exportControleT,
        ),
        certificats: syn.totals.certificatsTotal,
      });
    }
  }
  topEntities.sort(
    (a, b) =>
      b.localInspecteT +
        b.importExportT +
        b.inspectionsPartielles * 5 -
        (a.localInspecteT + a.importExportT + a.inspectionsPartielles * 5) ||
      b.validated - a.validated ||
      a.name.localeCompare(b.name, 'fr'),
  );

  const scopeLabel =
    filters.group === 'all'
      ? globalScopeLabel
      : groups.length === 1
        ? filters.group === 'region'
          ? `Direction régionale · ${groups[0].name}`
          : groups[0].name
        : filters.group === 'region'
          ? `Comparaison · ${groups.length} Directions régionales`
          : `Comparaison · ${groups.length} Services vétérinaires`;

  const scopeType: DppaBiSynthesis['scopeType'] =
    filters.group !== 'all' && groups.length > 1
      ? 'comparison'
      : activeServices.length === 1
        ? 'service'
        : uniqueActiveRegions.length === 1
          ? 'region'
          : 'national';

  const expectedCount =
    activeServices.length * (filters.mode === 'year' ? 12 : 1);
  const validatedCount = currentScopedReports.length;
  const coverageRate = expectedCount
    ? Math.round((validatedCount / expectedCount) * 1000) / 10
    : 0;

  const bi: DppaBiSynthesis = {
    scopeLabel,
    scopeType,
    serviceCount: activeServices.length,
    regionCount: uniqueActiveRegions.length,
    validatedCount,
    expectedCount,
    coverageRate,
    kpis,
    volumesTrend,
    destinationsSummary: currentDppa.destinations,
    establishmentsSummary: currentDppa.establishments,
    topEntities,
    topEntitiesKind,
    dppa: {
      current: currentDppa,
      previous: previousDppa,
    },
  };

  const populated = indicators.filter(([id]) =>
    results.some(
      (result) =>
        result.current.values[id] != null ||
        result.previous.values[id] != null ||
        result.trend.some((point) => point.values[id] != null),
    ),
  );
  const choices = [...populated].sort(([a], [b]) => {
    const score = (id: string) =>
      Number(results.some((r) => r.current.values[id] != null)) * 2 +
      Number(dppaCalculated.has(id));
    return score(b) - score(a);
  });
  const populatedIds = new Set(populated.map(([id]) => id));
  const metric = choices.some(([id]) => id === filters.metric)
    ? filters.metric
    : (choices[0]?.[0] ?? 'I_total_inspecte');
  const requestedList = (
    filters.metrics ?? (filters.metric ? [filters.metric] : [])
  ).filter((id) => populatedIds.has(id));
  const selectedMetrics = requestedList.length
    ? requestedList
    : metric
      ? [metric]
      : [];
  const period =
    filters.mode === 'year'
      ? String(filters.year)
      : `${months[filters.month - 1]} ${filters.year}`;

  const rubricSectionMap = new Map(
    DPPA_RUBRIC_DEFS.map((d) => [d.id as string, d.sectionCode]),
  );

  return {
    division: 'DPPA' as const,
    operational,
    filters,
    period,
    periods,
    metric,
    selectedMetrics,
    results,
    indicators: populated.map(([id, field]) => {
      const sectionCode = rubricSectionMap.get(field.rubric) ?? '';
      return {
        id,
        ...field,
        percent: false,
        integer: field.kind === 'integer',
        sectionCode,
        sectionTitle: DPPA_SECTION_TITLES[sectionCode] ?? '',
        rubricTitle: dppaRubricLabels[field.rubric] ?? '',
      };
    }),
    bi,
  };
}
