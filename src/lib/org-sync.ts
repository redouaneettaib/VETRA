import type { Kind, PrismaClient } from '@prisma/client';
import provincesData from './provinces-maroc.json';
import {
  OFFICIAL_DCSP_SERVICES,
  OFFICIAL_VETERINARY_SERVICES,
  planDemoReport,
  REGION_NAMES,
  type PresentationServiceSeed,
} from './demo-presentation';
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
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'Role' AND e.enumlabel = 'DIRECTEUR_DCSP'
  ) THEN
    ALTER TYPE "Role" ADD VALUE 'DIRECTEUR_DCSP';
  END IF;
END
$$;
`;

const SYNC_VERSION = '2026-04-71sv-5dcsp-pg-v2-backfill';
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
      rights: { select: { rubricId: true } },
      reports: { select: { id: true, data: true } },
      _count: { select: { users: true } },
    },
  });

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
    return {
      id: s.id,
      name: s.name,
      kind: s.kind,
      divisionId: s.divisionId,
      regionName: s.division.region.name,
      userCount: s._count.users,
      realReportCount,
      demoReportIds,
      existingRubricIds: s.rights.map((r) => r.rubricId),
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

  // 6. Ensure missing rubric rights on existing services
  for (const item of plan.rightsToEnsure) {
    const enabledSet = new Set<string>(defaultRubricsForKind(item.kind));
    await prisma.rubricRight.createMany({
      data: item.missingRubrics.map((rubricId) => ({
        serviceId: item.serviceId,
        rubricId,
        enabled: enabledSet.has(rubricId),
      })),
      skipDuplicates: true,
    });
  }

  // 7. Create all missing territorial SV and DCSP frontier SV with default rubric rights
  for (const item of plan.creates) {
    const enabledSet = new Set(defaultRubricsForKind(item.kind));
    try {
      await prisma.service.create({
        data: {
          name: item.name,
          kind: item.kind,
          divisionId: item.divisionId,
          rights: {
            create: rubricIds.map((rubricId) => ({
              rubricId,
              enabled: enabledSet.has(rubricId),
            })),
          },
        },
      });
    } catch {
      // Ignore concurrent creation race from another replica
    }
  }

  // 8. Backfill realistic 3-year monthly reports for newly created / empty services
  //    ONLY targets services that currently hold 0 reports (never overwrites real data).
  if (typeof prisma.report?.createMany === 'function') {
    const allServices = await prisma.service.findMany({
      include: {
        division: { include: { region: true } },
        rights: { select: { rubricId: true, enabled: true } },
        _count: { select: { reports: true } },
      },
      orderBy: { name: 'asc' },
    });

    const emptyServices = allServices.filter((s) => s._count.reports === 0);
    if (emptyServices.length > 0) {
      const servicesByRegion = new Map<string, typeof allServices>();
      for (const svc of allServices) {
        const regName = svc.division?.region?.name ?? '';
        const list = servicesByRegion.get(regName) ?? [];
        list.push(svc);
        servicesByRegion.set(regName, list);
      }

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const yearRanges: [number, number][] = [
        [currentYear - 2, 12],
        [currentYear - 1, 12],
        [currentYear, Math.max(currentMonth, 10)],
      ];

      const toInsert: {
        serviceId: string;
        year: number;
        month: number;
        status: 'BROUILLON' | 'SOUMIS' | 'REVOQUE' | 'CORRIGE' | 'VALIDE';
        data: Record<string, unknown>;
        reason: string | null;
      }[] = [];

      for (const [serviceIndex, svc] of allServices.entries()) {
        if (svc._count.reports > 0) continue;
        const regName = svc.division?.region?.name ?? '';
        const regionList = servicesByRegion.get(regName) ?? [svc];
        const serviceIndexInRegion = Math.max(
          0,
          regionList.findIndex((item) => item.id === svc.id),
        );
        const permittedRubrics = effectiveRubrics(svc.rights, svc.kind);

        for (const [year, lastMonth] of yearRanges) {
          for (let month = 1; month <= lastMonth; month++) {
            const planned = planDemoReport({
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
              permittedRubrics,
            });
            if (!planned) continue;
            toInsert.push({
              serviceId: svc.id,
              year,
              month,
              status: planned.status,
              data: planned.data,
              reason: planned.reason,
            });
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
