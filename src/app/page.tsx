'use client';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  BarChart3,
  Settings,
  LogOut,
  ShieldCheck,
  Eye,
  FileText,
  Building2,
  CircleDashed,
  Pencil,
  Send,
  BadgeCheck,
  RotateCcw,
  CirclePercent,
  Users,
  KeyRound,
  Mail,
  MapPin,
  ChevronDown,
  Clock3,
  CheckCircle2,
  Lock,
  Save,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  List,
  BookOpen,
  Landmark,
} from 'lucide-react';

const SECTION_SHORT_LABELS: Record<string, string> = {
  I: 'Marché local',
  II: 'Établissements',
  III: 'Transport',
  IV: 'Importation',
  V: 'Exportation',
  VI: 'Laboratoire',
};

const SUBSECTION_SHORT_LABELS: Record<string, string> = {
  'I.A': 'Établissements',
  'I.B': 'Points de vente',
  'I.C': 'Restauration collective',
  'I.D': 'Foyers TIAC',
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN_NATIONAL: 'Administrateur national',
  CHEF_SERVICE: 'Chef de service',
  CHEF_DIVISION: 'Chef de division',
  DIRECTEUR_DCSP: 'Directeur DCSP',
  DIRECTEUR_REGIONAL: 'Directeur régional',
  DIRECTION_CENTRALE: 'Direction centrale DPA',
  DIRECTION_DPPA: 'Direction centrale DPPA',
  DIRECTION_DCA: 'Direction DCA',
};

import CanevasTable from './CanevasTable';
import DppaCanevasTable, { stripDppaCalculatedKeys } from './DppaCanevasTable';
import Reporting from './Reporting';
import DppaReporting from './DppaReporting';
import DcaDashboard from './DcaDashboard';
import DivisionHub from './DivisionHub';
import UserManual from './UserManual';
import ReportShare from './ReportShare';
import ReportEmail from './ReportEmail';
import ConsolidatedExportBar from './ConsolidatedExportBar';
import LoginScreen from './LoginScreen';
import PasswordChange from './PasswordChange';
import AdminMailDiagnostics from './AdminMailDiagnostics';
import AdminPasswordReset from './AdminPasswordReset';
import AdminResetRequests, {
  type PendingResetRequest,
} from './AdminResetRequests';
import RubricIcon from './RubricIcon';
import RegionalMap from './RegionalMap';
import ReportNotifications from './ReportNotifications';
import PeriodRibbon from './PeriodRibbon';
import BrandHeader from './BrandHeader';
import ReportValidationModal, {
  type PendingWorkflowAction,
  type ValidationSuccessState,
  type WorkflowActionType,
} from './ReportValidationModal';
import {
  effectiveRubrics,
  reportCompletionPercent,
} from '@/lib/forms';
import {
  SECTION_TITLES,
  SUBSECTION_TITLES,
  rubricParentTitles,
} from '@/lib/canevas';
import {
  DPPA_RUBRIC_DEFS,
  DPPA_RUBRIC_SHORT_LABELS,
  DPPA_SECTION_TITLES,
  dppaRubricParentTitles,
} from '@/lib/dppa-canevas';
import {
  dppaReportCompletionPercent,
  effectiveDppaRubrics,
} from '@/lib/dppa-forms';
import {
  dppaEditableRubrics,
  evaluateDppaBusinessRules,
  normalizeDppaCompletedList,
} from '@/lib/dppa-validation';
import { evaluateDpaBusinessRules } from '@/lib/dpa-validation';
import {
  DCA_SPACE_META,
  DIVISIONS,
  canDecideDivisionWorkflow,
  canViewDcaWorkspace,
  isNationalScopeRole,
  resolveUserAllowedDivisions,
  type CentralDivisionCode,
  type DivisionAwareUser,
  type WorkspaceSpace,
} from '@/lib/divisions';
import { months } from '@/lib/analytics';
import { formatReportStatus, revocationOriginLabel } from '@/lib/status';

type Any = Record<string, any>;
type Tab =
  | 'dashboard'
  | 'saisie'
  | 'rapports'
  | 'reporting'
  | 'dca'
  | 'admin'
  | 'manuel';
