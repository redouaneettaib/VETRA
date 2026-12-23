import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

export const SESSION_ABSOLUTE_SECONDS = 12 * 60 * 60; // 12 heures maximum
export const ADMIN_RESET_CODE_TTL_MS = 2 * 60 * 60_000; // 2 heures (au lieu de 24h)
export const EMAIL_CHANGE_TOKEN_TTL_MS = 2 * 60 * 60_000; // 2 heures
export const ACCOUNT_LOCKOUT_THRESHOLD = 5;
export const ACCOUNT_LOCKOUT_DURATION_MS = 15 * 60_000; // 15 minutes
export const OTP_LOCKOUT_DURATION_MS = 30 * 60_000; // 30 minutes

export const LOGIN_IP_WINDOW_MS = 15 * 60_000;
export const LOGIN_IP_MAX_ATTEMPTS = 15;
export const RESET_REQUEST_WINDOW_MS = 60 * 60_000; // 1 heure
export const RESET_REQUEST_MAX_PER_HOUR = 5;
export const OTP_DAILY_WINDOW_MS = 24 * 60 * 60_000; // 24 heures
export const OTP_DAILY_MAX_ATTEMPTS = 20;

const PRIVILEGED_OTP_ROLES = new Set([
  'DIRECTION_CENTRALE',
  'DIRECTION_DPPA',
  'DIRECTION_DCA',
]);

// Constant dummy bcrypt hash used to equalize login latency when account does not exist
export const DUMMY_BCRYPT_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7e9J8uV2p2g2qX0S1n2n2x7o6s8K9uW';

export function getSessionIdleSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = Number(env.SESSION_IDLE_MINUTES ?? 30);
  if (!Number.isFinite(raw) || raw <= 0) return 30 * 60;
  const clamped = Math.min(120, Math.max(5, Math.round(raw)));
  return clamped * 60;
}

/**
 * Identifie l'adresse IP cliente de façon fiable derrière Nginx.
 * Priorité à X-Real-IP (fixé à $remote_addr par Nginx), sinon la DERNIÈRE entrée
 * de X-Forwarded-For (jamais la première, qui est contrôlée par le client).
 */
export function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return sanitizeIp(realIp);

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return sanitizeIp(parts[parts.length - 1]);
    }
  }
  return 'local';
}

function sanitizeIp(raw: string): string {
  const cleaned = raw.replace(/[^\da-fA-F.:]/g, '').slice(0, 64);
  return cleaned || 'local';
}

/**
 * Vérification CSRF stricte sur les requêtes mutantes (POST) :
 * - Compare Origin à APP_URL (configuré dans .env) en priorité, sinon à Host.
 * - En production (hors aperçu), exige Origin OU Sec-Fetch-Site: same-origin.
 */
export function verifyCsrfOrigin(
  req: NextRequest,
  env: NodeJS.ProcessEnv = process.env,
  preview = false,
): { ok: true } | { ok: false; error: string } {
  const originHeader = req.headers.get('origin')?.trim() || '';
  const secFetchSite = req.headers.get('sec-fetch-site')?.trim().toLowerCase() || '';
  const appUrlRaw = env.APP_URL?.trim() || '';

  const allowedOrigins = new Set<string>();
  const allowedHosts = new Set<string>();

  if (appUrlRaw) {
    for (const part of appUrlRaw.split(',')) {
      const candidate = part.trim();
      if (!candidate) continue;
      try {
        const parsed = new URL(candidate);
        allowedOrigins.add(parsed.origin.toLowerCase());
        allowedHosts.add(parsed.host.toLowerCase());
      } catch {
        // ignore invalid entry
      }
    }
  }

  const hostHeader = (
    (preview ? req.headers.get('x-forwarded-host') : null) ||
    req.headers.get('host') ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (originHeader) {
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(originHeader);
    } catch {
      return { ok: false, error: 'Origine de requête invalide' };
    }
    if (!preview && allowedOrigins.size > 0) {
      if (!allowedOrigins.has(parsedOrigin.origin.toLowerCase())) {
        return { ok: false, error: 'Origine de requête non autorisée' };
      }
      return { ok: true };
    }
    if (hostHeader && parsedOrigin.host.toLowerCase() !== hostHeader) {
      return { ok: false, error: 'Origine de requête non autorisée' };
    }
    return { ok: true };
  }

  // No Origin header provided
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return { ok: false, error: 'Requête cross-site refusée' };
  }

  const requireStrictOrigin =
    !preview && (env.NODE_ENV === 'production' || allowedOrigins.size > 0);
  if (requireStrictOrigin && secFetchSite !== 'same-origin') {
    return {
      ok: false,
      error: 'En-tête d’origine requis pour cette opération.',
    };
  }

  return { ok: true };
}

/**
 * Politique OTP : désactivée pour le compte administrateur national (ADMIN_NATIONAL).
 * En production, l'OTP reste obligatoire pour les profils de direction centrale
 * (DIRECTION_CENTRALE, DIRECTION_DPPA, DIRECTION_DCA) même si REQUIRE_LOGIN_OTP=false.
 */
