import type { Kind, Role, Status, User } from '@prisma/client';
import {
  planDemoReport,
  PRESENTATION_CHEF_ACCOUNTS,
  PRESENTATION_DCSP_DIRECTORS,
  PRESENTATION_SERVICES,
  REGION_NAMES,
} from './demo-presentation';
import { planDppaDemoReport } from './demo-dppa';
import {
  isNationalScopeRole,
  type CentralDivisionCode,
} from './divisions';
import { DPPA_RUBRIC_IDS } from './dppa-canevas';
import { defaultDppaRubricsForKind, effectiveDppaRubrics } from './dppa-forms';
import { defaultRubricsForKind, effectiveRubrics, rubricIds } from './forms';

export const PREVIEW_PASSWORD = 'VetraPreview2026!';
const PREVIEW_STORE_VERSION = '2026-12-dca-multidiv-5y-v6';

/**
 * Mode aperçu autonome strictement réservé à l'environnement de prévisualisation
 * sans base de données configurée (jamais actif en production ni dès que DATABASE_URL est défini).
 */
export function isPreviewMode(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    !process.env.DATABASE_URL?.trim()
  );
}

export type PreviewRegion = { id: string; name: string };
export type PreviewDivision = { id: string; name: string; regionId: string };
export type PreviewRight = {
  serviceId: string;
  divisionCode: CentralDivisionCode;
  rubricId: string;
  enabled: boolean;
};
export type PreviewService = {
  id: string;
  name: string;
  kind: Kind;
  divisionId: string;
  rights: PreviewRight[];
};
export type PreviewReport = {
  id: string;
  serviceId: string;
  divisionCode: CentralDivisionCode;
  year: number;
  month: number;
  status: Status;
  data: Record<string, unknown>;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
};
export type PreviewEvent = {
  id: string;
  userId: string;
  reportId: string | null;
  action: string;
  oldStatus: Status | null;
  newStatus: Status | null;
  reason: string | null;
  createdAt: Date;
};
export type PreviewAccountSummary = {
  email: string;
  label: string;
  role: Role;
  detail: string;
};

type PreviewState = {
  version: string;
  regions: PreviewRegion[];
  divisions: PreviewDivision[];
  services: PreviewService[];
  users: User[];
  reports: PreviewReport[];
  events: PreviewEvent[];
  activeUserId: string | null;
  sessionVersion: number;
  seq: number;
};

