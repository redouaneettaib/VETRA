'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import geography from '@/lib/regions-maroc.json';
import provincesByRegion from '@/lib/provinces-maroc.json';
import { reportCompletionPercent } from '@/lib/forms';
import {
  matchServiceToProvince,
  officialRegionRank,
  previousPeriod,
  regionalProgress,
  regionKey,
  sortRegionsOfficial,
  type Region,
  type RegionalService,
} from '@/lib/regional-progress';
import { formatReportStatus } from '@/lib/status';

export type RegionalMapServiceItem = RegionalService & {
  id: string;
  name?: string;
  kind: string;
  rights?: { rubricId: string; enabled: boolean }[];
};

export type RegionalMapReportSummary = {
  status?: string | null;
  revokedByRole?: string | null;
  data?: unknown;
};

type ProvinceFeature = {
  code: string;
  name: string;
  cx: number;
  cy: number;
  path: string;
};

type RegionProvincesMap = {
  id: string;
  name: string;
  viewBox: string;
  provinces: ProvinceFeature[];
};

const PROVINCE_MAPS = provincesByRegion as Record<string, RegionProvincesMap>;

const palette = ['#ffffff', '#d1eadd', '#8eccac', '#399f75', '#0f654c'];
const scale = (rate: number) =>
  rate === 0
    ? palette[0]
    : rate < 50
      ? palette[1]
      : rate < 75
        ? palette[2]
        : rate < 100
          ? palette[3]
          : palette[4];

const frenchMonth = (year: number, month: number) =>
  new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

function findRegionProvinceMap(regionName: string): RegionProvincesMap | null {
  const target = regionKey(regionName);
  for (const entry of Object.values(PROVINCE_MAPS)) {
    if (regionKey(entry.name) === target) return entry;
  }
  return null;
}

