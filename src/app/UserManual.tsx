'use client';

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Fish,
  GitBranch,
  Landmark,
  Lock,
  MapPin,
  Maximize2,
  Presentation,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  X,
} from 'lucide-react';
import {
  allowedManualProfiles,
  AUTH_FIGURES,
  canViewFullManual,
  DPPA_MANUAL_SECTIONS,
  mapUserRoleToManualProfile,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  WORKFLOW_DIAGRAMS,
  WORKFLOW_STAGES,
  type ManualFigure,
  type ManualProfileKey,
} from '@/lib/user-manual-content';

const PROFILE_TABS: {
  key: ManualProfileKey;
  label: string;
  sublabel: string;
  Icon: typeof UserCog;
}[] = [
  {
    key: 'admin',
    label: 'Administrateur national',
    sublabel: 'Structure, comptes & droits',
    Icon: UserCog,
  },
  {
    key: 'central',
    label: 'Directions centrales (DCA / DPA / DPPA)',
    sublabel: 'Pilotage national & transversal',
    Icon: Landmark,
  },
  {
    key: 'regional',
    label: 'Direction régionale & DCSP',
    sublabel: 'DR, Dir. DCSP & Chef division (DPA & DPPA)',
    Icon: MapPin,
  },
  {
    key: 'service',
    label: 'Chef de service',
    sublabel: 'SV provincial & DCSP (DPA & DPPA)',
    Icon: Building2,
  },
];

const STAGE_BADGE_STYLES: Record<
  (typeof WORKFLOW_STAGES)[number]['tone'],
  string
> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-300',
  violet: 'bg-violet-50 text-violet-800 border-violet-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-300',
  rose: 'bg-rose-50 text-rose-800 border-rose-300',
  blue: 'bg-blue-50 text-blue-800 border-blue-300',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-300',
};

type ManualChapter = 'profile' | 'dppa' | 'workflow' | 'reporting';

function FigureCard({
  figure,
  badge,
  onZoom,
}: {
  figure: ManualFigure;
  badge?: string;
  onZoom: (f: ManualFigure) => void;
}) {
  return (
    <figure className="group rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:border-teal/60 transition-colors">
      <div className="relative bg-slate-50 border-b border-slate-200/80">
        <button
          type="button"
          onClick={() => onZoom(figure)}
          className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal"
          aria-label={`Agrandir : ${figure.caption}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={figure.src}
            alt={figure.caption}
            loading="lazy"
            className="w-full h-auto max-h-[460px] object-contain mx-auto bg-white"
          />
          <span className="print:hidden absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-navy/85 text-white px-2.5 py-1 text-[11px] font-semibold opacity-90 group-hover:opacity-100 transition-opacity">
            <Maximize2 size={12} aria-hidden="true" />
            Agrandir
          </span>
        </button>
      </div>
      <figcaption className="px-3.5 py-2.5 bg-slate-50/90 flex items-start gap-2 text-xs text-slate-700">
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            figure.kind === 'workflow'
              ? 'bg-teal text-white'
              : 'bg-navy text-white'
          }`}
        >
          {badge ?? (figure.kind === 'workflow' ? 'Workflow' : 'Capture')}
        </span>
        <span className="leading-snug font-medium text-navy">
          {figure.caption}
        </span>
      </figcaption>
    </figure>
  );
}

