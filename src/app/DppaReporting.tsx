'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Activity,
  Anchor,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardCheck,
  Columns2,
  FileBarChart2,
  Globe,
  Grid2x2,
  Layers,
  LayoutDashboard,
  Minus,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  TrendingUp,
} from 'lucide-react';
import {
  formatDeltaPct,
  formatVariationLabel,
  months,
  type Filters,
  type Service,
} from '@/lib/analytics';
import {
  dppaMetrics,
  dppaRubricLabels,
  formatDppa,
  type DppaAnalysis,
} from '@/lib/dppa-analytics';
import { DPPA_RUBRIC_DEFS } from '@/lib/dppa-canevas';
import { formatDppaValue } from '@/lib/dppa-forms';
import ReportEmail from './ReportEmail';
import ReportShare from './ReportShare';
import RubricIcon from './RubricIcon';

type DppaBiTab = 'bi' | 'dppa' | 'suivi' | 'rubrics';
type CurveMode = 'volumes' | 'controls' | 'indicator';
type RankMetric = 'volumes' | 'inspections' | 'coverage';

const SERIES_PALETTE = [
  '#0369A1',
  '#0B6E69',
  '#D97706',
  '#BE123C',
  '#4F46E5',
  '#0F766E',
  '#334155',
  '#7C3AED',
];

const TONE_ACCENT: Record<string, string> = {
  navy: '#0F2D47',
  teal: '#0B6E69',
  blue: '#0369A1',
  amber: '#D97706',
  rose: '#BE123C',
  emerald: '#059669',
};

function niceMax(raw: number): number {
  if (raw <= 0) return 4;
  const stepRaw = raw / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return niceNorm * pow * 4;
}

function fmtAxis(val: number): string {
  return new Intl.NumberFormat('fr-FR', {
    notation: Math.abs(val) >= 100000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(val) >= 100000 ? 1 : 0,
  }).format(Math.round(val));
}

function Sparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  const max = Math.max(1, ...values);
  const w = 88;
  const h = 28;
  const hasAny = values.some((v) => v > 0);
  if (!values.length || !hasAny) {
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <line
          x1="2"
          y1={h - 4}
          x2={w - 2}
          y2={h - 4}
          stroke="#CBD5E1"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }
  const pts = values.map((v, i) => ({
    x: values.length === 1 ? w / 2 : 3 + (i * (w - 6)) / (values.length - 1),
    y: h - 3 - ((h - 6) * Math.max(0, v)) / max,
  }));
  const d = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const area = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={area} fill={color} fillOpacity="0.11" />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={pts[pts.length - 1].x}
        cy={pts[pts.length - 1].y}
        r="2.4"
        fill={color}
      />
    </svg>
  );
}

