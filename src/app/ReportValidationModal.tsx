'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Calendar,
  FileSpreadsheet,
  FileText,
  Home,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';

export type WorkflowActionType = 'soumettre' | 'valider' | 'revoquer';

export type PendingWorkflowAction = {
  id: string;
  act: WorkflowActionType;
  serviceName: string;
  periodLabel: string;
  rubricCount?: number;
  divisionCode?: 'DPA' | 'DPPA';
};

export type ValidationSuccessState = {
  act: 'soumettre' | 'valider';
  reportId: string;
  serviceName: string;
  periodLabel: string;
  divisionCode?: 'DPA' | 'DPPA';
};

type Props = {
  pending: PendingWorkflowAction | null;
  success: ValidationSuccessState | null;
  submitting: boolean;
  onCancelPending: () => void;
  onConfirmPending: (reason: string) => void;
  onReturnHome: () => void;
  onDownload: (reportId: string, type: 'xlsx' | 'pdf') => void;
};

const AUTO_REDIRECT_SECONDS = 5;

export default function ReportValidationModal({
  pending,
  success,
  submitting,
  onCancelPending,
  onConfirmPending,
  onReturnHome,
  onDownload,
}: Props) {
  const [reason, setReason] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(AUTO_REDIRECT_SECONDS);
  const [paused, setPaused] = useState(false);
  const redirectedRef = useRef(false);
  const onReturnHomeRef = useRef(onReturnHome);
  onReturnHomeRef.current = onReturnHome;

  const pendingKey = pending ? `${pending.id}:${pending.act}` : '';
  const successKey = success ? `${success.reportId}:${success.act}` : '';

  useEffect(() => {
    setReason('');
  }, [pendingKey]);

  useEffect(() => {
    if (!successKey) {
      redirectedRef.current = false;
      setSecondsLeft(AUTO_REDIRECT_SECONDS);
      setPaused(false);
      return;
    }
    redirectedRef.current = false;
    setSecondsLeft(AUTO_REDIRECT_SECONDS);
    setPaused(false);
  }, [successKey]);

  useEffect(() => {
    if (!successKey || paused) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!redirectedRef.current) {
            redirectedRef.current = true;
            window.setTimeout(() => onReturnHomeRef.current(), 80);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [successKey, paused]);

  useEffect(() => {
    if (!pendingKey && !successKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (successKey) {
        onReturnHomeRef.current();
      } else if (!submitting) {
        onCancelPending();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingKey, successKey, submitting, onCancelPending]);

  if (!pending && !success) return null;

  if (success) {
    const isFinalApproval = success.act === 'valider';
    const progressPct = paused
      ? 100
      : Math.max(0, Math.min(100, (secondsLeft / AUTO_REDIRECT_SECONDS) * 100));

    return (
      <div
        className="vetra-val-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vetra-val-success-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onReturnHome();
        }}
      >
        <div className="vetra-val-card is-success">
          <div className="vetra-val-accent-bar" aria-hidden="true" />

          <div className="vetra-val-seal-wrap" aria-hidden="true">
            <div className="vetra-val-seal-ring" />
            <div className="vetra-val-seal">
              <BadgeCheck size={34} strokeWidth={2.2} />
            </div>
          </div>

          <p className="vetra-val-overline">Confirmation de validation</p>

          <h2 id="vetra-val-success-title" className="vetra-val-title">
            {isFinalApproval
              ? 'Rapport définitivement validé'
              : 'Rapport mensuel validé avec succès'}
          </h2>

          <p className="vetra-val-desc">
            {isFinalApproval
              ? `Le rapport mensuel a été officiellement validé et intégré au tableau de bord ainsi qu’aux indicateurs ${success.divisionCode ?? 'DPA'}.`
              : 'Votre rapport mensuel complet a été validé, verrouillé et transmis pour visa final.'}
          </p>

          <div className="vetra-val-meta">
            <div className="vetra-val-meta-item">
              <Building2 size={15} className="text-teal shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="vetra-val-meta-label">Service vétérinaire</span>
                <strong className="vetra-val-meta-value">{success.serviceName}</strong>
              </div>
            </div>
            <div className="vetra-val-meta-item">
              <Calendar size={15} className="text-teal shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="vetra-val-meta-label">Période validée</span>
                <strong className="vetra-val-meta-value">{success.periodLabel}</strong>
              </div>
            </div>
          </div>

          <div className="vetra-val-actions">
            <button
              type="button"
              className="vetra-val-btn-primary"
              onClick={onReturnHome}
              autoFocus
            >
              <Home size={17} aria-hidden="true" />
              <span>Retour à l’écran d’accueil</span>
            </button>

            {isFinalApproval ? (
              <div className="vetra-val-export-row">
                <button
                  type="button"
                  className="vetra-val-btn-ghost"
                  onClick={() => {
                    setPaused(true);
                    onDownload(success.reportId, 'xlsx');
                  }}
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Exporter Excel</span>
                </button>
                <button
                  type="button"
                  className="vetra-val-btn-ghost"
                  onClick={() => {
                    setPaused(true);
                    onDownload(success.reportId, 'pdf');
                  }}
                >
                  <FileText size={15} aria-hidden="true" />
                  <span>Exporter PDF</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center">
                L’exploitation (Excel / PDF) sera activée dès la validation
                définitive du rapport.
              </p>
            )}
          </div>

          <div className="vetra-val-countdown" aria-live="polite">
            <div className="vetra-val-countdown-track">
              <div
                className="vetra-val-countdown-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="vetra-val-countdown-text">
              {paused
                ? 'Redirection automatique en pause · cliquez sur « Retour à l’écran d’accueil » lorsque vous avez terminé.'
                : `Redirection automatique vers l’écran d’accueil dans ${secondsLeft} seconde${secondsLeft > 1 ? 's' : ''}…`}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!pending) return null;

  const isRevoke = pending.act === 'revoquer';
  const isValidate = pending.act === 'valider';

  return (
    <div
      className="vetra-val-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vetra-val-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancelPending();
      }}
    >
      <div className={`vetra-val-card ${isRevoke ? 'is-danger' : 'is-confirm'}`}>
        <button
          type="button"
          className="vetra-val-close"
          disabled={submitting}
          onClick={onCancelPending}
          aria-label="Fermer"
        >
          <X size={18} />
        </button>

        <div
          className={`vetra-val-icon-badge ${isRevoke ? 'is-danger' : ''}`}
          aria-hidden="true"
        >
          {isRevoke ? (
            <RotateCcw size={24} />
          ) : isValidate ? (
            <BadgeCheck size={26} />
          ) : (
            <ShieldCheck size={26} />
          )}
        </div>

        <h2 id="vetra-val-confirm-title" className="vetra-val-title">
          {isRevoke
            ? 'Révoquer ce rapport mensuel ?'
            : isValidate
              ? 'Valider définitivement le rapport ?'
              : 'Valider et soumettre le rapport complet ?'}
        </h2>

        <p className="vetra-val-desc">
          {isRevoke
            ? 'Le rapport sera déverrouillé et renvoyé au service vétérinaire pour correction.'
            : isValidate
              ? `Cette validation définitive officialise les données dans le tableau de bord et les indicateurs ${pending.divisionCode ?? 'DPA'}.`
              : 'Toutes les rubriques sont complétées. Une fois validé, le rapport sera verrouillé en lecture seule et transmis pour visa final.'}
        </p>

        <div className="vetra-val-meta">
          <div className="vetra-val-meta-item">
            <Building2 size={15} className="text-teal shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="vetra-val-meta-label">Service vétérinaire</span>
              <strong className="vetra-val-meta-value">{pending.serviceName}</strong>
            </div>
          </div>
          <div className="vetra-val-meta-item">
            <Calendar size={15} className="text-teal shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="vetra-val-meta-label">Période</span>
              <strong className="vetra-val-meta-value">
                {pending.periodLabel}
                {pending.rubricCount
                  ? ` · ${pending.rubricCount} rubriques`
                  : ''}
              </strong>
            </div>
          </div>
        </div>

        {isRevoke && (
          <label className="vetra-val-reason-label">
            <span>Motif obligatoire de révocation</span>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              placeholder="Précisez les corrections attendues…"
              className="vetra-val-reason-input"
              autoFocus
            />
          </label>
        )}

        <div className="vetra-val-confirm-actions">
          <button
            type="button"
            className="vetra-val-btn-secondary"
            disabled={submitting}
            onClick={onCancelPending}
          >
            Annuler
          </button>
          <button
            type="button"
            className={
              isRevoke ? 'vetra-val-btn-danger' : 'vetra-val-btn-primary'
            }
            disabled={submitting || (isRevoke && !reason.trim())}
            onClick={() => onConfirmPending(reason.trim())}
          >
            {submitting && (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? 'Traitement en cours…'
                : isRevoke
                  ? 'Confirmer la révocation'
                  : isValidate
                    ? 'Valider définitivement'
                    : 'Confirmer la validation'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