export function isOtpMandatoryForRole(
  role: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (role === 'ADMIN_NATIONAL') {
    return false;
  }
  if (env.NODE_ENV === 'production' && PRIVILEGED_OTP_ROLES.has(role)) {
    return true;
  }
  return env.REQUIRE_LOGIN_OTP !== 'false';
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password1234',
  'password12345',
  'password2024',
  'password2025',
  'password2026',
  'motdepasse12',
  'motdepasse123',
  'motdepasse2025',
  'motdepasse2026',
  'azertyuiop12',
  'azerty123456',
  'qwerty123456',
  'qwertyuiop12',
  '123456789012',
  '1234567890123',
  '000000000000',
  'administrator1',
  'administrateur',
  'admin1234567',
  'admin12345678',
  'admin@vetra.local',
  'onssa1234567',
  'onssa2024',
  'onssa2025',
  'onssa2026',
  'onssa20252026',
  'vetra1234567',
  'vetra2024',
  'vetra2025',
  'vetra2026',
  'vetra20252026',
  'maroc1234567',
  'casablanca12',
  'rabat1234567',
  'welcome12345',
  'bienvenue123',
  'changeme1234',
  'letmein12345',
  'iloveyou1234',
]);

/**
 * Politique de robustesse des mots de passe :
 * - 12 à 72 octets UTF-8
 * - Au moins 3 catégories sur 4 (majuscule, minuscule, chiffre, caractère spécial)
 * - Refus des mots de passe courants / compromis / séquences triviales
 * - Refus si le mot de passe reprend l'e-mail ou le nom de l'agent
 */
export function validatePasswordStrength(
  password: string,
  context?: { email?: string; name?: string; firstName?: string },
): { ok: true } | { ok: false; error: string } {
  if (typeof password !== 'string' || password.length < 12) {
    return {
      ok: false,
      error: 'Le mot de passe doit contenir au moins 12 caractères.',
    };
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return {
      ok: false,
      error: 'Le mot de passe ne doit pas dépasser 72 octets.',
    };
  }

  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/\d/.test(password)) classes += 1;
  if (/[^A-Za-z0-9]/.test(password)) classes += 1;
  if (classes < 3) {
    return {
      ok: false,
      error:
        'Le mot de passe doit combiner au moins 3 catégories parmi : majuscules, minuscules, chiffres et caractères spéciaux.',
    };
  }

  const normalized = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (
    COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) ||
    COMMON_WEAK_PASSWORDS.has(normalized)
  ) {
    return {
      ok: false,
      error:
        'Ce mot de passe est trop courant ou compromis. Choisissez une phrase secrète unique.',
    };
  }

  // Reject single repeated character or trivial keyboard/numeric runs
  if (/^(.)\1{5,}$/.test(normalized) || /(012345|123456|abcdef|azerty|qwerty)/i.test(normalized)) {
    return {
      ok: false,
      error:
        'Le mot de passe contient une séquence triviale. Choisissez un mot de passe plus robuste.',
    };
  }

  if (context) {
    const lowerPw = password.toLowerCase();
    const localPart = context.email?.split('@')[0]?.trim().toLowerCase() ?? '';
    const tokens = [
      localPart,
      context.name?.trim().toLowerCase() ?? '',
      context.firstName?.trim().toLowerCase() ?? '',
    ].filter((t) => t.length >= 4);
    for (const token of tokens) {
      if (lowerPw.includes(token)) {
        return {
          ok: false,
          error:
            'Le mot de passe ne doit pas contenir votre nom, prénom ou identifiant e-mail.',
        };
      }
    }
  }

  return { ok: true };
}

/**
 * Garde-fou souveraineté / CNDP-DGSSI pour le module d'analyse IA externe (Google Gemini).
 * En production, l'activation exige GEMINI_API_KEY ET ENABLE_EXTERNAL_AI=true.
 */
export function isExternalAiAllowed(
  env: NodeJS.ProcessEnv = process.env,
  preview = false,
): { allowed: boolean; reason?: string } {
  const apiKey = env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    return {
      allowed: false,
      reason:
        'Le module d’analyse IA externe est désactivé sur ce serveur (GEMINI_API_KEY non renseignée).',
    };
  }
  const explicitFlag = env.ENABLE_EXTERNAL_AI?.trim().toLowerCase();
  if (explicitFlag === 'false') {
    return {
      allowed: false,
      reason:
        'Le module d’analyse IA externe est désactivé par la politique de sécurité (ENABLE_EXTERNAL_AI=false).',
    };
  }
  if (!preview && env.NODE_ENV === 'production' && explicitFlag !== 'true') {
    return {
      allowed: false,
      reason:
        'L’envoi de données consolidées vers un service d’IA externe est désactivé par défaut en production. Une validation formelle RSSI/Direction (ENABLE_EXTERNAL_AI=true) est requise.',
    };
  }
  return { allowed: true };
}

/**
 * Compteur glissant en mémoire (complété par le verrouillage persistant en base de données).
 */
export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly windowMs: number,
    private readonly maxAttempts: number,
    private readonly maxEntries = 10_000,
  ) {}

  isLimited(key: string, now = Date.now()): boolean {
    const entry = this.buckets.get(key);
    if (!entry) return false;
    if (entry.resetAt <= now) {
      this.buckets.delete(key);
      return false;
    }
    return entry.count >= this.maxAttempts;
  }

  record(key: string, now = Date.now()): number {
    const entry = this.buckets.get(key);
    let count: number;
    if (!entry || entry.resetAt <= now) {
      count = 1;
      this.buckets.set(key, { count, resetAt: now + this.windowMs });
    } else {
      entry.count += 1;
      count = entry.count;
    }
    if (this.buckets.size > this.maxEntries) {
      for (const [k, v] of this.buckets) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }
    return count;
  }

  clear(key: string): void {
    this.buckets.delete(key);
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}
