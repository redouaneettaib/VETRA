'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Columns2,
  Filter,
  Grid2x2,
  Layers,
  Minus,
  RotateCcw,
  SlidersHorizontal,
  Table2,
} from 'lucide-react';
import {
  format,
  formatDeltaPct,
  formatVariationLabel,
  type Analysis,
  type Filters,
} from '@/lib/analytics';

const BI_SERIES_COLORS = [
  '#0B6E69', // ONSSA Teal
  '#1D4ED8', // Royal Blue
  '#D97706', // Amber
  '#BE123C', // Crimson
  '#4F46E5', // Indigo
  '#0F766E', // Deep Cyan
  '#7C3AED', // Violet
  '#334155', // Slate
];

const SECTION_SHORT: Record<string, string> = {
  I: 'I · Marché local',
  II: 'II · Établissements',
  III: 'III · Transport',
  IV: 'IV · Importation',
  V: 'V · Exportation',
  VI: 'VI · Laboratoire',
};

type TimeScope = 'period' | 'year' | 'interannual';
type ChartKind = 'line' | 'bar';
type ViewContent = 'both' | 'chart' | 'table';

function fmtCompact(val: number): string {
  return new Intl.NumberFormat('fr-FR', {
    notation: Math.abs(val) >= 100000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(val) >= 100000 ? 1 : 0,
  }).format(Math.round(val));
}

function niceMax(raw: number): number {
  if (raw <= 0) return 4;
  const stepRaw = raw / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return niceNorm * pow * 4;
}

function shortPeriodLabel(label: string, isMonths: boolean): string {
  return isMonths && label.length > 4 ? label.slice(0, 3) : label;
}

type SeriesItem = {
  id: string;
  label: string;
  rubric: string;
  color: string;
  percent: boolean;
  current: number | null;
  previous: number | null;
  values: (number | null)[];
  total: number;
};

