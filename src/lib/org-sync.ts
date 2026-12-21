import type { Kind, PrismaClient } from '@prisma/client';
import provincesData from './provinces-maroc.json';
import {
  isCasablancaPrefectoralService,
  OFFICIAL_DCSP_SERVICES,
  OFFICIAL_VETERINARY_SERVICES,
  planDemoReport,
  REGION_NAMES,
  type PresentationServiceSeed,
} from './demo-presentation';
import { planDppaDemoReport } from './demo-dppa';
import { DPPA_RUBRIC_IDS } from './dppa-canevas';
import { defaultDppaRubricsForKind, effectiveDppaRubrics } from './dppa-forms';
import { defaultRubricsForKind, effectiveRubrics, rubricIds } from './forms';
import {
  matchServiceToProvince,
  provinceKey,
  regionKey,
} from './regional-progress';

type ProvinceEntry = { code: string; name: string };

const PROVINCES_BY_REGION_KEY = new Map<string, ProvinceEntry[]>(
  Object.values(
    provincesData as Record<
      string,
      { name: string; provinces: ProvinceEntry[] }
    >,
  ).map((region) => [regionKey(region.name), region.provinces]),
);

const OBSOLETE_PROVINCE_TOKENS = new Set([
  'rehamna',
  'inezgane ait melloul',
  'inezgane',
  'tarfaya',
]);

export type ExistingServiceSnapshot = {
  id: string;
  name: string;
  kind: Kind;
  divisionId: string;
  regionName: string;
  userCount: number;
  realReportCount: number;
  demoReportIds: string[];
  existingRubricIds: string[];
};

export type CatalogReconcilePlan = {
  renames: { id: string; name: string; kind: Kind }[];
  creates: { name: string; kind: Kind; divisionId: string }[];
  rightsToEnsure: { serviceId: string; kind: Kind; missingRubrics: string[] }[];
  obsoleteToDelete: { id: string; demoReportIds: string[] }[];
};

function isDemoData(data: unknown): boolean {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    (data as Record<string, unknown>).__demo === true
  );
}

function isDcspLike(service: { name: string; kind: Kind }): boolean {
  return service.kind === 'FRONTALIER' || /\bdcsp\b/i.test(service.name);
}

function isKnownObsoleteService(
  serviceName: string,
  regionProvinces: readonly ProvinceEntry[],
): boolean {
  const code = matchServiceToProvince(serviceName, regionProvinces);
  if (code) {
    const matchedProvince = regionProvinces.find((p) => p.code === code);
    if (matchedProvince && OBSOLETE_PROVINCE_TOKENS.has(provinceKey(matchedProvince.name))) {
      return true;
    }
  }
  const normalized = provinceKey(serviceName);
  for (const token of OBSOLETE_PROVINCE_TOKENS) {
    if (normalized.includes(token)) return true;
  }
  return false;
}

/**
 * Computes an idempotent, data-preserving reconciliation plan that upgrades an
 * existing database (e.g. legacy 43-service dataset) to the exact 76 official
 * ONSSA services (71 territorial SV + 5 DCSP frontier SV):
 * - Matches existing services by normalized name or canonical province code so
 *   existing reports, users, and rubric rights are preserved on rename.
 * - Creates every missing territorial SV and DCSP frontier SV with default rights.
 * - Removes known obsolete/duplicate rows (Rehamna, Inezgane-Aït Melloul, Tarfaya,
 *   or split Médiouna/Nouaceur duplicate) ONLY when they hold 0 users and 0 real
 *   (non-demo) reports.
 */
