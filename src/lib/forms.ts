import { CANEVAS, RUBRICS, rubricForRow } from './canevas';
import sourceFormulas from './casa-formulas.json';

type Table = {
  title: string;
  columns: string;
  heading: number;
  rows: number[];
  editableColumns: string;
  columnHeaders?: Record<string, string>;
  notes?: string[];
};

const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);
const table = (
  title: string,
  columns: string,
  heading: number,
  rows: number[],
  editableColumns = columns.slice(1),
  columnHeaders?: Record<string, string>,
  notes?: string[],
): Table => ({
  title,
  columns,
  heading,
  rows,
  editableColumns,
  ...(columnHeaders ? { columnHeaders } : {}),
  ...(notes ? { notes } : {}),
});

export const tables: Record<string, Table[]> = {
  'I.A.1': [table('Contrôle des viandes rouges', 'ABCDEFGH', 8, range(9, 13))],
  'I.A.2': [table('Contrôle des viandes foraines', 'ABCD', 16, range(17, 20))],
  'I.A.3': [
    table(
      'Contrôle des viandes blanches dans les abattoirs',
      'ABCDE',
      23,
      range(24, 30),
    ),
  ],
  'I.A.4': [
    table('Contrôle des lagomorphes dans les abattoirs', 'ABCDE', 33, [34]),
  ],
  'I.A.5': [
    table(
      "Sorties de contrôle des services vétérinaires hors visite d'évaluation régulière",
      'ABCD',
      37,
      range(38, 46),
    ),
  ],
  'I.A.6': [
    table(
      'Procès-verbaux dressés dans les établissements contrôlés',
      'ABCDEFGHI',
      49,
      range(50, 56),
    ),
  ],
  'I.A.7': [
    table(
      'Certification des produits - Marché local',
      'AB',
      59,
      range(60, 62),
    ),
  ],
  'I.B.1': [
    table(
      'Sorties de contrôle en commission mixte',
      'C',
      67,
      [68],
      'C',
      undefined,
      [
        'PV : Point de vente',
        '* Sorties en commissions mixtes, dans le cadre des prélèvements du plan de surveillance / plan de contrôle, enquêtes…',
      ],
    ),
    table('Points de vente (PV) contrôlés', 'DE', 67, range(68, 78)),
    table('Produits contrôlés', 'FGH', 67, range(68, 78)),
  ],
  'I.B.2': [
    table(
      'Procès-verbaux dressés dans le cadre des commissions mixtes',
      'ABCDEFGH',
      81,
      range(82, 88),
    ),
  ],
  'I.C.1': [
    table('Type de restauration collective', 'ABCD', 92, range(93, 110)),
  ],
  'I.C.2': [
    table(
      'Contrôle des produits dans les lieux de restauration collective',
      'ABCDEFGHIJ',
      113,
      range(114, 116),
    ),
  ],
  'I.D': [],
  'II.A': [
    table(
      "Suivi des établissements de traitement des produits animaux et d'origine animale, des aliments pour animaux et des sous-produits animaux",
      'ABCDEF',
      125,
      [
        126, 127, 128, 130, 131, 322, 132, 135, 134, 136, 137, 138, 139, 140,
        141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 323, 153,
      ],
      'BCDEF',
      undefined,
      [
        '* Évaluation complète des établissements consolidée par un rapport',
        "** Inspections partielles des établissements à l'occasion de prélèvements, certification, enquêtes et autres – évaluations partielles",
      ],
    ),
  ],
  'II.B': [
    table(
      "Agrément / Autorisation des nouveaux établissements de traitement des produits animaux et d'origine animale, des aliments pour animaux et des sous-produits animaux",
      'ABCD',
      330,
      range(331, 356),
    ),
  ],
  'II.C': [],
  III: [
    table(
      'Agrément et suivi des engins de transport des denrées',
      'AB',
      174,
      range(175, 177),
      'B',
      undefined,
      ['TI : Transport international, TN : Transport national'],
    ),
  ],
  IV: [
    table('Produits importés', 'ABCD', 181, range(182, 217), 'CD'),
    table('Éléments demandés — Importation', 'AB', 219, range(220, 226)),
  ],
  V: [
    table('Produits exportés', 'ABCD', 229, range(230, 265), 'CD'),
    table('Éléments demandés — Exportation', 'AB', 267, range(268, 272)),
  ],
  'VI.A': [
    table(
      'Plans de contrôle et de surveillance',
      'ABC',
      276,
      range(277, 293),
      'C',
    ),
  ],
  'VI.B': [
    table(
      'Investigations analytiques (valeur numérique)',
      'ABCDE',
      296,
      range(297, 306),
    ),
    table(
      'Cadre de réalisation du prélèvement',
      'AFGHIJ',
      296,
      range(297, 306),
    ),
    table(
      'Taux de non-conformité (%) (valeur numérique) — Par produit',
      'AKLM',
      296,
      range(297, 305),
    ),
    table(
      'Taux de non-conformité (%) (valeur numérique) — Global',
      'ABC',
      309,
      [310],
      'ABC',
    ),
  ],
};

