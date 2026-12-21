import { describe, expect, it, vi } from 'vitest';
import {
  OFFICIAL_DCSP_SERVICES,
  OFFICIAL_VETERINARY_SERVICES,
  PRESENTATION_SERVICES,
  REGION_NAMES,
} from '../src/lib/demo-presentation';
import { rubricIds } from '../src/lib/forms';
import {
  ensureOfficialCatalogSynced,
  reconcileCatalogPlan,
  resetOrgSyncCache,
  type ExistingServiceSnapshot,
} from '../src/lib/org-sync';
import { regionKey } from '../src/lib/regional-progress';

function buildDivisionMap() {
  return new Map(
    REGION_NAMES.map((name, idx) => [regionKey(name), `div-${idx + 1}`]),
  );
}

describe('reconcileCatalogPlan — legacy 43 services -> 76 official ONSSA services', () => {
  it('upgrades a legacy 43-service DB (42 provincial + 1 DCSP) to exact 76 services without duplicates', () => {
    const divisionIdByRegionKey = buildDivisionMap();

    // Simulate legacy Railway DB with 42 provincial services (including legacy names & ASCII apostrophes) + 1 DCSP Casablanca
    const legacySeeds: { regionName: string; name: string; kind: 'PROVINCIAL' | 'FRONTALIER' }[] = [
      { regionName: 'Casablanca-Settat', name: 'Service vétérinaire de la DCSP de Casablanca', kind: 'FRONTALIER' },
      { regionName: 'Casablanca-Settat', name: 'Service vétérinaire préfectoral de Casablanca', kind: 'PROVINCIAL' },
      { regionName: 'Casablanca-Settat', name: 'Service vétérinaire provincial de Mohammedia', kind: 'PROVINCIAL' },
      { regionName: 'Casablanca-Settat', name: "Service vétérinaire provincial d'El Jadida", kind: 'PROVINCIAL' },
      { regionName: 'Casablanca-Settat', name: 'Service vétérinaire provincial de Nouaceur', kind: 'PROVINCIAL' },
      { regionName: 'Casablanca-Settat', name: 'Service vétérinaire provincial de Settat', kind: 'PROVINCIAL' },
      { regionName: 'Rabat-Salé-Kénitra', name: 'Service vétérinaire provincial de Rabat', kind: 'PROVINCIAL' },
      { regionName: 'Rabat-Salé-Kénitra', name: 'Service vétérinaire provincial de Salé', kind: 'PROVINCIAL' },
      { regionName: 'Rabat-Salé-Kénitra', name: 'Service vétérinaire provincial de Kénitra', kind: 'PROVINCIAL' },
      { regionName: 'Rabat-Salé-Kénitra', name: 'Service vétérinaire provincial de Témara', kind: 'PROVINCIAL' },
      { regionName: 'Tanger-Tétouan-Al Hoceïma', name: 'Service vétérinaire préfectoral de Tanger', kind: 'PROVINCIAL' },
      { regionName: 'Tanger-Tétouan-Al Hoceïma', name: 'Service vétérinaire provincial de Tétouan', kind: 'PROVINCIAL' },
      { regionName: 'Tanger-Tétouan-Al Hoceïma', name: 'Service vétérinaire provincial de Larache', kind: 'PROVINCIAL' },
      { regionName: 'Tanger-Tétouan-Al Hoceïma', name: "Service vétérinaire provincial d'Al Hoceïma", kind: 'PROVINCIAL' },
      { regionName: "L'Oriental", name: "Service vétérinaire préfectoral d'Oujda", kind: 'PROVINCIAL' },
      { regionName: "L'Oriental", name: 'Service vétérinaire provincial de Nador', kind: 'PROVINCIAL' },
      { regionName: "L'Oriental", name: 'Service vétérinaire provincial de Berkane', kind: 'PROVINCIAL' },
      { regionName: "L'Oriental", name: 'Service vétérinaire provincial de Taourirt', kind: 'PROVINCIAL' },
      { regionName: 'Fès-Meknès', name: 'Service vétérinaire provincial de Fès', kind: 'PROVINCIAL' },
      { regionName: 'Fès-Meknès', name: 'Service vétérinaire provincial de Meknès', kind: 'PROVINCIAL' },
      { regionName: 'Fès-Meknès', name: 'Service vétérinaire provincial de Taza', kind: 'PROVINCIAL' },
      { regionName: 'Fès-Meknès', name: 'Service vétérinaire provincial de Sefrou', kind: 'PROVINCIAL' },
      { regionName: 'Béni Mellal-Khénifra', name: 'Service vétérinaire provincial de Béni Mellal', kind: 'PROVINCIAL' },
      { regionName: 'Béni Mellal-Khénifra', name: 'Service vétérinaire provincial de Khouribga', kind: 'PROVINCIAL' },
      { regionName: 'Béni Mellal-Khénifra', name: 'Service vétérinaire provincial de Khénifra', kind: 'PROVINCIAL' },
      { regionName: 'Marrakech-Safi', name: 'Service vétérinaire provincial de Marrakech', kind: 'PROVINCIAL' },
      { regionName: 'Marrakech-Safi', name: 'Service vétérinaire provincial de Safi', kind: 'PROVINCIAL' },
      { regionName: 'Marrakech-Safi', name: "Service vétérinaire provincial d'Essaouira", kind: 'PROVINCIAL' },
      { regionName: 'Marrakech-Safi', name: 'Service vétérinaire provincial de Kelâa des Sraghna', kind: 'PROVINCIAL' },
      { regionName: 'Drâa-Tafilalet', name: "Service vétérinaire provincial d'Errachidia", kind: 'PROVINCIAL' },
      { regionName: 'Drâa-Tafilalet', name: "Service vétérinaire provincial d'Ouarzazate", kind: 'PROVINCIAL' },
      { regionName: 'Drâa-Tafilalet', name: 'Service vétérinaire provincial de Zagora', kind: 'PROVINCIAL' },
      { regionName: 'Souss-Massa', name: "Service vétérinaire préfectoral d'Agadir", kind: 'PROVINCIAL' },
      { regionName: 'Souss-Massa', name: 'Service vétérinaire provincial de Taroudant', kind: 'PROVINCIAL' },
      { regionName: 'Souss-Massa', name: 'Service vétérinaire provincial de Tiznit', kind: 'PROVINCIAL' },
      { regionName: 'Souss-Massa', name: 'Service vétérinaire provincial de Chtouka-Aït Baha', kind: 'PROVINCIAL' },
      { regionName: 'Guelmim-Oued Noun', name: 'Service vétérinaire provincial de Guelmim', kind: 'PROVINCIAL' },
      { regionName: 'Guelmim-Oued Noun', name: 'Service vétérinaire provincial de Tan-Tan', kind: 'PROVINCIAL' },
      { regionName: 'Guelmim-Oued Noun', name: 'Service vétérinaire provincial de Sidi Ifni', kind: 'PROVINCIAL' },
      { regionName: 'Laâyoune-Sakia El Hamra', name: 'Service vétérinaire provincial de Laâyoune', kind: 'PROVINCIAL' },
      { regionName: 'Laâyoune-Sakia El Hamra', name: 'Service vétérinaire provincial de Boujdour', kind: 'PROVINCIAL' },
      { regionName: 'Dakhla-Oued Ed-Dahab', name: 'Service vétérinaire provincial de Dakhla', kind: 'PROVINCIAL' },
      { regionName: 'Dakhla-Oued Ed-Dahab', name: "Service vétérinaire provincial d'Aousserd", kind: 'PROVINCIAL' },
    ];
    expect(legacySeeds).toHaveLength(43);

    const existingServices: ExistingServiceSnapshot[] = legacySeeds.map(
      (s, idx) => ({
        id: `legacy-${idx + 1}`,
        name: s.name,
        kind: s.kind,
        divisionId: divisionIdByRegionKey.get(regionKey(s.regionName))!,
        regionName: s.regionName,
        userCount: idx === 1 ? 2 : 0,
        realReportCount: idx === 0 ? 3 : 0,
        demoReportIds: [],
        existingRubricIds: [...rubricIds],
      }),
    );

    const plan = reconcileCatalogPlan({
      divisionIdByRegionKey,
      existingServices,
    });

    // 43 existing matched (preserving their IDs!) + 33 newly created = exact 76 services
    expect(plan.creates).toHaveLength(33);
    expect(plan.creates.filter((c) => c.kind === 'FRONTALIER')).toHaveLength(4);
    expect(plan.creates.filter((c) => c.kind === 'PROVINCIAL')).toHaveLength(29);
    expect(plan.obsoleteToDelete).toHaveLength(0);

    // Key legacy services renamed in place instead of duplicated
    expect(plan.renames).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Service vétérinaire préfectoral de Tanger-Assilah',
          kind: 'PROVINCIAL',
        }),
        expect.objectContaining({
          name: 'Service vétérinaire préfectoral d’Oujda-Angad',
          kind: 'PROVINCIAL',
        }),
        expect.objectContaining({
          name: 'Service vétérinaire préfectoral de Fès',
          kind: 'PROVINCIAL',
        }),
        expect.objectContaining({
          name: 'Service vétérinaire préfectoral d’Agadir Ida-Ou-Tanane',
          kind: 'PROVINCIAL',
        }),
        expect.objectContaining({
          name: 'Service vétérinaire provincial d’Oued Ed-Dahab',
          kind: 'PROVINCIAL',
        }),
        expect.objectContaining({
          name: 'Service vétérinaire provincial de Médiouna-Nouaceur',
          kind: 'PROVINCIAL',
        }),
      ]),
    );

    // Simulate applying the plan and verify final state has exact 76 unique services
    const renameMap = new Map(plan.renames.map((r) => [r.id, r]));
    const afterServices: ExistingServiceSnapshot[] = [
      ...existingServices.map((s) => {
        const renamed = renameMap.get(s.id);
        return renamed
          ? { ...s, name: renamed.name, kind: renamed.kind }
          : s;
      }),
      ...plan.creates.map((c, idx) => {
        const regionName = REGION_NAMES.find(
          (r) => divisionIdByRegionKey.get(regionKey(r)) === c.divisionId,
        )!;
        return {
          id: `created-${idx + 1}`,
          name: c.name,
          kind: c.kind,
          divisionId: c.divisionId,
          regionName,
          userCount: 0,
          realReportCount: 0,
          demoReportIds: [],
          existingRubricIds: [...rubricIds],
        };
      }),
    ];

    expect(afterServices).toHaveLength(76);
    expect(afterServices.filter((s) => s.kind === 'PROVINCIAL')).toHaveLength(
      OFFICIAL_VETERINARY_SERVICES.length,
    );
    expect(afterServices.filter((s) => s.kind === 'FRONTALIER')).toHaveLength(
      OFFICIAL_DCSP_SERVICES.length,
    );

    // Every official name is present exactly once
    const officialNames = new Set(PRESENTATION_SERVICES.map((s) => s.name));
    const afterNames = new Set(afterServices.map((s) => s.name));
    expect(afterNames).toEqual(officialNames);

    // Re-running reconcileCatalogPlan on the upgraded DB is 100% idempotent
    const secondPlan = reconcileCatalogPlan({
      divisionIdByRegionKey,
      existingServices: afterServices,
    });
    expect(secondPlan.creates).toHaveLength(0);
    expect(secondPlan.renames).toHaveLength(0);
    expect(secondPlan.rightsToEnsure).toHaveLength(0);
    expect(secondPlan.obsoleteToDelete).toHaveLength(0);
  });

  it('removes empty obsolete/duplicate services but NEVER deletes rows with real reports or users', () => {
    const divisionIdByRegionKey = buildDivisionMap();
    const casaDiv = divisionIdByRegionKey.get(regionKey('Casablanca-Settat'))!;
    const marrakechDiv = divisionIdByRegionKey.get(regionKey('Marrakech-Safi'))!;
    const laayouneDiv = divisionIdByRegionKey.get(
      regionKey('Laâyoune-Sakia El Hamra'),
    )!;

    const existingServices: ExistingServiceSnapshot[] = [
      // Duplicate Médiouna & Nouaceur — Nouaceur has real user, Médiouna is empty
      {
        id: 'srv-old-nouaceur',
        name: 'Service vétérinaire provincial de Nouaceur',
        kind: 'PROVINCIAL',
        divisionId: casaDiv,
        regionName: 'Casablanca-Settat',
        userCount: 1,
        realReportCount: 2,
        demoReportIds: [],
        existingRubricIds: [...rubricIds],
      },
      {
        id: 'srv-old-mediouna',
        name: 'Service vétérinaire provincial de Médiouna',
        kind: 'PROVINCIAL',
        divisionId: casaDiv,
        regionName: 'Casablanca-Settat',
        userCount: 0,
        realReportCount: 0,
        demoReportIds: ['demo-r1'],
        existingRubricIds: [...rubricIds],
      },
      // Obsolete Rehamna with only demo data -> safe to delete
      {
        id: 'srv-old-rehamna',
        name: 'Service vétérinaire provincial de Rehamna',
        kind: 'PROVINCIAL',
        divisionId: marrakechDiv,
        regionName: 'Marrakech-Safi',
        userCount: 0,
        realReportCount: 0,
        demoReportIds: ['demo-r2'],
        existingRubricIds: [...rubricIds],
      },
      // Obsolete Tarfaya with a real report -> MUST NOT be deleted
      {
        id: 'srv-old-tarfaya-real',
        name: 'Service vétérinaire provincial de Tarfaya',
        kind: 'PROVINCIAL',
        divisionId: laayouneDiv,
        regionName: 'Laâyoune-Sakia El Hamra',
        userCount: 0,
        realReportCount: 1,
        demoReportIds: [],
        existingRubricIds: [...rubricIds],
      },
    ];

    const plan = reconcileCatalogPlan({
      divisionIdByRegionKey,
      existingServices,
    });

    // Nouaceur kept & renamed to Médiouna-Nouaceur
    expect(plan.renames).toContainEqual({
      id: 'srv-old-nouaceur',
      name: 'Service vétérinaire provincial de Médiouna-Nouaceur',
      kind: 'PROVINCIAL',
    });

    // Empty duplicate Médiouna & empty obsolete Rehamna queued for deletion
    const deleteIds = plan.obsoleteToDelete.map((d) => d.id);
    expect(deleteIds).toContain('srv-old-mediouna');
    expect(deleteIds).toContain('srv-old-rehamna');
    // Tarfaya with real report is strictly protected
    expect(deleteIds).not.toContain('srv-old-tarfaya-real');
  });

  it('ensureOfficialCatalogSynced runs once per process and reuses apostrophe-variant regions', async () => {
    resetOrgSyncCache();
    const executeRawUnsafe = vi.fn().mockResolvedValue(0);
    const regionUpsert = vi.fn().mockImplementation(async ({ create }) => ({
      id: `reg-${create.name}`,
      name: create.name,
      divisions: [],
    }));
    const divisionUpsert = vi.fn().mockImplementation(async ({ create }) => ({
      id: `div-${create.regionId}`,
      name: create.name,
      regionId: create.regionId,
    }));
    const serviceCreate = vi.fn().mockResolvedValue({});
    const mockPrisma = {
      $executeRawUnsafe: executeRawUnsafe,
      region: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'reg-oriental-legacy',
            name: "L'Oriental",
            divisions: [{ id: 'div-oriental-legacy', regionId: 'reg-oriental-legacy' }],
          },
        ]),
        upsert: regionUpsert,
      },
      division: {
        upsert: divisionUpsert,
      },
      service: {
        findMany: vi.fn().mockResolvedValue([]),
        create: serviceCreate,
        update: vi.fn(),
        delete: vi.fn(),
      },
      rubricRight: {
        createMany: vi.fn(),
      },
    } as any;

    await ensureOfficialCatalogSynced(mockPrisma);
    // Second call should hit in-memory cache and NOT query DB again
    await ensureOfficialCatalogSynced(mockPrisma);

    expect(executeRawUnsafe).toHaveBeenCalledTimes(1);
    expect(executeRawUnsafe.mock.calls[0][0]).toContain('DIRECTEUR_DCSP');
    // Only 11 missing regions created (L'Oriental was matched via regionKey!)
    expect(regionUpsert).toHaveBeenCalledTimes(11);
    // All 76 official services created (71 territorial SV + 5 DCSP frontier SV)
    expect(serviceCreate).toHaveBeenCalledTimes(76);
  });

  it('does NOT backfill demo reports when DEMO_MODE is unset (clean production deployment)', async () => {
    resetOrgSyncCache();
    const prevDemoMode = process.env.DEMO_MODE;
    delete process.env.DEMO_MODE;
    try {
      const reportCreateMany = vi.fn().mockResolvedValue({ count: 0 });
      const reportDeleteMany = vi.fn().mockResolvedValue({ count: 0 });
      const mockPrisma = {
        $executeRawUnsafe: vi.fn().mockResolvedValue(0),
        region: {
          findMany: vi.fn().mockResolvedValue([]),
          upsert: vi.fn().mockImplementation(async ({ create }) => ({
            id: `reg-${create.name}`,
            name: create.name,
            divisions: [],
          })),
        },
        division: {
          upsert: vi.fn().mockImplementation(async ({ create }) => ({
            id: `div-${create.regionId}`,
            name: create.name,
            regionId: create.regionId,
          })),
        },
        service: {
          findMany: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockResolvedValue({}),
          update: vi.fn(),
          delete: vi.fn(),
        },
        rubricRight: {
          createMany: vi.fn(),
        },
        report: {
          createMany: reportCreateMany,
          findMany: vi.fn().mockResolvedValue([]),
          deleteMany: reportDeleteMany,
        },
      } as any;

      await ensureOfficialCatalogSynced(mockPrisma);

      expect(reportCreateMany).not.toHaveBeenCalled();
      expect(reportDeleteMany).not.toHaveBeenCalled();
    } finally {
      if (prevDemoMode === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = prevDemoMode;
    }
  });

  it('resets Casablanca December 2026 reports once in DEMO_MODE=true and respects the sentinel marker afterwards', async () => {
    resetOrgSyncCache();
    const prevDemoMode = process.env.DEMO_MODE;
    process.env.DEMO_MODE = 'true';
    try {
      const deletedReportIds: string[][] = [];
      const createdEvents: unknown[] = [];
      let sentinelCreated = false;

      const txMock = {
        event: {
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        report: {
          deleteMany: vi.fn().mockImplementation(async ({ where }) => {
            deletedReportIds.push(where.id.in);
            return { count: where.id.in.length };
          }),
        },
      };

      const mockPrisma = {
        $executeRawUnsafe: vi.fn().mockResolvedValue(0),
        $transaction: vi.fn().mockImplementation(async (fn) => fn(txMock)),
        region: {
          findMany: vi.fn().mockResolvedValue([]),
          upsert: vi.fn().mockImplementation(async ({ create }) => ({
            id: `reg-${create.name}`,
            name: create.name,
            divisions: [],
          })),
        },
        division: {
          upsert: vi.fn().mockImplementation(async ({ create }) => ({
            id: `div-${create.regionId}`,
            name: create.name,
            regionId: create.regionId,
          })),
        },
        service: {
          findMany: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockResolvedValue({}),
          update: vi.fn(),
          delete: vi.fn(),
        },
        rubricRight: {
          createMany: vi.fn(),
        },
        report: {
          createMany: vi.fn().mockResolvedValue({ count: 0 }),
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'rep-casa-dec-dpa',
              data: { B5: 10 },
              service: { name: 'Service vétérinaire préfectoral de Casablanca' },
            },
            {
              id: 'rep-casa-dec-dppa',
              data: { I_quais_poissons_insp: 15 },
              service: { name: 'Service vétérinaire préfectoral de Casablanca' },
            },
            {
              id: 'rep-other-dec-real',
              data: { B5: 20 },
              service: { name: 'Service vétérinaire provincial de Settat' },
            },
          ]),
          deleteMany: vi.fn(),
        },
        user: {
          findFirst: vi.fn().mockResolvedValue({ id: 'usr-admin-1' }),
        },
        event: {
          findFirst: vi.fn().mockImplementation(async () =>
            sentinelCreated ? { id: 'evt-sentinel' } : null,
          ),
          create: vi.fn().mockImplementation(async ({ data }) => {
            sentinelCreated = true;
            createdEvents.push(data);
            return { id: 'evt-sentinel', ...data };
          }),
        },
      } as any;

      await ensureOfficialCatalogSynced(mockPrisma);

      expect(deletedReportIds).toEqual([['rep-casa-dec-dpa', 'rep-casa-dec-dppa']]);
      expect(createdEvents).toHaveLength(1);
      expect(createdEvents[0]).toMatchObject({
        action: 'RESET_CASABLANCA_DEC_2026',
        userId: 'usr-admin-1',
      });

      // Simulate a later boot after user enters a brand new Casablanca Dec 2026 report
      resetOrgSyncCache();
      await ensureOfficialCatalogSynced(mockPrisma);
      // Sentinel exists -> deleteMany was NOT triggered a second time
      expect(deletedReportIds).toHaveLength(1);
    } finally {
      if (prevDemoMode === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = prevDemoMode;
    }
  });
});

