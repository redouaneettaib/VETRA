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

export function shouldUseSecureCookie(
  env: NodeJS.ProcessEnv = process.env,
  preview = isPreviewMode(),
): boolean {
  if (preview) return true;
  const override = env.COOKIE_SECURE?.trim().toLowerCase();
  if (override === 'false') return false;
  if (override === 'true') return true;
  return env.NODE_ENV === 'production';
}

function sessionCookieOptions(preview: boolean, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: preview ? ('none' as const) : ('lax' as const),
    secure: shouldUseSecureCookie(process.env, preview),
    path: '/',
    maxAge,
    ...(preview ? { partitioned: true } : {}),
  };
}

export async function setSession(id: string) {
  const preview = isPreviewMode();
  const ver = preview ? previewSetActiveUser(id) : undefined;
  const claims = preview ? { sub: id, ver } : { sub: id };
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('12h')
    .sign(key());
  (await cookies()).set('vetra_session', token, sessionCookieOptions(preview, 43200));
}

export async function clearSession() {
  const preview = isPreviewMode();
  if (preview) previewSetActiveUser(null);
  (await cookies()).set('vetra_session', '', {
    ...sessionCookieOptions(preview, 0),
    expires: new Date(0),
  });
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
    const token = (await cookies()).get('vetra_session')?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, key());
    return await db.user.findUnique({ where: { id: String(payload.sub) } });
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
