export const CENTRAL_DIVISION_CODES = ['DPA', 'DPPA'] as const;

export type CentralDivisionCode = (typeof CENTRAL_DIVISION_CODES)[number];
export type WorkspaceSpace = CentralDivisionCode | 'DCA';

export interface DivisionMeta {
  code: CentralDivisionCode;
  shortLabel: string;
  fullName: string;
  subtitle: string;
  accentHex: string;
  softBgHex: string;
  borderHex: string;
  badgeTextHex: string;
  reportTitle: string;
}

export const DIVISIONS: Record<CentralDivisionCode, DivisionMeta> = {
  DPA: {
    code: 'DPA',
    shortLabel: 'DPA · Produits Animaux',
    fullName: 'Division des Produits Animaux',
    subtitle:
      'Contrôle sanitaire des viandes, établissements agroalimentaires, transport, import/export PAOA et laboratoires',
    accentHex: '#0B6E69',
    softBgHex: '#EDF8F5',
    borderHex: '#B6DED4',
    badgeTextHex: '#09524E',
    reportTitle: 'Rapport mensuel des activités vétérinaires — DPA',
  },
  DPPA: {
    code: 'DPPA',
    shortLabel: 'DPPA · Pêche et Aquaculture',
    fullName: 'Division des Produits de la Pêche et de l’Aquaculture',
    subtitle:
      'Contrôle sanitaire aux débarquements, halles, établissements PP/PDP, aquaculture, import/export, destinations et certification',
    accentHex: '#0369A1',
    softBgHex: '#EFF7FC',
    borderHex: '#B9DDF2',
    badgeTextHex: '#0C4A6E',
    reportTitle:
      'Rapport mensuel synthétique des activités de contrôle sanitaire des Produits de la Pêche et de l’Aquaculture',
  },
};

export const DIVISION_LIST: DivisionMeta[] = CENTRAL_DIVISION_CODES.map(
  (code) => DIVISIONS[code],
);

export const DCA_SPACE_META = {
  code: 'DCA' as const,
  shortLabel: 'DCA · Pilotage transversal',
  fullName: 'Direction du Contrôle de l’Alimentation',
  subtitle:
    'Vue consolidée multi-divisions (DPA & DPPA) : taux de transmission, validation, manquants et suivi national comparé',
  accentHex: '#102A43',
  softBgHex: '#F1F5F9',
  borderHex: '#CBD5E1',
};

export function isCentralDivisionCode(
  value: unknown,
): value is CentralDivisionCode {
  return (
    typeof value === 'string' &&
    (CENTRAL_DIVISION_CODES as readonly string[]).includes(value)
  );
}

export function parseDivisionCode(
  raw: string | null | undefined,
  fallback: CentralDivisionCode = 'DPA',
): CentralDivisionCode {
  if (raw == null || raw.trim() === '') return fallback;
  const upper = raw.trim().toUpperCase();
  if (isCentralDivisionCode(upper)) return upper;
  throw new Error(`Division centrale inconnue : ${raw}`);
}

export interface DivisionAwareUser {
  role: string;
  divisionId?: string | null;
  regionId?: string | null;
  serviceId?: string | null;
  allowedDivisions?: unknown;
  dcaCanValidate?: boolean | null;
  dcaCanRevoke?: boolean | null;
}

export function normalizeAllowedDivisionsInput(
  input: unknown,
): CentralDivisionCode[] | null {
  if (!Array.isArray(input)) return null;
  const valid = input
    .map((item) => String(item).trim().toUpperCase())
    .filter((item): item is CentralDivisionCode => isCentralDivisionCode(item));
  const unique = [...new Set(valid)];
  return unique.length ? unique : null;
}

/**
 * Résout la liste des divisions centrales (DPA / DPPA) accessibles pour un utilisateur.
 * - DIRECTION_CENTRALE : strictement DPA uniquement.
 * - DIRECTION_DPPA : strictement DPPA uniquement.
 * - ADMIN_NATIONAL : DPA et DPPA.
 * - DIRECTION_DCA : DPA et DPPA (ou sous-ensemble configuré).
 * - Profils terrain et régionaux mutualisés : DPA et DPPA avec un seul compte (sauf restriction explicite).
 */
