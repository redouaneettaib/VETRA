import type { Kind, Role, Status } from '@prisma/client';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { CANEVAS, RUBRICS } from './canevas';
import {
  calculate,
  calculatedCells,
  defaultRubricsForKind,
  dynamicFields,
  effectiveRubrics,
  isValidCompletedProgression,
  numericCells,
  readNumber,
} from './forms';
import { analyze, parseFilters } from './analytics';
import { z } from 'zod';
import { exportAnalysis } from './reporting-export';
import { exportConsolidatedReport, exportReport } from './exports';
import { buildUserManualPdf } from './manual-pdf';
import { buildUserManualPptx } from './manual-pptx';
import { resolveAuthorizedManualScope } from './user-manual-content';
import {
  describeConsolidatedScope,
  evaluateConsolidatedGate,
  parseConsolidatedParams,
} from './consolidated-export';
import {
  clearSession,
  currentUser,
  fail,
  setSession,
} from './auth';
import {
  buildAdminResetPasswordEmailHtml,
  buildOtpEmailHtml,
  email,
  mailConfigured,
  mailStatus,
} from './mail';
import {
  canAccessDivision,
  canDecideDivisionWorkflow,
  canEditDivisionReport,
  canViewDcaWorkspace,
  DCA_SPACE_META,
  defaultWorkspaceForUser,
  DIVISIONS,
  isNationalScopeRole,
  parseDivisionCode,
  resolveUserAllowedDivisions,
  normalizeAllowedDivisionsInput,
} from './divisions';
import {
  DPPA_RUBRICS,
  DPPA_RUBRIC_DEFS,
  DPPA_RUBRIC_IDS,
  DPPA_SECTION_TITLES,
} from './dppa-canevas';
import {
  defaultDppaRubricsForKind,
  effectiveDppaRubrics,
} from './dppa-forms';
import { buildDppaSynthesis } from './dppa-indicators';
import {
  dppaEditableRubrics,
  evaluateDppaBusinessRules,
  normalizeDppaCompletedList,
  sanitizeAndValidateDppaPayload,
} from './dppa-validation';
import { evaluateDpaBusinessRules } from './dpa-validation';
import {
  analyzeDppa,
  parseDppaFilters,
} from './dppa-analytics';
import {
  aggregateDppaReportsData,
  exportDppaAnalysis,
  exportDppaConsolidatedReport,
  exportDppaReport,
} from './dppa-exports';
import { analyzeDcaOverview, type DcaDivisionFilter } from './dca-analytics';
import { exportDcaOverview } from './dca-exports';
import {
  getPreviewStore,
  PREVIEW_PASSWORD,
  previewAccounts,
  previewAllowedServices,
  previewFindUserByEmail,
  previewHydrateReport,
  previewHydrateService,
  previewNextId,
} from './preview-store';

type Input = Record<string, any>;
const obj = (v: unknown): Input =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Input) : {};
const previewRecipientAddress = z.string().trim().max(254).email();

