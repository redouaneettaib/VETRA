import { analyze, months, resolveGlobalScopeLabel } from './analytics';
import { DIVISIONS, type CentralDivisionCode } from './divisions';
import { analyzeDppa } from './dppa-analytics';
import { dppaReportCompletionPercent } from './dppa-forms';
import { reportCompletionPercent } from './forms';
import { sortRegionsOfficial } from './regional-progress';
import { formatReportStatus } from './status';

export type DcaServiceCatalogItem = {
  id: string;
  name: string;
  kind: string;
  divisionName?: string;
  region: { id: string; name: string };
  rights: { divisionCode?: string; rubricId: string; enabled: boolean }[];
};

export type DcaReportRow = {
  serviceId: string;
  year: number;
  month: number;
  status: string;
  revokedByRole?: string | null;
  data: unknown;
};

export type DcaDivisionFilter = 'ALL' | CentralDivisionCode;

export type DcaDivisionSummary = {
  divisionCode: CentralDivisionCode;
  name: string;
  shortLabel: string;
  expected: number;
  transmitted: number;
  validated: number;
  submitted: number;
  draft: number;
  revoked: number;
  corrected: number;
  missing: number;
  transmissionRate: number;
  validationRate: number;
};

export type DcaRegionComparison = {
  id: string;
  name: string;
  serviceCount: number;
  dpaExpected: number;
  dpaTransmitted: number;
  dpaValidated: number;
  dpaTransmissionRate: number;
  dpaValidationRate: number;
  dppaExpected: number;
  dppaTransmitted: number;
  dppaValidated: number;
  dppaTransmissionRate: number;
  dppaValidationRate: number;
  combinedExpected: number;
  combinedTransmitted: number;
  combinedValidated: number;
  combinedTransmissionRate: number;
  combinedValidationRate: number;
};

export type DcaServiceMatrixRow = {
  serviceId: string;
  serviceName: string;
  serviceKind: string;
  regionId: string;
  regionName: string;
  divisionName: string;
  dpaStatus: string;
  dpaRevokedByRole: string | null;
  dpaCompletion: number;
  dppaStatus: string;
  dppaRevokedByRole: string | null;
  dppaCompletion: number;
};

export type DcaMissingReportItem = {
  divisionCode: CentralDivisionCode;
  regionId: string;
  regionName: string;
  serviceId: string;
  serviceName: string;
  serviceKind: string;
  year: number;
  month: number;
  status: string;
  statusLabel: string;
};

export type DcaTrendPoint = {
  label: string;
  dpaTransmissionRate: number;
  dpaValidationRate: number;
  dppaTransmissionRate: number;
  dppaValidationRate: number;
  dpaTransmitted: number;
  dppaTransmitted: number;
};

export type DcaOverview = {
  filters: {
    division: DcaDivisionFilter;
    regionId: string;
    serviceId: string;
    status: string;
    year: number;
    month: number;
    mode: 'month' | 'year';
    trend: 'months' | 'years';
    span: number;
  };
  periodLabel: string;
  scopeLabel: string;
  totalServices: number;
  totalRegions: number;
  divisionSummaries: {
    dpa: DcaDivisionSummary;
    dppa: DcaDivisionSummary;
    global: {
      expected: number;
      transmitted: number;
      validated: number;
      missing: number;
      transmissionRate: number;
      validationRate: number;
    };
  };
  regions: DcaRegionComparison[];
  serviceMatrix: DcaServiceMatrixRow[];
  missingReports: DcaMissingReportItem[];
  trendSeries: DcaTrendPoint[];
  segregatedKpis: {
    dpa: {
      localControleT: number;
      localSaisiesT: number;
      sorties: number;
      etabControls: number;
      agrements: number;
      importT: number;
      exportT: number;
      pcps: number;
    };
    dppa: {
      localInspecteT: number;
      localSaisiesT: number;
      etabInspectesT: number;
      importAdmisT: number;
      exportControleT: number;
      inspectionsPartielles: number;
      certificatsTotal: number;
      prelevementsTotal: number;
    };
  };
};