export function resolveUserAllowedDivisions(
  user: DivisionAwareUser | null | undefined,
): CentralDivisionCode[] {
  if (!user) return [];
  if (user.role === 'DIRECTION_CENTRALE') return ['DPA'];
  if (user.role === 'DIRECTION_DPPA') return ['DPPA'];
  if (user.role === 'ADMIN_NATIONAL') return [...CENTRAL_DIVISION_CODES];

  const configured = normalizeAllowedDivisionsInput(user.allowedDivisions);
  if (configured && configured.length > 0) {
    return configured;
  }
  return [...CENTRAL_DIVISION_CODES];
}

export function canAccessDivision(
  user: DivisionAwareUser | null | undefined,
  division: CentralDivisionCode,
): boolean {
  return resolveUserAllowedDivisions(user).includes(division);
}

export function canViewDcaWorkspace(
  user: DivisionAwareUser | null | undefined,
): boolean {
  if (!user) return false;
  return user.role === 'DIRECTION_DCA' || user.role === 'ADMIN_NATIONAL';
}

export function defaultWorkspaceForUser(
  user: DivisionAwareUser | null | undefined,
): WorkspaceSpace {
  if (!user) return 'DPA';
  if (user.role === 'DIRECTION_DCA') return 'DCA';
  if (user.role === 'DIRECTION_DPPA') return 'DPPA';
  if (user.role === 'DIRECTION_CENTRALE') return 'DPA';
  const allowed = resolveUserAllowedDivisions(user);
  return allowed[0] ?? 'DPA';
}

export function isNationalScopeRole(role: string): boolean {
  return (
    role === 'ADMIN_NATIONAL' ||
    role === 'DIRECTION_CENTRALE' ||
    role === 'DIRECTION_DPPA' ||
    role === 'DIRECTION_DCA'
  );
}

export function canEditDivisionReport(
  user: DivisionAwareUser | null | undefined,
  division: CentralDivisionCode,
  targetServiceId: string,
): boolean {
  if (!user) return false;
  return (
    user.role === 'CHEF_SERVICE' &&
    Boolean(user.serviceId) &&
    user.serviceId === targetServiceId &&
    canAccessDivision(user, division)
  );
}

export function canDecideDivisionWorkflow(input: {
  user: DivisionAwareUser | null | undefined;
  division: CentralDivisionCode;
  action: 'valider' | 'revoquer';
  serviceDivisionId: string;
  reportStatus: string;
}): boolean {
  const { user, division, action, serviceDivisionId, reportStatus } = input;
  if (!user || !canAccessDivision(user, division)) return false;

  if (
    user.role === 'CHEF_DIVISION' &&
    user.divisionId === serviceDivisionId &&
    reportStatus === 'SOUMIS'
  ) {
    return true;
  }

  if (action === 'revoquer') {
    if (
      user.role === 'DIRECTION_CENTRALE' &&
      division === 'DPA' &&
      ['SOUMIS', 'VALIDE'].includes(reportStatus)
    ) {
      return true;
    }
    if (
      user.role === 'DIRECTION_DPPA' &&
      division === 'DPPA' &&
      ['SOUMIS', 'VALIDE'].includes(reportStatus)
    ) {
      return true;
    }
    if (
      user.role === 'DIRECTION_DCA' &&
      Boolean(user.dcaCanRevoke) &&
      ['SOUMIS', 'VALIDE'].includes(reportStatus)
    ) {
      return true;
    }
  }

  if (
    action === 'valider' &&
    user.role === 'DIRECTION_DCA' &&
    Boolean(user.dcaCanValidate) &&
    reportStatus === 'SOUMIS'
  ) {
    return true;
  }

  return false;
}
