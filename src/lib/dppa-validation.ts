import {
  dppaCalculated,
  dppaFields,
  DPPA_III_DYNAMIC_FIELDS,
  readDppaNumber,
} from './dppa-forms';

function roundDecimal2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Progression séquentielle DPPA :
 * Identique à DPA mais traite la rubrique DPPA.IX (calcul automatique, lecture seule)
 * comme non bloquante entre DPPA.VIII et DPPA.X.
 */
export function isValidDppaCompletedProgression(
  expected: readonly string[],
  previousCompleted: readonly string[],
  nextCompleted: readonly string[],
): boolean {
  if (new Set(nextCompleted).size !== nextCompleted.length) return false;
  if (nextCompleted.some((id) => !expected.includes(id))) return false;

  const prevValid = new Set(
    previousCompleted.filter((id) => expected.includes(id)),
  );
  const working = new Set(prevValid);
  const newlyAdded = expected.filter(
    (id) => nextCompleted.includes(id) && !prevValid.has(id),
  );

  for (const id of newlyAdded) {
    // DPPA.IX is auto-computed and may be auto-included alongside DPPA.VIII or DPPA.X
    let candidate = expected.find((c) => !working.has(c));
    while (candidate === 'DPPA.IX' && id !== 'DPPA.IX') {
      working.add('DPPA.IX');
      candidate = expected.find((c) => !working.has(c));
    }
    if (candidate !== id) return false;
    working.add(id);
  }
  return true;
}

export function normalizeDppaCompletedList(
  expected: readonly string[],
  rawCompleted: readonly string[],
): string[] {
  const set = new Set(rawCompleted.filter((id) => expected.includes(id)));
  if (
    expected.includes('DPPA.IX') &&
    (set.has('DPPA.VIII') || set.has('DPPA.X'))
  ) {
    set.add('DPPA.IX');
  }
  return expected.filter((id) => set.has(id));
}

export function dppaEditableRubrics(expected: readonly string[]): string[] {
  return expected.filter((id) => id !== 'DPPA.IX');
}

export function sanitizeAndValidateDppaPayload(input: {
  expected: readonly string[];
  previous: Record<string, unknown>;
  data: Record<string, unknown>;
}): { ok: true; next: Record<string, unknown> } | { ok: false; error: string; status: number } {
  const { expected, previous, data } = input;
  const previousCompleted = Array.isArray(previous.__completed)
    ? previous.__completed.map(String)
    : [];
  const rawCompleted = data.__completed ?? [];
  if (
    !Array.isArray(rawCompleted) ||
    !isValidDppaCompletedProgression(
      expected,
      previousCompleted,
      rawCompleted.map(String),
    )
  ) {
    return {
      ok: false,
      error: 'Complétez les rubriques DPPA dans l’ordre du canevas',
      status: 400,
    };
  }

  const completed = normalizeDppaCompletedList(
    expected,
    rawCompleted.map(String),
  );
  const next: Record<string, unknown> = {
    ...previous,
    __division: 'DPPA',
    __completed: completed,
  };

  for (const [cell, value] of Object.entries(data)) {
    if (cell === '__completed' || cell === '__tables' || cell === '__division') {
      continue;
    }
    if (dppaCalculated.has(cell)) {
      return {
        ok: false,
        error: `Champ calculé automatiquement non modifiable : ${cell}`,
        status: 400,
      };
    }
    if (Object.hasOwn(previous, cell) && previous[cell] === value) {
      continue;
    }
    const field = dppaFields.get(cell);
    if (!field || !expected.includes(field.rubric)) {
      return {
        ok: false,
        error: 'Cellule DPPA non habilitée : ' + cell,
        status: 403,
      };
    }
    if (field.kind === 'text') {
      const txt = typeof value === 'string' ? value.trim() : '';
      if (txt.length > 500) {
        return {
          ok: false,
          error: `Texte trop long (500 caractères max) pour « ${field.label} »`,
          status: 400,
        };
      }
      if (!txt) delete next[cell];
      else next[cell] = txt;
      continue;
    }

    if (value === '' || value === null || value === undefined) {
      delete next[cell];
      continue;
    }

    const num = readDppaNumber(value);
    if (num === undefined) {
      return {
        ok: false,
        error: `Veuillez saisir une valeur numérique positive pour « ${field.label} »`,
        status: 400,
      };
    }
    if (field.kind === 'integer' && !Number.isSafeInteger(num)) {
      return {
        ok: false,
        error: `Veuillez saisir un entier sans décimale pour « ${field.label} »`,
        status: 400,
      };
    }
    next[cell] = field.kind === 'integer' ? Math.round(num) : roundDecimal2(num);
  }

  if (data.__tables !== undefined) {
    if (!Array.isArray(data.__tables) || data.__tables.length > 200) {
      return {
        ok: false,
        error: 'Tableau dynamique DPPA invalide',
        status: 400,
      };
    }
    const previousRows = Array.isArray(previous.__tables)
      ? (previous.__tables as { rubric?: string; values?: unknown[] }[])
      : [];
    const canEditDppaIII = expected.includes('DPPA.III');
    const preserved = canEditDppaIII
      ? []
      : previousRows.filter((row) => row?.rubric === 'DPPA.III');

    if (canEditDppaIII) {
      const active: { rubric: string; values: unknown[] }[] = [];
      for (const row of data.__tables) {
        if (
          !row ||
          typeof row !== 'object' ||
          row.rubric !== 'DPPA.III' ||
          !Array.isArray(row.values) ||
          row.values.length > DPPA_III_DYNAMIC_FIELDS.length
        ) {
          return {
            ok: false,
            error: 'Ligne dynamique DPPA.III invalide',
            status: 400,
          };
        }
        const values = DPPA_III_DYNAMIC_FIELDS.map((fieldDef, idx) => {
          const rawVal = row.values[idx] ?? '';
          if (rawVal === '' || rawVal === null || rawVal === undefined) return '';
          if (fieldDef.kind === 'decimal') {
            const num = readDppaNumber(rawVal);
            if (num === undefined) return NaN;
            return roundDecimal2(num);
          }
          const txt = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal);
          if (txt.length > 500) return null;
          return txt;
        });
        if (values.some((v) => v === null || (typeof v === 'number' && Number.isNaN(v)))) {
          return {
            ok: false,
            error:
              'Vérifiez les quantités (tonnes décimales ≥ 0) et textes dans la section III (Rappel/Retrait).',
            status: 400,
          };
        }
        if (values.some((v) => v !== '')) {
          active.push({ rubric: 'DPPA.III', values });
        }
      }
      next.__tables = active;
    } else {
      next.__tables = preserved;
    }
  }

  return { ok: true, next };
}
