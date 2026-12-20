import type { KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Inbox,
  Lock,
  Plus,
  Sigma,
  Trash2,
} from 'lucide-react';
import {
  calculate,
  columnLabel,
  deepSubItemRow,
  dynamicFields,
  formulas,
  labelAt,
  numericCells,
  readNumber,
  rowHeading,
  standaloneCategoryRow,
  subGroupRow,
  subItemRow,
  tables,
} from '@/lib/forms';
import {
  evaluateDpaBusinessRules,
  getRcC2Availability,
  IC2_COLS,
  IC2_COMMERCIAL_ROW,
  IC2_SOCIAL_ROW,
  type DpaBusinessRuleViolation,
} from '@/lib/dpa-validation';

type Values = Record<string, any>;
type Entry = { rubric: string; values: (string | number)[] };
type Group = (typeof tables)[string][number];

function isTotalRow(group: Group, row: number) {
  if (rowHeading(row) || subGroupRow(row)) return false;
  const cols = Array.from(group.editableColumns);
  return cols.length > 0 && cols.every((col) => Boolean(formulas[col + row]));
}

function isTotalColumn(group: Group, column: string) {
  const dataRows = group.rows.filter((r) => !rowHeading(r) && !subGroupRow(r));
  return (
    dataRows.length > 0 && dataRows.every((r) => Boolean(formulas[column + r]))
  );
}

const BLOCKED_INTEGER_KEYS = new Set(['.', ',', 'e', 'E', '-', '+']);

