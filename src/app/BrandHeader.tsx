'use client';

import { useEffect, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';

export const LOGO_PROPOSALS = [
  {
    id: '1',
    name: 'Proposition 1 — Écu & Barres',
    description:
      'Bouclier institutionnel, barres de progression et flèche de reporting.',
    src: '/logos/ereporting-logo-1.jpg',
  },
  {
    id: '2',
    name: 'Proposition 2 — Document & Courbe',
    description:
      'Feuille de rapport numérique et courbe analytique connectée.',
    src: '/logos/ereporting-logo-2.jpg',
  },
  {
    id: '3',
    name: 'Proposition 3 — Jauge & Indicateurs',
    description:
      'Anneau statistique multicolore encadrant les barres consolidées.',
    src: '/logos/ereporting-logo-3.jpg',
  },
  {
    id: '4',
    name: 'Proposition 4 — Badge & Tendance',
    description:
      'Emblème bleu nuit avec ruban de tendance ascendante et barres vertes.',
    src: '/logos/ereporting-logo-4.jpg',
  },
] as const;

const STORAGE_KEY = 'ereporting_logo_proposal';
const LOGO_EVENT = 'ereporting-logo-change';

export default function BrandHeader({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string>('1');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && LOGO_PROPOSALS.some((p) => p.id === saved)) {
        setSelectedId(saved);
      }
    } catch {
      // ignore storage errors
    }

    const sync = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail && LOGO_PROPOSALS.some((p) => p.id === detail)) {
        setSelectedId(detail);
      }
    };
    window.addEventListener(LOGO_EVENT, sync);
    return () => window.removeEventListener(LOGO_EVENT, sync);
  }, []);

  function chooseLogo(id: string) {
    setSelectedId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<string>(LOGO_EVENT, { detail: id }));
  }

  const active =
    LOGO_PROPOSALS.find((item) => item.id === selectedId) ?? LOGO_PROPOSALS[0];

  return (
    <div className="space-y-1.5">
      <div className="brand">
        <span className="vetra-onssa-brand">
          <img
            src="/onssa-transparent.png"
            alt="ONSSA"
            referrerPolicy="no-referrer"
          />
        </span>
        <img
          src={active.src}
          alt="e-Reporting — Reporting DPA"
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={
            'inline-flex items-center gap-1.5 text-[11px] font-medium rounded-md px-2 py-0.5 transition-colors ' +
            (compact
              ? 'text-slate-300 hover:text-white hover:bg-white/10'
              : 'text-slate-500 hover:text-navy hover:bg-slate-100')
          }
          title="Comparer les 4 propositions de logo e-Reporting"
        >
          <Palette size={12} aria-hidden="true" />
          <span>Logos e-Reporting (4 propositions)</span>
        </button>
      </div>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ereporting-logo-picker-title"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h2
                  id="ereporting-logo-picker-title"
                  className="text-lg font-bold text-navy"
                >
                  Propositions de logo — e-Reporting (Reporting DPA)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Cliquez sur une proposition pour l’appliquer immédiatement dans
                  l’écran de connexion et le portail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:text-navy hover:bg-slate-100"
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {LOGO_PROPOSALS.map((logo) => {
                const isSelected = logo.id === active.id;
                return (
                  <button
                    key={logo.id}
                    type="button"
                    onClick={() => chooseLogo(logo.id)}
                    className={
                      'group text-left rounded-xl border-2 p-3.5 transition-all bg-white ' +
                      (isSelected
                        ? 'border-teal ring-2 ring-teal/20 shadow-sm'
                        : 'border-slate-200 hover:border-navy/40 hover:shadow-xs')
                    }
                  >
                    <div className="aspect-[16/7] w-full rounded-lg bg-white border border-slate-100 flex items-center justify-center p-3 overflow-hidden">
                      <img
                        src={logo.src}
                        alt={logo.name}
                        className="max-h-full max-w-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-navy">
                          {logo.name}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {logo.description}
                        </p>
                      </div>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2 py-0.5 shrink-0">
                          <Check size={12} />
                          Actif
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                className="btn"
                onClick={() => setPickerOpen(false)}
              >
                Valider cet aperçu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
