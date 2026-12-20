import { Role } from '@prisma/client';
import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import {
  currentUser,
  allowedServices,
  setSession,
  clearSession,
  revokeUserSessions,
  fail,
} from '@/lib/auth';
import { CANEVAS, RUBRICS } from '@/lib/canevas';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import {
  buildAdminResetNoticeHtml,
  buildEmailChangeConfirmHtml,
  buildEmailChangeOldAddressAlertHtml,
  buildOtpEmailHtml,
  buildSecurityLockoutAlertHtml,
  email,
  mailConfigured,
  mailStatus,
} from '@/lib/mail';
import { z } from 'zod';
import {
  ACCOUNT_LOCKOUT_DURATION_MS,
  ACCOUNT_LOCKOUT_THRESHOLD,
  ADMIN_RESET_CODE_TTL_MS,
  DUMMY_BCRYPT_HASH,
  EMAIL_CHANGE_TOKEN_TTL_MS,
  getClientIp,
  isOtpMandatoryForRole,
  LOGIN_IP_MAX_ATTEMPTS,
  LOGIN_IP_WINDOW_MS,
  OTP_DAILY_MAX_ATTEMPTS,
  OTP_DAILY_WINDOW_MS,
  OTP_LOCKOUT_DURATION_MS,
  RESET_REQUEST_MAX_PER_HOUR,
  RESET_REQUEST_WINDOW_MS,
  sha256Hex,
  SlidingWindowLimiter,
  validatePasswordStrength,
  verifyCsrfOrigin,
} from '@/lib/security';
import {
  calculate,
  calculatedCells,
  defaultRubricsForKind,
  dynamicFields,
  effectiveRubrics,
  isValidCompletedProgression,
  numericCells,
  readNumber,
} from '@/lib/forms';
import { analyze, parseFilters } from '@/lib/analytics';
import { exportAnalysis } from '@/lib/reporting-export';
import { exportConsolidatedReport, exportReport } from '@/lib/exports';
import {
  describeConsolidatedScope,
  evaluateConsolidatedGate,
  parseConsolidatedParams,
} from '@/lib/consolidated-export';
import { ensureOfficialCatalogSynced } from '@/lib/org-sync';
import { buildUserManualPdf } from '@/lib/manual-pdf';
import { buildUserManualPptx } from '@/lib/manual-pptx';
import { resolveAuthorizedManualScope } from '@/lib/user-manual-content';
import { isPreviewMode } from '@/lib/preview-store';
import { handlePreviewRoute } from '@/lib/preview-api';
import {
  canAccessDivision,
  canDecideDivisionWorkflow,
  canEditDivisionReport,
  canViewDcaWorkspace,
  DCA_SPACE_META,
  defaultWorkspaceForUser,
  DIVISIONS,
  isNationalScopeRole,
  normalizeAllowedDivisionsInput,
  parseDivisionCode,
  resolveUserAllowedDivisions,
} from '@/lib/divisions';
import {
  DPPA_RUBRICS,
  DPPA_RUBRIC_DEFS,
  DPPA_RUBRIC_IDS,
  DPPA_SECTION_TITLES,
} from '@/lib/dppa-canevas';
import {
  defaultDppaRubricsForKind,
  effectiveDppaRubrics,
} from '@/lib/dppa-forms';
import { buildDppaSynthesis } from '@/lib/dppa-indicators';
import {
  dppaEditableRubrics,
  evaluateDppaBusinessRules,
  normalizeDppaCompletedList,
  sanitizeAndValidateDppaPayload,
} from '@/lib/dppa-validation';
import { evaluateDpaBusinessRules } from '@/lib/dpa-validation';
import { analyzeDppa, parseDppaFilters } from '@/lib/dppa-analytics';
import {
  aggregateDppaReportsData,
  exportDppaAnalysis,
  exportDppaConsolidatedReport,
  exportDppaReport,
} from '@/lib/dppa-exports';
import { analyzeDcaOverview, type DcaDivisionFilter } from '@/lib/dca-analytics';
import { exportDcaOverview } from '@/lib/dca-exports';
export const runtime = 'nodejs';
type Input = Record<string, any>;
const obj = (v: unknown): Input =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Input) : {};
const isAdmin = (role: string) => role === 'ADMIN_NATIONAL';
const recipientAddress = z.string().trim().max(254).email();
function generateStrongPassword(length = 16) {
  const groups = [
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'abcdefghijkmnopqrstuvwxyz',
    '23456789',
    '!@#$%&*-_',
  ];
  const all = groups.join('');
  const chars = groups.map(
    (group) => group[crypto.randomInt(0, group.length)],
  );
  for (let i = groups.length; i < length; i++) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
const findUserByEmail = (address: string) => {
  const normalized = address.trim();
  if (!normalized) return Promise.resolve(null);
  return db.user.findFirst({
    where: { email: { equals: normalized, mode: 'insensitive' } },
  });
};

const loginIpLimiter = new SlidingWindowLimiter(
  LOGIN_IP_WINDOW_MS,
  LOGIN_IP_MAX_ATTEMPTS,
);
const resetReqIpLimiter = new SlidingWindowLimiter(
  RESET_REQUEST_WINDOW_MS,
  RESET_REQUEST_MAX_PER_HOUR,
);
const resetReqAcctLimiter = new SlidingWindowLimiter(
  RESET_REQUEST_WINDOW_MS,
  RESET_REQUEST_MAX_PER_HOUR,
);
const otpVerifyIpLimiter = new SlidingWindowLimiter(
  OTP_DAILY_WINDOW_MS,
  OTP_DAILY_MAX_ATTEMPTS,
);
const otpVerifyAcctLimiter = new SlidingWindowLimiter(
  OTP_DAILY_WINDOW_MS,
  OTP_DAILY_MAX_ATTEMPTS,
);

async function logAuditEvent(params: {
  userId: string;
  action: string;
  ipAddress?: string;
  targetUserId?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.event.create({
      data: {
        userId: params.userId,
        action: params.action,
        ipAddress: params.ipAddress ?? null,
        targetUserId: params.targetUserId ?? null,
        reason: params.reason ?? null,
        ...(params.metadata ? { metadata: params.metadata as any } : {}),
      },
    });
  } catch (err) {
    console.error(
      'VETRA audit log write failed:',
      err instanceof Error ? err.message : 'unknown error',
    );
  }
}

async function notifyAdminsSecurityAlert(
  accountEmail: string,
  reason: string,
  ipAddress: string,
) {
  if (!mailConfigured()) return;
  try {
    const admins = await db.user.findMany({
      where: { role: 'ADMIN_NATIONAL', active: true },
      select: { email: true },
      take: 5,
    });
    const html = buildSecurityLockoutAlertHtml(accountEmail, reason, ipAddress);
    for (const adm of admins) {
      await email(
        adm.email,
        'e-Reporting — Alerte sécurité : verrouillage automatique de compte',
        `Alerte sécurité e-Reporting\nCompte : ${accountEmail}\nIP : ${ipAddress}\nMotif : ${reason}`,
        undefined,
        html,
      ).catch(() => {});
    }
  } catch {
    // Non-blocking alert
  }
}

async function verifyAdminReauth(
  adminPasswordHash: string,
  providedPassword: unknown,
): Promise<boolean> {
  if (typeof providedPassword !== 'string' || !providedPassword) return false;
  return bcrypt.compare(providedPassword, adminPasswordHash);
}

async function sendReportEmail(
  recipient: string,
  title: string,
  pdf: Response,
) {
  const filename =
    pdf.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    'e-Reporting.pdf';
  const content = Buffer.from(await pdf.arrayBuffer());
  if (!pdf.ok || content.subarray(0, 5).toString('ascii') !== '%PDF-')
    return fail('Le PDF n’a pas pu être généré.', 500);
  try {
    await email(
      recipient,
      'e-Reporting — ' + title,
      'Bonjour,\n\nVous trouverez en pièce jointe le rapport PDF généré depuis e-Reporting (Reporting DPA).\n\nONSSA / Reporting DPA — e-Reporting',
      { filename, content },
    );
    return Response.json({ sent: true });
  } catch {
    return fail(
      'Le serveur de messagerie n’a pas confirmé l’envoi du PDF. Vérifiez l’adresse et réessayez.',
      502,
    );
  }
}
async function otp(userId: string, purpose: string, to: string) {
  const recent = await db.otp.findFirst({
    where: {
      userId,
      purpose,
      consumed: false,
      createdAt: { gt: new Date(Date.now() - 30_000) },
    },
    select: { id: true },
  });
  if (recent) return { cooldown: true };
  const code = String(crypto.randomInt(100000, 1000000));
  const challenge = await db.otp.create({
    data: {
      userId,
      purpose,
      hash: await bcrypt.hash(code, 10),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  const subject =
    purpose === 'RESET'
      ? 'e-Reporting — Réinitialisation du mot de passe'
      : 'e-Reporting — Code de vérification';
  const html = buildOtpEmailHtml(purpose === 'RESET' ? 'RESET' : 'LOGIN', code);
  try {
    await email(
      to,
      subject,
      `Code à usage unique : ${code}. Expiration : 10 minutes.`,
      undefined,
      html,
    );
    return { cooldown: false };
  } catch (error) {
    console.error(
      'VETRA OTP mail delivery failed:',
      error instanceof Error ? error.message : 'unknown error',
    );
    await db.otp.update({
      where: { id: challenge.id },
      data: { consumed: true },
    });
    throw error;
  }
}
async function verifyOtp(userId: string, purpose: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const challenge = await db.otp.findFirst({
    where: { userId, purpose },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  if (!challenge || challenge.consumed || challenge.expiresAt <= new Date())
    return false;
  // Preserve compatibility with codes already stored as bare bcrypt hashes.
  const encoded = /^(\d+):(.+)$/.exec(challenge.hash);
  const attempts = encoded ? Number(encoded[1]) : 0;
  const digest = encoded?.[2] ?? challenge.hash;
  if (attempts >= 5) return false;
  const reservation = await db.otp.updateMany({
    where: {
      id: challenge.id,
      hash: challenge.hash,
      consumed: false,
      expiresAt: { gt: new Date() },
    },
    data: { hash: `${attempts + 1}:${digest}` },
  });
  if (reservation.count !== 1 || !(await bcrypt.compare(code, digest)))
    return false;
  const used = await db.otp.updateMany({
    where: { id: challenge.id, consumed: false, expiresAt: { gt: new Date() } },
    data: { consumed: true },
  });
  return used.count === 1;
}

async function handle(
  req: NextRequest,
  method: 'GET' | 'POST',
  parts: string[],
) {
  const path = parts.join('/');
  const clientIp = getClientIp(req);
  if (method === 'POST') {
    const csrf = verifyCsrfOrigin(req, process.env, isPreviewMode());
    if (!csrf.ok) return fail(csrf.error, 403);
  }
  const body: Input =
    method === 'POST' ? obj(await req.json().catch(() => ({}))) : {};
  if (isPreviewMode()) {
    return handlePreviewRoute(req, method, path, body);
  }
  if (path === 'preview-accounts' && method === 'GET') {
    return Response.json(
      { preview: false, accounts: [] },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
  if (path === 'logout' && method === 'POST') {
    const active = await currentUser();
    if (active) {
      await revokeUserSessions(active.id);
      await logAuditEvent({
        userId: active.id,
        action: 'LOGOUT',
        ipAddress: clientIp,
        reason: 'Déconnexion volontaire et révocation de session',
      });
    }
    await clearSession();
    return Response.json({ ok: true });
  }
  const u = await currentUser();
  if (path === 'login' && method === 'POST') {
    const emailInput = String(body.email || '').trim().toLowerCase();
    const passwordInput = String(body.password || '');
    if (loginIpLimiter.isLimited(clientIp)) {
      return fail(
        'Trop de tentatives de connexion échouées. Veuillez patienter quelques minutes avant de réessayer.',
        429,
      );
    }
    const user = await findUserByEmail(emailInput);
    const now = new Date();
    const isLocked = Boolean(user?.lockedUntil && user.lockedUntil > now);
    const passwordMatches = await bcrypt.compare(
      passwordInput,
      user?.passwordHash || DUMMY_BCRYPT_HASH,
    );

    if (!user || !user.active || isLocked || !passwordMatches) {
      loginIpLimiter.record(clientIp);
      if (user) {
        const nextFails = (user.failedLoginAttempts ?? 0) + 1;
        const shouldLock = !isLocked && nextFails >= ACCOUNT_LOCKOUT_THRESHOLD;
        const lockedUntil = shouldLock
          ? new Date(Date.now() + ACCOUNT_LOCKOUT_DURATION_MS)
          : user.lockedUntil;
        await db.user
          .update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: shouldLock ? 0 : nextFails,
              ...(shouldLock ? { lockedUntil } : {}),
            },
          })
          .catch(() => {});
        await logAuditEvent({
          userId: user.id,
          action: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
          ipAddress: clientIp,
          reason: !user.active
            ? 'Tentative de connexion sur compte désactivé'
            : isLocked
              ? 'Tentative de connexion sur compte temporairement verrouillé'
              : shouldLock
                ? `Verrouillage temporaire (15 min) après ${ACCOUNT_LOCKOUT_THRESHOLD} échecs`
                : 'Mot de passe incorrect',
        });
        if (shouldLock) {
          void notifyAdminsSecurityAlert(
            user.email,
            `Verrouillage temporaire suite à ${ACCOUNT_LOCKOUT_THRESHOLD} échecs de connexion.`,
            clientIp,
          );
        }
      }
      // Message unique anti-énumération (Constat 5)
      return fail('Identifiants incorrects.', 401);
    }

    loginIpLimiter.clear(clientIp);
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await db.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (isOtpMandatoryForRole(user.role)) {
      if (!mailConfigured())
        return fail(
          'L’envoi du code OTP est indisponible. Le serveur de messagerie doit être configuré.',
          503,
        );
      if (
        resetReqIpLimiter.isLimited(`otp-login:${clientIp}`) ||
        resetReqAcctLimiter.isLimited(`otp-login:${user.id}`)
      ) {
        return fail(
          'Trop de demandes de code de vérification. Veuillez patienter avant de réessayer.',
          429,
        );
      }
      try {
        const res = await otp(user.id, 'LOGIN', user.email);
        if (!res.cooldown) {
          resetReqIpLimiter.record(`otp-login:${clientIp}`);
          resetReqAcctLimiter.record(`otp-login:${user.id}`);
          await logAuditEvent({
            userId: user.id,
            action: 'OTP_SENT',
            ipAddress: clientIp,
            reason: 'Code OTP de connexion envoyé par e-mail',
          });
        }
      } catch {
        return fail(
          'Le serveur de messagerie n’a pas confirmé l’envoi du code OTP. Contactez l’administrateur national.',
          502,
        );
      }
      return Response.json({ otpRequired: true, email: user.email });
    }
    await setSession(user.id, { sessionVersion: user.sessionVersion });
    await logAuditEvent({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      ipAddress: clientIp,
      reason: 'Connexion réussie',
    });
    return Response.json({
      ok: true,
      mustChangePassword: Boolean(user.mustChangePassword),
    });
  }
  if (path === 'otp/verify' && method === 'POST') {
    const emailInput = String(body.email || '').trim().toLowerCase();
    const user = await findUserByEmail(emailInput);
    const ipKey = `otp-verify:${clientIp}`;
    const acctKey = user ? `otp-verify:${user.id}` : `otp-verify:${emailInput}`;
    if (
      otpVerifyIpLimiter.isLimited(ipKey) ||
      otpVerifyAcctLimiter.isLimited(acctKey)
    ) {
      if (user) {
        await db.user
          .update({
            where: { id: user.id },
            data: {
              lockedUntil: new Date(Date.now() + OTP_LOCKOUT_DURATION_MS),
            },
          })
          .catch(() => {});
        await logAuditEvent({
          userId: user.id,
          action: 'OTP_RATE_LIMIT_LOCKOUT',
          ipAddress: clientIp,
          reason: 'Plafond journalier de vérifications OTP atteint — compte verrouillé 30 min',
        });
        void notifyAdminsSecurityAlert(
          user.email,
          'Plafond journalier de tentatives OTP atteint — compte verrouillé automatiquement.',
          clientIp,
        );
      }
      return fail(
        'Trop de tentatives de vérification. Veuillez patienter ou contacter l’administrateur.',
        429,
      );
    }
    const now = new Date();
    const locked = Boolean(user?.lockedUntil && user.lockedUntil > now);
    if (
      !user ||
      !user.active ||
      locked ||
      !(await verifyOtp(user.id, 'LOGIN', String(body.code || '').trim()))
    ) {
      otpVerifyIpLimiter.record(ipKey);
      otpVerifyAcctLimiter.record(acctKey);
      if (user) {
        await logAuditEvent({
          userId: user.id,
          action: 'OTP_FAILED',
          ipAddress: clientIp,
          reason: locked
            ? 'Vérification OTP refusée (compte verrouillé)'
            : 'Code OTP incorrect ou expiré',
        });
      }
      return fail('Code incorrect ou expiré', 401);
    }
    otpVerifyAcctLimiter.clear(acctKey);
    await setSession(user.id, { sessionVersion: user.sessionVersion });
    await logAuditEvent({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      ipAddress: clientIp,
      reason: 'Connexion réussie après vérification OTP',
    });
    return Response.json({
      ok: true,
      mustChangePassword: Boolean(user.mustChangePassword),
    });
  }
  if (path === 'password/request' && method === 'POST') {
    const parsedEmail = recipientAddress.safeParse(
      String(body.email || '')
        .trim()
        .toLowerCase(),
    );
    if (!parsedEmail.success)
      return fail('Saisissez une adresse e-mail professionnelle valide.', 400);
    const ipKey = `reset-req:${clientIp}`;
    const acctKey = `reset-req:${parsedEmail.data}`;
    if (
      resetReqIpLimiter.isLimited(ipKey) ||
      resetReqAcctLimiter.isLimited(acctKey)
    ) {
      return fail(
        'Trop de demandes de réinitialisation. Veuillez patienter une heure avant de réessayer.',
        429,
      );
    }
    resetReqIpLimiter.record(ipKey);
    resetReqAcctLimiter.record(acctKey);

    const note =
      typeof body.note === 'string'
        ? body.note.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 200)
        : '';
    const user = await findUserByEmail(parsedEmail.data);
    const hasMail = mailConfigured();
    if (user && user.active) {
      let sentByEmail = false;
      if (hasMail) {
        try {
          await otp(user.id, 'RESET', user.email);
          sentByEmail = true;
          await logAuditEvent({
            userId: user.id,
            action: 'PASSWORD_RESET_OTP_SENT',
            ipAddress: clientIp,
            reason: 'Code de réinitialisation envoyé par e-mail',
          });
        } catch (error) {
          console.error(
            'VETRA reset email failed (recording admin fallback request):',
            error instanceof Error ? error.message : 'unknown error',
          );
        }
      }
      if (!sentByEmail) {
        const reason = note || 'Demande depuis l’écran de connexion';
        const latestResetEvent = await db.event.findFirst({
          where: {
            userId: user.id,
            action: { in: ['PASSWORD_RESET_REQUEST', 'PASSWORD_RESET_RESOLVED'] },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, action: true, reason: true, createdAt: true },
        });
        const isDuplicateActiveRequest =
          latestResetEvent?.action === 'PASSWORD_RESET_REQUEST' &&
          latestResetEvent.createdAt.getTime() > Date.now() - 60_000 &&
          (!note || latestResetEvent.reason === reason);
        if (!isDuplicateActiveRequest) {
          await db.event.create({
            data: {
              userId: user.id,
              action: 'PASSWORD_RESET_REQUEST',
              ipAddress: clientIp,
              reason,
            },
          });
        }
      }
    }
    return Response.json({ ok: true, mode: hasMail ? 'email' : 'admin' });
  }
  if (path === 'password/reset' && method === 'POST') {
    const parsedEmail = recipientAddress.safeParse(
      String(body.email || '')
        .trim()
        .toLowerCase(),
    );
    if (!parsedEmail.success)
      return fail('Code invalide ou mot de passe non conforme');
    const ipKey = `reset-verify:${clientIp}`;
    const acctKey = `reset-verify:${parsedEmail.data}`;
    if (
      otpVerifyIpLimiter.isLimited(ipKey) ||
      otpVerifyAcctLimiter.isLimited(acctKey)
    ) {
      const target = await findUserByEmail(parsedEmail.data);
      if (target) {
        await db.user
          .update({
            where: { id: target.id },
            data: {
              lockedUntil: new Date(Date.now() + OTP_LOCKOUT_DURATION_MS),
            },
          })
          .catch(() => {});
        await logAuditEvent({
          userId: target.id,
          action: 'PASSWORD_RESET_LOCKOUT',
          ipAddress: clientIp,
          reason: 'Plafond journalier de tentatives de réinitialisation atteint — compte verrouillé',
        });
        void notifyAdminsSecurityAlert(
          target.email,
          'Tentatives répétées sur le code de réinitialisation — compte verrouillé.',
          clientIp,
        );
      }
      return fail(
        'Trop de tentatives de réinitialisation. Veuillez patienter ou contacter l’administrateur.',
        429,
      );
    }
    const password = String(body.password ?? '');
    const code = String(body.code || '').trim();
    const user = await findUserByEmail(parsedEmail.data);
    const pwCheck = validatePasswordStrength(password, {
      email: parsedEmail.data,
      name: user?.name,
      firstName: user?.firstName,
    });
    if (!pwCheck.ok) return fail(pwCheck.error);
    const now = new Date();
    const locked = Boolean(user?.lockedUntil && user.lockedUntil > now);
    if (
      !user ||
      !user.active ||
      locked ||
      !(await verifyOtp(user.id, 'RESET', code))
    ) {
      otpVerifyIpLimiter.record(ipKey);
      otpVerifyAcctLimiter.record(acctKey);
      if (user) {
        await logAuditEvent({
          userId: user.id,
          action: 'PASSWORD_RESET_FAILED',
          ipAddress: clientIp,
          reason: locked
            ? 'Réinitialisation refusée (compte verrouillé)'
            : 'Code de réinitialisation incorrect ou expiré',
        });
      }
      return fail('Code invalide ou expiré');
    }
    otpVerifyAcctLimiter.clear(acctKey);
    const passwordHash = await bcrypt.hash(password, 12);
    await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          mustChangePassword: false,
          verified: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
          sessionVersion: { increment: 1 },
        },
      }),
      db.otp.updateMany({
        where: { userId: user.id, purpose: 'RESET', consumed: false },
        data: { consumed: true },
      }),
      db.event.create({
        data: {
          userId: user.id,
          action: 'PASSWORD_RESET_RESOLVED',
          ipAddress: clientIp,
          reason: 'Mot de passe réinitialisé par code à usage unique (sessions révoquées)',
        },
      }),
    ]);
    return Response.json({ ok: true });
  }
  if (!u || !u.active) return fail('Connexion requise', 401);
  if (
    u.mustChangePassword &&
    path !== 'me' &&
    path !== 'password/change' &&
    path !== 'email/confirm'
  ) {
    return fail(
      'Changement de mot de passe obligatoire avant d’accéder à la plateforme.',
      403,
    );
  }
  if (
    path !== 'password/change' &&
    path !== 'canevas' &&
    path !== 'email/confirm'
  ) {
    await ensureOfficialCatalogSynced(db);
  }
  if (path === 'password/change' && method === 'POST') {
    const { currentPassword, password } = body;
    if (typeof currentPassword !== 'string' || typeof password !== 'string') {
      return fail('Champs de mot de passe requis.');
    }
    const pwCheck = validatePasswordStrength(password, {
      email: u.email,
      name: u.name,
      firstName: u.firstName,
    });
    if (!pwCheck.ok) return fail(pwCheck.error);
    if (!(await bcrypt.compare(currentPassword, u.passwordHash)))
      return fail('Mot de passe actuel incorrect.', 400);
    if (await bcrypt.compare(password, u.passwordHash))
      return fail(
        'Choisissez un mot de passe différent du mot de passe actuel.',
      );
    const passwordHash = await bcrypt.hash(password, 12);
    const nextVersion = u.sessionVersion + 1;
    const changed = await db.user.updateMany({
      where: { id: u.id, active: true, passwordHash: u.passwordHash },
      data: {
        passwordHash,
        mustChangePassword: false,
        verified: true,
        sessionVersion: nextVersion,
      },
    });
    if (changed.count !== 1) {
      return fail('Le compte a changé entre-temps. Réessayez.', 409);
    }
    // Révoque toutes les autres sessions et renouvelle la session courante
    await setSession(u.id, { sessionVersion: nextVersion });
    await logAuditEvent({
      userId: u.id,
      action: 'PASSWORD_CHANGED',
      ipAddress: clientIp,
      reason: 'Mot de passe modifié par l’utilisateur (autres sessions révoquées)',
    });
    return Response.json({ ok: true });
  }
  if (path === 'email/confirm' && method === 'POST') {
    const targetId =
      isAdmin(u.role) && typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim()
        : u.id;
    const code = String(body.code || '').trim();
    if (!code) return fail('Code de confirmation requis.', 400);
    const target = await db.user.findUnique({ where: { id: targetId } });
    if (
      !target ||
      !target.pendingEmail ||
      !target.pendingEmailTokenHash ||
      !target.pendingEmailExpiresAt ||
      target.pendingEmailExpiresAt <= new Date()
    ) {
      return fail('Aucune demande de changement d’e-mail active ou code expiré.', 400);
    }
    const expectedBuf = Buffer.from(target.pendingEmailTokenHash, 'hex');
    const providedBuf = Buffer.from(sha256Hex(code), 'hex');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return fail('Code de confirmation invalide.', 401);
    }
    const duplicate = await findUserByEmail(target.pendingEmail);
    if (duplicate && duplicate.id !== target.id) {
      return fail('Cette adresse e-mail est déjà utilisée.', 409);
    }
    const oldEmail = target.email;
    const newEmail = target.pendingEmail;
    await db.$transaction([
      db.user.update({
        where: { id: target.id },
        data: {
          email: newEmail,
          pendingEmail: null,
          pendingEmailTokenHash: null,
          pendingEmailExpiresAt: null,
          sessionVersion: { increment: 1 },
          otps: {
            updateMany: {
              where: { consumed: false },
              data: { consumed: true },
            },
          },
        },
      }),
      db.event.create({
        data: {
          userId: u.id,
          targetUserId: target.id,
          action: 'EMAIL_CHANGE_CONFIRMED',
          ipAddress: clientIp,
          reason: `Adresse e-mail confirmée (${oldEmail} → ${newEmail})`,
        },
      }),
    ]);
    return Response.json({ ok: true, email: newEmail });
  }
  if (path === 'me') {
    const allowedDivisions = resolveUserAllowedDivisions(u);
    return Response.json({
      user: {
        id: u.id,
        name: u.name,
        firstName: u.firstName,
        email: u.email,
        pendingEmail: u.pendingEmail ?? null,
        mustChangePassword: Boolean(u.mustChangePassword),
        role: u.role,
        serviceId: u.serviceId,
        divisionId: u.divisionId,
        regionId: u.regionId,
        allowedDivisions,
        dcaCanValidate: Boolean(u.dcaCanValidate),
        dcaCanRevoke: Boolean(u.dcaCanRevoke),
      },
      allowedDivisions,
      canAccessDca: canViewDcaWorkspace(u),
      defaultSpace: defaultWorkspaceForUser(u),
      scope: await allowedServices(u),
    });
  }
  if (path === 'divisions') {
    const allowedDivisions = resolveUserAllowedDivisions(u);
    return Response.json({
      allowedDivisions,
      canAccessDca: canViewDcaWorkspace(u),
      defaultSpace: defaultWorkspaceForUser(u),
      divisions: allowedDivisions.map((code) => DIVISIONS[code]),
      dca: canViewDcaWorkspace(u) ? DCA_SPACE_META : null,
    });
  }
  if (path === 'canevas') {
    let division: 'DPA' | 'DPPA' = 'DPA';
    try {
      division = parseDivisionCode(req.nextUrl.searchParams.get('division'), 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canAccessDivision(u, division)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    if (division === 'DPPA') {
      return Response.json({
        division: 'DPPA',
        rubrics: DPPA_RUBRICS,
        defs: DPPA_RUBRIC_DEFS,
        sections: DPPA_SECTION_TITLES,
      });
    }
    return Response.json({ division: 'DPA', rubrics: RUBRICS, rows: CANEVAS });
  }
  if (path === 'org') {
    const [regions, divisions, services, users] = await Promise.all([
      db.region.findMany({ orderBy: { name: 'asc' } }),
      db.division.findMany({ orderBy: { name: 'asc' } }),
      db.service.findMany({
        include: { rights: true, division: true },
        orderBy: { name: 'asc' },
      }),
      isAdmin(u.role)
        ? db.user.findMany({
            select: {
              id: true,
              name: true,
              firstName: true,
              email: true,
              phone: true,
              role: true,
              serviceId: true,
              divisionId: true,
              regionId: true,
              allowedDivisions: true,
              dcaCanValidate: true,
              dcaCanRevoke: true,
              active: true,
            },
          })
        : Promise.resolve([]),
    ]);
    const scope = await allowedServices(u);
    const visible = services.filter((s) => scope.includes(s.id));
    return Response.json({
      regions: isAdmin(u.role)
        ? regions
        : regions.filter((r) =>
            visible.some((s) => s.division.regionId === r.id),
          ),
      divisions: isAdmin(u.role)
        ? divisions
        : divisions.filter((d) => visible.some((s) => s.divisionId === d.id)),
      services: visible,
      users: users.map((usr) => ({
        ...usr,
        allowedDivisions: resolveUserAllowedDivisions(usr),
      })),
    });
  }
  if (path === 'admin/mail-status' && method === 'GET') {
    if (!isAdmin(u.role)) return fail('Accès administrateur requis', 403);
    return Response.json(mailStatus(), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  if (path === 'admin/reset-requests' && method === 'GET') {
    if (!isAdmin(u.role)) return fail('Accès administrateur requis', 403);
    const events = await db.event.findMany({
      where: {
        action: { in: ['PASSWORD_RESET_REQUEST', 'PASSWORD_RESET_RESOLVED'] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 500,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            firstName: true,
            email: true,
            phone: true,
            role: true,
            active: true,
            service: { select: { name: true } },
            region: { select: { name: true } },
          },
        },
      },
    });
    const seen = new Set<string>();
    const pending = [];
    for (const event of events) {
      if (seen.has(event.userId)) continue;
      seen.add(event.userId);
      if (event.action === 'PASSWORD_RESET_REQUEST' && event.user.active) {
        pending.push({
          id: event.id,
          userId: event.user.id,
          name: event.user.name,
          firstName: event.user.firstName,
          email: event.user.email,
          phone: event.user.phone ?? '',
          role: event.user.role,
          serviceName: event.user.service?.name ?? '',
          regionName: event.user.region?.name ?? '',
          note: event.reason ?? '',
          createdAt: event.createdAt,
        });
      }
    }
    return Response.json(pending, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  if (path === 'admin/audit-logs' && method === 'GET') {
    if (!isAdmin(u.role)) return fail('Accès administrateur requis', 403);
    const logs = await db.event.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
      include: {
        user: {
          select: { id: true, name: true, firstName: true, email: true, role: true },
        },
      },
    });
    return Response.json(logs, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  if (path === 'admin' && method === 'POST') {
    if (!isAdmin(u.role)) return fail('Accès administrateur requis', 403);
    let result: any;
    if (body.action === 'service' || body.action === 'serviceUpdate') {
      const name = String(body.name ?? '').trim(),
        divisionId = String(body.divisionId ?? ''),
        kind = body.kind;
      if (
        !name ||
        !['PROVINCIAL', 'FRONTALIER'].includes(kind) ||
        !(await db.division.findUnique({ where: { id: divisionId } }))
      )
        return fail('Nom, type et division valides obligatoires');
      if (body.action === 'service') {
        const defaultDpa = new Set(defaultRubricsForKind(kind));
        const defaultDppa = new Set<string>(defaultDppaRubricsForKind(kind));
        result = await db.service.create({
          data: {
            name,
            divisionId,
            kind,
            rights: {
              create: [
                ...RUBRICS.map(([rubricId]) => ({
                  divisionCode: 'DPA' as const,
                  rubricId,
                  enabled: defaultDpa.has(rubricId),
                })),
                ...DPPA_RUBRIC_IDS.map((rubricId) => ({
                  divisionCode: 'DPPA' as const,
                  rubricId,
                  enabled: defaultDppa.has(rubricId),
                })),
              ],
            },
          },
        });
        await logAuditEvent({
          userId: u.id,
          action: 'ADMIN_SERVICE_CREATED',
          ipAddress: clientIp,
          reason: `Service créé : ${name} (${kind})`,
        });
      } else {
        const existing = await db.service.findUnique({
          where: { id: String(body.id) },
        });
        if (!existing) return fail('Service introuvable', 404);
        if (existing.divisionId !== divisionId) {
          result = await db.$transaction(async (tx) => {
            const division = await tx.division.findUniqueOrThrow({
              where: { id: divisionId },
            });
            const updated = await tx.service.update({
              where: { id: existing.id },
              data: { name, divisionId, kind },
            });
            await tx.user.updateMany({
              where: {
                serviceId: existing.id,
                role: { in: ['CHEF_SERVICE', 'DIRECTEUR_DCSP'] },
              },
              data: { divisionId, regionId: division.regionId },
            });
            return updated;
          });
        } else
          result = await db.service.update({
            where: { id: existing.id },
            data: { name, kind },
          });
        await logAuditEvent({
          userId: u.id,
          action: 'ADMIN_SERVICE_UPDATED',
          ipAddress: clientIp,
          reason: `Service mis à jour : ${name} (${kind})`,
        });
      }
    } else if (body.action === 'region') {
      const name = String(body.name ?? '').trim();
      if (!name) return fail('Nom de région obligatoire');
      result = await db.region.create({ data: { name } });
      await logAuditEvent({
        userId: u.id,
        action: 'ADMIN_REGION_CREATED',
        ipAddress: clientIp,
        reason: `Région créée : ${name}`,
      });
    } else if (body.action === 'userUpdate' || body.action === 'disableUser') {
      const id = String(body.id ?? body.userId);
      const active = body.action === 'disableUser' ? false : body.active;
      if (typeof active !== 'boolean') return fail('État de compte invalide');
      if (id === u.id && !active) return fail('Votre compte doit rester actif');
      const existingTarget = await db.user.findUnique({
        where: { id },
        select: { id: true, email: true, active: true },
      });
      if (!existingTarget) return fail('Compte introuvable', 404);
      if (existingTarget.active !== active) {
        if (!(await verifyAdminReauth(u.passwordHash, body.adminPassword))) {
          return fail(
            'Ré-authentification requise : saisissez votre mot de passe administrateur pour modifier l’état du compte.',
            403,
          );
        }
      }
      result = await db.user.update({
        where: { id },
        data: {
          active,
          ...(existingTarget.active !== active
            ? {
                sessionVersion: { increment: 1 },
                ...(active ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
              }
            : {}),
          ...(typeof body.phone === 'string'
            ? { phone: body.phone.trim() }
            : {}),
        },
      });
      await logAuditEvent({
        userId: u.id,
        targetUserId: id,
        action: 'ADMIN_USER_STATUS_CHANGED',
        ipAddress: clientIp,
        reason: `${active ? 'Réactivation' : 'Désactivation'} du compte ${existingTarget.email}`,
      });
    } else if (body.action === 'user' || body.action === 'userEdit') {
      const emailAddr = String(body.email ?? '')
          .trim()
          .toLowerCase(),
        name = String(body.name ?? '').trim().toLocaleUpperCase('fr-FR'),
        firstName = String(body.firstName ?? '')
          .trim()
          .toLocaleUpperCase('fr-FR');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailAddr) || !name || !firstName)
        return fail('Nom, prénom et adresse e-mail valide obligatoires');
      const phone = String(body.phone ?? '').trim();
      if (body.action === 'userEdit') {
        const id = String(body.id ?? '');
        const account = await db.user.findUnique({
          where: { id },
          select: {
            id: true,
            email: true,
            firstName: true,
            name: true,
            allowedDivisions: true,
            dcaCanValidate: true,
            dcaCanRevoke: true,
          },
        });
        if (!account) return fail('Compte introuvable', 404);
        const owner = await findUserByEmail(emailAddr);
        if (owner && owner.id !== id)
          return fail('Cette adresse e-mail est déjà utilisée', 409);
        const allowedDivs = normalizeAllowedDivisionsInput(body.allowedDivisions);
        const emailChanged = emailAddr !== account.email.toLowerCase();
        const privilegesChanged =
          (typeof body.dcaCanValidate === 'boolean' &&
            body.dcaCanValidate !== account.dcaCanValidate) ||
          (typeof body.dcaCanRevoke === 'boolean' &&
            body.dcaCanRevoke !== account.dcaCanRevoke) ||
          (body.allowedDivisions !== undefined &&
            JSON.stringify(allowedDivs ?? []) !==
              JSON.stringify(account.allowedDivisions ?? []));

        if (emailChanged || privilegesChanged) {
          if (!(await verifyAdminReauth(u.passwordHash, body.adminPassword))) {
            return fail(
              'Ré-authentification requise : saisissez votre mot de passe administrateur pour modifier l’adresse e-mail ou les habilitations.',
              403,
            );
          }
        }

        const hasMail = mailConfigured();
        let emailChangePending = false;
        let pendingConfirmCode: string | undefined;

        if (emailChanged && hasMail) {
          // Constat 14 : confirmation obligatoire sur la nouvelle adresse + alerte sur l'ancienne
          pendingConfirmCode = String(crypto.randomInt(100000, 1000000));
          const tokenHash = sha256Hex(pendingConfirmCode);
          const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_MS);
          const fullName = `${firstName} ${name}`.trim();
          await db.user.update({
            where: { id },
            data: {
              name,
              firstName,
              phone,
              pendingEmail: emailAddr,
              pendingEmailTokenHash: tokenHash,
              pendingEmailExpiresAt: expiresAt,
              ...(body.allowedDivisions !== undefined
                ? { allowedDivisions: allowedDivs ?? [] }
                : {}),
              ...(typeof body.dcaCanValidate === 'boolean'
                ? { dcaCanValidate: body.dcaCanValidate }
                : {}),
              ...(typeof body.dcaCanRevoke === 'boolean'
                ? { dcaCanRevoke: body.dcaCanRevoke }
                : {}),
              ...(privilegesChanged ? { sessionVersion: { increment: 1 } } : {}),
            },
          });
          await Promise.allSettled([
            email(
              emailAddr,
              'e-Reporting — Confirmez votre nouvelle adresse e-mail',
              `Bonjour ${fullName},\n\nCode de confirmation de votre nouvelle adresse e-mail (valable 2 heures) : ${pendingConfirmCode}`,
              undefined,
              buildEmailChangeConfirmHtml(pendingConfirmCode, fullName),
            ),
            email(
              account.email,
              'e-Reporting — Alerte : demande de changement d’adresse e-mail',
              `Bonjour ${fullName},\n\nUne demande de remplacement de votre adresse e-mail par ${emailAddr} a été enregistrée. Si vous n’êtes pas concerné, contactez immédiatement l’administrateur national.`,
              undefined,
              buildEmailChangeOldAddressAlertHtml(emailAddr, fullName),
            ),
          ]);
          emailChangePending = true;
          await logAuditEvent({
            userId: u.id,
            targetUserId: id,
            action: 'ADMIN_USER_EMAIL_CHANGE_REQUESTED',
            ipAddress: clientIp,
            reason: `Demande de changement d’e-mail (${account.email} → ${emailAddr}, en attente de confirmation)`,
          });
        } else {
          await db.user.update({
            where: { id },
            data: {
              email: emailAddr,
              name,
              firstName,
              phone,
              ...(body.allowedDivisions !== undefined
                ? { allowedDivisions: allowedDivs ?? [] }
                : {}),
              ...(typeof body.dcaCanValidate === 'boolean'
                ? { dcaCanValidate: body.dcaCanValidate }
                : {}),
              ...(typeof body.dcaCanRevoke === 'boolean'
                ? { dcaCanRevoke: body.dcaCanRevoke }
                : {}),
              ...(emailChanged || privilegesChanged
                ? { sessionVersion: { increment: 1 } }
                : {}),
              ...(emailChanged
                ? {
                    pendingEmail: null,
                    pendingEmailTokenHash: null,
                    pendingEmailExpiresAt: null,
                    otps: {
                      updateMany: {
                        where: { consumed: false },
                        data: { consumed: true },
                      },
                    },
                  }
                : {}),
            },
          });
          await logAuditEvent({
            userId: u.id,
            targetUserId: id,
            action: 'ADMIN_USER_UPDATED',
            ipAddress: clientIp,
            reason: emailChanged
              ? `Mise à jour compte + changement e-mail (${account.email} → ${emailAddr})`
              : `Mise à jour compte ${account.email}`,
          });
        }
        return Response.json({
          ok: true,
          id,
          emailChangePending,
          ...(emailChangePending ? { pendingEmail: emailAddr } : {}),
        });
      }
      const password = body.password,
        role = body.role as Role;
      if (typeof password !== 'string' || !Object.values(Role).includes(role))
        return fail('Compte incomplet');
      const pwCheck = validatePasswordStrength(password, {
        email: emailAddr,
        name,
        firstName,
      });
      if (!pwCheck.ok) return fail(pwCheck.error);
      const service =
        role === 'CHEF_SERVICE' || role === 'DIRECTEUR_DCSP'
          ? await db.service.findUnique({
              where: { id: String(body.serviceId) },
              include: { division: true },
            })
          : null;
      if (role === 'DIRECTEUR_DCSP' && (!service || service.kind !== 'FRONTALIER'))
        return fail(
          'Sélectionnez un service vétérinaire frontalier (DCSP) valide.',
        );
      const division =
        role === 'CHEF_DIVISION'
          ? await db.division.findUnique({
              where: { id: String(body.divisionId) },
            })
          : service?.division;
      const region =
        role === 'DIRECTEUR_REGIONAL'
          ? await db.region.findUnique({ where: { id: String(body.regionId) } })
          : null;
      if (
        (role === 'CHEF_SERVICE' && !service) ||
        (role === 'DIRECTEUR_DCSP' && (!service || !division)) ||
        (role === 'CHEF_DIVISION' && !division) ||
        (role === 'DIRECTEUR_REGIONAL' && !region)
      )
        return fail('Rattachement obligatoire pour ce profil');
      const allowedDivisions =
        role === 'DIRECTION_CENTRALE'
          ? ['DPA']
          : role === 'DIRECTION_DPPA'
            ? ['DPPA']
            : normalizeAllowedDivisionsInput(body.allowedDivisions);
      result = await db.user.create({
        data: {
          email: emailAddr,
          name,
          firstName,
          phone,
          role,
          mustChangePassword: true,
          serviceId: service?.id,
          divisionId: division?.id,
          regionId: division?.regionId ?? region?.id,
          ...(allowedDivisions ? { allowedDivisions } : {}),
          dcaCanValidate:
            role === 'DIRECTION_DCA' && Boolean(body.dcaCanValidate),
          dcaCanRevoke: role === 'DIRECTION_DCA' && Boolean(body.dcaCanRevoke),
          passwordHash: await bcrypt.hash(password, 12),
        },
      });
      await logAuditEvent({
        userId: u.id,
        targetUserId: result.id,
        action: 'ADMIN_USER_CREATED',
        ipAddress: clientIp,
        reason: `Création compte ${emailAddr} (${role})`,
      });
    } else if (body.action === 'rights') {
      let divCode: 'DPA' | 'DPPA' = 'DPA';
      try {
        divCode = parseDivisionCode(body.divisionCode, 'DPA');
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'Division invalide');
      }
      const validIds =
        divCode === 'DPPA'
          ? (DPPA_RUBRIC_IDS as readonly string[])
          : RUBRICS.map((r) => r[0]);
      if (
        !Array.isArray(body.enabled) ||
        body.enabled.some((id: unknown) => !validIds.includes(String(id)))
      )
        return fail('Liste invalide');
      const serviceId = String(body.serviceId);
      const srv = await db.service.findUnique({
        where: { id: serviceId },
        select: { id: true, name: true },
      });
      if (!srv) return fail('Service introuvable', 404);
      await db.$transaction(
        validIds.map((id) =>
          db.rubricRight.upsert({
            where: {
              serviceId_divisionCode_rubricId: {
                serviceId,
                divisionCode: divCode,
                rubricId: id,
              },
            },
            create: {
              serviceId,
              divisionCode: divCode,
              rubricId: id,
              enabled: body.enabled.includes(id),
            },
            update: { enabled: body.enabled.includes(id) },
          }),
        ),
      );
      await logAuditEvent({
        userId: u.id,
        action: 'ADMIN_RIGHTS_UPDATED',
        ipAddress: clientIp,
        reason: `Droits ${divCode} mis à jour pour ${srv.name} (${body.enabled.length} rubriques actives)`,
      });
      result = { ok: true };
    } else if (body.action === 'userResetPassword') {
      if (!(await verifyAdminReauth(u.passwordHash, body.adminPassword))) {
        return fail(
          'Ré-authentification requise : saisissez votre mot de passe administrateur pour réinitialiser un compte.',
          403,
        );
      }
      const id = String(body.id ?? '').trim();
      const rawPassword =
        typeof body.password === 'string' ? body.password : '';
      const autoGenerate = body.generate === true || rawPassword.length === 0;
      const password = autoGenerate ? generateStrongPassword(16) : rawPassword;
      if (!id) return fail('Compte introuvable', 404);
      const target = await db.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          firstName: true,
          name: true,
          active: true,
        },
      });
      if (!target) return fail('Compte introuvable', 404);
      const pwCheck = validatePasswordStrength(password, {
        email: target.email,
        name: target.name,
        firstName: target.firstName,
      });
      if (!pwCheck.ok) return fail(pwCheck.error);
      const passwordHash = await bcrypt.hash(password, 12);
      await db.$transaction([
        db.user.update({
          where: { id: target.id },
          data: {
            passwordHash,
            mustChangePassword: true,
            failedLoginAttempts: 0,
            lockedUntil: null,
            sessionVersion: { increment: 1 },
          },
        }),
        db.otp.updateMany({
          where: { userId: target.id, consumed: false },
          data: { consumed: true },
        }),
        db.event.create({
          data: {
            userId: u.id,
            targetUserId: target.id,
            action: 'ADMIN_RESET_PASSWORD',
            ipAddress: clientIp,
            reason: `Réinitialisation administrateur pour ${target.email} (changement obligatoire imposé, sessions révoquées)`,
          },
        }),
        db.event.create({
          data: {
            userId: target.id,
            action: 'PASSWORD_RESET_RESOLVED',
            ipAddress: clientIp,
            reason: `Mot de passe temporaire réinitialisé par ${u.firstName} ${u.name}`,
          },
        }),
      ]);
      // Constat 6 : ne JAMAIS transmettre de mot de passe en clair par e-mail ; envoyer uniquement un avis sécurisé.
      const isMailConfigured = mailConfigured();
      let emailed = false;
      let emailError = '';
      if (body.sendEmail !== false && isMailConfigured) {
        try {
          await email(
            target.email,
            'e-Reporting — Réinitialisation de votre mot de passe par l’administrateur',
            `Bonjour,\n\nL’administrateur national a réinitialisé l’accès à votre compte e-Reporting.\nPar mesure de sécurité, le mot de passe temporaire n’est pas transmis par e-mail : rapprochez-vous de votre administrateur par canal sécurisé.\nUn changement immédiat de mot de passe sera exigé dès votre prochaine connexion.\n\nONSSA / Reporting DPA — e-Reporting`,
            undefined,
            buildAdminResetNoticeHtml(),
          );
          emailed = true;
        } catch (cause) {
          emailError =
            cause instanceof Error
              ? cause.message
              : 'Notification par e-mail non confirmée.';
        }
      }
      return Response.json(
        {
          ok: true,
          id: target.id,
          mustChangePassword: true,
          ...(autoGenerate ? { password } : {}),
          emailed,
          notified: emailed,
          mailConfigured: isMailConfigured,
          ...(emailError ? { emailError, notifyError: emailError } : {}),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    } else if (body.action === 'userGenerateResetCode') {
      if (!(await verifyAdminReauth(u.passwordHash, body.adminPassword))) {
        return fail(
          'Ré-authentification requise : saisissez votre mot de passe administrateur pour générer un code de réinitialisation.',
          403,
        );
      }
      const id = String(body.id ?? '').trim();
      if (!id) return fail('Compte introuvable', 404);
      const target = await db.user.findUnique({
        where: { id },
        select: { id: true, email: true, active: true },
      });
      if (!target) return fail('Compte introuvable', 404);
      if (!target.active)
        return fail('Réactivez d’abord ce compte avant de générer un code.', 409);
      const code = String(crypto.randomInt(100000, 1000000));
      const hash = await bcrypt.hash(code, 10);
      // Constat 6 : validité réduite à 2 heures (au lieu de 24 heures)
      const expiresAt = new Date(Date.now() + ADMIN_RESET_CODE_TTL_MS);
      await db.$transaction([
        db.otp.updateMany({
          where: { userId: target.id, purpose: 'RESET', consumed: false },
          data: { consumed: true },
        }),
        db.otp.create({
          data: {
            userId: target.id,
            purpose: 'RESET',
            hash,
            expiresAt,
          },
        }),
        db.event.create({
          data: {
            userId: u.id,
            targetUserId: target.id,
            action: 'ADMIN_GENERATED_RESET_CODE',
            ipAddress: clientIp,
            reason: `Code de réinitialisation 2h généré pour ${target.email}`,
          },
        }),
        db.event.create({
          data: {
            userId: target.id,
            action: 'PASSWORD_RESET_RESOLVED',
            ipAddress: clientIp,
            reason: `Code temporaire 2h généré par ${u.firstName} ${u.name}`,
          },
        }),
      ]);
      const isMailConfigured = mailConfigured();
      let emailed = false;
      let emailError = '';
      if (body.sendEmail !== false && isMailConfigured) {
        try {
          await email(
            target.email,
            'e-Reporting — Code de réinitialisation de votre mot de passe',
            `Votre code de réinitialisation e-Reporting est : ${code}\nValable 2 heures (usage unique, 5 tentatives maximum).\n\nSur l’écran de connexion, cliquez sur « Mot de passe oublié ? » puis « J’ai reçu un code à 6 chiffres » pour choisir votre nouveau mot de passe.\n\nONSSA / Reporting DPA — e-Reporting`,
            undefined,
            buildOtpEmailHtml('RESET', code, '2 heures'),
          );
          emailed = true;
        } catch (cause) {
          emailError =
            cause instanceof Error
              ? cause.message
              : 'Envoi par e-mail non confirmé.';
        }
      }
      return Response.json(
        {
          ok: true,
          id: target.id,
          code,
          expiresAt: expiresAt.toISOString(),
          emailed,
          mailConfigured: isMailConfigured,
          ...(emailError ? { emailError } : {}),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    } else if (body.action === 'dismissResetRequest') {
      const id = String(body.id ?? '').trim();
      if (!id) return fail('Compte introuvable', 404);
      const target = await db.user.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!target) return fail('Compte introuvable', 404);
      await db.event.create({
        data: {
          userId: target.id,
          action: 'PASSWORD_RESET_RESOLVED',
          ipAddress: clientIp,
          reason: `Demande clôturée par ${u.firstName} ${u.name}`,
        },
      });
      return Response.json({ ok: true, id: target.id });
    } else if (body.action === 'mailTest') {
      const checked = recipientAddress.safeParse(body.recipient);
      if (!checked.success)
        return fail('Saisissez une adresse e-mail destinataire valide.', 400);
      const status = mailStatus();
      if (!status.configured)
        return fail(
          `Messagerie non configurée. Variables serveur requises : ${status.missing.join(', ')}.`,
          503,
        );
      try {
        const sent = await email(
          checked.data,
          'e-Reporting — Test de la messagerie',
          `Bonjour,\n\nCeci est un e-mail de test envoyé depuis l’administration e-Reporting (Reporting DPA) via ${status.provider.toUpperCase()} (${status.from}).\n\nONSSA / Reporting DPA — e-Reporting`,
          undefined,
          buildOtpEmailHtml('LOGIN', '000000').replace(
            'Pour confirmer votre connexion à la plateforme e-Reporting, saisissez le code à usage unique ci-dessous :',
            'Ceci est un e-mail de vérification envoyé depuis le module de diagnostic messagerie e-Reporting. Votre configuration d’envoi fonctionne correctement.',
          ).replace('000000', 'OK'),
        );
        return Response.json({
          ok: true,
          provider: sent.provider,
          messageId: sent.messageId ?? null,
          from: status.from,
        });
      } catch (cause) {
        return fail(
          cause instanceof Error
            ? cause.message
            : 'Le serveur de messagerie a refusé l’envoi de test.',
          502,
        );
      }
    } else return fail('Action inconnue');
    return Response.json({ ok: true, id: result?.id });
  }
  if (path === 'reports' && method === 'GET') {
    let division: 'DPA' | 'DPPA' = 'DPA';
    try {
      division = parseDivisionCode(req.nextUrl.searchParams.get('division'), 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canAccessDivision(u, division)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    const scope = await allowedServices(u),
      year = Number(req.nextUrl.searchParams.get('year')),
      month = Number(req.nextUrl.searchParams.get('month'));
    const where: any = { serviceId: { in: scope }, divisionCode: division };
    if (year) where.year = year;
    if (month) where.month = month;
    if (req.nextUrl.searchParams.get('summary') === '1') {
      return Response.json(
        await db.report.findMany({ where, select: { serviceId: true } }),
      );
    }
    const rows = await db.report.findMany({
      where,
      include: {
        service: { include: { division: { include: { region: true } } } },
        events: {
          where: { action: 'revoquer' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { user: { select: { role: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return Response.json(
      rows.map(({ events, ...report }) => ({
        ...report,
        revokedByRole:
          report.status === 'REVOQUE'
            ? (events[0]?.user?.role ?? null)
            : null,
      })),
    );
  }
  if (path === 'report' && method === 'POST') {
    let divisionCode: 'DPA' | 'DPPA' = 'DPA';
    try {
      divisionCode = parseDivisionCode(body.divisionCode, 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canEditDivisionReport(u, divisionCode, String(body.serviceId || '')))
      return fail('Chef de service habilité requis', 403);
    const serviceId = u.serviceId!,
      year = Number(body.year),
      month = Number(body.month);
    if (
      !Number.isInteger(year) ||
      year < 1900 ||
      year > 9999 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    )
      return fail('Période incorrecte');
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data))
      return fail('Données invalides');
    const data = obj(body.data);
    const serviceRecord = await db.service.findUnique({
      where: { id: serviceId },
      include: { rights: true },
    });
    if (!serviceRecord) return fail('Service introuvable', 404);
    const key = {
      serviceId_divisionCode_year_month: {
        serviceId,
        divisionCode,
        year,
        month,
      },
    };
    const old = await db.report.findUnique({ where: key });
    if (old && !['BROUILLON', 'REVOQUE', 'CORRIGE'].includes(old.status))
      return fail('Rapport verrouillé', 409);
    if ((old?.updatedAt.toISOString() ?? null) !== (body.version ?? null))
      return fail(
        'Rapport modifié. Rechargez la période avant de réessayer.',
        409,
      );
    const previous = obj(old?.data);

    let next: Input;
    if (divisionCode === 'DPPA') {
      const expected = effectiveDppaRubrics(
        serviceRecord.rights.filter((r) => r.divisionCode === 'DPPA'),
        serviceRecord.kind,
      );
      const checked = sanitizeAndValidateDppaPayload({
        expected,
        previous,
        data,
      });
      if (!checked.ok) return fail(checked.error, checked.status);
      next = checked.next;
    } else {
      const expected = effectiveRubrics(
        serviceRecord.rights.filter((r) => r.divisionCode !== 'DPPA'),
        serviceRecord.kind,
      );
      const previousCompleted = Array.isArray(previous.__completed)
        ? previous.__completed.map(String)
        : [];
      const rawCompleted = data.__completed ?? [];
      if (
        !Array.isArray(rawCompleted) ||
        !isValidCompletedProgression(
          expected,
          previousCompleted,
          rawCompleted.map(String),
        )
      )
        return fail('Complétez les rubriques dans l’ordre du canevas');
      const completed = expected.filter((id) =>
        rawCompleted.map(String).includes(id),
      );
      next = { ...previous, __completed: completed };
      for (const [cell, value] of Object.entries(data)) {
        if (cell === '__completed' || cell === '__tables') continue;
        if (Object.hasOwn(previous, cell) && previous[cell] === value) continue;
        const field = numericCells.get(cell);
        if (!field || !expected.some((id) => id === field.rubric)) {
          return fail('Cellule non habilitée : ' + cell, 403);
        }
        const number = readNumber(value);
        if (
          value !== '' &&
          (number === undefined ||
            !Number.isSafeInteger(number) ||
            (field.percent && number > 100))
        )
          return fail(
            'Veuillez saisir un chiffre rond (sans décimale) pour « ' +
              field.label +
              ' »',
          );
        if (value === '') delete next[cell];
        else next[cell] = number;
      }
      if (data.__tables !== undefined) {
        if (!Array.isArray(data.__tables) || data.__tables.length > 200)
          return fail('Tableau dynamique invalide');
        const previousRows = Array.isArray(previous.__tables)
          ? previous.__tables
          : [];
        const preserved = previousRows.filter(
          (row) => !expected.some((id) => id === row.rubric),
        );
        const active = [];
        for (const row of data.__tables) {
          const fields = dynamicFields[row?.rubric];
          if (
            !Array.isArray(fields) ||
            !Array.isArray(row.values) ||
            row.values.length > fields.length
          )
            return fail('Ligne dynamique invalide');
          if (!expected.some((id) => id === row.rubric)) {
            if (
              preserved.some(
                (item) => JSON.stringify(item) === JSON.stringify(row),
              )
            )
              continue;
            return fail('Rubrique non habilitée', 403);
          }
          if (
            previousRows.some(
              (item) => JSON.stringify(item) === JSON.stringify(row),
            )
          ) {
            active.push(row);
            continue;
          }
          const values = fields.map((_, index) => row.values[index] ?? '');
          if (
            values.some((value, index) => {
              if (value === '') return false;
              const kind = fields[index].kind;
              if (kind === 'number') {
                const num = readNumber(value);
                return num === undefined || !Number.isSafeInteger(num);
              }
              if (typeof value !== 'string' || value.length > 1000) return true;
              if (kind !== 'date') return false;
              const date = new Date(value + 'T00:00:00Z');
              return (
                !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
                isNaN(date.getTime()) ||
                date.toISOString().slice(0, 10) !== value
              );
            })
          )
            return fail(
              'Veuillez saisir des chiffres ronds (sans décimale) dans les lignes de ' +
                row.rubric,
            );
          if (values.some((value) => value !== ''))
            active.push({ rubric: row.rubric, values });
        }
        next.__tables = [...preserved, ...active];
      }
      const dpaViolations = evaluateDpaBusinessRules(next, { expected });
      if (dpaViolations.length > 0) {
        return fail(dpaViolations[0].message, 400);
      }
    }
    const status =
      old?.status === 'REVOQUE' || old?.status === 'CORRIGE'
        ? 'CORRIGE'
        : 'BROUILLON';
    const saved = await db.$transaction(async (tx) => {
      if (old) {
        const result = await tx.report.updateMany({
          where: { id: old.id, status: old.status, updatedAt: old.updatedAt },
          data: { data: next, status },
        });
        if (result.count !== 1) return null;
      }
      const report = old
        ? await tx.report.findUniqueOrThrow({ where: { id: old.id } })
        : await tx.report.create({
            data: { serviceId, divisionCode, year, month, data: next, status },
          });
      await tx.event.create({
        data: {
          userId: u.id,
          reportId: report.id,
          action: old ? 'MODIFICATION' : 'CREATION',
          oldStatus: old?.status,
          newStatus: status,
        },
      });
      return report;
    });
    return saved
      ? Response.json(saved)
      : fail('Rapport modifié simultanément', 409);
  }
  if (path === 'workflow' && method === 'POST') {
    const report = await db.report.findUnique({
      where: { id: String(body.id) },
      include: { service: true },
    });
    if (!report) return fail('Rapport introuvable', 404);
    if (!canAccessDivision(u, report.divisionCode)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    const action = String(body.action);
    let status: 'SOUMIS' | 'VALIDE' | 'REVOQUE';
    let submissionData: Input | undefined;
    if (action === 'soumettre') {
      if (
        !canEditDivisionReport(u, report.divisionCode, report.serviceId) ||
        !['BROUILLON', 'CORRIGE'].includes(report.status)
      )
        return fail('Soumission non autorisée', 403);
      const rights = await db.rubricRight.findMany({
        where: {
          serviceId: report.serviceId,
          divisionCode: report.divisionCode,
        },
      });
      if (report.divisionCode === 'DPPA') {
        const expected = effectiveDppaRubrics(rights, report.service.kind);
        const editableExpected = dppaEditableRubrics(expected);
        const completed = obj(report.data).__completed;
        if (!expected.length) return fail('Aucune rubrique DPPA habilitée', 409);
        if (
          !Array.isArray(completed) ||
          editableExpected.some((id) => !completed.includes(id))
        )
          return fail(
            'Rubriques DPPA incomplètes : ' +
              editableExpected
                .filter(
                  (id) => !Array.isArray(completed) || !completed.includes(id),
                )
                .join(', '),
            409,
          );
        const ruleViolations = evaluateDppaBusinessRules(obj(report.data), {
          expected,
          checkCrossVtoVI: true,
        });
        if (ruleViolations.length > 0) {
          return fail(ruleViolations[0].message, 409);
        }
        submissionData = {
          ...obj(report.data),
          __completed: normalizeDppaCompletedList(expected, expected),
        };
      } else {
        const expected = effectiveRubrics(rights, report.service.kind);
        const completed = obj(report.data).__completed;
        if (!expected.length) return fail('Aucune rubrique habilitée', 409);
        if (
          !Array.isArray(completed) ||
          expected.some((id) => !completed.includes(id))
        )
          return fail(
            'Rubriques incomplètes : ' +
              expected
                .filter(
                  (id) => !Array.isArray(completed) || !completed.includes(id),
                )
                .join(', '),
            409,
          );
        const dpaRuleViolations = evaluateDpaBusinessRules(obj(report.data), {
          expected,
        });
        if (dpaRuleViolations.length > 0) {
          return fail(dpaRuleViolations[0].message, 409);
        }
      }
      status = 'SOUMIS';
    } else if (action === 'valider' || action === 'revoquer') {
      const allowedDecision = canDecideDivisionWorkflow({
        user: u,
        division: report.divisionCode,
        action,
        serviceDivisionId: report.service.divisionId,
        reportStatus: report.status,
      });
      if (!allowedDecision)
        return fail(
          action === 'valider'
            ? 'Validation non autorisée'
            : 'Révocation non autorisée',
          403,
        );
      status = action === 'valider' ? 'VALIDE' : 'REVOQUE';
      if (
        status === 'REVOQUE' &&
        (typeof body.reason !== 'string' || !body.reason.trim())
      )
        return fail('Motif de révocation obligatoire');
    } else return fail('Action inconnue');
    let validatedData: Input | undefined = submissionData;
    if (status === 'VALIDE') {
      const rights = await db.rubricRight.findMany({
        where: {
          serviceId: report.serviceId,
          divisionCode: report.divisionCode,
        },
      });
      const expected =
        report.divisionCode === 'DPPA'
          ? effectiveDppaRubrics(rights, report.service.kind)
          : effectiveRubrics(rights, report.service.kind);
      validatedData = { ...obj(report.data), __completed: expected };
    }
    const updated = await db.$transaction(async (tx) => {
      const result = await tx.report.updateMany({
        where: {
          id: report.id,
          status: report.status,
          updatedAt: report.updatedAt,
        },
        data: {
          status,
          reason: status === 'REVOQUE' ? body.reason.trim() : null,
          ...(validatedData ? { data: validatedData } : {}),
        },
      });
      if (result.count !== 1) return null;
      await tx.event.create({
        data: {
          userId: u.id,
          reportId: report.id,
          action,
          oldStatus: report.status,
          newStatus: status,
          reason: status === 'REVOQUE' ? body.reason.trim() : null,
        },
      });
      return tx.report.findUnique({ where: { id: report.id } });
    });
    return updated
      ? Response.json(updated)
      : fail('Rapport modifié simultanément', 409);
  }
  if (path === 'events') {
    const scope = await allowedServices(u);
    const id = String(req.nextUrl.searchParams.get('id') || '');
    const report = await db.report.findUnique({ where: { id } });
    if (
      !report ||
      !scope.includes(report.serviceId) ||
      !canAccessDivision(u, report.divisionCode)
    )
      return fail('Accès refusé', 403);
    return Response.json(
      await db.event.findMany({
        where: { reportId: id },
        include: {
          user: { select: { name: true, firstName: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
  }
  const reportEmail =
    method === 'POST' &&
    (path === 'export/email' ||
      path === 'analytics/email' ||
      path === 'dca/export/email');
  const checkedRecipient = reportEmail
    ? recipientAddress.safeParse(body.recipient)
    : null;
  if (checkedRecipient && !checkedRecipient.success)
    return fail('Saisissez une seule adresse e-mail valide.');
  const recipient = checkedRecipient?.success ? checkedRecipient.data : null;

  if (
    (method === 'GET' && (path === 'dca/overview' || path === 'dca/export')) ||
    (reportEmail && path === 'dca/export/email')
  ) {
    if (!canViewDcaWorkspace(u)) {
      return fail(
        'Accès réservé à la Direction du Contrôle de l’Alimentation (DCA).',
        403,
      );
    }
    if (recipient && !mailConfigured()) {
      return fail(
        'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
        503,
      );
    }
    const params = req.nextUrl.searchParams;
    const rawDiv = (params.get('division') ?? 'ALL').trim().toUpperCase();
    const divFilter: DcaDivisionFilter =
      rawDiv === 'DPA' || rawDiv === 'DPPA' ? rawDiv : 'ALL';
    const year = Number(params.get('year')) || new Date().getFullYear();
    const month = Number(params.get('month')) || 11;
    const mode = params.get('mode') === 'year' ? 'year' : 'month';
    const trend = params.get('trend') === 'years' ? 'years' : 'months';
    const span = Number(params.get('span') ?? 5);
    const regionId = params.get('regionId') ?? 'all';
    const serviceId = params.get('serviceId') ?? 'all';
    const statusFilter = params.get('status') ?? 'ALL';
    const minYear = Math.max(1900, year - (trend === 'years' ? span - 1 : 1));

    const [rawServices, rawReports] = await Promise.all([
      db.service.findMany({
        include: {
          rights: {
            select: { divisionCode: true, rubricId: true, enabled: true },
          },
          division: {
            select: { name: true, region: { select: { id: true, name: true } } },
          },
        },
        orderBy: { name: 'asc' },
      }),
      db.report.findMany({
        where: { year: { gte: minYear, lte: year } },
        select: {
          serviceId: true,
          divisionCode: true,
          year: true,
          month: true,
          status: true,
          data: true,
          events: {
            where: { action: 'revoquer' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { user: { select: { role: true } } },
          },
        },
      }),
    ]);

    const catalogServices = rawServices.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      divisionName: s.division.name,
      region: s.division.region,
      rights: s.rights,
    }));
    const dpaReports = rawReports
      .filter((r) => r.divisionCode === 'DPA')
      .map(({ events, ...r }) => ({
        ...r,
        revokedByRole:
          r.status === 'REVOQUE' ? (events[0]?.user?.role ?? null) : null,
      }));
    const dppaReports = rawReports
      .filter((r) => r.divisionCode === 'DPPA')
      .map(({ events, ...r }) => ({
        ...r,
        revokedByRole:
          r.status === 'REVOQUE' ? (events[0]?.user?.role ?? null) : null,
      }));

    const overview = analyzeDcaOverview({
      division: divFilter,
      regionId: regionId === 'all' ? '' : regionId,
      serviceId: serviceId === 'all' ? '' : serviceId,
      status: statusFilter,
      year,
      month,
      mode,
      trend,
      span,
      services: catalogServices,
      dpaReports,
      dppaReports,
    });

    if (recipient) {
      return sendReportEmail(
        recipient,
        `Pilotage DCA · ${overview.periodLabel}`,
        await exportDcaOverview(overview, 'pdf'),
      );
    }
    if (path === 'dca/overview') {
      return Response.json(overview, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    const type = params.get('type');
    if (type !== 'xlsx' && type !== 'pdf') return fail('Format inconnu');
    return exportDcaOverview(overview, type);
  }

  if (
    (method === 'GET' &&
      (path === 'analytics' || path === 'analytics/export')) ||
    (reportEmail && path === 'analytics/email')
  ) {
    const params = req.nextUrl.searchParams;
    let division: 'DPA' | 'DPPA' = 'DPA';
    try {
      division = parseDivisionCode(params.get('division'), 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canAccessDivision(u, division)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    let filters;
    try {
      filters = division === 'DPPA' ? parseDppaFilters(params) : parseFilters(params);
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Filtres invalides');
    }
    const scope = await allowedServices(u);
    const scoped = await db.service.findMany({
      where: { id: { in: scope } },
      select: {
        id: true,
        name: true,
        division: { select: { region: { select: { id: true, name: true } } } },
      },
    });
    const services = scoped.map(({ division: div, ...service }) => ({
      ...service,
      region: div.region,
    }));
    const eligible =
      filters.group === 'all'
        ? services
        : services.filter((service) =>
            filters.ids.includes(
              filters.group === 'region' ? service.region.id : service.id,
            ),
          );
    if (
      filters.group !== 'all' &&
      filters.ids.some(
        (id) =>
          !eligible.some(
            (service) =>
              (filters.group === 'region' ? service.region.id : service.id) ===
              id,
          ),
      )
    )
      return fail('Périmètre non autorisé', 403);
    if (recipient && !mailConfigured())
      return fail(
        'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
        503,
      );
    const minCompareYear = filters.compareYears?.length
      ? Math.min(...filters.compareYears)
      : filters.year;
    const maxCompareYear = filters.compareYears?.length
      ? Math.max(...filters.compareYears)
      : filters.year;
    const reports = await db.report.findMany({
      where: {
        divisionCode: division,
        serviceId: { in: eligible.map((service) => service.id) },
        year: {
          gte: Math.max(
            1900,
            Math.min(
              filters.year - (filters.trend === 'years' ? filters.span - 1 : 1),
              minCompareYear - 1,
            ),
          ),
          lte: Math.max(filters.year, maxCompareYear),
        },
      },
      select: {
        serviceId: true,
        year: true,
        month: true,
        status: true,
        data: true,
      },
    });
    if (division === 'DPPA') {
      const analysis = analyzeDppa(
        filters,
        eligible,
        reports.filter((report) => report.status === 'VALIDE'),
        reports,
      );
      if (recipient)
        return sendReportEmail(
          recipient,
          `Reporting DPPA ${analysis.period}`,
          await exportDppaAnalysis(analysis, 'pdf'),
        );
      if (path === 'analytics')
        return Response.json(analysis, {
          headers: { 'Cache-Control': 'private, no-store' },
        });
      const type = params.get('type');
      if (type !== 'xlsx' && type !== 'pdf') return fail('Format inconnu');
      return exportDppaAnalysis(analysis, type);
    }
    const analysis = analyze(
      filters,
      eligible,
      reports.filter((report) => report.status === 'VALIDE'),
      reports,
    );
    if (recipient)
      return sendReportEmail(
        recipient,
        `Reporting ${analysis.period}`,
        await exportAnalysis(analysis, 'pdf'),
      );
    if (path === 'analytics')
      return Response.json(analysis, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    const type = params.get('type');
    if (type !== 'xlsx' && type !== 'pdf') return fail('Format inconnu');
    return exportAnalysis(analysis, type);
  }
  if (path === 'manual') {
    const scope = resolveAuthorizedManualScope(
      u.role,
      req.nextUrl.searchParams.get('profile'),
    );
    const fmt = req.nextUrl.searchParams.get('format');
    if (fmt === 'pptx') return buildUserManualPptx(scope);
    return buildUserManualPdf(scope);
  }
  if (path === 'reporting') {
    let division: 'DPA' | 'DPPA' = 'DPA';
    try {
      division = parseDivisionCode(req.nextUrl.searchParams.get('division'), 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canAccessDivision(u, division)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    const scope = await allowedServices(u),
      year = Number(req.nextUrl.searchParams.get('year')),
      month = Number(req.nextUrl.searchParams.get('month'));
    const where: any = {
      serviceId: { in: scope },
      divisionCode: division,
      status: 'VALIDE',
    };
    if (year) where.year = year;
    if (month) where.month = month;
    const rr = await db.report.findMany({
      where,
      include: {
        service: { include: { division: { include: { region: true } } } },
      },
    });
    const byRegion = Object.entries(
      rr.reduce((a: Record<string, number>, r) => {
        const name = r.service.division.region.name;
        a[name] = (a[name] || 0) + 1;
        return a;
      }, {}),
    );
    if (division === 'DPPA') {
      const merged = aggregateDppaReportsData(rr);
      const synthesis = buildDppaSynthesis(merged);
      return Response.json({
        division: 'DPPA',
        count: rr.length,
        synthesis,
        totals: synthesis.totals,
        byRegion,
      });
    }
    const totals: Record<string, number> = {};
    for (const r of rr)
      for (const [key, field] of numericCells) {
        const value = readNumber(obj(r.data)[key]);
        if (!field.percent && value !== undefined)
          totals[key] = Number(((totals[key] ?? 0) + value).toPrecision(14));
      }
    for (const [key] of calculatedCells) {
      const value = calculate(key, totals);
      if (value !== undefined) totals[key] = value;
    }
    return Response.json({
      division: 'DPA',
      count: rr.length,
      totals,
      byRegion,
    });
  }
  if (
    (method === 'GET' && path === 'export') ||
    (reportEmail && path === 'export/email')
  ) {
    const params = req.nextUrl.searchParams;
    if (params.get('scope') === 'total') {
      let division: 'DPA' | 'DPPA' = 'DPA';
      try {
        division = parseDivisionCode(params.get('division'), 'DPA');
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'Division invalide');
      }
      if (!canAccessDivision(u, division)) {
        return fail('Accès non autorisé à cette division', 403);
      }
      if (u.role === 'CHEF_SERVICE' || u.role === 'DIRECTEUR_DCSP') {
        return fail(
          'La consolidation multi-services est réservée aux directions régionales, divisions et direction centrale.',
          403,
        );
      }
      let parsed;
      try {
        parsed = parseConsolidatedParams(params);
      } catch (error) {
        return fail(
          error instanceof Error ? error.message : 'Paramètres invalides',
        );
      }
      const type = params.get('type');
      if (!recipient && type !== 'pdf' && type !== 'xlsx') {
        return fail('Format inconnu');
      }
      const scope = await allowedServices(u);
      const scopedServices = await db.service.findMany({
        where: { id: { in: scope } },
        select: {
          id: true,
          name: true,
          kind: true,
          division: {
            select: {
              id: true,
              name: true,
              region: { select: { id: true, name: true } },
            },
          },
        },
      });
      let eligibleServices = scopedServices;
      if (parsed.regionId) {
        const isCentral = isNationalScopeRole(u.role);
        if (
          !isCentral &&
          !scopedServices.every(
            (service) => service.division.region.id === parsed.regionId,
          )
        ) {
          return fail('Périmètre non autorisé', 403);
        }
        eligibleServices = scopedServices.filter(
          (service) => service.division.region.id === parsed.regionId,
        );
        if (!eligibleServices.length) {
          return fail('Périmètre non autorisé', 403);
        }
      }
      if (!eligibleServices.length) {
        return fail('Aucun service vétérinaire dans votre périmètre.', 404);
      }
      const rawReports = await db.report.findMany({
        where: {
          divisionCode: division,
          serviceId: { in: eligibleServices.map((service) => service.id) },
          year: parsed.year,
          month: parsed.month,
        },
        select: {
          id: true,
          serviceId: true,
          status: true,
          data: true,
        },
      });
      const validatedReports = rawReports.filter(
        (report) => report.status === 'VALIDE',
      );
      const gate = evaluateConsolidatedGate({
        role: u.role,
        validatedCount: validatedReports.length,
        totalServiceCount: eligibleServices.length,
        regionFiltered: Boolean(parsed.regionId),
      });
      if (!gate.allowed) {
        return fail(
          gate.reason ||
            'Tous les rapports du périmètre doivent être validés avant d’exploiter le total consolidé.',
          409,
        );
      }
      const includedReports = validatedReports;
      const serviceById = new Map(
        eligibleServices.map((service) => [service.id, service]),
      );
      const includedServices = includedReports
        .map((report) => {
          const service = serviceById.get(report.serviceId);
          if (!service) return null;
          return {
            serviceId: service.id,
            serviceName: service.name,
            serviceKind: service.kind,
            divisionName: service.division.name,
            regionName: service.division.region.name,
            status: report.status,
            revokedByRole: null,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
      const meta = describeConsolidatedScope({
        role: u.role,
        year: parsed.year,
        month: parsed.month,
        statusFilter: 'VALIDE',
        includedCount: includedReports.length,
        totalServiceCount: eligibleServices.length,
        regionFilterName:
          isNationalScopeRole(u.role) && parsed.regionId
            ? eligibleServices[0]?.division.region.name
            : undefined,
        regionName: eligibleServices[0]?.division.region.name,
        divisionName: eligibleServices[0]?.division.name,
      });
      const consolidatedInput = {
        year: parsed.year,
        month: parsed.month,
        scopeLabel: meta.scopeLabel,
        subtitle: meta.subtitle,
        filenameSlug: meta.filenameSlug,
        statusLabel: meta.statusLabel,
        totalServiceCount: eligibleServices.length,
        isNational: meta.isNational,
        reports: includedReports,
        services: includedServices,
      };
      if (recipient) {
        if (!mailConfigured())
          return fail(
            'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
            503,
          );
        const pdfResp =
          division === 'DPPA'
            ? await exportDppaConsolidatedReport(consolidatedInput, 'pdf')
            : await exportConsolidatedReport(consolidatedInput, 'pdf');
        return sendReportEmail(recipient, meta.emailSubject, pdfResp);
      }
      if (division === 'DPPA') {
        return exportDppaConsolidatedReport(
          consolidatedInput,
          type as 'pdf' | 'xlsx',
        );
      }
      return exportConsolidatedReport(
        consolidatedInput,
        type as 'pdf' | 'xlsx',
      );
    }
    const id = params.get('id');
    const reportRow = await db.report.findUnique({
      where: { id: String(id) },
      include: {
        service: true,
        events: {
          where: { action: 'revoquer' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { user: { select: { role: true } } },
        },
      },
    });
    if (
      !reportRow ||
      (await allowedServices(u)).includes(reportRow.serviceId) === false ||
      !canAccessDivision(u, reportRow.divisionCode)
    )
      return fail('Accès refusé', 403);
    if (
      (u.role === 'CHEF_SERVICE' || u.role === 'DIRECTEUR_DCSP') &&
      reportRow.status !== 'VALIDE'
    ) {
      return fail(
        'L’exploitation de ce rapport n’est autorisée qu’après sa validation définitive.',
        403,
      );
    }
    const { events: revEvents, ...reportBase } = reportRow;
    const report = {
      ...reportBase,
      revokedByRole:
        reportBase.status === 'REVOQUE'
          ? (revEvents[0]?.user?.role ?? null)
          : null,
    };
    if (recipient) {
      if (!mailConfigured())
        return fail(
          'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
          503,
        );
      const pdfResp =
        reportRow.divisionCode === 'DPPA'
          ? await exportDppaReport(report, 'pdf')
          : await exportReport(report, 'pdf');
      return sendReportEmail(
        recipient,
        `Rapport ${reportRow.divisionCode} ${report.month}/${report.year} · ${report.service.name}`,
        pdfResp,
      );
    }
    const type = params.get('type');
    if (type !== 'pdf' && type !== 'xlsx') return fail('Format inconnu');
    if (reportRow.divisionCode === 'DPPA') {
      return exportDppaReport(report, type);
    }
    return exportReport(report, type);
  }
  return fail('Route inconnue', 404);
}
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ route: string[] }> },
) {
  try {
    return await handle(req, 'GET', (await ctx.params).route);
  } catch (e) {
    console.error(e);
    return e && typeof e === 'object' && 'code' in e && e.code === 'P2002'
      ? fail('Un enregistrement existe déjà ou vient d’être créé', 409)
      : fail('Erreur serveur', 500);
  }
}
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ route: string[] }> },
) {
  try {
    return await handle(req, 'POST', (await ctx.params).route);
  } catch (e) {
    console.error(e);
    return e && typeof e === 'object' && 'code' in e && e.code === 'P2002'
      ? fail('Un enregistrement existe déjà ou vient d’être créé', 409)
      : fail('Erreur serveur', 500);
  }
}