async function sendPreviewReportEmail(
  recipient: string,
  title: string,
  pdf: Response,
) {
  const filename =
    pdf.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ??
    'e-Reporting.pdf';
  const content = Buffer.from(await pdf.arrayBuffer());
  if (!pdf.ok || content.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return fail('Le PDF n’a pas pu être généré.', 500);
  }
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

export async function handlePreviewRoute(
  req: NextRequest,
  method: 'GET' | 'POST',
  path: string,
  body: Input,
): Promise<Response> {
  if (path === 'preview-accounts' && method === 'GET') {
    return Response.json(
      {
        preview: true,
        password: PREVIEW_PASSWORD,
        accounts: previewAccounts(),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const resetCodes: Map<string, { code: string; expiresAt: number }> =
    ((globalThis as Record<string, unknown>).__vetraPreviewResetCodes as Map<
      string,
      { code: string; expiresAt: number }
    >) ??
    (((globalThis as Record<string, unknown>).__vetraPreviewResetCodes =
      new Map<string, { code: string; expiresAt: number }>()) as Map<
      string,
      { code: string; expiresAt: number }
    >);

  if (path === 'login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = previewFindUserByEmail(email);
    const matchesPassword =
      user && user.active
        ? user.passwordHash
          ? password === user.passwordHash || password === PREVIEW_PASSWORD
          : password === PREVIEW_PASSWORD
        : false;
    if (!user || !user.active || !matchesPassword) {
      return fail('Identifiants incorrects.', 401);
    }
    await setSession(user.id);
    return Response.json({
      ok: true,
      mustChangePassword: Boolean(user.mustChangePassword),
    });
  }

  if (path === 'logout' && method === 'POST') {
    await clearSession();
    return Response.json({ ok: true });
  }

  if (path === 'password/request' && method === 'POST') {
    const emailAddress = String(body.email || '').trim().toLowerCase();
    const user = previewFindUserByEmail(emailAddress);
    const hasMail = mailConfigured();
    if (user && user.active) {
      let sentByEmail = false;
      if (hasMail) {
        const code = String(crypto.randomInt(100000, 1000000));
        const expiresAt = Date.now() + 10 * 60_000;
        try {
          await email(
            user.email,
            'e-Reporting — Réinitialisation du mot de passe',
            `Code à usage unique : ${code}. Expiration : 10 minutes.`,
            undefined,
            buildOtpEmailHtml('RESET', code, '10 minutes'),
          );
          resetCodes.set(user.id, { code, expiresAt });
          sentByEmail = true;
        } catch (error) {
          console.error(
            'VETRA preview reset email failed:',
            error instanceof Error ? error.message : 'unknown error',
          );
        }
      }
      if (!sentByEmail) {
        const store = getPreviewStore();
        store.events.push({
          id: previewNextId('evt'),
          userId: user.id,
          reportId: null,
          action: 'PASSWORD_RESET_REQUEST',
          oldStatus: null,
          newStatus: null,
          reason:
            typeof body.note === 'string' && body.note.trim()
              ? body.note.trim().slice(0, 200)
              : 'Demande depuis l’écran de connexion (aperçu)',
          createdAt: new Date(),
        });
      }
    }
    return Response.json({ ok: true, mode: hasMail ? 'email' : 'admin' });
  }

  if (path === 'password/reset' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();
    const password = String(body.password || '');
    const user = previewFindUserByEmail(email);
    const entry = user ? resetCodes.get(user.id) : undefined;
    if (
      !user ||
      !user.active ||
      password.length < 12 ||
      !entry ||
      entry.code !== code ||
      entry.expiresAt <= Date.now()
    ) {
      return fail('Code invalide ou mot de passe trop court');
    }
    user.passwordHash = password;
    resetCodes.delete(user.id);
    const store = getPreviewStore();
    store.events.push({
      id: previewNextId('evt'),
      userId: user.id,
      reportId: null,
      action: 'PASSWORD_RESET_RESOLVED',
      oldStatus: null,
      newStatus: null,
      reason: 'Mot de passe réinitialisé par code à usage unique (aperçu)',
      createdAt: new Date(),
    });
    return Response.json({ ok: true });
  }

  const u = await currentUser();
  if (!u || !u.active) return fail('Non authentifié', 401);

  const store = getPreviewStore();
  const isAdmin = u.role === 'ADMIN_NATIONAL';
  const scope = previewAllowedServices(u);

  if (path === 'password/change' && method === 'POST') {
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
      return fail(
        'Le nouveau mot de passe doit contenir au moins 12 caractères et ne pas dépasser 72 octets.',
      );
    }
    const matchesCurrent = u.passwordHash
      ? currentPassword === u.passwordHash ||
        currentPassword === PREVIEW_PASSWORD
      : currentPassword === PREVIEW_PASSWORD;
    if (!matchesCurrent) {
      return fail('Mot de passe actuel incorrect.', 400);
    }
    if (password === currentPassword) {
      return fail(
        'Choisissez un mot de passe différent du mot de passe actuel.',
      );
    }
    u.passwordHash = password;
    u.mustChangePassword = false;
    return Response.json({ ok: true });
  }

  if (path === 'email/confirm' && method === 'POST') {
    const code = String(body.code ?? '').trim();
    if (!u.pendingEmail || !code || u.pendingEmailTokenHash !== code) {
      return fail('Code de confirmation invalide ou expiré.', 400);
    }
    u.email = u.pendingEmail;
    u.pendingEmail = null;
    u.pendingEmailTokenHash = null;
    u.pendingEmailExpiresAt = null;
    return Response.json({ ok: true, email: u.email });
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
      scope,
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
    const hydratedServices = store.services
      .map((s) => previewHydrateService(s))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const visible = hydratedServices.filter((s) => scope.includes(s.id));
    return Response.json({
      regions: isAdmin
        ? [...store.regions].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        : store.regions.filter((r) =>
            visible.some((s) => s.division.regionId === r.id),
          ),
      divisions: isAdmin
        ? [...store.divisions].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        : store.divisions.filter((d) =>
            visible.some((s) => s.divisionId === d.id),
          ),
      services: visible,
      users: isAdmin
        ? store.users.map((usr) => ({
            id: usr.id,
            name: usr.name,
            firstName: usr.firstName,
            email: usr.email,
            phone: usr.phone,
            role: usr.role,
            serviceId: usr.serviceId,
            divisionId: usr.divisionId,
            regionId: usr.regionId,
            allowedDivisions: resolveUserAllowedDivisions(usr),
            dcaCanValidate: Boolean(usr.dcaCanValidate),
            dcaCanRevoke: Boolean(usr.dcaCanRevoke),
            active: usr.active,
          }))
        : [],
    });
  }

  if (path === 'admin/audit-logs' && method === 'GET') {
    if (!isAdmin) return fail('Accès administrateur requis', 403);
    return Response.json({
      events: store.events.slice(-200).reverse(),
    });
  }

  if (path === 'admin/mail-status' && method === 'GET') {
    if (!isAdmin) return fail('Accès administrateur requis', 403);
    return Response.json(mailStatus(), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  if (path === 'admin/reset-requests' && method === 'GET') {
    if (!isAdmin) return fail('Accès administrateur requis', 403);
    const resetEvents = [...store.events]
      .filter(
        (e) =>
          e.action === 'PASSWORD_RESET_REQUEST' ||
          e.action === 'PASSWORD_RESET_RESOLVED',
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const seen = new Set<string>();
    const pending = [];
    for (const evt of resetEvents) {
      if (seen.has(evt.userId)) continue;
      seen.add(evt.userId);
      const usr = store.users.find((x) => x.id === evt.userId);
      if (evt.action === 'PASSWORD_RESET_REQUEST' && usr?.active) {
        const srv = store.services.find((s) => s.id === usr.serviceId);
        const reg = store.regions.find((r) => r.id === usr.regionId);
        pending.push({
          id: evt.id,
          userId: usr.id,
          name: usr.name,
          firstName: usr.firstName,
          email: usr.email,
          phone: usr.phone ?? '',
          role: usr.role,
          serviceName: srv?.name ?? '',
          regionName: reg?.name ?? '',
          note: evt.reason ?? '',
          createdAt: evt.createdAt,
        });
      }
    }
    return Response.json(pending, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  if (path === 'admin' && method === 'POST') {
    if (!isAdmin) return fail('Accès administrateur requis', 403);
    if (body.action === 'rights') {
      const srv = store.services.find((s) => s.id === String(body.serviceId));
      if (!srv) return fail('Service introuvable', 404);
      let divCode: 'DPA' | 'DPPA' = 'DPA';
      try {
        divCode = parseDivisionCode(body.divisionCode, 'DPA');
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'Division invalide');
      }
      if (Array.isArray(body.enabled)) {
        const validIds =
          divCode === 'DPPA'
            ? (DPPA_RUBRIC_IDS as readonly string[])
            : RUBRICS.map((r) => r[0]);
        if (body.enabled.some((id: unknown) => !validIds.includes(String(id)))) {
          return fail('Liste invalide');
        }
        const enabledSet = new Set(body.enabled.map(String));
        const otherRights = srv.rights.filter(
          (r) => r.divisionCode !== divCode,
        );
        const updatedRights = validIds.map((rubricId) => ({
          serviceId: srv.id,
          divisionCode: divCode,
          rubricId,
          enabled: enabledSet.has(rubricId),
        }));
        srv.rights = [...otherRights, ...updatedRights];
      } else if (Array.isArray(body.rights)) {
        const otherRights = srv.rights.filter(
          (r) => r.divisionCode !== divCode,
        );
        srv.rights = [
          ...otherRights,
          ...body.rights.map((r: any) => ({
            serviceId: srv.id,
            divisionCode: divCode,
            rubricId: String(r.rubricId),
            enabled: Boolean(r.enabled),
          })),
        ];
      } else {
        return fail('Liste invalide');
      }
      return Response.json({ ok: true, id: srv.id });
    }
    if (body.action === 'service') {
      const name = String(body.name ?? '').trim();
      const divisionId = String(body.divisionId ?? '');
      const kind = body.kind as Kind;
      if (!name || !['PROVINCIAL', 'FRONTALIER'].includes(kind)) {
        return fail('Nom, type et division valides obligatoires');
      }
      const id = previewNextId('srv');
      const defaultDpa = new Set(defaultRubricsForKind(kind));
      const defaultDppa = new Set<string>(defaultDppaRubricsForKind(kind));
      store.services.push({
        id,
        name,
        kind,
        divisionId,
        rights: [
          ...RUBRICS.map(([rubricId]) => ({
            serviceId: id,
            divisionCode: 'DPA' as const,
            rubricId,
            enabled: defaultDpa.has(rubricId),
          })),
          ...DPPA_RUBRIC_IDS.map((rubricId) => ({
            serviceId: id,
            divisionCode: 'DPPA' as const,
            rubricId,
            enabled: defaultDppa.has(rubricId),
          })),
        ],
      });
      return Response.json({ ok: true, id });
    }
    if (body.action === 'region') {
      const name = String(body.name ?? '').trim();
      if (!name) return fail('Nom de région obligatoire');
      const regionId = previewNextId('reg');
      store.regions.push({ id: regionId, name });
      store.divisions.push({
        id: previewNextId('div'),
        name: `Division vétérinaire — ${name}`,
        regionId,
      });
      return Response.json({ ok: true, id: regionId });
    }
    if (body.action === 'serviceUpdate') {
      const srv = store.services.find((s) => s.id === String(body.id));
      if (!srv) return fail('Service introuvable', 404);
      const name = String(body.name ?? srv.name).trim();
      const kind = (body.kind as Kind) ?? srv.kind;
      const divisionId = String(body.divisionId ?? srv.divisionId);
      const division = store.divisions.find((d) => d.id === divisionId);
      if (!name || !['PROVINCIAL', 'FRONTALIER'].includes(kind) || !division) {
        return fail('Nom, type et division valides obligatoires');
      }
      const prevDivisionId = srv.divisionId;
      srv.name = name;
      srv.kind = kind;
      srv.divisionId = divisionId;
      if (prevDivisionId !== divisionId) {
        for (const usr of store.users) {
          if (
            usr.serviceId === srv.id &&
            (usr.role === 'CHEF_SERVICE' || usr.role === 'DIRECTEUR_DCSP')
          ) {
            usr.divisionId = division.id;
            usr.regionId = division.regionId;
          }
        }
      }
      return Response.json({ ok: true, id: srv.id });
    }
    if (body.action === 'dismissResetRequest') {
      const id = String(body.id ?? '').trim();
      store.events.push({
        id: previewNextId('evt'),
        userId: id,
        reportId: null,
        action: 'PASSWORD_RESET_RESOLVED',
        oldStatus: null,
        newStatus: null,
        reason: `Demande clôturée par ${u.firstName} ${u.name}`,
        createdAt: new Date(),
      });
      return Response.json({ ok: true, id });
    }
    if (
      body.action === 'userGenerateResetCode' ||
      body.action === 'generateResetCode'
    ) {
      const id = String(body.id ?? '').trim();
      const target = store.users.find((x) => x.id === id);
      if (!target) return fail('Compte introuvable', 404);
      if (!target.active)
        return fail(
          'Réactivez d’abord ce compte avant de générer un code.',
          409,
        );
      const code = String(crypto.randomInt(100000, 1000000));
      const expiresAt = Date.now() + 2 * 3600_000;
      resetCodes.set(target.id, { code, expiresAt });
      store.events.push({
        id: previewNextId('evt'),
        userId: id,
        reportId: null,
        action: 'PASSWORD_RESET_RESOLVED',
        oldStatus: null,
        newStatus: null,
        reason: `Code temporaire 2h généré par ${u.firstName} ${u.name}`,
        createdAt: new Date(),
      });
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
          id,
          code,
          expiresAt: new Date(expiresAt).toISOString(),
          emailed,
          mailConfigured: isMailConfigured,
          ...(emailError ? { emailError } : {}),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    if (body.action === 'userResetPassword') {
      const id = String(body.id ?? '').trim();
      const rawPassword =
        typeof body.password === 'string' ? body.password : '';
      const autoGenerate = body.generate === true || rawPassword.length === 0;
      const groups = [
        'ABCDEFGHJKLMNPQRSTUVWXYZ',
        'abcdefghijkmnopqrstuvwxyz',
        '23456789',
        '!@#$%&*-_',
      ];
      const all = groups.join('');
      const chars = groups.map((g) => g[crypto.randomInt(0, g.length)]);
      for (let i = groups.length; i < 16; i++) {
        chars.push(all[crypto.randomInt(0, all.length)]);
      }
      for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
      const password = autoGenerate ? chars.join('') : rawPassword;
      if (!id || password.length < 12) {
        return fail('Le mot de passe doit contenir au moins 12 caractères.');
      }
      const target = store.users.find((x) => x.id === id);
      if (!target) return fail('Compte introuvable', 404);
      target.passwordHash = password;
      target.mustChangePassword = true;
      resetCodes.delete(target.id);
      store.events.push({
        id: previewNextId('evt'),
        userId: target.id,
        reportId: null,
        action: 'PASSWORD_RESET_RESOLVED',
        oldStatus: null,
        newStatus: null,
        reason: `Mot de passe réinitialisé par ${u.firstName} ${u.name}`,
        createdAt: new Date(),
      });
      const isMailConfigured = mailConfigured();
      let emailed = false;
      let emailError = '';
      if (body.sendEmail !== false && isMailConfigured) {
        const fullName = `${target.firstName} ${target.name}`.trim();
        try {
          await email(
            target.email,
            'e-Reporting — Votre accès a été réinitialisé',
            `Bonjour ${fullName},\n\nL’administrateur national a réinitialisé l’accès à votre compte e-Reporting.\nPar mesure de sécurité, le mot de passe temporaire n’est pas transmis par e-mail : rapprochez-vous de l’administrateur pour le récupérer. Son changement sera exigé dès la prochaine connexion.\n\nONSSA / Reporting DPA — e-Reporting`,
            undefined,
            buildAdminResetPasswordEmailHtml('', fullName),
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
          password,
          mustChangePassword: true,
          emailed,
          notified: emailed,
          mailConfigured: isMailConfigured,
          ...(emailError ? { emailError, notifyError: emailError } : {}),
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    if (body.action === 'mailTest') {
      const recipient = String(body.recipient ?? '').trim();
      if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
        return fail('Saisissez une adresse e-mail destinataire valide.', 400);
      }
      const status = mailStatus();
      if (!status.configured) {
        return fail(
          `Messagerie non configurée. Variables serveur requises : ${status.missing.join(', ')}.`,
          503,
        );
      }
      try {
        const sent = await email(
          recipient,
          'e-Reporting — Test de messagerie',
          'Ceci est un e-mail de test envoyé depuis le module Administration → Messagerie de e-Reporting (Reporting DPA).',
        );
        return Response.json({
          ok: true,
          provider: sent.provider,
          from: status.from,
          messageId: sent.messageId ?? '',
        });
      } catch (cause) {
        return fail(
          cause instanceof Error
            ? cause.message
            : 'Le serveur de messagerie a refusé l’envoi.',
          502,
        );
      }
    }
    if (body.action === 'userUpdate' || body.action === 'disableUser') {
      const id = String(body.id ?? body.userId);
      const active = body.action === 'disableUser' ? false : body.active;
      if (typeof active !== 'boolean') return fail('État de compte invalide');
      if (id === u.id && !active) return fail('Votre compte doit rester actif');
      const usr = store.users.find((x) => x.id === id);
      if (!usr) return fail('Utilisateur introuvable', 404);
      usr.active = active;
      if (typeof body.phone === 'string') {
        usr.phone = body.phone.trim() || null;
      }
      return Response.json({ ok: true, id: usr.id });
    }
    if (body.action === 'userEdit') {
      const id = String(body.id ?? '').trim();
      const target = store.users.find((x) => x.id === id);
      if (!target) return fail('Compte introuvable', 404);
      const emailAddr = String(body.email ?? '').trim().toLowerCase();
      const name = String(body.name ?? '').trim().toLocaleUpperCase('fr-FR');
      const firstName = String(body.firstName ?? '')
        .trim()
        .toLocaleUpperCase('fr-FR');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailAddr) || !name || !firstName) {
        return fail('Nom, prénom et adresse e-mail valide obligatoires');
      }
      const owner = previewFindUserByEmail(emailAddr);
      if (owner && owner.id !== id) {
        return fail('Cette adresse e-mail est déjà utilisée', 409);
      }
      target.email = emailAddr;
      target.name = name;
      target.firstName = firstName;
      target.phone = String(body.phone ?? '').trim() || null;
      if (body.allowedDivisions !== undefined) {
        target.allowedDivisions = normalizeAllowedDivisionsInput(
          body.allowedDivisions,
        );
      }
      if (typeof body.dcaCanValidate === 'boolean') {
        target.dcaCanValidate = body.dcaCanValidate;
      }
      if (typeof body.dcaCanRevoke === 'boolean') {
        target.dcaCanRevoke = body.dcaCanRevoke;
      }
      return Response.json({ ok: true, id: target.id });
    }
    if (body.action === 'user') {
      const emailAddr = String(body.email ?? '').trim().toLowerCase();
      const name = String(body.name ?? '').trim().toLocaleUpperCase('fr-FR');
      const firstName = String(body.firstName ?? '')
        .trim()
        .toLocaleUpperCase('fr-FR');
      const role = body.role as Role;
      const password = typeof body.password === 'string' ? body.password : '';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailAddr) || !name || !firstName) {
        return fail('Nom, prénom et adresse e-mail valide obligatoires');
      }
      if (previewFindUserByEmail(emailAddr)) {
        return fail('Cette adresse e-mail est déjà utilisée', 409);
      }
      const validRoles: Role[] = [
        'ADMIN_NATIONAL',
        'CHEF_SERVICE',
        'CHEF_DIVISION',
        'DIRECTEUR_DCSP',
        'DIRECTEUR_REGIONAL',
        'DIRECTION_CENTRALE',
        'DIRECTION_DPPA',
        'DIRECTION_DCA',
      ];
      if (!validRoles.includes(role) || (password && password.length < 12)) {
        return fail('Compte incomplet');
      }
      const srv =
        role === 'CHEF_SERVICE' || role === 'DIRECTEUR_DCSP'
          ? store.services.find((s) => s.id === String(body.serviceId))
          : null;
      if (role === 'DIRECTEUR_DCSP' && (!srv || srv.kind !== 'FRONTALIER')) {
        return fail(
          'Sélectionnez un service vétérinaire frontalier (DCSP) valide.',
        );
      }
      const div =
        role === 'CHEF_DIVISION'
          ? store.divisions.find((d) => d.id === String(body.divisionId))
          : srv
            ? store.divisions.find((d) => d.id === srv.divisionId)
            : null;
      const reg =
        role === 'DIRECTEUR_REGIONAL'
          ? store.regions.find((r) => r.id === String(body.regionId))
          : null;
      if (
        (role === 'CHEF_SERVICE' && !srv) ||
        (role === 'DIRECTEUR_DCSP' && (!srv || !div)) ||
        (role === 'CHEF_DIVISION' && !div) ||
        (role === 'DIRECTEUR_REGIONAL' && !reg)
      ) {
        return fail('Rattachement obligatoire pour ce profil');
      }
      const allowedDivisions =
        role === 'DIRECTION_CENTRALE'
          ? ['DPA']
          : role === 'DIRECTION_DPPA'
            ? ['DPPA']
            : normalizeAllowedDivisionsInput(body.allowedDivisions);
      const id = previewNextId('usr');
      store.users.push({
        id,
        name,
        firstName,
        email: emailAddr,
        phone: String(body.phone || '').trim() || null,
        role,
        passwordHash: password,
        verified: true,
        regionId: div?.regionId ?? reg?.id ?? null,
        divisionId: div?.id ?? null,
        serviceId: srv?.id ?? null,
        allowedDivisions,
        dcaCanValidate:
          role === 'DIRECTION_DCA' && Boolean(body.dcaCanValidate),
        dcaCanRevoke: role === 'DIRECTION_DCA' && Boolean(body.dcaCanRevoke),
        active: true,
        mustChangePassword: false,
        sessionVersion: 0,
        failedLoginAttempts: 0,
        lockedUntil: null,
        pendingEmail: null,
        pendingEmailTokenHash: null,
        pendingEmailExpiresAt: null,
        createdAt: new Date(),
      });
      return Response.json({ ok: true, id });
    }
    return fail('Action inconnue');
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
    const year = Number(req.nextUrl.searchParams.get('year'));
    const month = Number(req.nextUrl.searchParams.get('month'));
    const matching = store.reports
      .filter(
        (r) =>
          r.divisionCode === division &&
          scope.includes(r.serviceId) &&
          (!year || r.year === year) &&
          (!month || r.month === month),
      )
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    if (req.nextUrl.searchParams.get('summary') === '1') {
      return Response.json(matching.map((r) => ({ serviceId: r.serviceId })));
    }
    return Response.json(matching.map((r) => previewHydrateReport(r)));
  }

  if (path === 'report' && method === 'POST') {
    let divisionCode: 'DPA' | 'DPPA' = 'DPA';
    try {
      divisionCode = parseDivisionCode(body.divisionCode, 'DPA');
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Division invalide');
    }
    if (!canEditDivisionReport(u, divisionCode, String(body.serviceId || ''))) {
      return fail('Chef de service habilité requis', 403);
    }
    const year = Number(body.year);
    const month = Number(body.month);
    const data = obj(body.data);
    const srv = store.services.find((s) => s.id === u.serviceId);
    if (!srv) return fail('Service introuvable', 404);
    const existing = store.reports.find(
      (r) =>
        r.serviceId === u.serviceId &&
        r.divisionCode === divisionCode &&
        r.year === year &&
        r.month === month,
    );
    if (existing && !['BROUILLON', 'REVOQUE', 'CORRIGE'].includes(existing.status)) {
      return fail('Rapport verrouillé', 409);
    }

    let next: Record<string, unknown>;
    if (divisionCode === 'DPPA') {
      const expected = effectiveDppaRubrics(
        srv.rights.filter((r) => r.divisionCode === 'DPPA'),
        srv.kind,
      );
      const checked = sanitizeAndValidateDppaPayload({
        expected,
        previous: obj(existing?.data),
        data,
      });
      if (!checked.ok) return fail(checked.error, checked.status);
      next = checked.next;
    } else {
      const expected = effectiveRubrics(
        srv.rights.filter((r) => r.divisionCode !== 'DPPA'),
        srv.kind,
      );
      const previousCompleted = Array.isArray(existing?.data?.__completed)
        ? (existing!.data.__completed as unknown[]).map(String)
        : [];
      const rawCompleted = data.__completed ?? [];
      if (
        !Array.isArray(rawCompleted) ||
        !isValidCompletedProgression(
          expected,
          previousCompleted,
          rawCompleted.map(String),
        )
      ) {
        return fail('Complétez les rubriques dans l’ordre du canevas');
      }
      const completed = expected.filter((id) =>
        rawCompleted.map(String).includes(id),
      );
      next = {
        ...(existing?.data ?? {}),
        __completed: completed,
      };
      for (const [cell, value] of Object.entries(data)) {
        if (cell === '__completed' || cell === '__tables') continue;
        if (existing && Object.hasOwn(existing.data, cell) && existing.data[cell] === value) {
          continue;
        }
        const field = numericCells.get(cell);
        if (!field || !expected.some((id) => id === field.rubric)) {
          return fail('Cellule non habilitée : ' + cell, 403);
        }
        const num = readNumber(value);
        if (
          value !== '' &&
          (num === undefined ||
            !Number.isSafeInteger(num) ||
            (field.percent && num > 100))
        ) {
          return fail(
            'Veuillez saisir un chiffre rond (sans décimale) pour « ' +
              field.label +
              ' »',
          );
        }
        if (value === '') delete next[cell];
        else next[cell] = num;
      }
      if (Array.isArray(data.__tables)) {
        for (const row of data.__tables) {
          const fields = dynamicFields[row?.rubric];
          if (!Array.isArray(fields) || !Array.isArray(row?.values)) continue;
          for (let idx = 0; idx < fields.length; idx++) {
            const val = row.values[idx];
            if (fields[idx].kind === 'number' && val !== '' && val !== undefined) {
              const num = readNumber(val);
              if (num === undefined || !Number.isSafeInteger(num)) {
                return fail(
                  'Veuillez saisir des chiffres ronds (sans décimale) dans les lignes de ' +
                    row.rubric,
                );
              }
            }
          }
        }
        next.__tables = data.__tables;
      }
      const dpaViolations = evaluateDpaBusinessRules(next, { expected });
      if (dpaViolations.length > 0) {
        return fail(dpaViolations[0].message, 400);
      }
    }

    const status: Status =
      existing?.status === 'REVOQUE' || existing?.status === 'CORRIGE'
        ? 'CORRIGE'
        : 'BROUILLON';
    const now = new Date();
    if (existing) {
      existing.data = next;
      existing.status = status;
      existing.updatedAt = now;
      return Response.json(existing);
    }
    const created = {
      id: previewNextId('rep'),
      serviceId: u.serviceId!,
      divisionCode,
      year,
      month,
      status,
      data: next,
      reason: null,
      createdAt: now,
      updatedAt: now,
    };
    store.reports.push(created);
    return Response.json(created);
  }

  if (path === 'workflow' && method === 'POST') {
    const report = store.reports.find((r) => r.id === String(body.id));
    if (!report) return fail('Rapport introuvable', 404);
    if (!canAccessDivision(u, report.divisionCode)) {
      return fail('Accès non autorisé à cette division', 403);
    }
    const srv = store.services.find((s) => s.id === report.serviceId);
    if (!srv) return fail('Service introuvable', 404);
    const action = String(body.action);
    const oldStatus = report.status;
    let nextStatus: Status;
    if (action === 'soumettre') {
      if (
        !canEditDivisionReport(u, report.divisionCode, report.serviceId) ||
        !['BROUILLON', 'CORRIGE'].includes(report.status)
      ) {
        return fail('Soumission non autorisée', 403);
      }
      if (report.divisionCode === 'DPPA') {
        const expected = effectiveDppaRubrics(
          srv.rights.filter((r) => r.divisionCode === 'DPPA'),
          srv.kind,
        );
        const editableExpected = dppaEditableRubrics(expected);
        const completed = obj(report.data).__completed;
        if (!expected.length) return fail('Aucune rubrique DPPA habilitée', 409);
        if (
          !Array.isArray(completed) ||
          editableExpected.some((id) => !completed.includes(id))
        ) {
          return fail(
            'Rubriques DPPA incomplètes : ' +
              editableExpected
                .filter(
                  (id) => !Array.isArray(completed) || !completed.includes(id),
                )
                .join(', '),
            409,
          );
        }
        const ruleViolations = evaluateDppaBusinessRules(obj(report.data), {
          expected,
          checkCrossVtoVI: true,
        });
        if (ruleViolations.length > 0) {
          return fail(ruleViolations[0].message, 409);
        }
        report.data = {
          ...obj(report.data),
          __completed: normalizeDppaCompletedList(expected, expected),
        };
      } else {
        const expected = effectiveRubrics(
          srv.rights.filter((r) => r.divisionCode !== 'DPPA'),
          srv.kind,
        );
        const completed = obj(report.data).__completed;
        if (!expected.length) return fail('Aucune rubrique habilitée', 409);
        if (
          !Array.isArray(completed) ||
          expected.some((id) => !completed.includes(id))
        ) {
          return fail(
            'Rubriques incomplètes : ' +
              expected
                .filter(
                  (id) => !Array.isArray(completed) || !completed.includes(id),
                )
                .join(', '),
            409,
          );
        }
        const dpaRuleViolations = evaluateDpaBusinessRules(obj(report.data), {
          expected,
        });
        if (dpaRuleViolations.length > 0) {
          return fail(dpaRuleViolations[0].message, 409);
        }
      }
      nextStatus = 'SOUMIS';
    } else if (action === 'valider' || action === 'revoquer') {
      const allowedDecision = canDecideDivisionWorkflow({
        user: u,
        division: report.divisionCode,
        action,
        serviceDivisionId: srv.divisionId,
        reportStatus: report.status,
      });
      if (!allowedDecision) {
        return fail(
          action === 'valider'
            ? 'Validation non autorisée'
            : 'Révocation non autorisée',
          403,
        );
      }
      if (
        action === 'revoquer' &&
        (typeof body.reason !== 'string' || !body.reason.trim())
      ) {
        return fail('Motif de révocation obligatoire');
      }
      nextStatus = action === 'valider' ? 'VALIDE' : 'REVOQUE';
      if (nextStatus === 'VALIDE') {
        const expected =
          report.divisionCode === 'DPPA'
            ? effectiveDppaRubrics(
                srv.rights.filter((r) => r.divisionCode === 'DPPA'),
                srv.kind,
              )
            : effectiveRubrics(
                srv.rights.filter((r) => r.divisionCode !== 'DPPA'),
                srv.kind,
              );
        report.data = { ...obj(report.data), __completed: expected };
      }
    } else {
      return fail('Action inconnue');
    }
    report.status = nextStatus;
    report.reason =
      nextStatus === 'REVOQUE' ? String(body.reason).trim() : null;
    report.updatedAt = new Date();
    store.events.push({
      id: previewNextId('evt'),
      userId: u.id,
      reportId: report.id,
      action,
      oldStatus,
      newStatus: nextStatus,
      reason: report.reason,
      createdAt: new Date(),
    });
    return Response.json(report);
  }

  if (path === 'events') {
    const id = String(req.nextUrl.searchParams.get('id') || '');
    const report = store.reports.find((r) => r.id === id);
    if (
      !report ||
      !scope.includes(report.serviceId) ||
      !canAccessDivision(u, report.divisionCode)
    ) {
      return fail('Accès refusé', 403);
    }
    const items = store.events
      .filter((e) => e.reportId === id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((e) => {
        const usr = store.users.find((x) => x.id === e.userId);
        return {
          ...e,
          user: {
            name: usr?.name ?? 'Utilisateur',
            firstName: usr?.firstName ?? '',
            role: usr?.role ?? 'CHEF_SERVICE',
          },
        };
      });
    return Response.json(items);
  }

  if (
    (method === 'GET' && (path === 'dca/overview' || path === 'dca/export')) ||
    (method === 'POST' && path === 'dca/export/email')
  ) {
    if (!canViewDcaWorkspace(u)) {
      return fail('Accès réservé à la Direction du Contrôle de l’Alimentation (DCA).', 403);
    }
    const isDcaEmail = method === 'POST' && path === 'dca/export/email';
    let dcaRecipient: string | null = null;
    if (isDcaEmail) {
      const checked = previewRecipientAddress.safeParse(body.recipient);
      if (!checked.success) {
        return fail('Saisissez une seule adresse e-mail valide.');
      }
      dcaRecipient = checked.data;
      if (!mailConfigured()) {
        return fail(
          'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
          503,
        );
      }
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
    const catalogServices = store.services.map((s) => {
      const h = previewHydrateService(s);
      return {
        id: h.id,
        name: h.name,
        kind: h.kind,
        divisionName: h.division.name,
        region: h.division.region,
        rights: h.rights,
      };
    });
    const dpaReports = store.reports
      .filter((r) => r.divisionCode === 'DPA' && r.year >= minYear && r.year <= year)
      .map((r) => previewHydrateReport(r));
    const dppaReports = store.reports
      .filter((r) => r.divisionCode === 'DPPA' && r.year >= minYear && r.year <= year)
      .map((r) => previewHydrateReport(r));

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

    if (dcaRecipient) {
      return sendPreviewReportEmail(
        dcaRecipient,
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
    (method === 'POST' && path === 'analytics/email')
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
    const isAnalyticsEmail = method === 'POST' && path === 'analytics/email';
    let analyticsRecipient: string | null = null;
    if (isAnalyticsEmail) {
      const checked = previewRecipientAddress.safeParse(body.recipient);
      if (!checked.success) {
        return fail('Saisissez une seule adresse e-mail valide.');
      }
      analyticsRecipient = checked.data;
    }
    let filters;
    try {
      filters = division === 'DPPA' ? parseDppaFilters(params) : parseFilters(params);
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Filtres invalides');
    }
    const services = store.services
      .filter((s) => scope.includes(s.id))
      .map((s) => {
        const h = previewHydrateService(s);
        return { id: h.id, name: h.name, region: h.division.region };
      });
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
    ) {
      return fail('Périmètre non autorisé', 403);
    }
    if (analyticsRecipient && !mailConfigured()) {
      return fail(
        'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
        503,
      );
    }
    const minCompareYear = filters.compareYears?.length
      ? Math.min(...filters.compareYears)
      : filters.year;
    const maxCompareYear = filters.compareYears?.length
      ? Math.max(...filters.compareYears)
      : filters.year;
    const minYear = Math.max(
      1900,
      Math.min(
        filters.year - (filters.trend === 'years' ? filters.span - 1 : 1),
        minCompareYear - 1,
      ),
    );
    const maxYear = Math.max(filters.year, maxCompareYear);
    const eligibleIds = new Set(eligible.map((s) => s.id));
    const reports = store.reports.filter(
      (r) =>
        r.divisionCode === division &&
        eligibleIds.has(r.serviceId) &&
        r.year >= minYear &&
        r.year <= maxYear,
    );
    if (division === 'DPPA') {
      const analysis = analyzeDppa(
        filters,
        eligible,
        reports.filter((r) => r.status === 'VALIDE'),
        reports,
      );
      if (analyticsRecipient) {
        return sendPreviewReportEmail(
          analyticsRecipient,
          `Reporting DPPA ${analysis.period}`,
          await exportDppaAnalysis(analysis, 'pdf'),
        );
      }
      if (path === 'analytics') {
        return Response.json(analysis, {
          headers: { 'Cache-Control': 'private, no-store' },
        });
      }
      const type = params.get('type');
      if (type !== 'xlsx' && type !== 'pdf') return fail('Format inconnu');
      return exportDppaAnalysis(analysis, type);
    }
    const analysis = analyze(
      filters,
      eligible,
      reports.filter((r) => r.status === 'VALIDE'),
      reports,
    );
    if (analyticsRecipient) {
      return sendPreviewReportEmail(
        analyticsRecipient,
        `Reporting ${analysis.period}`,
        await exportAnalysis(analysis, 'pdf'),
      );
    }
    if (path === 'analytics') {
      return Response.json(analysis, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    const type = params.get('type');
    if (type !== 'xlsx' && type !== 'pdf') return fail('Format inconnu');
    return exportAnalysis(analysis, type);
  }

  if (path === 'manual') {
    const scopeManual = resolveAuthorizedManualScope(
      u.role,
      req.nextUrl.searchParams.get('profile'),
    );
    const fmt = req.nextUrl.searchParams.get('format');
    if (fmt === 'pptx') return buildUserManualPptx(scopeManual);
    return buildUserManualPdf(scopeManual);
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
    const year = Number(req.nextUrl.searchParams.get('year'));
    const month = Number(req.nextUrl.searchParams.get('month'));
    const rr = store.reports
      .filter(
        (r) =>
          r.divisionCode === division &&
          scope.includes(r.serviceId) &&
          r.status === 'VALIDE' &&
          (!year || r.year === year) &&
          (!month || r.month === month),
      )
      .map((r) => previewHydrateReport(r));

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
    for (const r of rr) {
      for (const [key, field] of numericCells) {
        const value = readNumber(obj(r.data)[key]);
        if (!field.percent && value !== undefined) {
          totals[key] = Number(((totals[key] ?? 0) + value).toPrecision(14));
        }
      }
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
    (method === 'POST' && path === 'export/email')
  ) {
    const isEmail = method === 'POST' && path === 'export/email';
    let recipient: string | null = null;
    if (isEmail) {
      const checked = previewRecipientAddress.safeParse(body.recipient);
      if (!checked.success) {
        return fail('Saisissez une seule adresse e-mail valide.');
      }
      recipient = checked.data;
    }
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
      const scopedServices = store.services
        .filter((s) => scope.includes(s.id))
        .map((s) => previewHydrateService(s));
      let eligibleServices = scopedServices;
      if (parsed.regionId) {
        const isCentral = isNationalScopeRole(u.role);
        if (
          !isCentral &&
          !scopedServices.every((s) => s.division.region.id === parsed.regionId)
        ) {
          return fail('Périmètre non autorisé', 403);
        }
        eligibleServices = scopedServices.filter(
          (s) => s.division.region.id === parsed.regionId,
        );
        if (!eligibleServices.length) {
          return fail('Périmètre non autorisé', 403);
        }
      }
      if (!eligibleServices.length) {
        return fail('Aucun service vétérinaire dans votre périmètre.', 404);
      }
      const eligibleIds = new Set(eligibleServices.map((s) => s.id));
      const rawReports = store.reports.filter(
        (r) =>
          r.divisionCode === division &&
          eligibleIds.has(r.serviceId) &&
          r.year === parsed.year &&
          r.month === parsed.month,
      );
      const validatedReports = rawReports.filter((r) => r.status === 'VALIDE');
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
      const serviceById = new Map(eligibleServices.map((s) => [s.id, s]));
      const includedServices = includedReports
        .map((r) => {
          const s = serviceById.get(r.serviceId);
          if (!s) return null;
          return {
            serviceId: s.id,
            serviceName: s.name,
            serviceKind: s.kind,
            divisionName: s.division.name,
            regionName: s.division.region.name,
            status: r.status,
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
        if (!mailConfigured()) {
          return fail(
            'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
            503,
          );
        }
        const pdfResp =
          division === 'DPPA'
            ? await exportDppaConsolidatedReport(consolidatedInput, 'pdf')
            : await exportConsolidatedReport(consolidatedInput, 'pdf');
        return sendPreviewReportEmail(recipient, meta.emailSubject, pdfResp);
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
    const report = store.reports.find((r) => r.id === String(id));
    if (
      !report ||
      !scope.includes(report.serviceId) ||
      !canAccessDivision(u, report.divisionCode)
    ) {
      return fail('Accès refusé', 403);
    }
    if (
      (u.role === 'CHEF_SERVICE' || u.role === 'DIRECTEUR_DCSP') &&
      report.status !== 'VALIDE'
    ) {
      return fail(
        'L’exploitation de ce rapport n’est autorisée qu’après sa validation définitive.',
        403,
      );
    }
    const hydrated = previewHydrateReport(report);
    if (recipient) {
      if (!mailConfigured()) {
        return fail(
          'Le service d’envoi d’e-mails de e-Reporting n’est pas configuré.',
          503,
        );
      }
      const pdfResp =
        report.divisionCode === 'DPPA'
          ? await exportDppaReport(hydrated as any, 'pdf')
          : await exportReport(hydrated as any, 'pdf');
      return sendPreviewReportEmail(
        recipient,
        `Rapport ${report.divisionCode} ${hydrated.month}/${hydrated.year} · ${hydrated.service.name}`,
        pdfResp,
      );
    }
    const type = params.get('type');
    if (type !== 'pdf' && type !== 'xlsx') return fail('Format inconnu');
    if (report.divisionCode === 'DPPA') {
      return exportDppaReport(hydrated as any, type);
    }
    return exportReport(hydrated as any, type);
  }

  return fail('Action non disponible en mode aperçu local', 400);
}
