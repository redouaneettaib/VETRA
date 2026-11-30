'use client';

import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  GitBranch,
  Landmark,
  MapPin,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';
import {
  allowedManualProfiles,
  canViewFullManual,
  mapUserRoleToManualProfile,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  WORKFLOW_STAGES,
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
    label: 'Direction centrale',
    sublabel: 'Pilotage & validation nationale',
    Icon: Landmark,
  },
  {
    key: 'regional',
    label: 'Direction régionale',
    sublabel: 'DR & Chef de division',
    Icon: MapPin,
  },
  {
    key: 'service',
    label: 'Chef de service',
    sublabel: 'SV territorial & Directeur DCSP',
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

type ManualChapter = 'profile' | 'workflow' | 'reporting';

export default function UserManual({ userRole }: { userRole?: string | null }) {
  const fullAccess = canViewFullManual(userRole);
  const visibleProfiles = allowedManualProfiles(userRole);
  const defaultProfile = mapUserRoleToManualProfile(userRole);
  const [selectedProfile, setSelectedProfile] =
    useState<ManualProfileKey>(defaultProfile);
  const [chapter, setChapter] = useState<ManualChapter>('profile');

  const effectiveProfile = visibleProfiles.includes(selectedProfile)
    ? selectedProfile
    : defaultProfile;
  const activeGuide = PROFILE_GUIDES[effectiveProfile];

  return (
    <section className="space-y-5">
      {/* Official Institutional Header */}
      <div className="rounded-2xl bg-navy text-white px-5 py-6 md:px-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-200 mb-1.5">
            <BookOpen size={15} aria-hidden="true" />
            Documentation officielle · e-Reporting DPA · ONSSA
          </div>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            {fullAccess
              ? 'Manuel d’utilisation complet par profil'
              : `Manuel d’utilisation — ${activeGuide.title}`}
          </h2>
          <p className="mt-1.5 text-sm md:text-base text-blue-100">
            {fullAccess
              ? 'Procédures opérationnelles détaillées de tous les profils, circuit de validation complet et guide d’exploitation du Reporting officiel Power BI.'
              : 'Procédures opérationnelles dédiées à votre profil, circuit de validation et guide d’exploitation du Reporting officiel Power BI.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={`/api/manual?profile=${effectiveProfile}`}
            className="inline-flex items-center gap-2 rounded-xl bg-teal hover:bg-teal/90 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
          >
            <Download size={15} aria-hidden="true" />
            {fullAccess
              ? `PDF (${activeGuide.title})`
              : 'Télécharger mon manuel (PDF)'}
          </a>
          {fullAccess && (
            <a
              href="/api/manual?profile=all"
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white px-3.5 py-2.5 text-xs md:text-sm font-semibold transition-colors"
            >
              <FileSpreadsheet size={15} aria-hidden="true" />
              Manuel complet (PDF)
            </a>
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

      {/* Chapter Navigation Bar */}
      <nav
        aria-label="Chapitres du manuel d’utilisation"
        className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-slate-200/90 p-1.5 print:hidden"
      >
        {(
          [
            [
              'profile',
              fullAccess ? 'Guides par profil (4)' : `Mon guide (${activeGuide.title})`,
              ClipboardList,
            ],
            [
              'workflow',
              fullAccess
                ? 'Workflow complet & Matrice des droits'
                : 'Workflow & mes droits',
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

      {/* CHAPTER 1: DETAILED GUIDE BY PROFILE */}
      {chapter === 'profile' && (
        <div className="space-y-5">
          {/* Profile Selector Cards — visible ONLY for Admin & Direction centrale */}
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

          {/* Active Profile Overview Banner */}
          <article className="panel space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-teal">
                  Profil · {activeGuide.rolesLabel}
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
                  Périmètre d’accès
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

            {/* Step-by-Step Operational Guide */}
            <div className="space-y-3 pt-1">
              <h4 className="text-base font-bold text-navy">
                Procédures opérationnelles pas à pas
              </h4>
              <div className="space-y-3">
                {activeGuide.steps.map((step) => (
                  <div
                    key={step.number}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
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
                  </div>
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

      {/* CHAPTER 2: COMPLETE WORKFLOW & PERMISSIONS MATRIX */}
      {chapter === 'workflow' && (
        <div className="space-y-5">
          {/* Visual Flow Strip */}
          <article className="panel space-y-4">
            <div>
              <h3 className="text-lg font-bold text-navy flex items-center gap-2">
                <GitBranch size={18} className="text-teal" aria-hidden="true" />
                Cycle de vie complet d’un rapport mensuel
              </h3>
              <p className="text-sm text-slate-600 mt-0.5">
                Du démarrage de la saisie par le Chef de service jusqu’à la
                validation définitive alimentant le Reporting officiel Power BI.
              </p>
            </div>

            {/* Linear Main Path + Revocation Branch */}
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
                  4. VALIDE (officiel + BI)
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

          {/* Permissions Matrix — Full for Admin/Direction centrale, Scoped for Regional & Service */}
          <article className="panel space-y-3">
            <div>
              <h3 className="text-lg font-bold text-navy">
                {fullAccess
                  ? 'Matrice complète des droits et responsabilités par profil'
                  : `Vos droits et responsabilités — ${activeGuide.title}`}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {fullAccess
                  ? 'Synthèse des accès et actions autorisées pour l’ensemble des rôles de la plateforme.'
                  : 'Synthèse des accès et actions autorisées pour votre profil.'}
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
                        <th>Direction centrale</th>
                        <th>Directeur régional</th>
                        <th>Chef de division</th>
                        <th>Chef de service / DCSP</th>
                      </>
                    ) : effectiveProfile === 'regional' ? (
                      <>
                        <th>Directeur régional</th>
                        <th>Chef de division</th>
                      </>
                    ) : (
                      <th>Chef de service / Directeur DCSP</th>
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
                          <td className="text-xs">{row.division}</td>
                          <td className="text-xs">{row.service}</td>
                        </>
                      ) : effectiveProfile === 'regional' ? (
                        <>
                          <td className="text-xs">{row.regional}</td>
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

      {/* CHAPTER 3: DETAILED OFFICIAL REPORTING (POWER BI) GUIDE */}
      {chapter === 'reporting' && (
        <div className="space-y-5">
          <article className="panel space-y-3 border-l-4 border-l-teal">
            <h3 className="text-lg font-bold text-navy flex items-center gap-2">
              <SlidersHorizontal
                size={18}
                className="text-teal"
                aria-hidden="true"
              />
              Maîtriser le module Reporting officiel (Power BI)
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Le module <strong>Reporting officiel</strong> consolide
              exclusivement les rapports au statut <strong>VALIDE</strong> dans
              votre périmètre autorisé (Service vétérinaire, Direction régionale
              ou National). Il combine un tableau de bord exécutif DPA, un
              studio d’analyse multi-paramètres Power BI, un suivi opérationnel
              des transmissions et des exports Excel / PDF prêts pour diffusion
              institutionnelle.
            </p>
          </article>

          {REPORTING_MANUAL_SECTIONS.map((section) => (
            <article key={section.id} className="panel space-y-3.5">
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
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