function createInitialState(): PreviewState {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const regions: PreviewRegion[] = REGION_NAMES.map((name, idx) => ({
    id: `reg-${idx + 1}`,
    name,
  }));
  const regionByName = new Map(regions.map((r) => [r.name, r]));

  const divisions: PreviewDivision[] = regions.map((r, idx) => ({
    id: `div-${idx + 1}`,
    name: `Division vétérinaire — ${r.name}`,
    regionId: r.id,
  }));
  const divisionByRegionId = new Map(divisions.map((d) => [d.regionId, d]));

  const services: PreviewService[] = PRESENTATION_SERVICES.map((seed) => {
    const region = regionByName.get(seed.regionName)!;
    const division = divisionByRegionId.get(region.id)!;
    const defaultDpaEnabled = new Set(defaultRubricsForKind(seed.kind));
    const defaultDppaEnabled = new Set<string>(defaultDppaRubricsForKind(seed.kind));
    const rights: PreviewRight[] = [
      ...rubricIds.map((rubricId) => ({
        serviceId: seed.id,
        divisionCode: 'DPA' as const,
        rubricId,
        enabled: defaultDpaEnabled.has(rubricId),
      })),
      ...DPPA_RUBRIC_IDS.map((rubricId) => ({
        serviceId: seed.id,
        divisionCode: 'DPPA' as const,
        rubricId,
        enabled: defaultDppaEnabled.has(rubricId),
      })),
    ];
    return {
      id: seed.id,
      name: seed.name,
      kind: seed.kind,
      divisionId: division.id,
      rights,
    };
  });

  const casaRegion = regionByName.get('Casablanca-Settat')!;
  const casaDivision = divisionByRegionId.get(casaRegion.id)!;

  const regionalChefUsers: User[] = PRESENTATION_CHEF_ACCOUNTS.map((acc) => {
    const region = regionByName.get(acc.regionName)!;
    const division = divisionByRegionId.get(region.id)!;
    return {
      id: acc.id,
      name: acc.name,
      firstName: acc.firstName,
      email: acc.email,
      phone: acc.phone,
      role: 'CHEF_SERVICE',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: region.id,
      divisionId: division.id,
      serviceId: acc.serviceId,
      allowedDivisions: null,
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    };
  });

  const dcspDirectorUsers: User[] = PRESENTATION_DCSP_DIRECTORS.map((dir) => {
    const region = regionByName.get(dir.regionName)!;
    const division = divisionByRegionId.get(region.id)!;
    return {
      id: dir.id,
      name: dir.name,
      firstName: dir.firstName,
      email: dir.email,
      phone: dir.phone,
      role: 'DIRECTEUR_DCSP',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: region.id,
      divisionId: division.id,
      serviceId: dir.serviceId,
      allowedDivisions: null,
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    };
  });

  const users: User[] = [
    {
      id: 'usr-dca',
      name: 'BENALI',
      firstName: 'NADIA',
      email: 'dca@vetra.local',
      phone: '0537 67 65 10',
      role: 'DIRECTION_DCA',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: null,
      divisionId: null,
      serviceId: null,
      allowedDivisions: ['DPA', 'DPPA'],
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-direction',
      name: 'ALIBOU',
      firstName: 'HICHAM',
      email: 'direction@vetra.local',
      phone: '0537 67 65 00',
      role: 'DIRECTION_CENTRALE',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: null,
      divisionId: null,
      serviceId: null,
      allowedDivisions: ['DPA'],
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-direction-dppa',
      name: 'EL MANSOURI',
      firstName: 'KARIM',
      email: 'direction.dppa@vetra.local',
      phone: '0537 67 65 20',
      role: 'DIRECTION_DPPA',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: null,
      divisionId: null,
      serviceId: null,
      allowedDivisions: ['DPPA'],
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-admin',
      name: 'Administrateur',
      firstName: 'National',
      email: 'admin@vetra.local',
      phone: '0537 67 65 01',
      role: 'ADMIN_NATIONAL',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: null,
      divisionId: null,
      serviceId: null,
      allowedDivisions: ['DPA', 'DPPA'],
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
    ...dcspDirectorUsers,
    ...regionalChefUsers,
    {
      id: 'usr-div-casa',
      name: 'HACHI',
      firstName: 'ABDERRAHMANE',
      email: 'division.casa@vetra.local',
      phone: '0522 25 71 04',
      role: 'CHEF_DIVISION',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: casaRegion.id,
      divisionId: casaDivision.id,
      serviceId: null,
      allowedDivisions: null,
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-dr-casa',
      name: 'SERTANY',
      firstName: 'MOUNIR',
      email: 'dr.casa@vetra.local',
      phone: '0522 25 71 00',
      role: 'DIRECTEUR_REGIONAL',
      passwordHash: '',
      verified: true,
      mustChangePassword: false,
      sessionVersion: 1,
      failedLoginAttempts: 0,
      lockedUntil: null,
      pendingEmail: null,
      pendingEmailTokenHash: null,
      pendingEmailExpiresAt: null,
      regionId: casaRegion.id,
      divisionId: null,
      serviceId: null,
      allowedDivisions: null,
      dcaCanValidate: false,
      dcaCanRevoke: false,
      active: true,
      createdAt: now,
    },
  ];

  const userIdByServiceId = new Map(
    regionalChefUsers
      .filter((u) => u.serviceId)
      .map((u) => [u.serviceId as string, u.id]),
  );
  const regionNameByDivisionId = new Map(
    divisions.map((d) => [
      d.id,
      regions.find((r) => r.id === d.regionId)?.name ?? '',
    ]),
  );

  const reports: PreviewReport[] = [];
  const events: PreviewEvent[] = [];
  let seq = 1;

  const yearRanges: [number, number][] = [
    [currentYear - 4, 12],
    [currentYear - 3, 12],
    [currentYear - 2, 12],
    [currentYear - 1, 12],
    [currentYear, Math.max(currentMonth, 10)],
  ];

  const servicesByRegion = new Map<string, PreviewService[]>();
  for (const service of services) {
    const regionName = regionNameByDivisionId.get(service.divisionId) ?? '';
    const list = servicesByRegion.get(regionName) ?? [];
    list.push(service);
    servicesByRegion.set(regionName, list);
  }

  for (const [serviceIndex, service] of services.entries()) {
    const regionName = regionNameByDivisionId.get(service.divisionId) ?? '';
    const regionList = servicesByRegion.get(regionName) ?? [service];
    const serviceIndexInRegion = regionList.findIndex((s) => s.id === service.id);
    const permittedDpa = effectiveRubrics(
      service.rights.filter((r) => r.divisionCode === 'DPA'),
      service.kind,
    );
    const permittedDppa = effectiveDppaRubrics(
      service.rights.filter((r) => r.divisionCode === 'DPPA'),
      service.kind,
    );
    const authorId = userIdByServiceId.get(service.id) ?? 'usr-chef-casa';

    for (const [year, lastMonth] of yearRanges) {
      for (let month = 1; month <= lastMonth; month++) {
        const stamp = new Date(
          year,
          month - 1,
          Math.min(25, 6 + (serviceIndex % 18)),
        );

        const plannedDpa = planDemoReport({
          serviceName: service.name,
          serviceIndex,
          serviceIndexInRegion: Math.max(0, serviceIndexInRegion),
          regionServiceCount: regionList.length,
          serviceKind: service.kind,
          regionName,
          year,
          month,
          currentYear,
          currentMonth,
          permittedRubrics: permittedDpa,
        });
        if (plannedDpa) {
          const id = `rep-${seq++}`;
          reports.push({
            id,
            serviceId: service.id,
            divisionCode: 'DPA',
            year,
            month,
            status: plannedDpa.status,
            data: plannedDpa.data,
            reason: plannedDpa.reason,
            createdAt: stamp,
            updatedAt: stamp,
          });
          const isRevoked = plannedDpa.status === 'REVOQUE';
          const revokerId =
            serviceIndex % 2 === 0 ? 'usr-div-casa' : 'usr-direction';
          events.push({
            id: `evt-${seq++}`,
            userId: isRevoked ? revokerId : authorId,
            reportId: id,
            action: isRevoked
              ? 'revoquer'
              : plannedDpa.status === 'VALIDE'
                ? 'valider'
                : 'CREATION',
            oldStatus: isRevoked ? 'SOUMIS' : null,
            newStatus: plannedDpa.status,
            reason: plannedDpa.reason,
            createdAt: stamp,
          });
        }

        const plannedDppa = planDppaDemoReport({
          serviceName: service.name,
          serviceIndex,
          serviceIndexInRegion: Math.max(0, serviceIndexInRegion),
          regionServiceCount: regionList.length,
          serviceKind: service.kind,
          regionName,
          year,
          month,
          currentYear,
          currentMonth,
          permittedRubrics: permittedDppa,
        });
        if (plannedDppa) {
          const id = `rep-dppa-${seq++}`;
          reports.push({
            id,
            serviceId: service.id,
            divisionCode: 'DPPA',
            year,
            month,
            status: plannedDppa.status,
            data: plannedDppa.data,
            reason: plannedDppa.reason,
            createdAt: stamp,
            updatedAt: stamp,
          });
          const isRevoked = plannedDppa.status === 'REVOQUE';
          const revokerId =
            serviceIndex % 2 === 0 ? 'usr-div-casa' : 'usr-direction-dppa';
          events.push({
            id: `evt-${seq++}`,
            userId: isRevoked ? revokerId : authorId,
            reportId: id,
            action: isRevoked
              ? 'revoquer'
              : plannedDppa.status === 'VALIDE'
                ? 'valider'
                : 'CREATION',
            oldStatus: isRevoked ? 'SOUMIS' : null,
            newStatus: plannedDppa.status,
            reason: plannedDppa.reason,
            createdAt: stamp,
          });
        }
      }
    }
  }

  // Exemple d'une demande de réinitialisation en attente pour l'écran Administration
  events.push({
    id: `evt-${seq++}`,
    userId: 'usr-chef-casa',
    reportId: null,
    action: 'PASSWORD_RESET_REQUEST',
    oldStatus: null,
    newStatus: null,
    reason: '0522 44 19 80 · Service vétérinaire préfectoral de Casablanca',
    createdAt: new Date(now.getTime() - 15 * 60_000),
  });

  return {
    version: PREVIEW_STORE_VERSION,
    regions,
    divisions,
    services,
    users,
    reports,
    events,
    activeUserId: null,
    sessionVersion: 0,
    seq,
  };
}

const g = globalThis as unknown as { __vetraPreview?: PreviewState };

export function getPreviewStore(): PreviewState {
  if (
    !g.__vetraPreview ||
    g.__vetraPreview.version !== PREVIEW_STORE_VERSION
  ) {
    g.__vetraPreview = createInitialState();
  }
  return g.__vetraPreview;
}

export function previewAccounts(): PreviewAccountSummary[] {
  return [
    {
      email: 'dca@vetra.local',
      label: 'Direction DCA (Transversal)',
      role: 'DIRECTION_DCA',
      detail: 'Pilotage consolidé DCA · DPA & DPPA',
    },
    {
      email: 'direction@vetra.local',
      label: 'Direction centrale DPA',
      role: 'DIRECTION_CENTRALE',
      detail: 'Tableau de bord & Reporting officiel DPA',
    },
    {
      email: 'direction.dppa@vetra.local',
      label: 'Direction centrale DPPA',
      role: 'DIRECTION_DPPA',
      detail: 'Tableau de bord & Reporting Pêche / Aquaculture',
    },
    {
      email: 'admin@vetra.local',
      label: 'Administrateur national',
      role: 'ADMIN_NATIONAL',
      detail: 'Administration DPA, DPPA & DCA',
    },
    {
      email: 'dcsp.casa@vetra.local',
      label: 'Chef de service DCSP',
      role: 'CHEF_SERVICE',
      detail: 'DCSP Casablanca · DPA & DPPA frontaliers',
    },
    {
      email: 'chef.casa@vetra.local',
      label: 'Chef de service provincial',
      role: 'CHEF_SERVICE',
      detail: 'Service préfectoral de Casablanca (DPA & DPPA)',
    },
    {
      email: 'division.casa@vetra.local',
      label: 'Chef de division',
      role: 'CHEF_DIVISION',
      detail: 'Validation régionale DPA & DPPA · Casablanca-Settat',
    },
    {
      email: 'dr.casa@vetra.local',
      label: 'Directeur régional',
      role: 'DIRECTEUR_REGIONAL',
      detail: 'Suivi & Reporting DPA & DPPA · Casablanca-Settat',
    },
    ...PRESENTATION_DCSP_DIRECTORS.map((dir) => ({
      email: dir.email,
      label: `Directeur ${dir.directionName}`,
      role: 'DIRECTEUR_DCSP' as Role,
      detail: `Reporting DCSP · DR ${dir.regionName}`,
    })),
  ];
}

export function previewFindUserByEmail(email: string): User | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  return (
    getPreviewStore().users.find(
      (u) => u.email.toLowerCase() === normalized,
    ) ?? null
  );
}