export default function RegionalMap({
  regions,
  services,
  recorded,
  year,
  month,
  identity,
  selected,
  onSelect,
  userRole,
  reportByService,
  onOpenService,
  division = 'DPA',
}: {
  regions: Region[];
  services: RegionalMapServiceItem[];
  recorded: Set<string>;
  year: number;
  month: number;
  identity: string;
  selected: string;
  onSelect: (id: string) => void;
  userRole?: string;
  reportByService?: Map<string, RegionalMapReportSummary>;
  onOpenService?: (serviceId: string) => void;
  division?: 'DPA' | 'DPPA';
}) {
  const showNationalMap =
    !userRole ||
    userRole === 'DIRECTION_CENTRALE' ||
    userRole === 'DIRECTION_DPPA' ||
    userRole === 'DIRECTION_DCA' ||
    userRole === 'ADMIN_NATIONAL';

  const [selectedProvince, setSelectedProvince] = useState('');
  const [hoveredProvince, setHoveredProvince] = useState('');
  const [history, setHistory] = useState<{
    key: string;
    ids: Set<string> | null;
    failed?: boolean;
  }>();
  const listRef = useRef<HTMLUListElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const [scrollState, setScrollState] = useState({
    canUp: false,
    canDown: false,
    hasOverflow: false,
  });
  const { year: previousYear, month: previousMonth } = previousPeriod(
    year,
    month,
  );
  const key = `${division}:${identity}:${previousYear}-${previousMonth}`;
  useEffect(() => {
    if (previousYear < 1900) {
      setHistory({ key, ids: null, failed: true });
      return;
    }
    const controller = new AbortController();
    fetch(
      `/api/reports?division=${division}&year=${previousYear}&month=${previousMonth}&summary=1`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) throw Error('Comparaison indisponible');
        const reports: { serviceId: string }[] = await response.json();
        if (!controller.signal.aborted)
          setHistory({
            key,
            ids: new Set(reports.map((row) => row.serviceId)),
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setHistory({ key, ids: null, failed: true });
      });
    return () => controller.abort();
  }, [division, key, previousMonth, previousYear]);
  const previous = history?.key === key ? history : undefined;
  const rows = sortRegionsOfficial(
    regionalProgress(regions, services, recorded, previous?.ids ?? null),
  );
  const byName = new Map(rows.map((row) => [regionKey(row.name), row]));
  const rowCount = showNationalMap ? rows.length : services.length;

  const updateScrollState = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const hasOverflow = el.scrollHeight > el.clientHeight + 4;
    const canUp = el.scrollTop > 4;
    const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setScrollState((prev) =>
      prev.canUp === canUp &&
      prev.canDown === canDown &&
      prev.hasOverflow === hasOverflow
        ? prev
        : { canUp, canDown, hasOverflow },
    );
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [rowCount, selectedProvince, updateScrollState]);

  useEffect(() => {
    if (!selected || !showNationalMap) return;
    const node = itemRefs.current.get(selected);
    if (node) {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selected, showNationalMap]);

  const scrollListBy = (direction: -1 | 1) => {
    const el = listRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientHeight * 0.8));
    el.scrollBy({ top: direction * step, behavior: 'smooth' });
  };

  // === VUE DÉCOUPAGE PAR PROVINCES DE LA RÉGION (Chef de division / Directeur régional / Chef de service) ===
  if (!showNationalMap) {
    const activeRow = rows[0] ?? null;
    const activeRegionName =
      activeRow?.name || regions[0]?.name || 'Direction régionale';
    const provinceMap = findRegionProvinceMap(activeRegionName);

    if (provinceMap) {
      const servicesWithMeta = [...services]
        .map((srv) => {
          const rep = reportByService?.get(srv.id);
          const pct = reportCompletionPercent(
            rep ? { status: rep.status ?? undefined, data: rep.data } : null,
            srv.rights || [],
            srv.kind || 'PROVINCIAL',
          );
          const provCode = matchServiceToProvince(
            srv.name || '',
            provinceMap.provinces,
          );
          const provName =
            provinceMap.provinces.find((p) => p.code === provCode)?.name ??
            null;
          return {
            service: srv,
            report: rep,
            pct,
            provCode,
            provName,
          };
        })
        .sort((a, b) => {
          const aBorder = a.service.kind === 'FRONTALIER' ? 1 : 0;
          const bBorder = b.service.kind === 'FRONTALIER' ? 1 : 0;
          if (aBorder !== bBorder) return aBorder - bBorder;
          return (a.service.name || a.service.id).localeCompare(
            b.service.name || b.service.id,
            'fr',
          );
        });

      const byProvinceCode = new Map<string, typeof servicesWithMeta>();
      for (const item of servicesWithMeta) {
        if (!item.provCode) continue;
        const arr = byProvinceCode.get(item.provCode) ?? [];
        arr.push(item);
        byProvinceCode.set(item.provCode, arr);
      }

      const avgCompletion = servicesWithMeta.length
        ? Math.round(
            servicesWithMeta.reduce((acc, item) => acc + item.pct, 0) /
              servicesWithMeta.length,
          )
        : 0;
      const validatedCount = servicesWithMeta.filter(
        (item) => item.report?.status === 'VALIDE',
      ).length;
      const hasUnassignedProvince = provinceMap.provinces.some(
        (p) => !(byProvinceCode.get(p.code)?.length),
      );

      const focusedCode = hoveredProvince || selectedProvince;
      const focusedProvince = focusedCode
        ? provinceMap.provinces.find((p) => p.code === focusedCode)
        : null;
      const focusedItems = focusedCode
        ? byProvinceCode.get(focusedCode) ?? []
        : [];
      const focusedPct = focusedItems.length
        ? Math.round(
            focusedItems.reduce((acc, i) => acc + i.pct, 0) /
              focusedItems.length,
          )
        : null;

      const visibleServices = selectedProvince
        ? servicesWithMeta.filter((item) => item.provCode === selectedProvince)
        : servicesWithMeta;

      return (
        <section className="panel vetra-map-panel">
          <header className="flex flex-wrap justify-between items-start gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
                <MapPin className="text-teal" size={20} />{' '}
                {userRole === 'DIRECTEUR_DCSP'
                  ? `Périmètre DCSP — ${activeRegionName}`
                  : `Découpage provincial — ${activeRegionName}`}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {userRole === 'DIRECTEUR_DCSP'
                  ? `Rattaché hiérarchiquement au Directeur régional de ${activeRegionName} · ${frenchMonth(year, month)}`
                  : `Évolution de la complétude des services par province · ${frenchMonth(year, month)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {selectedProvince && (
                <button
                  type="button"
                  className="btn alt text-xs py-1 px-2.5"
                  onClick={() => setSelectedProvince('')}
                >
                  Toutes les provinces
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 tabular-nums">
                <ShieldCheck size={14} aria-hidden="true" />
                {validatedCount}/{servicesWithMeta.length} validés
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 tabular-nums">
                <Building2 size={14} aria-hidden="true" />
                Complétude moyenne : {avgCompletion} %
              </span>
            </div>
          </header>

          <div className="vetra-map-layout">
            <div className="vetra-region-zoom-card">
              <svg
                viewBox={provinceMap.viewBox}
                className="vetra-region-zoom-svg"
                role="group"
                aria-label={`Carte des provinces de la région ${activeRegionName}`}
              >
                {provinceMap.provinces.map((prov) => {
                  const items = byProvinceCode.get(prov.code) ?? [];
                  const hasServices = items.length > 0;
                  const pct = hasServices
                    ? Math.round(
                        items.reduce((acc, i) => acc + i.pct, 0) / items.length,
                      )
                    : null;
                  const isSelected = selectedProvince === prov.code;
                  const label = hasServices
                    ? `${prov.name} : ${pct} % de complétude (${items
                        .map(
                          (i) =>
                            `${i.service.name ?? i.service.id} · ${i.pct} % · ${formatReportStatus(i.report?.status, i.report?.revokedByRole)}`,
                        )
                        .join(' ; ')})`
                    : `${prov.name} : aucun service rattaché dans ce périmètre`;

                  return (
                    <path
                      key={prov.code}
                      d={prov.path}
                      fill={hasServices && pct !== null ? scale(pct) : '#f1f5f9'}
                      stroke={
                        isSelected
                          ? '#142d46'
                          : hasServices
                            ? '#475569'
                            : '#94a3b8'
                      }
                      strokeWidth={isSelected ? 2.2 : 1.1}
                      strokeDasharray={hasServices ? undefined : '3 2'}
                      vectorEffect="non-scaling-stroke"
                      fillRule="evenodd"
                      role={hasServices ? 'button' : undefined}
                      tabIndex={hasServices ? 0 : undefined}
                      aria-label={label}
                      aria-pressed={hasServices ? isSelected : undefined}
                      className={
                        hasServices
                          ? 'vetra-region-shape'
                          : 'vetra-province-unassigned'
                      }
                      onMouseEnter={() => setHoveredProvince(prov.code)}
                      onMouseLeave={() => setHoveredProvince('')}
                      onClick={
                        hasServices
                          ? () =>
                              setSelectedProvince((cur) =>
                                cur === prov.code ? '' : prov.code,
                              )
                          : undefined
                      }
                      onKeyDown={
                        hasServices
                          ? (event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setSelectedProvince((cur) =>
                                  cur === prov.code ? '' : prov.code,
                                );
                              }
                            }
                          : undefined
                      }
                    >
                      <title>{label}</title>
                    </path>
                  );
                })}
              </svg>

              <div className="vetra-region-zoom-meta">
                <div className="flex items-center justify-between gap-2 min-h-[1.35rem]">
                  {focusedProvince ? (
                    <>
                      <strong className="text-sm text-navy truncate">
                        {focusedProvince.name}
                      </strong>
                      <span className="text-xs font-bold tabular-nums text-teal shrink-0">
                        {focusedPct !== null
                          ? `${focusedPct} % de complétude`
                          : 'Aucun service rattaché'}
                      </span>
                    </>
                  ) : (
                    <>
                      <strong className="text-sm text-navy truncate">
                        {activeRegionName} ({provinceMap.provinces.length}{' '}
                        circonscriptions)
                      </strong>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 shrink-0">
                        {provinceMap.id}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center text-xs text-slate-600 pt-1">
                  {['0 %', '1–49 %', '50–74 %', '75–99 %', '100 %'].map(
                    (lbl, index) => (
                      <span
                        key={lbl}
                        className="inline-flex items-center gap-1"
                      >
                        <i
                          className="h-3 w-3 rounded-sm border border-slate-300"
                          style={{ background: palette[index] }}
                        />{' '}
                        {lbl}
                      </span>
                    ),
                  )}
                  {hasUnassignedProvince && (
                    <span className="inline-flex items-center gap-1">
                      <i
                        className="h-3 w-3 rounded-sm border border-dashed border-slate-400"
                        style={{ background: '#f1f5f9' }}
                      />{' '}
                      Sans service
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <div className="vetra-region-header">
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-navy">
                    {selectedProvince
                      ? `Services · ${
                          provinceMap.provinces.find(
                            (p) => p.code === selectedProvince,
                          )?.name ?? 'Province sélectionnée'
                        }`
                      : userRole === 'DIRECTEUR_DCSP'
                        ? 'Service vétérinaire de votre DCSP'
                        : 'Complétude des services vétérinaires de la région'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {visibleServices.length} service
                    {visibleServices.length > 1 ? 's' : ''} · cliquez pour
                    consulter le rapport
                  </p>
                </div>
                {scrollState.hasOverflow && (
                  <div
                    className="vetra-region-scroll-controls"
                    aria-label="Défilement de la liste des services"
                  >
                    <button
                      type="button"
                      className="vetra-region-scroll-btn"
                      aria-label="Services précédents"
                      title="Monter dans la liste"
                      disabled={!scrollState.canUp}
                      onClick={() => scrollListBy(-1)}
                    >
                      <ChevronUp size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="vetra-region-scroll-btn"
                      aria-label="Services suivants"
                      title="Descendre dans la liste"
                      disabled={!scrollState.canDown}
                      onClick={() => scrollListBy(1)}
                    >
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {visibleServices.length === 0 ? (
                <p className="text-sm text-slate-600 py-4">
                  Aucun service dans cette sélection.
                </p>
              ) : (
                <div className="vetra-region-scroll-wrap">
                  <ul
                    ref={listRef}
                    className="vetra-region-list"
                    aria-label="Complétude des services vétérinaires"
                    onScroll={updateScrollState}
                  >
                    {visibleServices.map(
                      ({ service: srv, report: rep, pct, provName }, index) => {
                        const rawStatus = rep?.status || null;
                        const displayStatus = formatReportStatus(
                          rawStatus,
                          rep?.revokedByRole,
                        );
                        return (
                          <li key={srv.id}>
                            <button
                              type="button"
                              onClick={() => onOpenService?.(srv.id)}
                              title={`Consulter ${srv.name || srv.id} (${pct} %)`}
                            >
                              <span className="vetra-region-item-main">
                                <span
                                  className="vetra-region-rank"
                                  aria-hidden="true"
                                >
                                  {String(index + 1).padStart(2, '0')}
                                </span>
                                <i
                                  className="vetra-region-dot"
                                  aria-hidden="true"
                                  style={{ background: scale(pct) }}
                                />
                                <span className="min-w-0">
                                  <strong className="block truncate">
                                    {srv.name || srv.id}
                                  </strong>
                                  <small className="flex items-center gap-1.5 flex-wrap">
                                    <span>
                                      {provName ? `${provName} · ` : ''}
                                      {srv.kind === 'FRONTALIER'
                                        ? 'Frontalier'
                                        : 'Provincial'}
                                    </span>
                                    <span
                                      className={'badge ' + (rawStatus || '')}
                                      style={{
                                        fontSize: '0.66rem',
                                        padding: '0.06rem 0.38rem',
                                      }}
                                    >
                                      {displayStatus}
                                    </span>
                                  </small>
                                </span>
                              </span>
                              <span className="text-right tabular-nums shrink-0">
                                <strong>{pct} %</strong>
                                <span
                                  className="block mt-1 h-1.5 w-14 rounded-full bg-slate-200 overflow-hidden"
                                  aria-hidden="true"
                                >
                                  <span
                                    className="block h-full rounded-full"
                                    style={{
                                      width: `${pct}%`,
                                      background:
                                        pct === 0 ? '#cbd5e1' : scale(pct),
                                    }}
                                  />
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      },
                    )}
                  </ul>
                  {scrollState.hasOverflow && (
                    <div className="vetra-region-scroll-footer">
                      <button
                        type="button"
                        className="vetra-region-scroll-hint"
                        onClick={() =>
                          scrollListBy(scrollState.canDown ? 1 : -1)
                        }
                      >
                        {scrollState.canDown ? (
                          <>
                            <ChevronDown size={14} aria-hidden="true" />
                            Voir les autres services de la région
                          </>
                        ) : (
                          <>
                            <ChevronUp size={14} aria-hidden="true" />
                            Revenir en haut de la liste
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Découpage administratif provincial (RGPH 2024) — Reporting DPA
            (e-Reporting). Cliquez sur une province pour filtrer ses services.
          </p>
        </section>
      );
    }
  }

  // === VUE CARTE NATIONALE DU MAROC (Direction centrale & Administrateur national) ===
  return (
    <section className="panel vetra-map-panel">
      <header className="flex flex-wrap justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-navy">
            <MapPin className="text-teal" size={20} /> Progression de la saisie
            par région
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Rapports saisis / services attendus · {frenchMonth(year, month)}
          </p>
        </div>
        {!!selected && (
          <button
            type="button"
            className="btn alt"
            onClick={() => onSelect('')}
          >
            Toutes les régions
          </button>
        )}
      </header>
      <div className="vetra-map-layout">
        <div>
          <svg
            viewBox={geography.viewBox}
            className="vetra-region-map"
            role="group"
            aria-label="Carte des régions du Maroc"
          >
            {geography.regions.map((region) => {
              const row = byName.get(regionKey(region.name));
              const label = row
                ? `${row.name} : ${row.current} sur ${row.expected}, ${row.rate} % saisis`
                : region.name;
              return (
                <path
                  key={region.id}
                  d={region.path}
                  fill={row ? scale(row.rate) : 'transparent'}
                  stroke={row?.id === selected ? '#142d46' : '#94a3b8'}
                  strokeWidth={row && row.id === selected ? 2 : 1.1}
                  vectorEffect="non-scaling-stroke"
                  fillRule="evenodd"
                  role={row ? 'button' : undefined}
                  tabIndex={row ? 0 : undefined}
                  aria-label={label}
                  aria-pressed={row ? row.id === selected : undefined}
                  className={row ? 'vetra-region-shape' : undefined}
                  onClick={
                    row
                      ? () => onSelect(row.id === selected ? '' : row.id)
                      : undefined
                  }
                  onKeyDown={
                    row
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onSelect(row.id === selected ? '' : row.id);
                          }
                        }
                      : undefined
                  }
                >
                  <title>{label}</title>
                </path>
              );
            })}
          </svg>
          <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center text-xs text-slate-600">
            {['0 %', '1–49 %', '50–74 %', '75–99 %', '100 %'].map(
              (label, index) => (
                <span key={label} className="inline-flex items-center gap-1">
                  <i
                    className="h-3 w-3 rounded-sm border border-slate-300"
                    style={{ background: palette[index] }}
                  />{' '}
                  {label}
                </span>
              ),
            )}
          </div>
        </div>
        <div className="min-w-0">
          <div className="vetra-region-header">
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-navy">
                Écart en points par rapport à{' '}
                {frenchMonth(previousYear, previousMonth)}
              </h3>
              {rows.length > 0 && (
                <p className="text-xs text-slate-500 mt-0.5">
                  {rows.length} direction{rows.length > 1 ? 's' : ''}{' '}
                  régionale{rows.length > 1 ? 's' : ''} · classement officiel
                </p>
              )}
            </div>
            {scrollState.hasOverflow && (
              <div
                className="vetra-region-scroll-controls"
                aria-label="Défilement de la liste des régions"
              >
                <button
                  type="button"
                  className="vetra-region-scroll-btn"
                  aria-label="Régions précédentes"
                  title="Monter dans la liste"
                  disabled={!scrollState.canUp}
                  onClick={() => scrollListBy(-1)}
                >
                  <ChevronUp size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="vetra-region-scroll-btn"
                  aria-label="Régions suivantes"
                  title="Descendre dans la liste"
                  disabled={!scrollState.canDown}
                  onClick={() => scrollListBy(1)}
                >
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          {!previous && (
            <p role="status" className="text-xs text-slate-600 mt-1">
              Chargement de la comparaison…
            </p>
          )}
          {previous?.failed && (
            <p className="text-xs text-slate-600 mt-1">
              La comparaison avec le mois précédent est indisponible.
            </p>
          )}
          {rows.length === 0 && (
            <p className="text-sm text-slate-600 py-4">
              Aucun service dans ce périmètre.
            </p>
          )}
          {rows.length > 0 && (
            <div className="vetra-region-scroll-wrap">
              <ul
                ref={listRef}
                className="vetra-region-list"
                aria-label="Liste des directions régionales"
                onScroll={updateScrollState}
              >
                {rows.map((row, index) => {
                  const officialRank = officialRegionRank(row.name);
                  const displayRank =
                    officialRank <= 12 ? officialRank : index + 1;
                  return (
                    <li
                      key={row.id}
                      ref={(el) => {
                        if (el) itemRefs.current.set(row.id, el);
                        else itemRefs.current.delete(row.id);
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={row.id === selected}
                        onClick={() =>
                          onSelect(row.id === selected ? '' : row.id)
                        }
                      >
                        <span className="vetra-region-item-main">
                          <span
                            className="vetra-region-rank"
                            aria-hidden="true"
                          >
                            {String(displayRank).padStart(2, '0')}
                          </span>
                          <i
                            className="vetra-region-dot"
                            aria-hidden="true"
                            style={{ background: scale(row.rate) }}
                          />
                          <span className="min-w-0">
                            <strong className="block truncate">
                              {row.name}
                            </strong>
                            <small>
                              {row.current}/{row.expected} rapports saisis
                            </small>
                          </span>
                        </span>
                        <span className="text-right tabular-nums shrink-0">
                          <strong>{row.rate} %</strong>
                          <small
                            className={
                              row.delta == null
                                ? ''
                                : row.delta > 0
                                  ? 'text-emerald-700'
                                  : row.delta < 0
                                    ? 'text-rose-700'
                                    : ''
                            }
                          >
                            {row.delta == null
                              ? '—'
                              : `${row.delta > 0 ? '+' : ''}${row.delta} pts`}
                          </small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {scrollState.hasOverflow && (
                <div className="vetra-region-scroll-footer">
                  <button
                    type="button"
                    className="vetra-region-scroll-hint"
                    onClick={() => scrollListBy(scrollState.canDown ? 1 : -1)}
                  >
                    {scrollState.canDown ? (
                      <>
                        <ChevronDown size={14} aria-hidden="true" />
                        Défiler pour voir les autres régions
                      </>
                    ) : (
                      <>
                        <ChevronUp size={14} aria-hidden="true" />
                        Revenir en haut de la liste
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Découpage administratif — Reporting DPA (e-Reporting). Données
        cartographiques{' '}
        <a
          className="underline"
          href="https://github.com/yousfiSaad/morocco-map"
        >
          morocco-map
        </a>
        ,{' '}
        <a
          className="underline"
          href="https://opendatacommons.org/licenses/odbl/1-0/"
        >
          ODbL 1.0
        </a>
        .{' '}
        <a
          className="underline"
          href="/cartographie/regions-maroc.topo.json"
          download
        >
          Source TopoJSON
        </a>
      </p>
    </section>
  );
}
