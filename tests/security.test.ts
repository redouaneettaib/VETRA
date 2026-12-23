import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import {
  getClientIp,
  isExternalAiAllowed,
  isOtpMandatoryForRole,
  SlidingWindowLimiter,
  validatePasswordStrength,
  verifyCsrfOrigin,
} from '../src/lib/security';
import { ensureDcspDemoReportsNormalized } from '../src/lib/demo-dcsp';

describe('Security hardening controls', () => {
  it('ignores client-spoofed first X-Forwarded-For entry and prefers X-Real-IP or last proxy hop', () => {
    const withRealIp = new NextRequest('https://vetra.onssa.gov.ma/api/login', {
      headers: {
        'x-forwarded-for': '1.2.3.4, 203.0.113.42',
        'x-real-ip': '203.0.113.99',
      },
    });
    expect(getClientIp(withRealIp)).toBe('203.0.113.99');

    const withSpoofedXff = new NextRequest('https://vetra.onssa.gov.ma/api/login', {
      headers: {
        'x-forwarded-for': '198.51.100.1, 10.0.0.5, 203.0.113.77',
      },
    });
    expect(getClientIp(withSpoofedXff)).toBe('203.0.113.77');
  });

  it('rejects spoofed X-Forwarded-Host and missing Origin on production POST requests (CSRF)', () => {
    const env = {
      NODE_ENV: 'production' as const,
      APP_URL: 'https://vetra.onssa.gov.ma',
    };

    // Attacker tries to spoof X-Forwarded-Host to match evil Origin
    const spoofed = new NextRequest('https://vetra.onssa.gov.ma/api/admin', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        'x-forwarded-host': 'evil.example',
      },
    });
    expect(verifyCsrfOrigin(spoofed, env, false).ok).toBe(false);

    // Missing Origin and non-same-origin Sec-Fetch-Site must be blocked in production
    const missingOrigin = new NextRequest('https://vetra.onssa.gov.ma/api/admin', {
      method: 'POST',
    });
    expect(verifyCsrfOrigin(missingOrigin, env, false).ok).toBe(false);

    // Legitimate same-origin request matching APP_URL succeeds
    const legitimate = new NextRequest('https://vetra.onssa.gov.ma/api/admin', {
      method: 'POST',
      headers: {
        origin: 'https://vetra.onssa.gov.ma',
        'sec-fetch-site': 'same-origin',
      },
    });
    expect(verifyCsrfOrigin(legitimate, env, false).ok).toBe(true);

    // Same-origin Sec-Fetch-Site without Origin also succeeds
    const sameOriginFetch = new NextRequest('https://vetra.onssa.gov.ma/api/logout', {
      method: 'POST',
      headers: {
        'sec-fetch-site': 'same-origin',
      },
    });
    expect(verifyCsrfOrigin(sameOriginFetch, env, false).ok).toBe(true);
  });

  it('enforces strong password policy and rejects common/weak/personal passwords', () => {
    expect(validatePasswordStrength('short1A!').ok).toBe(false);
    expect(validatePasswordStrength('Password1234!').ok).toBe(false);
    expect(validatePasswordStrength('Admin1234567!').ok).toBe(false);
    expect(validatePasswordStrength('Onssa2026!@#').ok).toBe(false);
    expect(validatePasswordStrength('abcdefghijkl').ok).toBe(false); // only 1 class
    expect(
      validatePasswordStrength('KarimBenali2026!', {
        email: 'karim.benali@onssa.gov.ma',
        firstName: 'Karim',
        name: 'Benali',
      }).ok,
    ).toBe(false);

    expect(
      validatePasswordStrength('M4r0c#Sante_9xQ!', {
        email: 'agent@onssa.gov.ma',
        firstName: 'Youssef',
        name: 'Alami',
      }).ok,
    ).toBe(true);
  });

  it('disables OTP for ADMIN_NATIONAL and mandates OTP in production for central direction roles', () => {
    const prodDisabledOtp = {
      NODE_ENV: 'production' as const,
      REQUIRE_LOGIN_OTP: 'false',
    };
    expect(isOtpMandatoryForRole('ADMIN_NATIONAL', prodDisabledOtp)).toBe(false);
    expect(isOtpMandatoryForRole('DIRECTION_CENTRALE', prodDisabledOtp)).toBe(true);
    expect(isOtpMandatoryForRole('DIRECTION_DPPA', prodDisabledOtp)).toBe(true);
    expect(isOtpMandatoryForRole('DIRECTION_DCA', prodDisabledOtp)).toBe(true);
    expect(isOtpMandatoryForRole('CHEF_SERVICE', prodDisabledOtp)).toBe(false);

    const prodDefaultOtp = { NODE_ENV: 'production' as const };
    expect(isOtpMandatoryForRole('ADMIN_NATIONAL', prodDefaultOtp)).toBe(false);
    expect(isOtpMandatoryForRole('CHEF_SERVICE', prodDefaultOtp)).toBe(true);
  });

  it('blocks external Gemini AI in production unless ENABLE_EXTERNAL_AI=true AND GEMINI_API_KEY are set', () => {
    expect(
      isExternalAiAllowed(
        { NODE_ENV: 'production', GEMINI_API_KEY: 'test-key' },
        false,
      ).allowed,
    ).toBe(false);
    expect(
      isExternalAiAllowed(
        {
          NODE_ENV: 'production',
          GEMINI_API_KEY: 'test-key',
          ENABLE_EXTERNAL_AI: 'false',
        },
        false,
      ).allowed,
    ).toBe(false);
    expect(
      isExternalAiAllowed(
        {
          NODE_ENV: 'production',
          GEMINI_API_KEY: 'test-key',
          ENABLE_EXTERNAL_AI: 'true',
        },
        false,
      ).allowed,
    ).toBe(true);
    expect(
      isExternalAiAllowed(
        {
          NODE_ENV: 'production',
          GEMINI_API_KEY: '',
          ENABLE_EXTERNAL_AI: 'true',
        },
        false,
      ).allowed,
    ).toBe(false);
  });

  it('enforces sliding window rate limits accurately', () => {
    const limiter = new SlidingWindowLimiter(60_000, 3);
    const base = 1_700_000_000_000;
    expect(limiter.isLimited('ip:1.1.1.1', base)).toBe(false);
    limiter.record('ip:1.1.1.1', base);
    limiter.record('ip:1.1.1.1', base + 1000);
    expect(limiter.isLimited('ip:1.1.1.1', base + 2000)).toBe(false);
    limiter.record('ip:1.1.1.1', base + 2000);
    expect(limiter.isLimited('ip:1.1.1.1', base + 3000)).toBe(true);
    // Different key is unaffected
    expect(limiter.isLimited('ip:2.2.2.2', base + 3000)).toBe(false);
    // Window expires after 60s
    expect(limiter.isLimited('ip:1.1.1.1', base + 61_000)).toBe(false);
  });

  it('never executes demo DCSP normalization when DEMO_MODE is not explicitly true', async () => {
    const originalDemoMode = process.env.DEMO_MODE;
    delete process.env.DEMO_MODE;
    let queried = false;
    const fakeDb = {
      service: {
        findMany: async () => {
          queried = true;
          return [];
        },
      },
    };
    try {
      const updated = await ensureDcspDemoReportsNormalized(fakeDb as never);
      expect(updated).toBe(0);
      expect(queried).toBe(false);
    } finally {
      if (originalDemoMode !== undefined) {
        process.env.DEMO_MODE = originalDemoMode;
      }
    }
  });
});
