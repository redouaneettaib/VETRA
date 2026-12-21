-- One-time production data reset (executes exactly once via Prisma _prisma_migrations).
-- Clears all pre-production / demo reports, audit events, OTP codes, and @vetra.local
-- non-admin demo accounts while preserving the official ONSSA organizational catalog
-- (12 regions, 12 divisions, 76 veterinary services, RubricRight) and ADMIN_NATIONAL accounts.

-- 1. Temporarily remove the append-only audit guard trigger so historical test/demo events can be purged
DROP TRIGGER IF EXISTS event_append_only_guard ON "Event";

-- 2. Wipe all transient / reporting / demo operational data
DELETE FROM "Otp";
DELETE FROM "Event";
DELETE FROM "Report";

-- 3. Remove seeded @vetra.local demo accounts while strictly preserving ADMIN_NATIONAL and real ONSSA accounts
DELETE FROM "User"
WHERE "role" <> 'ADMIN_NATIONAL'
  AND lower("email") LIKE '%@vetra.local';

-- 4. Reset transient lockout and pending email verification flags on preserved accounts
UPDATE "User"
SET
  "failedLoginAttempts" = 0,
  "lockedUntil" = NULL,
  "pendingEmail" = NULL,
  "pendingEmailTokenHash" = NULL,
  "pendingEmailExpiresAt" = NULL;

-- 5. Immediately restore the append-only audit guard trigger on "Event"
CREATE OR REPLACE FUNCTION vetra_prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit log table "Event" is append-only (UPDATE and DELETE are prohibited).';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER event_append_only_guard
  BEFORE UPDATE OR DELETE ON "Event"
  FOR EACH ROW
  EXECUTE FUNCTION vetra_prevent_audit_mutation();
