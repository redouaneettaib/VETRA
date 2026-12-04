'use client';

import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  FileBarChart2,
  Layers,
  LayoutDashboard,
  Table2,
} from 'lucide-react';
import {
  format,
  formatDeltaPct,
  formatVariationLabel,
  months,
  resolveGlobalScopeLabel,
  rubricLabels,
  type Analysis,
  type Filters,
  type Service,
} from '@/lib/analytics';
import ReportShare from './ReportShare';
import ReportEmail from './ReportEmail';
import ReportingBiDashboard from './ReportingBiDashboard';
import ReportingOverview from './ReportingOverview';
import RubricIcon from './RubricIcon';

type BiTab = 'bi' | 'dpa' | 'suivi' | 'rubrics';

export default function Reporting({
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
  const [activeTab, setActiveTab] = useState<BiTab>('bi');
  const [forcedCurveMode, setForcedCurveMode] = useState<'indicator' | null>(
    null,
  );
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    key: string;
    analysis: Analysis;
  } | null>(null);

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
    year: String(filters.year),
    month: String(filters.month),
    mode: filters.mode,
    group: filters.group,
    trend: filters.trend,
    span: String(filters.span),
  });
  if (filters.trend === 'months' && filters.compareMonths?.length) {
    filters.compareMonths.forEach((m) => params.append('compareMonth', String(m)));
  }
  if (filters.trend === 'years' && filters.compareYears?.length) {
    filters.compareYears.forEach((y) => params.append('compareYear', String(y)));
  }
  if (filters.trend === 'years' && filters.compareYearScope === 'month') {
    params.set('compareYearScope', 'month');
  }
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
          throw Error(payload.error || 'Impossible de charger le reporting.');
        if (!controller.signal.aborted) setResult({ key, analysis: payload });
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [key, canQuery]);

  const found = canQuery && result ? result.analysis : null;
  const analysis = found
    ? {
        ...found,
        metric: found.indicators.some((item) => item.id === filters.metric)
          ? filters.metric
          : found.metric,
      }
    : null;

  const exportUrl = (type: string) => {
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

  const headerScopeLabel =
    analysis?.bi.scopeLabel ?? resolveGlobalScopeLabel(services);
  const headerPeriodLabel =
    analysis?.period ??
    (filters.mode === 'year'
      ? String(filters.year)
      : `${months[filters.month - 1]} ${filters.year}`);

  const tabs: { id: BiTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'bi', label: 'Tableau de bord BI', icon: LayoutDashboard },
    { id: 'dpa', label: 'Indicateurs DPA', icon: BarChart3 },
    { id: 'suivi', label: 'Suivi des transmissions', icon: ClipboardCheck },
    { id: 'rubrics', label: 'Détail par rubrique', icon: Table2 },
  ];

  return (
    <section className="space-y-5">
      {/* Institutional BI Header with exact Service / Region / National Scope */}
      <div className="rounded-2xl bg-navy text-white px-5 py-6 md:px-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            Analyse des activités vétérinaires
          </h2>
          <p className="mt-1.5 text-sm md:text-base text-blue-100 font-medium">
            {headerScopeLabel} · {headerPeriodLabel}
          </p>
        </div>
        {analysis && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              className="vetra-action-icon vetra-action-excel"
              href={exportUrl('xlsx')}
              aria-label="Télécharger le tableau de bord BI en Excel (XLSX)"
              title="Télécharger le tableau de bord BI en Excel (XLSX)"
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
              aria-label="Télécharger le dossier exécutif BI en PDF"
              title="Télécharger le dossier exécutif BI en PDF"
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
              title={`Reporting BI · ${analysis.bi.scopeLabel} · ${analysis.period}`}
            />
            <ReportShare
              key={exportUrl('pdf')}
              url={exportUrl('pdf')}
              title={`Reporting BI · ${analysis.bi.scopeLabel} · ${analysis.period}`}
            />
          </div>
        )}
      </div>

      {/* Period & Scope Slicer Bar */}
      <div className="panel space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays size={19} className="text-teal" />
          <h3 className="font-semibold text-navy">Période et périmètre</h3>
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
                  aria-label="Type de rapport"
                  className="vetra-scope-select"
                  value={filters.mode}
                  onChange={(e) => {
                    const mode = e.target.value as Filters['mode'];
                    update({
                      mode,
                      trend: mode === 'year' ? 'years' : 'months',
                      compareMode: mode === 'year' ? 'interannual' : 'year',
                      compareMonths: undefined,
                      compareYears: undefined,
                      compareYearScope: undefined,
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
                  aria-label="Année"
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
                      aria-label="Mois"
                      className="vetra-scope-select"
                      value={filters.month}
                      onChange={(e) =>
                        update({ month: Number(e.target.value) })
                      }
                    >
                      {months.map((month, index) => (
                        <option key={month} value={index + 1}>
                          {month}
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
                  aria-label="Comparer"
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
              aria-label="Rechercher dans le périmètre"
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
            Rubriques · {filters.rubrics.length || 'Toutes'}
          </summary>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2 mt-3">
            {Object.entries(rubricLabels).map(([id, label]) => (
              <label key={id} className="flex gap-2 items-start text-sm py-1">
                <input
                  type="checkbox"
                  checked={filters.rubrics.includes(id)}
                  onChange={() => {
                    update({
                      rubrics: toggle(filters.rubrics, id),
                      metric: '',
                      metrics: [],
                    });
                  }}
                />
                {id} · {label}
              </label>
            ))}
          </div>
          {!!filters.rubrics.length && (
            <button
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
          Chargement du reporting BI…
        </p>
      )}

      {analysis && (
        <>
          {/* Power BI Report Page Switcher */}
          <nav
            aria-label="Pages du rapport BI"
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
                      ? 'bg-navy text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy'
                  }`}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* TAB 1: Power BI Executive Canvas */}
          {activeTab === 'bi' && (
            <ReportingBiDashboard
              analysis={analysis}
              filters={filters}
              onUpdateFilters={update}
              yearOptions={yearOptions}
              forcedCurveMode={forcedCurveMode}
              onClearForcedMode={() => setForcedCurveMode(null)}
            />
          )}

          {/* TAB 2: Official DPA Synthesis */}
          {activeTab === 'dpa' && (
            <div className="space-y-5">
              <article className="panel space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-navy">
                      Indicateurs DPA — Synthèse officielle ({analysis.period})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Périmètre : {analysis.bi.scopeLabel} · Comparaison vs{' '}
                      {filters.mode === 'year'
                        ? 'année précédente'
                        : 'mois précédent'}
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-slate-600 tabular-nums">
                    TIAC :{' '}
                    <strong className="text-navy">
                      {format(analysis.bi.dpa.current.tiac.foyers)}
                    </strong>{' '}
                    foyer(s) ·{' '}
                    <strong className="text-navy">
                      {format(analysis.bi.dpa.current.tiac.personnesIntoxiquees)}
                    </strong>{' '}
                    pers. intoxiquées
                  </div>
                </div>

                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Volet</th>
                        <th>Indicateur du contrôle sanitaire</th>
                        <th className="text-right">Actuel</th>
                        <th className="text-right">Précédent</th>
                        <th className="text-right">Écart</th>
                        <th className="text-right">Variation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.bi.dpa.current.indicators.map((item, idx) => {
                        const prev =
                          analysis.bi.dpa.previous.indicators[idx]?.value ?? 0;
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
                              {format(item.value)}
                            </td>
                            <td className="text-right tabular-nums text-slate-600">
                              {format(prev)}
                            </td>
                            <td className="text-right tabular-nums">
                              {delta > 0 ? '+' : ''}
                              {format(delta)}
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
                  Établissements agroalimentaires & Décisions sanitaires (II.A &
                  II.B)
                </h3>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Type d’établissement (II.A & II.B)</th>
                        <th className="text-right">Évaluations</th>
                        <th className="text-right">Inspections</th>
                        <th className="text-right">Suspensions</th>
                        <th className="text-right">Retraits</th>
                        <th className="text-right">Rétablissements</th>
                        <th className="text-right">Agréments</th>
                        <th className="text-right">Éval. agrément</th>
                        <th className="text-right">Éval. suivi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.bi.dpa.current.establishments.map((est, idx) =>
                        est.isHeading ? (
                          <tr key={idx} className="bg-teal/10 font-semibold">
                            <th scope="row" colSpan={9}>
                              {est.label}
                            </th>
                          </tr>
                        ) : (
                          <tr
                            key={idx}
                            className={
                              est.isTotal
                                ? 'font-semibold bg-slate-50'
                                : est.isTopLevel
                                  ? 'bg-teal/10 font-semibold'
                                  : ''
                            }
                          >
                            <th
                              scope="row"
                              className={
                                est.isTotal || est.isTopLevel ? '' : 'pl-6'
                              }
                            >
                              {est.label}
                            </th>
                            <td className="text-right tabular-nums">
                              {format(est.evaluations)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.inspections)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.suspensions)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.retraits)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.retablissements)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.agrements)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.evaluationsAgrement)}
                            </td>
                            <td className="text-right tabular-nums">
                              {format(est.evaluationsSuivi)}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </article>
            </div>
          )}

          {/* TAB 3: Operational Transmission Tracking */}
          {activeTab === 'suivi' && <ReportingOverview analysis={analysis} />}

          {/* TAB 4: Detailed Rubric Drill-Down */}
          {activeTab === 'rubrics' && (
            <div className="panel space-y-3">
              <div>
                <h3 className="font-bold text-navy text-lg">
                  Rapports détaillés par rubrique · {analysis.bi.scopeLabel}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Écart par rapport{' '}
                  {filters.mode === 'year'
                    ? 'à l’année précédente'
                    : 'au mois précédent'}
                  . Cliquez sur un indicateur pour afficher sa courbe dédiée dans
                  le Tableau de bord BI.
                </p>
              </div>
              {Object.entries(rubricLabels)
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
                                      className="text-left hover:underline text-teal"
                                      onClick={() => {
                                        update({
                                          metric: field.id,
                                          metrics: [field.id],
                                        });
                                        setForcedCurveMode('indicator');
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
                                        : Math.round(now - prev);
                                    const pct = formatDeltaPct(now, prev);
                                    return (
                                      <td key={group.id} className="min-w-36">
                                        <b className="tabular-nums">
                                          {format(now, field.percent)}
                                        </b>
                                        {prev != null && (
                                          <div className="text-xs text-slate-600 tabular-nums">
                                            Préc. {format(prev, field.percent)}
                                          </div>
                                        )}
                                        {delta != null && (
                                          <div className="text-xs text-slate-600 tabular-nums">
                                            Écart {delta > 0 ? '+' : ''}
                                            {format(delta)}
                                            {field.percent ? ' pts' : ''}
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
