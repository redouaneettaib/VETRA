import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  OFFICIAL_DCSP_SERVICES,
  OFFICIAL_VETERINARY_SERVICES,
  PRESENTATION_SERVICES,
} from '../src/lib/demo-presentation';
import { ensureOfficialCatalogSynced } from '../src/lib/org-sync';
import { validatePasswordStrength } from '../src/lib/security';

const db = new PrismaClient();

async function main() {
  await ensureOfficialCatalogSynced(db);

  const email = process.env.SEED_ADMIN_EMAIL || 'admin@vetra.local';
  const pw = process.env.SEED_ADMIN_PASSWORD || '';
  const pwCheck = validatePasswordStrength(pw, { email });
  if (!pwCheck.ok) {
    throw Error(
      `SEED_ADMIN_PASSWORD non conforme : ${pwCheck.error}`,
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
