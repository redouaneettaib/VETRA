import { describe, expect, it } from 'vitest';
import { shouldUseSecureCookie } from '../src/lib/auth';
import { GET as healthGet } from '../src/app/api/health/route';

describe('Linux server deployment readiness', () => {
  it('defaults to Secure cookies in production and allows explicit LAN override', () => {
    expect(shouldUseSecureCookie({ NODE_ENV: 'production' }, false)).toBe(true);
    expect(shouldUseSecureCookie({ NODE_ENV: 'development' }, false)).toBe(false);
    expect(
      shouldUseSecureCookie(
        { NODE_ENV: 'production', COOKIE_SECURE: 'false' },
        false,
      ),
    ).toBe(false);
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
});
