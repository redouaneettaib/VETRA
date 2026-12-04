'use client';

import { Fragment, type KeyboardEvent } from 'react';
import { Inbox, Lock, Plus, Sigma, Trash2 } from 'lucide-react';
import {
  calculateDppa,
  dppaCalculated,
  DPPA_I_CERTS,
  DPPA_I_SITES,
  DPPA_I_SPECIES,
  DPPA_II_FIELDS,
  DPPA_III_DYNAMIC_FIELDS,
  DPPA_IVB_ROWS,
  DPPA_IX_ROWS,
  DPPA_V_BLOCKS,
  DPPA_V_COLS,
  DPPA_VI_DESTINATIONS,
  DPPA_VI_ROWS,
  DPPA_VII_ROWS,
  DPPA_VIII_ROWS,
  DPPA_X_ROWS,
  dppaRecallTotalTonnes,
  formatDppaValue,
} from '@/lib/dppa-forms';

type Values = Record<string, any>;
type DynamicEntry = { rubric: string; values: (string | number)[] };

const BLOCKED_INTEGER_KEYS = new Set(['.', ',', 'e', 'E', '-', '+']);
const BLOCKED_DECIMAL_KEYS = new Set(['e', 'E', '-', '+']);

function sanitizeIntegerInput(raw: string): string {
  if (!raw) return '';
  const integerPart = raw.split(/[.,]/)[0] ?? '';
  return integerPart.replace(/[^\d]/g, '');
}

function sanitizeDecimalInput(raw: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

function focusNextInput(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter') return;
  const container = event.currentTarget.closest('table, section');
  if (!container) return;
  const inputs = Array.from(
    container.querySelectorAll<HTMLInputElement>(
      'input:not([disabled]):not([type="hidden"])',
    ),
  );
  const idx = inputs.indexOf(event.currentTarget);
  if (idx >= 0 && idx + 1 < inputs.length) {
    event.preventDefault();
    inputs[idx + 1].focus();
    inputs[idx + 1].select();
  }
}

function handleIntegerKeyDown(event: KeyboardEvent<HTMLInputElement>) {
  if (BLOCKED_INTEGER_KEYS.has(event.key)) {
    event.preventDefault();
    return;
  }
  focusNextInput(event);
}

function handleDecimalKeyDown(event: KeyboardEvent<HTMLInputElement>) {
  if (BLOCKED_DECIMAL_KEYS.has(event.key)) {
    event.preventDefault();
    return;
  }
  focusNextInput(event);
}

export function stripDppaCalculatedKeys(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (dppaCalculated.has(k)) continue;
    out[k] = v;
  }
  return out;
}

