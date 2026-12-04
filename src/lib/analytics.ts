import { RUBRICS, SECTION_TITLES } from './canevas';
import {
  computeDpaIndicators,
  type DpaIndicatorsSummary,
} from './dpa-indicators';
import {
  calculate,
  calculatedCells,
  dynamicFields,
  numericCells,
  readNumber,
} from './forms';
import { sortRegionsOfficial } from './regional-progress';

export const months = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];
export const rubricLabels = Object.fromEntries(
  RUBRICS.map(([id, , , title]) => [id, title]),
);
export const metrics = new Map(
  [...numericCells].map(([id, field]) => [id, { ...field }] as const),
);
for (const [id, field] of calculatedCells)
  metrics.set(id, { ...field, percent: false, integer: true });
for (const [rubric, fields] of Object.entries(dynamicFields)) {
  fields.forEach((field, index) => {
    if (field.kind === 'number')
      metrics.set(`${rubric}:${index}`, {
        rubric,
        label: field.label,
        percent: false,
        integer: true,
      });
  });
}
export const format = (value: number | null | undefined, percent = false) =>
  value == null
    ? '—'
    : Math.round(value).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) +
      (percent ? ' %' : '');

export const formatDeltaPct = (
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null => {
  if (current == null || previous == null || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
};

export const formatVariationLabel = (
  current: number | null | undefined,
  previous: number | null | undefined,
  deltaPct?: number | null,
): string => {
  if (current == null || previous == null) return '—';
  if (previous === 0) return current > 0 ? 'Nouveau' : current < 0 ? 'Baisse' : '0 %';
  const pct = deltaPct !== undefined ? deltaPct : formatDeltaPct(current, previous);
  if (pct == null) return '—';
  if (pct > 999) return '> +999 %';
  if (pct < -999) return '< -999 %';
  return `${pct > 0 ? '+' : ''}${pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
};

export type Filters = {
  year: number;
  month: number;
  mode: 'month' | 'year';
  trend: 'months' | 'years';
  span: number;
  compareMonths?: number[];
  compareYears?: number[];
  compareYearScope?: 'full' | 'month';
  compareMode?: 'period' | 'range' | 'months' | 'year' | 'interannual';
  group: 'all' | 'region' | 'service';
  ids: string[];
  rubrics: string[];
  metric: string;
  metrics?: string[];
  layout?: 'combined' | 'separate';
};
export type Entity = { id: string; name: string };
export type Service = Entity & { region: Entity };
export type Validated = {
  serviceId: string;
  year: number;
  month: number;
  data: unknown;
  divisionCode?: string;
};
type WorkflowReport = Omit<Validated, 'data'> & { status: string };
const transmittedStatuses = new Set(['SOUMIS', 'REVOQUE', 'CORRIGE', 'VALIDE']);
type Bucket = { count: number; values: Record<string, number | null> };

export type BiKpi = {
  id: string;
  label: string;
  shortLabel: string;
  category: string;
  unit: string;
  current: number;
  previous: number;
  delta: number;
  deltaPct: number | null;
  sparkline: number[];
  tone: 'navy' | 'teal' | 'blue' | 'amber' | 'rose' | 'emerald';
  metricId?: string;
};

export type BiVolumePoint = {
  label: string;
  year: number;
  month: number;
  localControleT: number;
  localSaisiesT: number;
  importT: number;
  exportT: number;
  sorties: number;
  inspections: number;
  agrements: number;
  pcps: number;
  transmitted: number;
};

export type BiEstablishmentSector = {
  sector: string;
  evaluations: number;
  inspections: number;
  agrements: number;
  suspensions: number;
  retraits: number;
  retablissements: number;
  totalActions: number;
};

export type BiEntityRank = {
  id: string;
  name: string;
  regionName: string;
  validated: number;
  expected: number;
  coverageRate: number;
  controleT: number;
  saisiesT: number;
  sorties: number;
  inspections: number;
  importExportT: number;
  pcps: number;
};

export type BiSynthesis = {
  scopeLabel: string;
  scopeType: 'service' | 'region' | 'national' | 'comparison';
  serviceCount: number;
  regionCount: number;
  validatedCount: number;
  expectedCount: number;
  coverageRate: number;
  kpis: BiKpi[];
  volumesTrend: BiVolumePoint[];
  establishmentSectors: BiEstablishmentSector[];
  decisions: {
    agrements: number;
    evaluationsAgrement: number;
    evaluationsSuivi: number;
    suspensions: number;
    retraits: number;
    retablissements: number;
  };
  pv: {
    constatation: number;
    consignation: number;
    saisie: number;
    destruction: number;
    prelevement: number;
    miseEnDemeure: number;
    total: number;
  };
  topEntities: BiEntityRank[];
  topEntitiesKind: 'region' | 'service' | 'none';
  dpa: {
    current: DpaIndicatorsSummary;
    previous: DpaIndicatorsSummary;
  };
};

export type Analysis = ReturnType<typeof analyze>;

export function resolveGlobalScopeLabel(services: Service[]): string {
  if (services.length === 0) return 'Périmètre sélectionné';
  if (services.length === 1) return services[0].name;
  const uniqueRegions = [
    ...new Map(services.map((s) => [s.region.id, s.region.name])).values(),
  ];
  if (uniqueRegions.length === 1) {
    return `Direction régionale · ${uniqueRegions[0]}`;
  }
  return `Périmètre national (${uniqueRegions.length} DR · ${services.length} SV)`;
}

export function parseTemporalFilters(params: URLSearchParams) {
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
    !Number.isInteger(span) ||
    span < 1 ||
    span > 15
  )
    throw Error('Période invalide');

  const rawCompareMonths = params
    .getAll('compareMonth')
    .map((m) => m.trim())
    .filter(Boolean);
  const compareMonthsParsed = rawCompareMonths.map((m) => Number(m));
  if (
    compareMonthsParsed.some(
      (m) => !Number.isInteger(m) || m < 1 || m > 12,
    )
  ) {
    throw Error('Mois de comparaison invalide');
  }
  const compareMonths = compareMonthsParsed.length
    ? [...new Set(compareMonthsParsed)].sort((a, b) => a - b)
    : undefined;

  const rawCompareYears = params
    .getAll('compareYear')
    .map((y) => y.trim())
    .filter(Boolean);
  const compareYearsParsed = rawCompareYears.map((y) => Number(y));
  if (
    compareYearsParsed.some(
      (y) => !Number.isInteger(y) || y < 1900 || y > 9999,
    )
  ) {
    throw Error('Année de comparaison invalide');
  }
  const compareYears = compareYearsParsed.length
    ? [...new Set(compareYearsParsed)].sort((a, b) => a - b)
    : undefined;

  const compareYearScope: 'full' | 'month' | undefined =
    params.get('compareYearScope') === 'month' ? 'month' : undefined;

  return {
    year,
    month,
    span,
    compareMonths,
    compareYears,
    compareYearScope,
    mode: (params.get('mode') === 'year' ? 'year' : 'month') as 'month' | 'year',
    trend: (params.get('trend') === 'years' ? 'years' : 'months') as
      | 'months'
      | 'years',
  };
}

export function resolveAnalysisPeriods(filters: Filters) {
  if (filters.trend === 'months') {
    const selectedMonths =
      filters.compareMonths && filters.compareMonths.length > 0
        ? [...new Set(filters.compareMonths)]
            .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
            .sort((a, b) => a - b)
        : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const effectiveMonths = selectedMonths.length
      ? selectedMonths
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    return effectiveMonths.map((m) => ({
      label: months[m - 1],
      year: filters.year,
      month: m,
    }));
  }

  const selectedYears =
    filters.compareYears && filters.compareYears.length > 0
      ? [...new Set(filters.compareYears)]
          .filter((y) => Number.isInteger(y) && y >= 1900 && y <= 9999)
          .sort((a, b) => a - b)
      : Array.from(
          { length: filters.span },
          (_, index) => filters.year - filters.span + 1 + index,
        ).filter((year) => year >= 1900);
  const yearMonth =
    filters.compareYearScope === 'month' ? filters.month : 0;

  return selectedYears.map((year) => ({
    label:
      yearMonth > 0
        ? `${months[yearMonth - 1].slice(0, 3)} ${year}`
        : String(year),
    year,
    month: yearMonth,
  }));
}

export function formatHorizonLabel(
  filters: Filters,
  periods?: { label: string; year: number; month: number }[],
): string {
  if (filters.trend === 'years') {
    const yrs =
      filters.compareYears && filters.compareYears.length > 0
        ? [...new Set(filters.compareYears)].sort((a, b) => a - b)
        : periods?.map((p) => p.year);
    const scopeSuffix =
      filters.compareYearScope === 'month'
        ? ` · ${months[filters.month - 1]}`
        : '';
    if (yrs && yrs.length > 0) {
      return yrs.length === 1
        ? `Année ${yrs[0]}${scopeSuffix}`
        : `Années ${yrs.join(', ')}${scopeSuffix}`;
    }
    return `${filters.span} dernières années${scopeSuffix}`;
  }
  const ms =
    filters.compareMonths && filters.compareMonths.length > 0
      ? [...new Set(filters.compareMonths)].sort((a, b) => a - b)
      : null;
  if (ms && ms.length > 0 && ms.length < 12) {
    const isContiguous =
      ms.length >= 2 && ms.every((m, idx) => idx === 0 || m === ms[idx - 1] + 1);
    if (isContiguous) {
      return `${months[ms[0] - 1]} – ${months[ms[ms.length - 1] - 1]} ${filters.year}`;
    }
    return `${ms.map((m) => months[m - 1].slice(0, 3)).join(', ')} ${filters.year}`;
  }
  return `Année ${filters.year} (12 mois)`;
}

export function parseFilters(params: URLSearchParams): Filters {
  const temporal = parseTemporalFilters(params);
  const rubrics = [...new Set(params.getAll('rubric'))];
  if (rubrics.some((id) => !Object.hasOwn(rubricLabels, id)))
    throw Error('Rubrique invalide');
  const group = params.get('group') ?? 'all';
  if (group !== 'all' && group !== 'region' && group !== 'service')
    throw Error('Comparaison invalide');
  const requestedMetrics = [
    ...new Set(params.getAll('metric').map((m) => m.trim()).filter(Boolean)),
  ];
  if (requestedMetrics.some((id) => !metrics.has(id)))
    throw Error('Indicateur invalide');
  const metric = requestedMetrics[0] ?? '';
  const layout: 'combined' | 'separate' =
    params.get('layout') === 'separate' ? 'separate' : 'combined';
  return {
    ...temporal,
    group,
    rubrics,
    metric,
    metrics: requestedMetrics,
    layout,
    ids: [...new Set(params.getAll('id'))],
  };
}

function summarize(reports: Validated[], selected: string[]): Bucket {
  const sums: Record<string, number> = {};
  const observations: Record<string, number> = {};
  for (const report of reports) {
    if (!report.data || typeof report.data !== 'object') continue;
    const data = report.data as Record<string, unknown>;
    for (const [id, raw] of Object.entries(data)) {
      if (id === '__tables' || !numericCells.has(id)) continue;
      const value = readNumber(raw);
      if (value === undefined) continue;
      sums[id] = (sums[id] ?? 0) + value;
      observations[id] = (observations[id] ?? 0) + 1;
    }
    const tables = data.__tables;
    if (Array.isArray(tables)) {
      for (const row of tables) {
        if (!row || !Array.isArray(row.values)) continue;
        const fields = dynamicFields[row.rubric];
        if (!fields) continue;
        for (let index = 0; index < fields.length; index++) {
          if (fields[index].kind !== 'number') continue;
          const value = readNumber(row.values[index]);
          if (value === undefined) continue;
          const key = `${row.rubric}:${index}`;
          sums[key] = (sums[key] ?? 0) + value;
          observations[key] = (observations[key] ?? 0) + 1;
        }
      }
    }
  }
  const values: Bucket['values'] = {};
  for (const id of selected) {
    const metric = metrics.get(id)!;
    const value =
      metric.percent && observations[id] !== 1
        ? undefined
        : calculate(id, sums);
    values[id] = value === undefined ? null : Math.round(value);
  }
  return { count: reports.length, values };
}

function aggregateDpaFromReports(reports: Validated[]): DpaIndicatorsSummary {
  const sums: Record<string, number> = {};
  const details: { rubric?: string; values?: unknown[] }[] = [];
  for (const report of reports) {
    if (!report.data || typeof report.data !== 'object') continue;
    const data = report.data as Record<string, unknown>;
    for (const [id, raw] of Object.entries(data)) {
      if (id === '__tables' || !numericCells.has(id)) continue;
      const n = readNumber(raw);
      if (n !== undefined) sums[id] = (sums[id] ?? 0) + n;
    }
    const tables = data.__tables;
    if (Array.isArray(tables)) {
      for (const row of tables) {
        if (row && typeof row === 'object') {
          details.push(row as { rubric?: string; values?: unknown[] });
        }
      }
    }
  }
  return computeDpaIndicators(sums, details);
}

function dpaMetricValue(
  dpa: DpaIndicatorsSummary,
  section: string,
  label: string,
): number {
  return (
    dpa.indicators.find(
      (row) => row.section === section && row.label === label,
    )?.value ?? 0
  );
}

function dpaExtractHeadline(dpa: DpaIndicatorsSummary) {
  const mlControle = dpaMetricValue(
    dpa,
    'Marché local — Établissements',
    'Total des quantités contrôlées PAOA (t)',
  );
  const pvControle = dpaMetricValue(
    dpa,
    'Marché local — Points de vente',
    'Quantités contrôlées des PAOA (t)',
  );
  const mlSaisies = dpaMetricValue(
    dpa,
    'Marché local — Établissements',
    'Total des quantités saisies PAOA (t)',
  );
  const pvSaisies = dpaMetricValue(
    dpa,
    'Marché local — Points de vente',
    'Quantités saisies (t)',
  );
  const sorties = dpaMetricValue(
    dpa,
    'Marché local — Établissements',
    'Nombre total de sorties de contrôle',
  );
  const totalEst = dpa.establishments.find((row) => row.isTotal);
  const evaluations = totalEst?.evaluations ?? 0;
  const inspections = totalEst?.inspections ?? 0;
  const agrements = totalEst?.agrements ?? 0;
  const suspensions = totalEst?.suspensions ?? 0;
  const retraits = totalEst?.retraits ?? 0;
  const retablissements = totalEst?.retablissements ?? 0;
  const importT = dpaMetricValue(
    dpa,
    'Contrôles à l’importation',
    'Total des importations PAOA (t)',
  );
  const exportT = dpaMetricValue(
    dpa,
    'Contrôles à l’exportation',
    'Total des exportations PAOA (t)',
  );
  const pcps = dpaMetricValue(
    dpa,
    'Plans de contrôle et de surveillance des PAOA et ALA',
    'Total PCPS (PAOA et ALA)',
  );
  return {
    localControleT: mlControle + pvControle,
    localSaisiesT: mlSaisies + pvSaisies,
    sorties,
    evaluations,
    inspections,
    controlsEtab: evaluations + inspections,
    agrements,
    suspensions,
    retraits,
    retablissements,
    evaluationsAgrement: totalEst?.evaluationsAgrement ?? 0,
    evaluationsSuivi: totalEst?.evaluationsSuivi ?? 0,
    importT,
    exportT,
    pcps,
  };
}

function buildEstablishmentSectors(
  dpa: DpaIndicatorsSummary,
): BiEstablishmentSector[] {
  const sectors: BiEstablishmentSector[] = [];
  let current: BiEstablishmentSector | null = null;
  let others: BiEstablishmentSector | null = null;

  for (const row of dpa.establishments) {
    if (row.isTotal) continue;
    if (row.isHeading) {
      current = {
        sector: row.label,
        evaluations: 0,
        inspections: 0,
        agrements: 0,
        suspensions: 0,
        retraits: 0,
        retablissements: 0,
        totalActions: 0,
      };
      sectors.push(current);
      continue;
    }
    if (row.isTopLevel) {
      if (!others) {
        others = {
          sector: 'Miel, aliments animaux & sous-produits',
          evaluations: 0,
          inspections: 0,
          agrements: 0,
          suspensions: 0,
          retraits: 0,
          retablissements: 0,
          totalActions: 0,
        };
        sectors.push(others);
      }
      others.evaluations += row.evaluations;
      others.inspections += row.inspections;
      others.agrements += row.agrements;
      others.suspensions += row.suspensions;
      others.retraits += row.retraits;
      others.retablissements += row.retablissements;
      others.totalActions += row.evaluations + row.inspections + row.agrements;
      continue;
    }
    if (current) {
      current.evaluations += row.evaluations;
      current.inspections += row.inspections;
      current.agrements += row.agrements;
      current.suspensions += row.suspensions;
      current.retraits += row.retraits;
      current.retablissements += row.retablissements;
      current.totalActions += row.evaluations + row.inspections + row.agrements;
    }
  }
  return sectors;
}

export function analyze(
  filters: Filters,
  services: Service[],
  reports: Validated[],
  workflow: WorkflowReport[] = reports.map((report) => ({
    ...report,
    status: 'VALIDE',
  })),
) {
  const dpaReports = reports.filter(
    (report) => !report.divisionCode || report.divisionCode === 'DPA',
  );
  const dpaWorkflow = workflow.filter(
    (report) => !report.divisionCode || report.divisionCode === 'DPA',
  );
  const serviceMap = new Map(services.map((service) => [service.id, service]));
  const globalScopeLabel = resolveGlobalScopeLabel(services);
  const catalog =
    filters.group === 'region'
      ? [
          ...new Map(
            services.map((service) => [service.region.id, service.region]),
          ).values(),
        ]
      : services.map((service) => ({
          id: service.id,
          name: service.name + ' · ' + service.region.name,
        }));
  const groups: Entity[] =
    filters.group === 'all'
      ? [{ id: 'all', name: globalScopeLabel }]
      : catalog
          .filter((entity) => filters.ids.includes(entity.id))
          .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const periods = resolveAnalysisPeriods(filters);
  const indicators = [...metrics].filter(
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
    const scoped = dpaReports.filter((report) => {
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
      current: summarize(current, keys),
      previous: summarize(previous, keys),
      trend: periods.map((period) =>
        summarize(periodReports(scoped, period.year, period.month), keys),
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
  const scopedReportsAll = dpaReports.filter((report) =>
    activeServiceIds.has(report.serviceId),
  );

  const scopedWorkflow = dpaWorkflow.filter((report) =>
    activeServiceIds.has(report.serviceId),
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
    const region = regional.get(serviceMap.get(report.serviceId)!.region.id);
    if (region && transmittedStatuses.has(report.status))
      region.transmitted += 1;
  }
  const operational = {
    regions: sortRegionsOfficial([...regional.values()]),
    expected: [...regional.values()].reduce(
      (sum, region) => sum + region.expected,
      0,
    ),
    validated: workflowNow.filter((report) => report.status === 'VALIDE')
      .length,
    pending: workflowNow.filter((report) => report.status === 'SOUMIS').length,
    correction: workflowNow.filter(
      (report) => report.status === 'REVOQUE' || report.status === 'CORRIGE',
    ).length,
    transmitted: workflowNow.filter((report) =>
      transmittedStatuses.has(report.status),
    ).length,
    toReview: workflowNow
      .filter((report) =>
        ['SOUMIS', 'REVOQUE', 'CORRIGE'].includes(report.status),
      )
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

  // --- Executive BI Synthesis (Power BI data model) ---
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

  const currentDpa = aggregateDpaFromReports(currentScopedReports);
  const previousDpa = aggregateDpaFromReports(previousScopedReports);
  const curHead = dpaExtractHeadline(currentDpa);
  const prevHead = dpaExtractHeadline(previousDpa);

  const volumesTrend: BiVolumePoint[] = periods.map((p) => {
    const pReports = periodReports(scopedReportsAll, p.year, p.month);
    const pDpa = aggregateDpaFromReports(pReports);
    const pHead = dpaExtractHeadline(pDpa);
    const pTransmitted = periodReports(scopedWorkflow, p.year, p.month).filter(
      (r) => transmittedStatuses.has(r.status),
    ).length;
    return {
      label: p.label,
      year: p.year,
      month: p.month,
      localControleT: pHead.localControleT,
      localSaisiesT: pHead.localSaisiesT,
      importT: pHead.importT,
      exportT: pHead.exportT,
      sorties: pHead.sorties,
      inspections: pHead.controlsEtab,
      agrements: pHead.agrements,
      pcps: pHead.pcps,
      transmitted: pTransmitted,
    };
  });

  const makeKpi = (
    id: string,
    label: string,
    shortLabel: string,
    category: string,
    unit: string,
    current: number,
    previous: number,
    sparkline: number[],
    tone: BiKpi['tone'],
    metricId?: string,
  ): BiKpi => ({
    id,
    label,
    shortLabel,
    category,
    unit,
    current,
    previous,
    delta: Math.round(current - previous),
    deltaPct: formatDeltaPct(current, previous),
    sparkline,
    tone,
    metricId,
  });

  const kpis: BiKpi[] = [
    makeKpi(
      'local_controle',
      'Quantités contrôlées PAOA (Marché local)',
      'Contrôles PAOA',
      'Marché local',
      't',
      curHead.localControleT,
      prevHead.localControleT,
      volumesTrend.map((v) => v.localControleT),
      'navy',
      'H10',
    ),
    makeKpi(
      'local_saisies',
      'Quantités saisies PAOA (Marché local)',
      'Saisies PAOA',
      'Marché local',
      't',
      curHead.localSaisiesT,
      prevHead.localSaisiesT,
      volumesTrend.map((v) => v.localSaisiesT),
      'rose',
      'H12',
    ),
    makeKpi(
      'sorties',
      'Sorties de contrôle (SV & Commissions)',
      'Sorties contrôle',
      'Inspection terrain',
      'sorties',
      curHead.sorties,
      prevHead.sorties,
      volumesTrend.map((v) => v.sorties),
      'teal',
      'B46',
    ),
    makeKpi(
      'etab_inspections',
      'Évaluations & Inspections (II.A)',
      'Éval. & Inspections',
      'Établissements',
      'actes',
      curHead.controlsEtab,
      prevHead.controlsEtab,
      volumesTrend.map((v) => v.inspections),
      'blue',
      'B153',
    ),
    makeKpi(
      'agrements',
      'Agréments sanitaires délivrés (II.B)',
      'Agréments II.B',
      'Décisions sanitaires',
      'agréments',
      curHead.agrements,
      prevHead.agrements,
      volumesTrend.map((v) => v.agrements),
      'emerald',
      'B356',
    ),
    makeKpi(
      'import_t',
      'Importations contrôlées (PAOA & ALA)',
      'Importations',
      'Contrôle frontières',
      't',
      curHead.importT,
      prevHead.importT,
      volumesTrend.map((v) => v.importT),
      'blue',
      'C189',
    ),
    makeKpi(
      'export_t',
      'Exportations certifiées (PAOA & ALA)',
      'Exportations',
      'Contrôle frontières',
      't',
      curHead.exportT,
      prevHead.exportT,
      volumesTrend.map((v) => v.exportT),
      'teal',
      'C237',
    ),
    makeKpi(
      'pcps',
      'Plans de contrôle & surveillance (PCPS)',
      'Analyses PCPS',
      'Laboratoires',
      'prélèvements',
      curHead.pcps,
      prevHead.pcps,
      volumesTrend.map((v) => v.pcps),
      'amber',
      'C293',
    ),
  ];

  const pvSum = (label: string) =>
    dpaMetricValue(currentDpa, 'Marché local — Établissements', label) +
    dpaMetricValue(currentDpa, 'Marché local — Points de vente', label);
  const pv = {
    constatation: pvSum('PV de constatation d’infraction'),
    consignation: pvSum('PV de consignation'),
    saisie: pvSum('PV de saisie'),
    destruction: pvSum('PV de destruction'),
    prelevement: pvSum(
      'PV de prélèvement d’échantillons pour investigation analytique',
    ),
    miseEnDemeure: pvSum('PV de mise en demeure'),
    total: 0,
  };
  pv.total =
    pv.constatation +
    pv.consignation +
    pv.saisie +
    pv.destruction +
    pv.prelevement +
    pv.miseEnDemeure;

  // Automatic comparative ranking by Region (multi-region) or Service (within 1 region)
  const uniqueActiveRegions = [
    ...new Map(activeServices.map((s) => [s.region.id, s.region])).values(),
  ];
  const topEntitiesKind: BiSynthesis['topEntitiesKind'] =
    uniqueActiveRegions.length > 1
      ? 'region'
      : activeServices.length > 1
        ? 'service'
        : 'none';

  const topEntities: BiEntityRank[] = [];
  if (topEntitiesKind === 'region') {
    for (const region of sortRegionsOfficial(uniqueActiveRegions)) {
      const regServices = activeServices.filter(
        (s) => s.region.id === region.id,
      );
      const regIds = new Set(regServices.map((s) => s.id));
      const regReports = currentScopedReports.filter((r) =>
        regIds.has(r.serviceId),
      );
      const regDpa = aggregateDpaFromReports(regReports);
      const h = dpaExtractHeadline(regDpa);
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
        controleT: h.localControleT,
        saisiesT: h.localSaisiesT,
        sorties: h.sorties,
        inspections: h.controlsEtab,
        importExportT: h.importT + h.exportT,
        pcps: h.pcps,
      });
    }
  } else if (topEntitiesKind === 'service') {
    for (const svc of activeServices) {
      const svcReports = currentScopedReports.filter(
        (r) => r.serviceId === svc.id,
      );
      const svcDpa = aggregateDpaFromReports(svcReports);
      const h = dpaExtractHeadline(svcDpa);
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
        controleT: h.localControleT,
        saisiesT: h.localSaisiesT,
        sorties: h.sorties,
        inspections: h.controlsEtab,
        importExportT: h.importT + h.exportT,
        pcps: h.pcps,
      });
    }
  }
  topEntities.sort(
    (a, b) =>
      b.controleT +
        b.importExportT +
        b.sorties * 10 +
        b.inspections * 10 -
        (a.controleT + a.importExportT + a.sorties * 10 + a.inspections * 10) ||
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

  const scopeType: BiSynthesis['scopeType'] =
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

  const bi: BiSynthesis = {
    scopeLabel,
    scopeType,
    serviceCount: activeServices.length,
    regionCount: uniqueActiveRegions.length,
    validatedCount,
    expectedCount,
    coverageRate,
    kpis,
    volumesTrend,
    establishmentSectors: buildEstablishmentSectors(currentDpa),
    decisions: {
      agrements: curHead.agrements,
      evaluationsAgrement: curHead.evaluationsAgrement,
      evaluationsSuivi: curHead.evaluationsSuivi,
      suspensions: curHead.suspensions,
      retraits: curHead.retraits,
      retablissements: curHead.retablissements,
    },
    pv,
    topEntities,
    topEntitiesKind,
    dpa: {
      current: currentDpa,
      previous: previousDpa,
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
      Number(results.some((result) => result.current.values[id] != null)) * 2 +
      Number(calculatedCells.has(id));
    return score(b) - score(a);
  });
  const populatedIds = new Set(populated.map(([id]) => id));
  const metric = choices.some(([id]) => id === filters.metric)
    ? filters.metric
    : (choices[0]?.[0] ?? '');
  const requestedList = (filters.metrics ?? (filters.metric ? [filters.metric] : []))
    .filter((id) => populatedIds.has(id));
  const selectedMetrics = requestedList.length
    ? requestedList
    : metric
      ? [metric]
      : [];
  const period =
    filters.mode === 'year'
      ? String(filters.year)
      : `${months[filters.month - 1]} ${filters.year}`;
  return {
    operational,
    filters,
    period,
    periods,
    metric,
    selectedMetrics,
    results,
    indicators: populated.map(([id, field]) => {
      const sectionCode = field.rubric.split('.')[0] ?? '';
      return {
        id,
        ...field,
        sectionCode,
        sectionTitle: SECTION_TITLES[sectionCode] ?? '',
        rubricTitle: rubricLabels[field.rubric] ?? '',
      };
    }),
    bi,
  };
}