const headings = new Set([
  93, 126, 136, 142, 145, 151, 331, 338, 344, 347, 353,
]);
const subGroupHeadings = new Set([103]);
const standaloneCategories = new Set([148, 149, 150, 350, 351, 352]);
const subItems = new Set([
  94, 95, 96, 97, 98, 99, 100, 101, 102, 104, 105, 106, 107, 127, 128, 130,
  131, 322, 132, 135, 134, 137, 138, 139, 140, 141, 143, 144, 146, 147, 152,
  323, 332, 333, 334, 335, 336, 337, 339, 340, 341, 342, 343, 345, 346, 348,
  349, 354, 355,
]);
const deepSubItems = new Set([104, 105, 106, 107]);
const source = Object.assign({}, ...CANEVAS.map((row) => row.cells)) as Record<
  string,
  string | number
>;
export const formulas: Record<string, string> = { ...sourceFormulas };
delete formulas.K306;
delete formulas.L306;
delete formulas.M306;

export const labelAt = (address: string) =>
  typeof source[address] === 'string' ? String(source[address]).trim() : '';
export const columnLabel = (group: Table, column: string) =>
  group.columnHeaders?.[column] ||
  labelAt(column + group.heading) ||
  (group.heading === 296 && column === 'B'
    ? labelAt('B295')
    : group.heading === 296 && column === 'A'
      ? labelAt('A295')
      : 'Indicateur');
export const rowHeading = (row: number) => headings.has(row);
export const subGroupRow = (row: number) => subGroupHeadings.has(row);
export const standaloneCategoryRow = (row: number) =>
  standaloneCategories.has(row);
export const subItemRow = (row: number) => subItems.has(row);
export const deepSubItemRow = (row: number) => deepSubItems.has(row);
export const numericCells = new Map<
  string,
  { rubric: string; label: string; percent: boolean; integer: boolean }
>();
export const calculatedCells = new Map<
  string,
  { rubric: string; label: string }
>();
for (const [rubric, groups] of Object.entries(tables)) {
  for (const group of groups) {
    for (const row of group.rows) {
      if (rowHeading(row) || subGroupRow(row)) continue;
      const rowLabel = Array.from(group.columns)
        .map((c) => labelAt(c + row))
        .filter(Boolean)
        .join(' · ');
      for (const column of group.editableColumns) {
        const address = column + row;
        const header = columnLabel(group, column);
        const displayHeader = /^(?:[GH]76|[CD](?:199|247))$/.test(address)
          ? header.replace(/\(kg\)/i, '(unités)')
          : header;
        const caption = rubric === 'VI.B' ? group.title : '';
        const label = [rowLabel, caption, displayHeader]
          .filter(Boolean)
          .join(' — ');
        const percent =
          rubric === 'VI.B' && (row === 310 || 'KLM'.includes(column));
        if (formulas[address]) calculatedCells.set(address, { rubric, label });
        else if (!labelAt(address))
          numericCells.set(address, {
            rubric,
            label,
            percent,
            integer: true,
          });
      }
    }
  }
}

