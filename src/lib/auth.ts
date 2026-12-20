import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { db } from './prisma';
import type { User } from '@prisma/client';
import {
  isPreviewMode,
  previewAllowedServices,
  previewFindUserById,
  previewGetActiveUser,
  previewSessionVersion,
  previewSetActiveUser,
} from './preview-store';
import { isNationalScopeRole } from './divisions';
import {
  getSessionIdleSeconds,
  SESSION_ABSOLUTE_SECONDS,
} from './security';

const globalForPreviewSecret = globalThis as unknown as {
  __vetraPreviewSessionSecret?: string;
};

function getPreviewSessionSecret(): string {
  if (!globalForPreviewSecret.__vetraPreviewSessionSecret) {
    globalForPreviewSecret.__vetraPreviewSessionSecret = crypto
      .randomBytes(32)
      .toString('hex');
  }
  return globalForPreviewSecret.__vetraPreviewSessionSecret;
}

const key = () => {
  const s =
    process.env.SESSION_SECRET ||
    (isPreviewMode() ? getPreviewSessionSecret() : '');
  if (!s || s.length < 32)
    throw Error('SESSION_SECRET doit contenir 32 caractères minimum');
  return new TextEncoder().encode(s);
};

/**
 * Politique Secure des cookies de session :
 * - En production (NODE_ENV=production), HTTPS est obligatoire (Secure=true).
 * - En développement local, COOKIE_SECURE peut être surchargé.
 */
export function shouldUseSecureCookie(
  env: NodeJS.ProcessEnv = process.env,
  preview = isPreviewMode(),
): boolean {
  if (preview) return true;
  if (env.NODE_ENV === 'production') return true;
  const override = env.COOKIE_SECURE?.trim().toLowerCase();
  if (override === 'false') return false;
  if (override === 'true') return true;
  return false;
}

export function sessionCookieOptions(preview: boolean, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: preview ? ('none' as const) : ('strict' as const),
    secure: shouldUseSecureCookie(process.env, preview),
    path: '/',
    maxAge,
    ...(preview ? { partitioned: true } : {}),
  };
}

export async function setSession(
  id: string,
  options?: { sessionVersion?: number; absExp?: number },
) {
  const preview = isPreviewMode();
  const nowSec = Math.floor(Date.now() / 1000);
  const idleSec = getSessionIdleSeconds();
  const absExp = options?.absExp ?? nowSec + SESSION_ABSOLUTE_SECONDS;
  const effectiveExp = Math.min(nowSec + idleSec, absExp);
  const maxAge = Math.max(0, effectiveExp - nowSec);

  if (preview) {
    const ver = previewSetActiveUser(id);
    const token = await new SignJWT({
      sub: id,
      ver,
      sv: options?.sessionVersion ?? 1,
      absExp,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt(nowSec)
      .setExpirationTime(absExp)
      .sign(key());
    (await cookies()).set(
      'vetra_session',
      token,
      sessionCookieOptions(true, SESSION_ABSOLUTE_SECONDS),
    );
    return;
  }

  let sv = options?.sessionVersion;
  if (typeof sv !== 'number') {
    const row = await db.user.findUnique({
      where: { id },
      select: { sessionVersion: true },
    });
    sv = row?.sessionVersion ?? 1;
  }

  const token = await new SignJWT({
    sub: id,
    sv,
    absExp,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(nowSec)
    .setExpirationTime(effectiveExp)
    .sign(key());

  (await cookies()).set(
    'vetra_session',
    token,
    sessionCookieOptions(false, maxAge),
  );
}

export async function clearSession() {
  const preview = isPreviewMode();
  if (preview) previewSetActiveUser(null);
  (await cookies()).set('vetra_session', '', {
    ...sessionCookieOptions(preview, 0),
    expires: new Date(0),
  });
}

export async function revokeUserSessions(userId: string) {
  if (isPreviewMode()) {
    previewSetActiveUser(null);
    return;
  }
  await db.user
    .update({
      where: { id: userId },
      data: { sessionVersion: { increment: 1 } },
    })
    .catch(() => {});
}

export async function currentUser(): Promise<User | null> {
  if (isPreviewMode()) {
    const currentVer = previewSessionVersion();
    try {
      const token = (await cookies()).get('vetra_session')?.value;
      if (token) {
        const { payload } = await jwtVerify(token, key());
        const matchesVersion =
          currentVer === 0 ||
          (typeof payload.ver === 'number' && payload.ver === currentVer);
        if (matchesVersion) {
          const found = previewFindUserById(String(payload.sub));
          if (found?.active) return found;
        }
      }
    } catch {
      // Fallback to active preview session if browser blocks 3P iframe cookies
    }
    return previewGetActiveUser();
  }
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('vetra_session')?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, key());
    const userId = typeof payload.sub === 'string' ? payload.sub : '';
    const tokenSv = typeof payload.sv === 'number' ? payload.sv : null;
    const absExp = typeof payload.absExp === 'number' ? payload.absExp : null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!userId || tokenSv === null) return null;
    if (absExp !== null && nowSec >= absExp) return null;

    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user || !user.active || user.sessionVersion !== tokenSv) {
      return null;
    }

    // Sliding inactivity renewal: refresh JWT when more than 2 minutes have elapsed since iat
    const iat = typeof payload.iat === 'number' ? payload.iat : 0;
    if (nowSec - iat >= 120) {
      try {
        await setSession(user.id, {
          sessionVersion: user.sessionVersion,
          absExp: absExp ?? nowSec + SESSION_ABSOLUTE_SECONDS,
        });
      } catch {
        // Ignore cookie write failures in read-only Server Component contexts
      }
    }

    return user;
  } catch {
    return null;
  }
}

export async function allowedServices(user: User) {
  if (isPreviewMode()) return previewAllowedServices(user);
  if (isNationalScopeRole(user.role))
    return (await db.service.findMany({ select: { id: true } })).map(
      (x) => x.id,
    );
  if (user.role === 'CHEF_SERVICE' || user.role === 'DIRECTEUR_DCSP')
    return user.serviceId ? [user.serviceId] : [];
  if (user.role === 'CHEF_DIVISION')
    return (
      await db.service.findMany({
        where: { divisionId: user.divisionId || '---' },
        select: { id: true },
      })
    ).map((x) => x.id);
  if (user.role === 'DIRECTEUR_REGIONAL')
    return (
      await db.service.findMany({
        where: { division: { regionId: user.regionId || '---' } },
        select: { id: true },
      })
    ).map((x) => x.id);
  return [];
}

export const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