async function api(path: string, data?: Any) {
  const r = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  const x = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(x.error || 'Erreur serveur');
  return x;
}
export default function Home() {
  const [me, setMe] = useState<Any | null>(null),
    [org, setOrg] = useState<Any>({
      services: [],
      regions: [],
      divisions: [],
      users: [],
    }),
    [canevas, setCanevas] = useState<Any>({ rubrics: [], rows: [] }),
    [dppaCanevas, setDppaCanevas] = useState<Any>({
      division: 'DPPA',
      rubrics: [],
      defs: [],
      sections: {},
    }),
    [activeSpace, setActiveSpace] = useState<WorkspaceSpace>('DPA'),
    [reports, setReports] = useState<Any[]>([]),
    [tab, setTab] = useState<Tab>('dashboard'),
    [month, setMonth] = useState(new Date().getMonth() + 1),
    [year, setYear] = useState(new Date().getFullYear()),
    [service, setService] = useState(''),
    [rubric, setRubric] = useState('I.A.1'),
    [values, setValues] = useState<Any>({}),
    [statusFilter, setStatusFilter] = useState('TOUS'),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [showOutline, setShowOutline] = useState(false),
    [pendingWorkflow, setPendingWorkflow] =
      useState<PendingWorkflowAction | null>(null),
    [validationSuccess, setValidationSuccess] =
      useState<ValidationSuccessState | null>(null);
  const activeDivision: CentralDivisionCode =
    activeSpace === 'DPPA' ? 'DPPA' : 'DPA';
  const isDppa = activeDivision === 'DPPA';
  const activeCanevas = isDppa ? dppaCanevas : canevas;
  const tell = (s: string) => {
    setMessage(s);
    setTimeout(() => setMessage(''), 6000);
  };
  async function reload(spaceOverride?: WorkspaceSpace) {
    const u = await api('me');
    if (u?.user?.mustChangePassword) {
      setMe(u);
      return;
    }
    const allowedDivs: CentralDivisionCode[] =
      u.allowedDivisions || resolveUserAllowedDivisions(u.user);
    const dcaAllowed = Boolean(u.canAccessDca ?? canViewDcaWorkspace(u.user));
    const defaultSpace = (u.defaultSpace as WorkspaceSpace) || allowedDivs[0] || 'DPA';
    const candidateSpace = spaceOverride ?? (!me ? defaultSpace : activeSpace);
    const resolvedSpace: WorkspaceSpace =
      candidateSpace === 'DCA'
        ? dcaAllowed
          ? 'DCA'
          : defaultSpace
        : allowedDivs.includes(candidateSpace)
          ? candidateSpace
          : defaultSpace;
    const targetDiv: CentralDivisionCode =
      resolvedSpace === 'DPPA' ? 'DPPA' : 'DPA';
    if (!me || resolvedSpace !== activeSpace) {
      setActiveSpace(resolvedSpace);
    }

    const [o, cDpa, cDppa, r, rr] = await Promise.all([
      api('org'),
      allowedDivs.includes('DPA')
        ? api('canevas?division=DPA')
        : Promise.resolve({ division: 'DPA', rubrics: [], rows: [] }),
      allowedDivs.includes('DPPA')
        ? api('canevas?division=DPPA')
        : Promise.resolve({ division: 'DPPA', rubrics: [], defs: [], sections: {} }),
      allowedDivs.includes(targetDiv)
        ? api(`reports?division=${targetDiv}&year=${year}&month=${month}`)
        : Promise.resolve([]),
      u.user.role === 'ADMIN_NATIONAL'
        ? api('admin/reset-requests').catch(() => [])
        : Promise.resolve([]),
    ]);
    setOrg(o);
    setCanevas(cDpa);
    setDppaCanevas(cDppa);
    setReports(r);
    setResetRequests(Array.isArray(rr) ? rr : []);
    setLoadedPeriod(`${targetDiv}:${year}-${month}`);
    setService((prev) =>
      o.services.some((s: Any) => s.id === prev)
        ? prev
        : u.user.serviceId || o.services[0]?.id || '',
    );
    setMe(u);
  }
  useEffect(() => {
    reload().catch(() => setMe(null));
  }, []);
  useEffect(() => {
    if (!me) return;
    const defaultSpace =
      (me.defaultSpace as WorkspaceSpace) ||
      resolveUserAllowedDivisions(me.user)[0] ||
      'DPA';
    setActiveSpace(defaultSpace);
    setTab(
      me.user.role === 'ADMIN_NATIONAL'
        ? 'admin'
        : defaultSpace === 'DCA'
          ? 'dca'
          : 'dashboard',
    );
  }, [me?.user.id]);
  useEffect(() => {
    if (!me || activeSpace === 'DCA') return;
    const allowedDivs: CentralDivisionCode[] =
      me.allowedDivisions || resolveUserAllowedDivisions(me.user);
    if (!allowedDivs.includes(activeDivision)) return;
    let active = true;
    api(`reports?division=${activeDivision}&year=${year}&month=${month}`)
      .then((r) => {
        if (active) {
          setReports(r);
          setLoadedPeriod(`${activeDivision}:${year}-${month}`);
        }
      })
      .catch((e) => {
        if (active) tell(e.message);
      });
    return () => {
      active = false;
    };
  }, [year, month, activeDivision, activeSpace, me?.user.id]);
  const isAdminUser = me?.user.role === 'ADMIN_NATIONAL';
  useEffect(() => {
    if (!isAdminUser) return;
    let active = true;
    const refreshResetRequests = () => {
      api('admin/reset-requests')
        .then((list) => {
          if (active && Array.isArray(list)) setResetRequests(list);
        })
        .catch(() => {});
    };
    refreshResetRequests();
    const timer = window.setInterval(refreshResetRequests, 15_000);
    const onFocus = () => refreshResetRequests();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshResetRequests();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdminUser, tab]);
  const openResetRequests = (userId?: string) => {
    setTab('admin');
    setAdminSection('comptes');
    setEditingUserId('');
    if (userId) setResettingUserId(userId);
    setTimeout(() => {
      const targetId = userId
        ? 'admin-reset-password-panel'
        : 'admin-reset-requests-panel';
      document.getElementById(targetId)?.scrollIntoView({ block: 'nearest' });
    }, 50);
  };
  const serviceRightsForDivision = (
    svc: Any,
    div: CentralDivisionCode,
  ) =>
    (svc?.rights || []).filter(
      (r: Any) => (r.divisionCode || 'DPA') === div,
    );
  const selectedService = org.services.find((s: Any) => s.id === service);
  const current = reports.find(
    (r) =>
      r.serviceId === service &&
      r.year === year &&
      r.month === month &&
      (!r.divisionCode || r.divisionCode === activeDivision),
  );
  const permittedSections: string[] = selectedService
    ? isDppa
      ? effectiveDppaRubrics(
          serviceRightsForDivision(selectedService, 'DPPA'),
          selectedService.kind,
        )
      : effectiveRubrics(
          serviceRightsForDivision(selectedService, 'DPA'),
          selectedService.kind,
        )
    : [];
  const sectionGroup = (id: string) =>
    id.startsWith('DPPA.')
      ? DPPA_RUBRIC_DEFS.find((d) => d.id === id)?.sectionCode || id
      : id.split('.')[0];
  const visibleSections = [...new Set(permittedSections.map(sectionGroup))];
  const [loadedPeriod, setLoadedPeriod] = useState('');
  const periodReady = loadedPeriod === `${activeDivision}:${year}-${month}`;
  const [serviceKind, setServiceKind] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [saisieRegionFilter, setSaisieRegionFilter] = useState('');
  const [validationRegionFilter, setValidationRegionFilter] = useState('');
  const [validationStatusFilter, setValidationStatusFilter] = useState('TOUS');
  const dashboardServices = org.services.filter(
    (s: Any) =>
      (!serviceKind || s.kind === serviceKind) &&
      (!regionFilter || s.division.regionId === regionFilter),
  );
  const centralScope = isNationalScopeRole(me?.user.role || '');
  const saisieServices = org.services.filter(
    (s: Any) => !saisieRegionFilter || s.division.regionId === saisieRegionFilter,
  );
  useEffect(() => {
    if (saisieServices.length && !saisieServices.some((s: Any) => s.id === service))
      setService(saisieServices[0].id);
  }, [saisieRegionFilter, org.services.length]);
  const reportByService = new Map(
    reports
      .filter((r) => r.year === year && r.month === month)
      .map((r) => [r.serviceId, r]),
  );
  const [adminSection, setAdminSection] = useState('organisation');
  const [editingUserId, setEditingUserId] = useState('');
  const editingUser = org.users.find((user: Any) => user.id === editingUserId);
  const [resettingUserId, setResettingUserId] = useState('');
  const resettingUser = org.users.find((user: Any) => user.id === resettingUserId);
  const [statusConfirmUserId, setStatusConfirmUserId] = useState('');
  const statusConfirmUser = org.users.find((user: Any) => user.id === statusConfirmUserId);
  const [resetRequests, setResetRequests] = useState<PendingResetRequest[]>([]);
  const [unvalidatedOnly, setUnvalidatedOnly] = useState(false);
  const unvalidatedReports = periodReady
    ? reports.filter((report) => report.status !== 'VALIDE')
    : [];
  const validationServices = org.services.filter(
    (s: Any) =>
      !validationRegionFilter || s.division.regionId === validationRegionFilter,
  );
  const validationBase = validationServices.map((s: Any) => ({
    service: s,
    report: reports.find(
      (r) => r.serviceId === s.id && r.year === year && r.month === month,
    ),
  }));
  const validationCounts: Record<string, number> = {
    TOUS: validationBase.length,
    SAISIS: validationBase.filter(({ report }: { report: Any }) => !!report).length,
    'NON INTRODUIT': validationBase.filter(({ report }: { report: Any }) => !report).length,
    SOUMIS: validationBase.filter(({ report }: { report: Any }) => report?.status === 'SOUMIS').length,
    VALIDE: validationBase.filter(({ report }: { report: Any }) => report?.status === 'VALIDE').length,
  };
  const validationReports = validationBase.filter(({ report }: { report: Any }) => {
    if (validationStatusFilter === 'TOUS') return true;
    if (validationStatusFilter === 'NON INTRODUIT') return !report;
    if (validationStatusFilter === 'SAISIS') return !!report;
    return report?.status === validationStatusFilter;
  });
  const canConsolidate =
    !!me &&
    me.user.role !== 'CHEF_SERVICE' &&
    me.user.role !== 'DIRECTEUR_DCSP';
  const consolidatedValidatedCount = validationCounts.VALIDE ?? 0;
  const consolidatedScopeLabel = (() => {
    if (!me) return '';
    if (centralScope) {
      if (validationRegionFilter) {
        const regName = org.regions.find(
          (r: Any) => r.id === validationRegionFilter,
        )?.name;
        return regName
          ? `Direction régionale · ${regName}`
          : 'Direction régionale sélectionnée';
      }
      return 'Périmètre national · Toutes les directions régionales';
    }
    if (me.user.role === 'DIRECTEUR_REGIONAL') {
      const regName =
        org.regions.find((r: Any) => r.id === me.user.regionId)?.name ||
        org.regions[0]?.name;
      return regName
        ? `Direction régionale · ${regName}`
        : 'Votre direction régionale';
    }
    if (me.user.role === 'CHEF_DIVISION') {
      const divName =
        org.divisions.find((d: Any) => d.id === me.user.divisionId)?.name ||
        org.services[0]?.division?.name ||
        org.regions[0]?.name;
      return divName
        ? `Division vétérinaire · ${divName}`
        : 'Votre division vétérinaire';
    }
    return 'Périmètre autorisé';
  })();
  const [adminRole, setAdminRole] = useState('CHEF_SERVICE');
  const [adminServiceId, setAdminServiceId] = useState('');
  const [editingService, setEditingService] = useState('');
  const [adminRightsDivision, setAdminRightsDivision] =
    useState<CentralDivisionCode>('DPA');
  const [userAllowedDivisions, setUserAllowedDivisions] = useState<
    CentralDivisionCode[]
  >(['DPA', 'DPPA']);
  const [userDcaCanValidate, setUserDcaCanValidate] = useState(false);
  const [userDcaCanRevoke, setUserDcaCanRevoke] = useState(false);
  useEffect(() => {
    if (editingUser) {
      setUserAllowedDivisions(resolveUserAllowedDivisions(editingUser));
      setUserDcaCanValidate(Boolean(editingUser.dcaCanValidate));
      setUserDcaCanRevoke(Boolean(editingUser.dcaCanRevoke));
      return;
    }
    if (adminRole === 'DIRECTION_CENTRALE') {
      setUserAllowedDivisions(['DPA']);
    } else if (adminRole === 'DIRECTION_DPPA') {
      setUserAllowedDivisions(['DPPA']);
    } else {
      setUserAllowedDivisions(['DPA', 'DPPA']);
    }
    setUserDcaCanValidate(false);
    setUserDcaCanRevoke(false);
  }, [editingUserId, adminRole]);
  const isFinalizedReport =
    current?.status === 'VALIDE' || current?.status === 'SOUMIS';
  const storedSteps: Array<string> = Array.isArray(values.__completed)
    ? values.__completed.map(String)
    : [];
  const completedSteps = isFinalizedReport
    ? permittedSections
    : isDppa
      ? normalizeDppaCompletedList(permittedSections, storedSteps)
      : permittedSections.filter((id) => storedSteps.includes(id));
  const nextSection = isFinalizedReport
    ? undefined
    : isDppa
      ? dppaEditableRubrics(permittedSections).find(
          (id) => !completedSteps.includes(id),
        )
      : permittedSections.find((id) => !completedSteps.includes(id));
  const meAllowedDivisions: CentralDivisionCode[] =
    me?.allowedDivisions || resolveUserAllowedDivisions(me?.user);
  const editable =
    periodReady &&
    activeSpace !== 'DCA' &&
    !!selectedService &&
    me?.user.role === 'CHEF_SERVICE' &&
    meAllowedDivisions.includes(activeDivision) &&
    (!current || ['BROUILLON', 'REVOQUE', 'CORRIGE'].includes(current.status));
  const selectedAdminService = org.services.find((s: Any) => s.id === service);
  const enabledForDivision = (
    id: string,
    div: CentralDivisionCode = activeDivision,
  ): boolean => {
    if (!selectedAdminService) return false;
    const divRights = serviceRightsForDivision(selectedAdminService, div);
    const list: readonly string[] =
      div === 'DPPA'
        ? effectiveDppaRubrics(divRights, selectedAdminService.kind)
        : effectiveRubrics(divRights, selectedAdminService.kind);
    return list.includes(id);
  };
  useEffect(() => {
    if (!periodReady || activeSpace === 'DCA') return;
    const finalized =
      current?.status === 'VALIDE' || current?.status === 'SOUMIS';
    const history = Array.isArray(current?.data?.__completed)
      ? current.data.__completed.map(String)
      : [];
    const completed = finalized
      ? permittedSections
      : isDppa
        ? normalizeDppaCompletedList(permittedSections, history)
        : permittedSections.filter((id) => history.includes(id));
    const initialNext = (
      isDppa ? dppaEditableRubrics(permittedSections) : permittedSections
    ).find((id) => !completed.includes(id));
    setValues(current?.data || {});
    setRubric((prev) =>
      permittedSections.includes(prev) &&
      (!editable ||
        completed.some((id) => id === prev) ||
        prev === initialNext ||
        (isDppa && prev === 'DPPA.IX'))
        ? prev
        : editable
          ? (initialNext ?? permittedSections[0] ?? '')
          : (permittedSections[0] ?? ''),
    );
  }, [
    current?.id,
    current?.status,
    current?.updatedAt,
    service,
    year,
    month,
    activeDivision,
    activeSpace,
    periodReady,
    permittedSections.join(','),
  ]);
  const cards: Any = {
    BROUILLON: 0,
    SOUMIS: 0,
    REVOQUE: 0,
    CORRIGE: 0,
    VALIDE: 0,
    'NON INTRODUIT': 0,
  };
  for (const item of dashboardServices)
    cards[reportByService.get(item.id)?.status || 'NON INTRODUIT']++;
  function sanitizePayloadForDivision(rawData: Any) {
    return isDppa ? stripDppaCalculatedKeys(rawData) : rawData;
  }
  async function completeRubric() {
    if (!editable) return;
    if (isDppa && rubric === 'DPPA.IX') {
      if (nextSection) setRubric(nextSection);
      return;
    }
    const rawCompleted = [...new Set([...completedSteps, rubric])];
    const nextCompleted = isDppa
      ? normalizeDppaCompletedList(permittedSections, rawCompleted)
      : rawCompleted;
    if (isDppa) {
      const violations = evaluateDppaBusinessRules(values, {
        expected: permittedSections,
        checkCrossVtoVI: nextCompleted.includes('DPPA.VI'),
      });
      if (violations.length > 0) {
        tell(violations[0].message);
        if (violations[0].rubric !== rubric) {
          setRubric(violations[0].rubric);
        }
        return;
      }
    } else {
      const dpaViolations = evaluateDpaBusinessRules(values, {
        expected: permittedSections,
      });
      if (dpaViolations.length > 0) {
        tell(dpaViolations[0].message);
        if (dpaViolations[0].rubric !== rubric) {
          setRubric(dpaViolations[0].rubric);
        }
        return;
      }
    }
    const next = {
      ...values,
      __completed: nextCompleted,
    };
    setBusy(true);
    try {
      await api('report', {
        divisionCode: activeDivision,
        serviceId: service,
        year,
        month,
        version: current?.updatedAt,
        data: sanitizePayloadForDivision(next),
      });
      const n = (
        isDppa ? dppaEditableRubrics(permittedSections) : permittedSections
      ).find((id) => !next.__completed.includes(id));
      await reload();
      if (n) setRubric(n);
      tell(
        n
          ? 'Rubrique enregistrée. Étape suivante déverrouillée.'
          : 'Toutes les rubriques sont complétées. Rapport prêt à soumettre.',
      );
    } catch (e: any) {
      tell(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (isDppa) {
      const violations = evaluateDppaBusinessRules(values, {
        expected: permittedSections,
        checkCrossVtoVI: completedSteps.includes('DPPA.VI'),
      });
      if (violations.length > 0) {
        tell(violations[0].message);
        if (violations[0].rubric !== rubric) {
          setRubric(violations[0].rubric);
        }
        return null;
      }
    } else {
      const dpaViolations = evaluateDpaBusinessRules(values, {
        expected: permittedSections,
      });
      if (dpaViolations.length > 0) {
        tell(dpaViolations[0].message);
        if (dpaViolations[0].rubric !== rubric) {
          setRubric(dpaViolations[0].rubric);
        }
        return null;
      }
    }
    setBusy(true);
    try {
      const x = await api('report', {
        divisionCode: activeDivision,
        serviceId: service,
        year,
        month,
        version: current?.updatedAt,
        data: sanitizePayloadForDivision({
          ...values,
          __completed: completedSteps,
        }),
      });
      await reload();
      tell('Brouillon enregistré');
      return x;
    } catch (e: any) {
      tell(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  function requestWorkflowAction(id: string, act: WorkflowActionType) {
    if (act === 'soumettre' && nextSection) {
      tell('Complétez d’abord la rubrique ' + nextSection);
      return;
    }
    if (act === 'soumettre' && isDppa) {
      const violations = evaluateDppaBusinessRules(values, {
        expected: permittedSections,
        checkCrossVtoVI: true,
      });
      if (violations.length > 0) {
        tell(violations[0].message);
        setRubric(violations[0].rubric);
        return;
      }
    }
    if (act === 'soumettre' && !isDppa) {
      const dpaViolations = evaluateDpaBusinessRules(values, {
        expected: permittedSections,
      });
      if (dpaViolations.length > 0) {
        tell(dpaViolations[0].message);
        setRubric(dpaViolations[0].rubric);
        return;
      }
    }
    const targetReport = reports.find((r) => r.id === id);
    const targetServiceId = targetReport?.serviceId || service;
    const targetService = org.services.find((s: Any) => s.id === targetServiceId);
    const monthLabel = months[Math.max(0, month - 1)] || `Mois ${month}`;
    setPendingWorkflow({
      id,
      act,
      divisionCode: (targetReport?.divisionCode as CentralDivisionCode) || activeDivision,
      serviceName: targetService?.name || 'Service vétérinaire',
      periodLabel: `${monthLabel} ${year}`,
      rubricCount:
        act === 'soumettre'
          ? isDppa
            ? dppaEditableRubrics(permittedSections).length
            : permittedSections.length
          : undefined,
    });
  }
  async function executeWorkflowAction(reason: string) {
    if (!pendingWorkflow) return;
    const {
      id: initialId,
      act,
      serviceName,
      periodLabel,
      divisionCode: pendingDiv,
    } = pendingWorkflow;
    setBusy(true);
    try {
      let reportId = initialId;
      if (act === 'soumettre') {
        if (nextSection) {
          tell('Complétez d’abord la rubrique ' + nextSection);
          setPendingWorkflow(null);
          return;
        }
        const saved = await api('report', {
          divisionCode: activeDivision,
          serviceId: service,
          year,
          month,
          version: current?.updatedAt,
          data: sanitizePayloadForDivision({
            ...values,
            __completed: completedSteps,
          }),
        });
        if (!saved?.id) return;
        reportId = saved.id;
      }
      await api('workflow', { id: reportId, action: act, reason });
      await reload();
      setPendingWorkflow(null);
      if (act === 'soumettre' || act === 'valider') {
        setValidationSuccess({
          act,
          reportId,
          serviceName,
          periodLabel,
          divisionCode: pendingDiv || activeDivision,
        });
      } else {
        tell('Rapport révoqué et renvoyé pour correction.');
      }
    } catch (e: any) {
      tell(e.message);
    } finally {
      setBusy(false);
    }
  }
  function handleReturnHomeAfterValidation() {
    setValidationSuccess(null);
    setShowOutline(false);
    setUnvalidatedOnly(false);
    if (permittedSections.length > 0) {
      setRubric(permittedSections[0]);
    }
    setTab(
      me?.user?.role === 'ADMIN_NATIONAL'
        ? 'admin'
        : activeSpace === 'DCA'
          ? 'dca'
          : 'dashboard',
    );
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
  const handleSelectSpace = (space: WorkspaceSpace) => {
    setActiveSpace(space);
    setStatusFilter('TOUS');
    setValidationStatusFilter('TOUS');
    setUnvalidatedOnly(false);
    setShowOutline(false);
    if (space === 'DCA') {
      setTab('dca');
      return;
    }
    if (tab === 'dca' || tab === 'admin' || tab === 'manuel') {
      setTab('dashboard');
    }
  };
  const handleOpenDivisionFromDca = (
    division: CentralDivisionCode,
    targetServiceId?: string,
  ) => {
    setActiveSpace(division);
    setStatusFilter('TOUS');
    setValidationStatusFilter('TOUS');
    setUnvalidatedOnly(false);
    if (targetServiceId) {
      setService(targetServiceId);
      setTab('saisie');
    } else {
      setTab('dashboard');
    }
  };
  const download = (id: string, type: 'xlsx' | 'pdf') =>
    window.open(
      '/api/export?id=' + encodeURIComponent(id) + '&type=' + type,
      '_blank',
    );
  if (!me)
    return (
      <LoginScreen brand={<BrandHeader />} submit={api} onLogin={reload} />
    );
  const names: Any = {
    dashboard: `Tableau de bord ${activeDivision}`,
    saisie: `Saisie mensuelle ${activeDivision}`,
    rapports: `Rapports et validation ${activeDivision}`,
    reporting: `Reporting officiel ${activeDivision}`,
    dca: 'Pilotage transversal DCA',
    admin: 'Administration',
    manuel: 'Manuel d’utilisation',
  };
  const canAccessDca = Boolean(
    me.canAccessDca ?? canViewDcaWorkspace(me.user),
  );
  const nav: [Tab, React.ReactNode][] =
    activeSpace === 'DCA'
      ? [
          ['dca', <Landmark size={18} />],
          ...(me.user.role === 'ADMIN_NATIONAL'
            ? ([['admin', <Settings size={18} />]] as [Tab, React.ReactNode][])
            : []),
          ['manuel', <BookOpen size={18} />],
        ]
      : [
          ['dashboard', <LayoutDashboard size={18} />],
          ['saisie', <ClipboardList size={18} />],
          ['rapports', <ShieldCheck size={18} />],
          ['reporting', <BarChart3 size={18} />],
          ...(me.user.role === 'ADMIN_NATIONAL'
            ? ([['admin', <Settings size={18} />]] as [Tab, React.ReactNode][])
            : []),
          ['manuel', <BookOpen size={18} />],
        ];
  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-navy text-white md:w-64 md:min-h-screen p-4 shrink-0">
        <BrandHeader />
        <p className="text-sm text-slate-300 mt-4 mb-5">
          <strong className="text-white font-semibold">e-Reporting</strong>
          <br />
          {activeSpace === 'DCA'
            ? 'Pilotage transversal DCA · ONSSA'
            : `Espace ${activeDivision} · ONSSA`}
        </p>
        {(canAccessDca || meAllowedDivisions.length > 1) && (
          <div
            className="mb-5 rounded-xl border border-white/15 bg-white/5 p-2 space-y-1"
            role="group"
            aria-label="Changer d’espace métier"
          >
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
              Espaces DCA
            </div>
            {canAccessDca && (
              <button
                type="button"
                onClick={() => handleSelectSpace('DCA')}
                className={
                  'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-left transition-colors ' +
                  (activeSpace === 'DCA'
                    ? 'bg-white text-navy shadow-sm'
                    : 'text-slate-200 hover:bg-white/10')
                }
              >
                <span>DCA · Pilotage</span>
                <span className="text-[10px] opacity-80">Global</span>
              </button>
            )}
            {meAllowedDivisions.includes('DPA') && (
              <button
                type="button"
                onClick={() => handleSelectSpace('DPA')}
                className={
                  'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-left transition-colors ' +
                  (activeSpace === 'DPA'
                    ? 'bg-teal text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10')
                }
              >
                <span>DPA · Produits Animaux</span>
              </button>
            )}
            {meAllowedDivisions.includes('DPPA') && (
              <button
                type="button"
                onClick={() => handleSelectSpace('DPPA')}
                className={
                  'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-left transition-colors ' +
                  (activeSpace === 'DPPA'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10')
                }
              >
                <span>DPPA · Pêche &amp; Aqua.</span>
              </button>
            )}
          </div>
        )}
        <nav className="flex md:block overflow-x-auto gap-2">
          {nav.map(([key, icon]) => (
            <button
              key={key}
              onClick={() => {
                setUnvalidatedOnly(false);
                setTab(key);
              }}
              className={
                'flex items-center justify-between gap-2 px-3 py-3 rounded-lg text-sm w-full whitespace-nowrap text-left ' +
                (tab === key ? 'bg-white/20' : 'hover:bg-white/10')
              }
            >
              <span className="flex items-center gap-2">
                {icon}
                {names[key]}
              </span>
              {key === 'admin' && resetRequests.length > 0 && (
                <span
                  aria-label={`${resetRequests.length} demande${resetRequests.length === 1 ? '' : 's'} de réinitialisation en attente`}
                  className="rounded-full bg-amber-400 text-navy text-xs font-bold px-2 py-0.5 tabular-nums"
                >
                  {resetRequests.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-8 border-t border-white/20 pt-5 text-sm text-slate-200">
          <p className="font-semibold text-amber-300">
            {me.user.firstName} {me.user.name}
          </p>
          <p>{ROLE_LABELS[me.user.role as string] ?? me.user.role}</p>
          {me.user.role === 'DIRECTEUR_DCSP' && (
            <p className="mt-1.5 text-xs text-slate-300 leading-snug">
              {org.services.find((s: Any) => s.id === me.user.serviceId)?.name}
              {(() => {
                const parentRegion = org.regions.find(
                  (r: Any) => r.id === me.user.regionId,
                )?.name;
                return parentRegion ? (
                  <span className="block text-slate-400 mt-0.5">
                    Rattaché au Directeur régional · {parentRegion}
                  </span>
                ) : null;
              })()}
            </p>
          )}
        </div>
        <PasswordChange
          submit={api}
          mandatory={Boolean(me.user?.mustChangePassword)}
          onSaved={async () => {
            tell('Votre mot de passe a été modifié.');
            await reload();
          }}
        />
        <button
          className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/10 hover:bg-white/25 px-3 py-2.5 text-sm font-semibold"
          onClick={async () => {
            try {
              await api('logout', {});
              setMe(null);
              setOrg({ services: [], regions: [], divisions: [], users: [] });
              setReports([]);
              setResetRequests([]);
              setService('');
              setLoadedPeriod('');
              setEditingUserId('');
              setResettingUserId('');
              setEditingService('');
              setAdminSection('organisation');
              setPendingWorkflow(null);
              setValidationSuccess(null);
              setRegionFilter('');
              setSaisieRegionFilter('');
              setValidationRegionFilter('');
            } catch (error) {
              tell(
                error instanceof Error
                  ? error.message
                  : 'Déconnexion impossible.',
              );
            }
          }}
        >
          <LogOut size={14} />
          Déconnexion
        </button>
      </aside>
      <main className="p-4 md:p-7 flex-1 min-w-0 space-y-5">
        {me.user?.pendingEmail && (
          <form
            className="panel border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              const code = String(
                new FormData(event.currentTarget).get('code') ?? '',
              ).trim();
              if (!code) return;
              setBusy(true);
              try {
                await api('email/confirm', { code });
                await reload();
                tell('Nouvelle adresse e-mail confirmée.');
              } catch (e: any) {
                tell(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="text-sm text-amber-950">
              <strong>Confirmation d’e-mail en attente :</strong> saisissez le
              code reçu sur <strong>{me.user.pendingEmail}</strong>.
            </div>
            <div className="flex items-center gap-2">
              <input
                name="code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="Code à 6 chiffres"
                className="w-40"
              />
              <button type="submit" className="btn" disabled={busy}>
                Confirmer
              </button>
            </div>
          </form>
        )}
        <header className="flex flex-wrap gap-4 justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">{names[tab]}</h1>
            <p className="text-sm text-slate-500">
              {activeSpace === 'DCA'
                ? DCA_SPACE_META.fullName
                : `ONSSA · ${DIVISIONS[activeDivision].fullName}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <DivisionHub
              activeSpace={activeSpace}
              allowedDivisions={meAllowedDivisions}
              canAccessDca={canAccessDca}
              onSelectSpace={handleSelectSpace}
              compact
            />
            {(periodReady || isAdminUser) && (
              <ReportNotifications
                statusesToReview={
                  activeSpace === 'DCA'
                    ? []
                    : unvalidatedReports.map((report) => String(report.status))
                }
                month={month}
                year={year}
                isAdmin={isAdminUser}
                resetRequests={resetRequests}
                onOpenResetRequests={openResetRequests}
                onOpen={() => {
                  if (activeSpace === 'DCA') {
                    const fallbackDiv = meAllowedDivisions[0] || 'DPA';
                    setActiveSpace(fallbackDiv);
                  }
                  setUnvalidatedOnly(true);
                  setTab('rapports');
                }}
              />
            )}
          </div>
        </header>
        {tab !== 'reporting' &&
          tab !== 'dca' &&
          tab !== 'admin' &&
          tab !== 'manuel' && (
            <PeriodRibbon
              month={month}
              year={year}
              disabled={busy}
              onChange={(nextMonth, nextYear) => {
                setMonth(nextMonth);
                setYear(nextYear);
              }}
            />
          )}
        {message && (
          <div
            role="status"
            className="p-3 rounded-lg bg-amber-100 text-amber-900"
          >
            {message}
          </div>
        )}
        {tab === 'dashboard' && periodReady && (
          <>
            <div className="vetra-scope-bar vetra-dashboard-scope">
              <label className="vetra-scope-field">
                <span className="vetra-scope-icon is-service" aria-hidden="true">
                  <Building2 size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Type de service</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Type de service"
                      className="vetra-scope-select"
                      value={serviceKind}
                      onChange={(e) => setServiceKind(e.target.value)}
                    >
                      <option value="">Tous les types de service</option>
                      <option value="PROVINCIAL">Provinciaux</option>
                      <option value="FRONTALIER">Frontaliers</option>
                    </select>
                    <ChevronDown size={15} className="vetra-scope-chevron" aria-hidden="true" />
                  </span>
                </span>
              </label>

              <span className="vetra-scope-divider" aria-hidden="true" />

              <label className="vetra-scope-field">
                <span className="vetra-scope-icon is-region" aria-hidden="true">
                  <MapPin size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Direction régionale</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Région"
                      className="vetra-scope-select"
                      value={regionFilter}
                      onChange={(e) => setRegionFilter(e.target.value)}
                    >
                      <option value="">Toutes les régions</option>
                      {org.regions
                        .filter((r: Any) =>
                          org.services.some((s: Any) => s.division.regionId === r.id),
                        )
                        .map((r: Any) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                    <ChevronDown size={15} className="vetra-scope-chevron" aria-hidden="true" />
                  </span>
                </span>
              </label>

              {(serviceKind || regionFilter) && (
                <>
                  <span className="vetra-scope-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className="vetra-scope-reset"
                    onClick={() => {
                      setServiceKind('');
                      setRegionFilter('');
                    }}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                </>
              )}
            </div>
            <div className="vetra-dashboard-kpis vetra-kpis">
              {[
                {
                  label: 'Services attendus',
                  count: dashboardServices.length,
                  key: 'TOUS',
                  tone: 'blue',
                  Icon: Building2,
                },
                {
                  label: 'Rapports saisis',
                  count: dashboardServices.length - cards['NON INTRODUIT'],
                  key: 'SAISIS',
                  tone: 'blue',
                  Icon: ClipboardList,
                },
                {
                  label: 'Non introduits',
                  count: cards['NON INTRODUIT'],
                  key: 'NON INTRODUIT',
                  tone: 'rose',
                  Icon: CircleDashed,
                },
                {
                  label: 'Brouillons',
                  count: cards.BROUILLON,
                  key: 'BROUILLON',
                  tone: 'violet',
                  Icon: Pencil,
                },
                {
                  label: 'Soumis',
                  count: cards.SOUMIS,
                  key: 'SOUMIS',
                  tone: 'amber',
                  Icon: Send,
                },
                {
                  label: 'Validés',
                  count: cards.VALIDE,
                  key: 'VALIDE',
                  tone: 'green',
                  Icon: BadgeCheck,
                },
                {
                  label: 'Révoqués',
                  count: cards.REVOQUE,
                  key: 'REVOQUE',
                  tone: 'rose',
                  Icon: RotateCcw,
                },
                {
                  label: 'Taux de validation',
                  count: dashboardServices.length
                    ? Math.round(
                        (cards.VALIDE / dashboardServices.length) * 100,
                      ) + ' %'
                    : '—',
                  key: 'VALIDE',
                  tone: 'green',
                  Icon: CirclePercent,
                },
              ].map(({ label, count, key, tone, Icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className={`vetra-kpi vetra-kpi-${tone}`}
                >
                  <span className="vetra-kpi-icon">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="block text-2xl tabular-nums">
                      {count}
                    </strong>
                    <span className="text-xs font-semibold">{label}</span>
                  </span>
                </button>
              ))}
            </div>
            <RegionalMap
              division={activeDivision}
              regions={org.regions}
              services={org.services.filter(
                (item: Any) => !serviceKind || item.kind === serviceKind,
              )}
              recorded={new Set(reportByService.keys())}
              year={year}
              month={month}
              identity={me.user.id}
              selected={regionFilter}
              userRole={me.user.role}
              reportByService={reportByService}
              onOpenService={(serviceId) => {
                setService(serviceId);
                setTab('saisie');
              }}
              onSelect={(id) => {
                setRegionFilter(id);
                setStatusFilter('TOUS');
              }}
            />
            <div className="panel">
              <h2 className="font-bold text-lg mb-3">
                Services concernés — {statusFilter}
              </h2>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Région</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboardServices
                      .filter(
                        (s: Any) =>
                          statusFilter === 'TOUS' ||
                          (statusFilter === 'SAISIS'
                            ? reportByService.has(s.id)
                            : (reportByService.get(s.id)?.status ||
                                'NON INTRODUIT') === statusFilter),
                      )
                      .map((s: Any) => {
                        const rowReport = reportByService.get(s.id);
                        return (
                          <tr key={s.id}>
                            <td>{s.name}</td>
                            <td>
                              {
                                org.regions.find(
                                  (r: Any) => r.id === s.division.regionId,
                                )?.name
                              }
                            </td>
                            <td>
                              <span
                                className={
                                  'badge ' + (rowReport?.status || '')
                                }
                              >
                                {formatReportStatus(
                                  rowReport?.status,
                                  rowReport?.revokedByRole,
                                )}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        {!periodReady &&
          tab !== 'admin' &&
          tab !== 'reporting' &&
          tab !== 'dca' &&
          tab !== 'manuel' && (
            <p role="status">Chargement de la période…</p>
          )}
        {tab === 'dca' && canAccessDca && (
          <DcaDashboard
            regions={org.regions}
            services={org.services}
            initialYear={year}
            initialMonth={month}
            onOpenDivisionSpace={handleOpenDivisionFromDca}
          />
        )}
        {tab === 'saisie' && periodReady && (
          <div className="panel space-y-4">
            <div
              className="vetra-scope-bar"
              role="region"
              aria-label="Sélection de la direction régionale et du service"
            >
              {centralScope && (
                <>
                  <label className="vetra-scope-field">
                    <span className="vetra-scope-icon is-region" aria-hidden="true">
                      <MapPin size={16} />
                    </span>
                    <span className="vetra-scope-body">
                      <span className="vetra-scope-label">
                        Direction régionale
                      </span>
                      <span className="vetra-scope-select-wrap">
                        <select
                          aria-label="Filtrer la saisie par direction régionale"
                          className="vetra-scope-select"
                          disabled={busy}
                          value={saisieRegionFilter}
                          onChange={(e) => setSaisieRegionFilter(e.target.value)}
                        >
                          <option value="">
                            Toutes les directions régionales
                          </option>
                          {org.regions.map((r: Any) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={15}
                          className="vetra-scope-chevron"
                          aria-hidden="true"
                        />
                      </span>
                    </span>
                  </label>
                  <span className="vetra-scope-divider" aria-hidden="true" />
                </>
              )}
              <label className="vetra-scope-field is-service">
                <span className="vetra-scope-icon is-service" aria-hidden="true">
                  <Building2 size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">
                    Service vétérinaire
                  </span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Service"
                      className="vetra-scope-select"
                      disabled={busy}
                      value={service}
                      onChange={(e) => setService(e.target.value)}
                    >
                      {saisieServices.map((s: Any) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ·{' '}
                          {s.kind === 'FRONTALIER'
                            ? 'Frontalier'
                            : 'Provincial'}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={15}
                      className="vetra-scope-chevron"
                      aria-hidden="true"
                    />
                  </span>
                </span>
              </label>
              <span className="vetra-scope-divider" aria-hidden="true" />
              <div className="vetra-scope-status-wrap">
                <span className="vetra-scope-label">Statut du rapport</span>
                <span
                  className={
                    'vetra-scope-status ' +
                    (current?.status || 'NON_INTRODUIT')
                  }
                >
                  {current?.status === 'VALIDE' ? (
                    <BadgeCheck size={14} aria-hidden="true" />
                  ) : current?.status === 'SOUMIS' ? (
                    <Clock3 size={14} aria-hidden="true" />
                  ) : current?.status === 'REVOQUE' ? (
                    <RotateCcw size={14} aria-hidden="true" />
                  ) : current?.status === 'BROUILLON' ||
                    current?.status === 'CORRIGE' ? (
                    <Pencil size={14} aria-hidden="true" />
                  ) : (
                    <CircleDashed size={14} aria-hidden="true" />
                  )}
                  <span>
                    {formatReportStatus(current?.status, current?.revokedByRole)}
                  </span>
                </span>
              </div>
            </div>
            {current?.reason && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 flex items-center gap-2"
              >
                <RotateCcw size={15} className="shrink-0" aria-hidden="true" />
                <span>
                  <strong>
                    Motif de révocation
                    {current.revokedByRole
                      ? ` ${revocationOriginLabel(current.revokedByRole)}`
                      : ''}{' '}
                    :
                  </strong>{' '}
                  {current.reason}
                </span>
              </div>
            )}
            {saisieServices.length > 0 && !permittedSections.length && (
              <p>Aucune rubrique habilitée pour ce service.</p>
            )}
            {!saisieServices.length && (
              <p className="text-amber-700">
                Aucun service créé ou autorisé. L'administrateur doit configurer
                les services et habilitations.
              </p>
            )}
            {permittedSections.length > 0 && (() => {
              const completedCount = completedSteps.filter((id) =>
                permittedSections.some((rid) => rid === id),
              ).length;
              const progressPct = Math.round(
                (completedCount / permittedSections.length) * 100,
              );
              const isRubricUnlocked = (id: string) =>
                !editable ||
                completedSteps.includes(id) ||
                id === nextSection ||
                !nextSection ||
                (isDppa && id === 'DPPA.IX');
              const unlockedRubrics = permittedSections.filter(isRubricUnlocked);
              const currentUnlockedIdx = unlockedRubrics.findIndex(
                (id) => id === rubric,
              );
              const prevRubric =
                currentUnlockedIdx > 0
                  ? unlockedRubrics[currentUnlockedIdx - 1]
                  : null;
              const nextUnlockedRubric =
                currentUnlockedIdx >= 0 &&
                currentUnlockedIdx < unlockedRubrics.length - 1
                  ? unlockedRubrics[currentUnlockedIdx + 1]
                  : null;
              const activeRubricTitle =
                activeCanevas.rubrics.find((x: any) => x[0] === rubric)?.[3] || '';
              const activeSection = sectionGroup(rubric);
              const activeParent = isDppa
                ? {
                    ...dppaRubricParentTitles(rubric),
                    sectionCode: rubric,
                    subsectionCode: undefined,
                    subsectionTitle: undefined,
                  }
                : rubricParentTitles(rubric);
              const activeSectionRubrics = permittedSections.filter(
                (id) => sectionGroup(id) === activeSection,
              );
              const hasSubsections =
                !isDppa &&
                activeSectionRubrics.some((id) => id.split('.').length >= 3);
              const rubricSubgroups: {
                key: string;
                shortLabel: string;
                fullTitle: string;
                items: typeof activeSectionRubrics;
              }[] = [];
              if (hasSubsections) {
                for (const id of activeSectionRubrics) {
                  const parts = id.split('.');
                  const subKey =
                    parts.length >= 2 ? `${parts[0]}.${parts[1]}` : id;
                  let grp = rubricSubgroups.find((g) => g.key === subKey);
                  if (!grp) {
                    grp = {
                      key: subKey,
                      shortLabel: SUBSECTION_SHORT_LABELS[subKey] || subKey,
                      fullTitle: SUBSECTION_TITLES[subKey] || subKey,
                      items: [],
                    };
                    rubricSubgroups.push(grp);
                  }
                  grp.items.push(id);
                }
              }
              const activeSubKey = (() => {
                const parts = rubric.split('.');
                return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : rubric;
              })();
              const visibleStepRubrics = hasSubsections
                ? rubricSubgroups.find((g) => g.key === activeSubKey)?.items ||
                  activeSectionRubrics
                : activeSectionRubrics;

              return (
                <>
                  <div className="vetra-saisie-nav">
                    <div className="vetra-saisie-progress-head">
                      <div className="vetra-saisie-progress-info">
                        <span className="vetra-saisie-progress-title">
                          {current?.status === 'VALIDE'
                            ? 'Rapport validé'
                            : current?.status === 'SOUMIS'
                              ? 'Rapport soumis'
                              : 'Progression'}
                        </span>
                        <span
                          className="vetra-saisie-progress-sep"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="vetra-saisie-progress-count tabular-nums">
                          <strong>{completedCount}</strong> /{' '}
                          {permittedSections.length} rubriques
                        </span>
                        <span className="vetra-saisie-progress-pct tabular-nums">
                          {progressPct}%
                        </span>
                      </div>
                      <div className="vetra-saisie-mode">
                        {editable ? (
                          <span className="inline-flex items-center gap-1.5 text-teal-800 font-semibold">
                            <Pencil size={12} aria-hidden="true" />
                            <span>Saisie active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <Lock size={12} aria-hidden="true" />
                            <span>Lecture seule</span>
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          className={[
                            'vetra-outline-toggle',
                            showOutline ? 'is-open' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          aria-expanded={showOutline}
                          onClick={() => setShowOutline((v) => !v)}
                        >
                          <List size={14} aria-hidden="true" />
                          <span>Sommaire</span>
                        </button>
                      </div>
                    </div>

                    <div
                      className="vetra-saisie-progress-track"
                      role="progressbar"
                      aria-valuenow={progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Avancement des rubriques du rapport"
                    >
                      <span
                        className="vetra-saisie-progress-fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div
                      className="vetra-section-rail"
                      role="tablist"
                      aria-label="Sections du rapport"
                    >
                      {visibleSections.map((sec) => {
                        const items = permittedSections.filter(
                          (id) => sectionGroup(id) === sec,
                        );
                        const doneInSec = items.filter((id) =>
                          completedSteps.includes(id),
                        ).length;
                        const allDone =
                          items.length > 0 && doneInSec === items.length;
                        const unlocked =
                          items.length > 0 &&
                          (!editable ||
                            !nextSection ||
                            items.some(
                              (id) =>
                                completedSteps.includes(id) ||
                                id === nextSection ||
                                (isDppa && id === 'DPPA.IX'),
                            ));
                        const isActive = activeSection === sec;
                        const sectionShortName = isDppa
                          ? DPPA_RUBRIC_SHORT_LABELS[
                              items[0] as keyof typeof DPPA_RUBRIC_SHORT_LABELS
                            ] || items[0]
                          : SECTION_SHORT_LABELS[sec] || `Section ${sec}`;
                        const sectionFullTitle = isDppa
                          ? DPPA_SECTION_TITLES[sec] || items[0]
                          : SECTION_TITLES[sec] || `Section ${sec}`;

                        return (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            key={sec}
                            disabled={!unlocked}
                            title={sectionFullTitle}
                            onClick={() =>
                              setRubric(
                                items.find(
                                  (id) => !completedSteps.includes(id),
                                ) || items[0],
                              )
                            }
                            className={[
                              'vetra-section-tab',
                              isActive ? 'is-active' : '',
                              allDone ? 'is-done' : '',
                              !unlocked ? 'is-locked' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            <span className="vetra-section-roman">{sec}</span>
                            <span className="vetra-section-name">
                              {sectionShortName}
                            </span>
                            <span className="vetra-section-state">
                              {!unlocked ? (
                                <Lock size={12} aria-hidden="true" />
                              ) : allDone ? (
                                <CheckCircle2 size={13} aria-hidden="true" />
                              ) : (
                                <span className="tabular-nums">
                                  {doneInSec}/{items.length}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {(hasSubsections && rubricSubgroups.length > 1) ||
                    visibleStepRubrics.length > 1 ? (
                      <div
                        className="vetra-scope-bar"
                        role="group"
                        aria-label="Sélection de la sous-section et de la rubrique"
                      >
                        {hasSubsections && rubricSubgroups.length > 1 && (
                          <>
                            <label className="vetra-scope-field">
                              <span
                                className="vetra-scope-icon is-region"
                                aria-hidden="true"
                              >
                                <ClipboardList size={16} />
                              </span>
                              <span className="vetra-scope-body">
                                <span className="vetra-scope-label">
                                  Sous-section
                                </span>
                                <span className="vetra-scope-select-wrap">
                                  <select
                                    aria-label="Sous-section"
                                    className="vetra-scope-select"
                                    value={activeSubKey}
                                    onChange={(e) => {
                                      const grp = rubricSubgroups.find(
                                        (g) => g.key === e.target.value,
                                      );
                                      if (!grp) return;
                                      setRubric(
                                        grp.items.find(
                                          (id) => !completedSteps.includes(id),
                                        ) || grp.items[0],
                                      );
                                    }}
                                  >
                                    {rubricSubgroups.map((grp) => {
                                      const doneInSub = grp.items.filter((id) =>
                                        completedSteps.includes(id),
                                      ).length;
                                      const allSubDone =
                                        grp.items.length > 0 &&
                                        doneInSub === grp.items.length;
                                      const subUnlocked =
                                        grp.items.length > 0 &&
                                        (!editable ||
                                          !nextSection ||
                                          grp.items.some(
                                            (id) =>
                                              completedSteps.includes(id) ||
                                              id === nextSection,
                                          ));
                                      const statusMark = !subUnlocked
                                        ? ' (verrouillée)'
                                        : allSubDone
                                          ? ` (${doneInSub}/${grp.items.length} ✓)`
                                          : ` (${doneInSub}/${grp.items.length})`;
                                      return (
                                        <option
                                          key={grp.key}
                                          value={grp.key}
                                          disabled={!subUnlocked}
                                        >
                                          {grp.key} · {grp.shortLabel}
                                          {statusMark}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  <ChevronDown
                                    size={15}
                                    className="vetra-scope-chevron"
                                    aria-hidden="true"
                                  />
                                </span>
                              </span>
                            </label>
                            <span
                              className="vetra-scope-divider"
                              aria-hidden="true"
                            />
                          </>
                        )}

                        <label className="vetra-scope-field is-service">
                          <span
                            className="vetra-scope-icon is-service"
                            aria-hidden="true"
                          >
                            <FileText size={16} />
                          </span>
                          <span className="vetra-scope-body">
                            <span className="vetra-scope-label">
                              Rubrique active (
                              {Math.max(
                                1,
                                visibleStepRubrics.findIndex(
                                  (id) => id === rubric,
                                ) + 1,
                              )}
                              /{visibleStepRubrics.length})
                            </span>
                            <span className="vetra-scope-select-wrap">
                              <select
                                aria-label="Rubrique active"
                                className="vetra-scope-select"
                                value={rubric}
                                onChange={(e) =>
                                  setRubric(e.target.value as typeof rubric)
                                }
                              >
                                {visibleStepRubrics.map((id) => {
                                  const isDone = completedSteps.includes(id);
                                  const unlocked = isRubricUnlocked(id);
                                  const label =
                                    activeCanevas.rubrics.find(
                                      (x: any) => x[0] === id,
                                    )?.[3] || '';
                                  const suffix = isDone
                                    ? ' ✓'
                                    : !unlocked
                                      ? ' (verrouillée)'
                                      : '';
                                  return (
                                    <option
                                      key={id}
                                      value={id}
                                      disabled={!unlocked}
                                    >
                                      {id} · {label}
                                      {suffix}
                                    </option>
                                  );
                                })}
                              </select>
                              <ChevronDown
                                size={15}
                                className="vetra-scope-chevron"
                                aria-hidden="true"
                              />
                            </span>
                          </span>
                        </label>
                      </div>
                    ) : null}

                    {showOutline && (
                      <div className="vetra-outline-panel">
                        {visibleSections.map((sec) => {
                          const secItems = permittedSections.filter(
                            (id) => sectionGroup(id) === sec,
                          );
                          const subGroups: {
                            key: string;
                            title?: string;
                            items: typeof secItems;
                          }[] = [];
                          const secHasSub =
                            !isDppa &&
                            secItems.some((id) => id.split('.').length >= 3);
                          for (const id of secItems) {
                            const parts = id.split('.');
                            const key = secHasSub
                              ? `${parts[0]}.${parts[1]}`
                              : sec;
                            let g = subGroups.find((x) => x.key === key);
                            if (!g) {
                              g = {
                                key,
                                title: secHasSub
                                  ? SUBSECTION_TITLES[key]
                                  : undefined,
                                items: [],
                              };
                              subGroups.push(g);
                            }
                            g.items.push(id);
                          }
                          return (
                            <div key={sec} className="vetra-outline-section">
                              <div className="vetra-outline-section-title">
                                {isDppa
                                  ? DPPA_SECTION_TITLES[sec] || `Section ${sec}`
                                  : SECTION_TITLES[sec] || `Section ${sec}`}
                              </div>
                              <div className="space-y-1.5">
                                {subGroups.map((sg) => (
                                  <div key={sg.key}>
                                    {sg.title && (
                                      <div className="vetra-outline-sub-title">
                                        <span>{sg.key}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{sg.title}</span>
                                      </div>
                                    )}
                                    <div className="vetra-outline-links">
                                      {sg.items.map((id) => {
                                        const isDone =
                                          completedSteps.includes(id);
                                        const unlocked = isRubricUnlocked(id);
                                        const isCurrent = rubric === id;
                                        const label =
                                          activeCanevas.rubrics.find(
                                            (x: any) => x[0] === id,
                                          )?.[3] || '';
                                        return (
                                          <button
                                            key={id}
                                            type="button"
                                            disabled={!unlocked}
                                            onClick={() => {
                                              setRubric(id);
                                              setShowOutline(false);
                                            }}
                                            className={[
                                              'vetra-outline-btn',
                                              isCurrent ? 'is-active' : '',
                                              isDone ? 'is-done' : '',
                                              !unlocked ? 'is-locked' : '',
                                            ]
                                              .filter(Boolean)
                                              .join(' ')}
                                          >
                                            <span className="font-bold">
                                              {id}
                                            </span>
                                            <span className="truncate">
                                              {label}
                                            </span>
                                            {isDone ? (
                                              <CheckCircle2
                                                size={12}
                                                className="shrink-0 text-teal-600"
                                                aria-hidden="true"
                                              />
                                            ) : !unlocked ? (
                                              <Lock
                                                size={11}
                                                className="shrink-0 text-slate-400"
                                                aria-hidden="true"
                                              />
                                            ) : null}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {permittedSections.some((id) => id === rubric) && (
                    <>
                      <div className="vetra-active-rubric-bar">
                        <div className="vetra-active-rubric-left">
                          <RubricIcon id={rubric} colored />
                          <div className="min-w-0">
                            {activeParent.sectionTitle &&
                              activeParent.sectionCode !== rubric && (
                                <div className="vetra-active-rubric-parents">
                                  <span>{activeParent.sectionTitle}</span>
                                  {activeParent.subsectionCode &&
                                    activeParent.subsectionTitle && (
                                      <>
                                        <span
                                          className="vetra-active-rubric-sep"
                                          aria-hidden="true"
                                        >
                                          ›
                                        </span>
                                        <span className="vetra-active-rubric-subparent">
                                          {activeParent.subsectionCode} ·{' '}
                                          {activeParent.subsectionTitle}
                                        </span>
                                      </>
                                    )}
                                </div>
                              )}
                            <h2 className="vetra-active-rubric-title">
                              <span className="vetra-active-rubric-code">
                                {rubric}
                              </span>
                              <span
                                className="vetra-active-rubric-dash"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span>{activeRubricTitle}</span>
                            </h2>
                          </div>
                        </div>

                        {unlockedRubrics.length > 1 && (
                          <div className="vetra-rubric-stepper">
                            <button
                              type="button"
                              className="vetra-stepper-btn"
                              disabled={!prevRubric}
                              onClick={() => prevRubric && setRubric(prevRubric)}
                              title={
                                prevRubric
                                  ? `Aller à ${prevRubric}`
                                  : 'Première rubrique'
                              }
                            >
                              <ChevronLeft size={15} aria-hidden="true" />
                              <span>Précédente</span>
                            </button>
                            <button
                              type="button"
                              className="vetra-stepper-btn"
                              disabled={!nextUnlockedRubric}
                              onClick={() =>
                                nextUnlockedRubric &&
                                setRubric(nextUnlockedRubric)
                              }
                              title={
                                nextUnlockedRubric
                                  ? `Aller à ${nextUnlockedRubric}`
                                  : 'Dernière rubrique ouverte'
                              }
                            >
                              <span>Suivante</span>
                              <ChevronRight size={15} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      <fieldset disabled={busy} className="min-w-0">
                        {isDppa ? (
                          <DppaCanevasTable
                            rubric={rubric}
                            values={values}
                            setValues={setValues}
                            editable={editable && rubric !== 'DPPA.IX'}
                            onNavigateRubric={(target) => {
                              if (unlockedRubrics.includes(target)) {
                                setRubric(target);
                              }
                            }}
                          />
                        ) : (
                          <CanevasTable
                            rubric={rubric}
                            values={values}
                            setValues={setValues}
                            editable={editable}
                            onNavigateRubric={(target) => {
                              if (unlockedRubrics.includes(target)) {
                                setRubric(target);
                              }
                            }}
                          />
                        )}
                      </fieldset>
                    </>
                  )}
                </>
              );
            })()}

            {(editable || current) && (
              <div className="vetra-saisie-dock">
                <div className="vetra-saisie-dock-primary">
                  {editable ? (
                    <>
                      <button
                        type="button"
                        disabled={busy || !permittedSections.length}
                        className="vetra-dock-btn is-secondary"
                        onClick={save}
                      >
                        <Save size={16} aria-hidden="true" />
                        <span>Enregistrer le brouillon</span>
                      </button>
                      {nextSection && !(isDppa && rubric === 'DPPA.IX') && (
                        <button
                          type="button"
                          disabled={busy || !rubric || rubric !== nextSection}
                          className="vetra-dock-btn is-primary"
                          onClick={completeRubric}
                        >
                          <span>
                            {completedSteps.length + 1 ===
                            permittedSections.length
                              ? 'Enregistrer la dernière rubrique'
                              : 'Enregistrer et continuer'}
                          </span>
                          <ArrowRight size={16} aria-hidden="true" />
                        </button>
                      )}
                      {nextSection && isDppa && rubric === 'DPPA.IX' && (
                        <button
                          type="button"
                          className="vetra-dock-btn is-primary"
                          onClick={() => setRubric(nextSection)}
                        >
                          <span>Poursuivre vers {nextSection}</span>
                          <ArrowRight size={16} aria-hidden="true" />
                        </button>
                      )}
                      {!!permittedSections.length && !nextSection && (
                        <button
                          type="button"
                          disabled={busy || !current?.id}
                          className="vetra-dock-btn is-submit"
                          onClick={() =>
                            requestWorkflowAction(current?.id || '', 'soumettre')
                          }
                        >
                          <Send size={15} aria-hidden="true" />
                          <span>Soumettre le rapport complet</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      {current?.status === 'VALIDE' ? (
                        <>
                          <BadgeCheck
                            size={16}
                            className="text-emerald-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-emerald-800">
                            Rapport validé
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Consultation et export uniquement</span>
                        </>
                      ) : current?.status === 'SOUMIS' ? (
                        <>
                          <Clock3
                            size={16}
                            className="text-amber-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-amber-800">
                            Rapport soumis
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>En attente de validation</span>
                        </>
                      ) : (
                        <>
                          <Lock
                            size={15}
                            className="text-slate-500 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Mode consultation (lecture seule)</span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {current && (() => {
                  const canExportCurrent =
                    (me.user.role !== 'CHEF_SERVICE' &&
                      me.user.role !== 'DIRECTEUR_DCSP') ||
                    current.status === 'VALIDE';
                  const lockedHint =
                    'Exploitation autorisée uniquement après validation définitive du rapport';
                  return (
                    <div
                      className="vetra-saisie-dock-exports"
                      aria-label="Exporter ou partager ce rapport"
                    >
                      <button
                        type="button"
                        disabled={!canExportCurrent}
                        title={
                          canExportCurrent
                            ? 'Télécharger en Excel (XLSX)'
                            : lockedHint
                        }
                        aria-label="Télécharger en Excel (XLSX)"
                        className="vetra-action-icon vetra-action-excel"
                        onClick={() => download(current.id, 'xlsx')}
                      >
                        <img
                          src="/icons/excel.png"
                          alt=""
                          width={22}
                          height={22}
                          className="vetra-brand-icon"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                      <button
                        type="button"
                        disabled={!canExportCurrent}
                        title={
                          canExportCurrent
                            ? 'Télécharger en PDF (Acrobat Reader)'
                            : lockedHint
                        }
                        aria-label="Télécharger en PDF (Acrobat Reader)"
                        className="vetra-action-icon vetra-action-pdf"
                        onClick={() => download(current.id, 'pdf')}
                      >
                        <img
                          src="/icons/acrobat.png"
                          alt=""
                          width={22}
                          height={22}
                          className="vetra-brand-icon"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                      <ReportEmail
                        key={current.id}
                        endpoint={`/api/export/email?id=${encodeURIComponent(current.id)}`}
                        title={`Rapport ${current.month}/${current.year} · ${selectedService?.name ?? ''}`}
                        disabled={!canExportCurrent}
                      />
                      <ReportShare
                        key={current.id + current.updatedAt}
                        url={`/api/export?id=${encodeURIComponent(current.id)}&type=pdf`}
                        title={`Rapport ${current.month}/${current.year} · ${selectedService?.name ?? ''}`}
                        disabled={!canExportCurrent}
                      />
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
        {tab === 'rapports' && periodReady && (
          <div className="panel">
            <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
              <div>
                <h2 className="font-bold">Rapports et validation</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {months[month - 1]} {year} · services introduits et non introduits
                </p>
              </div>
              {centralScope && (
                <div className="vetra-scope-bar is-compact">
                  <label className="vetra-scope-field">
                    <span className="vetra-scope-icon is-region" aria-hidden="true">
                      <MapPin size={16} />
                    </span>
                    <span className="vetra-scope-body">
                      <span className="vetra-scope-label">Direction régionale</span>
                      <span className="vetra-scope-select-wrap">
                        <select
                          aria-label="Filtrer les rapports par direction régionale"
                          className="vetra-scope-select"
                          value={validationRegionFilter}
                          onChange={(e) => setValidationRegionFilter(e.target.value)}
                        >
                          <option value="">Toutes les directions régionales</option>
                          {org.regions.map((r: Any) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                        <ChevronDown size={15} className="vetra-scope-chevron" aria-hidden="true" />
                      </span>
                    </span>
                  </label>
                </div>
              )}
            </div>
            {centralScope && (
              <div
                className="vetra-region-strip mb-3"
                role="tablist"
                aria-label="Basculer entre les directions régionales"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!validationRegionFilter}
                  className={'vetra-region-tab' + (!validationRegionFilter ? ' is-active' : '')}
                  onClick={() => setValidationRegionFilter('')}
                >
                  Toutes les directions
                </button>
                {org.regions.map((r: Any) => (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={validationRegionFilter === r.id}
                    className={'vetra-region-tab' + (validationRegionFilter === r.id ? ' is-active' : '')}
                    onClick={() => setValidationRegionFilter(r.id)}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            )}
            <div className="vetra-filter-rail mb-4" role="tablist" aria-label="État des rapports">
              {[
                { id: 'TOUS', label: 'Tous', tone: 'navy', Icon: ClipboardList },
                { id: 'SAISIS', label: 'Introduits', tone: 'teal', Icon: FileText },
                { id: 'NON INTRODUIT', label: 'Non introduits', tone: 'rose', Icon: CircleDashed },
                { id: 'SOUMIS', label: 'En validation', tone: 'amber', Icon: Clock3 },
                { id: 'VALIDE', label: 'Validés', tone: 'emerald', Icon: BadgeCheck },
              ].map(({ id, label, tone, Icon }) => {
                const active = validationStatusFilter === id;
                const count = validationCounts[id] ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`vetra-filter-tab tone-${tone}${active ? ' is-active' : ''}`}
                    onClick={() => setValidationStatusFilter(id)}
                  >
                    <span className="vetra-filter-tab-icon" aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <span className="vetra-filter-tab-label">{label}</span>
                    <span className="vetra-filter-count">{count}</span>
                  </button>
                );
              })}
            </div>
            {canConsolidate && (
              <ConsolidatedExportBar
                role={me.user.role}
                division={activeDivision}
                year={year}
                month={month}
                monthLabel={months[month - 1] || ''}
                scopeLabel={consolidatedScopeLabel}
                regionId={centralScope ? validationRegionFilter : ''}
                validatedCount={consolidatedValidatedCount}
                totalServiceCount={validationServices.length}
              />
            )}
            {validationReports.length === 0 && (
              <p className="text-sm text-slate-500 py-3">
                Aucun service pour cette direction ou cet état.
              </p>
            )}
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Direction régionale</th>
                    <th>Service</th>
                    <th>Statut</th>
                    <th>Complétude</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {validationReports.map(({ service: s, report: r }: { service: Any; report: Any }) => {
                    const pct = isDppa
                      ? dppaReportCompletionPercent(
                          r,
                          serviceRightsForDivision(s, 'DPPA'),
                          s.kind,
                        )
                      : reportCompletionPercent(
                          r,
                          serviceRightsForDivision(s, 'DPA'),
                          s.kind,
                        );
                    const pctTone =
                      pct === 100
                        ? 'is-full'
                        : pct >= 60
                          ? 'is-mid'
                          : pct > 0
                            ? 'is-low'
                            : 'is-zero';
                    const canExportRow =
                      (me.user.role !== 'CHEF_SERVICE' &&
                        me.user.role !== 'DIRECTEUR_DCSP') ||
                      r?.status === 'VALIDE';
                    const lockedRowHint =
                      'Exploitation autorisée uniquement après validation définitive du rapport';
                    return (
                    <tr key={s.id}>
                      <td>{org.regions.find((x: Any) => x.id === s.division.regionId)?.name}</td>
                      <td>{s.name}</td>
                      <td>
                        <span className={'badge ' + (r?.status || '')}>
                          {formatReportStatus(r?.status, r?.revokedByRole)}
                        </span>
                      </td>
                      <td>
                        <div className="vetra-completeness-cell" title={`Complétude : ${pct} %`}>
                          <span className="vetra-completeness-track" aria-hidden="true">
                            <span
                              className={`vetra-completeness-fill ${pctTone}`}
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className={`vetra-completeness-pct ${pctTone}`}>
                            {pct} %
                          </span>
                        </div>
                      </td>
                      <td>
                        {r ? <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            title="Consulter le rapport"
                            aria-label="Consulter le rapport"
                            className="vetra-action-icon vetra-action-view"
                            onClick={() => {
                              setService(s.id);
                              setTab('saisie');
                            }}
                          >
                            <Eye size={19} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={!canExportRow}
                            title={
                              canExportRow
                                ? 'Télécharger en Excel (XLSX)'
                                : lockedRowHint
                            }
                            aria-label="Télécharger en Excel (XLSX)"
                            className="vetra-action-icon vetra-action-excel"
                            onClick={() => download(r.id, 'xlsx')}
                          >
                            <img
                              src="/icons/excel.png"
                              alt=""
                              width={22}
                              height={22}
                              className="vetra-brand-icon"
                              referrerPolicy="no-referrer"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={!canExportRow}
                            title={
                              canExportRow
                                ? 'Télécharger en PDF (Acrobat Reader)'
                                : lockedRowHint
                            }
                            aria-label="Télécharger en PDF (Acrobat Reader)"
                            className="vetra-action-icon vetra-action-pdf"
                            onClick={() => download(r.id, 'pdf')}
                          >
                            <img
                              src="/icons/acrobat.png"
                              alt=""
                              width={22}
                              height={22}
                              className="vetra-brand-icon"
                              referrerPolicy="no-referrer"
                            />
                          </button>
                          <ReportEmail
                            endpoint={`/api/export/email?id=${encodeURIComponent(r.id)}`}
                            title={`Rapport ${r.month}/${r.year} · ${s.name}`}
                            disabled={!canExportRow}
                          />
                          <ReportShare
                            url={`/api/export?id=${encodeURIComponent(r.id)}&type=pdf`}
                            title={`Rapport ${r.month}/${r.year} · ${s.name}`}
                            disabled={!canExportRow}
                          />
                          {r &&
                            canDecideDivisionWorkflow({
                              user: me.user,
                              division: activeDivision,
                              action: 'valider',
                              serviceDivisionId: s.divisionId,
                              reportStatus: r.status,
                            }) && (
                              <button
                                type="button"
                                title="Valider définitivement le rapport"
                                aria-label="Valider définitivement le rapport"
                                className="vetra-action-icon vetra-action-validate"
                                onClick={() =>
                                  requestWorkflowAction(r.id, 'valider')
                                }
                              >
                                <BadgeCheck size={19} aria-hidden="true" />
                              </button>
                            )}
                          {r &&
                            canDecideDivisionWorkflow({
                              user: me.user,
                              division: activeDivision,
                              action: 'revoquer',
                              serviceDivisionId: s.divisionId,
                              reportStatus: r.status,
                            }) && (
                              <button
                                type="button"
                                title="Révoquer le rapport"
                                aria-label="Révoquer le rapport"
                                className="vetra-action-icon vetra-action-revoke"
                                onClick={() =>
                                  requestWorkflowAction(r.id, 'revoquer')
                                }
                              >
                                <RotateCcw size={19} aria-hidden="true" />
                              </button>
                            )}
                        </div> : <span className="text-sm text-slate-500">En attente de saisie</span>}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {tab === 'reporting' && (() => {
          const reportingServices = org.services
            .map((item: Any) => ({
              id: item.id,
              name: item.name,
              region: org.regions.find(
                (region: Any) => region.id === item.division.regionId,
              ),
            }))
            .filter((item: Any) => item.region);
          return isDppa ? (
            <DppaReporting
              initialYear={year}
              initialMonth={month}
              services={reportingServices}
            />
          ) : (
            <Reporting
              initialYear={year}
              initialMonth={month}
              services={reportingServices}
            />
          );
        })()}
        {tab === 'manuel' && <UserManual userRole={me.user.role} />}
        {tab === 'admin' && me.user.role === 'ADMIN_NATIONAL' && (
          <div className="space-y-4">
            <nav
              aria-label="Rubriques de l’administration"
              className="panel flex flex-wrap gap-2"
            >
              {[
                { id: 'organisation', label: 'Organisation', Icon: Building2 },
                { id: 'services', label: 'Services', Icon: ClipboardList },
                {
                  id: 'comptes',
                  label: resetRequests.length
                    ? `Comptes utilisateurs (${resetRequests.length})`
                    : 'Comptes utilisateurs',
                  Icon: Users,
                },
                { id: 'droits', label: 'Habilitations', Icon: KeyRound },
                { id: 'messagerie', label: 'Messagerie', Icon: Mail },
              ].map(({ id, label, Icon }) => (
                <button
                  type="button"
                  key={id}
                  aria-current={adminSection === id ? 'page' : undefined}
                  className={`btn inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${adminSection === id ? '' : 'alt'}`}
                  onClick={() => setAdminSection(id)}
                >
                  <Icon size={17} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>

            {resetRequests.length > 0 && adminSection !== 'comptes' && (
              <div
                role="status"
                className="panel border-amber-300 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex items-start gap-2.5">
                  <KeyRound
                    size={18}
                    className="text-amber-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-bold text-sm text-navy">
                      {resetRequests.length} demande
                      {resetRequests.length === 1 ? '' : 's'} de
                      réinitialisation de mot de passe en attente
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {resetRequests
                        .slice(0, 3)
                        .map((r) => `${r.firstName} ${r.name} (${r.email})`)
                        .join(' · ')}
                      {resetRequests.length > 3
                        ? ` · +${resetRequests.length - 3} autre(s)`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn green whitespace-nowrap shrink-0"
                  onClick={() => openResetRequests()}
                >
                  Traiter maintenant
                </button>
              </div>
            )}

            {adminSection === 'organisation' &&
              (() => {
                const provincialServices = org.services.filter(
                  (s: Any) => s.kind === 'PROVINCIAL',
                );
                const dcspServices = org.services.filter(
                  (s: Any) => s.kind === 'FRONTALIER',
                );
                const dcspDirectors = org.users.filter(
                  (u: Any) => u.role === 'DIRECTEUR_DCSP' && u.active,
                );
                return (
                  <div className="space-y-4">
                    <div className="panel">
                      <h2 className="font-bold mb-3">Organisation nationale</h2>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                          {
                            label: 'Directions régionales',
                            value: org.regions.length,
                            hint: 'Couverture nationale',
                          },
                          {
                            label: 'Divisions vétérinaires',
                            value: org.divisions.length,
                            hint: 'Une division par direction régionale',
                          },
                          {
                            label: 'DCSP',
                            value: dcspServices.length,
                            hint: `Contrôle aux frontières · ${dcspDirectors.length} profil(s) Directeur actif(s)`,
                          },
                          {
                            label: 'Services vétérinaires',
                            value: org.services.length,
                            hint: `${provincialServices.length} territoriaux · ${dcspServices.length} frontaliers (DCSP)`,
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="bg-slate-100 rounded-lg p-4"
                          >
                            {item.label}
                            <b className="block text-3xl">{item.value}</b>
                            <span className="text-xs text-slate-600 mt-1 block">
                              {item.hint}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="panel">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <h3 className="font-bold">
                            Directions de Contrôle Sanitaire et Phytosanitaire
                            (DCSP)
                          </h3>
                          <p className="text-xs text-slate-600">
                            Chaque Directeur DCSP dispose du droit de visualiser
                            le reporting de sa Direction et est rattaché
                            hiérarchiquement au Directeur régional.
                          </p>
                        </div>
                      </div>
                      <div className="scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Service vétérinaire frontalier (DCSP)</th>
                              <th>Direction régionale de rattachement</th>
                              <th>Profil Directeur DCSP</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dcspServices.map((dcsp: Any) => {
                              const regionName =
                                org.regions.find(
                                  (r: Any) => r.id === dcsp.division?.regionId,
                                )?.name ?? '—';
                              const director = org.users.find(
                                (u: Any) =>
                                  u.role === 'DIRECTEUR_DCSP' &&
                                  u.serviceId === dcsp.id,
                              );
                              return (
                                <tr key={dcsp.id}>
                                  <td className="font-medium text-navy">
                                    {dcsp.name}
                                  </td>
                                  <td className="text-slate-700">
                                    DR {regionName}
                                  </td>
                                  <td>
                                    {director ? (
                                      <span className="text-xs">
                                        <b className="text-navy block">
                                          {director.firstName} {director.name}
                                        </b>
                                        <span className="text-slate-600">
                                          {director.email}
                                        </span>
                                      </span>
                                    ) : (
                                      <span className="text-xs text-amber-700 font-medium">
                                        Non attribué
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    {director ? (
                                      <button
                                        type="button"
                                        className="btn alt text-xs py-1 px-2.5"
                                        onClick={() => {
                                          setEditingUserId(director.id);
                                          setAdminSection('comptes');
                                        }}
                                      >
                                        Gérer le profil
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn green text-xs py-1 px-2.5"
                                        onClick={() => {
                                          setEditingUserId('');
                                          setAdminRole('DIRECTEUR_DCSP');
                                          setAdminServiceId(dcsp.id);
                                          setAdminSection('comptes');
                                        }}
                                      >
                                        Créer le profil DCSP
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            {adminSection === 'services' && (
              <div className="panel">
                <h2 className="font-bold mb-3">Gestion des services</h2>
                <select
                  aria-label="Service à modifier"
                  value={editingService}
                  onChange={(e) => setEditingService(e.target.value)}
                >
                  <option value="">Nouveau service</option>
                  {org.services.map((item: Any) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <form
                  key={editingService}
                  className="flex flex-wrap gap-2 mt-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const d = Object.fromEntries(new FormData(form));
                    try {
                      await api('admin', {
                        action: editingService ? 'serviceUpdate' : 'service',
                        id: editingService,
                        ...d,
                      });
                      if (!editingService) form.reset();
                      await reload();
                      tell('Service enregistré');
                    } catch (e: any) {
                      tell(e.message);
                    }
                  }}
                >
                  <input
                    required
                    aria-label="Nom du service"
                    name="name"
                    placeholder="Nom du service"
                    defaultValue={
                      org.services.find(
                        (item: Any) => item.id === editingService,
                      )?.name
                    }
                  />
                  <select
                    name="divisionId"
                    aria-label="Division"
                    defaultValue={
                      org.services.find(
                        (item: Any) => item.id === editingService,
                      )?.divisionId
                    }
                  >
                    {org.divisions.map((d: Any) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    name="kind"
                    aria-label="Type de service"
                    defaultValue={
                      org.services.find(
                        (item: Any) => item.id === editingService,
                      )?.kind
                    }
                  >
                    <option value="PROVINCIAL">Provincial</option>
                    <option value="FRONTALIER">Frontalier</option>
                  </select>
                  <button className="btn">
                    {editingService ? 'Enregistrer' : 'Créer'}
                  </button>
                </form>
              </div>
            )}
            {adminSection === 'comptes' && (
              <AdminResetRequests
                requests={resetRequests}
                busy={busy}
                onSelectUser={(userId) => {
                  setEditingUserId('');
                  setResettingUserId(userId);
                  setTimeout(() => {
                    document
                      .getElementById('admin-reset-password-panel')
                      ?.scrollIntoView({ block: 'nearest' });
                  }, 0);
                }}
                onDismiss={async (userId) => {
                  setBusy(true);
                  try {
                    await api('admin', {
                      action: 'dismissResetRequest',
                      id: userId,
                    });
                    await reload();
                    tell('Demande clôturée');
                  } catch (e: any) {
                    tell(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            )}
            {adminSection === 'comptes' && resettingUser && (
              <AdminPasswordReset
                user={resettingUser}
                api={api}
                onResolved={reload}
                onDone={(msg) => {
                  setResettingUserId('');
                  tell(msg);
                }}
                onCancel={() => setResettingUserId('')}
              />
            )}
            {adminSection === 'comptes' && (
              <div className="panel">
                <h2 className="font-bold mb-3">
                  {editingUser ? 'Modifier le compte utilisateur' : 'Créer un utilisateur'}
                </h2>
                <form
                  key={editingUser?.id ?? 'new'}
                  id="admin-user-form"
                  className="grid md:grid-cols-3 gap-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (busy) return;
                    const form = e.currentTarget;
                    const d = Object.fromEntries(new FormData(form));
                    const targetRole = editingUser ? editingUser.role : adminRole;
                    const finalAllowed: CentralDivisionCode[] =
                      targetRole === 'DIRECTION_CENTRALE'
                        ? ['DPA']
                        : targetRole === 'DIRECTION_DPPA'
                          ? ['DPPA']
                          : userAllowedDivisions.length > 0
                            ? userAllowedDivisions
                            : ['DPA', 'DPPA'];
                    const payload: Any = editingUser
                      ? {
                          action: 'userEdit',
                          id: editingUser.id,
                          name: d.name,
                          firstName: d.firstName,
                          email: d.email,
                          phone: d.phone,
                          adminPassword: d.adminPassword,
                          allowedDivisions: finalAllowed,
                          ...(targetRole === 'DIRECTION_DCA'
                            ? {
                                dcaCanValidate: userDcaCanValidate,
                                dcaCanRevoke: userDcaCanRevoke,
                              }
                            : {}),
                        }
                      : {
                          action: 'user',
                          name: d.name,
                          firstName: d.firstName,
                          email: d.email,
                          phone: d.phone,
                          password: d.password,
                          role: d.role,
                          regionId: d.regionId,
                          divisionId: d.divisionId,
                          serviceId: d.serviceId,
                          allowedDivisions: finalAllowed,
                          dcaCanValidate:
                            targetRole === 'DIRECTION_DCA' &&
                            userDcaCanValidate,
                          dcaCanRevoke:
                            targetRole === 'DIRECTION_DCA' && userDcaCanRevoke,
                        };
                    setBusy(true);
                    try {
                      const res = await api('admin', payload);
                      form.reset();
                      setEditingUserId('');
                      setAdminServiceId('');
                      await reload();
                      tell(
                        res?.pendingEmail
                          ? `Modification enregistrée. Un code de confirmation a été envoyé à ${res.pendingEmail}.`
                          : editingUser
                            ? 'Compte mis à jour'
                            : 'Utilisateur créé',
                      );
                    } catch (e: any) {
                      tell(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {(editingUser
                    ? ['name', 'firstName', 'email', 'phone']
                    : ['name', 'firstName', 'email', 'phone', 'password']).map(
                    (k) => (
                      <input
                        key={k}
                        name={k}
                        defaultValue={editingUser?.[k] ?? ''}
                        className={
                          k === 'name' || k === 'firstName' ? 'uppercase' : undefined
                        }
                        required={k !== 'phone'}
                        minLength={k === 'password' ? 12 : undefined}
                        aria-label={
                          {
                            name: 'Nom',
                            firstName: 'Prénom',
                            email: 'E-mail',
                            phone: 'Téléphone',
                            password: 'Mot de passe',
                          }[k]
                        }
                        placeholder={
                          {
                            name: 'Nom',
                            firstName: 'Prénom',
                            email: 'E-mail',
                            phone: 'Téléphone',
                            password: 'Mot de passe',
                          }[k]
                        }
                        type={
                          k === 'password'
                            ? 'password'
                            : k === 'email'
                              ? 'email'
                              : 'text'
                        }
                        onInput={
                          k === 'name' || k === 'firstName'
                            ? (event) => {
                                event.currentTarget.value =
                                  event.currentTarget.value.toLocaleUpperCase('fr-FR');
                              }
                            : undefined
                        }
                      />
                    ),
                  )}
                  {!editingUser && <>
                  <select
                    name="role"
                    aria-label="Profil"
                    value={adminRole}
                    onChange={(e) => {
                      setAdminRole(e.target.value);
                      setAdminServiceId('');
                    }}
                  >
                    {[
                      'ADMIN_NATIONAL',
                      'CHEF_SERVICE',
                      'CHEF_DIVISION',
                      'DIRECTEUR_DCSP',
                      'DIRECTEUR_REGIONAL',
                      'DIRECTION_CENTRALE',
                      'DIRECTION_DPPA',
                      'DIRECTION_DCA',
                    ].map((x) => (
                      <option key={x} value={x}>
                        {x === 'DIRECTEUR_DCSP'
                          ? 'Directeur DCSP (rattaché au Directeur régional)'
                          : ROLE_LABELS[x] ?? x}
                      </option>
                    ))}
                  </select>
                  <select
                    name="regionId"
                    aria-label="Région de rattachement"
                    required={adminRole === 'DIRECTEUR_REGIONAL'}
                    hidden={adminRole !== 'DIRECTEUR_REGIONAL'}
                    disabled={adminRole !== 'DIRECTEUR_REGIONAL'}
                  >
                    <option value="">Région</option>
                    {org.regions.map((x: Any) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  <select
                    name="divisionId"
                    aria-label="Division de rattachement"
                    required={adminRole === 'CHEF_DIVISION'}
                    hidden={adminRole !== 'CHEF_DIVISION'}
                    disabled={adminRole !== 'CHEF_DIVISION'}
                  >
                    <option value="">Division</option>
                    {org.divisions.map((x: Any) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  <select
                    name="serviceId"
                    value={adminServiceId}
                    onChange={(e) => setAdminServiceId(e.target.value)}
                    aria-label={
                      adminRole === 'DIRECTEUR_DCSP'
                        ? 'DCSP de rattachement'
                        : 'Service de rattachement'
                    }
                    required={
                      adminRole === 'CHEF_SERVICE' ||
                      adminRole === 'DIRECTEUR_DCSP'
                    }
                    hidden={
                      adminRole !== 'CHEF_SERVICE' &&
                      adminRole !== 'DIRECTEUR_DCSP'
                    }
                    disabled={
                      adminRole !== 'CHEF_SERVICE' &&
                      adminRole !== 'DIRECTEUR_DCSP'
                    }
                  >
                    <option value="">
                      {adminRole === 'DIRECTEUR_DCSP'
                        ? 'Sélectionner une DCSP (rattachée au DR)'
                        : 'Service'}
                    </option>
                    {org.services
                      .filter(
                        (x: Any) =>
                          adminRole !== 'DIRECTEUR_DCSP' ||
                          x.kind === 'FRONTALIER',
                      )
                      .map((x: Any) => {
                        const regName = org.regions.find(
                          (r: Any) => r.id === x.division?.regionId,
                        )?.name;
                        return (
                          <option key={x.id} value={x.id}>
                            {adminRole === 'DIRECTEUR_DCSP' && regName
                              ? `${x.name} — DR ${regName}`
                              : x.name}
                          </option>
                        );
                      })}
                  </select>
                  </>}
                  {(() => {
                    const effectiveRole = editingUser ? editingUser.role : adminRole;
                    const divisionsLocked =
                      effectiveRole === 'DIRECTION_CENTRALE' ||
                      effectiveRole === 'DIRECTION_DPPA' ||
                      effectiveRole === 'ADMIN_NATIONAL';
                    return (
                      <div className="md:col-span-3 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                        <span className="font-bold text-navy">
                          Divisions accessibles :
                        </span>
                        {(['DPA', 'DPPA'] as const).map((code) => {
                          const checked = userAllowedDivisions.includes(code);
                          return (
                            <label
                              key={code}
                              className="inline-flex items-center gap-1.5 font-medium text-slate-700"
                            >
                              <input
                                type="checkbox"
                                disabled={busy || divisionsLocked}
                                checked={checked}
                                onChange={(e) => {
                                  setUserAllowedDivisions((prev) => {
                                    const next = e.target.checked
                                      ? [...new Set([...prev, code])]
                                      : prev.filter((item) => item !== code);
                                    return next.length > 0 ? next : prev;
                                  });
                                }}
                              />
                              <span>
                                {code === 'DPA'
                                  ? 'DPA (Produits Animaux)'
                                  : 'DPPA (Pêche & Aquaculture)'}
                              </span>
                            </label>
                          );
                        })}
                        {effectiveRole === 'DIRECTION_DCA' && (
                          <>
                            <span className="text-slate-300">|</span>
                            <label className="inline-flex items-center gap-1.5 font-medium text-navy">
                              <input
                                type="checkbox"
                                disabled={busy}
                                checked={userDcaCanValidate}
                                onChange={(e) =>
                                  setUserDcaCanValidate(e.target.checked)
                                }
                              />
                              <span>Validation DCA autorisée</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 font-medium text-navy">
                              <input
                                type="checkbox"
                                disabled={busy}
                                checked={userDcaCanRevoke}
                                onChange={(e) =>
                                  setUserDcaCanRevoke(e.target.checked)
                                }
                              />
                              <span>Révocation DCA autorisée</span>
                            </label>
                          </>
                        )}
                      </div>
                    );
                  })()}
                  {editingUser && (
                    <input
                      name="adminPassword"
                      type="password"
                      autoComplete="current-password"
                      className="md:col-span-3"
                      aria-label="Votre mot de passe administrateur (requis pour changer l’e-mail ou les privilèges)"
                      placeholder="Votre mot de passe administrateur (requis si modification d’e-mail ou de privilèges)"
                    />
                  )}
                  <button className="btn" disabled={busy}>
                    {editingUser ? 'Enregistrer les modifications' : 'Créer le compte'}
                  </button>
                  {editingUser && (
                    <button type="button" className="btn alt" disabled={busy} onClick={() => setEditingUserId('')}>
                      Annuler
                    </button>
                  )}
                </form>
              </div>
            )}
            {adminSection === 'comptes' && (
              <div className="panel">
                <h2 className="font-bold mb-3">Comptes utilisateurs</h2>
                {statusConfirmUser && (
                  <form
                    className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-3"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (busy) return;
                      const adminPassword = String(
                        new FormData(event.currentTarget).get('adminPassword') ?? '',
                      );
                      setBusy(true);
                      try {
                        await api('admin', {
                          action: 'userUpdate',
                          id: statusConfirmUser.id,
                          active: !statusConfirmUser.active,
                          adminPassword,
                        });
                        setStatusConfirmUserId('');
                        await reload();
                        tell('Compte mis à jour');
                      } catch (e: any) {
                        tell(e.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <div className="text-sm text-amber-950">
                      Confirmer pour{' '}
                      <strong>
                        {statusConfirmUser.active ? 'désactiver' : 'réactiver'}
                      </strong>{' '}
                      le compte de {statusConfirmUser.firstName}{' '}
                      {statusConfirmUser.name} :
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        name="adminPassword"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Mot de passe administrateur"
                        className="w-56"
                      />
                      <button type="submit" className="btn" disabled={busy}>
                        Confirmer
                      </button>
                      <button
                        type="button"
                        className="btn alt"
                        disabled={busy}
                        onClick={() => setStatusConfirmUserId('')}
                      >
                        Annuler
                      </button>
                    </div>
                  </form>
                )}
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Utilisateur</th>
                        <th>Profil</th>
                        <th>Rattachement</th>
                        <th>État</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {org.users.map((user: Any) => {
                        const attachedService = user.serviceId
                          ? org.services.find((s: Any) => s.id === user.serviceId)
                          : null;
                        const attachedDivision = user.divisionId
                          ? org.divisions.find((d: Any) => d.id === user.divisionId)
                          : null;
                        const attachedRegion = user.regionId
                          ? org.regions.find((r: Any) => r.id === user.regionId)
                          : null;
                        return (
                        <tr key={user.id}>
                          <td>
                            {user.firstName} {user.name}
                            <br />
                            {user.email}
                          </td>
                          <td>
                            {ROLE_LABELS[user.role] ?? user.role}
                            <div className="mt-1 flex flex-wrap gap-1">
                              {resolveUserAllowedDivisions(
                                user as DivisionAwareUser,
                              ).map((code) => (
                                <span
                                  key={code}
                                  className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    code === 'DPPA'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="text-xs text-slate-600">
                            {user.role === 'DIRECTEUR_DCSP' ? (
                              <>
                                <span className="font-medium text-navy block">
                                  {attachedService?.name ?? '—'}
                                </span>
                                {attachedRegion && (
                                  <span>
                                    Rattaché au Directeur régional ·{' '}
                                    {attachedRegion.name}
                                  </span>
                                )}
                              </>
                            ) : user.role === 'CHEF_SERVICE' ? (
                              attachedService?.name ?? '—'
                            ) : user.role === 'CHEF_DIVISION' ? (
                              attachedDivision?.name ?? '—'
                            ) : user.role === 'DIRECTEUR_REGIONAL' ? (
                              attachedRegion
                                ? `Direction régionale · ${attachedRegion.name}`
                                : '—'
                            ) : user.role === 'DIRECTION_DCA' ? (
                              <span>
                                Périmètre national DCA
                                {(user.dcaCanValidate || user.dcaCanRevoke) && (
                                  <span className="block text-[11px] text-navy font-medium">
                                    {[
                                      user.dcaCanValidate ? 'Validation' : '',
                                      user.dcaCanRevoke ? 'Révocation' : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                )}
                              </span>
                            ) : (
                              'Périmètre national'
                            )}
                          </td>
                          <td>{user.active ? 'Actif' : 'Désactivé'}</td>
                          <td>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                className="btn alt whitespace-nowrap shrink-0"
                                disabled={busy}
                                onClick={() => {
                                  setResettingUserId('');
                                  setEditingUserId(user.id);
                                  document.getElementById('admin-user-form')?.scrollIntoView({ block: 'start' });
                                }}
                              >
                                Modifier
                              </button>
                              <button
                                type="button"
                                className="btn alt whitespace-nowrap shrink-0"
                                disabled={busy}
                                onClick={() => {
                                  setEditingUserId('');
                                  setResettingUserId(user.id);
                                  setTimeout(() => {
                                    document.getElementById('admin-reset-password-panel')?.scrollIntoView({ block: 'nearest' });
                                  }, 0);
                                }}
                              >
                                Réinitialiser MDP
                              </button>
                              <button
                                type="button"
                                className="btn alt whitespace-nowrap shrink-0"
                                disabled={user.id === me.user.id || busy}
                                onClick={() => setStatusConfirmUserId(user.id)}
                              >
                                {user.active ? 'Désactiver' : 'Réactiver'}
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {adminSection === 'messagerie' && (
              <AdminMailDiagnostics api={api} />
            )}
            {adminSection === 'droits' && (() => {
              const adminRubrics =
                adminRightsDivision === 'DPPA'
                  ? dppaCanevas.rubrics
                  : canevas.rubrics;
              return (
              <div className="panel">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <h2 className="font-bold">
                    Habilitations du service par rubrique
                  </h2>
                  <div
                    className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 gap-1"
                    role="tablist"
                    aria-label="Division des habilitations"
                  >
                    {(['DPA', 'DPPA'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        role="tab"
                        aria-selected={adminRightsDivision === code}
                        onClick={() => setAdminRightsDivision(code)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          adminRightsDivision === code
                            ? code === 'DPPA'
                              ? 'bg-sky-700 text-white'
                              : 'bg-teal text-white'
                            : 'text-slate-600 hover:bg-white'
                        }`}
                      >
                        {code === 'DPA'
                          ? 'DPA · Produits Animaux'
                          : 'DPPA · Pêche & Aquaculture'}
                      </button>
                    ))}
                  </div>
                </div>
                <select
                  aria-label="Service"
                  disabled={busy}
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                >
                  {org.services.map((s: Any) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ·{' '}
                      {s.kind === 'FRONTALIER' ? 'Frontalier' : 'Provincial'}
                    </option>
                  ))}
                </select>
                <div className="space-y-4 mt-4">
                  {(() => {
                    const blocks: {
                      key: string;
                      sectionTitle?: string;
                      subsectionCode?: string;
                      subsectionTitle?: string;
                      items: any[];
                    }[] = [];
                    let lastSec = '';
                    for (const row of adminRubrics) {
                      const id = String(row[0]);
                      const parent =
                        adminRightsDivision === 'DPPA'
                          ? {
                              ...dppaRubricParentTitles(id),
                              subsectionCode: undefined,
                              subsectionTitle: undefined,
                            }
                          : rubricParentTitles(id);
                      const subKey =
                        adminRightsDivision === 'DPPA'
                          ? id
                          : parent.subsectionCode || parent.sectionCode;
                      let block = blocks.find((b) => b.key === subKey);
                      if (!block) {
                        block = {
                          key: subKey,
                          sectionTitle:
                            parent.sectionCode !== lastSec
                              ? parent.sectionTitle
                              : undefined,
                          subsectionCode: parent.subsectionCode,
                          subsectionTitle: parent.subsectionTitle,
                          items: [],
                        };
                        lastSec = parent.sectionCode;
                        blocks.push(block);
                      }
                      block.items.push(row);
                    }
                    return blocks.map((block) => (
                      <div key={block.key} className="space-y-2">
                        {block.sectionTitle && (
                          <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800 border-b border-slate-200 pb-1">
                            {block.sectionTitle}
                          </div>
                        )}
                        {block.subsectionCode && block.subsectionTitle && (
                          <div className="text-xs font-bold text-teal-800">
                            {block.subsectionCode} · {block.subsectionTitle}
                          </div>
                        )}
                        <div className="vetra-rights-grid">
                          {block.items.map(([id, _a, _b, label]: any) => (
                            <label key={id} className="vetra-rights-label">
                              <input
                                type="checkbox"
                                className="vetra-rights-checkbox"
                                disabled={!service || busy}
                                checked={enabledForDivision(id, adminRightsDivision)}
                                onChange={(e) => {
                                  setOrg((o: Any) => ({
                                    ...o,
                                    services: o.services.map((s: Any) => {
                                      if (s.id !== service) return s;
                                      const otherRights = (s.rights || []).filter(
                                        (r: Any) =>
                                          (r.divisionCode || 'DPA') !==
                                          adminRightsDivision,
                                      );
                                      const updatedDivisionRights = adminRubrics.map(
                                        ([rid]: any) => ({
                                          divisionCode: adminRightsDivision,
                                          rubricId: rid,
                                          enabled:
                                            rid === id
                                              ? e.target.checked
                                              : enabledForDivision(
                                                  rid,
                                                  adminRightsDivision,
                                                ),
                                        }),
                                      );
                                      return {
                                        ...s,
                                        rights: [
                                          ...otherRights,
                                          ...updatedDivisionRights,
                                        ],
                                      };
                                    }),
                                  }));
                                }}
                              />
                              <span>
                                <strong>{id}</strong> {label}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
                <button
                  disabled={!service || busy}
                  className="btn mt-3"
                  onClick={async () => {
                    try {
                      await api('admin', {
                        action: 'rights',
                        divisionCode: adminRightsDivision,
                        serviceId: service,
                        enabled: adminRubrics
                          .filter(([id]: any) =>
                            enabledForDivision(id, adminRightsDivision),
                          )
                          .map(([id]: any) => id),
                      });
                      await reload();
                      tell(
                        `Habilitations ${adminRightsDivision} enregistrées`,
                      );
                    } catch (e: any) {
                      tell(e.message);
                    }
                  }}
                >
                  Enregistrer les habilitations {adminRightsDivision}
                </button>
              </div>
              );
            })()}
          </div>
        )}
      </main>
      <ReportValidationModal
        pending={pendingWorkflow}
        success={validationSuccess}
        submitting={busy}
        onCancelPending={() => setPendingWorkflow(null)}
        onConfirmPending={executeWorkflowAction}
        onReturnHome={handleReturnHomeAfterValidation}
        onDownload={download}
      />
    </div>
  );
}