export function readNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim()))
    return;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

export function calculate(
  address: string,
  data: Record<string, unknown>,
): number | undefined {
  const formula = formulas[address];
  if (!formula) {
    const val = readNumber(data[address]);
    return val === undefined ? undefined : Math.round(val);
  }
  const sum = /^SUM\(([A-Z])(\d+):([A-Z])(\d+)\)$/.exec(formula);
  const refs = sum
    ? range(Number(sum[2]), Number(sum[4])).flatMap((row) =>
        range(sum[1].charCodeAt(0), sum[3].charCodeAt(0)).map(
          (column) => String.fromCharCode(column) + row,
        ),
      )
    : formula.split('+');
  const values = refs.map((ref) => calculate(ref, data));
  return values.every((value) => value === undefined)
    ? undefined
    : Math.round(
        values.reduce<number>((total, value) => total + (value ?? 0), 0),
      );
}

export const dynamicFields: Record<
  string,
  { label: string; kind: 'number' | 'text' | 'date' }[]
> = Object.fromEntries(
  [
    ['I.D', 119, 'ABCD', 'ABC'],
    ['II.C', 166, 'ABCDEFGHIJKLMN', 'ACHIJ'],
  ].map(([id, row, columns, numbers]) => [
    id,
    Array.from(String(columns)).map((column) => ({
      label: labelAt(column + String(row)),
      kind:
        id === 'II.C' && column === 'D'
          ? 'date'
          : String(numbers).includes(column)
            ? 'number'
            : 'text',
    })),
  ]),
);

export const rubricIds = RUBRICS.map(([id]) => id);
export function enabledRubrics(
  rights: { rubricId: string; enabled: boolean }[],
) {
  return rubricIds.filter(
    (id) =>
      !rights.length ||
      rights.some((right) => right.rubricId === id && right.enabled),
  );
}
export function defaultRubricsForKind(kind?: string | null) {
  return rubricIds.filter((id) =>
    kind === 'FRONTALIER' ? id === 'IV' : id !== 'IV',
  );
}
export function effectiveRubrics(
  rights: { rubricId: string; enabled: boolean }[],
  kind?: string | null,
) {
  if (!rights.length) {
    return kind ? defaultRubricsForKind(kind) : [...rubricIds];
  }
  return rubricIds.filter((id) =>
    rights.some((right) => right.rubricId === id && right.enabled),
  );
}
export function isValidCompletedProgression(
  expected: readonly string[],
  previousCompleted: readonly string[],
  nextCompleted: readonly string[],
) {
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
    const firstMissing = expected.find((candidate) => !working.has(candidate));
    if (firstMissing !== id) return false;
    working.add(id);
  }
  return true;
}
export function cellRubric(address: string) {
  return rubricForRow(Number(/\d+$/.exec(address)?.[0]));
}

export function reportCompletionPercent(
  report: { status?: string; data?: unknown } | null | undefined,
  rights: { rubricId: string; enabled: boolean }[] = [],
  kind?: string | null,
): number {
  if (!report) return 0;
  const permitted = effectiveRubrics(rights, kind);
  if (!permitted.length) return 0;
  if (report.status === 'VALIDE' || report.status === 'SOUMIS') return 100;
  const rawData =
    report.data && typeof report.data === 'object' && !Array.isArray(report.data)
      ? (report.data as Record<string, unknown>)
      : {};
  const stored = Array.isArray(rawData.__completed)
    ? rawData.__completed.map(String)
    : [];
  const validCount = permitted.filter((id) => stored.includes(id)).length;
  return Math.round((validCount / permitted.length) * 100);
}
