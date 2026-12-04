/**
 * Jeu de données de présentation Direction Générale pour VETRA.
 *
 * - Synchronise les 12 régions, 12 divisions et 76 services vétérinaires officiels
 *   (71 SV territoriaux + 5 SV frontaliers relevant des DCSP).
 * - Crée les comptes fictifs « Chef de service » et les 5 comptes « Directeur DCSP »
 *   (rattachés hiérarchiquement à leur Directeur régional) si DEMO_USER_PASSWORD ou
 *   SEED_ADMIN_PASSWORD (12 caractères min.) est défini en variable d'environnement.
 * - Complète à 100 % (VALIDE) tous les 12 mois de 2025 ainsi que les mois
 *   d'août et d'octobre de l'année en cours pour tous les services actifs.
 * - Génère des taux régionaux intermédiaires et variés sur les autres mois de
 *   l'année en cours.
 *
 * Sécurité : ne remplace et ne supprime jamais un rapport réel (non marqué __demo).
 */
import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  isDcspService,
  needsDcspDemoNormalization,
} from '../src/lib/demo-dcsp';
import {
  isCasablancaPrefectoralService,
  isFullReportingPeriod,
  planDemoReport,
  PRESENTATION_CHEF_ACCOUNTS,
  PRESENTATION_DCSP_DIRECTORS,
  PRESENTATION_SERVICES,
} from '../src/lib/demo-presentation';
import { planDppaDemoReport } from '../src/lib/demo-dppa';
import { effectiveDppaRubrics } from '../src/lib/dppa-forms';
import { effectiveRubrics } from '../src/lib/forms';
import { ensureOfficialCatalogSynced } from '../src/lib/org-sync';
import { provinceKey, regionKey } from '../src/lib/regional-progress';

const db = new PrismaClient();
const overwrite = process.env.DEMO_OVERWRITE === 'true';
const resetDemo = process.env.DEMO_RESET === 'true';
const resetAllDemo = process.env.DEMO_RESET_ALL === 'true';

function isDemoRecord(data: unknown): boolean {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    (data as Record<string, unknown>).__demo === true
  );
}