export default function DppaCanevasTable({
  rubric,
  values,
  setValues,
  editable,
}: {
  rubric: string;
  values: Values;
  setValues: (update: (old: Values) => Values) => void;
  editable: boolean;
}) {
  const setField = (key: string, nextValue: string) => {
    setValues((old) => {
      const next = { ...old };
      if (nextValue === '') {
        delete next[key];
      } else {
        next[key] = nextValue;
      }
      return next;
    });
  };

  const renderNumberInput = (
    key: string,
    kind: 'decimal' | 'integer',
    ariaLabel: string,
  ) => {
    const raw = values[key];
    const displayValue =
      raw === undefined || raw === null ? '' : String(raw);
    return (
      <input
        type="text"
        inputMode={kind === 'decimal' ? 'decimal' : 'numeric'}
        aria-label={ariaLabel}
        disabled={!editable}
        placeholder={kind === 'decimal' ? '0.00' : '0'}
        value={displayValue}
        className="text-right tabular-nums"
        onKeyDown={
          kind === 'decimal' ? handleDecimalKeyDown : handleIntegerKeyDown
        }
        onChange={(e) => {
          const sanitized =
            kind === 'decimal'
              ? sanitizeDecimalInput(e.target.value)
              : sanitizeIntegerInput(e.target.value);
          setField(key, sanitized);
        }}
      />
    );
  };

  const renderTextInput = (key: string, ariaLabel: string) => {
    const raw = values[key];
    const displayValue =
      raw === undefined || raw === null ? '' : String(raw);
    return (
      <input
        type="text"
        maxLength={500}
        aria-label={ariaLabel}
        disabled={!editable}
        placeholder="Préciser..."
        value={displayValue}
        onKeyDown={focusNextInput}
        onChange={(e) => setField(key, e.target.value)}
      />
    );
  };

  const renderOutput = (
    key: string,
    kind: 'decimal' | 'integer' = 'decimal',
  ) => {
    const computed = calculateDppa(key, values);
    return (
      <output className="tabular-nums text-right">
        {computed === undefined ? (kind === 'decimal' ? '0,00' : '0') : formatDppaValue(computed, kind)}
      </output>
    );
  };

  // === SECTION I : Quais, Halles, PDA/VDP, Marchés de gros ===
  if (rubric === 'DPPA.I') {
    return (
      <div className="space-y-5">
        <section className="vetra-table-card">
          <div className="vetra-table-card-head is-compact">
            <span className="vetra-table-meta-label">
              Quantités de produits en Tonne (2 décimales autorisées)
            </span>
            <div className="vetra-table-meta">
              <span className="vetra-table-auto-hint">
                <Sigma size={13} aria-hidden="true" />
                <span>Totaux automatiques</span>
              </span>
            </div>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th rowSpan={2} className="is-text-col">
                    Site de commercialisation
                  </th>
                  {DPPA_I_SPECIES.map((sp) => (
                    <th key={sp.id} colSpan={2} className="text-center">
                      {sp.label}
                    </th>
                  ))}
                </tr>
                <tr>
                  {DPPA_I_SPECIES.map((sp) => (
                    <Fragment key={sp.id}>
                      <th className="is-num-col">Inspectées (T)</th>
                      <th className="is-num-col">Saisies (T)</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DPPA_I_SITES.map((site) => (
                  <tr key={site.id}>
                    <th scope="row">{site.label}</th>
                    {DPPA_I_SPECIES.map((sp) => (
                      <Fragment key={`${site.id}-${sp.id}`}>
                        <td data-label={`${sp.label} · Inspectées`}>
                          {renderNumberInput(
                            `I_${site.id}_${sp.id}_insp`,
                            'decimal',
                            `${site.label} - ${sp.label} inspectées`,
                          )}
                        </td>
                        <td data-label={`${sp.label} · Saisies`}>
                          {renderNumberInput(
                            `I_${site.id}_${sp.id}_sais`,
                            'decimal',
                            `${site.label} - ${sp.label} saisies`,
                          )}
                        </td>
                      </Fragment>
                    ))}
                  </tr>
                ))}
                <tr className="bg-sky-50/70 font-semibold">
                  <th scope="row">Total Par Catégorie (T)</th>
                  {DPPA_I_SPECIES.map((sp) => (
                    <Fragment key={`tot-${sp.id}`}>
                      <td data-label={`Total ${sp.label} Inspectées`}>
                        {renderOutput(`I_tot_${sp.id}_insp`, 'decimal')}
                      </td>
                      <td data-label={`Total ${sp.label} Saisies`}>
                        {renderOutput(`I_tot_${sp.id}_sais`, 'decimal')}
                      </td>
                    </Fragment>
                  ))}
                </tr>
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total Inspecté (T)</th>
                  <td colSpan={8}>{renderOutput('I_total_inspecte', 'decimal')}</td>
                </tr>
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total Saisie (T)</th>
                  <td colSpan={8}>{renderOutput('I_total_saisie', 'decimal')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="vetra-table-card">
          <div className="vetra-table-card-head is-compact">
            <span className="vetra-table-meta-label">
              Attestations, rapports et certificats délivrés (entiers)
            </span>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th className="is-text-col">Nature du document</th>
                  <th className="is-num-col">Nombre</th>
                </tr>
              </thead>
              <tbody>
                {DPPA_I_CERTS.map((cert) => (
                  <tr key={cert.key}>
                    <th scope="row">{cert.label}</th>
                    <td data-label="Nombre">
                      {renderNumberInput(cert.key, 'integer', cert.label)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total des certificats /Rapports/Attestations</th>
                  <td data-label="Total">{renderOutput('I_cert_total', 'integer')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // === SECTION II : Restauration collective et points de vente ===
  if (rubric === 'DPPA.II') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head is-compact">
          <span className="vetra-table-meta-label">
            Restauration collective et points de vente · Sorties, lieux, quantités (T) et PV
          </span>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th className="is-text-col">Indicateur</th>
                <th className="is-num-col">Unité</th>
                <th className="is-num-col">Valeur</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_II_FIELDS.map((f) => (
                <tr key={f.key}>
                  <th scope="row">{f.label}</th>
                  <td data-label="Unité" className="text-xs text-slate-500">
                    {'unit' in f && f.unit ? 'Tonne (décimal)' : 'Nombre entier'}
                  </td>
                  <td data-label="Valeur">
                    {renderNumberInput(f.key, f.kind, f.label)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // === SECTION III : Rappel et Retrait (Tableau dynamique) ===
  if (rubric === 'DPPA.III') {
    const entries: DynamicEntry[] = Array.isArray(values.__tables)
      ? values.__tables
      : [];
    const rubricEntries = entries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.rubric === 'DPPA.III');
    const totalQty = dppaRecallTotalTonnes(values);

    const editDynamic = (index: number, update?: DynamicEntry) => {
      setValues((old) => {
        const current: DynamicEntry[] = Array.isArray(old.__tables)
          ? old.__tables
          : [];
        return {
          ...old,
          __tables:
            index >= current.length && update
              ? [...current, update]
              : current.flatMap((entry, i) =>
                  i !== index ? [entry] : update ? [update] : [],
                ),
        };
      });
    };

    const addDynamicLine = () => {
      setValues((old) => {
        const current: DynamicEntry[] = Array.isArray(old.__tables)
          ? old.__tables
          : [];
        return {
          ...old,
          __tables: [
            ...current,
            {
              rubric: 'DPPA.III',
              values: DPPA_III_DYNAMIC_FIELDS.map(() => ''),
            },
          ],
        };
      });
    };

    return (
      <section className="vetra-dynamic-wrap space-y-4">
        <div className="vetra-dynamic-toolbar">
          <div className="vetra-table-meta">
            <span>
              {rubricEntries.length}{' '}
              {rubricEntries.length > 1
                ? 'opérations déclarées'
                : 'opération déclarée'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total rappelé / retiré :{' '}
              <strong className="text-navy tabular-nums">
                {formatDppaValue(totalQty, 'decimal')} T
              </strong>
            </span>
          </div>
          {editable && (
            <button
              type="button"
              className="vetra-dynamic-add"
              disabled={entries.length >= 200}
              onClick={addDynamicLine}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Ajouter un rappel / retrait</span>
            </button>
          )}
        </div>

        {rubricEntries.length === 0 && (
          <div className="vetra-dynamic-empty">
            <span className="vetra-dynamic-empty-icon" aria-hidden="true">
              <Inbox size={20} />
            </span>
            <div>
              <p className="font-semibold text-slate-800">
                Aucun rappel ou retrait enregistré ce mois-ci
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {editable
                  ? 'Cliquez sur « Ajouter un rappel / retrait » si des produits de la pêche non conformes ont été retirés du marché local.'
                  : 'Aucune opération déclarée pour cette période.'}
              </p>
            </div>
            {editable && (
              <button
                type="button"
                className="vetra-dynamic-add"
                disabled={entries.length >= 200}
                onClick={addDynamicLine}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Ajouter une ligne</span>
              </button>
            )}
          </div>
        )}

        {rubricEntries.map(({ entry, index }, displayIdx) => (
          <fieldset key={index} className="vetra-dynamic-card">
            <div className="vetra-dynamic-card-head">
              <legend className="vetra-dynamic-legend">
                Rappel / Retrait #{displayIdx + 1}
              </legend>
              {editable && (
                <button
                  type="button"
                  className="vetra-dynamic-remove"
                  onClick={() => editDynamic(index)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Supprimer</span>
                </button>
              )}
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4 p-4">
              {DPPA_III_DYNAMIC_FIELDS.map((fieldDef, j) => (
                <label className="vetra-dyn-field" key={fieldDef.label}>
                  <span>{fieldDef.label}</span>
                  <input
                    disabled={!editable}
                    type="text"
                    inputMode={
                      fieldDef.kind === 'decimal' ? 'decimal' : 'text'
                    }
                    placeholder={fieldDef.kind === 'decimal' ? '0.00' : ''}
                    value={entry.values[j] ?? ''}
                    onKeyDown={
                      fieldDef.kind === 'decimal'
                        ? handleDecimalKeyDown
                        : focusNextInput
                    }
                    onChange={(event) => {
                      const raw = event.target.value;
                      const sanitized =
                        fieldDef.kind === 'decimal'
                          ? sanitizeDecimalInput(raw)
                          : raw;
                      const next = DPPA_III_DYNAMIC_FIELDS.map((_, i) =>
                        i === j ? sanitized : (entry.values[i] ?? ''),
                      );
                      editDynamic(index, { ...entry, values: next });
                    }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
    );
  }

  // === SECTION IV : Établissements PP et PDP ===
  if (rubric === 'DPPA.IV.A') {
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="vetra-table-card">
          <div className="vetra-table-card-head">
            <h3 className="vetra-table-card-title">
              Établissements PDP (Farine et huile de poisson)
            </h3>
            <span className="vetra-table-auto-hint">
              <Sigma size={13} aria-hidden="true" />
              <span>Totaux auto</span>
            </span>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th className="is-text-col">Établissements PDP</th>
                  <th className="is-num-col">Inspectés (T)</th>
                  <th className="is-num-col">Saisies (T)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    Quantités de la farine et de l&apos;huile de poisson inspectées au
                    niveau des établissements (marché local &amp; alim. animale)
                  </th>
                  <td data-label="Inspectés (T)">
                    {renderNumberInput(
                      'IVA_pdp_insp',
                      'decimal',
                      'PDP Inspectés (T)',
                    )}
                  </td>
                  <td data-label="Saisies (T)">
                    {renderNumberInput(
                      'IVA_pdp_sais',
                      'decimal',
                      'PDP Saisies (T)',
                    )}
                  </td>
                </tr>
                <tr className="bg-amber-50/80 font-semibold">
                  <th scope="row">Total</th>
                  <td data-label="Total Inspectés">
                    {renderOutput('IVA_pdp_total_insp', 'decimal')}
                  </td>
                  <td data-label="Total Saisies">
                    {renderOutput('IVA_pdp_total_sais', 'decimal')}
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    Nombre de Certificat Sanitaire d&apos;Origine des produits dérivés
                    de la pêche (PDP)
                  </th>
                  <td colSpan={2} data-label="CSO PDP">
                    {renderNumberInput('IVA_pdp_cso', 'integer', 'CSO PDP')}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Nombre de Laissez Passé</th>
                  <td colSpan={2} data-label="Laissez-passer PDP">
                    {renderNumberInput(
                      'IVA_pdp_lp',
                      'integer',
                      'Laissez-passer PDP',
                    )}
                  </td>
                </tr>
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total Certificats</th>
                  <td colSpan={2}>
                    {renderOutput('IVA_pdp_total_cert', 'integer')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="vetra-table-card">
          <div className="vetra-table-card-head">
            <h3 className="vetra-table-card-title">Établissements PP</h3>
            <span className="vetra-table-auto-hint">
              <Sigma size={13} aria-hidden="true" />
              <span>Totaux auto</span>
            </span>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th className="is-text-col">Établissements PP</th>
                  <th className="is-num-col">Inspectés (T)</th>
                  <th className="is-num-col">Saisies (T)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    Quantité des PP inspectés au niveau des établissements de
                    traitement des PP
                  </th>
                  <td data-label="Inspectés (T)">
                    {renderNumberInput(
                      'IVA_pp_insp',
                      'decimal',
                      'PP Inspectés (T)',
                    )}
                  </td>
                  <td data-label="Saisies (T)">
                    {renderNumberInput(
                      'IVA_pp_sais',
                      'decimal',
                      'PP Saisies (T)',
                    )}
                  </td>
                </tr>
                <tr className="bg-amber-50/80 font-semibold">
                  <th scope="row">Total</th>
                  <td data-label="Total Inspectés">
                    {renderOutput('IVA_pp_total_insp', 'decimal')}
                  </td>
                  <td data-label="Total Saisies">
                    {renderOutput('IVA_pp_total_sais', 'decimal')}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Nombre de CS d&apos;Origine des PP</th>
                  <td colSpan={2} data-label="CSO PP">
                    {renderNumberInput('IVA_pp_cso', 'integer', 'CSO PP')}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Nombre de laissez passé des PP</th>
                  <td colSpan={2} data-label="Laissez-passer PP">
                    {renderNumberInput(
                      'IVA_pp_lp',
                      'integer',
                      'Laissez-passer PP',
                    )}
                  </td>
                </tr>
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total Certificats des PP</th>
                  <td colSpan={2}>
                    {renderOutput('IVA_pp_total_cert', 'integer')}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // === SECTION IV bis : Mollusques bivalves vivants et poissons vivants ===
  if (rubric === 'DPPA.IV.B') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head is-compact">
          <span className="vetra-table-meta-label">
            Lieux de provenance des mollusques &amp; fermes aquacoles · Quantités (T) et certificats
          </span>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th className="is-text-col">Lieux de provenance</th>
                <th className="is-num-col">Inspectés (T)</th>
                <th className="is-num-col">Saisies (T)</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_IVB_ROWS.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.label}</th>
                  <td data-label="Inspectés (T)">
                    {renderNumberInput(
                      `IVB_${row.id}_insp`,
                      'decimal',
                      `${row.label} Inspectés (T)`,
                    )}
                  </td>
                  <td data-label="Saisies (T)">
                    {renderNumberInput(
                      `IVB_${row.id}_sais`,
                      'decimal',
                      `${row.label} Saisies (T)`,
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-amber-50/80 font-semibold">
                <th scope="row">Total</th>
                <td data-label="Total Inspectés">
                  {renderOutput('IVB_total_insp', 'decimal')}
                </td>
                <td data-label="Total Saisies">
                  {renderOutput('IVB_total_sais', 'decimal')}
                </td>
              </tr>
              <tr>
                <th scope="row">Nombre de Certificat Sanitaire d&apos;Origine</th>
                <td colSpan={2} data-label="CSO">
                  {renderNumberInput(
                    'IVB_cso',
                    'integer',
                    'CSO Mollusques & Aquaculture',
                  )}
                </td>
              </tr>
              <tr>
                <th scope="row">Nombre de Laissez Passé</th>
                <td colSpan={2} data-label="Laissez-passer">
                  {renderNumberInput(
                    'IVB_lp',
                    'integer',
                    'Laissez-passer Mollusques & Aquaculture',
                  )}
                </td>
              </tr>
              <tr className="bg-amber-50/80 font-bold">
                <th scope="row">Total Certificats</th>
                <td colSpan={2}>{renderOutput('IVB_total_cert', 'integer')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // === SECTION V : Contrôle à l'importation et exportation ===
  if (rubric === 'DPPA.V') {
    return (
      <div className="space-y-4">
        <section className="vetra-table-card">
          <div className="vetra-table-card-head is-compact">
            <span className="vetra-table-meta-label">
              Importations &amp; Exportations (Quantités en T avec 2 décimales · Certificats entiers)
            </span>
            <div className="vetra-table-meta">
              <span className="vetra-table-auto-hint">
                <Sigma size={13} aria-hidden="true" />
                <span>Totaux automatiques</span>
              </span>
            </div>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th rowSpan={2} className="is-text-col">
                    Catégorie
                  </th>
                  <th rowSpan={2} className="is-text-col">
                    Éléments à renseigner
                  </th>
                  <th colSpan={2} className="text-center">
                    Importations
                  </th>
                  <th colSpan={2} className="text-center">
                    Exportations
                  </th>
                </tr>
                <tr>
                  {DPPA_V_COLS.map((col) => (
                    <th key={col.id} className="is-num-col">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DPPA_V_BLOCKS.map((block) => (
                  <Fragment key={block.id}>
                    {block.rows.map((row, rIdx) => (
                      <tr key={`${block.id}-${row.id}`}>
                        {rIdx === 0 && (
                          <th
                            scope="row"
                            rowSpan={block.rows.length}
                            className="bg-sky-50/60 font-semibold align-middle"
                          >
                            {block.categoryLabel}
                          </th>
                        )}
                        <td
                          data-label="Élément"
                          className={'indent' in row && row.indent ? 'pl-6 text-slate-700' : 'font-medium'}
                        >
                          {row.label}
                        </td>
                        {DPPA_V_COLS.map((col) => (
                          <td
                            key={`${block.id}-${row.id}-${col.id}`}
                            data-label={`${col.group} ${col.label}`}
                          >
                            {renderNumberInput(
                              `V_${block.id}_${row.id}_${col.id}`,
                              'decimal',
                              `${row.label} - ${col.group} ${col.label}`,
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr
                      key={`${block.id}-total`}
                      className="bg-amber-50/80 font-bold"
                    >
                      <th scope="row" colSpan={2}>
                        {block.totalLabel}
                      </th>
                      {DPPA_V_COLS.map((col) => (
                        <td
                          key={`${block.id}-tot-${col.id}`}
                          data-label={`Total ${col.group} ${col.label}`}
                        >
                          {renderOutput(`V_${block.id}_total_${col.id}`, 'decimal')}
                        </td>
                      ))}
                    </tr>
                    <tr
                      key={`${block.id}-cert`}
                      className="bg-cyan-50/60 font-semibold"
                    >
                      <th scope="row" colSpan={2}>
                        {block.certLabel}
                      </th>
                      {DPPA_V_COLS.map((col) => (
                        <td
                          key={`${block.id}-cert-${col.id}`}
                          data-label={`Certificats ${col.group} ${col.label}`}
                        >
                          {renderNumberInput(
                            `${block.certKeyPrefix}_${col.id}`,
                            'integer',
                            `${block.certLabel} (${block.categoryLabel}) - ${col.group} ${col.label}`,
                          )}
                        </td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
                <tr className="bg-emerald-50/70 font-bold">
                  <th scope="row" colSpan={2}>
                    Nombre total de certificats sanitaires de l&apos;aquaculture (Aquaculture + Naissains/Escargots)
                  </th>
                  {DPPA_V_COLS.map((col) => (
                    <td
                      key={`aq-all-${col.id}`}
                      data-label={`Total Certif. Aquaculture ${col.group} ${col.label}`}
                    >
                      {renderOutput(`V_aq_all_cert_${col.id}`, 'integer')}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <p className="text-xs font-semibold text-rose-700 px-1">
          NB : Les produits de la pêche marocains retournés au Maroc suite à un refoulement du pays destinataire ne doivent pas être comptabilisés avec les produits contrôlés à l&apos;importation.
        </p>
      </div>
    );
  }

  // === SECTION VI : Exportations selon les destinations ===
  if (rubric === 'DPPA.VI') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head is-compact">
          <span className="vetra-table-meta-label">
            Exportations selon les destinations · Quantités en Tonne (2 décimales) et CSE (entiers)
          </span>
          <div className="vetra-table-meta">
            <span className="vetra-table-auto-hint">
              <Sigma size={13} aria-hidden="true" />
              <span>Totaux automatiques</span>
            </span>
          </div>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th className="is-text-col">Quantités exportées en Tonne / CSE</th>
                {DPPA_VI_DESTINATIONS.map((dest) => (
                  <th key={dest.id} className="is-num-col">
                    {dest.label}
                  </th>
                ))}
                <th className="is-num-col is-total-col-head">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_VI_ROWS.map((row) => (
                <tr
                  key={row.id}
                  className={row.kind === 'integer' ? 'bg-slate-50/70' : ''}
                >
                  <th scope="row">{row.label}</th>
                  {DPPA_VI_DESTINATIONS.map((dest) => (
                    <td key={`${row.id}-${dest.id}`} data-label={dest.label}>
                      {renderNumberInput(
                        `VI_${row.id}_${dest.id}`,
                        row.kind,
                        `${row.label} - ${dest.label}`,
                      )}
                    </td>
                  ))}
                  <td data-label="TOTAL" className="font-bold">
                    {renderOutput(`VI_${row.id}_total`, row.kind)}
                  </td>
                </tr>
              ))}
              <tr className="bg-amber-50/80 font-bold">
                <th scope="row">Total (T) exporté</th>
                <td colSpan={DPPA_VI_DESTINATIONS.length} />
                <td data-label="Total (T) exporté">
                  {renderOutput('VI_total_t_exporte', 'decimal')}
                </td>
              </tr>
              <tr className="bg-amber-50/80 font-bold">
                <th scope="row">Total CSE</th>
                <td colSpan={DPPA_VI_DESTINATIONS.length} />
                <td data-label="Total CSE">
                  {renderOutput('VI_total_cse', 'integer')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // === SECTION VII : Suivi sanitaire des établissements ===
  if (rubric === 'DPPA.VII') {
    return (
      <div className="space-y-3">
        <section className="vetra-table-card">
          <div className="vetra-table-card-head is-compact">
            <span className="vetra-table-meta-label">
              Inspections partielles des établissements &amp; flottilles (entiers)
            </span>
          </div>
          <div className="scroll vetra-entry-scroll">
            <table className="vetra-data-table vetra-entry-table">
              <thead>
                <tr>
                  <th className="is-text-col">Type d&apos;établissement</th>
                  <th className="is-num-col">
                    Nombre d&apos;inspections partielles (visites partielles : prélèvements, enquêtes…)
                  </th>
                </tr>
              </thead>
              <tbody>
                {DPPA_VII_ROWS.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    <td data-label="Inspections partielles">
                      {renderNumberInput(row.key, 'integer', row.label)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-amber-50/80 font-bold">
                  <th scope="row">Total</th>
                  <td data-label="Total">{renderOutput('VII_total', 'integer')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <p className="text-xs font-semibold text-rose-700 px-1">
          NB : Les informations concernant les évaluations seront renseignées dans le tableau de bord relatif au suivi des établissements.
        </p>
      </div>
    );
  }

  // === SECTION VIII : Prélèvements dans le cadre du contrôle officiel ===
  if (rubric === 'DPPA.VIII') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head is-compact">
          <span className="vetra-table-meta-label">
            Prélèvements (hors plans de surveillance et de contrôle) &amp; résultats non conformes
          </span>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th rowSpan={2} className="is-text-col">
                  Nature du produit
                </th>
                <th colSpan={2} className="text-center">
                  Nombre d&apos;échantillons prélevés
                </th>
                <th colSpan={2} className="text-center">
                  Résultats non conformes
                </th>
              </tr>
              <tr>
                <th className="is-num-col">Microbiologie</th>
                <th className="is-num-col">Chimie</th>
                <th className="is-num-col">Nombre de N-C</th>
                <th className="is-text-col">Nature de la Non-conformité</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_VIII_ROWS.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.label}</th>
                  <td data-label="Microbiologie">
                    {renderNumberInput(
                      `VIII_${row.id}_microbio`,
                      'integer',
                      `${row.label} - Microbiologie`,
                    )}
                  </td>
                  <td data-label="Chimie">
                    {renderNumberInput(
                      `VIII_${row.id}_chimie`,
                      'integer',
                      `${row.label} - Chimie`,
                    )}
                  </td>
                  <td data-label="Nombre de N-C">
                    {renderNumberInput(
                      `VIII_${row.id}_nc`,
                      'integer',
                      `${row.label} - Nombre de N-C`,
                    )}
                  </td>
                  <td data-label="Nature de la Non-conformité">
                    {renderTextInput(
                      `VIII_${row.id}_nature`,
                      `${row.label} - Nature de la non-conformité`,
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-amber-50/80 font-bold">
                <th scope="row">Total</th>
                <td data-label="Total Microbiologie">
                  {renderOutput('VIII_tot_microbio', 'integer')}
                </td>
                <td data-label="Total Chimie">
                  {renderOutput('VIII_tot_chimie', 'integer')}
                </td>
                <td data-label="Total N-C">
                  {renderOutput('VIII_tot_nc', 'integer')}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // === SECTION IX : Certification (100% auto-calculé, lecture seule) ===
  if (rubric === 'DPPA.IX') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head">
          <div className="flex items-center gap-2">
            <Lock size={15} className="text-sky-700 shrink-0" aria-hidden="true" />
            <h3 className="vetra-table-card-title">
              Renseignement automatique à ne pas modifier
            </h3>
          </div>
          <span className="vetra-table-auto-hint">
            <Sigma size={13} aria-hidden="true" />
            <span>Calculé depuis les sections I, IV, IV bis et V</span>
          </span>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th className="is-text-col">Nature du certificat</th>
                <th className="is-num-col is-total-col-head">Nombre total</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_IX_ROWS.map((row) => (
                <tr
                  key={row.key}
                  className={
                    'isGrandTotal' in row && row.isGrandTotal
                      ? 'bg-amber-100/80 font-bold'
                      : row.isTotal
                        ? 'bg-amber-50/80 font-semibold'
                        : ''
                  }
                >
                  <th scope="row">{row.label}</th>
                  <td data-label="Nombre total">
                    {renderOutput(row.key, 'integer')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // === SECTION X : Nature des PV dressés ===
  if (rubric === 'DPPA.X') {
    return (
      <section className="vetra-table-card">
        <div className="vetra-table-card-head is-compact">
          <span className="vetra-table-meta-label">
            Nature des PV dressés lors des saisies ou destructions (entiers)
          </span>
        </div>
        <div className="scroll vetra-entry-scroll">
          <table className="vetra-data-table vetra-entry-table">
            <thead>
              <tr>
                <th className="is-text-col">Nature des PV dressés</th>
                <th className="is-num-col">Nombre total</th>
              </tr>
            </thead>
            <tbody>
              {DPPA_X_ROWS.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td data-label="Nombre total">
                    {renderNumberInput(row.key, 'integer', row.label)}
                  </td>
                </tr>
              ))}
              <tr className="bg-amber-50/80 font-bold">
                <th scope="row">Total des PV dressés</th>
                <td data-label="Total">{renderOutput('X_total_pv', 'integer')}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <p className="text-sm text-slate-600">
      Rubrique DPPA non reconnue : {rubric}
    </p>
  );
}
