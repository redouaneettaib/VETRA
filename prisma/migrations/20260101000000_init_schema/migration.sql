-- Baseline idempotent schema creation for fresh PostgreSQL deployments.
-- Safe to run on both brand-new databases and pre-existing databases.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'Role') THEN
    CREATE TYPE "Role" AS ENUM (
      'ADMIN_NATIONAL',
      'CHEF_SERVICE',
      'CHEF_DIVISION',
      'DIRECTEUR_DCSP',
      'DIRECTEUR_REGIONAL',
      'DIRECTION_CENTRALE',
      'DIRECTION_DPPA',
      'DIRECTION_DCA'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CentralDivision') THEN
    CREATE TYPE "CentralDivision" AS ENUM ('DPA', 'DPPA');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'Kind') THEN
    CREATE TYPE "Kind" AS ENUM ('PROVINCIAL', 'FRONTALIER');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'Status') THEN
    CREATE TYPE "Status" AS ENUM ('BROUILLON', 'SOUMIS', 'REVOQUE', 'CORRIGE', 'VALIDE');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "Region" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  CONSTRAINT "Region_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Region_name_key" ON "Region"("name");

CREATE TABLE IF NOT EXISTS "Division" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "regionId" TEXT NOT NULL,
  CONSTRAINT "Division_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Division_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Division_regionId_key" ON "Division"("regionId");

CREATE TABLE IF NOT EXISTS "Service" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "Kind" NOT NULL,
  "divisionId" TEXT NOT NULL,
  CONSTRAINT "Service_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Service_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Service_divisionId_name_key" ON "Service"("divisionId", "name");

CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "role" "Role" NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "regionId" TEXT,
  "divisionId" TEXT,
  "serviceId" TEXT,
  "allowedDivisions" JSONB,
  "dcaCanValidate" BOOLEAN NOT NULL DEFAULT false,
  "dcaCanRevoke" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "User_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "User_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "User_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");

CREATE TABLE IF NOT EXISTS "RubricRight" (
  "serviceId" TEXT NOT NULL,
  "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA',
  "rubricId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "RubricRight_pkey" PRIMARY KEY ("serviceId", "divisionCode", "rubricId"),
  CONSTRAINT "RubricRight_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Report" (
  "id" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA',
  "year" INTEGER NOT NULL,
  "month" INTEGER NOT NULL,
  "status" "Status" NOT NULL DEFAULT 'BROUILLON',
  "data" JSONB NOT NULL DEFAULT '{}',
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Report_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Report_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Report_serviceId_divisionCode_year_month_key" ON "Report"("serviceId", "divisionCode", "year", "month");
CREATE INDEX IF NOT EXISTS "Report_divisionCode_year_month_idx" ON "Report"("divisionCode", "year", "month");

CREATE TABLE IF NOT EXISTS "Event" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reportId" TEXT,
  "action" TEXT NOT NULL,
  "oldStatus" "Status",
  "newStatus" "Status",
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Event_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Event_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Otp" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "hash" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Otp_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Otp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
