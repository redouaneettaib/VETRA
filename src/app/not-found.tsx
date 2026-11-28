import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-6 py-12">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
          VETRA · ONSSA – DPA
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Page introuvable (404)
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          La ressource demandée n&apos;existe pas ou a été déplacée.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
        >
          Retour au portail VETRA
        </Link>
      </div>
    </main>
  );
}
