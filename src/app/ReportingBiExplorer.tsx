'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarRange,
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
  formatHorizonLabel,
  formatVariationLabel,
  months,
  type Filters,
} from '@/lib/analytics';
import { formatDppa } from '@/lib/dppa-analytics';

const BI_SERIES_COLORS_DPA = [
  '#0B6E69', // ONSSA Teal
  '#1D4ED8', // Royal Blue
  '#D97706', // Amber
  '#BE123C', // Crimson
  '#4F46E5', // Indigo
  '#0F766E', // Deep Cyan
  '#7C3AED', // Violet
  '#334155', // Slate
];

const BI_SERIES_COLORS_DPPA = [
  '#0369A1', // Maritime Blue
  '#0B6E69', // ONSSA Teal
  '#D97706', // Amber
  '#BE123C', // Crimson
  '#4F46E5', // Indigo
  '#0F766E', // Deep Cyan
  '#7C3AED', // Violet
  '#334155', // Slate
];

const DPA_SECTION_SHORT: Record<string, string> = {
  I: 'I · Marché local',
  II: 'II · Établissements',
  III: 'III · Transport',
  IV: 'IV · Importation',
  V: 'V · Exportation',
  VI: 'VI · Laboratoire',
};

const DPPA_SECTION_SHORT: Record<string, string> = {
  I: 'I · Quais, halles & MG',
  II: 'II · Restauration & PDV',
  III: 'III · Rappel et retrait',
  IV: 'IV · Établissements PP/PDP',
  'IV bis': 'IV bis · Mollusques & Aq.',
  V: 'V · Import / Export PP',
  VI: 'VI · Export par destination',
  VII: 'VII · Suivi établissements',
  VIII: 'VIII · Prélèvements labo',
  IX: 'IX · Certification auto',
  X: 'X · Nature des PV',
};

type TimeScope = 'period' | 'range' | 'months' | 'year' | 'interannual';
type ChartKind = 'line' | 'bar';
type ViewContent = 'both' | 'chart' | 'table';

export type ExplorerIndicator = {
  id: string;
  rubric: string;
  label: string;
  percent?: boolean;
  integer?: boolean;
  kind?: 'decimal' | 'integer';
  unit?: string;
  sectionCode: string;
  sectionTitle: string;
  rubricTitle: string;
};