export default function DppaReporting({
  services,
  initialYear,
  initialMonth,
}: {
  services: Service[];
  initialYear: number;
  initialMonth: number;
}) {
  const [filters, setFilters] = useState<Filters>({
    year: initialYear,
    month: initialMonth,
    mode: 'month',
    trend: 'months',
    span: 5,
    group: 'all',
    ids: [],
    rubrics: [],
    metric: '',
    metrics: [],
    layout: 'combined',
  });
  const [activeTab, setActiveTab] = useState<DppaBiTab>('bi');
  const [curveMode, setCurveMode] = useState<CurveMode>('volumes');
  const [rankMetric, setRankMetric] = useState<RankMetric>('volumes');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [selectedKpiId, setSelectedKpiId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    key: string;
    analysis: DppaAnalysis;
  } | null>(null);
  const [explorerRubric, setExplorerRubric] = useState('ALL');
  const [explorerChartKind, setExplorerChartKind] = useState<'line' | 'bar'>(
    'line',
  );
  const chartTitleId = useId();

  const currentMaxYear = Math.max(initialYear, new Date().getFullYear()) + 1;
  const minYear = Math.min(2020, initialYear - 5);
  const yearOptions = Array.from(
    { length: currentMaxYear - minYear + 1 },
    (_, i) => currentMaxYear - i,
  );

  const update = (changes: Partial<Filters>) =>
    setFilters((current) => ({ ...current, ...changes }));

  const catalog =
    filters.group === 'region'
      ? [
          ...new Map(
            services.map((service) => [service.region.id, service.region]),
          ).values(),
        ]
      : services.map((service) => ({
          id: service.id,
          name: service.name + ' · ' + service.region.name,
        }));

  const params = new URLSearchParams({
    division: 'DPPA',
    year: String(filters.year),
    month: String(filters.month),
    mode: filters.mode,
    group: filters.group,
    trend: filters.trend,
    span: String(filters.span),
  });
  filters.ids.forEach((id) => params.append('id', id));
  filters.rubrics.forEach((id) => params.append('rubric', id));
  const key = params.toString();
  const canQuery = filters.group === 'all' || filters.ids.length > 0;

  useEffect(() => {
    setError('');
    if (!canQuery) return;
    const controller = new AbortController();
    fetch('/api/analytics?' + key, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok)
          throw Error(
            payload.error || 'Impossible de charger le reporting DPPA.',
          );
        if (!controller.signal.aborted) setResult({ key, analysis: payload });
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [key, canQuery]);

  const found = canQuery && result?.key === key ? result.analysis : null;
  const analysis = found
    ? {
        ...found,
        metric: found.indicators.some((item) => item.id === filters.metric)
          ? filters.metric
          : found.metric,
      }
    : null;

  const exportUrl = (type: 'xlsx' | 'pdf') => {
    const exp = new URLSearchParams(key);
    exp.set('type', type);
    const chosenMetrics =
      filters.metrics && filters.metrics.length > 0
        ? filters.metrics
        : analysis?.metric
          ? [analysis.metric]
          : [];
    chosenMetrics.forEach((m) => exp.append('metric', m));
    if (filters.layout === 'separate') exp.set('layout', 'separate');
    return '/api/analytics/export?' + exp.toString();
  };

  const toggle = (values: string[], id: string) =>
    values.includes(id)
      ? values.filter((item) => item !== id)
      : [...values, id];

  const headerPeriodLabel =
    analysis?.period ??
    (filters.mode === 'year'
      ? String(filters.year)
      : `${months[filters.month - 1]} ${filters.year}`);

  // Explorer metrics selection
  const selectedExplorerIds = useMemo(() => {
    if (!analysis) return [];
    const valid = (filters.metrics ?? []).filter((id) =>
      analysis.indicators.some((ind) => ind.id === id),
    );
    if (valid.length > 0) return valid;
    const defaults = [
      'I_total_inspecte',
      'V_pp_total_imp_admis',
      'VI_total_t_exporte',
    ].filter((id) => analysis.indicators.some((ind) => ind.id === id));
    return defaults.length > 0
      ? defaults
      : analysis.indicators.slice(0, 2).map((i) => i.id);
  }, [analysis, filters.metrics]);

  const tabs: { id: DppaBiTab; label: string; icon: typeof LayoutDashboard }[] =
    [
      { id: 'bi', label: 'Tableau de bord BI DPPA', icon: LayoutDashboard },
      { id: 'dppa', label: 'Indicateurs DPPA', icon: BarChart3 },
      { id: 'suivi', label: 'Suivi des transmissions', icon: ClipboardCheck },
      { id: 'rubrics', label: 'Détail par rubrique', icon: Table2 },
    ];

  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-sky-900 text-white px-5 py-6 md:px-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-200 mb-1">
            <Anchor size={14} aria-hidden="true" />
            <span>Division des Produits de la Pêche et de l&apos;Aquaculture</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            Analyse DPPA · Pêche &amp; Aquaculture
          </h2>
          <p className="mt-1.5 text-sm md:text-base text-sky-100 font-medium">
            {analysis?.bi.scopeLabel ?? 'Périmètre autorisé'} ·{' '}
            {headerPeriodLabel}
          </p>
        </div>
        {analysis && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              className="vetra-action-icon vetra-action-excel"
              href={exportUrl('xlsx')}
              aria-label="Télécharger le reporting BI DPPA en Excel (XLSX)"
              title="Télécharger le reporting BI DPPA en Excel (XLSX)"
            >
              <img
                src="/icons/excel.png"
                alt=""
                width={22}
                height={22}
                className="vetra-brand-icon"
                referrerPolicy="no-referrer"
              />
            </a>
            <a
              className="vetra-action-icon vetra-action-pdf"
              href={exportUrl('pdf')}
              aria-label="Télécharger le dossier exécutif DPPA en PDF"
              title="Télécharger le dossier exécutif DPPA en PDF"
            >
              <img
                src="/icons/acrobat.png"
                alt=""
                width={22}
                height={22}
                className="vetra-brand-icon"
                referrerPolicy="no-referrer"
              />
            </a>
            <ReportEmail
              key={'email-' + exportUrl('pdf')}
              endpoint={exportUrl('pdf').replace(
                '/api/analytics/export?',
                '/api/analytics/email?',
              )}
              title={`Reporting BI DPPA · ${analysis.bi.scopeLabel} · ${analysis.period}`}
            />
            <ReportShare
              key={exportUrl('pdf')}
              url={exportUrl('pdf')}
              title={`Reporting BI DPPA · ${analysis.bi.scopeLabel} · ${analysis.period}`}
            />
          </div>
        )}
      </div>

      {/* Filters bar */}
      <div className="panel space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays size={19} className="text-sky-700" />
          <h3 className="font-semibold text-navy">Période et périmètre DPPA</h3>
        </div>
        <div className="vetra-scope-bar is-reporting">
          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <FileBarChart2 size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Rapport</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Type de rapport DPPA"
                  className="vetra-scope-select"
                  value={filters.mode}
                  onChange={(e) => {
                    const mode = e.target.value as Filters['mode'];
                    update({
                      mode,
                      trend: mode === 'year' ? 'years' : 'months',
                    });
                  }}
                >
                  <option value="month">Mensuel</option>
                  <option value="year">Annuel</option>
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

          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-region" aria-hidden="true">
              <Calendar size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Année</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Année DPPA"
                  className="vetra-scope-select"
                  value={filters.year}
                  onChange={(e) => update({ year: Number(e.target.value) })}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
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

          {filters.mode === 'month' && (
            <>
              <span className="vetra-scope-divider" aria-hidden="true" />
              <label className="vetra-scope-field">
                <span
                  className="vetra-scope-icon is-region"
                  aria-hidden="true"
                >
                  <CalendarDays size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Mois</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Mois DPPA"
                      className="vetra-scope-select"
                      value={filters.month}
                      onChange={(e) =>
                        update({ month: Number(e.target.value) })
                      }
                    >
                      {months.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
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
            </>
          )}

          <span className="vetra-scope-divider" aria-hidden="true" />

          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <Layers size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Comparer</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Comparer DPPA"
                  className="vetra-scope-select"
                  value={filters.group}
                  onChange={(e) => {
                    setQuery('');
                    update({
                      group: e.target.value as Filters['group'],
                      ids: [],
                    });
                  }}
                >
                  <option value="all">
                    {services.length === 1
                      ? services[0].name
                      : 'Périmètre global'}
                  </option>
                  {services.length > 1 && (
                    <option value="region">Régions</option>
                  )}
                  {services.length > 1 && (
                    <option value="service">Services</option>
                  )}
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

        {filters.group !== 'all' && (
          <fieldset className="border rounded-xl p-3">
            <legend className="px-1 font-semibold text-sm">
              {filters.group === 'region' ? 'Régions' : 'Services'} ·{' '}
              {filters.ids.length} sélectionné(s)
            </legend>
            <input
              aria-label="Rechercher dans le périmètre DPPA"
              placeholder="Rechercher…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2 mt-2 max-h-44 overflow-y-auto">
              {catalog
                .filter((item) =>
                  item.name
                    .toLocaleLowerCase('fr')
                    .includes(query.toLocaleLowerCase('fr')),
                )
                .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
                .map((item) => (
                  <label
                    key={item.id}
                    className="flex gap-2 items-start text-sm py-1"
                  >
                    <input
                      type="checkbox"
                      checked={filters.ids.includes(item.id)}
                      onChange={() =>
                        update({ ids: toggle(filters.ids, item.id) })
                      }
                    />
                    {item.name}
                  </label>
                ))}
            </div>
          </fieldset>
        )}

        <details className="border rounded-xl p-3">
          <summary className="cursor-pointer font-semibold text-sm">
            Rubriques DPPA · {filters.rubrics.length || 'Toutes'}
          </summary>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2 mt-3">
            {DPPA_RUBRIC_DEFS.map((def) => (
              <label
                key={def.id}
                className="flex gap-2 items-start text-sm py-1"
              >
                <input
                  type="checkbox"
                  checked={filters.rubrics.includes(def.id)}
                  onChange={() =>
                    update({
                      rubrics: toggle(filters.rubrics, def.id),
                      metric: '',
                      metrics: [],
                    })
                  }
                />
                <span>
                  <strong>{def.sectionCode}</strong> · {def.shortTitle}
                </span>
              </label>
            ))}
          </div>
          {!!filters.rubrics.length && (
            <button
              type="button"
              className="btn alt mt-3"
              onClick={() => update({ rubrics: [], metric: '', metrics: [] })}
            >
              Toutes les rubriques
            </button>
          )}
        </details>
      </div>

      {!canQuery && (
        <p className="panel">
          Sélectionnez les régions ou services à afficher.
        </p>
      )}
      {error && (
        <p className="panel text-red-800" role="alert">
          {error}
        </p>
      )}
      {canQuery && !analysis && !error && (
        <p className="panel" role="status">
          Chargement du reporting BI DPPA…
        </p>
      )}

      {analysis && (
        <>
          <nav
            aria-label="Pages du rapport BI DPPA"
            className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 p-1.5"
          >
            {tabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy'
                  }`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* TAB 1: DPPA Executive BI */}
          {activeTab === 'bi' && (
            <div className="space-y-5">
              <section aria-label="Indicateurs clés de performance DPPA">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp
                      size={18}
                      className="text-sky-700"
                      aria-hidden="true"
                    />
                    <h3 className="text-base font-bold text-navy">
                      Synthèse exécutive DPPA · {analysis.bi.scopeLabel}
                    </h3>
                  </div>
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    Couverture :{' '}
                    <strong className="text-navy">
                      {analysis.bi.validatedCount}/{analysis.bi.expectedCount}
                    </strong>{' '}
                    rapports validés ({analysis.bi.coverageRate} %)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {analysis.bi.kpis.map((kpi) => {
                    const accent = TONE_ACCENT[kpi.tone] || '#0369A1';
                    const isSelected = selectedKpiId === kpi.id;
                    const isPositive =
                      kpi.delta === 0
                        ? null
                        : kpi.id === 'local_saisies'
                          ? kpi.delta < 0
                          : kpi.delta > 0;
                    const pct = formatDeltaPct(kpi.current, kpi.previous);
                    return (
                      <button
                        key={kpi.id}
                        type="button"
                        onClick={() => {
                          setSelectedKpiId(kpi.id);
                          if (
                            kpi.id === 'local_inspecte' ||
                            kpi.id === 'local_saisies' ||
                            kpi.id === 'import_admis' ||
                            kpi.id === 'export_controle'
                          ) {
                            setCurveMode('volumes');
                          } else if (
                            kpi.id === 'inspections_partielles' ||
                            kpi.id === 'certificats_total' ||
                            kpi.id === 'prelevements_total'
                          ) {
                            setCurveMode('controls');
                          } else if (kpi.metricId) {
                            setCurveMode('indicator');
                            update({ metric: kpi.metricId });
                          }
                        }}
                        className={`group text-left bg-white rounded-xl border transition-all overflow-hidden ${
                          isSelected
                            ? 'border-sky-700 ring-1 ring-sky-700/20 shadow-sm'
                            : 'border-slate-200/90 hover:border-slate-300 hover:shadow-sm'
                        }`}
                      >
                        <div
                          className="h-1 w-full"
                          style={{ backgroundColor: accent }}
                          aria-hidden="true"
                        />
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 truncate">
                                {kpi.category}
                              </p>
                              <p className="text-xs font-semibold text-navy leading-snug mt-0.5 line-clamp-1">
                                {kpi.shortLabel}
                              </p>
                            </div>
                            <Sparkline values={kpi.sparkline} color={accent} />
                          </div>
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="text-xl font-bold tracking-tight text-navy tabular-nums">
                                {formatDppaValue(kpi.current, kpi.kind)}
                              </span>
                              <span className="text-xs font-medium text-slate-500">
                                {kpi.unit}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums shrink-0 ${
                                isPositive === true
                                  ? 'text-emerald-700'
                                  : isPositive === false
                                    ? 'text-rose-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {kpi.delta > 0 ? (
                                <ArrowUpRight size={13} aria-hidden="true" />
                              ) : kpi.delta < 0 ? (
                                <ArrowDownRight size={13} aria-hidden="true" />
                              ) : (
                                <Minus size={12} aria-hidden="true" />
                              )}
                              {formatVariationLabel(kpi.current, kpi.previous, pct)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Trend SVG Chart */}
              {(() => {
                const { periods, results, indicators, metric, bi } = analysis;
                const activeField = indicators.find((i) => i.id === metric);
                const series =
                  curveMode === 'volumes'
                    ? [
                        {
                          id: 'local',
                          name: 'Marché local & Halles (T)',
                          values: bi.volumesTrend.map((v) => v.localInspecteT),
                          color: '#0369A1',
                          kind: 'decimal' as const,
                        },
                        {
                          id: 'import',
                          name: 'Importations admises (T)',
                          values: bi.volumesTrend.map((v) => v.importT),
                          color: '#0B6E69',
                          kind: 'decimal' as const,
                        },
                        {
                          id: 'export',
                          name: 'Exportations contrôlées (T)',
                          values: bi.volumesTrend.map((v) => v.exportT),
                          color: '#D97706',
                          kind: 'decimal' as const,
                        },
                      ]
                    : curveMode === 'controls'
                      ? [
                          {
                            id: 'insp',
                            name: 'Inspections partielles (VII)',
                            values: bi.volumesTrend.map(
                              (v) => v.inspectionsPartielles,
                            ),
                            color: '#0369A1',
                            kind: 'integer' as const,
                          },
                          {
                            id: 'certs',
                            name: 'Certificats sanitaires (IX)',
                            values: bi.volumesTrend.map((v) => v.certificats),
                            color: '#0B6E69',
                            kind: 'integer' as const,
                          },
                          {
                            id: 'prelev',
                            name: 'Prélèvements officiels (VIII)',
                            values: bi.volumesTrend.map((v) => v.prelevements),
                            color: '#D97706',
                            kind: 'integer' as const,
                          },
                        ]
                      : activeField
                        ? results.map((group, idx) => ({
                            id: group.id,
                            name: group.name,
                            values: group.trend.map(
                              (p) => p.values[metric] ?? 0,
                            ),
                            color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
                            kind: activeField.kind,
                          }))
                        : [];

                const allVals = series.flatMap((s) => s.values);
                const maxY = niceMax(Math.max(0, ...allVals));
                const svgW = 860;
                const svgH = 280;
                const padL = 74;
                const padR = 24;
                const padT = 20;
                const padB = 36;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;
                const xAt = (i: number) =>
                  periods.length <= 1
                    ? padL + plotW / 2
                    : padL + (plotW * i) / (periods.length - 1);
                const yAt = (v: number) =>
                  padT + plotH - (plotH * Math.max(0, v)) / (maxY || 1);

                return (
                  <article className="panel space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3
                          id={chartTitleId}
                          className="text-base font-bold text-navy flex items-center gap-2"
                        >
                          <Activity size={17} className="text-sky-700" />
                          Évolution temporelle DPPA
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {curveMode === 'volumes'
                            ? 'Tonnages inspectés au marché local, importés et exportés (en T)'
                            : curveMode === 'controls'
                              ? 'Inspections partielles, certificats sanitaires et prélèvements'
                              : activeField?.label ||
                                'Indicateur DPPA sélectionné'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            ['volumes', 'Volumes PP (T)'],
                            ['controls', 'Contrôles & Certificats'],
                            ['indicator', 'Indicateur ciblé'],
                          ] as const
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setCurveMode(id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              curveMode === id
                                ? 'bg-sky-800 text-white border-sky-800'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                        {curveMode === 'indicator' && (
                          <select
                            aria-label="Indicateur DPPA"
                            className="text-xs border rounded-lg px-2.5 py-1.5"
                            value={metric}
                            onChange={(e) => update({ metric: e.target.value })}
                          >
                            {indicators.map((ind) => (
                              <option key={ind.id} value={ind.id}>
                                {ind.rubric} · {ind.label}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="inline-flex items-center gap-1 border rounded-lg px-2 py-1 text-xs">
                          <button
                            type="button"
                            className={
                              filters.trend === 'months'
                                ? 'font-bold text-sky-800'
                                : 'text-slate-500'
                            }
                            onClick={() => update({ trend: 'months' })}
                          >
                            12 mois
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            className={
                              filters.trend === 'years'
                                ? 'font-bold text-sky-800'
                                : 'text-slate-500'
                            }
                            onClick={() => update({ trend: 'years' })}
                          >
                            Pluriannuel
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs">
                      {series.map((s) => (
                        <span
                          key={s.id}
                          className="inline-flex items-center gap-1.5 font-medium text-slate-700"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          {s.name}
                        </span>
                      ))}
                    </div>

                    <div className="overflow-x-auto">
                      <svg
                        className="min-w-[620px] w-full"
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        aria-labelledby={chartTitleId}
                        onPointerLeave={() => setHoverIdx(null)}
                      >
                        {[0, 1, 2, 3, 4].map((grid) => {
                          const v = (maxY * grid) / 4;
                          const yy = yAt(v);
                          return (
                            <g key={grid}>
                              <line
                                x1={padL}
                                x2={svgW - padR}
                                y1={yy}
                                y2={yy}
                                stroke={grid === 0 ? '#94A3B8' : '#E2E8F0'}
                                strokeDasharray={grid > 0 ? '4 3' : undefined}
                              />
                              <text
                                x={padL - 10}
                                y={yy + 4}
                                textAnchor="end"
                                fill="#475569"
                                fontSize={11}
                              >
                                {fmtAxis(v)}
                              </text>
                            </g>
                          );
                        })}

                        {periods.map((p, i) => (
                          <text
                            key={p.label}
                            x={xAt(i)}
                            y={padT + plotH + 22}
                            textAnchor="middle"
                            fontSize={11}
                            fontWeight={hoverIdx === i ? 700 : 500}
                            fill={hoverIdx === i ? '#0F2D47' : '#475569'}
                          >
                            {filters.trend === 'months'
                              ? p.label.slice(0, 3)
                              : p.label}
                          </text>
                        ))}

                        {series.map((s) => {
                          const pts = s.values.map((v, i) => ({
                            x: xAt(i),
                            y: yAt(v ?? 0),
                            v: v ?? 0,
                          }));
                          const d = pts
                            .map(
                              (pt, i) =>
                                `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
                            )
                            .join(' ');
                          return (
                            <g key={s.id}>
                              {pts.length > 1 && (
                                <path
                                  d={d}
                                  fill="none"
                                  stroke={s.color}
                                  strokeWidth={2.5}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}
                              {pts.map((pt, i) => (
                                <circle
                                  key={i}
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={hoverIdx === i ? 5 : 3.2}
                                  fill={s.color}
                                  stroke="#fff"
                                  strokeWidth={1.5}
                                >
                                  <title>
                                    {s.name} · {periods[i]?.label} :{' '}
                                    {formatDppaValue(pt.v, s.kind)}
                                  </title>
                                </circle>
                              ))}
                            </g>
                          );
                        })}

                        {periods.map((p, i) => {
                          const slotW = plotW / Math.max(1, periods.length);
                          return (
                            <rect
                              key={p.label}
                              x={Math.max(padL, xAt(i) - slotW / 2)}
                              y={padT}
                              width={slotW}
                              height={plotH}
                              fill="transparent"
                              onPointerEnter={() => setHoverIdx(i)}
                            />
                          );
                        })}
                      </svg>
                    </div>
                  </article>
                );
              })()}

              {/* Export Destinations + Top Entities */}
              <div className="grid gap-5 lg:grid-cols-2">
                <article className="panel space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-navy flex items-center gap-2">
                      <Globe size={17} className="text-sky-700" />
                      Exportations par destination (Section VI)
                    </h3>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      Total :{' '}
                      {formatDppaValue(
                        analysis.bi.dppa.current.totals.exportDestinationsT,
                        'decimal',
                      )}{' '}
                      T
                    </span>
                  </div>
                  {(() => {
                    const dests = [...analysis.bi.destinationsSummary].sort(
                      (a, b) => b.totalTonnes - a.totalTonnes,
                    );
                    const maxDest = Math.max(
                      1,
                      ...dests.map((d) => d.totalTonnes),
                    );
                    return (
                      <div className="space-y-2.5">
                        {dests.map((d) => (
                          <div key={d.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-navy">
                                {d.label}
                              </span>
                              <span className="tabular-nums text-slate-600">
                                <strong className="text-navy">
                                  {formatDppaValue(d.totalTonnes, 'decimal')} T
                                </strong>{' '}
                                · {formatDppaValue(d.totalCerts, 'integer')} CSE
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-sky-700"
                                style={{
                                  width: `${Math.min(100, (d.totalTonnes / maxDest) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </article>

                {analysis.bi.topEntities.length > 0 && (
                  <article className="panel space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-navy">
                        Classement des{' '}
                        {analysis.bi.topEntitiesKind === 'region'
                          ? 'Directions régionales'
                          : 'Services'}
                      </h3>
                      <div className="flex gap-1">
                        {(
                          [
                            ['volumes', 'Volumes (T)'],
                            ['inspections', 'Inspections'],
                            ['coverage', 'Couverture %'],
                          ] as const
                        ).map(([id, lbl]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setRankMetric(id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                              rankMetric === id
                                ? 'bg-sky-800 text-white border-sky-800'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {[...analysis.bi.topEntities]
                        .sort((a, b) => {
                          if (rankMetric === 'volumes')
                            return (
                              b.localInspecteT +
                              b.importExportT -
                              (a.localInspecteT + a.importExportT)
                            );
                          if (rankMetric === 'inspections')
                            return (
                              b.inspectionsPartielles - a.inspectionsPartielles
                            );
                          return b.coverageRate - a.coverageRate;
                        })
                        .slice(0, 12)
                        .map((item) => {
                          const val =
                            rankMetric === 'volumes'
                              ? item.localInspecteT + item.importExportT
                              : rankMetric === 'inspections'
                                ? item.inspectionsPartielles
                                : item.coverageRate;
                          const label =
                            rankMetric === 'volumes'
                              ? `${formatDppaValue(val, 'decimal')} T`
                              : rankMetric === 'inspections'
                                ? `${formatDppaValue(val, 'integer')} visites`
                                : `${val} %`;
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 text-xs border-b border-slate-100 pb-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-navy truncate">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {item.validated}/{item.expected} validés (
                                  {item.coverageRate} %)
                                </p>
                              </div>
                              <strong className="tabular-nums text-sky-900 shrink-0">
                                {label}
                              </strong>
                            </div>
                          );
                        })}
                    </div>
                  </article>
                )}
              </div>

              {/* Multi-parameter DPPA BI Explorer */}
              <article className="panel space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-navy flex items-center gap-2">
                      <SlidersHorizontal size={17} className="text-sky-700" />
                      Explorateur multi-paramètres DPPA
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Comparez plusieurs indicateurs DPPA en courbe ou barres
                      (séries combinées ou panneaux séparés)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filtrer les indicateurs par section DPPA"
                      className="text-xs border rounded-lg px-2.5 py-1.5"
                      value={explorerRubric}
                      onChange={(e) => setExplorerRubric(e.target.value)}
                    >
                      <option value="ALL">Toutes sections DPPA</option>
                      {DPPA_RUBRIC_DEFS.map((def) => (
                        <option key={def.id} value={def.id}>
                          {def.sectionCode} · {def.shortTitle}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setExplorerChartKind((k) =>
                          k === 'line' ? 'bar' : 'line',
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center gap-1"
                    >
                      <BarChart3 size={13} />
                      {explorerChartKind === 'line' ? 'Courbes' : 'Barres'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          layout:
                            filters.layout === 'separate'
                              ? 'combined'
                              : 'separate',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center gap-1"
                    >
                      {filters.layout === 'separate' ? (
                        <Grid2x2 size={13} />
                      ) : (
                        <Columns2 size={13} />
                      )}
                      {filters.layout === 'separate'
                        ? 'Graphiques séparés'
                        : 'Combinés'}
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto border rounded-xl p-3">
                  {analysis.indicators
                    .filter(
                      (ind) =>
                        explorerRubric === 'ALL' ||
                        ind.rubric === explorerRubric,
                    )
                    .map((ind) => {
                      const active = selectedExplorerIds.includes(ind.id);
                      return (
                        <button
                          key={ind.id}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? selectedExplorerIds.filter((x) => x !== ind.id)
                              : [...selectedExplorerIds, ind.id].slice(0, 6);
                            update({ metrics: next });
                          }}
                          className={`text-left text-xs px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'border-sky-700 bg-sky-50 text-sky-950 font-semibold'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">
                            <span className="text-[10px] text-slate-500 mr-1">
                              {ind.rubric}
                            </span>
                            {ind.label}
                          </span>
                          {active && (
                            <Check
                              size={13}
                              className="text-sky-700 shrink-0"
                            />
                          )}
                        </button>
                      );
                    })}
                </div>

                {selectedExplorerIds.length > 0 && (
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Indicateur DPPA</th>
                          {analysis.results.map((g) => (
                            <th key={g.id} className="text-right">
                              {g.name} (Actuel / Préc.)
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedExplorerIds.map((id) => {
                          const meta = dppaMetrics.get(id);
                          const kind = meta?.kind ?? 'decimal';
                          return (
                            <tr key={id}>
                              <th scope="row">
                                <span className="text-xs text-slate-500 mr-1.5">
                                  {meta?.rubric}
                                </span>
                                {meta?.label ?? id}
                              </th>
                              {analysis.results.map((g) => {
                                const now = g.current.values[id] ?? null;
                                const prev = g.previous.values[id] ?? null;
                                return (
                                  <td
                                    key={g.id}
                                    className="text-right tabular-nums"
                                  >
                                    <b className="text-navy">
                                      {formatDppa(now, kind, meta?.unit)}
                                    </b>
                                    <div className="text-[11px] text-slate-500">
                                      Préc. :{' '}
                                      {formatDppa(prev, kind, meta?.unit)}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            </div>
          )}

          {/* TAB 2: Official DPPA Synthesis */}
          {activeTab === 'dppa' && (
            <div className="space-y-5">
              <article className="panel space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-navy">
                      Indicateurs DPPA — Synthèse officielle ({analysis.period})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Périmètre : {analysis.bi.scopeLabel} · Comparaison vs{' '}
                      {filters.mode === 'year'
                        ? 'année précédente'
                        : 'mois précédent'}
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-slate-600 tabular-nums">
                    Rappels/Retraits (III) :{' '}
                    <strong className="text-navy">
                      {analysis.bi.dppa.current.recallsCount}
                    </strong>{' '}
                    opérations ·{' '}
                    <strong className="text-navy">
                      {formatDppaValue(
                        analysis.bi.dppa.current.recallsTotalQty,
                        'decimal',
                      )}{' '}
                      T
                    </strong>
                  </div>
                </div>

                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Section</th>
                        <th>Indicateur du contrôle sanitaire DPPA</th>
                        <th className="text-right">Actuel</th>
                        <th className="text-right">Précédent</th>
                        <th className="text-right">Écart</th>
                        <th className="text-right">Variation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.bi.dppa.current.indicators.map((item, idx) => {
                        const prev =
                          analysis.bi.dppa.previous.indicators[idx]?.value ?? 0;
                        const delta = item.value - prev;
                        const pct = formatDeltaPct(item.value, prev);
                        return (
                          <tr
                            key={idx}
                            className={
                              item.isTotal ? 'font-semibold bg-slate-50' : ''
                            }
                          >
                            <td>{item.section}</td>
                            <td>{item.label}</td>
                            <td className="text-right tabular-nums font-semibold">
                              {formatDppa(item.value, item.kind, item.unit)}
                            </td>
                            <td className="text-right tabular-nums text-slate-600">
                              {formatDppa(prev, item.kind, item.unit)}
                            </td>
                            <td className="text-right tabular-nums">
                              {delta > 0 ? '+' : ''}
                              {formatDppa(delta, item.kind)}
                            </td>
                            <td
                              className={`text-right tabular-nums font-semibold ${
                                pct == null
                                  ? 'text-slate-400'
                                  : pct > 0
                                    ? 'text-emerald-700'
                                    : pct < 0
                                      ? 'text-rose-700'
                                      : 'text-slate-500'
                              }`}
                            >
                              {formatVariationLabel(item.value, prev, pct)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="panel space-y-4">
                <h3 className="text-lg font-bold text-navy">
                  Exportations selon les destinations (Section VI)
                </h3>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Destination</th>
                        <th className="text-right">PP (T)</th>
                        <th className="text-right">CSE PP</th>
                        <th className="text-right">Sous-prod. (T)</th>
                        <th className="text-right">CSE SPP</th>
                        <th className="text-right">Aquaculture (T)</th>
                        <th className="text-right">CSE Aq.</th>
                        <th className="text-right">Total (T)</th>
                        <th className="text-right">Total CSE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.bi.dppa.current.destinations.map((dest) => (
                        <tr key={dest.id}>
                          <th scope="row">{dest.label}</th>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.ppTonnes, 'decimal')}
                          </td>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.ppCerts, 'integer')}
                          </td>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.sppTonnes, 'decimal')}
                          </td>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.sppCerts, 'integer')}
                          </td>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.aqTonnes, 'decimal')}
                          </td>
                          <td className="text-right tabular-nums">
                            {formatDppaValue(dest.aqCerts, 'integer')}
                          </td>
                          <td className="text-right tabular-nums font-bold">
                            {formatDppaValue(dest.totalTonnes, 'decimal')}
                          </td>
                          <td className="text-right tabular-nums font-bold">
                            {formatDppaValue(dest.totalCerts, 'integer')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="panel space-y-4">
                <h3 className="text-lg font-bold text-navy">
                  Suivi sanitaire des établissements (Section VII)
                </h3>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Type d&apos;établissement</th>
                        <th className="text-right">Inspections partielles</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.bi.dppa.current.establishments.map((est) => (
                        <tr key={est.key}>
                          <th scope="row">{est.label}</th>
                          <td className="text-right tabular-nums font-semibold">
                            {formatDppaValue(
                              est.inspectionsPartielles,
                              'integer',
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            </div>
          )}

          {/* TAB 3: Operational Transmission Tracking */}
          {activeTab === 'suivi' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  {
                    label: 'Rapports attendus',
                    value: analysis.operational.expected,
                    tone: 'text-navy',
                  },
                  {
                    label: 'Rapports transmis',
                    value: analysis.operational.transmitted,
                    tone: 'text-sky-700',
                  },
                  {
                    label: 'Validés',
                    value: analysis.operational.validated,
                    tone: 'text-emerald-700',
                  },
                  {
                    label: 'En attente de visa',
                    value: analysis.operational.pending,
                    tone: 'text-amber-700',
                  },
                  {
                    label: 'En correction',
                    value: analysis.operational.correction,
                    tone: 'text-rose-700',
                  },
                ].map((card) => (
                  <div key={card.label} className="panel py-4">
                    <p className="text-xs font-semibold text-slate-500">
                      {card.label}
                    </p>
                    <p
                      className={`text-2xl font-bold tabular-nums mt-1 ${card.tone}`}
                    >
                      {card.value}
                    </p>
                  </div>
                ))}
              </div>

              <article className="panel space-y-3">
                <h3 className="text-base font-bold text-navy">
                  Couverture DPPA par Direction régionale
                </h3>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Direction régionale</th>
                        <th className="text-right">Attendus</th>
                        <th className="text-right">Transmis</th>
                        <th className="text-right">Taux</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.operational.regions.map((r) => {
                        const rate = r.expected
                          ? Math.round((r.transmitted / r.expected) * 100)
                          : 0;
                        return (
                          <tr key={r.id}>
                            <th scope="row">{r.name}</th>
                            <td className="text-right tabular-nums">
                              {r.expected}
                            </td>
                            <td className="text-right tabular-nums">
                              {r.transmitted}
                            </td>
                            <td className="text-right tabular-nums font-semibold">
                              {rate} %
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>

              {analysis.operational.toReview.length > 0 && (
                <article className="panel space-y-3">
                  <h3 className="text-base font-bold text-navy">
                    Rapports DPPA à traiter ({analysis.operational.toReview.length})
                  </h3>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Direction régionale</th>
                          <th>Service</th>
                          <th>Mois</th>
                          <th>Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.operational.toReview.map((item) => (
                          <tr
                            key={`${item.serviceId}-${item.month}-${item.status}`}
                          >
                            <td>{item.region}</td>
                            <td>{item.service}</td>
                            <td className="tabular-nums">
                              {months[item.month - 1] ?? item.month}
                            </td>
                            <td>
                              <span className={`badge ${item.status}`}>
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              )}
            </div>
          )}

          {/* TAB 4: Detailed Rubric Drill-Down */}
          {activeTab === 'rubrics' && (
            <div className="panel space-y-3">
              <div>
                <h3 className="font-bold text-navy text-lg">
                  Rapports détaillés par rubrique DPPA ·{' '}
                  {analysis.bi.scopeLabel}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Écart par rapport{' '}
                  {filters.mode === 'year'
                    ? 'à l’année précédente'
                    : 'au mois précédent'}
                  . Cliquez sur un indicateur pour afficher sa courbe dédiée.
                </p>
              </div>
              {Object.entries(dppaRubricLabels)
                .filter(
                  ([id]) =>
                    !filters.rubrics.length || filters.rubrics.includes(id),
                )
                .map(([id, label]) => {
                  const indicators = analysis.indicators.filter(
                    (field) =>
                      field.rubric === id &&
                      analysis.results.some(
                        (group) =>
                          group.current.values[field.id] != null ||
                          group.previous.values[field.id] != null,
                      ),
                  );
                  return (
                    <details key={id} className="border rounded-xl p-3">
                      <summary className="cursor-pointer font-medium">
                        <span className="inline-flex items-center gap-2">
                          <RubricIcon id={id} />
                          {id} · {label}
                        </span>{' '}
                        <span className="text-sm text-slate-500">
                          ({indicators.length})
                        </span>
                      </summary>
                      {!indicators.length ? (
                        <p className="text-sm mt-3 text-slate-600">
                          Aucune valeur validée pour cette période ou la
                          précédente.
                        </p>
                      ) : (
                        <div className="scroll mt-3">
                          <table>
                            <thead>
                              <tr>
                                <th>Indicateur</th>
                                {analysis.results.map((group) => (
                                  <th key={group.id}>{group.name}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {indicators.map((field) => (
                                <tr key={field.id}>
                                  <th scope="row" className="min-w-56">
                                    <button
                                      type="button"
                                      className="text-left hover:underline text-sky-800"
                                      onClick={() => {
                                        update({
                                          metric: field.id,
                                          metrics: [field.id],
                                        });
                                        setCurveMode('indicator');
                                        setActiveTab('bi');
                                      }}
                                    >
                                      {field.label}
                                    </button>
                                  </th>
                                  {analysis.results.map((group) => {
                                    const now = group.current.values[field.id];
                                    const prev =
                                      group.previous.values[field.id];
                                    const delta =
                                      now == null || prev == null
                                        ? null
                                        : field.kind === 'integer'
                                          ? Math.round(now - prev)
                                          : Math.round((now - prev) * 100) / 100;
                                    const pct = formatDeltaPct(now, prev);
                                    return (
                                      <td key={group.id} className="min-w-36">
                                        <b className="tabular-nums">
                                          {formatDppa(
                                            now,
                                            field.kind,
                                            field.unit,
                                          )}
                                        </b>
                                        {prev != null && (
                                          <div className="text-xs text-slate-600 tabular-nums">
                                            Préc.{' '}
                                            {formatDppa(
                                              prev,
                                              field.kind,
                                              field.unit,
                                            )}
                                          </div>
                                        )}
                                        {delta != null && (
                                          <div className="text-xs text-slate-600 tabular-nums">
                                            Écart {delta > 0 ? '+' : ''}
                                            {formatDppa(delta, field.kind)}
                                            {pct != null
                                              ? ` (${pct > 0 ? '+' : ''}${pct} %)`
                                              : ''}
                                          </div>
                                        )}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </details>
                  );
                })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