export function reconcileCatalogPlan(input: {
  divisionIdByRegionKey: Map<string, string>;
  existingServices: ExistingServiceSnapshot[];
}): CatalogReconcilePlan {
  const { divisionIdByRegionKey, existingServices } = input;
  const renames: CatalogReconcilePlan['renames'] = [];
  const creates: CatalogReconcilePlan['creates'] = [];
  const rightsToEnsure: CatalogReconcilePlan['rightsToEnsure'] = [];
  const obsoleteToDelete: CatalogReconcilePlan['obsoleteToDelete'] = [];

  const servicesByRegionKey = new Map<string, ExistingServiceSnapshot[]>();
  for (const service of existingServices) {
    const rk = regionKey(service.regionName);
    const list = servicesByRegionKey.get(rk) ?? [];
    list.push(service);
    servicesByRegionKey.set(rk, list);
  }

  const queueMissingRights = (service: ExistingServiceSnapshot, targetKind: Kind) => {
    const present = new Set(service.existingRubricIds);
    const missingRubrics = rubricIds.filter((id) => !present.has(id));
    if (missingRubrics.length > 0) {
      rightsToEnsure.push({
        serviceId: service.id,
        kind: targetKind,
        missingRubrics,
      });
    }
  };

  for (const canonicalRegionName of REGION_NAMES) {
    const rk = regionKey(canonicalRegionName);
    const divisionId = divisionIdByRegionKey.get(rk);
    if (!divisionId) continue;

    const regionServices = servicesByRegionKey.get(rk) ?? [];
    const regionProvinces = PROVINCES_BY_REGION_KEY.get(rk) ?? [];
    const existingDcsp = regionServices.filter(isDcspLike);
    const existingProvincial = regionServices.filter((s) => !isDcspLike(s));

    const takenNamesInDivision = new Set(
      regionServices
        .filter((s) => s.divisionId === divisionId)
        .map((s) => s.name),
    );
    const claimedIds = new Set<string>();
    const claimedProvinceCodes = new Set<string>();

    // 1. Reconcile DCSP frontier services in this region
    const dcspSeeds: PresentationServiceSeed[] = OFFICIAL_DCSP_SERVICES.filter(
      (s) => regionKey(s.regionName) === rk,
    );
    for (const seed of dcspSeeds) {
      const seedNameKey = provinceKey(seed.name);
      const match =
        existingDcsp.find(
          (s) => !claimedIds.has(s.id) && provinceKey(s.name) === seedNameKey,
        ) ??
        existingDcsp.find((s) => !claimedIds.has(s.id));

      if (match) {
        claimedIds.add(match.id);
        const needsRename =
          match.name !== seed.name && !takenNamesInDivision.has(seed.name);
        if (needsRename || match.kind !== 'FRONTALIER') {
          if (needsRename) {
            takenNamesInDivision.delete(match.name);
            takenNamesInDivision.add(seed.name);
          }
          renames.push({
            id: match.id,
            name: needsRename ? seed.name : match.name,
            kind: 'FRONTALIER',
          });
        }
        queueMissingRights(match, 'FRONTALIER');
      } else {
        takenNamesInDivision.add(seed.name);
        creates.push({
          name: seed.name,
          kind: 'FRONTALIER',
          divisionId,
        });
      }
    }

    // 2. Reconcile territorial veterinary services in this region
    const territorialSeeds: PresentationServiceSeed[] =
      OFFICIAL_VETERINARY_SERVICES.filter(
        (s) => regionKey(s.regionName) === rk,
      );
    for (const seed of territorialSeeds) {
      const seedNameKey = provinceKey(seed.name);
      const seedProvinceCode = matchServiceToProvince(
        seed.name,
        regionProvinces,
      );

      let candidates = existingProvincial.filter(
        (s) => !claimedIds.has(s.id) && provinceKey(s.name) === seedNameKey,
      );
      if (candidates.length === 0 && seedProvinceCode) {
        candidates = existingProvincial.filter(
          (s) =>
            !claimedIds.has(s.id) &&
            matchServiceToProvince(s.name, regionProvinces) ===
              seedProvinceCode,
        );
      }

      if (candidates.length > 0) {
        // Keep the record carrying the most real data (users + real reports)
        candidates.sort(
          (a, b) =>
            b.userCount * 100 +
            b.realReportCount * 10 -
            (a.userCount * 100 + a.realReportCount * 10) ||
            (b.name === seed.name ? 1 : 0) - (a.name === seed.name ? 1 : 0) ||
            a.id.localeCompare(b.id),
        );
        const primary = candidates[0];
        claimedIds.add(primary.id);
        if (seedProvinceCode) claimedProvinceCodes.add(seedProvinceCode);

        const needsRename =
          primary.name !== seed.name && !takenNamesInDivision.has(seed.name);
        if (needsRename || primary.kind !== 'PROVINCIAL') {
          if (needsRename) {
            takenNamesInDivision.delete(primary.name);
            takenNamesInDivision.add(seed.name);
          }
          renames.push({
            id: primary.id,
            name: needsRename ? seed.name : primary.name,
            kind: 'PROVINCIAL',
          });
        }
        queueMissingRights(primary, 'PROVINCIAL');
      } else {
        if (seedProvinceCode) claimedProvinceCodes.add(seedProvinceCode);
        takenNamesInDivision.add(seed.name);
        creates.push({
          name: seed.name,
          kind: 'PROVINCIAL',
          divisionId,
        });
      }
    }

    // 3. Safely identify obsolete/duplicate legacy rows with zero real data
    for (const leftover of existingProvincial) {
      if (claimedIds.has(leftover.id)) continue;
      if (leftover.userCount > 0 || leftover.realReportCount > 0) continue;

      const leftoverCode = matchServiceToProvince(
        leftover.name,
        regionProvinces,
      );
      const isDuplicateOfClaimed =
        Boolean(leftoverCode) && claimedProvinceCodes.has(leftoverCode!);
      const isObsolete = isKnownObsoleteService(leftover.name, regionProvinces);

      if (isDuplicateOfClaimed || isObsolete) {
        obsoleteToDelete.push({
          id: leftover.id,
          demoReportIds: leftover.demoReportIds,
        });
      }
    }
  }

  return { renames, creates, rightsToEnsure, obsoleteToDelete };
}

