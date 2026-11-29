export type Region = { id: string; name: string };
export type RegionalService = {
  id: string;
  division: { regionId: string };
  kind: string;
};
export const previousPeriod = (year: number, month: number) =>
  month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
export const regionKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/^loriental$/, 'oriental')
    .replace(/^sousmassa$/, 'soussmassa')
    .replace(/^laayounesakia(el|l)?hamra$/, 'laayounesakiaelhamra')
    .replace(/^dakhlaouededdahhab$/, 'dakhlaouededdahab');

const PROVINCE_ALIASES: Record<string, string> = {
  mohammedia: 'mohammadia',
  taroudant: 'taroudannt',
  agadir: 'agadir ida ou tanane',
  tanger: 'tanger assilah',
  'tanger assila': 'tanger assilah',
  oujda: 'oujda angad',
  dakhla: 'oued ed dahab',
  'oued eddahab': 'oued ed dahab',
  smara: 'es semara',
  skhirat: 'skhirate temara',
  temara: 'skhirate temara',
  'skhirat temara': 'skhirate temara',
  'fkih ben salah': 'fquih ben salah',
  'fquih bensaleh': 'fquih ben salah',
  'fquih ben saleh': 'fquih ben salah',
  'kelaa des sraghna': 'el kelaa des sraghna',
  'el kelaa': 'el kelaa des sraghna',
  mdiq: 'm diq fnideq',
  fnideq: 'm diq fnideq',
  'mdiq fnideq': 'm diq fnideq',
  ouazzane: 'ouezzane',
  driouech: 'driouch',
  boulmane: 'boulemane',
  mediouna: 'mediouna nouaceur',
  nouaceur: 'mediouna nouaceur',
  'mediouna nouaceur': 'mediouna nouaceur',
  'nouaceur mediouna': 'mediouna nouaceur',
  inezgane: 'inezgane ait melloul',
  chtouka: 'chtouka ait baha',
  fahs: 'fahs anjra',
  assa: 'assa zag',
  'tan tan': 'tan tan',
  tantan: 'tan tan',
};

export const provinceKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function matchServiceToProvince(
  serviceName: string,
  provinces: readonly { code: string; name: string }[],
): string | null {
  const raw = provinceKey(serviceName);
  if (!raw || !provinces.length) return null;

  const stripped = raw
    .replace(/\bservice\b/g, ' ')
    .replace(/\bveterinaire\b/g, ' ')
    .replace(/\bprefectoral\b/g, ' ')
    .replace(/\bprovincial\b/g, ' ')
    .replace(/\bdc\s*sp\b/g, ' ')
    .replace(/\bdcsp\b/g, ' ')
    .replace(/\bposte\b/g, ' ')
    .replace(/\bfrontalier\b/g, ' ')
    .replace(/\bport\b/g, ' ')
    .replace(/\baeroport\b/g, ' ')
    .replace(/\b(de|du|des|la|le|les|l|d)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const candidates = [stripped, raw];
  for (const [alias, canonical] of Object.entries(PROVINCE_ALIASES)) {
    if (stripped === alias || stripped.includes(alias)) {
      candidates.push(canonical);
    }
  }

  const normalizedProvinces = provinces
    .map((p) => ({ code: p.code, key: provinceKey(p.name) }))
    .sort((a, b) => b.key.length - a.key.length);

  // 1. Correspondance exacte
  for (const cand of candidates) {
    const exact = normalizedProvinces.find((p) => p.key === cand);
    if (exact) return exact.code;
  }

  // 2. Correspondance par inclusion (nom de province inclus dans le nom du service, ou inversement)
  for (const cand of candidates) {
    if (!cand) continue;
    for (const p of normalizedProvinces) {
      if (cand.includes(p.key) || (cand.length >= 4 && p.key.includes(cand))) {
        return p.code;
      }
    }
  }

  // 3. Correspondance par premier mot significatif (>= 4 caractères)
  for (const p of normalizedProvinces) {
    const tokens = p.key.split(' ').filter((t) => t.length >= 4);
    if (tokens.some((tok) => stripped.split(' ').includes(tok))) {
      return p.code;
    }
  }

  return null;
}

/**
 * Ordre des 12 Directions Régionales affiché dans le reporting VETRA.
 */
export const OFFICIAL_REGION_ORDER = [
  'Rabat-Salé-Kénitra',
  'Tanger-Tétouan-Al Hoceïma',
  'Casablanca-Settat',
  "L'Oriental",
  'Drâa-Tafilalet',
  'Souss-Massa',
  'Laâyoune-Sakia El Hamra',
  'Marrakech-Safi',
  'Béni Mellal-Khénifra',
  'Fès-Meknès',
  'Dakhla-Oued Ed-Dahab',
  'Guelmim-Oued Noun',
] as const;

const OFFICIAL_REGION_RANK = new Map<string, number>(
  OFFICIAL_REGION_ORDER.map((name, index) => [regionKey(name), index + 1]),
);

export const officialRegionRank = (name: string) =>
  OFFICIAL_REGION_RANK.get(regionKey(name)) ?? 99;

export function sortRegionsOfficial<T extends { name: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      officialRegionRank(a.name) - officialRegionRank(b.name) ||
      a.name.localeCompare(b.name, 'fr'),
  );
}

export function regionalProgress(
  regions: Region[],
  services: RegionalService[],
  currentIds: Set<string>,
  previousIds: Set<string> | null,
) {
  const totals = new Map<
    string,
    { expected: number; current: number; previous: number }
  >();
  for (const service of services) {
    const id = service.division.regionId;
    const row = totals.get(id) ?? { expected: 0, current: 0, previous: 0 };
    row.expected++;
    if (currentIds.has(service.id)) row.current++;
    if (previousIds?.has(service.id)) row.previous++;
    totals.set(id, row);
  }
  return regions.flatMap((region) => {
    const count = totals.get(region.id);
    if (!count) return [];
    const percent = (value: number) => {
      if (value === 0) return 0;
      if (value === count.expected) return 100;
      return Math.max(1, Math.min(99, Math.round((value / count.expected) * 100)));
    };
    const rate = percent(count.current);
    return [
      {
        ...region,
        ...count,
        rate,
        delta: previousIds === null ? null : rate - percent(count.previous),
      },
    ];
  });
}
