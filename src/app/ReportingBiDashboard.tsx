'use client';

import { useId, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  ChevronDown,
  Clock3,
  Layers,
  MapPin,
  Minus,
  Scale,
  TrendingUp,
} from 'lucide-react';
import {
  format,
  formatDeltaPct,
  formatVariationLabel,
  type Analysis,
  type BiKpi,
  type Filters,
} from '@/lib/analytics';
import ReportingBiExplorer from './ReportingBiExplorer';

const SERIES_PALETTE = [
  '#0B6E69',
  '#1D4ED8',
  '#D97706',
  '#BE123C',
  '#4F46E5',
  '#0F766E',
  '#334155',
  '#7C3AED',
];

const TONE_ACCENT: Record<BiKpi['tone'], string> = {
  navy: '#0F2D47',
  teal: '#0B6E69',
  blue: '#1D4ED8',
  amber: '#D97706',
  rose: '#BE123C',
  emerald: '#059669',
};

function fmtCompact(val: number): string {
  return new Intl.NumberFormat('fr-FR', {
    notation: Math.abs(val) >= 100000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(val) >= 100000 ? 1 : 0,
  }).format(Math.round(val));
}

function fmtPct(pct: number | null): string {
  if (pct == null) return '—';
  if (pct > 999) return '> +999 %';
  if (pct < -999) return '< -999 %';
  return `${pct > 0 ? '+' : ''}${pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

function niceMax(raw: number): number {
  if (raw <= 0) return 4;
  const stepRaw = raw / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return niceNorm * pow * 4;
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

type CurveMode = 'volumes' | 'controls' | 'indicator';
type RankMetric = 'volumes' | 'sorties' | 'coverage';

export default function ReportingBiDashboard({
  analysis,
  filters,
  onUpdateFilters,
  yearOptions,
  forcedCurveMode,
  onClearForcedMode,
}: {
  analysis: Analysis;
  filters: Filters;
  onUpdateFilters: (changes: Partial<Filters>) => void;
  yearOptions?: number[];
  forcedCurveMode?: CurveMode | null;
  onClearForcedMode?: () => void;
}) {
  const { bi, periods, results, indicators, metric } = analysis;
  const hasBiVolumes = bi.volumesTrend.some(
    (pt) => pt.localControleT > 0 || pt.importT > 0 || pt.exportT > 0,
  );
  const [curveMode, setCurveMode] = useState<CurveMode>(
    hasBiVolumes ? 'volumes' : 'indicator',
  );
  const [selectedKpiId, setSelectedKpiId] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [comboHoverIdx, setComboHoverIdx] = useState<number | null>(null);
  const [rankMetric, setRankMetric] = useState<RankMetric>('volumes');
  const [showTrendTable, setShowTrendTable] = useState(false);
  const chartTitleId = useId();
  const comboTitleId = useId();

  const activeCurveMode = forcedCurveMode ?? curveMode;
  const activeField = indicators.find((item) => item.id === metric);

  const handleSelectKpi = (kpi: BiKpi) => {
    setSelectedKpiId(kpi.id);
    onClearForcedMode?.();
    if (
      kpi.id === 'local_controle' ||
      kpi.id === 'local_saisies' ||
      kpi.id === 'import_t' ||
      kpi.id === 'export_t'
    ) {
      setCurveMode('volumes');
    } else if (
      kpi.id === 'sorties' ||
      kpi.id === 'etab_inspections' ||
      kpi.id === 'agrements' ||
      kpi.id === 'pcps'
    ) {
      setCurveMode('controls');
    } else if (
      kpi.metricId &&
      indicators.some((item) => item.id === kpi.metricId)
    ) {
      setCurveMode('indicator');
      onUpdateFilters({ metric: kpi.metricId });
    }
  };

  // Build active chart series
  type PlotSeries = {
    id: string;
    name: string;
    values: (number | null)[];
    color: string;
    unit?: string;
  };
  let plotSeries: PlotSeries[] = [];
  let plotPercent = false;
  let plotSubtitle = '';

  if (activeCurveMode === 'volumes') {
    plotSubtitle = `Volumes PAOA contrôlés, importés et exportés (en tonnes) · ${bi.scopeLabel}`;
    plotSeries = [
      {
        id: 'local',
        name: 'Marché local contrôlé (t)',
        values: bi.volumesTrend.map((v) => v.localControleT),
        color: '#0B6E69',
        unit: 't',
      },
      {
        id: 'import',
        name: 'Importations (t)',
        values: bi.volumesTrend.map((v) => v.importT),
        color: '#1D4ED8',
        unit: 't',
      },
      {
        id: 'export',
        name: 'Exportations (t)',
        values: bi.volumesTrend.map((v) => v.exportT),
        color: '#D97706',
        unit: 't',
      },
    ];
  } else if (activeCurveMode === 'controls') {
    plotSubtitle = `Activités d’inspection, évaluations II.A et analyses PCPS · ${bi.scopeLabel}`;
    plotSeries = [
      {
        id: 'sorties',
        name: 'Sorties de contrôle',
        values: bi.volumesTrend.map((v) => v.sorties),
        color: '#0B6E69',
      },
      {
        id: 'inspections',
        name: 'Évaluations & Inspections (II.A)',
        values: bi.volumesTrend.map((v) => v.inspections),
        color: '#1D4ED8',
      },
      {
        id: 'pcps',
        name: 'Prélèvements PCPS',
        values: bi.volumesTrend.map((v) => v.pcps),
        color: '#D97706',
      },
    ];
  } else {
    plotPercent = activeField?.percent ?? false;
    plotSubtitle = activeField
      ? `${activeField.rubric} · ${activeField.label}`
      : 'Sélectionnez un indicateur du canevas';
    plotSeries = activeField
      ? results.map((group, idx) => ({
          id: group.id,
          name: group.name,
          values: group.trend.map((p) => p.values[metric]),
          color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
        }))
      : [];
  }

  const allPlotVals = plotSeries.flatMap((s) =>
    s.values.filter((v): v is number => v != null),
  );
  const maxY = plotPercent ? 100 : niceMax(Math.max(0, ...allPlotVals));
  const svgW = 860;
  const svgH = 290;
  const padL = 74;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const xAt = (i: number) =>
    periods.length <= 1
      ? padL + plotW / 2
      : padL + (plotW * i) / (periods.length - 1);
  const yAt = (v: number) =>
    padT + plotH - (plotH * Math.max(0, v)) / (maxY || 1);

  const activeHoverIdx =
    hoverIdx != null && hoverIdx < periods.length ? hoverIdx : null;

  // Sector bars data
  const activeSectors = bi.establishmentSectors.filter(
    (s) =>
      s.evaluations > 0 ||
      s.inspections > 0 ||
      s.agrements > 0 ||
      s.suspensions > 0,
  );
  const sectorsToRender = activeSectors.length
    ? activeSectors
    : bi.establishmentSectors.slice(0, 6);
  const maxSectorVal = Math.max(
    1,
    ...sectorsToRender.map((s) => Math.max(s.evaluations, s.inspections)),
  );

  // Ranking data
  const rankedEntities = [...bi.topEntities].sort((a, b) => {
    if (rankMetric === 'volumes')
      return b.controleT + b.importExportT - (a.controleT + a.importExportT);
    if (rankMetric === 'sorties')
      return b.sorties + b.inspections - (a.sorties + a.inspections);
    return b.coverageRate - a.coverageRate;
  });
  const rankValue = (e: (typeof rankedEntities)[number]) =>
    rankMetric === 'volumes'
      ? e.controleT + e.importExportT
      : rankMetric === 'sorties'
        ? e.sorties + e.inspections
        : e.coverageRate;
  const maxRankVal =
    rankMetric === 'coverage'
      ? 100
      : Math.max(1, ...rankedEntities.map(rankValue));

  // Combo chart (Monthly Transmissions + Monthly Field Sorties)
  const monthCols = analysis.operational.byMonth;
  const maxCols = Math.max(1, ...monthCols.map((m) => m.count));
  const monthSorties =
    filters.trend === 'months'
      ? monthCols.map(
          (_, idx) =>
            bi.volumesTrend.find((v) => v.month === idx + 1)?.sorties ?? null,
        )
      : monthCols.map(() => null);
  const maxSortiesLine = Math.max(
    1,
    ...monthSorties.filter((v): v is number => v != null),
  );

  return (
    <div className="space-y-5">
      {/* 1. Executive Power BI KPI Ribbon */}
      <section aria-label="Indicateurs clés de performance DPA">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-teal" aria-hidden="true" />
            <h3 className="text-base font-bold text-navy">
              Synthèse exécutive · {bi.scopeLabel}
            </h3>
          </div>
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            Couverture : <strong className="text-navy">{format(bi.validatedCount)}/{format(bi.expectedCount)}</strong> rapports validés ({bi.coverageRate} %) · Comparaison vs{' '}
            {filters.mode === 'year' ? 'année précédente' : 'mois précédent'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {bi.kpis.map((kpi) => {
            const accent = TONE_ACCENT[kpi.tone];
            const isSelected = selectedKpiId === kpi.id;
            const isPositive =
              kpi.delta === 0
                ? null
                : kpi.id === 'local_saisies'
                  ? kpi.delta < 0
                  : kpi.delta > 0;
            return (
              <button
                key={kpi.id}
                type="button"
                onClick={() => handleSelectKpi(kpi)}
                className={`group text-left bg-white rounded-xl border transition-all overflow-hidden ${
                  isSelected
                    ? 'border-navy ring-1 ring-navy/20 shadow-sm'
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
                      <span className="text-2xl font-bold tracking-tight text-navy tabular-nums">
                        {fmtCompact(kpi.current)}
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
                      {formatVariationLabel(
                        kpi.current,
                        kpi.previous,
                        kpi.deltaPct,
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 tabular-nums">
                    <span>Précédent : {fmtCompact(kpi.previous)}</span>
                    <span>
                      Écart : {kpi.delta > 0 ? '+' : ''}
                      {fmtCompact(kpi.delta)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1.5 Interactive Power BI Multi-Parameter Explorer */}
      <ReportingBiExplorer
        division="DPA"
        analysis={analysis}
        filters={filters}
        onUpdateFilters={onUpdateFilters}
        yearOptions={yearOptions}
      />

      {/* 2. Primary Interactive Power BI Trend Curve */}
      <article className="panel space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-navy flex items-center gap-2 text-base">
              <Activity size={18} className="text-teal" aria-hidden="true" />
              Courbes d’évolution analytique
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{plotSubtitle}</p>
          </div>
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
            role="tablist"
            aria-label="Mode de courbe BI"
          >
            {(
              [
                ['volumes', 'Volumes PAOA (t)'],
                ['controls', 'Contrôles & PCPS'],
                ['indicator', 'Indicateur du canevas'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeCurveMode === id}
                onClick={() => {
                  onClearForcedMode?.();
                  setCurveMode(id);
                }}
                className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                  activeCurveMode === id
                    ? 'bg-navy text-white shadow-xs'
                    : 'text-slate-600 hover:text-navy'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Slicer bar for frequency / indicator (NO search box!) */}
        <div className="vetra-scope-bar is-reporting">
          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <Clock3 size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Fréquence</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Fréquence"
                  className="vetra-scope-select"
                  value={filters.trend}
                  onChange={(e) => {
                    const nextTrend = e.target.value as Filters['trend'];
                    onUpdateFilters({
                      trend: nextTrend,
                      compareMode:
                        nextTrend === 'years' ? 'interannual' : 'year',
                      compareMonths: undefined,
                      compareYears: undefined,
                      compareYearScope: undefined,
                    });
                  }}
                >
                  <option value="months">Mois de l’année</option>
                  <option value="years">Évolution annuelle</option>
                </select>
                <ChevronDown
                  size={15}
                  className="vetra-scope-chevron"
                  aria-hidden="true"
                />
              </span>
            </span>
          </label>

          {filters.trend === 'years' && (
            <>
              <span className="vetra-scope-divider" aria-hidden="true" />
              <label className="vetra-scope-field">
                <span className="vetra-scope-icon is-region" aria-hidden="true">
                  <Calendar size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Historique</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Historique"
                      className="vetra-scope-select"
                      value={filters.span}
                      onChange={(e) =>
                        onUpdateFilters({ span: Number(e.target.value) })
                      }
                    >
                      {[3, 5, 10].map((span) => (
                        <option key={span} value={span}>
                          {span} ans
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

          {activeCurveMode === 'indicator' && (
            <>
              <span className="vetra-scope-divider" aria-hidden="true" />
              <label className="vetra-scope-field is-service">
                <span className="vetra-scope-icon is-region" aria-hidden="true">
                  <BarChart3 size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Indicateur</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Indicateur"
                      className="vetra-scope-select"
                      value={analysis.metric}
                      disabled={!analysis.indicators.length}
                      onChange={(e) =>
                        onUpdateFilters({ metric: e.target.value })
                      }
                    >
                      {!analysis.metric && (
                        <option value="">Aucun indicateur</option>
                      )}
                      {analysis.indicators.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.rubric} · {item.label}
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
        </div>

        {/* Live Power BI Hover Readout Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-xs">
          <span className="font-semibold text-navy">
            {activeHoverIdx != null
              ? `Période inspectée : ${periods[activeHoverIdx].label}`
              : 'Survolez la courbe pour inspecter les valeurs détaillées'}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {plotSeries.map((s) => {
              const val =
                activeHoverIdx != null ? s.values[activeHoverIdx] : null;
              const prev =
                activeHoverIdx != null && activeHoverIdx > 0
                  ? s.values[activeHoverIdx - 1]
                  : null;
              const pct = formatDeltaPct(val, prev);
              return (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1.5 tabular-nums"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-slate-600">{s.name}</span>
                  {activeHoverIdx != null && (
                    <>
                      <strong className="text-navy">
                        {format(val, plotPercent)}
                      </strong>
                      {pct != null && (
                        <span
                          className={
                            pct >= 0
                              ? 'text-emerald-700 font-semibold'
                              : 'text-rose-700 font-semibold'
                          }
                        >
                          ({fmtPct(pct)})
                        </span>
                      )}
                    </>
                  )}
                </span>
              );
            })}
          </div>
        </div>

        {!allPlotVals.length ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Aucune donnée validée pour tracer cette courbe sur la période
            sélectionnée.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div className="relative min-w-[640px]">
              <svg
                className="w-full block"
                viewBox={`0 0 ${svgW} ${svgH}`}
                role="img"
                aria-labelledby={chartTitleId}
                onPointerMove={(e) => {
                  if (!periods.length) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!rect.width) return;
                  const relX = ((e.clientX - rect.left) / rect.width) * svgW;
                  let best = 0;
                  let bestDist = Infinity;
                  for (let i = 0; i < periods.length; i++) {
                    const dist = Math.abs(xAt(i) - relX);
                    if (dist < bestDist) {
                      bestDist = dist;
                      best = i;
                    }
                  }
                  setHoverIdx(best);
                }}
                onPointerLeave={() => setHoverIdx(null)}
              >
                <title id={chartTitleId}>{plotSubtitle}</title>
                <defs>
                  {plotSeries.slice(0, 1).map((s) => (
                    <linearGradient
                      key={s.id}
                      id="biAreaPrimary"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.18" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                    </linearGradient>
                  ))}
                </defs>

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
                        {fmtCompact(v)}
                        {plotPercent ? ' %' : ''}
                      </text>
                    </g>
                  );
                })}

                {activeHoverIdx != null && (
                  <line
                    x1={xAt(activeHoverIdx)}
                    x2={xAt(activeHoverIdx)}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#0F2D47"
                    strokeOpacity="0.4"
                    strokeDasharray="4 3"
                  />
                )}

                {periods.map((period, idx) => (
                  <text
                    key={period.label}
                    x={xAt(idx)}
                    y={padT + plotH + 22}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={activeHoverIdx === idx ? 700 : 500}
                    fill={activeHoverIdx === idx ? '#0F2D47' : '#475569'}
                  >
                    {filters.trend === 'months'
                      ? period.label.slice(0, 3)
                      : period.label}
                  </text>
                ))}

                {/* Primary area fill */}
                {plotSeries.slice(0, 1).map((s) => {
                  const pts = s.values
                    .map((v, i) => (v != null ? { x: xAt(i), y: yAt(v) } : null))
                    .filter((p): p is { x: number; y: number } => p != null);
                  if (pts.length < 2) return null;
                  const d =
                    `M ${pts[0].x} ${padT + plotH} ` +
                    pts.map((p) => `L ${p.x} ${p.y}`).join(' ') +
                    ` L ${pts[pts.length - 1].x} ${padT + plotH} Z`;
                  return <path key="area" d={d} fill="url(#biAreaPrimary)" />;
                })}

                {/* Lines and markers */}
                {plotSeries.map((s) => {
                  const segments: {
                    x1: number;
                    y1: number;
                    x2: number;
                    y2: number;
                    i: number;
                  }[] = [];
                  s.values.forEach((v, i) => {
                    const prev = i > 0 ? s.values[i - 1] : null;
                    if (v != null && prev != null) {
                      segments.push({
                        x1: xAt(i - 1),
                        y1: yAt(prev),
                        x2: xAt(i),
                        y2: yAt(v),
                        i,
                      });
                    }
                  });
                  return (
                    <g key={s.id}>
                      {segments.map((seg) => (
                        <line
                          key={seg.i}
                          x1={seg.x1}
                          y1={seg.y1}
                          x2={seg.x2}
                          y2={seg.y2}
                          stroke={s.color}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                        />
                      ))}
                      {s.values.map((v, i) => {
                        if (v == null) return null;
                        const active = activeHoverIdx === i;
                        return (
                          <g key={i}>
                            {active && (
                              <circle
                                cx={xAt(i)}
                                cy={yAt(v)}
                                r={9}
                                fill={s.color}
                                fillOpacity="0.16"
                              />
                            )}
                            <circle
                              cx={xAt(i)}
                              cy={yAt(v)}
                              r={active ? 5.5 : 3.5}
                              fill={s.color}
                              stroke="#FFFFFF"
                              strokeWidth={1.6}
                            >
                              <title>
                                {s.name} · {periods[i].label} ·{' '}
                                {format(v, plotPercent)}
                              </title>
                            </circle>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {/* Wide interactive hover zones */}
                {periods.map((p, idx) => {
                  const slotW = plotW / Math.max(1, periods.length);
                  return (
                    <rect
                      key={p.label}
                      x={Math.max(padL, xAt(idx) - slotW / 2)}
                      y={padT}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onPointerEnter={() => setHoverIdx(idx)}
                    />
                  );
                })}
              </svg>

              {activeHoverIdx != null && periods[activeHoverIdx] && (() => {
                const anchorX = xAt(activeHoverIdx);
                const leftPct = (anchorX / svgW) * 100;
                const flipLeft = leftPct > 58;
                return (
                  <div
                    role="status"
                    className="pointer-events-none absolute top-3 z-20 min-w-[210px] max-w-[280px] rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs px-3 py-2.5 shadow-lg text-xs space-y-1.5"
                    style={
                      flipLeft
                        ? { right: `calc(${(100 - leftPct).toFixed(2)}% + 12px)` }
                        : { left: `calc(${leftPct.toFixed(2)}% + 12px)` }
                    }
                  >
                    <div className="font-bold text-navy border-b border-slate-100 pb-1">
                      {periods[activeHoverIdx].label}
                    </div>
                    {plotSeries.map((s) => {
                      const val = s.values[activeHoverIdx];
                      const prev =
                        activeHoverIdx > 0 ? s.values[activeHoverIdx - 1] : null;
                      const pct = formatDeltaPct(val, prev);
                      return (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 tabular-nums"
                        >
                          <span className="inline-flex items-center gap-1.5 text-slate-600 min-w-0 truncate">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="truncate">{s.name}</span>
                          </span>
                          <span className="font-bold text-navy shrink-0">
                            {format(val, plotPercent)}
                            {pct != null && (
                              <span
                                className={`ml-1 text-[10px] font-semibold ${
                                  pct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                ({fmtPct(pct)})
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            className="text-xs font-semibold text-teal hover:underline"
            onClick={() => setShowTrendTable((v) => !v)}
          >
            {showTrendTable
              ? 'Masquer le tableau de la courbe'
              : 'Afficher les valeurs tabulaires de la courbe'}
          </button>
          {showTrendTable && (
            <div className="scroll mt-3">
              <table>
                <thead>
                  <tr>
                    <th>Période</th>
                    {plotSeries.map((s) => (
                      <th key={s.id} className="text-right">
                        {s.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {periods.map((period, idx) => (
                    <tr key={period.label}>
                      <th scope="row">{period.label}</th>
                      {plotSeries.map((s) => (
                        <td key={s.id} className="text-right tabular-nums">
                          {format(s.values[idx], plotPercent)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </article>

      {/* 3. Two-Column Power BI Visual Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Left Visual: Sector Controls II.A & II.B */}
        <article className="panel space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-navy flex items-center gap-2 text-base">
                <Building2 size={18} className="text-teal" aria-hidden="true" />
                Contrôles par filière d’établissement (II.A)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Évaluations vs Inspections sanitaires · {analysis.period}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0B6E69]" />
                Évaluations
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]" />
                Inspections
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {sectorsToRender.map((sector) => (
              <div key={sector.sector} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-navy truncate">
                    {sector.sector}
                  </span>
                  <span className="text-slate-600 tabular-nums shrink-0">
                    <strong className="text-[#0B6E69]">
                      {format(sector.evaluations)}
                    </strong>{' '}
                    éval. ·{' '}
                    <strong className="text-[#1D4ED8]">
                      {format(sector.inspections)}
                    </strong>{' '}
                    insp.
                    {sector.agrements > 0 && (
                      <span className="text-emerald-700 font-semibold">
                        {' '}
                        · {format(sector.agrements)} agr.
                      </span>
                    )}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="h-2 rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-[#0B6E69] transition-all"
                      style={{
                        width: `${Math.min(100, (sector.evaluations / maxSectorVal) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="h-2 rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm bg-[#1D4ED8] transition-all"
                      style={{
                        width: `${Math.min(100, (sector.inspections / maxSectorVal) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
            <div className="rounded-lg bg-slate-50 p-2 border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">
                Agréments II.B
              </p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">
                {format(bi.decisions.agrements)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2 border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">
                Suspensions
              </p>
              <p className="text-lg font-bold text-amber-700 tabular-nums">
                {format(bi.decisions.suspensions)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2 border border-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">
                Retraits / Rétab.
              </p>
              <p className="text-lg font-bold text-navy tabular-nums">
                {format(bi.decisions.retraits)} /{' '}
                {format(bi.decisions.retablissements)}
              </p>
            </div>
          </div>
        </article>

        {/* Right Visual: Comparative Territorial Ranking OR PV & Decisions */}
        {bi.topEntities.length > 0 ? (
          <article className="panel space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-navy flex items-center gap-2 text-base">
                  <MapPin size={18} className="text-teal" aria-hidden="true" />
                  {bi.topEntitiesKind === 'region'
                    ? 'Classement par Direction régionale'
                    : 'Classement par Service vétérinaire'}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Comparaison automatique sur la période · {analysis.period}
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                {(
                  [
                    ['volumes', 'Volumes (t)'],
                    ['sorties', 'Contrôles'],
                    ['coverage', 'Couverture %'],
                  ] as const
                ).map(([key, lbl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRankMetric(key)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      rankMetric === key
                        ? 'bg-navy text-white'
                        : 'text-slate-600 hover:text-navy'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {rankedEntities.slice(0, 12).map((entity, idx) => {
                const val = rankValue(entity);
                const pctWidth = Math.min(100, (val / (maxRankVal || 1)) * 100);
                return (
                  <div key={entity.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-navy truncate">
                        <span className="text-slate-400 font-semibold mr-1.5 tabular-nums">
                          {idx + 1}.
                        </span>
                        {entity.name}
                      </span>
                      <span className="font-bold text-navy tabular-nums shrink-0">
                        {rankMetric === 'coverage'
                          ? `${entity.coverageRate} %`
                          : rankMetric === 'volumes'
                            ? `${format(val)} t`
                            : `${format(val)} actes`}
                        <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                          ({entity.validated}/{entity.expected})
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-sm bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all"
                        style={{
                          width: `${pctWidth}%`,
                          backgroundColor:
                            rankMetric === 'coverage'
                              ? entity.coverageRate >= 80
                                ? '#059669'
                                : entity.coverageRate >= 40
                                  ? '#D97706'
                                  : '#BE123C'
                              : idx === 0
                                ? '#0F2D47'
                                : '#1D4ED8',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        ) : (
          <article className="panel space-y-4">
            <div>
              <h3 className="font-bold text-navy flex items-center gap-2 text-base">
                <Scale size={18} className="text-teal" aria-hidden="true" />
                Procès-verbaux (PV) & Police sanitaire
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {bi.scopeLabel} · Total : {format(bi.pv.total)} PV dressés
              </p>
            </div>
            <div className="space-y-3">
              {[
                { label: 'PV de constatation d’infraction', val: bi.pv.constatation, color: '#BE123C' },
                { label: 'PV de consignation', val: bi.pv.consignation, color: '#D97706' },
                { label: 'PV de saisie', val: bi.pv.saisie, color: '#0F2D47' },
                { label: 'PV de destruction', val: bi.pv.destruction, color: '#7C3AED' },
                { label: 'PV de prélèvement analytique', val: bi.pv.prelevement, color: '#1D4ED8' },
                { label: 'PV de mise en demeure', val: bi.pv.miseEnDemeure, color: '#0B6E69' },
              ].map((item) => {
                const maxPv = Math.max(
                  1,
                  bi.pv.constatation,
                  bi.pv.consignation,
                  bi.pv.saisie,
                  bi.pv.destruction,
                  bi.pv.prelevement,
                  bi.pv.miseEnDemeure,
                );
                const share =
                  bi.pv.total > 0
                    ? Math.round((item.val / bi.pv.total) * 1000) / 10
                    : 0;
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-navy">{item.label}</span>
                      <span className="font-bold text-navy tabular-nums">
                        {format(item.val)}{' '}
                        <span className="text-slate-500 font-normal">
                          ({share} %)
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-sm bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all"
                        style={{
                          width: `${Math.min(100, (item.val / maxPv) * 100)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        )}
      </div>

      {/* 4. Bottom Combo Visual: Monthly Reporting Cadence & Field Sorties */}
      <article className="panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-navy flex items-center gap-2 text-base">
              <Layers size={18} className="text-teal" aria-hidden="true" />
              Cadence mensuelle des remontées & Sorties de contrôle ·{' '}
              {filters.year}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Nombre de rapports transmis par mois (colonnes) et dynamique des
              sorties de contrôle terrain (courbe)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]/80" />
              Rapports transmis
            </span>
            {filters.trend === 'months' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#D97706]" />
                Sorties de contrôle
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="relative min-w-[620px]">
            <svg
              className="w-full block"
              viewBox="0 0 860 220"
              role="img"
              aria-labelledby={comboTitleId}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                if (!rect.width) return;
                const relX = ((e.clientX - rect.left) / rect.width) * 860;
                const slotW = (808 - 52) / 12;
                const idx = Math.max(
                  0,
                  Math.min(11, Math.floor((relX - 52) / slotW)),
                );
                setComboHoverIdx(idx);
              }}
              onPointerLeave={() => setComboHoverIdx(null)}
            >
              <title id={comboTitleId}>
                Cadence mensuelle des remontées et sorties de contrôle ·{' '}
                {filters.year}
              </title>
              {[0, 1, 2, 3, 4].map((g) => {
                const yy = 18 + (156 * (4 - g)) / 4;
                const val = Math.round((maxCols * g) / 4);
                return (
                  <g key={g}>
                    <line
                      x1={52}
                      x2={808}
                      y1={yy}
                      y2={yy}
                      stroke={g === 0 ? '#94A3B8' : '#E2E8F0'}
                      strokeDasharray={g > 0 ? '4 3' : undefined}
                    />
                    <text
                      x={44}
                      y={yy + 4}
                      textAnchor="end"
                      fontSize={10.5}
                      fill="#475569"
                    >
                      {format(val)}
                    </text>
                  </g>
                );
              })}

              {monthCols.map((m, i) => {
                const slotW = (808 - 52) / 12;
                const cx = 52 + i * slotW + slotW / 2;
                const colW = Math.min(28, slotW * 0.54);
                const h = (m.count / maxCols) * 156;
                const yy = 174 - h;
                const isCurrent =
                  filters.mode === 'month' && filters.month === i + 1;
                const isHovered = comboHoverIdx === i;
                return (
                  <g key={m.label}>
                    {isHovered && (
                      <rect
                        x={52 + i * slotW + 2}
                        y={18}
                        width={slotW - 4}
                        height={156}
                        rx={4}
                        fill="#0F2D47"
                        fillOpacity="0.05"
                      />
                    )}
                    <rect
                      x={cx - colW / 2}
                      y={yy}
                      width={colW}
                      height={Math.max(0, h)}
                      rx={3}
                      fill={isCurrent || isHovered ? '#0F2D47' : '#1D4ED8'}
                      fillOpacity={isCurrent || isHovered ? 0.95 : 0.72}
                    >
                      <title>
                        {m.label} : {format(m.count)} rapport(s) transmis
                      </title>
                    </rect>
                    {m.count > 0 && (
                      <text
                        x={cx}
                        y={yy - 5}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={700}
                        fill="#1E3A8A"
                      >
                        {m.count}
                      </text>
                    )}
                    <text
                      x={cx}
                      y={195}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={isCurrent || isHovered ? 700 : 500}
                      fill={isCurrent || isHovered ? '#0F2D47' : '#475569'}
                    >
                      {m.label.slice(0, 3)}
                    </text>
                  </g>
                );
              })}

              {filters.trend === 'months' &&
                monthSorties.some((v) => v != null && v > 0) &&
                (() => {
                  const slotW = (808 - 52) / 12;
                  const pts = monthSorties
                    .map((v, i) =>
                      v == null
                        ? null
                        : {
                            i,
                            x: 52 + i * slotW + slotW / 2,
                            y: 174 - (v / maxSortiesLine) * 156,
                            v,
                          },
                    )
                    .filter(
                      (p): p is { i: number; x: number; y: number; v: number } =>
                        p != null,
                    );
                  const d = pts
                    .map(
                      (p, idx) =>
                        `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
                    )
                    .join(' ');
                  return (
                    <g>
                      {pts.length > 1 && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#D97706"
                          strokeWidth={2.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {pts.map((p) => (
                        <circle
                          key={p.i}
                          cx={p.x}
                          cy={p.y}
                          r={comboHoverIdx === p.i ? 5.2 : 3.5}
                          fill="#D97706"
                          stroke="#FFFFFF"
                          strokeWidth={1.5}
                        >
                          <title>
                            {monthCols[p.i].label} : {format(p.v)} sorties de
                            contrôle
                          </title>
                        </circle>
                      ))}
                    </g>
                  );
                })()}
            </svg>

            {comboHoverIdx != null && monthCols[comboHoverIdx] && (() => {
              const slotW = (808 - 52) / 12;
              const cx = 52 + comboHoverIdx * slotW + slotW / 2;
              const leftPct = (cx / 860) * 100;
              const flipLeft = leftPct > 58;
              const sortieVal = monthSorties[comboHoverIdx];
              return (
                <div
                  role="status"
                  className="pointer-events-none absolute top-2 z-20 min-w-[185px] rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs px-3 py-2 shadow-lg text-xs space-y-1"
                  style={
                    flipLeft
                      ? { right: `calc(${(100 - leftPct).toFixed(2)}% + 12px)` }
                      : { left: `calc(${leftPct.toFixed(2)}% + 12px)` }
                  }
                >
                  <div className="font-bold text-navy border-b border-slate-100 pb-1">
                    {monthCols[comboHoverIdx].label} {filters.year}
                  </div>
                  <div className="flex items-center justify-between gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <span className="w-2 h-2 rounded-xs bg-[#1D4ED8] shrink-0" />
                      Rapports transmis
                    </span>
                    <strong className="text-navy">
                      {format(monthCols[comboHoverIdx].count)}
                    </strong>
                  </div>
                  {sortieVal != null && (
                    <div className="flex items-center justify-between gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 text-slate-600">
                        <span className="w-2 h-2 rounded-full bg-[#D97706] shrink-0" />
                        Sorties contrôle
                      </span>
                      <strong className="text-navy">{format(sortieVal)}</strong>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </article>
    </div>
  );
}