export type ExplorerAnalysis = {
  period: string;
  periods: { label: string; year: number; month: number }[];
  metric: string;
  selectedMetrics: string[];
  bi: { scopeLabel: string };
  results: {
    id: string;
    name: string;
    current: { values: Record<string, number | null> };
    previous: { values: Record<string, number | null> };
    trend: { values: Record<string, number | null> }[];
  }[];
  indicators: ExplorerIndicator[];
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function fmtCompact(val: number, allowDecimal = false): string {
  if (allowDecimal && Math.abs(val) > 0 && Math.abs(val) < 100) {
    return new Intl.NumberFormat('fr-FR', {
      maximumFractionDigits: 2,
    }).format(round2(val));
  }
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
  kind: 'decimal' | 'integer';
  unit?: string;
  current: number | null;
  previous: number | null;
  values: (number | null)[];
  total: number;
  compStart: number | null;
  compEnd: number | null;
  compHint: string;
};

function formatSeriesValue(
  division: 'DPA' | 'DPPA',
  val: number | null | undefined,
  item: Pick<SeriesItem, 'percent' | 'kind' | 'unit'>,
): string {
  if (division === 'DPPA') {
    return formatDppa(val, item.kind, item.unit);
  }
  return format(val, item.percent);
}

function CombinedSvgChart({
  division,
  series,
  labels,
  isMonths,
  chartKind,
  timeScope,
  periodLabel,
  hoverIdx,
  onHover,
}: {
  division: 'DPA' | 'DPPA';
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
  const allPercent =
    division === 'DPA' && series.length > 0 && series.every((s) => s.percent);
  const hasDecimals =
    division === 'DPPA' && series.some((s) => s.kind === 'decimal');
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
  const useBars =
    chartKind === 'bar' || timeScope === 'period' || count === 1;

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

  const anchorX = (i: number) =>
    useBars ? padL + slotW * i + slotW / 2 : xLine(i);

  return (
    <div className="overflow-x-auto">
      <div className="relative min-w-[620px]">
        <svg
          className="w-full block"
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label="Graphique comparatif multi-paramètres"
          onPointerMove={(e) => {
            if (!count) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (!rect.width) return;
            const relX = ((e.clientX - rect.left) / rect.width) * svgW;
            let best = 0;
            let bestDist = Infinity;
            for (let i = 0; i < count; i++) {
              const dist = Math.abs(anchorX(i) - relX);
              if (dist < bestDist) {
                bestDist = dist;
                best = i;
              }
            }
            onHover(best);
          }}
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
                  {fmtCompact(v, hasDecimals)}
                  {allPercent ? ' %' : ''}
                </text>
              </g>
            );
          })}

          {useBars ? (
            effectiveLabels.map((lbl, idx) => {
              const groupCenter = padL + slotW * idx + slotW / 2;
              const groupW = Math.min(slotW * 0.76, effectiveSeries.length * 40);
              const barW = Math.max(
                8,
                (groupW - (effectiveSeries.length - 1) * 4) /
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
                    const bx = startX + sIdx * (barW + 4);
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
                          {s.label} · {lbl} : {formatSeriesValue(division, val, s)}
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
                    {timeScope === 'period' || count <= 4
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
                  strokeOpacity="0.4"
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
                  {count <= 4 ? lbl : shortPeriodLabel(lbl, isMonths)}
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
                    const active = activeHover === i;
                    return (
                      <g key={i}>
                        {active && (
                          <circle
                            cx={xLine(i)}
                            cy={yAt(v)}
                            r={9}
                            fill={s.color}
                            fillOpacity="0.16"
                          />
                        )}
                        <circle
                          cx={xLine(i)}
                          cy={yAt(v)}
                          r={active ? 5.2 : 3.6}
                          fill={s.color}
                          stroke="#FFFFFF"
                          strokeWidth={1.6}
                        >
                          <title>
                            {s.label} · {effectiveLabels[i]} :{' '}
                            {formatSeriesValue(division, v, s)}
                          </title>
                        </circle>
                      </g>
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

        {activeHover != null && effectiveLabels[activeHover] && (() => {
          const cx = anchorX(activeHover);
          const leftPct = (cx / svgW) * 100;
          const flipLeft = leftPct > 58;
          return (
            <div
              role="status"
              className="pointer-events-none absolute top-3 z-20 min-w-[210px] max-w-[290px] rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs px-3 py-2.5 shadow-lg text-xs space-y-1.5"
              style={
                flipLeft
                  ? { right: `calc(${(100 - leftPct).toFixed(2)}% + 12px)` }
                  : { left: `calc(${leftPct.toFixed(2)}% + 12px)` }
              }
            >
              <div className="font-bold text-navy border-b border-slate-100 pb-1">
                {effectiveLabels[activeHover]}
              </div>
              {effectiveSeries.map((s) => {
                const val = s.plotValues[activeHover];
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
                      <span className="truncate">{s.label}</span>
                    </span>
                    <strong className="text-navy shrink-0">
                      {formatSeriesValue(division, val, s)}
                    </strong>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function SmallMultipleCard({
  division,
  item,
  labels,
  isMonths,
  chartKind,
  timeScope,
  periodLabel,
}: {
  division: 'DPA' | 'DPPA';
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
  const maxY =
    division === 'DPA' && item.percent ? 100 : niceMax(Math.max(0, ...nums));
  const delta =
    item.compEnd != null && item.compStart != null
      ? round2(item.compEnd - item.compStart)
      : null;
  const pct = formatDeltaPct(item.compEnd, item.compStart);
  const varLabel = formatVariationLabel(item.compEnd, item.compStart, pct);

  const W = 400;
  const H = 156;
  const padL = 48;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = Math.max(1, effectiveLabels.length);
  const useBars =
    chartKind === 'bar' || timeScope === 'period' || count === 1;
  const xLine = (i: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (plotW * i) / (count - 1);
  const yAt = (v: number) =>
    padT + plotH - (plotH * Math.max(0, v)) / (maxY || 1);
  const slotW = plotW / count;
  const [cardHover, setCardHover] = useState<number | null>(null);
  const activeCardHover =
    cardHover != null && cardHover < count ? cardHover : null;
  const cardAnchorX = (i: number) =>
    useBars ? padL + slotW * i + slotW / 2 : xLine(i);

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
              {formatSeriesValue(
                division,
                timeScope === 'period' ? item.current : item.total,
                item,
              )}
            </div>
            <div
              title={item.compHint}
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

        <div className="relative">
          <svg
            className="w-full block cursor-crosshair"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={item.label}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (!rect.width) return;
              const relX = ((e.clientX - rect.left) / rect.width) * W;
              let best = 0;
              let bestDist = Infinity;
              for (let i = 0; i < count; i++) {
                const dist = Math.abs(cardAnchorX(i) - relX);
                if (dist < bestDist) {
                  bestDist = dist;
                  best = i;
                }
              }
              setCardHover(best);
            }}
            onPointerLeave={() => setCardHover(null)}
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
                    {fmtCompact(v, division === 'DPPA' && item.kind === 'decimal')}
                  </text>
                </g>
              );
            })}

            {useBars ? (
              effectiveLabels.map((lbl, i) => {
                const v = vals[i] ?? 0;
                const barW = Math.min(36, slotW * 0.58);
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
                      fillOpacity={
                        activeCardHover == null || activeCardHover === i
                          ? 0.9
                          : 0.45
                      }
                    >
                      <title>
                        {lbl} : {formatSeriesValue(division, v, item)}
                      </title>
                    </rect>
                    {(count <= 6 || i % 2 === 0 || i === count - 1) && (
                      <text
                        x={padL + slotW * i + slotW / 2}
                        y={padT + plotH + 17}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={activeCardHover === i ? 700 : 400}
                        fill={activeCardHover === i ? '#0F2D47' : '#475569'}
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
                {activeCardHover != null && (
                  <line
                    x1={xLine(activeCardHover)}
                    x2={xLine(activeCardHover)}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#0F2D47"
                    strokeOpacity="0.35"
                    strokeDasharray="3 3"
                  />
                )}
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
                    <g key={i}>
                      {activeCardHover === i && (
                        <circle
                          cx={xLine(i)}
                          cy={yAt(v)}
                          r={7.5}
                          fill={item.color}
                          fillOpacity="0.18"
                        />
                      )}
                      <circle
                        cx={xLine(i)}
                        cy={yAt(v)}
                        r={activeCardHover === i ? 4.4 : 3}
                        fill={item.color}
                        stroke="#FFFFFF"
                        strokeWidth={1.2}
                      >
                        <title>
                          {effectiveLabels[i]} :{' '}
                          {formatSeriesValue(division, v, item)}
                        </title>
                      </circle>
                    </g>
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
                      fontWeight={activeCardHover === i ? 700 : 400}
                      fill={activeCardHover === i ? '#0F2D47' : '#475569'}
                    >
                      {shortPeriodLabel(lbl, isMonths)}
                    </text>
                  ) : null,
                )}
              </>
            )}
          </svg>

          {activeCardHover != null && effectiveLabels[activeCardHover] && (() => {
            const cx = cardAnchorX(activeCardHover);
            const leftPct = (cx / W) * 100;
            const flipLeft = leftPct > 55;
            const val = vals[activeCardHover];
            return (
              <div
                role="status"
                className="pointer-events-none absolute top-1 z-20 rounded-lg border border-slate-200 bg-white/95 backdrop-blur-xs px-2.5 py-1 shadow-md text-[11px] tabular-nums whitespace-nowrap"
                style={
                  flipLeft
                    ? { right: `calc(${(100 - leftPct).toFixed(2)}% + 8px)` }
                    : { left: `calc(${leftPct.toFixed(2)}% + 8px)` }
                }
              >
                <span className="text-slate-500 mr-1.5">
                  {effectiveLabels[activeCardHover]} :
                </span>
                <strong className="text-navy">
                  {formatSeriesValue(division, val ?? null, item)}
                </strong>
              </div>
            );
          })()}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 tabular-nums">
          <span>
            {timeScope === 'period' ? `Actuel (${periodLabel})` : 'Cumul période'}{' '}
            :{' '}
            <strong className="text-navy">
              {formatSeriesValue(
                division,
                timeScope === 'period' ? item.current : item.total,
                item,
              )}
            </strong>
          </span>
          <span>
            {timeScope === 'period'
              ? `Préc. : ${formatSeriesValue(division, item.previous, item)}`
              : item.compHint}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function ReportingBiExplorer({
  division = 'DPA',
  analysis,
  filters,
  onUpdateFilters,
  yearOptions,
}: {
  division?: 'DPA' | 'DPPA';
  analysis: ExplorerAnalysis;
  filters: Filters;
  onUpdateFilters: (changes: Partial<Filters>) => void;
  yearOptions?: number[];
}) {
  const { indicators, periods, results, bi } = analysis;
  const isDppa = division === 'DPPA';
  const palette = isDppa ? BI_SERIES_COLORS_DPPA : BI_SERIES_COLORS_DPA;
  const sectionShort = isDppa ? DPPA_SECTION_SHORT : DPA_SECTION_SHORT;
  const sectionOrder = isDppa
    ? ['I', 'II', 'III', 'IV', 'IV bis', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
    : ['I', 'II', 'III', 'IV', 'V', 'VI'];

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const ind of indicators) {
      if (ind.sectionCode) set.add(ind.sectionCode);
    }
    return sectionOrder.filter((s) => set.has(s));
  }, [indicators, sectionOrder]);

  const availableYears = useMemo(() => {
    const base =
      yearOptions && yearOptions.length > 0
        ? [...yearOptions]
        : Array.from(
            { length: 7 },
            (_, i) => Math.max(filters.year, new Date().getFullYear()) - i,
          );
    return [...new Set(base)].sort((a, b) => a - b);
  }, [yearOptions, filters.year]);

  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [rubricFilter, setRubricFilter] = useState<string>('ALL');
  const [paramSearch, setParamSearch] = useState<string>('');
  const [chartKind, setChartKind] = useState<ChartKind>('line');
  const [viewContent, setViewContent] = useState<ViewContent>('both');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const layout: 'combined' | 'separate' = filters.layout ?? 'combined';

  // Derive active TimeScope deterministically from filters
  const activeTimeScope: TimeScope = useMemo(() => {
    if (filters.trend === 'years') return 'interannual';
    if (filters.compareMode && filters.compareMode !== 'interannual') {
      return filters.compareMode;
    }
    if (filters.compareMonths && filters.compareMonths.length > 0) {
      const sorted = [...new Set(filters.compareMonths)].sort((a, b) => a - b);
      const isRange =
        sorted.length >= 2 &&
        sorted.every((m, idx) => idx === 0 || m === sorted[idx - 1] + 1);
      return isRange ? 'range' : 'months';
    }
    return 'year';
  }, [filters.trend, filters.compareMode, filters.compareMonths]);

  // Derived month range bounds for 'range' tab
  const currentRange = useMemo(() => {
    const ms =
      filters.compareMonths && filters.compareMonths.length > 0
        ? [...new Set(filters.compareMonths)].sort((a, b) => a - b)
        : [1, Math.min(12, Math.max(3, filters.month))];
    return { from: ms[0], to: ms[ms.length - 1] };
  }, [filters.compareMonths, filters.month]);

  // Derived selected months list for 'months' tab
  const currentSelectedMonths = useMemo(() => {
    if (filters.compareMonths && filters.compareMonths.length > 0) {
      return [...new Set(filters.compareMonths)].sort((a, b) => a - b);
    }
    return [1, 2, 3];
  }, [filters.compareMonths]);

  // Derived selected years list for 'interannual' tab
  const currentSelectedYears = useMemo(() => {
    if (filters.compareYears && filters.compareYears.length > 0) {
      return [...new Set(filters.compareYears)].sort((a, b) => a - b);
    }
    return Array.from(
      { length: filters.span },
      (_, idx) => filters.year - filters.span + 1 + idx,
    ).filter((y) => y >= 1900);
  }, [filters.compareYears, filters.span, filters.year]);

  const applyRange = (from: number, to: number) => {
    const start = Math.max(1, Math.min(12, Math.min(from, to)));
    const end = Math.max(start, Math.min(12, Math.max(from, to)));
    const rangeMonths = Array.from(
      { length: end - start + 1 },
      (_, i) => start + i,
    );
    onUpdateFilters({
      compareMode: 'range',
      trend: 'months',
      compareMonths: rangeMonths,
      compareYears: undefined,
    });
  };

  const toggleMonthChip = (m: number) => {
    const exists = currentSelectedMonths.includes(m);
    if (exists && currentSelectedMonths.length <= 1) return;
    const next = exists
      ? currentSelectedMonths.filter((x) => x !== m)
      : [...currentSelectedMonths, m].sort((a, b) => a - b);
    onUpdateFilters({
      compareMode: 'months',
      trend: 'months',
      compareMonths: next,
      compareYears: undefined,
    });
  };

  const toggleYearChip = (y: number) => {
    const exists = currentSelectedYears.includes(y);
    if (exists && currentSelectedYears.length <= 1) return;
    const next = exists
      ? currentSelectedYears.filter((x) => x !== y)
      : [...currentSelectedYears, y].sort((a, b) => a - b);
    onUpdateFilters({
      compareMode: 'interannual',
      trend: 'years',
      compareMonths: undefined,
      compareYears: next,
    });
  };

  const handleTimeScopeChange = (nextScope: TimeScope) => {
    if (nextScope === 'period') {
      onUpdateFilters({
        compareMode: 'period',
        trend: 'months',
        compareMonths: undefined,
        compareYears: undefined,
      });
    } else if (nextScope === 'range') {
      const defFrom =
        filters.compareMonths?.length && filters.compareMonths.length < 12
          ? Math.min(...filters.compareMonths)
          : 1;
      const defTo =
        filters.compareMonths?.length && filters.compareMonths.length < 12
          ? Math.max(...filters.compareMonths)
          : Math.max(3, Math.min(12, filters.month));
      applyRange(defFrom, defTo);
    } else if (nextScope === 'months') {
      const next =
        filters.compareMonths?.length && filters.compareMonths.length > 0
          ? [...new Set(filters.compareMonths)].sort((a, b) => a - b)
          : [1, Math.min(12, Math.max(2, filters.month)), 3].filter(
              (v, idx, arr) => arr.indexOf(v) === idx,
            );
      onUpdateFilters({
        compareMode: 'months',
        trend: 'months',
        compareMonths: next.sort((a, b) => a - b),
        compareYears: undefined,
      });
    } else if (nextScope === 'year') {
      onUpdateFilters({
        compareMode: 'year',
        trend: 'months',
        compareMonths: undefined,
        compareYears: undefined,
      });
    } else {
      onUpdateFilters({
        compareMode: 'interannual',
        trend: 'years',
        compareMonths: undefined,
        compareYears: currentSelectedYears.length
          ? currentSelectedYears
          : [Math.max(2020, filters.year - 1), filters.year],
      });
    }
  };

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

  const presets = useMemo(() => {
    const byId = new Set(indicators.map((i) => i.id));
    const defs = isDppa
      ? [
          {
            id: 'dppa_ml',
            label: 'Marché local & Halles (I & II)',
            ids: [
              'I_total_inspecte',
              'I_total_saisie',
              'II_qte_controlee',
              'II_qte_saisie',
            ].filter((id) => byId.has(id)),
          },
          {
            id: 'dppa_etab',
            label: 'Établissements PP/PDP & Aq. (IV)',
            ids: [
              'IVA_pp_total_insp',
              'IVA_pdp_total_insp',
              'IVB_total_insp',
            ].filter((id) => byId.has(id)),
          },
          {
            id: 'dppa_front',
            label: 'Import vs Export PP (V & VI)',
            ids: ['V_pp_total_imp_admis', 'VI_total_t_exporte'].filter((id) =>
              byId.has(id),
            ),
          },
          {
            id: 'dppa_suivi',
            label: 'Suivi, Labo & Certificats (VII–IX)',
            ids: ['VII_total', 'VIII_tot_microbio', 'IX_total_general'].filter(
              (id) => byId.has(id),
            ),
          },
        ]
      : [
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
  }, [indicators, isDppa]);

  const series: SeriesItem[] = useMemo(() => {
    const indMap = new Map(indicators.map((i) => [i.id, i]));

    const buildComp = (
      vals: (number | null)[],
      current: number | null,
      previous: number | null,
    ) => {
      if (activeTimeScope === 'period') {
        return {
          compStart: previous,
          compEnd: current,
          compHint: `vs période précédente`,
        };
      }
      if (periods.length === 1) {
        const p = periods[0];
        const matchesHeaderScope =
          p.year === filters.year &&
          (p.month === 0
            ? filters.mode === 'year'
            : filters.mode === 'month' && p.month === filters.month);
        return {
          compStart: matchesHeaderScope ? previous : null,
          compEnd: vals[0] ?? null,
          compHint: matchesHeaderScope ? 'vs période précédente' : p.label,
        };
      }
      const nonNullIdxs = vals
        .map((v, i) => (v != null ? i : -1))
        .filter((i) => i >= 0);
      if (nonNullIdxs.length >= 2) {
        const firstI = nonNullIdxs[0];
        const lastI = nonNullIdxs[nonNullIdxs.length - 1];
        return {
          compStart: vals[firstI],
          compEnd: vals[lastI],
          compHint: `${periods[firstI]?.label} → ${periods[lastI]?.label}`,
        };
      }
      return {
        compStart: previous,
        compEnd: current,
        compHint: 'vs période précédente',
      };
    };

    if (results.length > 1 && selectedIds.length === 1) {
      const ind = indMap.get(selectedIds[0]);
      if (!ind) return [];
      const kind: 'decimal' | 'integer' =
        ind.kind ?? (ind.integer ? 'integer' : isDppa ? 'decimal' : 'integer');
      return results.map((group, idx) => {
        const vals = group.trend.map((pt) => pt.values[ind.id] ?? null);
        const rawSum = vals.reduce<number>((sum, v) => sum + (v ?? 0), 0);
        const total = kind === 'decimal' ? round2(rawSum) : Math.round(rawSum);
        const current = group.current.values[ind.id] ?? null;
        const previous = group.previous.values[ind.id] ?? null;
        const comp = buildComp(vals, current, previous);
        return {
          id: `${group.id}:${ind.id}`,
          label: `${group.name} — ${ind.label}`,
          rubric: ind.rubric,
          color: palette[idx % palette.length],
          percent: Boolean(ind.percent),
          kind,
          unit: ind.unit,
          current,
          previous,
          values: vals,
          total,
          ...comp,
        };
      });
    }

    return selectedIds
      .map((id, idx): SeriesItem | null => {
        const ind = indMap.get(id);
        if (!ind) return null;
        const kind: 'decimal' | 'integer' =
          ind.kind ??
          (ind.integer ? 'integer' : isDppa ? 'decimal' : 'integer');
        const isPercent = Boolean(ind.percent);
        const sumAt = (vals: (number | null)[]) => {
          const present = vals.filter((v): v is number => v != null);
          if (!present.length) return null;
          const sum = present.reduce((a, b) => a + b, 0);
          if (isPercent) return Math.round(sum / present.length);
          return kind === 'decimal' ? round2(sum) : Math.round(sum);
        };
        const current = sumAt(results.map((r) => r.current.values[id] ?? null));
        const previous = sumAt(
          results.map((r) => r.previous.values[id] ?? null),
        );
        const values = periods.map((_, pIdx) =>
          sumAt(results.map((r) => r.trend[pIdx]?.values[id] ?? null)),
        );
        const presentVals = values.filter((v): v is number => v != null);
        const rawSum = presentVals.reduce<number>((sum, v) => sum + v, 0);
        const total = isPercent
          ? presentVals.length
            ? Math.round(rawSum / presentVals.length)
            : 0
          : kind === 'decimal'
            ? round2(rawSum)
            : Math.round(rawSum);
        const comp = buildComp(values, current, previous);
        return {
          id,
          label: ind.label,
          rubric: ind.rubric,
          color: palette[idx % palette.length],
          percent: isPercent,
          kind,
          unit: ind.unit,
          current,
          previous,
          values,
          total,
          ...comp,
        };
      })
      .filter((x): x is SeriesItem => x !== null);
  }, [
    indicators,
    results,
    selectedIds,
    periods,
    activeTimeScope,
    filters.year,
    filters.month,
    filters.mode,
    isDppa,
    palette,
  ]);

  const periodLabels = periods.map((p) => p.label);
  const effectiveTableLabels =
    activeTimeScope === 'period'
      ? ['Précédente', analysis.period]
      : periodLabels;
  const horizonSummary =
    activeTimeScope === 'period'
      ? `${analysis.period} vs précédente`
      : formatHorizonLabel(filters, periods);

  const accentBg = isDppa ? 'bg-sky-800 text-white' : 'bg-navy text-white';
  const accentText = isDppa ? 'text-sky-700' : 'text-teal';
  const secondaryBg = isDppa ? 'bg-sky-700 text-white' : 'bg-teal text-white';

  return (
    <article className="panel space-y-4">
      {/* Header + 5 Temporal Comparison Modes */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-navy flex items-center gap-2 text-base">
            <SlidersHorizontal
              size={18}
              className={accentText}
              aria-hidden="true"
            />
            {isDppa
              ? 'Studio d’analyse multi-paramètres DPPA'
              : 'Studio d’analyse multi-paramètres (Power BI)'}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Comparez un ou plusieurs paramètres sur une plage de mois, entre
            plusieurs mois ou entre années · {bi.scopeLabel} ·{' '}
            <strong className="text-navy">{horizonSummary}</strong>
          </p>
        </div>

        <div
          className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
          role="tablist"
          aria-label="Horizon d’analyse comparative"
        >
          {(
            [
              ['period', 'M vs M-1'],
              ['range', 'Plage de mois'],
              ['months', 'Mois au choix'],
              ['year', `12 mois (${filters.year})`],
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
                  ? `${accentBg} shadow-xs`
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Contextual Temporal Selection Panel */}
      {activeTimeScope === 'range' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy">
              <CalendarRange
                size={15}
                className={accentText}
                aria-hidden="true"
              />
              Comparer sur une période donnée
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['T1 · Jan–Mar', 1, 3],
                  ['T2 · Avr–Juin', 4, 6],
                  ['T3 · Jul–Sep', 7, 9],
                  ['T4 · Oct–Déc', 10, 12],
                  ['S1 · Jan–Juin', 1, 6],
                  ['S2 · Jul–Déc', 7, 12],
                ] as const
              ).map(([lbl, from, to]) => {
                const isActive =
                  currentRange.from === from && currentRange.to === to;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => applyRange(from, to)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                      isActive
                        ? `${secondaryBg} border-transparent`
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span>Année</span>
              <select
                aria-label="Année de la plage"
                className="!py-1 !px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                value={filters.year}
                onChange={(e) =>
                  onUpdateFilters({ year: Number(e.target.value) })
                }
              >
                {[...availableYears].reverse().map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span>Du mois</span>
              <select
                aria-label="Mois de début de la plage"
                className="!py-1 !px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                value={currentRange.from}
                onChange={(e) => {
                  const nextFrom = Number(e.target.value);
                  applyRange(nextFrom, Math.max(nextFrom, currentRange.to));
                }}
              >
                {months.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span>Au mois</span>
              <select
                aria-label="Mois de fin de la plage"
                className="!py-1 !px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                value={currentRange.to}
                onChange={(e) => {
                  const nextTo = Number(e.target.value);
                  applyRange(Math.min(currentRange.from, nextTo), nextTo);
                }}
              >
                {months.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-xs text-slate-600 tabular-nums">
              {currentRange.to - currentRange.from + 1} mois sélectionnés
            </span>
          </div>
        </div>
      )}

      {activeTimeScope === 'months' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy">
                <Calendar size={15} className={accentText} aria-hidden="true" />
                Comparer plusieurs mois de l’année ({currentSelectedMonths.length}{' '}
                sélectionné{currentSelectedMonths.length > 1 ? 's' : ''})
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <span>Année :</span>
                <select
                  aria-label="Année des mois à comparer"
                  className="!py-1 !px-2 text-xs bg-white border border-slate-200 rounded-lg"
                  value={filters.year}
                  onChange={(e) =>
                    onUpdateFilters({ year: Number(e.target.value) })
                  }
                >
                  {[...availableYears].reverse().map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateFilters({
                    compareMode: 'months',
                    trend: 'months',
                    compareMonths: [1, 2, 3],
                    compareYears: undefined,
                  })
                }
                className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              >
                Jan–Mar
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFilters({
                    compareMode: 'months',
                    trend: 'months',
                    compareMonths: [1, 3, 6, 9, 12],
                    compareYears: undefined,
                  })
                }
                className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              >
                Jalons (T1–T4)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateFilters({
                    compareMode: 'months',
                    trend: 'months',
                    compareMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
                    compareYears: undefined,
                  })
                }
                className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              >
                Tous (12)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
            {months.map((m, idx) => {
              const num = idx + 1;
              const checked = currentSelectedMonths.includes(num);
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleMonthChip(num)}
                  className={`px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                    checked
                      ? `${secondaryBg} border-transparent shadow-2xs`
                      : 'bg-white border-slate-200 text-slate-600 hover:text-navy hover:border-slate-300'
                  }`}
                >
                  {m.slice(0, 4)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTimeScope === 'interannual' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy">
              <Calendar size={15} className={accentText} aria-hidden="true" />
              Comparer entre une, deux ou plusieurs années (
              {currentSelectedYears.length} sélectionnée
              {currentSelectedYears.length > 1 ? 's' : ''})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['1 an', [filters.year]],
                  ['2 ans', [filters.year - 1, filters.year]],
                  ['3 ans', [filters.year - 2, filters.year - 1, filters.year]],
                  [
                    '5 ans',
                    Array.from({ length: 5 }, (_, i) => filters.year - 4 + i),
                  ],
                ] as const
              ).map(([lbl, yrs]) => {
                const validYrs = yrs.filter((y) => y >= 1900);
                const isMatch =
                  currentSelectedYears.length === validYrs.length &&
                  validYrs.every((y, i) => currentSelectedYears[i] === y);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      onUpdateFilters({
                        compareMode: 'interannual',
                        trend: 'years',
                        compareMonths: undefined,
                        compareYears: [...validYrs],
                      })
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                      isMatch
                        ? `${accentBg} border-transparent`
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {availableYears.map((y) => {
                const checked = currentSelectedYears.includes(y);
                return (
                  <button
                    key={y}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleYearChip(y)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                      checked
                        ? `${secondaryBg} border-transparent shadow-2xs`
                        : 'bg-white border-slate-200 text-slate-600 hover:text-navy hover:border-slate-300'
                    }`}
                  >
                    {checked && <Check size={12} aria-hidden="true" />}
                    {y}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Base de comparaison annuelle"
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFilters({ compareYearScope: undefined })
                  }
                  className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                    filters.compareYearScope !== 'month'
                      ? `${accentBg}`
                      : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  Année complète
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFilters({ compareYearScope: 'month' })
                  }
                  className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                    filters.compareYearScope === 'month'
                      ? `${accentBg}`
                      : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  Même mois ({months[filters.month - 1].slice(0, 4)})
                </button>
              </div>
              {filters.compareYearScope === 'month' && (
                <select
                  aria-label="Mois de référence entre années"
                  className="!py-1 !px-2 text-xs bg-white border border-slate-200 rounded-lg"
                  value={filters.month}
                  onChange={(e) =>
                    onUpdateFilters({ month: Number(e.target.value) })
                  }
                >
                  {months.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cascading Section + Rubric Slicers */}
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
                    {sectionShort[sec] ?? `Section ${sec}`}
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
      </div>

      {/* Multi-Parameter Picker */}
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
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-navy hover:bg-slate-100 whitespace-nowrap"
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
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-navy whitespace-nowrap"
            >
              <RotateCcw size={12} aria-hidden="true" />
              Réinitialiser
            </button>
          </div>
        </div>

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
                          backgroundColor: palette[colorIdx % palette.length],
                          borderColor: palette[colorIdx % palette.length],
                        }
                      : { borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' }
                  }
                >
                  {isChecked && (
                    <Check size={11} className="text-white" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 leading-snug">
                  <span className={`text-[10px] font-bold ${accentText} mr-1`}>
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

      {/* Visualization Toolbar */}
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                layout === 'combined'
                  ? secondaryBg
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Columns2 size={13} aria-hidden="true" />
              Ensemble (Superposé)
            </button>
            <button
              type="button"
              onClick={() => onUpdateFilters({ layout: 'separate' })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                layout === 'separate'
                  ? secondaryBg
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
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                chartKind === 'line'
                  ? accentBg
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              <Activity size={13} aria-hidden="true" />
              Courbes
            </button>
            <button
              type="button"
              onClick={() => setChartKind('bar')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                chartKind === 'bar'
                  ? accentBg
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
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                viewContent === id
                  ? accentBg
                  : 'text-slate-600 hover:text-navy'
              }`}
            >
              {id === 'table' && <Table2 size={12} aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Hover Legend Bar */}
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
                      {formatSeriesValue(division, val, s)}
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
            division={division}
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
                division={division}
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
                    {activeTimeScope === 'period' ||
                    effectiveTableLabels.length <= 4
                      ? lbl
                      : shortPeriodLabel(lbl, filters.trend === 'months')}
                  </th>
                ))}
                {activeTimeScope !== 'period' &&
                  effectiveTableLabels.length > 1 && (
                    <th className="text-right whitespace-nowrap">
                      {series.every((s) => s.percent) ? 'Moy.' : 'Total'}
                    </th>
                  )}
                <th
                  className="text-right whitespace-nowrap"
                  title="Variation sur la fenêtre comparée"
                >
                  Var.
                </th>
              </tr>
            </thead>
            <tbody>
              {series.map((s) => {
                const rowVals =
                  activeTimeScope === 'period'
                    ? [s.previous, s.current]
                    : s.values;
                const pct = formatDeltaPct(s.compEnd, s.compStart);
                const varTxt = formatVariationLabel(
                  s.compEnd,
                  s.compStart,
                  pct,
                );
                const delta =
                  s.compEnd != null && s.compStart != null
                    ? s.compEnd - s.compStart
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
                          <span
                            className={`text-xs font-bold ${accentText} mr-1`}
                          >
                            {s.rubric}
                          </span>
                          {s.label}
                        </span>
                      </span>
                    </th>
                    {rowVals.map((val, idx) => (
                      <td key={idx} className="text-right tabular-nums">
                        {formatSeriesValue(division, val, s)}
                      </td>
                    ))}
                    {activeTimeScope !== 'period' &&
                      effectiveTableLabels.length > 1 && (
                        <td className="text-right tabular-nums font-bold text-navy">
                          {formatSeriesValue(division, s.total, s)}
                        </td>
                      )}
                    <td
                      title={s.compHint}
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