const ENSURE_DCSP_ROLE_SQL = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CentralDivision') THEN
    CREATE TYPE "CentralDivision" AS ENUM ('DPA', 'DPPA');
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'Role' AND e.enumlabel = 'DIRECTEUR_DCSP'
  ) THEN
    ALTER TYPE "Role" ADD VALUE 'DIRECTEUR_DCSP';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'Role' AND e.enumlabel = 'DIRECTION_DPPA'
  ) THEN
    ALTER TYPE "Role" ADD VALUE 'DIRECTION_DPPA';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'Role' AND e.enumlabel = 'DIRECTION_DCA'
  ) THEN
    ALTER TYPE "Role" ADD VALUE 'DIRECTION_DCA';
  END IF;
END
$$;
`;

const SYNC_VERSION = '2026-12-dca-multidiv-5y-v6';
let syncedVersion: string | null = null;
let syncInFlight: Promise<void> | null = null;

export function resetOrgSyncCache() {
  syncedVersion = null;
  syncInFlight = null;
}

async function runOfficialCatalogSync(prisma: PrismaClient): Promise<void> {
  // 1. Ensure PostgreSQL enum "Role" contains DIRECTEUR_DCSP (idempotent DDL, static SQL)
  try {
    await prisma.$executeRawUnsafe(ENSURE_DCSP_ROLE_SQL);
  } catch (error) {
    console.warn(
      'VETRA org-sync: skipped Role enum check:',
      error instanceof Error ? error.message : 'unknown error',
    );
  }

  // 2. Ensure all 12 official regions and their 12 divisions exist without creating apostrophe duplicates
  const existingRegions = await prisma.region.findMany({
    include: { divisions: true },
  });
  const regionByKey = new Map(
    existingRegions.map((region) => [regionKey(region.name), region]),
  );
  const divisionIdByRegionKey = new Map<string, string>();

  for (const canonicalRegionName of REGION_NAMES) {
    const rk = regionKey(canonicalRegionName);
    let region = regionByKey.get(rk);
    if (!region) {
      const created = await prisma.region.upsert({
        where: { name: canonicalRegionName },
        create: { name: canonicalRegionName },
        update: {},
        include: { divisions: true },
      });
      region = created;
      regionByKey.set(rk, created);
    }

    let division = region.divisions[0];
    if (!division) {
      division = await prisma.division.upsert({
        where: { regionId: region.id },
        create: {
          name: `Division vétérinaire — ${region.name}`,
          regionId: region.id,
        },
        update: {},
      });
    }
    divisionIdByRegionKey.set(rk, division.id);
  }

  // 3. Snapshot all current services with user counts and real vs demo report counts
  const rawServices = await prisma.service.findMany({
    include: {
      division: { include: { region: true } },
      rights: { select: { divisionCode: true, rubricId: true } },
      reports: { select: { id: true, data: true } },
      _count: { select: { users: true } },
    },
  });

  const existingServicesWithDppaRights = new Set<string>();
  const snapshots: ExistingServiceSnapshot[] = rawServices.map((s) => {
    const demoReportIds: string[] = [];
    let realReportCount = 0;
    for (const report of s.reports) {
      if (isDemoData(report.data)) {
        demoReportIds.push(report.id);
      } else {
        realReportCount++;
      }
    }
    const dpaRubricIds: string[] = [];
    for (const right of s.rights as { divisionCode?: string; rubricId: string }[]) {
      if (right.divisionCode === 'DPPA') {
        existingServicesWithDppaRights.add(s.id);
      } else {
        dpaRubricIds.push(right.rubricId);
      }
    }
    return {
      id: s.id,
      name: s.name,
      kind: s.kind,
      divisionId: s.divisionId,
      regionName: s.division.region.name,
      userCount: s._count.users,
      realReportCount,
      demoReportIds,
      existingRubricIds: dpaRubricIds,
    };
  });

  const plan = reconcileCatalogPlan({
    divisionIdByRegionKey,
    existingServices: snapshots,
  });

  // 4. Execute safe deletions of obsolete/duplicate empty rows first (frees unique names if any)
  for (const obsolete of plan.obsoleteToDelete) {
    try {
      await prisma.$transaction(async (tx) => {
        if (obsolete.demoReportIds.length > 0) {
          await tx.event.deleteMany({
            where: { reportId: { in: obsolete.demoReportIds } },
          });
          await tx.report.deleteMany({
            where: { id: { in: obsolete.demoReportIds } },
          });
        }
        await tx.service.delete({ where: { id: obsolete.id } });
      });
    } catch {
      // Never fail startup if concurrent activity attached records to the service
    }
  }

  // 5. Rename legacy services in-place (preserving reports, users, and rights)
  for (const rename of plan.renames) {
    try {
      await prisma.service.update({
        where: { id: rename.id },
        data: { name: rename.name, kind: rename.kind },
      });
    } catch {
      // Ignore concurrent unique-constraint race
    }
  }

  // 6. Ensure missing DPA rubric rights on existing services + bootstrap DPPA rights
  for (const item of plan.rightsToEnsure) {
    const enabledSet = new Set<string>(defaultRubricsForKind(item.kind));
    await prisma.rubricRight.createMany({
      data: item.missingRubrics.map((rubricId) => ({
        serviceId: item.serviceId,
        divisionCode: 'DPA' as const,
        rubricId,
        enabled: enabledSet.has(rubricId),
      })),
      skipDuplicates: true,
    });
  }

  for (const existing of rawServices) {
    if (existingServicesWithDppaRights.has(existing.id)) continue;
    const dppaEnabledSet = new Set<string>(defaultDppaRubricsForKind(existing.kind));
    await prisma.rubricRight.createMany({
      data: DPPA_RUBRIC_IDS.map((rubricId) => ({
        serviceId: existing.id,
        divisionCode: 'DPPA' as const,
        rubricId,
        enabled: dppaEnabledSet.has(rubricId),
      })),
      skipDuplicates: true,
    });
  }

  // 7. Create all missing territorial SV and DCSP frontier SV with default DPA + DPPA rubric rights
  for (const item of plan.creates) {
    const enabledSet = new Set(defaultRubricsForKind(item.kind));
    const dppaEnabledSet = new Set<string>(defaultDppaRubricsForKind(item.kind));
    try {
      await prisma.service.create({
        data: {
          name: item.name,
          kind: item.kind,
          divisionId: item.divisionId,
          rights: {
            create: [
              ...rubricIds.map((rubricId) => ({
                divisionCode: 'DPA' as const,
                rubricId,
                enabled: enabledSet.has(rubricId),
              })),
              ...DPPA_RUBRIC_IDS.map((rubricId) => ({
                divisionCode: 'DPPA' as const,
                rubricId,
                enabled: dppaEnabledSet.has(rubricId),
              })),
            ],
          },
        },
      });
    } catch {
      // Ignore concurrent creation race from another replica
    }
  }

  // 8. Backfill realistic 5-year monthly reports (2022–2026) ONLY when DEMO_MODE=true
  //    (strictly disabled in production so a clean production database stays at 0 reports).
  const isDemoMode = process.env.DEMO_MODE?.trim().toLowerCase() === 'true';
  if (isDemoMode && typeof prisma.report?.createMany === 'function') {
    const allServices = await prisma.service.findMany({
      include: {
        division: { include: { region: true } },
        rights: { select: { divisionCode: true, rubricId: true, enabled: true } },
        reports: { select: { divisionCode: true, year: true } },
      },
      orderBy: { name: 'asc' },
    });

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const yearRanges: [number, number][] = [
      [currentYear - 4, 12],
      [currentYear - 3, 12],
      [currentYear - 2, 12],
      [currentYear - 1, 12],
      [currentYear, Math.max(currentMonth, 10)],
    ];
    const targetYears = yearRanges.map(([y]) => y);

    const needsBackfill = allServices.some((s) => {
      const dpaYears = new Set(
        s.reports.filter((r) => r.divisionCode === 'DPA').map((r) => r.year),
      );
      const dppaYears = new Set(
        s.reports.filter((r) => r.divisionCode === 'DPPA').map((r) => r.year),
      );
      return targetYears.some((y) => !dpaYears.has(y) || !dppaYears.has(y));
    });

    if (needsBackfill) {
      const servicesByRegion = new Map<string, typeof allServices>();
      for (const svc of allServices) {
        const regName = svc.division?.region?.name ?? '';
        const list = servicesByRegion.get(regName) ?? [];
        list.push(svc);
        servicesByRegion.set(regName, list);
      }

      const toInsert: {
        serviceId: string;
        divisionCode: 'DPA' | 'DPPA';
        year: number;
        month: number;
        status: 'BROUILLON' | 'SOUMIS' | 'REVOQUE' | 'CORRIGE' | 'VALIDE';
        data: Record<string, unknown>;
        reason: string | null;
      }[] = [];

      for (const [serviceIndex, svc] of allServices.entries()) {
        const dpaYears = new Set(
          svc.reports.filter((r) => r.divisionCode === 'DPA').map((r) => r.year),
        );
        const dppaYears = new Set(
          svc.reports.filter((r) => r.divisionCode === 'DPPA').map((r) => r.year),
        );
        if (targetYears.every((y) => dpaYears.has(y) && dppaYears.has(y))) {
          continue;
        }

        const regName = svc.division?.region?.name ?? '';
        const regionList = servicesByRegion.get(regName) ?? [svc];
        const serviceIndexInRegion = Math.max(
          0,
          regionList.findIndex((item) => item.id === svc.id),
        );
        const dpaRights = svc.rights.filter((r) => r.divisionCode !== 'DPPA');
        const dppaRights = svc.rights.filter((r) => r.divisionCode === 'DPPA');
        const permittedDpa = effectiveRubrics(dpaRights, svc.kind);
        const permittedDppa = effectiveDppaRubrics(dppaRights, svc.kind);

        for (const [year, lastMonth] of yearRanges) {
          const fillDpaYear = !dpaYears.has(year);
          const fillDppaYear = !dppaYears.has(year);
          if (!fillDpaYear && !fillDppaYear) continue;

          for (let month = 1; month <= lastMonth; month++) {
            if (fillDpaYear) {
              const plannedDpa = planDemoReport({
                serviceName: svc.name,
                serviceIndex,
                serviceIndexInRegion,
                regionServiceCount: regionList.length,
                serviceKind: svc.kind,
                regionName: regName,
                year,
                month,
                currentYear,
                currentMonth,
                permittedRubrics: permittedDpa,
              });
              if (plannedDpa) {
                toInsert.push({
                  serviceId: svc.id,
                  divisionCode: 'DPA',
                  year,
                  month,
                  status: plannedDpa.status,
                  data: plannedDpa.data,
                  reason: plannedDpa.reason,
                });
              }
            }
            if (fillDppaYear) {
              const plannedDppa = planDppaDemoReport({
                serviceName: svc.name,
                serviceIndex,
                serviceIndexInRegion,
                regionServiceCount: regionList.length,
                serviceKind: svc.kind,
                regionName: regName,
                year,
                month,
                currentYear,
                currentMonth,
                permittedRubrics: permittedDppa,
              });
              if (plannedDppa) {
                toInsert.push({
                  serviceId: svc.id,
                  divisionCode: 'DPPA',
                  year,
                  month,
                  status: plannedDppa.status,
                  data: plannedDppa.data,
                  reason: plannedDppa.reason,
                });
              }
            }
          }
        }
      }

      const BATCH_SIZE = 250;
      for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
        const chunk = toInsert.slice(i, i + BATCH_SIZE);
        try {
          await prisma.report.createMany({
            data: chunk as never[],
            skipDuplicates: true,
          });
        } catch (err) {
          console.warn(
            'VETRA org-sync: backfill batch skipped:',
            err instanceof Error ? err.message : 'unknown error',
          );
        }
      }
    }

    // 9. Clear any demo-only reports (__demo: true) for December 2026 AND perform
    //    a one-time idempotent reset of the December 2026 report(s) for
    //    Service vétérinaire préfectoral de Casablanca.
    if (
      typeof prisma.report?.findMany === 'function' &&
      typeof prisma.report?.deleteMany === 'function'
    ) {
      try {
        const dec2026Reports = await prisma.report.findMany({
          where: { year: 2026, month: 12 },
          select: {
            id: true,
            data: true,
            service: { select: { name: true } },
          },
        });
        const demoDecIds = dec2026Reports
          .filter((r) => isDemoData(r.data))
          .map((r) => r.id);

        let casaResetAlreadyDone = false;
        if (typeof prisma.event?.findFirst === 'function') {
          const existingMarker = await prisma.event.findFirst({
            where: { action: 'RESET_CASABLANCA_DEC_2026' },
            select: { id: true },
          });
          casaResetAlreadyDone = Boolean(existingMarker);
        }

        const casaDecIds = !casaResetAlreadyDone
          ? dec2026Reports
              .filter((r) => isCasablancaPrefectoralService(r.service?.name ?? ''))
              .map((r) => r.id)
          : [];

        const idsToDelete = [...new Set([...demoDecIds, ...casaDecIds])];
        if (idsToDelete.length > 0) {
          await prisma.$transaction(async (tx) => {
            await tx.event.deleteMany({
              where: { reportId: { in: idsToDelete } },
            });
            await tx.report.deleteMany({
              where: { id: { in: idsToDelete } },
            });
          });
        }

        if (
          !casaResetAlreadyDone &&
          typeof prisma.user?.findFirst === 'function' &&
          typeof prisma.event?.create === 'function'
        ) {
          const sentinelUser = await prisma.user.findFirst({
            select: { id: true },
            orderBy: { createdAt: 'asc' },
          });
          if (sentinelUser) {
            await prisma.event.create({
              data: {
                userId: sentinelUser.id,
                reportId: null,
                action: 'RESET_CASABLANCA_DEC_2026',
                oldStatus: null,
                newStatus: null,
                reason:
                  'Réinitialisation du rapport de décembre 2026 pour le Service vétérinaire préfectoral de Casablanca',
              },
            });
          }
        }
      } catch (err) {
        console.warn(
          'VETRA org-sync: dec-2026 demo cleanup skipped:',
          err instanceof Error ? err.message : 'unknown error',
        );
      }
    }
  }
}

/**
 * Ensures the connected PostgreSQL database contains the full official ONSSA
 * catalog (12 regions, 12 divisions, 71 territorial SV + 5 DCSP frontier SV = 76)
 * and the DIRECTEUR_DCSP Role enum value. Runs once per process boot.
 */
export async function ensureOfficialCatalogSynced(
  prisma: PrismaClient,
): Promise<void> {
  if (syncedVersion === SYNC_VERSION) return;
  if (!syncInFlight) {
    syncInFlight = runOfficialCatalogSync(prisma)
      .then(() => {
        syncedVersion = SYNC_VERSION;
      })
      .finally(() => {
        syncInFlight = null;
      });
  }
  await syncInFlight;
}