const TRANSMITTED_STATUSES = new Set(['SOUMIS', 'REVOQUE', 'CORRIGE', 'VALIDE']);

function pct(num: number, den: number): number {
  return den > 0 ? Math.round((num / den) * 1000) / 10 : 0;
}

function summarizeDivision(
  divisionCode: CentralDivisionCode,
  expected: number,
  reports: DcaReportRow[],
): DcaDivisionSummary {
  const meta = DIVISIONS[divisionCode];
  const validated = reports.filter((r) => r.status === 'VALIDE').length;
  const submitted = reports.filter((r) => r.status === 'SOUMIS').length;
  const draft = reports.filter((r) => r.status === 'BROUILLON').length;
  const revoked = reports.filter((r) => r.status === 'REVOQUE').length;
  const corrected = reports.filter((r) => r.status === 'CORRIGE').length;
  const transmitted = reports.filter((r) =>
    TRANSMITTED_STATUSES.has(r.status),
  ).length;
  const missing = Math.max(0, expected - transmitted);

  return {
    divisionCode,
    name: meta.fullName,
    shortLabel: meta.shortLabel,
    expected,
    transmitted,
    validated,
    submitted,
    draft,
    revoked,
    corrected,
    missing,
    transmissionRate: pct(transmitted, expected),
    validationRate: pct(validated, expected),
  };
}

