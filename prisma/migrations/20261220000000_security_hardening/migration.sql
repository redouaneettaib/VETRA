-- Security hardening migration (VETRA Audit Constats 1, 4, 6, 7, 11, 14)
-- Adds revocable session version, mandatory password change flag, DB-backed account lockout,
-- verified pending email changes, structured audit log fields, and append-only audit guard.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "sessionVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pendingEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingEmailTokenHash" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingEmailExpiresAt" TIMESTAMP(3);

ALTER TABLE "Event"
  ADD COLUMN IF NOT EXISTS "ipAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "targetUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

-- Enforce RESTRICT on Event.userId so users with audit history can never be hard-deleted
ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_userId_fkey";
ALTER TABLE "Event"
  ADD CONSTRAINT "Event_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_reportId_fkey";
ALTER TABLE "Event"
  ADD CONSTRAINT "Event_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "Event_action_createdAt_idx" ON "Event"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "Event_userId_createdAt_idx" ON "Event"("userId", "createdAt");

-- Append-only guard on audit log table: prevents UPDATE or DELETE on "Event"
CREATE OR REPLACE FUNCTION vetra_prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit log table "Event" is append-only (UPDATE and DELETE are prohibited).';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS event_append_only_guard ON "Event";
CREATE TRIGGER event_append_only_guard
  BEFORE UPDATE OR DELETE ON "Event"
  FOR EACH ROW
  EXECUTE FUNCTION vetra_prevent_audit_mutation();