function CombinedSvgChart({
  series,
  labels,
  isMonths,
  chartKind,
  timeScope,
  periodLabel,
  hoverIdx,
  onHover,
}: {
  series: SeriesItem[];
  labels: string[];
  isMonths: boolean;
  chartKind: ChartKind;
  timeScope: TimeScope;
  periodLabel: string;
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const effectiveLabels =
    timeScope === 'period' ? ['Période précédente', periodLabel] : labels;
  const effectiveSeries =
    timeScope === 'period'
      ? series.map((s) => ({
          ...s,
          plotValues: [s.previous ?? 0, s.current ?? 0],
        }))
      : series.map((s) => ({ ...s, plotValues: s.values }));

  const allVals = effectiveSeries.flatMap((s) =>
    s.plotValues.filter((v): v is number => v != null && Number.isFinite(v)),
  );
  const allPercent = series.length > 0 && series.every((s) => s.percent);
  const maxY = allPercent ? 100 : niceMax(Math.max(0, ...allVals));

  const svgW = 860;
  const svgH = 290;
  const padL = 72;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const count = Math.max(1, effectiveLabels.length);
  const useBars = chartKind === 'bar' || timeScope === 'period';

  const xLine = (i: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (plotW * i) / (count - 1);
  const yAt = (v: number) =>
    padT + plotH - (plotH * Math.max(0, v)) / (maxY || 1);

  const slotW = plotW / count;
  const activeHover =
    hoverIdx != null && hoverIdx < count ? hoverIdx : null;

  if (!allVals.length) {
    return (
      <p className="py-10 text-center text-sm text-slate-500">
        Aucune valeur enregistrée pour les paramètres sélectionnés sur cette
        fenêtre temporelle.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <svg
        className="min-w-[620px] w-full"
        viewBox={`0 0 ${svgW} ${svgH}`}
        role="img"
        aria-label="Graphique comparatif multi-paramètres"
        onPointerLeave={() => onHover(null)}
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
                {fmtCompact(v)}
                {allPercent ? ' %' : ''}
              </text>
            </g>
          );
        })}

        {useBars ? (
          effectiveLabels.map((lbl, idx) => {
            const groupCenter = padL + slotW * idx + slotW / 2;
            const groupW = Math.min(slotW * 0.76, effectiveSeries.length * 36);
            const barW = Math.max(
              6,
              (groupW - (effectiveSeries.length - 1) * 3) /
                Math.max(1, effectiveSeries.length),
            );
            const startX = groupCenter - groupW / 2;
            return (
              <g key={lbl + idx}>
                {activeHover === idx && (
                  <rect
                    x={padL + slotW * idx + 2}
                    y={padT}
                    width={Math.max(2, slotW - 4)}
                    height={plotH}
                    fill="#0F2D47"
                    fillOpacity="0.04"
                    rx="4"
                  />
                )}
                {effectiveSeries.map((s, sIdx) => {
                  const val = s.plotValues[idx] ?? 0;
                  const barH = Math.max(
                    val > 0 ? 2 : 0,
                    (plotH * Math.max(0, val)) / (maxY || 1),
                  );
                  const bx = startX + sIdx * (barW + 3);
                  const by = padT + plotH - barH;
                  return (
                    <rect
                      key={s.id}
                      x={bx}
                      y={by}
                      width={barW}
                      height={barH}
                      rx="3"
                      fill={s.color}
                      fillOpacity={
                        activeHover == null || activeHover === idx ? 0.9 : 0.45
                      }
                    >
                      <title>
                        {s.label} · {lbl} : {format(val, s.percent)}
                      </title>
                    </rect>
                  );
                })}
                <text
                  x={groupCenter}
                  y={padT + plotH + 22}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={activeHover === idx ? 700 : 500}
                  fill={activeHover === idx ? '#0F2D47' : '#475569'}
                >
                  {timeScope === 'period'
                    ? lbl
                    : shortPeriodLabel(lbl, isMonths)}
                </text>
                <rect
                  x={padL + slotW * idx}
                  y={padT}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onPointerEnter={() => onHover(idx)}
                />
              </g>
            );
          })
        ) : (
          <>
            {activeHover != null && (
              <line
                x1={xLine(activeHover)}
                x2={xLine(activeHover)}
                y1={padT}
                y2={padT + plotH}
                stroke="#0F2D47"
                strokeOpacity="0.35"
                strokeDasharray="4 3"
              />
            )}
            {effectiveLabels.map((lbl, idx) => (
              <text
                key={lbl + idx}
                x={xLine(idx)}
                y={padT + plotH + 22}
                textAnchor="middle"
                fontSize={11}
                fontWeight={activeHover === idx ? 700 : 500}
                fill={activeHover === idx ? '#0F2D47' : '#475569'}
              >
                {shortPeriodLabel(lbl, isMonths)}
              </text>
            ))}
            {effectiveSeries.map((s) => (
              <g key={s.id}>
                {s.plotValues.map((v, i) => {
                  const prev = i > 0 ? s.plotValues[i - 1] : null;
                  if (v == null || prev == null) return null;
                  return (
                    <line
                      key={i}
                      x1={xLine(i - 1)}
                      y1={yAt(prev)}
                      x2={xLine(i)}
                      y2={yAt(v)}
                      stroke={s.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  );
                })}
                {s.plotValues.map((v, i) => {
                  if (v == null) return null;
                  return (
                    <circle
                      key={i}
                      cx={xLine(i)}
                      cy={yAt(v)}
                      r={activeHover === i ? 5.2 : 3.4}
                      fill={s.color}
                      stroke="#FFFFFF"
                      strokeWidth={1.6}
                    >
                      <title>
                        {s.label} · {effectiveLabels[i]} :{' '}
                        {format(v, s.percent)}
                      </title>
                    </circle>
                  );
                })}
              </g>
            ))}
            {effectiveLabels.map((lbl, idx) => (
              <rect
                key={lbl + idx}
                x={Math.max(padL, xLine(idx) - slotW / 2)}
                y={padT}
                width={slotW}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onPointerEnter={() => onHover(idx)}
              />
            ))}
          </>
        )}
      </svg>
    </div>
  );
}

