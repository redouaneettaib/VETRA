export const DPPA_RUBRIC_DEFS = [
  {
    id: 'DPPA.I',
    sectionCode: 'I',
    shortTitle: 'Débarquements, halles & MG',
    title:
      'Contrôle des Produits de la Pêche au niveau des quais de débarquement, des halles aux poissons et des Marchés de gros',
    autoComputed: false,
  },
  {
    id: 'DPPA.II',
    sectionCode: 'II',
    shortTitle: 'Restauration & Points de vente',
    title:
      'Inspection des produits de la pêche au niveau des lieux de la restauration collective et des points de vente',
    autoComputed: false,
  },
  {
    id: 'DPPA.III',
    sectionCode: 'III',
    shortTitle: 'Rappel et retrait',
    title:
      'Rappel et Retrait dans le marché local des produits de la pêche non conformes',
    autoComputed: false,
  },
  {
    id: 'DPPA.IV.A',
    sectionCode: 'IV',
    shortTitle: 'Établissements PP & PDP',
    title:
      'Contrôle des Produits de la pêche au niveau des établissements de traitement des PP et PDP',
    autoComputed: false,
  },
  {
    id: 'DPPA.IV.B',
    sectionCode: 'IV bis',
    shortTitle: 'Mollusques & Aquaculture',
    title: 'Contrôle des mollusques bivalves vivants et des poissons vivants',
    autoComputed: false,
  },
  {
    id: 'DPPA.V',
    sectionCode: 'V',
    shortTitle: 'Import / Export PP & Aquaculture',
    title: "Contrôle à l'importation et exportation des PP et Aquaculture",
    autoComputed: false,
  },
  {
    id: 'DPPA.VI',
    sectionCode: 'VI',
    shortTitle: 'Exportations par destination',
    title: 'Exportations selon les destinations',
    autoComputed: false,
  },
  {
    id: 'DPPA.VII',
    sectionCode: 'VII',
    shortTitle: 'Suivi sanitaire des établissements',
    title:
      "Suivi sanitaire des établissements de traitement des produits de la pêche et de l'aquaculture",
    autoComputed: false,
  },
  {
    id: 'DPPA.VIII',
    sectionCode: 'VIII',
    shortTitle: 'Prélèvements & Non-conformités',
    title:
      'Prélèvement dans le cadre du contrôle Officiel autre que celui réalisé dans le cadre des plans de surveillance et de contrôle',
    autoComputed: false,
  },
  {
    id: 'DPPA.IX',
    sectionCode: 'IX',
    shortTitle: 'Certification (calcul auto)',
    title:
      'Certification des Produits de la Pêche et Aquaculture (Renseignement automatique à ne pas modifier)',
    autoComputed: true,
  },
  {
    id: 'DPPA.X',
    sectionCode: 'X',
    shortTitle: 'Nature des PV dressés',
    title:
      'Nature des PV dressés lors des saisies ou destruction des Produits de la Pêche et Aquaculture',
    autoComputed: false,
  },
] as const;

export type DppaRubricId = (typeof DPPA_RUBRIC_DEFS)[number]['id'];

export const DPPA_RUBRIC_IDS: DppaRubricId[] = DPPA_RUBRIC_DEFS.map(
  (item) => item.id,
);

export const DPPA_RUBRICS = DPPA_RUBRIC_DEFS.map(
  (item, idx) => [item.id, idx + 1, idx + 1, item.title] as const,
);

export const DPPA_RUBRIC_LABELS: Record<DppaRubricId, string> =
  Object.fromEntries(
    DPPA_RUBRIC_DEFS.map((item) => [item.id, item.title]),
  ) as Record<DppaRubricId, string>;

export const DPPA_RUBRIC_SHORT_LABELS: Record<DppaRubricId, string> =
  Object.fromEntries(
    DPPA_RUBRIC_DEFS.map((item) => [item.id, item.shortTitle]),
  ) as Record<DppaRubricId, string>;

export const DPPA_SECTION_TITLES: Record<string, string> = {
  I: 'I- Contrôle des Produits de la Pêche au niveau des quais de débarquement, des halles aux poissons et des Marchés de gros',
  II: 'II- Inspection des produits de la pêche au niveau des lieux de la restauration collective et des points de vente',
  III: 'III- Rappel et Retrait dans le marché local des produits de la pêche non conformes',
  IV: 'IV- Contrôle des Produits de la pêche au niveau des établissements de traitement des PP et PDP',
  'IV bis':
    'IV bis- Contrôle des mollusques bivalves vivants et des poissons vivants',
  V: "V- Contrôle à l'importation et exportation des PP et Aquaculture",
  VI: 'VI- Exportations selon les destinations',
  VII: "VII- Suivi sanitaire des établissements de traitement des produits de la pêche et de l'aquaculture",
  VIII: 'VIII- Prélèvement dans le cadre du contrôle Officiel autre que celui réalisé dans le cadre des plans de surveillance et de contrôle',
  IX: 'IX- Certification des Produits de la Pêche et Aquaculture (Renseignement automatique à ne pas modifier)',
  X: 'X- Nature des PV dressés lors des saisies ou destruction des Produits de la Pêche et Aquaculture',
};

export function dppaRubricParentTitles(rubricId: string): {
  sectionCode: string;
  sectionTitle: string;
} {
  const def = DPPA_RUBRIC_DEFS.find((d) => d.id === rubricId);
  if (!def) return { sectionCode: '', sectionTitle: '' };
  return {
    sectionCode: def.sectionCode,
    sectionTitle: DPPA_SECTION_TITLES[def.sectionCode] || def.title,
  };
}