export function previewFindUserById(id: string): User | null {
  return getPreviewStore().users.find((u) => u.id === id) ?? null;
}

export function previewSetActiveUser(id: string | null): number {
  const store = getPreviewStore();
  store.activeUserId = id;
  store.sessionVersion += 1;
  return store.sessionVersion;
}

export function previewSessionVersion(): number {
  return getPreviewStore().sessionVersion;
}

export function previewGetActiveUser(): User | null {
  const store = getPreviewStore();
  if (!store.activeUserId) return null;
  return store.users.find((u) => u.id === store.activeUserId && u.active) ?? null;
}

export function previewAllowedServices(user: User): string[] {
  const store = getPreviewStore();
  if (isNationalScopeRole(user.role)) {
    return store.services.map((s) => s.id);
  }
  if (user.role === 'CHEF_SERVICE' || user.role === 'DIRECTEUR_DCSP') {
    return user.serviceId ? [user.serviceId] : [];
  }
  if (user.role === 'CHEF_DIVISION') {
    return store.services
      .filter((s) => s.divisionId === (user.divisionId || '---'))
      .map((s) => s.id);
  }
  if (user.role === 'DIRECTEUR_REGIONAL') {
    const divIds = new Set(
      store.divisions
        .filter((d) => d.regionId === (user.regionId || '---'))
        .map((d) => d.id),
    );
    return store.services
      .filter((s) => divIds.has(s.divisionId))
      .map((s) => s.id);
  }
  return [];
}

export function previewHydrateService(service: PreviewService) {
  const store = getPreviewStore();
  const division = store.divisions.find((d) => d.id === service.divisionId)!;
  const region = store.regions.find((r) => r.id === division.regionId)!;
  return {
    ...service,
    division: {
      ...division,
      region,
    },
  };
}

export function previewHydrateReport(report: PreviewReport) {
  const store = getPreviewStore();
  const service = store.services.find((s) => s.id === report.serviceId)!;
  let revokedByRole: string | null = null;
  if (report.status === 'REVOQUE') {
    const revEvents = store.events
      .filter((e) => e.reportId === report.id && e.action === 'revoquer')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    if (revEvents[0]) {
      const actor = store.users.find((u) => u.id === revEvents[0].userId);
      revokedByRole = actor?.role ?? null;
    }
  }
  return {
    ...report,
    revokedByRole,
    service: previewHydrateService(service),
  };
}

export function previewNextId(prefix: string): string {
  const store = getPreviewStore();
  return `${prefix}-${store.seq++}`;
}