function sanitizeIntegerInput(raw: string): string {
  if (!raw) return '';
  const integerPart = raw.split(/[.,]/)[0] ?? '';
  return integerPart.replace(/[^\d]/g, '');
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

function DpaRuleAlertBanner({
  violations,
  actionLabel,
  onAction,
}: {
  violations: DpaBusinessRuleViolation[];
  actionLabel?: string;
  onAction?: () => void;
}) {
  if (!violations.length) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-rose-950 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <AlertTriangle
            size={18}
            className="text-rose-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-rose-800">
              {violations.length === 1
                ? 'Règle de gestion à respecter avant enregistrement'
                : `${violations.length} règles de gestion à respecter avant enregistrement`}
            </p>
            <ul className="space-y-1 text-sm text-rose-950">
              {violations.map((v, idx) => (
                <li key={`${v.id}-${idx}`} className="leading-snug">
                  {v.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition-colors shrink-0"
          >
            <ArrowLeftRight size={14} aria-hidden="true" />
            <span>{actionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default function CanevasTable({
  rubric,
  values,
  setValues,
  editable,
  onNavigateRubric,
}: {
  rubric: string;
  values: Values;
  setValues: (update: (old: Values) => Values) => void;
  editable: boolean;
  onNavigateRubric?: (target: string) => void;
}) {
  const fields = dynamicFields[rubric];
  const entries: Entry[] = Array.isArray(values.__tables)
    ? values.__tables
    : [];
  const rubricViolations = evaluateDpaBusinessRules(values, {
    rubrics: [rubric],
  });
  const invalidCells = new Set(
    rubricViolations.flatMap((v) => v.fieldKeys),
  );

  if (fields) {
    const rubricEntries = entries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.rubric === rubric);
    const autoBlankRow =
      (rubric === 'II.C' || rubric === 'I.D') &&
      editable &&
      rubricEntries.length === 0;
    const displayedEntries: {
      entry: Entry;
      index: number;
      isVirtualBlank?: boolean;
    }[] = autoBlankRow
      ? [
          {
            entry: { rubric, values: fields.map(() => '') },
            index: entries.length,
            isVirtualBlank: true,
          },
        ]
      : rubricEntries;

    function edit(index: number, update?: Entry) {
      setValues((old) => {
        const current: Entry[] = Array.isArray(old.__tables)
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
    }

    function addLine() {
      setValues((old) => {
        const current: Entry[] = Array.isArray(old.__tables)
          ? old.__tables
          : [];
        const hasAnyForRubric = current.some((e) => e.rubric === rubric);
        const blank = () => ({ rubric, values: fields.map(() => '') });
        const toAppend =
          (rubric === 'II.C' || rubric === 'I.D') && !hasAnyForRubric
            ? [blank(), blank()]
            : [blank()];
        return {
          ...old,
          __tables: [...current, ...toAppend],
        };
      });
    }

    return (
      <section className="vetra-dynamic-wrap">
        <DpaRuleAlertBanner violations={rubricViolations} />
        <div className="vetra-dynamic-toolbar">
          <div className="vetra-table-meta">
            <span>
              {rubricEntries.length}{' '}
              {rubricEntries.length > 1
                ? 'lignes enregistrées'
                : 'ligne enregistrée'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {autoBlankRow
                ? 'Ligne prête à la saisie (laissez vide si aucun cas ce mois-ci : enregistré à 0)'
                : 'Saisie libre structurée'}
            </span>
          </div>
          {editable && (
            <button
              type="button"
              className="vetra-dynamic-add"
              disabled={entries.length >= 200}
              onClick={addLine}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Ajouter une ligne</span>
            </button>
          )}
        </div>

        {displayedEntries.length === 0 && (
          <div className="vetra-dynamic-empty">
            <span className="vetra-dynamic-empty-icon" aria-hidden="true">
              <Inbox size={20} />
            </span>
            <div>
              <p className="font-semibold text-slate-800">
                Aucune ligne renseignée pour cette rubrique
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {editable
                  ? 'Cliquez sur « Ajouter une ligne » pour saisir une déclaration ou laissez vide si aucune activité n’est à signaler.'
                  : 'Aucune déclaration n’a été saisie pour cette période.'}
              </p>
            </div>
            {editable && (
              <button
                type="button"
                className="vetra-dynamic-add"
                disabled={entries.length >= 200}
                onClick={addLine}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Ajouter une première ligne</span>
              </button>
            )}
          </div>
        )}

        {displayedEntries.map(({ entry, index, isVirtualBlank }, displayIdx) => (
          <fieldset
            key={isVirtualBlank ? 'virtual-blank' : index}
            className="vetra-dynamic-card"
          >
            <div className="vetra-dynamic-card-head">
              <legend className="vetra-dynamic-legend">
                Déclaration #{displayIdx + 1}
              </legend>
              {editable && !isVirtualBlank && (
                <button
                  type="button"
                  className="vetra-dynamic-remove"
                  onClick={() => edit(index)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Supprimer</span>
                </button>
              )}
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3 p-4">
              {fields.map((field, j) => {
                const isDynamicInvalid = rubricViolations.some(
                  (v) =>
                    v.dynamicRowIndex === displayIdx &&
                    v.dynamicFieldIndices?.includes(j),
                );
                return (
                  <label className="vetra-dyn-field" key={field.label}>
                    <span>{field.label}</span>
                    <input
                      disabled={!editable}
                      aria-invalid={isDynamicInvalid || undefined}
                      className={
                        isDynamicInvalid
                          ? 'border-rose-400 ring-1 ring-rose-300'
                          : undefined
                      }
                      type={field.kind}
                      inputMode={field.kind === 'number' ? 'numeric' : undefined}
                      min={field.kind === 'number' ? 0 : undefined}
                      step={field.kind === 'number' ? 1 : undefined}
                      value={entry.values[j] ?? ''}
                      onWheel={
                        field.kind === 'number'
                          ? (e) => e.currentTarget.blur()
                          : undefined
                      }
                      onKeyDown={
                        field.kind === 'number'
                          ? handleIntegerKeyDown
                          : focusNextInput
                      }
                      onChange={(event) => {
                        const raw = event.target.value;
                        const sanitized =
                          field.kind === 'number'
                            ? sanitizeIntegerInput(raw)
                            : raw;
                        const next = fields.map((_, i) =>
                          i === j ? sanitized : (entry.values[i] ?? ''),
                        );
                        edit(index, { ...entry, values: next });
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}

        {rubric === 'I.D' && (
          <p className="text-xs text-slate-600 px-1">
            * Un foyer de TIAC = une alerte TIAC
          </p>
        )}
        {rubric === 'II.C' && (
          <div className="text-xs text-slate-600 px-1 space-y-0.5">
            <p>* Lait, miel, produit à base de viande…</p>
            <p>** Consignation, saisie…</p>
          </div>
        )}
      </section>
    );
  }

  const rubricGroups = tables[rubric] || [];
  const showGroupHeading = rubricGroups.length > 1;
  const rcAvailability =
    rubric === 'I.C.2' ? getRcC2Availability(values) : null;
  const hasLockedRcRow =
    rcAvailability !== null &&
    (!rcAvailability.commercialAllowed || !rcAvailability.socialAllowed);
  const lockedRcHasStaleValues =
    rcAvailability !== null &&
    ((!rcAvailability.commercialAllowed &&
      IC2_COLS.some((c) => (readNumber(values[`${c}${IC2_COMMERCIAL_ROW}`]) ?? 0) > 0)) ||
      (!rcAvailability.socialAllowed &&
        IC2_COLS.some((c) => (readNumber(values[`${c}${IC2_SOCIAL_ROW}`]) ?? 0) > 0)));

  function clearLockedRcRows() {
    if (!rcAvailability) return;
    setValues((old) => {
      const next = { ...old };
      if (!rcAvailability.commercialAllowed) {
        for (const c of IC2_COLS) next[`${c}${IC2_COMMERCIAL_ROW}`] = '';
      }
      if (!rcAvailability.socialAllowed) {
        for (const c of IC2_COLS) next[`${c}${IC2_SOCIAL_ROW}`] = '';
      }
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <DpaRuleAlertBanner
        violations={rubricViolations}
        actionLabel={
          rubric === 'I.C.2' && onNavigateRubric ? 'Revenir à I.C.1' : undefined
        }
        onAction={
          rubric === 'I.C.2' && onNavigateRubric
            ? () => onNavigateRubric('I.C.1')
            : undefined
        }
      />
      {rubric === 'I.C.2' && hasLockedRcRow && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Lock
              size={16}
              className="text-slate-500 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-snug">
              {!rcAvailability.commercialAllowed && !rcAvailability.socialAllowed
                ? 'Aucune activité de restauration collective (commerciale ou sociale) n’a été renseignée dans I.C.1 : la saisie de cette rubrique est verrouillée à 0. Renseignez I.C.1 ou cliquez sur « Enregistrer et continuer ».'
                : !rcAvailability.commercialAllowed
                  ? 'La ligne « Commercial » est verrouillée car aucune valeur n’a été renseignée pour la restauration commerciale dans I.C.1.'
                  : 'La ligne « Social » est verrouillée car aucune rubrique de restauration sociale n’a été renseignée dans I.C.1.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {editable && lockedRcHasStaleValues && (
              <button
                type="button"
                onClick={clearLockedRcRows}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Réinitialiser les lignes verrouillées
              </button>
            )}
            {onNavigateRubric && (
              <button
                type="button"
                onClick={() => onNavigateRubric('I.C.1')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <ArrowLeftRight size={14} aria-hidden="true" />
                <span>Ouvrir I.C.1</span>
              </button>
            )}
          </div>
        </div>
      )}
      {rubricGroups.map((group) => {
        const columns = Array.from(group.columns);
        const editableSet = new Set(Array.from(group.editableColumns));
        const totalCols = new Set(
          columns.filter((col) => isTotalColumn(group, col)),
        );
        const totalRows = group.rows.filter((r) => isTotalRow(group, r));
        const totalRowSet = new Set(totalRows);
        const grandTotalRowSet = new Set(
          totalRows.filter((row) => {
            if (totalRows.length === 1) return true;
            return Array.from(group.editableColumns).some((col) => {
              const expr = formulas[col + row] || '';
              return totalRows.some(
                (other) => other !== row && expr.includes(col + other),
              );
            });
          }),
        );

        const isMultiCategoryTable =
          columns.length >= 3 &&
          columns[0] === 'A' &&
          columns[1] === 'B' &&
          !editableSet.has('A') &&
          !editableSet.has('B');

        const categoryByRow = new Map<number, string>();
        let activeCategory = '';
        for (const r of group.rows) {
          if (rowHeading(r) || subGroupRow(r)) continue;
          const catText = labelAt('A' + r);
          if (catText && !totalRowSet.has(r)) {
            activeCategory = catText;
          }
          if (activeCategory) {
            categoryByRow.set(r, activeCategory);
          }
        }

        let editableCount = 0;
        let filledCount = 0;
        let formulaCount = 0;
        for (const r of group.rows) {
          if (rowHeading(r) || subGroupRow(r)) continue;
          for (const c of group.editableColumns) {
            const addr = c + r;
            if (formulas[addr]) {
              formulaCount += 1;
            } else if (numericCells.has(addr)) {
              editableCount += 1;
              if (readNumber(values[addr]) !== undefined) filledCount += 1;
            }
          }
        }

        return (
          <section key={group.title} className="vetra-table-card">
            <div
              className={[
                'vetra-table-card-head',
                showGroupHeading ? '' : 'is-compact',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {showGroupHeading ? (
                <h3 className="vetra-table-card-title">{group.title}</h3>
              ) : (
                <span className="vetra-table-meta-label">
                  Saisie mensuelle · chiffres entiers
                </span>
              )}
              <div className="vetra-table-meta">
                {editableCount > 0 && (
                  <span className="tabular-nums">
                    <strong className="text-slate-800">{filledCount}</strong> /{' '}
                    {editableCount} champs renseignés
                  </span>
                )}
                {editableCount > 0 && formulaCount > 0 && (
                  <span aria-hidden="true">·</span>
                )}
                {formulaCount > 0 && (
                  <span className="vetra-table-auto-hint">
                    <Sigma size={13} aria-hidden="true" />
                    <span>Totaux automatiques</span>
                  </span>
                )}
              </div>
            </div>

            <div className="scroll vetra-entry-scroll">
              <table className="vetra-data-table vetra-entry-table">
                <thead>
                  <tr>
                    {columns.map((column) => {
                      const isNumericCol = editableSet.has(column);
                      const isTotCol = totalCols.has(column);
                      return (
                        <th
                          key={column}
                          scope="col"
                          className={[
                            isNumericCol ? 'is-num-col' : 'is-text-col',
                            isTotCol ? 'is-total-col-head' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          <span className="vetra-th-inner">
                            {isTotCol && (
                              <Sigma
                                size={13}
                                className="vetra-th-sigma"
                                aria-hidden="true"
                              />
                            )}
                            <span>{columnLabel(group, column)}</span>
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row) => {
                    if (rowHeading(row)) {
                      return (
                        <tr key={row} className="vetra-row-heading">
                          <th scope="row" colSpan={columns.length}>
                            {labelAt('A' + row)}
                          </th>
                        </tr>
                      );
                    }

                    if (subGroupRow(row)) {
                      return (
                        <tr key={row} className="vetra-row-subgroup">
                          <td colSpan={columns.length}>{labelAt('A' + row)}</td>
                        </tr>
                      );
                    }

                    const rowIsTotal = totalRowSet.has(row);
                    const rowIsGrand = grandTotalRowSet.has(row);
                    const rowIsSubtotal = rowIsTotal && !rowIsGrand;
                    const rowIsStandaloneCat = standaloneCategoryRow(row);
                    const rowIsSub = subItemRow(row);
                    const rowIsDeepSub = deepSubItemRow(row);
                    const rowIsFeaturedEntry = row === 109;
                    const startsCategory =
                      isMultiCategoryTable &&
                      !rowIsTotal &&
                      Boolean(labelAt('A' + row));

                    const rowClass = [
                      rowIsGrand
                        ? 'vetra-row-grand-total'
                        : rowIsSubtotal
                          ? 'vetra-row-subtotal'
                          : rowIsStandaloneCat
                            ? 'vetra-row-standalone-cat'
                            : 'vetra-row-entry',
                      rowIsDeepSub
                        ? 'vetra-row-subitem-deep'
                        : rowIsSub
                          ? 'vetra-row-subitem'
                          : '',
                      rowIsFeaturedEntry ? 'vetra-row-featured-entry' : '',
                      startsCategory ? 'vetra-row-cat-start' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    const rowFirstLabelCol = columns.find(
                      (c) => !formulas[c + row] && !numericCells.has(c + row) && Boolean(labelAt(c + row)),
                    );

                    return (
                      <tr key={row} className={rowClass}>
                        {columns.map((column, colIdx) => {
                          const address = column + row;
                          const field = numericCells.get(address);
                          const colIsTotal = totalCols.has(column);
                          const colLabel = columnLabel(group, column);

                          if (formulas[address]) {
                            const result = calculate(address, values);
                            const hasResult = result !== undefined;
                            const isIntersection = rowIsGrand && colIsTotal;
                            const outputClass = [
                              'vetra-total-output',
                              isIntersection
                                ? 'is-intersection'
                                : rowIsGrand
                                  ? 'is-grand'
                                  : rowIsSubtotal
                                    ? 'is-subtotal'
                                    : 'is-col-total',
                              hasResult ? 'has-value' : 'is-empty',
                            ].join(' ');

                            return (
                              <td
                                key={address}
                                data-label={colLabel}
                                className={[
                                  'is-num-col',
                                  'vetra-cell-formula',
                                  colIsTotal ? 'vetra-cell-total-col' : '',
                                ]
                                  .filter(Boolean)
                                  .join(' ')}
                              >
                                <output
                                  className={outputClass}
                                  aria-label={`Total calculé — ${colLabel}`}
                                >
                                  {hasResult
                                    ? Math.round(result).toLocaleString(
                                        'fr-FR',
                                        { maximumFractionDigits: 0 },
                                      )
                                    : '—'}
                                </output>
                              </td>
                            );
                          }

                          if (!field) {
                            const rawText = labelAt(address);
                            const recallCategory =
                              isMultiCategoryTable &&
                              rowIsSubtotal &&
                              colIdx === 0 &&
                              !rawText
                                ? categoryByRow.get(row) || ''
                                : '';
                            const isPrimaryTotalLabelCell =
                              rowIsTotal && column === rowFirstLabelCol;
                            const cleanTotalText =
                              isPrimaryTotalLabelCell &&
                              isMultiCategoryTable &&
                              /^total\s*:?$/i.test(rawText)
                                ? 'Sous-total'
                                : rawText.replace(/\s*:\s*$/, '');

                            return (
                              <td
                                key={address}
                                data-label={colLabel}
                                className={[
                                  'is-text-col',
                                  isMultiCategoryTable &&
                                  colIdx === 0 &&
                                  rawText &&
                                  !rowIsTotal
                                    ? 'vetra-cat-cell'
                                    : '',
                                  recallCategory ? 'vetra-total-cat-recall' : '',
                                  isPrimaryTotalLabelCell
                                    ? 'vetra-total-label-cell'
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' ')}
                              >
                                {isPrimaryTotalLabelCell ? (
                                  <span className="vetra-total-label">
                                    <Sigma
                                      size={14}
                                      className="vetra-total-sigma"
                                      aria-hidden="true"
                                    />
                                    <span>{cleanTotalText || 'Total'}</span>
                                  </span>
                                ) : recallCategory ? (
                                  <span>{recallCategory}</span>
                                ) : (
                                  rawText
                                )}
                              </td>
                            );
                          }

                          const rawVal = values[address] ?? '';
                          const isFilled =
                            rawVal !== '' &&
                            rawVal !== null &&
                            rawVal !== undefined;
                          const isUnitsCell =
                            /^(?:[GH]76|[CD](?:199|247))$/.test(address);
                          const unitBadge = isUnitsCell
                            ? 'unités'
                            : field.percent
                              ? '%'
                              : '';

                          const isRcRowLocked =
                            rubric === 'I.C.2' &&
                            rcAvailability !== null &&
                            ((row === IC2_COMMERCIAL_ROW &&
                              !rcAvailability.commercialAllowed) ||
                              (row === IC2_SOCIAL_ROW &&
                                !rcAvailability.socialAllowed));
                          const isCellInvalid = invalidCells.has(address);
                          const inputDisabled = !editable || isRcRowLocked;

                          return (
                            <td
                              key={address}
                              data-label={colLabel}
                              className="is-num-col vetra-cell-input"
                            >
                              <div className="vetra-input-wrap">
                                <input
                                  aria-label={field.label}
                                  aria-invalid={isCellInvalid || undefined}
                                  disabled={inputDisabled}
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  max={field.percent ? 100 : undefined}
                                  step={1}
                                  placeholder={inputDisabled ? '—' : '0'}
                                  className={[
                                    'vetra-num-input',
                                    isFilled ? 'is-filled' : '',
                                    unitBadge ? 'has-unit' : '',
                                    isCellInvalid
                                      ? 'border-rose-400 ring-1 ring-rose-300'
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' ')}
                                  value={rawVal}
                                  onWheel={(e) => e.currentTarget.blur()}
                                  onKeyDown={handleIntegerKeyDown}
                                  onChange={(event) => {
                                    const value = sanitizeIntegerInput(
                                      event.target.value,
                                    );
                                    setValues((old) => ({
                                      ...old,
                                      [address]: value,
                                    }));
                                  }}
                                />
                                {unitBadge && (
                                  <span
                                    className="vetra-input-unit"
                                    aria-hidden="true"
                                  >
                                    {unitBadge}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {group.notes && group.notes.length > 0 && (
              <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 text-xs text-slate-600 space-y-0.5">
                {group.notes.map((note, idx) => (
                  <p key={idx}>{note}</p>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