function SmallMultipleCard({
  item,
  labels,
  isMonths,
  chartKind,
  timeScope,
  periodLabel,
}: {
  item: SeriesItem;
  labels: string[];
  isMonths: boolean;
  chartKind: ChartKind;
  timeScope: TimeScope;
  periodLabel: string;
}) {
  const effectiveLabels =
    timeScope === 'period' ? ['Préc.', periodLabel] : labels;
  const vals =
    timeScope === 'period'
      ? [item.previous ?? 0, item.current ?? 0]
      : item.values;
  const nums = vals.filter((v): v is number => v != null && Number.isFinite(v));
  const maxY = item.percent ? 100 : niceMax(Math.max(0, ...nums));
  const delta =
    item.current != null && item.previous != null
      ? Math.round(item.current - item.previous)
      : null;
  const pct = formatDeltaPct(item.current, item.previous);
  const varLabel = formatVariationLabel(item.current, item.previous, pct);

  const W = 400;
  const H = 156;
  const padL = 48;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = Math.max(1, effectiveLabels.length);
  const useBars = chartKind === 'bar' || timeScope === 'period';
  const xLine = (i: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (plotW * i) / (count - 1);
  const yAt = (v: number) =>
    padT + plotH - (plotH * Math.max(0, v)) / (maxY || 1);
  const slotW = plotW / count;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div
        className="h-1 w-full"
        style={{ backgroundColor: item.color }}
        aria-hidden="true"
      />
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {item.rubric}
            </span>
            <h4
              className="text-sm font-bold text-navy leading-snug line-clamp-2"
              title={item.label}
            >
              {item.label}
            </h4>
          </div>
          <div className="text-right shrink-0 tabular-nums">
            <div className="text-lg font-bold text-navy">
              {format(
                timeScope === 'period' ? item.current : item.total,
                item.percent,
              )}
            </div>
            <div
              className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
                delta == null || delta === 0
                  ? 'text-slate-500'
                  : delta > 0
                    ? 'text-emerald-700'
                    : 'text-rose-700'
              }`}
            >
              {delta != null && delta > 0 ? (
                <ArrowUpRight size={12} aria-hidden="true" />
              ) : delta != null && delta < 0 ? (
                <ArrowDownRight size={12} aria-hidden="true" />
              ) : (
                <Minus size={11} aria-hidden="true" />
              )}
              {varLabel}
            </div>
          </div>
        </div>

        <svg
          className="w-full"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={item.label}
        >
          {[0, 0.5, 1].map((ratio, idx) => {
            const v = maxY * ratio;
            const yy = yAt(v);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={yy}
                  y2={yy}
                  stroke={idx === 0 ? '#94A3B8' : '#E2E8F0'}
                  strokeDasharray={idx > 0 ? '3 3' : undefined}
                />
                <text
                  x={padL - 6}
                  y={yy + 3.5}
                  textAnchor="end"
                  fontSize={9.5}
                  fill="#64748B"
                >
                  {fmtCompact(v)}
                </text>
              </g>
            );
          })}

          {useBars ? (
            effectiveLabels.map((lbl, i) => {
              const v = vals[i] ?? 0;
              const barW = Math.min(34, slotW * 0.58);
              const barH = Math.max(
                v > 0 ? 2 : 0,
                (plotH * Math.max(0, v)) / (maxY || 1),
              );
              const bx = padL + slotW * i + (slotW - barW) / 2;
              const by = padT + plotH - barH;
              return (
                <g key={lbl + i}>
                  <rect
                    x={bx}
                    y={by}
                    width={barW}
                    height={barH}
                    rx="3"
                    fill={item.color}
                    fillOpacity="0.88"
                  >
                    <title>
                      {lbl} : {format(v, item.percent)}
                    </title>
                  </rect>
                  {(count <= 6 || i % 2 === 0 || i === count - 1) && (
                    <text
                      x={padL + slotW * i + slotW / 2}
                      y={padT + plotH + 17}
                      textAnchor="middle"
                      fontSize={9.5}
                      fill="#475569"
                    >
                      {timeScope === 'period'
                        ? lbl.slice(0, 10)
                        : shortPeriodLabel(lbl, isMonths)}
                    </text>
                  )}
                </g>
              );
            })
          ) : (
            <>
              {vals.map((v, i) => {
                const prev = i > 0 ? vals[i - 1] : null;
                if (v == null || prev == null) return null;
                return (
                  <line
                    key={i}
                    x1={xLine(i - 1)}
                    y1={yAt(prev)}
                    x2={xLine(i)}
                    y2={yAt(v)}
                    stroke={item.color}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                );
              })}
              {vals.map((v, i) =>
                v == null ? null : (
                  <circle
                    key={i}
                    cx={xLine(i)}
                    cy={yAt(v)}
                    r={2.8}
                    fill={item.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                  >
                    <title>
                      {effectiveLabels[i]} : {format(v, item.percent)}
                    </title>
                  </circle>
                ),
              )}
              {effectiveLabels.map((lbl, i) =>
                count <= 6 || i % 2 === 0 || i === count - 1 ? (
                  <text
                    key={lbl + i}
                    x={xLine(i)}
                    y={padT + plotH + 17}
                    textAnchor="middle"
                    fontSize={9.5}
                    fill="#475569"
                  >
                    {shortPeriodLabel(lbl, isMonths)}
                  </text>
                ) : null,
              )}
            </>
          )}
        </svg>

        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 tabular-nums">
          <span>
            Actuel ({periodLabel}) :{' '}
            <strong className="text-navy">
              {format(item.current, item.percent)}
            </strong>
          </span>
          <span>Préc. : {format(item.previous, item.percent)}</span>
        </div>
      </div>
    </div>
  );
}

export default function ReportingBiExplorer({
  analysis,
  filters,
  onUpdateFilters,
}: {
  analysis: Analysis;
  filters: Filters;
  onUpdateFilters: (changes: Partial<Filters>) => void;
}) {
  const { indicators, periods, results, bi } = analysis;

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const ind of indicators) {
      if (ind.sectionCode) set.add(ind.sectionCode);
    }
    return ['I', 'II', 'III', 'IV', 'V', 'VI'].filter((s) => set.has(s));
  }, [indicators]);

  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [rubricFilter, setRubricFilter] = useState<string>('ALL');
  const [paramSearch, setParamSearch] = useState<string>('');
  const [timeScope, setTimeScope] = useState<TimeScope>(
    filters.trend === 'years' ? 'interannual' : 'year',
  );
  const [chartKind, setChartKind] = useState<ChartKind>('line');
  const [viewContent, setViewContent] = useState<ViewContent>('both');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const layout: 'combined' | 'separate' = filters.layout ?? 'combined';

  const availableRubrics = useMemo(() => {
    const map = new Map<string, string>();
    for (const ind of indicators) {
      if (sectionFilter !== 'ALL' && ind.sectionCode !== sectionFilter) continue;
      if (!map.has(ind.rubric)) map.set(ind.rubric, ind.rubricTitle || ind.rubric);
    }
    return [...map.entries()];
  }, [indicators, sectionFilter]);

  const filteredIndicators = useMemo(() => {
    const q = paramSearch.trim().toLocaleLowerCase('fr');
    return indicators.filter((ind) => {
      if (sectionFilter !== 'ALL' && ind.sectionCode !== sectionFilter)
        return false;
      if (rubricFilter !== 'ALL' && ind.rubric !== rubricFilter) return false;
      if (!q) return true;
      return (
        ind.label.toLocaleLowerCase('fr').includes(q) ||
        ind.rubric.toLocaleLowerCase('fr').includes(q) ||
        ind.rubricTitle.toLocaleLowerCase('fr').includes(q)
      );
    });
  }, [indicators, sectionFilter, rubricFilter, paramSearch]);

  const selectedIds = useMemo(() => {
    const validSet = new Set(indicators.map((i) => i.id));
    const current = (filters.metrics ?? []).filter((id) => validSet.has(id));
    if (current.length > 0) return current;
    if (analysis.selectedMetrics?.length) return analysis.selectedMetrics.slice(0, 4);
    if (analysis.metric && validSet.has(analysis.metric)) return [analysis.metric];
    return indicators.slice(0, 3).map((i) => i.id);
  }, [filters.metrics, analysis.selectedMetrics, analysis.metric, indicators]);

  const setSelectedIds = (next: string[]) => {
    const clean = [...new Set(next)].slice(0, 8);
    onUpdateFilters({
      metrics: clean,
      metric: clean[0] ?? '',
    });
  };

  const toggleMetric = (id: string) => {
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 1) return;
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < 8) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleTimeScopeChange = (nextScope: TimeScope) => {
    setTimeScope(nextScope);
    if (nextScope === 'interannual') {
      onUpdateFilters({ trend: 'years', span: Math.max(3, filters.span) });
    } else if (nextScope === 'year') {
      onUpdateFilters({ trend: 'months' });
    } else {
      onUpdateFilters({ trend: 'months' });
    }
  };

  // Presets matching ONSSA real analytical questions
  const presets = useMemo(() => {
    const byId = new Set(indicators.map((i) => i.id));
    const defs = [
      {
        id: 'abattages',
        label: 'Abattages viandes rouges (I.A.1)',
        ids: ['B9', 'C9', 'D9', 'H9'].filter((id) => byId.has(id)),
      },
      {
        id: 'tonnages_ml',
        label: 'Tonnages contrôlés & saisis (I.A.1)',
        ids: ['H10', 'H12'].filter((id) => byId.has(id)),
      },
      {
        id: 'etab_ctrl',
        label: 'Évaluations vs Inspections (II.A)',
        ids: ['B153', 'C153', 'D153', 'E153'].filter((id) => byId.has(id)),
      },
      {
        id: 'frontieres',
        label: 'Import vs Export PAOA (IV & V)',
        ids: ['C189', 'C237'].filter((id) => byId.has(id)),
      },
    ];
    return defs.filter((p) => p.ids.length >= 2);
  }, [indicators]);

  // Build series:
  // - If 1 entity in scope (global/single service/single region): each selected parameter is a series
  // - If comparing multiple entities AND 1 parameter selected: each entity is a series
  // - If comparing multiple entities AND multiple parameters selected: aggregate across selected entities per parameter
  const series: SeriesItem[] = useMemo(() => {
    const indMap = new Map(indicators.map((i) => [i.id, i]));
    if (results.length > 1 && selectedIds.length === 1) {
      const ind = indMap.get(selectedIds[0]);
      if (!ind) return [];
      return results.map((group, idx) => {
        const vals = group.trend.map((pt) => pt.values[ind.id] ?? null);
        const total = vals.reduce<number>((sum, v) => sum + (v ?? 0), 0);
        return {
          id: `${group.id}:${ind.id}`,
          label: `${group.name} — ${ind.label}`,
          rubric: ind.rubric,
          color: BI_SERIES_COLORS[idx % BI_SERIES_COLORS.length],
          percent: ind.percent,
          current: group.current.values[ind.id] ?? null,
          previous: group.previous.values[ind.id] ?? null,
          values: vals,
          total,
        };
      });
    }

    return selectedIds
      .map((id, idx) => {
        const ind = indMap.get(id);
        if (!ind) return null;
        const sumAt = (vals: (number | null)[]) => {
          const present = vals.filter((v): v is number => v != null);
          if (!present.length) return null;
          return ind.percent
            ? Math.round(
                present.reduce((a, b) => a + b, 0) / present.length,
              )
            : present.reduce((a, b) => a + b, 0);
        };
        const current = sumAt(results.map((r) => r.current.values[id] ?? null));
        const previous = sumAt(
          results.map((r) => r.previous.values[id] ?? null),
        );
        const values = periods.map((_, pIdx) =>
          sumAt(results.map((r) => r.trend[pIdx]?.values[id] ?? null)),
        );
        const total = values.reduce<number>((sum, v) => sum + (v ?? 0), 0);
        return {
          id,
          label: ind.label,
          rubric: ind.rubric,
          color: BI_SERIES_COLORS[idx % BI_SERIES_COLORS.length],
          percent: ind.percent,
          current,
          previous,
          values,
          total,
        };
      })
      .filter((x): x is SeriesItem => x !== null);
  }, [indicators, results, selectedIds, periods]);

  const periodLabels = periods.map((p) => p.label);
  const activeTimeScope: TimeScope =
    filters.trend === 'years' ? 'interannual' : timeScope;
  const effectiveTableLabels =
    activeTimeScope === 'period'
      ? ['Précédente', analysis.period]
      : periodLabels;

  return (
    <article className="panel space-y-4">
      {/* Header + Temporal Analysis Mode Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-navy flex items-center gap-2 text-base">
            <SlidersHorizontal
              size={18}
              className="text-teal"
              aria-hidden="true"
            />
            Studio d’analyse multi-paramètres (Power BI)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Sélectionnez un ou plusieurs paramètres d’une ou plusieurs sections
            pour les comparer ensemble ou séparément · {bi.scopeLabel}
          </p>
        </div>

        {/* 3 Explicit Temporal Modes: Period | Year | Interannual */}
        <div
          className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
          role="tablist"
          aria-label="Horizon d’analyse"
        >
          {(
            [
              ['period', 'Sur la période'],
              ['year', `Sur l’année (${filters.year})`],
              ['interannual', 'Entre années'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTimeScope === id}
              onClick={() => handleTimeScopeChange(id)}
              className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                activeTimeScope === id
                  ? 'bg-navy text-white shadow-xs'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Cascading Section + Rubric + Span Slicers */}
      <div className="vetra-scope-bar is-reporting">
        <label className="vetra-scope-field">
          <span className="vetra-scope-icon is-region" aria-hidden="true">
            <Filter size={16} />
          </span>
          <span className="vetra-scope-body">
            <span className="vetra-scope-label">Section</span>
            <span className="vetra-scope-select-wrap">
              <select
                aria-label="Filtrer par section"
                className="vetra-scope-select"
                value={sectionFilter}
                onChange={(e) => {
                  setSectionFilter(e.target.value);
                  setRubricFilter('ALL');
                }}
              >
                <option value="ALL">Toutes les sections</option>
                {availableSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {SECTION_SHORT[sec] ?? `Section ${sec}`}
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

        <label className="vetra-scope-field is-service">
          <span className="vetra-scope-icon is-service" aria-hidden="true">
            <Layers size={16} />
          </span>
          <span className="vetra-scope-body">
            <span className="vetra-scope-label">Rubrique</span>
            <span className="vetra-scope-select-wrap">
              <select
                aria-label="Filtrer par rubrique"
                className="vetra-scope-select"
                value={rubricFilter}
                onChange={(e) => setRubricFilter(e.target.value)}
              >
                <option value="ALL">
                  Toutes les rubriques ({availableRubrics.length})
                </option>
                {availableRubrics.map(([id, title]) => (
                  <option key={id} value={id}>
                    {id} · {title}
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

        {activeTimeScope === 'interannual' && (
          <>
            <span className="vetra-scope-divider" aria-hidden="true" />
            <label className="vetra-scope-field">
              <span className="vetra-scope-icon is-region" aria-hidden="true">
                <Calendar size={16} />
              </span>
              <span className="vetra-scope-body">
                <span className="vetra-scope-label">Comparaison</span>
                <span className="vetra-scope-select-wrap">
                  <select
                    aria-label="Nombre d’années à comparer"
                    className="vetra-scope-select"
                    value={filters.span}
                    onChange={(e) =>
                      onUpdateFilters({ span: Number(e.target.value) })
                    }
                  >
                    {[3, 5, 10].map((sp) => (
                      <option key={sp} value={sp}>
                        {sp} dernières années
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

      {/* Multi-Parameter Picker (Power BI Field Well) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-navy">
              Paramètres sélectionnés ({selectedIds.length}/8)
            </span>
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedIds(preset.ids)}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:border-teal hover:text-teal transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              aria-label="Filtrer les paramètres"
              placeholder="Filtrer un paramètre…"
              value={paramSearch}
              onChange={(e) => setParamSearch(e.target.value)}
              className="!py-1 !px-2.5 text-xs !w-48 bg-white"
            />
            {filteredIndicators.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    filteredIndicators.slice(0, 6).map((i) => i.id),
                  )
                }
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-navy hover:bg-slate-100"
              >
                Comparer les 6 premiers
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setSelectedIds(indicators.slice(0, 1).map((i) => i.id))
              }
              title="Réinitialiser la sélection"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-navy"
            >
              <RotateCcw size={12} aria-hidden="true" />
              Réinitialiser
            </button>
          </div>
        </div>

        {/* Scrollable clean checkbox grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {filteredIndicators.map((ind) => {
            const isChecked = selectedIds.includes(ind.id);
            const colorIdx = selectedIds.indexOf(ind.id);
            const disabled = !isChecked && selectedIds.length >= 8;
            return (
              <button
                key={ind.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleMetric(ind.id)}
                className={`flex items-start gap-2 text-left rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                  isChecked
                    ? 'bg-white border-navy/50 text-navy font-semibold shadow-2xs'
                    : disabled
                      ? 'bg-slate-100/60 border-slate-200/60 text-slate-400 cursor-not-allowed'
                      : 'bg-white/80 border-slate-200 text-slate-700 hover:border-teal/60'
                }`}
              >
                <span
                  className="mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0"
                  style={
                    isChecked
                      ? {
                          backgroundColor:
                            BI_SERIES_COLORS[colorIdx % BI_SERIES_COLORS.length],
                          borderColor:
                            BI_SERIES_COLORS[colorIdx % BI_SERIES_COLORS.length],
                        }
                      : { borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' }
                  }
                >
                  {isChecked && (
                    <Check size={11} className="text-white" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 leading-snug">
                  <span className="text-[10px] font-bold text-teal mr-1">
                    {ind.rubric}
                  </span>
                  <span>{ind.label}</span>
                </span>
              </button>
            );
          })}
          {!filteredIndicators.length && (
            <p className="col-span-full text-xs text-slate-500 py-3 text-center">
              Aucun paramètre correspondant dans cette section.
            </p>
          )}
        </div>
      </div>

      {/* Visualization Toolbar: Combined vs Separate | Line vs Bar | Chart / Table / Both */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Disposition des paramètres"
          >
            <button
              type="button"
              onClick={() => onUpdateFilters({ layout: 'combined' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                layout === 'combined'
                  ? 'bg-teal text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Columns2 size={13} aria-hidden="true" />
              Ensemble (Superposé)
            </button>
            <button
              type="button"
              onClick={() => onUpdateFilters({ layout: 'separate' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors ${
                layout === 'separate'
                  ? 'bg-teal text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Grid2x2 size={13} aria-hidden="true" />
              Séparément (Fiches)
            </button>
          </div>

          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Type de graphique"
          >
            <button
              type="button"
              onClick={() => setChartKind('line')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                chartKind === 'line'
                  ? 'bg-navy text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Activity size={13} aria-hidden="true" />
              Courbes
            </button>
            <button
              type="button"
              onClick={() => setChartKind('bar')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                chartKind === 'bar'
                  ? 'bg-navy text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <BarChart3 size={13} aria-hidden="true" />
              Histogramme
            </button>
          </div>
        </div>

        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
          role="group"
          aria-label="Mode d’affichage"
        >
          {(
            [
              ['both', 'Graphique + Tableau'],
              ['chart', 'Graphique seul'],
              ['table', 'Tableau croisé'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewContent(id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                viewContent === id
                  ? 'bg-navy text-white'
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              {id === 'table' && <Table2 size={12} aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Hover Legend Bar when Combined Chart is visible */}
      {viewContent !== 'table' && layout === 'combined' && series.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-xs">
          <span className="font-semibold text-navy">
            {hoverIdx != null && hoverIdx < effectiveTableLabels.length
              ? `Période : ${effectiveTableLabels[hoverIdx]}`
              : 'Légende comparative (survolez le graphique)'}
          </span>
          <div className="flex flex-wrap items-center gap-3.5">
            {series.map((s) => {
              const val =
                hoverIdx != null
                  ? activeTimeScope === 'period'
                    ? hoverIdx === 0
                      ? s.previous
                      : s.current
                    : s.values[hoverIdx]
                  : null;
              return (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1.5 tabular-nums"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="text-slate-600 max-w-[220px] truncate">
                    {s.label}
                  </span>
                  {hoverIdx != null && (
                    <strong className="text-navy">
                      {format(val, s.percent)}
                    </strong>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts Area */}
      {viewContent !== 'table' && series.length > 0 && (
        layout === 'combined' ? (
          <CombinedSvgChart
            series={series}
            labels={periodLabels}
            isMonths={filters.trend === 'months'}
            chartKind={chartKind}
            timeScope={activeTimeScope}
            periodLabel={analysis.period}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {series.map((item) => (
              <SmallMultipleCard
                key={item.id}
                item={item}
                labels={periodLabels}
                isMonths={filters.trend === 'months'}
                chartKind={chartKind}
                timeScope={activeTimeScope}
                periodLabel={analysis.period}
              />
            ))}
          </div>
        )
      )}

      {/* Pivoted Executive Comparative Table */}
      {viewContent !== 'chart' && series.length > 0 && (
        <div className="scroll border-t border-slate-100 pt-3">
          <table>
            <thead>
              <tr>
                <th className="min-w-56">Paramètre sélectionné</th>
                {effectiveTableLabels.map((lbl, idx) => (
                  <th key={lbl + idx} className="text-right whitespace-nowrap">
                    {activeTimeScope === 'period'
                      ? lbl
                      : shortPeriodLabel(lbl, filters.trend === 'months')}
                  </th>
                ))}
                {activeTimeScope !== 'period' && (
                  <th className="text-right whitespace-nowrap">Total</th>
                )}
                <th className="text-right whitespace-nowrap">Var.</th>
              </tr>
            </thead>
            <tbody>
              {series.map((s) => {
                const rowVals =
                  activeTimeScope === 'period'
                    ? [s.previous, s.current]
                    : s.values;
                const pct = formatDeltaPct(s.current, s.previous);
                const varTxt = formatVariationLabel(
                  s.current,
                  s.previous,
                  pct,
                );
                const delta =
                  s.current != null && s.previous != null
                    ? s.current - s.previous
                    : 0;
                return (
                  <tr key={s.id}>
                    <th scope="row" className="min-w-56">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span>
                          <span className="text-xs font-bold text-teal mr-1">
                            {s.rubric}
                          </span>
                          {s.label}
                        </span>
                      </span>
                    </th>
                    {rowVals.map((val, idx) => (
                      <td key={idx} className="text-right tabular-nums">
                        {format(val, s.percent)}
                      </td>
                    ))}
                    {activeTimeScope !== 'period' && (
                      <td className="text-right tabular-nums font-bold text-navy">
                        {s.percent
                          ? format(s.current, true)
                          : format(s.total, false)}
                      </td>
                    )}
                    <td
                      className={`text-right tabular-nums font-semibold whitespace-nowrap ${
                        delta > 0
                          ? 'text-emerald-700'
                          : delta < 0
                            ? 'text-rose-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {varTxt}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
