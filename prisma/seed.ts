import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  OFFICIAL_DCSP_SERVICES,
  OFFICIAL_VETERINARY_SERVICES,
  PRESENTATION_SERVICES,
  REGION_NAMES,
} from '../src/lib/demo-presentation';
import { defaultRubricsForKind, rubricIds } from '../src/lib/forms';

const db = new PrismaClient();

async function main() {
  const divisionByRegionName = new Map<string, string>();
  for (const name of REGION_NAMES) {
    const region = await db.region.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    const division = await db.division.upsert({
      where: { regionId: region.id },
      create: { name: 'Division vétérinaire — ' + name, regionId: region.id },
      update: {},
    });
    divisionByRegionName.set(name, division.id);
  }

  for (const seed of PRESENTATION_SERVICES) {
    const divisionId = divisionByRegionName.get(seed.regionName);
    if (!divisionId) continue;
    const service = await db.service.upsert({
      where: { divisionId_name: { divisionId, name: seed.name } },
      create: { name: seed.name, kind: seed.kind, divisionId },
      update: {},
    });
    const enabledSet = new Set(defaultRubricsForKind(seed.kind));
    for (const rubricId of rubricIds) {
      await db.rubricRight.upsert({
        where: { serviceId_rubricId: { serviceId: service.id, rubricId } },
        create: {
          serviceId: service.id,
          rubricId,
          enabled: enabledSet.has(rubricId),
        },
        update: {},
      });
    }
  }

  const email = process.env.SEED_ADMIN_EMAIL || 'admin@vetra.local';
  const pw = process.env.SEED_ADMIN_PASSWORD;
  if (!pw || pw.length < 12) {
    throw Error(
      'Définir SEED_ADMIN_PASSWORD (12 caractères min.) pour créer le compte administrateur',
    );
  }
  await db.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: 'Administrateur',
      firstName: 'National',
      role: 'ADMIN_NATIONAL',
      passwordHash: await bcrypt.hash(pw, 12),
      verified: true,
    },
  });
  console.log(
    `12 régions, 12 divisions, ${OFFICIAL_VETERINARY_SERVICES.length} SV territoriaux + ${OFFICIAL_DCSP_SERVICES.length} SV frontaliers DCSP (${PRESENTATION_SERVICES.length} services) et administrateur initialisés.`,
  );
}

main().finally(() => db.$disconnect());
