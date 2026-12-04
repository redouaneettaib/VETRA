'use client';

import { Anchor, Beef, Landmark } from 'lucide-react';
import {
  DCA_SPACE_META,
  DIVISIONS,
  type CentralDivisionCode,
  type WorkspaceSpace,
} from '@/lib/divisions';

export default function DivisionHub({
  activeSpace,
  allowedDivisions,
  canAccessDca,
  onSelectSpace,
  compact = false,
}: {
  activeSpace: WorkspaceSpace;
  allowedDivisions: CentralDivisionCode[];
  canAccessDca: boolean;
  onSelectSpace: (space: WorkspaceSpace) => void;
  compact?: boolean;
}) {
  const options: {
    code: WorkspaceSpace;
    label: string;
    shortLabel: string;
    subtitle: string;
    Icon: typeof Landmark;
    accentClass: string;
  }[] = [
    ...(canAccessDca
      ? [
          {
            code: 'DCA' as const,
            label: DCA_SPACE_META.shortLabel,
            shortLabel: 'DCA · Pilotage',
            subtitle: 'Vision transversale DPA & DPPA',
            Icon: Landmark,
            accentClass: 'is-dca',
          },
        ]
      : []),
    ...(allowedDivisions.includes('DPA')
      ? [
          {
            code: 'DPA' as const,
            label: DIVISIONS.DPA.shortLabel,
            shortLabel: 'DPA · Produits Animaux',
            subtitle: 'Contrôle sanitaire PAOA',
            Icon: Beef,
            accentClass: 'is-dpa',
          },
        ]
      : []),
    ...(allowedDivisions.includes('DPPA')
      ? [
          {
            code: 'DPPA' as const,
            label: DIVISIONS.DPPA.shortLabel,
            shortLabel: 'DPPA · Pêche & Aquaculture',
            subtitle: 'Contrôle sanitaire PP & Aquaculture',
            Icon: Anchor,
            accentClass: 'is-dppa',
          },
        ]
      : []),
  ];

  if (options.length <= 1 && compact) {
    const only = options[0];
    if (!only) return null;
    const Icon = only.Icon;
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy">
        <Icon size={14} className="text-teal shrink-0" aria-hidden="true" />
        <span>{only.label}</span>
      </div>
    );
  }

  return (
    <div
      className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1"
      role="tablist"
      aria-label="Espace métier DCA / DPA / DPPA"
    >
      {options.map(({ code, shortLabel, subtitle, Icon, accentClass }) => {
        const isActive = activeSpace === code;
        const activeStyle =
          code === 'DCA'
            ? 'bg-navy text-white border-navy'
            : code === 'DPPA'
              ? 'bg-sky-700 text-white border-sky-700'
              : 'bg-teal text-white border-teal';

        return (
          <button
            key={code}
            type="button"
            role="tab"
            aria-selected={isActive}
            title={subtitle}
            onClick={() => onSelectSpace(code)}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors border ${accentClass} ${
              isActive
                ? activeStyle
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-navy'
            }`}
          >
            <Icon size={14} aria-hidden="true" className="shrink-0" />
            <span>{shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