export default function UserManual({ userRole }: { userRole?: string | null }) {
  const fullAccess = canViewFullManual(userRole);
  const visibleProfiles = allowedManualProfiles(userRole);
  const defaultProfile = mapUserRoleToManualProfile(userRole);
  const [selectedProfile, setSelectedProfile] =
    useState<ManualProfileKey>(defaultProfile);
  const [chapter, setChapter] = useState<ManualChapter>('profile');
  const [lightbox, setLightbox] = useState<ManualFigure | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const effectiveProfile = visibleProfiles.includes(selectedProfile)
    ? selectedProfile
    : defaultProfile;
  const activeGuide = PROFILE_GUIDES[effectiveProfile];

  return (
    <section className="space-y-5">
      {/* Official Institutional Header + PDF & PPTX Downloads */}
      <div className="rounded-2xl bg-navy text-white px-5 py-6 md:px-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-200 mb-1.5">
              <BookOpen size={15} aria-hidden="true" />
              Documentation officielle illustrée · e-Reporting · DCA (DPA &amp; DPPA) · ONSSA
            </div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
              {fullAccess
                ? 'Manuel complet d’utilisation illustré — DCA, DPA & DPPA (4 Volets)'
                : userRole === 'DIRECTEUR_DCSP'
                  ? 'Manuel d’utilisation illustré — Directeur DCSP (DPA & DPPA)'
                  : `Manuel d’utilisation illustré — ${activeGuide.title}`}
            </h2>
            <p className="mt-1.5 text-sm md:text-base text-blue-100">
              {fullAccess
                ? 'Guides opérationnels illustrés pour tous les profils (8 rôles RBAC), architecture multidivisionnelle DCA, canevas officiel DPPA (Sections I–X & Section IX auto-calculée), workflows et Reporting Power BI — téléchargeables en PDF et PowerPoint (PPTX).'
                : userRole === 'DIRECTEUR_DCSP'
                  ? 'Guide opérationnel illustré équivalent à celui du Directeur régional : droit de regard sur votre poste frontalier DCSP en DPA (Section IV) et en DPPA (Sections V, VI & IX), et guide du Reporting Power BI — téléchargeables en PDF et PowerPoint (PPTX).'
                  : 'Guide opérationnel illustré dédié à votre profil sur les espaces DPA et DPPA (captures HD + schémas de workflow officiels) et guide complet du Reporting Power BI — téléchargeables en PDF et PowerPoint (PPTX).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {/* Scoped / Active profile PDF & PPTX */}
            <a
              href={`/api/manual?profile=${effectiveProfile}&format=pdf`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal hover:bg-teal/90 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
            >
              <FileText size={15} aria-hidden="true" />
              {fullAccess
                ? `PDF (${activeGuide.voletNumber})`
                : 'Télécharger PDF illustré'}
            </a>
            <a
              href={`/api/manual?profile=${effectiveProfile}&format=pptx`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
            >
              <Presentation size={15} aria-hidden="true" />
              {fullAccess
                ? `PPTX (${activeGuide.voletNumber})`
                : 'Télécharger PowerPoint'}
            </a>

            {/* Full Manual PDF & PPTX — strictly restricted to Admin & Direction centrale */}
            {fullAccess && (
              <>
                <a
                  href="/api/manual?profile=all&format=pdf"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
                >
                  <Download size={15} aria-hidden="true" />
                  Complet PDF (4 volets)
                </a>
                <a
                  href="/api/manual?profile=all&format=pptx"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
                >
                  <Presentation size={15} aria-hidden="true" />
                  Complet PPTX
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white px-3 py-2.5 text-xs md:text-sm font-semibold transition-colors"
            >
              <Printer size={15} aria-hidden="true" />
              Imprimer
            </button>
          </div>
        </div>

        {/* Institutional Scope Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-2 border-t border-white/15 text-xs">
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="block text-teal-200 font-bold">DCA · DPA &amp; DPPA</span>
            <span className="text-blue-100">2 espaces métiers + pilotage DCA</span>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="block text-teal-200 font-bold">12 DR · 76 Services</span>
            <span className="text-blue-100">71 SV territoriaux + 5 DCSP</span>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="block text-teal-200 font-bold">8 Profils RBAC &amp; HD</span>
            <span className="text-blue-100">Cliquez sur un schéma pour zoomer</span>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <span className="block text-teal-200 font-bold">Éditions PDF &amp; PPTX</span>
            <span className="text-blue-100">
              {fullAccess ? 'Accès complet (4 volets + DPPA)' : `Dédié : ${activeGuide.title}`}
            </span>
          </div>
        </div>
      </div>

      {/* Chapter Navigation Bar */}
      <nav
        aria-label="Chapitres du manuel d’utilisation"
        className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 p-1.5 print:hidden"
      >
        {(
          [
            [
              'profile',
              fullAccess
                ? 'Guides illustrés par profil (4 volets)'
                : `Mon guide illustré (${activeGuide.title})`,
              ClipboardList,
            ],
            ['dppa', 'Espace DPPA & Pilotage DCA', Fish],
            [
              'workflow',
              fullAccess
                ? 'Workflows visuels & Matrice des droits'
                : 'Workflow visuel & mes droits',
              GitBranch,
            ],
            ['reporting', 'Guide Reporting officiel (Power BI)', BarChart3],
          ] as const
        ).map(([id, label, Icon]) => {
          const isCurrent = chapter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setChapter(id)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                isCurrent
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

      {/* CHAPTER 1: ILLUSTRATED GUIDE BY PROFILE */}
      {chapter === 'profile' && (
        <div className="space-y-5">
          {/* Profile Selector Cards — strictly visible ONLY for Admin & Direction centrale */}
          {fullAccess && (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 print:hidden"
              role="tablist"
              aria-label="Choisir un profil utilisateur"
            >
              {PROFILE_TABS.filter((tab) =>
                visibleProfiles.includes(tab.key),
              ).map(({ key, label, sublabel, Icon }) => {
                const isSelected = effectiveProfile === key;
                const isOwnProfile = defaultProfile === key;
                const g = PROFILE_GUIDES[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedProfile(key)}
                    className={`text-left rounded-xl border p-3.5 transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'bg-navy text-white border-navy shadow-sm'
                        : 'bg-white text-navy border-slate-200 hover:border-teal/60'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-white/15 text-teal-200'
                          : 'bg-slate-100 text-teal'
                      }`}
                    >
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-[10px] font-bold uppercase tracking-wide ${
                          isSelected ? 'text-teal-200' : 'text-teal'
                        }`}
                      >
                        {g.voletNumber}
                      </span>
                      <span className="block text-sm font-bold leading-snug">
                        {label}
                      </span>
                      <span
                        className={`block text-xs mt-0.5 ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {sublabel}
                      </span>
                      {isOwnProfile && (
                        <span
                          className={`inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wide ${
                            isSelected ? 'text-amber-300' : 'text-teal'
                          }`}
                        >
                          Votre profil actif
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Profile Illustrated Article */}
          <article className="panel space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-teal">
                  {activeGuide.voletNumber} · {activeGuide.rolesLabel}
                </p>
                <h3 className="text-xl font-bold text-navy mt-0.5">
                  {activeGuide.title}
                </h3>
                <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                  {activeGuide.mission}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 max-w-sm">
                <span className="block font-bold text-navy mb-0.5">
                  Périmètre d’accès officiel
                </span>
                {activeGuide.scopeSummary}
              </div>
            </div>

            {/* Key Accessible Modules */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                Modules accessibles pour ce profil
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {activeGuide.keyModules.map((mod) => (
                  <div
                    key={mod}
                    className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-navy"
                  >
                    <CheckCircle2
                      size={14}
                      className="text-teal shrink-0"
                      aria-hidden="true"
                    />
                    <span>{mod}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Dedicated Visual Workflow Diagram for the Active Profile */}
            <div className="space-y-2">
              <h4 className="text-base font-bold text-navy flex items-center gap-2">
                <GitBranch size={17} className="text-teal" aria-hidden="true" />
                Schéma de workflow clé — {activeGuide.title}
              </h4>
              <FigureCard
                figure={activeGuide.workflowDiagram}
                badge="Workflow clé"
                onZoom={setLightbox}
              />
            </div>

            {/* Step-by-Step Illustrated Procedures */}
            <div className="space-y-4 pt-1">
              <h4 className="text-base font-bold text-navy">
                Procédures opérationnelles pas à pas (illustrées)
              </h4>
              <div className="space-y-4">
                {activeGuide.steps.map((step) => (
                  <div
                    key={step.number}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-navy text-white text-xs font-bold tabular-nums shrink-0">
                          {step.number}
                        </span>
                        <h5 className="font-bold text-navy text-sm md:text-base">
                          {step.title}
                        </h5>
                      </div>
                      <span className="text-xs font-semibold text-teal bg-teal/10 px-2.5 py-1 rounded-md">
                        {step.action}
                      </span>
                    </div>
                    <ul className="space-y-1.5 pl-9 text-sm text-slate-700 list-disc">
                      {step.details.map((line, i) => (
                        <li key={i} className="leading-relaxed">
                          {line}
                        </li>
                      ))}
                    </ul>
                    {step.figures && step.figures.length > 0 && (
                      <div
                        className={`pt-1 grid gap-3 ${
                          step.figures.length > 1
                            ? 'grid-cols-1 lg:grid-cols-2'
                            : 'grid-cols-1'
                        }`}
                      >
                        {step.figures.map((f) => (
                          <FigureCard
                            key={f.filename}
                            figure={f}
                            badge={`Étape ${step.number}`}
                            onZoom={setLightbox}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Authentication & Password Recovery Quick Reference */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h4 className="text-base font-bold text-navy flex items-center gap-2">
                <Lock size={16} className="text-teal" aria-hidden="true" />
                Accès sécurisé & Réinitialisation du mot de passe
              </h4>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {AUTH_FIGURES.map((af) => (
                  <FigureCard
                    key={af.filename}
                    figure={af}
                    badge="Accès"
                    onZoom={setLightbox}
                  />
                ))}
              </div>
            </div>

            {/* Best Practices */}
            <div className="rounded-xl border border-teal/30 bg-teal/5 p-4 space-y-2">
              <h4 className="text-sm font-bold text-navy flex items-center gap-2">
                <ShieldCheck size={16} className="text-teal" aria-hidden="true" />
                Bonnes pratiques et points de vigilance
              </h4>
              <ul className="space-y-1.5 pl-5 text-sm text-slate-700 list-disc">
                {activeGuide.bestPractices.map((tip, i) => (
                  <li key={i} className="leading-relaxed">
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      )}

      {/* CHAPTER 1B: DEDICATED DPPA (PÊCHE & AQUACULTURE) & DCA TRANSVERSAL GUIDE */}
      {chapter === 'dppa' && (
        <div className="space-y-5">
          <article className="panel space-y-4 border-l-4 border-l-teal">
            <div>
              <h3 className="text-lg font-bold text-navy flex items-center gap-2">
                <Fish size={18} className="text-teal" aria-hidden="true" />
                Espace DPPA (Pêche &amp; Aquaculture) &amp; Architecture multidivisionnelle DCA
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed mt-1">
                Sous l’égide de la <strong>Direction du Contrôle de l’Alimentation (DCA)</strong>,
                la plateforme unique <strong>e-Reporting</strong> fédère l’espace existant{' '}
                <strong>DPA</strong> (Produits Animaux) et le nouvel espace métier{' '}
                <strong>DPPA</strong> (Produits de la Pêche et de l’Aquaculture). Chaque service
                utilise un seul identifiant mutualisé pour saisir et suivre deux rapports mensuels
                strictement indépendants, alimentant respectivement le Reporting BI DPA, le
                Reporting BI DPPA et le tableau de bord transversal DCA.
              </p>
            </div>
          </article>

          {DPPA_MANUAL_SECTIONS.map((section) => (
            <article key={section.id} className="panel space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h4 className="text-base font-bold text-navy">
                  {section.title}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  {section.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1"
                  >
                    <h5 className="text-sm font-bold text-navy">
                      {item.label}
                    </h5>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
              {section.figures && section.figures.length > 0 && (
                <div className="space-y-3 pt-1">
                  {section.figures.map((f) => (
                    <FigureCard
                      key={f.filename}
                      figure={f}
                      badge="Architecture DCA / DPPA"
                      onZoom={setLightbox}
                    />
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* CHAPTER 2: VISUAL WORKFLOWS & ROLE-SCOPED PERMISSIONS MATRIX */}
      {chapter === 'workflow' && (
        <div className="space-y-5">
          {/* Workflow Visual Diagrams */}
          <article className="panel space-y-4">
            <div>
              <h3 className="text-lg font-bold text-navy flex items-center gap-2">
                <GitBranch size={18} className="text-teal" aria-hidden="true" />
                Cycle de vie complet d’un rapport mensuel
              </h3>
              <p className="text-sm text-slate-600 mt-0.5">
                Du démarrage de la saisie par le Chef de service (SV provincial ou
                SV frontalier DCSP) jusqu’à la validation définitive par le Chef de
                division ou la Direction centrale alimentant le Reporting officiel
                Power BI, avec droit de regard permanent du Directeur régional et du
                Directeur DCSP.
              </p>
            </div>

            <FigureCard
              figure={WORKFLOW_DIAGRAMS.cycleVie}
              badge="Workflow 1"
              onZoom={setLightbox}
            />

            {fullAccess && (
              <FigureCard
                figure={WORKFLOW_DIAGRAMS.gouvernance}
                badge="Workflow 2"
                onZoom={setLightbox}
              />
            )}

            {/* Linear Quick Summary Strip */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-1.5 rounded-lg border bg-slate-100 text-slate-700 border-slate-300">
                  1. NON INTRODUIT
                </span>
                <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                <span className="px-2.5 py-1.5 rounded-lg border bg-violet-50 text-violet-800 border-violet-200">
                  2. BROUILLON (saisie 0 → 100 %)
                </span>
                <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                <span className="px-2.5 py-1.5 rounded-lg border bg-amber-50 text-amber-800 border-amber-300">
                  3. SOUMIS (lecture seule)
                </span>
                <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                <span className="px-2.5 py-1.5 rounded-lg border bg-emerald-50 text-emerald-800 border-emerald-300">
                  4. VALIDE (officiel + Power BI)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 pt-2 border-t border-slate-200/80">
                <span className="font-bold text-rose-700">
                  Boucle de correction si anomalie :
                </span>
                <span className="px-2 py-1 rounded-md border bg-rose-50 text-rose-800 border-rose-300 font-bold">
                  REVOQUE DV / REVOQUE DC (motif obligatoire)
                </span>
                <ArrowRight size={13} className="text-slate-400" aria-hidden="true" />
                <span className="px-2 py-1 rounded-md border bg-blue-50 text-blue-800 border-blue-300 font-bold">
                  CORRIGE (retransmission)
                </span>
                <ArrowRight size={13} className="text-slate-400" aria-hidden="true" />
                <span className="px-2 py-1 rounded-md border bg-emerald-50 text-emerald-800 border-emerald-300 font-bold">
                  VALIDE
                </span>
              </div>
            </div>

            {/* Detailed Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {WORKFLOW_STAGES.map((stage) => (
                <div
                  key={stage.code}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${STAGE_BADGE_STYLES[stage.tone]}`}
                    >
                      {stage.code}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {stage.label}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-navy">
                    Acteur : {stage.actor}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {stage.description}
                  </p>
                  <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                    <div>
                      <strong className="text-navy">Édition :</strong>{' '}
                      {stage.editingAllowed}
                    </div>
                    <div>
                      <strong className="text-navy">Reporting BI :</strong>{' '}
                      {stage.visibleInBi}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* Permissions Matrix — Full for Admin/Direction centrale, strictly scoped for Regional & Service */}
          <article className="panel space-y-3">
            <div>
              <h3 className="text-lg font-bold text-navy">
                {fullAccess
                  ? 'Matrice complète des droits et responsabilités par profil'
                  : `Vos droits et responsabilités — ${activeGuide.title}`}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {fullAccess
                  ? 'Synthèse des accès et actions autorisées pour l’ensemble des 8 rôles de la plateforme (DCA · DPA & DPPA).'
                  : 'Synthèse des accès et actions autorisées pour votre profil (DPA & DPPA).'}
              </p>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th className="min-w-48">Module / Action</th>
                    {fullAccess ? (
                      <>
                        <th>Admin national</th>
                        <th>Directions centrales (DCA / DPA / DPPA)</th>
                        <th>Directeur régional</th>
                        <th>Directeur DCSP</th>
                        <th>Chef de division</th>
                        <th>Chef de service (SV &amp; DCSP)</th>
                      </>
                    ) : effectiveProfile === 'regional' ? (
                      <>
                        <th>Directeur régional</th>
                        <th>Directeur DCSP</th>
                        <th>Chef de division</th>
                      </>
                    ) : (
                      <th>Chef de service (SV provincial &amp; frontalier DCSP)</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSION_MATRIX.map((row) => (
                    <tr key={row.capability}>
                      <th scope="row" className="font-semibold text-navy">
                        {row.capability}
                      </th>
                      {fullAccess ? (
                        <>
                          <td className="text-xs">{row.admin}</td>
                          <td className="text-xs">{row.central}</td>
                          <td className="text-xs">{row.regional}</td>
                          <td className="text-xs">{row.dcspDirector}</td>
                          <td className="text-xs">{row.division}</td>
                          <td className="text-xs">{row.service}</td>
                        </>
                      ) : effectiveProfile === 'regional' ? (
                        <>
                          <td className="text-xs">{row.regional}</td>
                          <td className="text-xs">{row.dcspDirector}</td>
                          <td className="text-xs">{row.division}</td>
                        </>
                      ) : (
                        <td className="text-xs">{row.service}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      )}

      {/* CHAPTER 3: ILLUSTRATED OFFICIAL REPORTING (POWER BI) GUIDE */}
      {chapter === 'reporting' && (
        <div className="space-y-5">
          <article className="panel space-y-4 border-l-4 border-l-teal">
            <div>
              <h3 className="text-lg font-bold text-navy flex items-center gap-2">
                <SlidersHorizontal
                  size={18}
                  className="text-teal"
                  aria-hidden="true"
                />
                Maîtriser le module Reporting officiel (Power BI)
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed mt-1">
                Le module <strong>Reporting officiel</strong> consolide
                exclusivement les rapports au statut <strong>VALIDE</strong> dans
                votre division active (<strong>DPA</strong> ou <strong>DPPA</strong>)
                et votre périmètre autorisé (Service vétérinaire, Direction DCSP,
                Direction régionale ou National). Il associe un tableau de bord
                exécutif (8 KPI DPA ou 8 KPI DPPA), un studio d’analyse
                multi-paramètres Power BI (1 à 8 paramètres, comparaisons sur la
                période, sur l’année ou entre années, mode Ensemble ou Séparément)
                et des exports synchronisés Excel / PDF.
              </p>
            </div>
            <FigureCard
              figure={WORKFLOW_DIAGRAMS.reportingPowerBi}
              badge="Workflow BI"
              onZoom={setLightbox}
            />
          </article>

          {REPORTING_MANUAL_SECTIONS.map((section) => (
            <article key={section.id} className="panel space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h4 className="text-base font-bold text-navy">
                  {section.title}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  {section.subtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1"
                  >
                    <h5 className="text-sm font-bold text-navy">
                      {item.label}
                    </h5>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
              {section.figures && section.figures.length > 0 && (
                <div className="space-y-3 pt-1">
                  {section.figures.map((f) => (
                    <FigureCard
                      key={f.filename}
                      figure={f}
                      badge={
                        f.kind === 'workflow'
                          ? 'Guide visuel BI'
                          : 'Capture Reporting'
                      }
                      onZoom={setLightbox}
                    />
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* HD Lightbox Modal for Zooming Workflow Diagrams & Screenshots */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-6xl w-full max-h-[92vh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-navy text-white">
              <p className="text-xs md:text-sm font-semibold truncate">
                {lightbox.caption}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-xs font-semibold shrink-0"
                aria-label="Fermer l’aperçu"
              >
                <X size={14} aria-hidden="true" />
                Fermer
              </button>
            </div>
            <div className="overflow-auto p-3 bg-slate-100 flex-1 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.src}
                alt={lightbox.caption}
                className="max-w-full max-h-[78vh] w-auto h-auto rounded-lg shadow-sm bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