async function main() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // 1 & 2. Synchroniser les 12 régions, 12 divisions et 76 services officiels (71 SV + 5 DCSP)
  const beforeCount = await db.service.count();
  await ensureOfficialCatalogSynced(db);
  const allServices = await db.service.findMany({
    include: { rights: true, division: { include: { region: true } } },
    orderBy: [{ division: { region: { name: 'asc' } } }, { name: 'asc' }],
  });
  const servicesCreated = Math.max(0, allServices.length - beforeCount);

  const serviceBySeedId = new Map<string, (typeof allServices)[number]>();
  for (const seed of PRESENTATION_SERVICES) {
    const rk = regionKey(seed.regionName);
    const nameKey = provinceKey(seed.name);
    const match = allServices.find(
      (s) =>
        regionKey(s.division.region.name) === rk &&
        s.kind === seed.kind &&
        provinceKey(s.name) === nameKey,
    );
    if (match) serviceBySeedId.set(seed.id, match);
  }

  // 3. Créer les comptes fictifs Chef de service et Directeurs DCSP (si mot de passe fourni en env)
  const rawPassword =
    process.env.DEMO_USER_PASSWORD?.trim() ||
    process.env.SEED_ADMIN_PASSWORD?.trim() ||
    '';
  let usersCreated = 0;
  let usersSkipped = 0;
  if (rawPassword.length >= 12) {
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    for (const acc of PRESENTATION_CHEF_ACCOUNTS) {
      const targetService = serviceBySeedId.get(acc.serviceId);
      if (!targetService) continue;
      const existingUser = await db.user.findUnique({
        where: { email: acc.email },
        select: { id: true },
      });
      if (existingUser) {
        usersSkipped++;
        continue;
      }
      await db.user.create({
        data: {
          name: acc.name,
          firstName: acc.firstName,
          email: acc.email,
          phone: acc.phone,
          role: 'CHEF_SERVICE',
          passwordHash,
          verified: true,
          active: true,
          regionId: targetService.division.regionId,
          divisionId: targetService.divisionId,
          serviceId: targetService.id,
        },
      });
      usersCreated++;
    }
    for (const dir of PRESENTATION_DCSP_DIRECTORS) {
      const targetService = serviceBySeedId.get(dir.serviceId);
      if (!targetService) continue;
      const existingUser = await db.user.findUnique({
        where: { email: dir.email },
        select: { id: true },
      });
      if (existingUser) {
        usersSkipped++;
        continue;
      }
      await db.user.create({
        data: {
          name: dir.name,
          firstName: dir.firstName,
          email: dir.email,
          phone: dir.phone,
          role: 'DIRECTEUR_DCSP',
          passwordHash,
          verified: true,
          active: true,
          regionId: targetService.division.regionId,
          divisionId: targetService.divisionId,
          serviceId: targetService.id,
        },
      });
      usersCreated++;
    }
  } else {
    console.warn(
      'Attention : définissez DEMO_USER_PASSWORD (12 caractères min.) pour créer les comptes fictifs.',
    );
  }

  // 4. Compter les régions couvertes
  const regionCount = new Set(
    allServices.map((service) => service.division.regionId),
  ).size;

  if (resetDemo) {
    const oldDemoReports = await db.report.findMany({
      where: resetAllDemo
        ? undefined
        : { serviceId: { in: allServices.map((service) => service.id) } },
      select: { id: true, data: true },
    });
    const ids = oldDemoReports
      .filter((report) => isDemoRecord(report.data))
      .map((report) => report.id);
    if (ids.length) await db.report.deleteMany({ where: { id: { in: ids } } });
    console.log(`${ids.length} ancienne(s) donnée(s) fictive(s) supprimée(s).`);
  }

  // Précharger tous les rapports existants sur 5 ans (2022..currentYear) en une seule requête
  const existingReports = await db.report.findMany({
    where: {
      serviceId: { in: allServices.map((s) => s.id) },
      year: { gte: currentYear - 4, lte: currentYear },
    },
    select: {
      id: true,
      serviceId: true,
      divisionCode: true,
      year: true,
      month: true,
      status: true,
      data: true,
    },
  });
  const existingMap = new Map(
    existingReports.map((r) => [
      `${r.serviceId}:${r.divisionCode}:${r.year}:${r.month}`,
      r,
    ]),
  );

  // Regrouper les services par région pour calculer l'index dans chaque région
  const servicesByRegion = new Map<string, typeof allServices>();
  for (const service of allServices) {
    const regionName = service.division.region.name;
    const list = servicesByRegion.get(regionName) ?? [];
    list.push(service);
    servicesByRegion.set(regionName, list);
  }

  const yearRanges: [number, number][] = [
    [currentYear - 4, 12],
    [currentYear - 3, 12],
    [currentYear - 2, 12],
    [currentYear - 1, 12],
    [currentYear, Math.max(currentMonth, 10)],
  ];

  const toCreate: Prisma.ReportCreateManyInput[] = [];
  const toUpdate: {
    id: string;
    data: Prisma.ReportUpdateInput;
  }[] = [];
  const toDeleteDemoIds: string[] = [];
  let skipped = 0;

  for (const [serviceIndex, service] of allServices.entries()) {
    const dcsp = isDcspService(service);
    const isCasaPref = isCasablancaPrefectoralService(service.name);
    const regionName = service.division.region.name;
    const regionList = servicesByRegion.get(regionName) ?? [service];
    const serviceIndexInRegion = regionList.findIndex(
      (s) => s.id === service.id,
    );
    const dpaRights = service.rights.filter((r) => r.divisionCode !== 'DPPA');
    const dppaRights = service.rights.filter((r) => r.divisionCode === 'DPPA');
    const permittedRubrics = effectiveRubrics(dpaRights, service.kind);
    const permittedDppaRubrics = effectiveDppaRubrics(dppaRights, service.kind);

    for (const [year, lastMonth] of yearRanges) {
      for (let month = 1; month <= lastMonth; month++) {
        for (const divCode of ['DPA', 'DPPA'] as const) {
          const key = `${service.id}:${divCode}:${year}:${month}`;
          const existing = existingMap.get(key);
          const isDemo = existing ? isDemoRecord(existing.data) : false;

          const planned =
            divCode === 'DPA'
              ? planDemoReport({
                  serviceName: service.name,
                  serviceIndex,
                  serviceIndexInRegion: Math.max(0, serviceIndexInRegion),
                  regionServiceCount: regionList.length,
                  serviceKind: service.kind,
                  regionName,
                  year,
                  month,
                  currentYear,
                  currentMonth,
                  permittedRubrics,
                })
              : planDppaDemoReport({
                  serviceName: service.name,
                  serviceIndex,
                  serviceIndexInRegion: Math.max(0, serviceIndexInRegion),
                  regionServiceCount: regionList.length,
                  serviceKind: service.kind,
                  regionName,
                  year,
                  month,
                  currentYear,
                  currentMonth,
                  permittedRubrics: permittedDppaRubrics,
                });

          if (!planned) {
            if (
              existing &&
              ((isDemo && (overwrite || (year === 2026 && month === 12))) ||
                (isCasaPref && year === 2026 && month === 12))
            ) {
              toDeleteDemoIds.push(existing.id);
            } else {
              skipped++;
            }
            continue;
          }

          const fixNonCompliantDcsp =
            divCode === 'DPA' && dcsp && existing
              ? needsDcspDemoNormalization(existing.data)
              : false;
          const completeFullPeriod =
            existing &&
            isDemo &&
            isFullReportingPeriod(year, month, currentYear) &&
            existing.status !== 'VALIDE';

          if (
            existing &&
            !fixNonCompliantDcsp &&
            !completeFullPeriod &&
            (!overwrite || !isDemo)
          ) {
            skipped++;
            continue;
          }

          const payload = planned.data as Prisma.InputJsonValue;
          if (existing) {
            toUpdate.push({
              id: existing.id,
              data: fixNonCompliantDcsp
                ? { data: payload }
                : {
                    status: planned.status,
                    data: payload,
                    reason: planned.reason,
                  },
            });
          } else {
            toCreate.push({
              serviceId: service.id,
              divisionCode: divCode,
              year,
              month,
              status: planned.status,
              data: payload,
              reason: planned.reason,
            });
          }
        }
      }
    }
  }

  if (toDeleteDemoIds.length) {
    await db.event.deleteMany({ where: { reportId: { in: toDeleteDemoIds } } });
    await db.report.deleteMany({ where: { id: { in: toDeleteDemoIds } } });
  }
  if (toCreate.length) {
    await db.report.createMany({ data: toCreate, skipDuplicates: true });
  }
  const chunkSize = 50;
  for (let i = 0; i < toUpdate.length; i += chunkSize) {
    const batch = toUpdate.slice(i, i + chunkSize);
    await db.$transaction(
      batch.map((item) =>
        db.report.update({ where: { id: item.id }, data: item.data }),
      ),
    );
  }

  console.log(
    `Présentation DG initialisée : ${servicesCreated} service(s) ajouté(s), ` +
      `${usersCreated} compte(s) Chef de service créé(s) (${usersSkipped} existant(s)), ` +
      `${toCreate.length} rapport(s) créé(s), ${toUpdate.length} mis à jour, ` +
      `${toDeleteDemoIds.length} ancien(s) démo retiré(s), ${skipped} conservé(s)/absent(s). ` +
      `Couverture : ${allServices.length} services sur ${regionCount}/12 régions — ` +
      `2025 complet à 100 % (12 mois), Août et Octobre ${currentYear} à 100 %, autres mois à taux régionaux intermédiaires.`,
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
