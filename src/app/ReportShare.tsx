'use client';

import { useId, useRef, useState } from 'react';
import { Check, Copy, Download, Share2 } from 'lucide-react';

export default function ReportShare({
  url,
  title,
  disabled = false,
  ariaLabel,
}: {
  url: string;
  title: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [cached, setCached] = useState<{ url: string; file: File } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const message = `e-Reporting · Reporting DPA (ONSSA)\n${title}`;
  const currentFile = cached?.url === url ? cached.file : null;

  function openFallback(errMsg = '') {
    setError(errMsg);
    setCopied(false);
    dialog.current?.showModal();
  }

  async function prepare() {
    if (disabled) return;
    if (!navigator.share || !navigator.canShare) {
      openFallback();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error('Le PDF n’a pas pu être préparé.');
      const filename =
        response.headers
          .get('Content-Disposition')
          ?.match(/filename="([^"]+)"/)?.[1] ?? 'e-Reporting.pdf';
      const document = new File([await response.blob()], filename, {
        type: 'application/pdf',
      });
      if (navigator.canShare({ files: [document] })) {
        setCached({ url, file: document });
        try {
          await navigator.share({ files: [document], title, text: message });
        } catch (shareErr) {
          if (!(shareErr instanceof Error) || shareErr.name !== 'AbortError') {
            openFallback();
          }
        }
      } else {
        openFallback();
      }
    } catch (cause) {
      openFallback(
        cause instanceof Error ? cause.message : 'Partage indisponible',
      );
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (disabled || !currentFile) return;
    try {
      await navigator.share({ files: [currentFile], title, text: message });
    } catch (cause) {
      if (!(cause instanceof Error) || cause.name !== 'AbortError') {
        openFallback();
      }
    }
  }

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  }

  const label = busy
    ? 'Préparation du partage…'
    : ariaLabel || 'Partager le rapport (PDF)';

  return (
    <>
      <button
        type="button"
        className="vetra-action-icon vetra-action-share"
        title={disabled ? 'Exploitation non autorisée avant validation' : label}
        aria-label={label}
        disabled={disabled || busy}
        onClick={currentFile ? share : prepare}
      >
        <Share2
          size={19}
          aria-hidden="true"
          className={busy ? 'animate-pulse' : undefined}
        />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="vetra-mail-dialog"
      >
        <div className="space-y-4">
          <h2 id={titleId} className="text-xl font-semibold text-navy">
            Partager le rapport
          </h2>
          <p className="text-sm text-slate-600">
            <strong className="text-navy">{title}</strong> — Téléchargez le
            document PDF pour le transmettre via votre messagerie ou application
            de partage.
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <a
              href={url}
              className="btn green inline-flex items-center gap-2 text-sm"
            >
              <Download size={15} aria-hidden="true" />
              Télécharger le PDF
            </a>
            <button
              type="button"
              className="btn alt inline-flex items-center gap-2 text-sm"
              onClick={copyReference}
            >
              {copied ? (
                <>
                  <Check size={15} aria-hidden="true" className="text-teal" />
                  Référence copiée
                </>
              ) : (
                <>
                  <Copy size={15} aria-hidden="true" />
                  Copier la référence
                </>
              )}
            </button>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              className="btn alt text-sm"
              onClick={() => dialog.current?.close()}
            >
              Fermer
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
