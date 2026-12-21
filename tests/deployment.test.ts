import { describe, expect, it } from 'vitest';
import { shouldUseSecureCookie } from '../src/lib/auth';
import { GET as healthGet } from '../src/app/api/health/route';

describe('Linux server deployment readiness', () => {
  it('enforces Secure cookies unconditionally in production and allows dev localhost HTTP', () => {
    expect(shouldUseSecureCookie({ NODE_ENV: 'production' }, false)).toBe(true);
    // HTTP-only production mode is prohibited even if COOKIE_SECURE=false is set
    expect(
      shouldUseSecureCookie(
        { NODE_ENV: 'production', COOKIE_SECURE: 'false' },
        false,
      ),
    ).toBe(true);
    expect(shouldUseSecureCookie({ NODE_ENV: 'development' }, false)).toBe(false);
    expect(
      shouldUseSecureCookie(
        { NODE_ENV: 'development', COOKIE_SECURE: 'true' },
        false,
      ),
    ).toBe(true);
    expect(
      shouldUseSecureCookie(
        { NODE_ENV: 'development', COOKIE_SECURE: 'false' },
        true,
      ),
    ).toBe(true);
  });

  it('returns 200 OK from /api/health in preview mode', async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.mode).toBe('preview');
    expect(body.database).toBe('preview');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('tracks preview session version across logout and admin account switches', async () => {
    const {
      previewGetActiveUser,
      previewSessionVersion,
      previewSetActiveUser,
    } = await import('../src/lib/preview-store');

    const v1 = previewSetActiveUser('usr-chef-casa');
    expect(previewSessionVersion()).toBe(v1);
    expect(previewGetActiveUser()?.id).toBe('usr-chef-casa');

    const v2 = previewSetActiveUser(null);
    expect(v2).toBeGreaterThan(v1);
    expect(previewGetActiveUser()).toBeNull();

    const v3 = previewSetActiveUser('usr-admin');
    expect(v3).toBeGreaterThan(v2);
    expect(previewGetActiveUser()?.role).toBe('ADMIN_NATIONAL');

    previewSetActiveUser(null);
  });

  it('returns an identical error message for wrong password, unknown email, and disabled account (anti-enumeration)', async () => {
    const { NextRequest } = await import('next/server');
    const { handlePreviewRoute } = await import('../src/lib/preview-api');
    const { getPreviewStore } = await import('../src/lib/preview-store');

    const req = new NextRequest('http://127.0.0.1:3000/api/login', {
      method: 'POST',
    });

    const wrongPw = await handlePreviewRoute(req, 'POST', 'login', {
      email: 'admin@vetra.local',
      password: 'abc',
    });
    expect(wrongPw.status).toBe(401);
    const wrongPwBody = await wrongPw.json();
    expect(wrongPwBody.error).toBe('Identifiants incorrects.');

    const unknownEmail = await handlePreviewRoute(req, 'POST', 'login', {
      email: 'inconnu@onssa.gov.ma',
      password: 'abc',
    });
    expect(unknownEmail.status).toBe(401);
    const unknownEmailBody = await unknownEmail.json();
    expect(unknownEmailBody.error).toBe(wrongPwBody.error);

    const store = getPreviewStore();
    const target = store.users.find((u) => u.email === 'dr.casa@vetra.local')!;
    target.active = false;
    try {
      const disabled = await handlePreviewRoute(req, 'POST', 'login', {
        email: target.email,
        password: 'abc',
      });
      expect(disabled.status).toBe(401);
      const disabledBody = await disabled.json();
      expect(disabledBody.error).toBe(wrongPwBody.error);
    } finally {
      target.active = true;
    }
  });

  it('includes scripts/sync-schema-safe.mjs and prisma CLI dependencies in the hardened Docker runtime for db:predeploy', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = process.cwd();

    const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
    const dockerignore = fs.readFileSync(path.join(root, '.dockerignore'), 'utf8');
    const pkg = JSON.parse(
      fs.readFileSync(path.join(root, 'package.json'), 'utf8'),
    );

    expect(dockerignore).toContain('scripts/*');
    expect(dockerignore).toContain('!scripts/sync-schema-safe.mjs');
    expect(dockerignore).toContain('!scripts/reset-production-db.mjs');
    expect(dockerfile).toContain(
      'COPY scripts/sync-schema-safe.mjs ./scripts/sync-schema-safe.mjs',
    );
    expect(dockerfile).toContain(
      'COPY --from=builder --chown=node:node /app/scripts/sync-schema-safe.mjs ./scripts/sync-schema-safe.mjs',
    );
    expect(dockerfile).toContain(
      'COPY --from=builder --chown=node:node /app/scripts/reset-production-db.mjs ./scripts/reset-production-db.mjs',
    );
    expect(pkg.dependencies?.prisma).toBeTruthy();
    expect(pkg.devDependencies?.prisma).toBeUndefined();
    expect(pkg.scripts?.['db:reset:prod']).toBe(
      'node scripts/reset-production-db.mjs',
    );
    expect(fs.existsSync(path.join(root, 'scripts/sync-schema-safe.mjs'))).toBe(
      true,
    );
    expect(
      fs.existsSync(path.join(root, 'scripts/reset-production-db.mjs')),
    ).toBe(true);

    const resetMigration = fs.readFileSync(
      path.join(
        root,
        'prisma/migrations/20261221000000_production_data_reset/migration.sql',
      ),
      'utf8',
    );
    expect(resetMigration).toContain('DELETE FROM "Otp";');
    expect(resetMigration).toContain('DELETE FROM "Event";');
    expect(resetMigration).toContain('DELETE FROM "Report";');
    expect(resetMigration).toContain("WHERE \"role\" <> 'ADMIN_NATIONAL'");
    expect(resetMigration).toContain('CREATE TRIGGER event_append_only_guard');
  });
});