export function analyzeDcaOverview(input: {
  division?: DcaDivisionFilter;
  regionId?: string;
  serviceId?: string;
  status?: string;
  year: number;
  month: number;
  mode?: 'month' | 'year';
  trend?: 'months' | 'years';
  span?: number;
  services: DcaServiceCatalogItem[];
  dpaReports: DcaReportRow[];
  dppaReports: DcaReportRow[];
}): DcaOverview {
  const division: DcaDivisionFilter = input.division ?? 'ALL';
  const regionId = (input.regionId ?? '').trim();
  const serviceId = (input.serviceId ?? '').trim();
  const statusFilter = (input.status ?? 'ALL').trim().toUpperCase();
  const mode: 'month' | 'year' = input.mode === 'year' ? 'year' : 'month';
  const trend: 'months' | 'years' = input.trend === 'years' ? 'years' : 'months';
  const span = [3, 5, 10].includes(input.span ?? 5) ? (input.span ?? 5) : 5;

  const scopedServices = input.services.filter((svc) => {
    if (serviceId && svc.id !== serviceId) return false;
    if (regionId && regionId !== 'all' && svc.region.id !== regionId)
      return false;
    return true;
  });
  const scopedIds = new Set(scopedServices.map((s) => s.id));
  const multiplier = mode === 'year' ? 12 : 1;

  const periodMatch = (r: DcaReportRow, y: number, m: number) =>
    r.year === y && (!m || r.month === m) && scopedIds.has(r.serviceId);

  const targetMonth = mode === 'year' ? 0 : input.month;
  const dpaPeriodReports = input.dpaReports.filter((r) =>
    periodMatch(r, input.year, targetMonth),
  );
  const dppaPeriodReports = input.dppaReports.filter((r) =>
    periodMatch(r, input.year, targetMonth),
  );

  const expectedPerDiv = scopedServices.length * multiplier;
  const dpaSummary = summarizeDivision('DPA', expectedPerDiv, dpaPeriodReports);
  const dppaSummary = summarizeDivision(
    'DPPA',
    expectedPerDiv,
    dppaPeriodReports,
  );

  const activeDivs =
    division === 'DPA'
      ? [dpaSummary]
      : division === 'DPPA'
        ? [dppaSummary]
        : [dpaSummary, dppaSummary];

  const globalExpected = activeDivs.reduce((s, d) => s + d.expected, 0);
  const globalTransmitted = activeDivs.reduce((s, d) => s + d.transmitted, 0);
  const globalValidated = activeDivs.reduce((s, d) => s + d.validated, 0);

  // Regional comparison matrix
  const regionMap = new Map<string, { id: string; name: string }>();
  for (const svc of scopedServices) {
    regionMap.set(svc.region.id, svc.region);
  }
  const sortedRegions = sortRegionsOfficial([...regionMap.values()]);

  const regions: DcaRegionComparison[] = sortedRegions.map((reg) => {
    const regServices = scopedServices.filter((s) => s.region.id === reg.id);
    const regIds = new Set(regServices.map((s) => s.id));
    const exp = regServices.length * multiplier;
    const regDpa = dpaPeriodReports.filter((r) => regIds.has(r.serviceId));
    const regDppa = dppaPeriodReports.filter((r) => regIds.has(r.serviceId));

    const dpaTr = regDpa.filter((r) =>
      TRANSMITTED_STATUSES.has(r.status),
    ).length;
    const dpaVal = regDpa.filter((r) => r.status === 'VALIDE').length;
    const dppaTr = regDppa.filter((r) =>
      TRANSMITTED_STATUSES.has(r.status),
    ).length;
    const dppaVal = regDppa.filter((r) => r.status === 'VALIDE').length;

    const combinedExp =
      division === 'ALL' ? exp * 2 : exp;
    const combinedTr =
      division === 'DPA'
        ? dpaTr
        : division === 'DPPA'
          ? dppaTr
          : dpaTr + dppaTr;
    const combinedVal =
      division === 'DPA'
        ? dpaVal
        : division === 'DPPA'
          ? dppaVal
          : dpaVal + dppaVal;

    return {
      id: reg.id,
      name: reg.name,
      serviceCount: regServices.length,
      dpaExpected: exp,
      dpaTransmitted: dpaTr,
      dpaValidated: dpaVal,
      dpaTransmissionRate: pct(dpaTr, exp),
      dpaValidationRate: pct(dpaVal, exp),
      dppaExpected: exp,
      dppaTransmitted: dppaTr,
      dppaValidated: dppaVal,
      dppaTransmissionRate: pct(dppaTr, exp),
      dppaValidationRate: pct(dppaVal, exp),
      combinedExpected: combinedExp,
      combinedTransmitted: combinedTr,
      combinedValidated: combinedVal,
      combinedTransmissionRate: pct(combinedTr, combinedExp),
      combinedValidationRate: pct(combinedVal, combinedExp),
    };
  });

  // Service matrix (snapshot for selected month, or target month in year mode)
  const snapshotMonth = mode === 'year' ? input.month : input.month;
  const dpaSnap = new Map<string, DcaReportRow>();
  for (const r of input.dpaReports) {
    if (r.year === input.year && r.month === snapshotMonth && scopedIds.has(r.serviceId)) {
      dpaSnap.set(r.serviceId, r);
    }
  }
  const dppaSnap = new Map<string, DcaReportRow>();
  for (const r of input.dppaReports) {
    if (r.year === input.year && r.month === snapshotMonth && scopedIds.has(r.serviceId)) {
      dppaSnap.set(r.serviceId, r);
    }
  }

  const serviceMatrix: DcaServiceMatrixRow[] = [];
  const missingReports: DcaMissingReportItem[] = [];

  const sortedServices = [...scopedServices].sort(
    (a, b) =>
      a.region.name.localeCompare(b.region.name, 'fr') ||
      a.name.localeCompare(b.name, 'fr'),
  );

  for (const svc of sortedServices) {
    const dpaR = dpaSnap.get(svc.id);
    const dppaR = dppaSnap.get(svc.id);

    const dpaRights = svc.rights.filter(
      (r) => !r.divisionCode || r.divisionCode === 'DPA',
    );
    const dppaRights = svc.rights.filter((r) => r.divisionCode === 'DPPA');

    const dpaStatus = dpaR?.status ?? 'BROUILLON';
    const dppaStatus = dppaR?.status ?? 'BROUILLON';
    const dpaCompletion = dpaR
      ? reportCompletionPercent(dpaR, dpaRights, svc.kind)
      : 0;
    const dppaCompletion = dppaR
      ? dppaReportCompletionPercent(dppaR, dppaRights, svc.kind)
      : 0;

    const dpaDisplayStatus = dpaR ? dpaStatus : 'NON_INTRODUIT';
    const dppaDisplayStatus = dppaR ? dppaStatus : 'NON_INTRODUIT';

    const matchesStatusFilter = (st: string) => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'MISSING') {
        return st === 'NON_INTRODUIT' || st === 'BROUILLON';
      }
      return st === statusFilter;
    };

    if (
      (division === 'ALL' &&
        (matchesStatusFilter(dpaDisplayStatus) ||
          matchesStatusFilter(dppaDisplayStatus))) ||
      (division === 'DPA' && matchesStatusFilter(dpaDisplayStatus)) ||
      (division === 'DPPA' && matchesStatusFilter(dppaDisplayStatus))
    ) {
      serviceMatrix.push({
        serviceId: svc.id,
        serviceName: svc.name,
        serviceKind: svc.kind,
        regionId: svc.region.id,
        regionName: svc.region.name,
        divisionName: svc.divisionName ?? `Division vétérinaire — ${svc.region.name}`,
        dpaStatus: dpaDisplayStatus,
        dpaRevokedByRole: dpaR?.revokedByRole ?? null,
        dpaCompletion,
        dppaStatus: dppaDisplayStatus,
        dppaRevokedByRole: dppaR?.revokedByRole ?? null,
        dppaCompletion,
      });
    }

    if (
      (division === 'ALL' || division === 'DPA') &&
      (!dpaR || !TRANSMITTED_STATUSES.has(dpaR.status))
    ) {
      missingReports.push({
        divisionCode: 'DPA',
        regionId: svc.region.id,
        regionName: svc.region.name,
        serviceId: svc.id,
        serviceName: svc.name,
        serviceKind: svc.kind,
        year: input.year,
        month: snapshotMonth,
        status: dpaDisplayStatus,
        statusLabel: dpaR
          ? formatReportStatus(dpaR.status, dpaR.revokedByRole)
          : 'Non introduit',
      });
    }

    if (
      (division === 'ALL' || division === 'DPPA') &&
      (!dppaR || !TRANSMITTED_STATUSES.has(dppaR.status))
    ) {
      missingReports.push({
        divisionCode: 'DPPA',
        regionId: svc.region.id,
        regionName: svc.region.name,
        serviceId: svc.id,
        serviceName: svc.name,
        serviceKind: svc.kind,
        year: input.year,
        month: snapshotMonth,
        status: dppaDisplayStatus,
        statusLabel: dppaR
          ? formatReportStatus(dppaR.status, dppaR.revokedByRole)
          : 'Non introduit',
      });
    }
  }

  // Monthly or annual trend
  const periods =
    trend === 'months'
      ? months.map((label, idx) => ({
          label: label.slice(0, 3),
          year: input.year,
          month: idx + 1,
          mult: 1,
        }))
      : Array.from(
          { length: span },
          (_, idx) => input.year - span + 1 + idx,
        ).map((y) => ({
          label: String(y),
          year: y,
          month: 0,
          mult: 12,
        }));

  const trendSeries: DcaTrendPoint[] = periods.map((p) => {
    const exp = scopedServices.length * p.mult;
    const pDpa = input.dpaReports.filter((r) =>
      periodMatch(r, p.year, p.month),
    );
    const pDppa = input.dppaReports.filter((r) =>
      periodMatch(r, p.year, p.month),
    );
    const dpaTr = pDpa.filter((r) => TRANSMITTED_STATUSES.has(r.status)).length;
    const dpaVal = pDpa.filter((r) => r.status === 'VALIDE').length;
    const dppaTr = pDppa.filter((r) =>
      TRANSMITTED_STATUSES.has(r.status),
    ).length;
    const dppaVal = pDppa.filter((r) => r.status === 'VALIDE').length;
    return {
      label: p.label,
      dpaTransmissionRate: pct(dpaTr, exp),
      dpaValidationRate: pct(dpaVal, exp),
      dppaTransmissionRate: pct(dppaTr, exp),
      dppaValidationRate: pct(dppaVal, exp),
      dpaTransmitted: dpaTr,
      dppaTransmitted: dppaTr,
    };
  });

  // Segregated compatible KPIs — NEVER mix units across DPA and DPPA
  const dpaValidated = dpaPeriodReports.filter((r) => r.status === 'VALIDE');
  const dppaValidated = dppaPeriodReports.filter((r) => r.status === 'VALIDE');

  const dpaAnalysis = analyze(
    {
      year: input.year,
      month: input.month,
      mode,
      trend,
      span,
      group: 'all',
      ids: [],
      rubrics: [],
      metric: '',
    },
    scopedServices,
    dpaValidated,
    dpaPeriodReports,
  );
  const dppaAnalysis = analyzeDppa(
    {
      year: input.year,
      month: input.month,
      mode,
      trend,
      span,
      group: 'all',
      ids: [],
      rubrics: [],
      metric: '',
    },
    scopedServices,
    dppaValidated,
    dppaPeriodReports,
  );

  const dpaKpi = (id: string) =>
    dpaAnalysis.bi.kpis.find((k) => k.id === id)?.current ?? 0;
  const dppaTotals = dppaAnalysis.bi.dppa.current.totals;

  const periodLabel =
    mode === 'year'
      ? String(input.year)
      : `${months[input.month - 1]} ${input.year}`;

  return {
    filters: {
      division,
      regionId: regionId || 'all',
      serviceId: serviceId || 'all',
      status: statusFilter,
      year: input.year,
      month: input.month,
      mode,
      trend,
      span,
    },
    periodLabel,
    scopeLabel: resolveGlobalScopeLabel(scopedServices),
    totalServices: scopedServices.length,
    totalRegions: sortedRegions.length,
    divisionSummaries: {
      dpa: dpaSummary,
      dppa: dppaSummary,
      global: {
        expected: globalExpected,
        transmitted: globalTransmitted,
        validated: globalValidated,
        missing: Math.max(0, globalExpected - globalTransmitted),
        transmissionRate: pct(globalTransmitted, globalExpected),
        validationRate: pct(globalValidated, globalExpected),
      },
    },
    regions,
    serviceMatrix,
    missingReports,
    trendSeries,
    segregatedKpis: {
      dpa: {
        localControleT: dpaKpi('local_controle'),
        localSaisiesT: dpaKpi('local_saisies'),
        sorties: dpaKpi('sorties'),
        etabControls: dpaKpi('etab_inspections'),
        agrements: dpaKpi('agrements'),
        importT: dpaKpi('import_t'),
        exportT: dpaKpi('export_t'),
        pcps: dpaKpi('pcps'),
      },
      dppa: {
        localInspecteT: dppaTotals.localInspecteT,
        localSaisiesT: dppaTotals.localSaisiesT,
        etabInspectesT:
          Math.round(
            (dppaTotals.etabPpInspecteT +
              dppaTotals.etabPdpInspecteT +
              dppaTotals.aquacultureInspecteT) *
              100,
          ) / 100,
        importAdmisT: dppaTotals.importAdmisT,
        exportControleT: dppaTotals.exportControleT,
        inspectionsPartielles: dppaTotals.inspectionsPartiellesTotal,
        certificatsTotal: dppaTotals.certificatsTotal,
        prelevementsTotal: dppaTotals.prelevementsTotal,
      },
    },
  };
}
