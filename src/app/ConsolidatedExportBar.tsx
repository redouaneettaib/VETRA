'use client';

import { Lock, Sigma } from 'lucide-react';
import { evaluateConsolidatedGate } from '@/lib/consolidated-export';
import ReportEmail from './ReportEmail';
import ReportShare from './ReportShare';

export default function ConsolidatedExportBar({
  role,
  division = 'DPA',
  year,
  month,
  monthLabel,
  scopeLabel,
  regionId = '',
  validatedCount,
  totalServiceCount,
}: {
  role: string;
  division?: 'DPA' | 'DPPA';
  year: number;
  month: number;
  monthLabel: string;
  scopeLabel: string;
  regionId?: string;
  validatedCount: number;
  totalServiceCount: number;
}) {
  const gate = evaluateConsolidatedGate({
    role,
    validatedCount,
    totalServiceCount,
    regionFiltered: Boolean(regionId),
  });
  const canExport = gate.allowed;

  const params = new URLSearchParams({
    scope: 'total',
    division,
    year: String(year),
    month: String(month),
    status: 'VALIDE',
  });
  if (regionId) {
    params.set('regionId', regionId);
  }
  const query = params.toString();
  const xlsxUrl = `/api/export?${query}&type=xlsx`;
  const pdfUrl = `/api/export?${query}&type=pdf`;
  const emailEndpoint = `/api/export/email?${query}`;

  const reportTitle = `Total consolidé ${division} ${month}/${year} · ${scopeLabel} · Validés`;
  const lockedTitle =
    gate.reason ||
    'Tous les rapports du périmètre doivent être validés avant d’exploiter le total consolidé.';

  return (
    <section
      className={
        'vetra-consolidated-bar mb-4' + (canExport ? '' : ' is-locked')
      }
      aria-label="Exportation et envoi du rapport consolidé"
    >
      <div className="vetra-consolidated-info">
        <span
          className={
            'vetra-consolidated-icon' + (canExport ? '' : ' is-locked')
          }
          aria-hidden="true"
        >
          {canExport ? <Sigma size={19} /> : <Lock size={18} />}
        </span>
        <div className="vetra-consolidated-copy">
          <div className="vetra-consolidated-heading-row">
            <h3 className="vetra-consolidated-title">
              Total consolidé — Somme des services vétérinaires
            </h3>
            <span
              className={
                'vetra-consolidated-count' +
                (canExport ? ' is-ready' : ' is-empty')
              }
            >
              {gate.validatedCount}/{gate.totalServiceCount}{' '}
              {gate.validatedCount > 1 ? 'validés' : 'validé'}
            </span>
          </div>
          <p className="vetra-consolidated-meta">
            {canExport ? (
              <>
                <strong>{scopeLabel}</strong> · {monthLabel} {year} · Somme
                consolidée de l’ensemble des {gate.totalServiceCount}{' '}
                {gate.totalServiceCount > 1
                  ? 'services vétérinaires validés'
                  : 'service vétérinaire validé'}
              </>
            ) : (
              <>
                <strong>{scopeLabel}</strong> · {monthLabel} {year} ·{' '}
                {gate.reason}
              </>
            )}
          </p>
        </div>
      </div>

      <div className="vetra-consolidated-actions">
        <span className="vetra-consolidated-actions-label">
          {canExport
            ? 'Exporter / envoyer le total'
            : 'Validation complète requise'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {canExport ? (
            <a
              href={xlsxUrl}
              download
              title="Télécharger le total consolidé en Excel (XLSX)"
              aria-label="Télécharger le total consolidé en Excel (XLSX)"
              className="vetra-action-icon vetra-action-excel"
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
          ) : (
            <button
              type="button"
              disabled
              title={lockedTitle}
              aria-label="Télécharger le total consolidé en Excel (XLSX)"
              className="vetra-action-icon vetra-action-excel"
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
          )}
          {canExport ? (
            <a
              href={pdfUrl}
              download
              title="Télécharger le total consolidé en PDF"
              aria-label="Télécharger le total consolidé en PDF"
              className="vetra-action-icon vetra-action-pdf"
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
          ) : (
            <button
              type="button"
              disabled
              title={lockedTitle}
              aria-label="Télécharger le total consolidé en PDF"
              className="vetra-action-icon vetra-action-pdf"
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
          )}
          <ReportEmail
            endpoint={emailEndpoint}
            title={reportTitle}
            disabled={!canExport}
            ariaLabel="Envoyer le total consolidé par e-mail (PDF joint)"
          />
          <ReportShare
            url={pdfUrl}
            title={reportTitle}
            disabled={!canExport}
            ariaLabel="Partager le total consolidé (PDF)"
          />
        </div>
      </div>
    </section>
  );
}
