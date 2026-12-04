'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  BadgeCheck,
  Beef,
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  FileBarChart2,
  Landmark,
  Layers,
  MapPin,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { format, months } from '@/lib/analytics';
import type { DcaDivisionFilter, DcaOverview } from '@/lib/dca-analytics';
import type { CentralDivisionCode } from '@/lib/divisions';
import { formatDppaValue } from '@/lib/dppa-forms';
import { formatReportStatus } from '@/lib/status';
import ReportEmail from './ReportEmail';
import ReportShare from './ReportShare';

type Any = Record<string, any>;

function niceMax100(vals: number[]): number {
  const m = Math.max(100, ...vals);
  return Math.min(100, Math.ceil(m / 20) * 20);
}

export default function DcaDashboard({
  regions,
  services,
  initialYear,
  initialMonth,
  onOpenDivisionSpace,
}: {
  regions: Any[];
  services: Any[];
  initialYear: number;
  initialMonth: number;
  onOpenDivisionSpace?: (
    division: CentralDivisionCode,
    serviceId?: string,
  ) => void;
}) {
  const [division, setDivision] = useState<DcaDivisionFilter>('ALL');
  const [regionId, setRegionId] = useState('all');
  const [serviceId, setServiceId] = useState('all');
  const [status, setStatus] = useState('ALL');
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [trend, setTrend] = useState<'months' | 'years'>('months');
  const [span, setSpan] = useState<3 | 5 | 10>(5);
  const [overview, setOverview] = useState<DcaOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<
    'synthese' | 'regions' | 'manquants' | 'matrice'
  >('synthese');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const currentMaxYear = Math.max(initialYear, new Date().getFullYear()) + 1;
  const minYear = Math.min(2020, initialYear - 5);
  const yearOptions = Array.from(
    { length: currentMaxYear - minYear + 1 },
    (_, i) => currentMaxYear - i,
  );

  const visibleServices = services.filter(
    (s: Any) => regionId === 'all' || s.division?.regionId === regionId,
  );

  const queryParams = new URLSearchParams({
    division,
    regionId,
    serviceId,
    status,
    mode,
    year: String(year),
    month: String(month),
    trend,
    span: String(span),
  });
  const queryString = queryParams.toString();

  useEffect(() => {
    setLoading(true);
    setError('');
    const controller = new AbortController();
    fetch(`/api/dca/overview?${queryString}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok)
          throw new Error(
            data.error || 'Impossible de charger le pilotage DCA.',
          );
        if (!controller.signal.aborted) {
          setOverview(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Erreur serveur');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString]);

  const xlsxUrl = `/api/dca/export?${queryString}&type=xlsx`;
  const pdfUrl = `/api/dca/export?${queryString}&type=pdf`;
  const emailEndpoint = `/api/dca/export/email?${queryString}`;

  return (
    <section className="space-y-5">
      {/* DCA Institutional Header */}
      <div className="rounded-2xl bg-navy text-white px-5 py-6 md:px-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300 mb-1">
            <Landmark size={14} aria-hidden="true" />
            <span>Direction du Contrôle de l&apos;Alimentation (DCA)</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            Pilotage transversal multi-divisions (DPA &amp; DPPA)
          </h2>
          <p className="mt-1.5 text-sm md:text-base text-blue-100 font-medium">
            {overview?.scopeLabel ?? 'Périmètre national'} ·{' '}
            {overview?.periodLabel ?? `${months[month - 1]} ${year}`}
          </p>
        </div>

        {overview && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              className="vetra-action-icon vetra-action-excel"
              href={xlsxUrl}
              aria-label="Télécharger le tableau de pilotage DCA en Excel (XLSX)"
              title="Télécharger le tableau de pilotage DCA en Excel (XLSX)"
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
              href={pdfUrl}
              aria-label="Télécharger la synthèse DCA en PDF"
              title="Télécharger la synthèse DCA en PDF"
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
              key={'dca-email-' + queryString}
              endpoint={emailEndpoint}
              title={`Pilotage DCA · ${overview.periodLabel}`}
            />
            <ReportShare
              key={'dca-share-' + queryString}
              url={pdfUrl}
              title={`Pilotage DCA · ${overview.periodLabel}`}
            />
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="panel space-y-3">
        <div className="vetra-scope-bar is-reporting">
          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <Layers size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Division centrale</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Filtrer par division"
                  className="vetra-scope-select"
                  value={division}
                  onChange={(e) =>
                    setDivision(e.target.value as DcaDivisionFilter)
                  }
                >
                  <option value="ALL">Toutes (DPA + DPPA)</option>
                  <option value="DPA">DPA · Produits Animaux</option>
                  <option value="DPPA">DPPA · Pêche &amp; Aquaculture</option>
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
              <MapPin size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Direction régionale</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Filtrer par région DCA"
                  className="vetra-scope-select"
                  value={regionId}
                  onChange={(e) => {
                    setRegionId(e.target.value);
                    setServiceId('all');
                  }}
                >
                  <option value="all">Toutes les régions</option>
                  {regions.map((r: Any) => (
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

          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <Building2 size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Service vétérinaire</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Filtrer par service DCA"
                  className="vetra-scope-select"
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  <option value="all">Tous les services</option>
                  {visibleServices.map((s: Any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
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

          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-region" aria-hidden="true">
              <FileBarChart2 size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Statut</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Filtrer par statut DCA"
                  className="vetra-scope-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="ALL">Tous les statuts</option>
                  <option value="MISSING">Manquants / Non transmis</option>
                  <option value="VALIDE">Validés</option>
                  <option value="SOUMIS">Soumis (en attente)</option>
                  <option value="BROUILLON">Brouillons</option>
                  <option value="REVOQUE">Révoqués</option>
                  <option value="CORRIGE">Corrigés</option>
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

        <div className="vetra-scope-bar is-compact">
          <label className="vetra-scope-field">
            <span className="vetra-scope-icon is-service" aria-hidden="true">
              <Calendar size={16} />
            </span>
            <span className="vetra-scope-body">
              <span className="vetra-scope-label">Période</span>
              <span className="vetra-scope-select-wrap">
                <select
                  aria-label="Mode période DCA"
                  className="vetra-scope-select"
                  value={mode}
                  onChange={(e) => {
                    const m = e.target.value as 'month' | 'year';
                    setMode(m);
                    setTrend(m === 'year' ? 'years' : 'months');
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
                  aria-label="Année DCA"
                  className="vetra-scope-select"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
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

          {mode === 'month' && (
            <>
              <span className="vetra-scope-divider" aria-hidden="true" />
              <label className="vetra-scope-field">
                <span className="vetra-scope-icon is-region" aria-hidden="true">
                  <CalendarDays size={16} />
                </span>
                <span className="vetra-scope-body">
                  <span className="vetra-scope-label">Mois</span>
                  <span className="vetra-scope-select-wrap">
                    <select
                      aria-label="Mois DCA"
                      className="vetra-scope-select"
                      value={month}
                      onChange={(e) => setMonth(Number(e.target.value))}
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
        </div>
      </div>

      {error && (
        <p className="panel text-red-800" role="alert">
          {error}
        </p>
      )}
      {loading && !overview && (
        <p className="panel" role="status">
          Chargement du pilotage transversal DCA…
        </p>
      )}

      {overview && (
        <>
          {/* Global + Division Cards */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Global Transversal Card */}
            <article className="panel border-l-4 border-l-navy space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Consolidation DCA
                </span>
                <Landmark size={17} className="text-navy" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-3xl font-bold text-navy tabular-nums">
                    {overview.divisionSummaries.global.transmissionRate} %
                  </span>
                  <p className="text-xs text-slate-600">Taux de transmission</p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {overview.divisionSummaries.global.validationRate} %
                  </span>
                  <p className="text-xs text-slate-600">Taux de validation</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 block">Attendus</span>
                  <strong className="text-navy">
                    {overview.divisionSummaries.global.expected}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Validés</span>
                  <strong className="text-emerald-700">
                    {overview.divisionSummaries.global.validated}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Manquants</span>
                  <strong className="text-rose-700">
                    {overview.divisionSummaries.global.missing}
                  </strong>
                </div>
              </div>
            </article>

            {/* DPA Card */}
            <article className="panel border-l-4 border-l-teal space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-teal">
                  DPA · Produits Animaux
                </span>
                <Beef size={17} className="text-teal" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-3xl font-bold text-navy tabular-nums">
                    {overview.divisionSummaries.dpa.transmissionRate} %
                  </span>
                  <p className="text-xs text-slate-600">Transmission DPA</p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {overview.divisionSummaries.dpa.validationRate} %
                  </span>
                  <p className="text-xs text-slate-600">Validation DPA</p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 block">Attendus</span>
                  <strong>{overview.divisionSummaries.dpa.expected}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Soumis</span>
                  <strong className="text-amber-700">
                    {overview.divisionSummaries.dpa.submitted}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Validés</span>
                  <strong className="text-emerald-700">
                    {overview.divisionSummaries.dpa.validated}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Manq.</span>
                  <strong className="text-rose-700">
                    {overview.divisionSummaries.dpa.missing}
                  </strong>
                </div>
              </div>
            </article>

            {/* DPPA Card */}
            <article className="panel border-l-4 border-l-sky-700 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-sky-800">
                  DPPA · Pêche &amp; Aquaculture
                </span>
                <Anchor size={17} className="text-sky-700" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-3xl font-bold text-navy tabular-nums">
                    {overview.divisionSummaries.dppa.transmissionRate} %
                  </span>
                  <p className="text-xs text-slate-600">Transmission DPPA</p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {overview.divisionSummaries.dppa.validationRate} %
                  </span>
                  <p className="text-xs text-slate-600">Validation DPPA</p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 block">Attendus</span>
                  <strong>{overview.divisionSummaries.dppa.expected}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Soumis</span>
                  <strong className="text-amber-700">
                    {overview.divisionSummaries.dppa.submitted}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Validés</span>
                  <strong className="text-emerald-700">
                    {overview.divisionSummaries.dppa.validated}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Manq.</span>
                  <strong className="text-rose-700">
                    {overview.divisionSummaries.dppa.missing}
                  </strong>
                </div>
              </div>
            </article>
          </div>

          {/* Sub-navigation */}
          <nav
            aria-label="Vues du pilotage DCA"
            className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 p-1.5"
          >
            {[
              { id: 'synthese', label: 'Synthèse & Indicateurs séparés' },
              {
                id: 'regions',
                label: `Comparaison régionale (${overview.regions.length})`,
              },
              {
                id: 'manquants',
                label: `Reportings manquants (${overview.missingReports.length})`,
              },
              {
                id: 'matrice',
                label: `Suivi par service (${overview.serviceMatrix.length})`,
              },
            ].map((item) => {
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id as typeof subTab)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-navy text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {subTab === 'synthese' && (
            <div className="space-y-5">
              {/* Comparative Transmission Trend */}
              <article className="panel space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-navy flex items-center gap-2">
                      <TrendingUp size={17} className="text-teal" />
                      Évolution comparée des taux de transmission &amp; validation (%)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Comparaison mensuelle ou annuelle DPA vs DPPA
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setTrend('months')}
                      className={`px-2.5 py-1 rounded-lg border font-semibold ${
                        trend === 'months'
                          ? 'bg-navy text-white border-navy'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      12 mois ({year})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrend('years')}
                      className={`px-2.5 py-1 rounded-lg border font-semibold ${
                        trend === 'years'
                          ? 'bg-navy text-white border-navy'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      Pluriannuel
                    </button>
                    {trend === 'years' && (
                      <select
                        aria-label="Horizon pluriannuel"
                        className="border rounded-lg px-2 py-1"
                        value={span}
                        onChange={(e) =>
                          setSpan(Number(e.target.value) as 3 | 5 | 10)
                        }
                      >
                        <option value={3}>3 ans</option>
                        <option value={5}>5 ans</option>
                        <option value={10}>10 ans</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-3 h-1.5 rounded bg-teal" />
                    DPA Transmission (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className="w-3 h-1.5 rounded bg-sky-700" />
                    DPPA Transmission (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
                    <span className="w-3 h-0.5 border-b-2 border-dashed border-emerald-600" />
                    Validation DPA (%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
                    <span className="w-3 h-0.5 border-b-2 border-dashed border-indigo-600" />
                    Validation DPPA (%)
                  </span>
                </div>

                {(() => {
                  const pts = overview.trendSeries;
                  const svgW = 860;
                  const svgH = 250;
                  const padL = 48;
                  const padR = 20;
                  const padT = 16;
                  const padB = 32;
                  const plotW = svgW - padL - padR;
                  const plotH = svgH - padT - padB;
                  const maxY = niceMax100([100]);
                  const xAt = (i: number) =>
                    pts.length <= 1
                      ? padL + plotW / 2
                      : padL + (plotW * i) / (pts.length - 1);
                  const yAt = (v: number) =>
                    padT + plotH - (plotH * Math.max(0, v)) / maxY;
                  const buildPath = (vals: number[]) =>
                    vals
                      .map(
                        (v, i) =>
                          `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`,
                      )
                      .join(' ');
                  const activeHover =
                    hoverIdx != null && hoverIdx < pts.length ? hoverIdx : null;
                  return (
                    <div className="overflow-x-auto">
                      <div className="relative min-w-[600px]">
                        <svg
                          className="w-full block cursor-crosshair"
                          viewBox={`0 0 ${svgW} ${svgH}`}
                          role="img"
                          aria-label="Courbe comparée des taux de transmission et validation DPA vs DPPA"
                          onPointerMove={(e) => {
                            if (!pts.length) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            if (!rect.width) return;
                            const relX =
                              ((e.clientX - rect.left) / rect.width) * svgW;
                            let best = 0;
                            let bestDist = Infinity;
                            for (let i = 0; i < pts.length; i++) {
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
                          {[0, 25, 50, 75, 100].map((v) => {
                            const yy = yAt(v);
                            return (
                              <g key={v}>
                                <line
                                  x1={padL}
                                  x2={svgW - padR}
                                  y1={yy}
                                  y2={yy}
                                  stroke={v === 0 ? '#94A3B8' : '#E2E8F0'}
                                  strokeDasharray={v > 0 ? '4 3' : undefined}
                                />
                                <text
                                  x={padL - 8}
                                  y={yy + 4}
                                  textAnchor="end"
                                  fontSize={11}
                                  fill="#475569"
                                >
                                  {v}%
                                </text>
                              </g>
                            );
                          })}
                          {activeHover != null && (
                            <line
                              x1={xAt(activeHover)}
                              x2={xAt(activeHover)}
                              y1={padT}
                              y2={padT + plotH}
                              stroke="#0F2D47"
                              strokeOpacity="0.4"
                              strokeDasharray="4 3"
                            />
                          )}
                          {pts.map((p, i) => (
                            <text
                              key={p.label}
                              x={xAt(i)}
                              y={padT + plotH + 20}
                              textAnchor="middle"
                              fontSize={11}
                              fontWeight={activeHover === i ? 700 : 400}
                              fill={activeHover === i ? '#0F2D47' : '#475569'}
                            >
                              {p.label}
                            </text>
                          ))}
                          {pts.length > 1 && (
                            <>
                              <path
                                d={buildPath(
                                  pts.map((p) => p.dpaTransmissionRate),
                                )}
                                fill="none"
                                stroke="#0B6E69"
                                strokeWidth={2.5}
                              />
                              <path
                                d={buildPath(
                                  pts.map((p) => p.dppaTransmissionRate),
                                )}
                                fill="none"
                                stroke="#0369A1"
                                strokeWidth={2.5}
                              />
                              <path
                                d={buildPath(pts.map((p) => p.dpaValidationRate))}
                                fill="none"
                                stroke="#059669"
                                strokeWidth={1.8}
                                strokeDasharray="4 3"
                              />
                              <path
                                d={buildPath(
                                  pts.map((p) => p.dppaValidationRate),
                                )}
                                fill="none"
                                stroke="#4F46E5"
                                strokeWidth={1.8}
                                strokeDasharray="4 3"
                              />
                            </>
                          )}
                          {pts.map((p, i) => {
                            const isHot = activeHover === i;
                            return (
                              <g key={p.label}>
                                <circle
                                  cx={xAt(i)}
                                  cy={yAt(p.dpaTransmissionRate)}
                                  r={isHot ? 5.2 : 3.5}
                                  fill="#0B6E69"
                                  stroke="#FFFFFF"
                                  strokeWidth={1.4}
                                >
                                  <title>
                                    {p.label} · DPA Transmis :{' '}
                                    {p.dpaTransmissionRate}% | Validés :{' '}
                                    {p.dpaValidationRate}%
                                  </title>
                                </circle>
                                <circle
                                  cx={xAt(i)}
                                  cy={yAt(p.dppaTransmissionRate)}
                                  r={isHot ? 5.2 : 3.5}
                                  fill="#0369A1"
                                  stroke="#FFFFFF"
                                  strokeWidth={1.4}
                                >
                                  <title>
                                    {p.label} · DPPA Transmis :{' '}
                                    {p.dppaTransmissionRate}% | Validés :{' '}
                                    {p.dppaValidationRate}%
                                  </title>
                                </circle>
                                {isHot && (
                                  <>
                                    <circle
                                      cx={xAt(i)}
                                      cy={yAt(p.dpaValidationRate)}
                                      r={4}
                                      fill="#059669"
                                      stroke="#FFFFFF"
                                      strokeWidth={1.2}
                                    />
                                    <circle
                                      cx={xAt(i)}
                                      cy={yAt(p.dppaValidationRate)}
                                      r={4}
                                      fill="#4F46E5"
                                      stroke="#FFFFFF"
                                      strokeWidth={1.2}
                                    />
                                  </>
                                )}
                              </g>
                            );
                          })}
                        </svg>

                        {activeHover != null && pts[activeHover] && (() => {
                          const p = pts[activeHover];
                          const leftPct = (xAt(activeHover) / svgW) * 100;
                          const flipLeft = leftPct > 58;
                          return (
                            <div
                              role="status"
                              className="pointer-events-none absolute top-2 z-20 min-w-[215px] rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs px-3 py-2.5 shadow-lg text-xs space-y-1"
                              style={
                                flipLeft
                                  ? { right: `calc(${(100 - leftPct).toFixed(2)}% + 12px)` }
                                  : { left: `calc(${leftPct.toFixed(2)}% + 12px)` }
                              }
                            >
                              <div className="font-bold text-navy border-b border-slate-100 pb-1">
                                {p.label}
                              </div>
                              <div className="flex items-center justify-between gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1.5 text-slate-600">
                                  <span className="w-2 h-2 rounded-full bg-[#0B6E69] shrink-0" />
                                  DPA Transmission
                                </span>
                                <strong className="text-navy">
                                  {p.dpaTransmissionRate} %
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1.5 text-slate-600">
                                  <span className="w-2 h-2 rounded-full bg-[#0369A1] shrink-0" />
                                  DPPA Transmission
                                </span>
                                <strong className="text-navy">
                                  {p.dppaTransmissionRate} %
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1.5 text-slate-600">
                                  <span className="w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                                  DPA Validation
                                </span>
                                <strong className="text-navy">
                                  {p.dpaValidationRate} %
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1.5 text-slate-600">
                                  <span className="w-2 h-2 rounded-full bg-[#4F46E5] shrink-0" />
                                  DPPA Validation
                                </span>
                                <strong className="text-navy">
                                  {p.dppaValidationRate} %
                                </strong>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })()}
              </article>

              {/* Strictly Segregated Division KPIs */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-600 px-1">
                  <ShieldAlert size={14} className="text-amber-600 shrink-0" />
                  <span>
                    <strong>Ségrégation stricte des indicateurs :</strong> les
                    volumes physiques et indicateurs métiers DPA (Produits
                    Animaux) et DPPA (Pêche &amp; Aquaculture) sont présentés
                    séparément sans jamais cumuler d&apos;unités incompatibles.
                  </span>
                </div>
                <div className="grid gap-5 lg:grid-cols-2">
                  {/* DPA KPIs */}
                  <article className="panel space-y-3 border-t-4 border-t-teal">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-navy flex items-center gap-2">
                        <Beef size={17} className="text-teal" />
                        Indicateurs opérationnels DPA (Validés)
                      </h3>
                      {onOpenDivisionSpace && (
                        <button
                          type="button"
                          className="text-xs font-semibold text-teal hover:underline"
                          onClick={() => onOpenDivisionSpace('DPA')}
                        >
                          Ouvrir l&apos;espace DPA →
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        {
                          label: 'Marché local contrôlé',
                          val: `${format(overview.segregatedKpis.dpa.localControleT)} t`,
                        },
                        {
                          label: 'Saisies PAOA',
                          val: `${format(overview.segregatedKpis.dpa.localSaisiesT)} t`,
                        },
                        {
                          label: 'Sorties de contrôle',
                          val: format(overview.segregatedKpis.dpa.sorties),
                        },
                        {
                          label: 'Établissements II.A',
                          val: format(overview.segregatedKpis.dpa.etabControls),
                        },
                        {
                          label: 'Agréments sanitaires',
                          val: format(overview.segregatedKpis.dpa.agrements),
                        },
                        {
                          label: 'Importations (t)',
                          val: `${format(overview.segregatedKpis.dpa.importT)} t`,
                        },
                        {
                          label: 'Exportations (t)',
                          val: `${format(overview.segregatedKpis.dpa.exportT)} t`,
                        },
                        {
                          label: 'Analyses PCPS',
                          val: format(overview.segregatedKpis.dpa.pcps),
                        },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-xl bg-slate-50 p-3 border border-slate-100"
                        >
                          <p className="text-[11px] font-semibold text-slate-500">
                            {kpi.label}
                          </p>
                          <p className="text-lg font-bold text-navy tabular-nums mt-1">
                            {kpi.val}
                          </p>
                        </div>
                      ))}
                    </div>
                  </article>

                  {/* DPPA KPIs */}
                  <article className="panel space-y-3 border-t-4 border-t-sky-700">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-navy flex items-center gap-2">
                        <Anchor size={17} className="text-sky-700" />
                        Indicateurs opérationnels DPPA (Validés)
                      </h3>
                      {onOpenDivisionSpace && (
                        <button
                          type="button"
                          className="text-xs font-semibold text-sky-700 hover:underline"
                          onClick={() => onOpenDivisionSpace('DPPA')}
                        >
                          Ouvrir l&apos;espace DPPA →
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        {
                          label: 'Quais & halles inspectés',
                          val: `${formatDppaValue(overview.segregatedKpis.dppa.localInspecteT, 'decimal')} T`,
                        },
                        {
                          label: 'Saisies PP',
                          val: `${formatDppaValue(overview.segregatedKpis.dppa.localSaisiesT, 'decimal')} T`,
                        },
                        {
                          label: 'Étab. PP/PDP & Aq.',
                          val: `${formatDppaValue(overview.segregatedKpis.dppa.etabInspectesT, 'decimal')} T`,
                        },
                        {
                          label: 'Imports admis',
                          val: `${formatDppaValue(overview.segregatedKpis.dppa.importAdmisT, 'decimal')} T`,
                        },
                        {
                          label: 'Exports contrôlés',
                          val: `${formatDppaValue(overview.segregatedKpis.dppa.exportControleT, 'decimal')} T`,
                        },
                        {
                          label: 'Inspections partielles',
                          val: formatDppaValue(
                            overview.segregatedKpis.dppa.inspectionsPartielles,
                            'integer',
                          ),
                        },
                        {
                          label: 'Certificats (auto IX)',
                          val: formatDppaValue(
                            overview.segregatedKpis.dppa.certificatsTotal,
                            'integer',
                          ),
                        },
                        {
                          label: 'Prélèvements (VIII)',
                          val: formatDppaValue(
                            overview.segregatedKpis.dppa.prelevementsTotal,
                            'integer',
                          ),
                        },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-xl bg-sky-50/50 p-3 border border-sky-100"
                        >
                          <p className="text-[11px] font-semibold text-slate-500">
                            {kpi.label}
                          </p>
                          <p className="text-lg font-bold text-navy tabular-nums mt-1">
                            {kpi.val}
                          </p>
                        </div>
                      ))}
                    </div>
                  </article>
                </div>
              </div>
            </div>
          )}

          {subTab === 'regions' && (
            <article className="panel space-y-3">
              <h3 className="text-base font-bold text-navy">
                Performance comparée par Direction régionale ({overview.periodLabel})
              </h3>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Direction régionale</th>
                      <th className="text-right">Services</th>
                      <th className="text-right">DPA Transmis</th>
                      <th className="text-right">DPA Validés</th>
                      <th className="text-right">DPPA Transmis</th>
                      <th className="text-right">DPPA Validés</th>
                      <th className="text-right">Global Validés</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.regions.map((r) => (
                      <tr key={r.id}>
                        <th scope="row">{r.name}</th>
                        <td className="text-right tabular-nums">
                          {r.serviceCount}
                        </td>
                        <td className="text-right tabular-nums">
                          {r.dpaTransmitted}/{r.dpaExpected} ({r.dpaTransmissionRate} %)
                        </td>
                        <td className="text-right tabular-nums font-semibold text-teal">
                          {r.dpaValidated}/{r.dpaExpected} ({r.dpaValidationRate} %)
                        </td>
                        <td className="text-right tabular-nums">
                          {r.dppaTransmitted}/{r.dppaExpected} ({r.dppaTransmissionRate} %)
                        </td>
                        <td className="text-right tabular-nums font-semibold text-sky-800">
                          {r.dppaValidated}/{r.dppaExpected} ({r.dppaValidationRate} %)
                        </td>
                        <td className="text-right tabular-nums font-bold text-navy">
                          {r.combinedValidationRate} %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          {subTab === 'manquants' && (
            <article className="panel space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-navy flex items-center gap-2">
                  <AlertTriangle size={17} className="text-rose-600" />
                  Reportings manquants ou non transmis ({overview.missingReports.length})
                </h3>
              </div>
              {overview.missingReports.length === 0 ? (
                <p className="text-sm text-emerald-700 font-semibold flex items-center gap-2 py-2">
                  <BadgeCheck size={16} />
                  Tous les reportings attendus ont été transmis sur ce périmètre.
                </p>
              ) : (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Division</th>
                        <th>Direction régionale</th>
                        <th>Service vétérinaire</th>
                        <th>Statut actuel</th>
                        {onOpenDivisionSpace && <th>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {overview.missingReports.map((item) => (
                        <tr
                          key={`${item.divisionCode}-${item.serviceId}-${item.month}`}
                        >
                          <td>
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${
                                item.divisionCode === 'DPPA'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.divisionCode}
                            </span>
                          </td>
                          <td>{item.regionName}</td>
                          <td>{item.serviceName}</td>
                          <td>
                            <span className={`badge ${item.status}`}>
                              {item.statusLabel}
                            </span>
                          </td>
                          {onOpenDivisionSpace && (
                            <td>
                              <button
                                type="button"
                                className="btn alt text-xs py-1 px-2.5"
                                onClick={() =>
                                  onOpenDivisionSpace(
                                    item.divisionCode,
                                    item.serviceId,
                                  )
                                }
                              >
                                Consulter
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          )}

          {subTab === 'matrice' && (
            <article className="panel space-y-3">
              <h3 className="text-base font-bold text-navy">
                Matrice multi-divisions par service ({overview.serviceMatrix.length})
              </h3>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Direction régionale</th>
                      <th>Service vétérinaire</th>
                      <th>Statut DPA</th>
                      <th className="text-right">DPA %</th>
                      <th>Statut DPPA</th>
                      <th className="text-right">DPPA %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.serviceMatrix.map((row) => (
                      <tr key={row.serviceId}>
                        <td>{row.regionName}</td>
                        <td className="font-medium text-navy">
                          {row.serviceName}
                        </td>
                        <td>
                          <span className={`badge ${row.dpaStatus}`}>
                            {row.dpaStatus === 'NON_INTRODUIT'
                              ? 'NON INTRODUIT'
                              : formatReportStatus(
                                  row.dpaStatus,
                                  row.dpaRevokedByRole,
                                )}
                          </span>
                        </td>
                        <td className="text-right tabular-nums">
                          {row.dpaCompletion} %
                        </td>
                        <td>
                          <span className={`badge ${row.dppaStatus}`}>
                            {row.dppaStatus === 'NON_INTRODUIT'
                              ? 'NON INTRODUIT'
                              : formatReportStatus(
                                  row.dppaStatus,
                                  row.dppaRevokedByRole,
                                )}
                          </span>
                        </td>
                        <td className="text-right tabular-nums">
                          {row.dppaCompletion} %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}
        </>
      )}
    </section>
  );
}
