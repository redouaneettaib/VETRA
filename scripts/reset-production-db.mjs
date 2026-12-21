/**
 * Réinitialisation complète des données applicatives pour mise en production ONSSA.
 *
 * Conserve :
 *  - Les 12 régions, 12 divisions régionales, 76 services vétérinaires officiels (71 SV + 5 DCSP)
 *    et leurs droits par rubrique (RubricRight).
 *  - Les comptes ADMIN_NATIONAL (et par défaut tous les comptes réels hors @vetra.local).
 *
 * Supprime :
 *  - Tous les rapports (Report) DPA et DPPA
 *  - Tous les journaux d'audit de recette/démo (Event)
 *  - Tous les codes OTP (Otp)
 *  - Les comptes fictifs @vetra.local non-administrateurs
 *    (ou TOUS les comptes non-ADMIN_NATIONAL si --purge-non-admin-users est passé)
 *
 * Usage :
 *   npm run db:reset:prod -- --confirm=RESET_PRODUCTION
 *   npm run db:reset:prod -- --confirm=RESET_PRODUCTION --purge-non-admin-users
 */
import { PrismaClient } from '@prisma/client';

const args = new Set(process.argv.slice(2));
const confirmed = args.has('--confirm=RESET_PRODUCTION');
const purgeAllNonAdmin = args.has('--purge-non-admin-users');

if (!confirmed) {
  console.error(
    '[vetra] Opération annulée : passez explicitement --confirm=RESET_PRODUCTION pour réinitialiser la base de production.',
  );
  process.exit(1);
}

if (!process.env.DATABASE_URL?.trim()) {
  console.error('[vetra] DATABASE_URL non configurée.');
  process.exit(1);
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const adminCount = await prisma.user.count({
      where: { role: 'ADMIN_NATIONAL', active: true },
    });
    if (adminCount === 0) {
      console.warn(
        '[vetra] Attention : aucun compte ADMIN_NATIONAL actif détecté. Pensez à exécuter `npm run db:seed` avec SEED_ADMIN_EMAIL et SEED_ADMIN_PASSWORD.',
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS event_append_only_guard ON "Event"`,
      );

      const deletedOtps = await tx.otp.deleteMany({});
      const deletedEvents = await tx.event.deleteMany({});
      const deletedReports = await tx.report.deleteMany({});

      const deletedUsers = purgeAllNonAdmin
        ? await tx.user.deleteMany({
            where: { role: { not: 'ADMIN_NATIONAL' } },
          })
        : await tx.user.deleteMany({
            where: {
              role: { not: 'ADMIN_NATIONAL' },
              email: { endsWith: '@vetra.local', mode: 'insensitive' },
            },
          });

      await tx.user.updateMany({
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          pendingEmail: null,
          pendingEmailTokenHash: null,
          pendingEmailExpiresAt: null,
        },
      });

      await tx.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION vetra_prevent_audit_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
          RAISE EXCEPTION 'Audit log table "Event" is append-only (UPDATE and DELETE are prohibited).';
        END;
        $$ LANGUAGE plpgsql;
      `);
      await tx.$executeRawUnsafe(`
        CREATE TRIGGER event_append_only_guard
          BEFORE UPDATE OR DELETE ON "Event"
          FOR EACH ROW
          EXECUTE FUNCTION vetra_prevent_audit_mutation();
      `);

      console.log(
        `[vetra] Réinitialisation production terminée : ${deletedReports.count} rapport(s), ${deletedEvents.count} événement(s), ${deletedOtps.count} OTP, ${deletedUsers.count} compte(s) supprimé(s).`,
      );
    });

    const [regions, divisions, services, remainingUsers] = await Promise.all([
      prisma.region.count(),
      prisma.division.count(),
      prisma.service.count(),
      prisma.user.count(),
    ]);
    console.log(
      `[vetra] État conservé : ${regions} régions, ${divisions} divisions, ${services} services officiels, ${remainingUsers} compte(s) utilisateur(s).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[vetra] Erreur lors de la réinitialisation production :', err);
  process.exit(1);
});
