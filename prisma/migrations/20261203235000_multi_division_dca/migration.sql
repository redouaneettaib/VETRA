-- Migration non destructive : évolution vers l'architecture multidivisionnelle (DCA / DPA / DPPA)
-- À exécuter explicitement sur la base PostgreSQL cible lors du déploiement validé (aucune perte de données DPA).

-- 1. Ajout des nouveaux rôles nationaux dans l'énumération Role
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DIRECTION_DPPA';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DIRECTION_DCA';

-- 2. Création de l'énumération CentralDivision
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CentralDivision') THEN
    CREATE TYPE "CentralDivision" AS ENUM ('DPA', 'DPPA');
  END IF;
END
$$;

-- 3. Paramétrage optionnel des divisions et droits DCA par utilisateur
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "allowedDivisions" JSONB,
  ADD COLUMN IF NOT EXISTS "dcaCanValidate" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "dcaCanRevoke" BOOLEAN NOT NULL DEFAULT false;

-- 4. Cloisonnement des droits de rubriques par division centrale (toutes les lignes existantes deviennent DPA)
ALTER TABLE "RubricRight"
  ADD COLUMN IF NOT EXISTS "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA';

ALTER TABLE "RubricRight" DROP CONSTRAINT IF EXISTS "RubricRight_pkey";
ALTER TABLE "RubricRight"
  ADD CONSTRAINT "RubricRight_pkey" PRIMARY KEY ("serviceId", "divisionCode", "rubricId");

-- 5. Cloisonnement des rapports mensuels par division centrale (tous les rapports historiques restent DPA)
ALTER TABLE "Report"
  ADD COLUMN IF NOT EXISTS "divisionCode" "CentralDivision" NOT NULL DEFAULT 'DPA';

DROP INDEX IF EXISTS "Report_serviceId_year_month_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Report_serviceId_divisionCode_year_month_key"
  ON "Report" ("serviceId", "divisionCode", "year", "month");

CREATE INDEX IF NOT EXISTS "Report_divisionCode_year_month_idx"
  ON "Report" ("divisionCode", "year", "month");
