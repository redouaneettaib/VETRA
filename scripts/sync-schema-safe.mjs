import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const BASELINE_MIGRATIONS = [
  '20260101000000_init_schema',
  '20261203235000_multi_division_dca',
];

function baselineHistoricalMigrations() {
  const prismaCli = path.resolve(
    process.cwd(),
    'node_modules',
    'prisma',
    'build',
    'index.js',
  );
  for (const migration of BASELINE_MIGRATIONS) {
    console.log(`[vetra] Baselining historical migration: ${migration}`);
    execFileSync(
      process.execPath,
      [prismaCli, 'migrate', 'resolve', '--applied', migration],
      { stdio: 'inherit' },
    );
  }
}

async function run() {
  if (!process.env.DATABASE_URL) {
    console.log('[vetra] DATABASE_URL not set; skipping pre-deploy schema check.');
    return;
  }

  const prisma = new PrismaClient();
  let needsBaseline = false;

  try {
    const tables = await prisma.$queryRawUnsafe(`
      SELECT
        to_regclass(format('%I.%I', current_schema(), 'Report'))::text AS report_tbl,
        to_regclass(format('%I.%I', current_schema(), 'RubricRight'))::text AS right_tbl,
        to_regclass(format('%I.%I', current_schema(), 'User'))::text AS user_tbl,
        to_regclass(format('%I.%I', current_schema(), '_prisma_migrations'))::text AS migrations_tbl
    `);
    const row = Array.isArray(tables) ? tables[0] : null;
    if (!row || !row.report_tbl || !row.right_tbl || !row.user_tbl) {
      console.log(
        '[vetra] Fresh database detected; prisma migrate deploy will initialize tables.',
      );
      return;
    }

    if (row.migrations_tbl) {
      console.log(
        '[vetra] Prisma migration history already present; deferring to prisma migrate deploy.',
      );
      return;
    }

    console.log(
      '[vetra] Pre-migration PostgreSQL schema detected; applying non-destructive multi-division updates and preparing migration baseline...',
    );

    // 1. Enum values (must run outside explicit transaction blocks)
    await prisma.$executeRawUnsafe(
      `ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DIRECTION_DPPA'`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DIRECTION_DCA'`,
    );
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'CentralDivision'
            AND n.nspname = current_schema()
        ) THEN
          CREATE TYPE "CentralDivision" AS ENUM ('DPA', 'DPPA');
        END IF;
      END
      $$;
    `);

    // 2. User columns
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "allowedDivisions" JSONB`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dcaCanValidate" BOOLEAN NOT NULL DEFAULT false`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dcaCanRevoke" BOOLEAN NOT NULL DEFAULT false`,
    );

    // 3. RubricRight composite PK update (only if divisionCode is not yet present)
    const rightCols = await prisma.$queryRawUnsafe(`
      SELECT 1 AS ok
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'RubricRight'
        AND column_name = 'divisionCode'
      LIMIT 1
    `);
    if (!Array.isArray(rightCols) || rightCols.length === 0) {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "RubricRight" ADD COLUMN "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA'`,
      );
      const pkRows = await prisma.$queryRawUnsafe(`
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = to_regclass(format('%I.%I', current_schema(), 'RubricRight'))
          AND contype = 'p'
      `);
      for (const pk of Array.isArray(pkRows) ? pkRows : []) {
        const name = String(pk.conname || '').replace(/"/g, '""');
        if (name) {
          await prisma.$executeRawUnsafe(
            `ALTER TABLE "RubricRight" DROP CONSTRAINT IF EXISTS "${name}"`,
          );
        }
      }
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "RubricRight" ADD CONSTRAINT "RubricRight_pkey" PRIMARY KEY ("serviceId", "divisionCode", "rubricId")`,
      );
    }

    // 4. Report divisionCode + unique index update (only if divisionCode is not yet present)
    const reportCols = await prisma.$queryRawUnsafe(`
      SELECT 1 AS ok
      FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'Report'
        AND column_name = 'divisionCode'
      LIMIT 1
    `);
    if (!Array.isArray(reportCols) || reportCols.length === 0) {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "Report" ADD COLUMN "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA'`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "Report" DROP CONSTRAINT IF EXISTS "Report_serviceId_year_month_key"`,
      );
      await prisma.$executeRawUnsafe(
        `DROP INDEX IF EXISTS "Report_serviceId_year_month_key"`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE UNIQUE INDEX IF NOT EXISTS "Report_serviceId_divisionCode_year_month_key" ON "Report" ("serviceId", "divisionCode", "year", "month")`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "Report_divisionCode_year_month_idx" ON "Report" ("divisionCode", "year", "month")`,
      );
    }

    needsBaseline = true;
    console.log('[vetra] Non-destructive multi-division schema sync completed.');
  } finally {
    await prisma.$disconnect();
  }

  if (needsBaseline) {
    baselineHistoricalMigrations();
  }
}

run().catch((err) => {
  console.error('[vetra] Pre-deploy schema sync error:', err);
  process.exit(1);
});
