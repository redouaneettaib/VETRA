import rows from './casa.json';

export const CANEVAS = rows as unknown as {
  row: number;
  cells: Record<string, string | number | undefined>;
}[];
const rubricRanges = [
  ['I.A.1', 7, 14],
  ['I.A.2', 15, 21],
  ['I.A.3', 22, 31],
  ['I.A.4', 32, 35],
  ['I.A.5', 36, 47],
  ['I.A.6', 48, 57],
  ['I.A.7', 58, 63],
  ['I.B.1', 65, 79],
  ['I.B.2', 80, 89],
  ['I.C.1', 91, 111],
  ['I.C.2', 112, 117],
  ['I.D', 118, 122],
  ['II.A', 124, 157],
  ['II.B', 158, 163],
  ['II.C', 164, 172],
  ['III', 173, 179],
  ['IV', 180, 227],
  ['V', 228, 273],
  ['VI.A', 275, 293],
  ['VI.B', 294, 310],
] as const;
export type RubricId = (typeof rubricRanges)[number][0];
export const RUBRICS = rubricRanges.map(([id, start, end]) => {
  const original = CANEVAS.find((row) => row.row === start)?.cells['A' + start];
  if (typeof original !== 'string')
    throw Error('Intitulé du canevas manquant : ' + id);
  const cleaned = original
    .trim()
    .replace(/^(?:\d+\s*-|[IVX]+\s*\/|[A-Z]\s*[/-])\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*$/, '');
  const title = cleaned
    ? cleaned.charAt(0).toLocaleUpperCase('fr-FR') + cleaned.slice(1)
    : cleaned;
  return [id, start, end, title] as const;
});

const rawCellText = (rowNum: number): string => {
  const val = CANEVAS.find((r) => r.row === rowNum)?.cells['A' + rowNum];
  return typeof val === 'string' ? val.trim().replace(/\s+/g, ' ') : '';
};

export const SECTION_TITLES: Record<string, string> = {
  I: rawCellText(5),
  II: rawCellText(123),
  III: rawCellText(173),
  IV: rawCellText(180),
  V: rawCellText(228),
  VI: rawCellText(274),
};

export const SUBSECTION_TITLES: Record<string, string> = {
  'I.A': rawCellText(6),
  'I.B': rawCellText(64),
  'I.C': rawCellText(90),
  'I.D': rawCellText(118),
  'II.A': rawCellText(124),
  'II.B': rawCellText(158),
  'II.C': rawCellText(164),
  'VI.A': rawCellText(275),
  'VI.B': rawCellText(294),
};

export function rubricParentTitles(rubricId: string): {
  sectionCode: string;
  sectionTitle: string;
  subsectionCode?: string;
  subsectionTitle?: string;
} {
  const parts = rubricId.split('.');
  const sectionCode = parts[0] || '';
  const sectionTitle = SECTION_TITLES[sectionCode] || '';
  if (parts.length >= 3) {
    const subsectionCode = `${parts[0]}.${parts[1]}`;
    return {
      sectionCode,
      sectionTitle,
      subsectionCode,
      subsectionTitle: SUBSECTION_TITLES[subsectionCode],
    };
  }
  return { sectionCode, sectionTitle };
}

export const rubricForRow = (row: number): RubricId | undefined => {
  if (row === 322 || row === 323) return 'II.A';
  if (row >= 330 && row <= 356) return 'II.B';
  return RUBRICS.find(([, a, b]) => row >= a && row <= b)?.[0];
};
export const unitFor = (row: number, label: string) =>
  /OVO\s*PRODUITS|Œufs de consommation \(unités\)/i.test(label)
    ? 'unités'
    : /viandes|abats/i.test(label) && row >= 180 && row <= 273
      ? 'kg'
      : undefined;
