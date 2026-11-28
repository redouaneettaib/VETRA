import { calculate, readNumber } from './forms';

export type DpaIndicatorRow = {
  section: string;
  subsection: string;
  label: string;
  value: number;
  isTotal?: boolean;
};

export type DpaEstablishmentRow = {
  label: string;
  isHeading?: boolean;
  isTopLevel?: boolean;
  isTotal?: boolean;
  evaluations: number;
  inspections: number;
  suspensions: number;
  retraits: number;
  retablissements: number;
  agrements: number;
  evaluationsAgrement: number;
  evaluationsSuivi: number;
};

export type DpaTiacSummary = {
  foyers: number;
  personnesIntoxiquees: number;
  tiacAlertees: number;
  provinces: string;
};

export type DpaIndicatorsSummary = {
  indicators: DpaIndicatorRow[];
  establishments: DpaEstablishmentRow[];
  tiac: DpaTiacSummary;
};

function val(data: Record<string, unknown>, address: string): number {
  return calculate(address, data) ?? 0;
}

function sumCells(data: Record<string, unknown>, addresses: string[]): number {
  return Math.round(
    addresses.reduce((acc, address) => acc + val(data, address), 0),
  );
}

function kgToTonnesInt(kg: number): number {
  return Math.round(kg / 1000);
}

type EstablishmentSpec =
  | { heading: string }
  | { label: string; rowsA: number[]; rowsB: number[]; isTopLevel?: boolean };

const ESTABLISHMENT_SPECS: EstablishmentSpec[] = [
  { heading: 'Viandes et produits à base de viandes' },
  { label: 'Abattoir de viandes rouges agréé', rowsA: [127], rowsB: [332] },
  { label: 'Atelier de découpe', rowsA: [128], rowsB: [333] },
  { label: 'Atelier de préparation de viande hachée', rowsA: [130], rowsB: [] },
  {
    label: 'Atelier de préparation de viandes séparées mécaniquement',
    rowsA: [131],
    rowsB: [],
  },
  { label: 'Ateliers de boucheries', rowsA: [322], rowsB: [334] },
  { label: 'Unités de produits à base de viande', rowsA: [132], rowsB: [335] },
  { label: 'Boyauderies', rowsA: [135], rowsB: [336] },
  { label: 'Graisses animales', rowsA: [134], rowsB: [337] },
  { heading: 'Produits avicoles et cunicoles' },
  { label: 'Abattoirs avicoles industriels', rowsA: [137], rowsB: [339] },
  {
    label: 'Unités d’abattage de volailles de faible capacité',
    rowsA: [138],
    rowsB: [340],
  },
  { label: 'Unités d’abattage de lapins', rowsA: [139], rowsB: [341] },
  {
    label: 'Centres de conditionnement des œufs de consommation',
    rowsA: [140],
    rowsB: [342],
  },
  {
    label: 'Centres de transformation des œufs de consommation',
    rowsA: [141],
    rowsB: [343],
  },
  { heading: 'Lait et produits laitiers' },
  { label: 'Centres de collecte de lait', rowsA: [143], rowsB: [345] },
  { label: 'Établissements laitiers', rowsA: [144], rowsB: [346] },
  { heading: 'Entrepôts' },
  {
    label: 'Entrepôts de PAOA sous régime du froid',
    rowsA: [146],
    rowsB: [348],
  },
  {
    label: 'Entrepôts de PAOA à température ambiante',
    rowsA: [147],
    rowsB: [349],
  },
  {
    label: 'Ateliers de conditionnement du miel et autres produits de la ruche',
    rowsA: [148],
    rowsB: [350],
    isTopLevel: true,
  },
  {
    label: 'Unités d’aliments pour animaux',
    rowsA: [149],
    rowsB: [351],
    isTopLevel: true,
  },
  {
    label: 'Unités de sous-produits animaux',
    rowsA: [150],
    rowsB: [352],
    isTopLevel: true,
  },
  { heading: 'Établissements de restauration collective' },
  { label: 'Cuisines centrales', rowsA: [152], rowsB: [354] },
  { label: 'Traiteurs disposant d’une cuisine', rowsA: [323], rowsB: [355] },
];

export function computeDpaIndicators(
  data: Record<string, unknown>,
  details: { rubric?: string; values?: unknown[] }[] = [],
): DpaIndicatorsSummary {
  // 1. Marché local - Établissements de production, entrepôts...
  const mlVrControleesT = kgToTonnesInt(
    sumCells(data, ['H10', 'H11', 'B20', 'C39']),
  );
  const mlVbControleesT = kgToTonnesInt(
    sumCells(data, ['D30', 'D34', 'C40']),
  );
  const mlAutresPaoaControleesT = kgToTonnesInt(
    sumCells(data, ['C38', 'C41', 'C42', 'C43', 'C44']),
  );
  const mlAlaControleesT = kgToTonnesInt(val(data, 'C45'));
  const mlTotalControleesT =
    mlVrControleesT +
    mlVbControleesT +
    mlAutresPaoaControleesT +
    mlAlaControleesT;

  const mlVrSaisiesT = kgToTonnesInt(sumCells(data, ['H12', 'H13', 'D39']));
  const mlVbSaisiesT = kgToTonnesInt(sumCells(data, ['E30', 'E34', 'D40']));
  const mlAutresPaoaSaisiesT = kgToTonnesInt(
    sumCells(data, ['D38', 'D41', 'D42', 'D43', 'D44']),
  );
  const mlAlaSaisiesT = kgToTonnesInt(val(data, 'D45'));
  const mlTotalSaisiesT =
    mlVrSaisiesT + mlVbSaisiesT + mlAutresPaoaSaisiesT + mlAlaSaisiesT;

  const sortiesSv = val(data, 'B46');
  const sortiesCm = val(data, 'C68');
  const sortiesTotal = sortiesSv + sortiesCm;
  const etabControlesTotal =
    val(data, 'B46') + val(data, 'B110') + val(data, 'B153') + val(data, 'C153');

  const certOrigine = val(data, 'B60');
  const laissezPasser = val(data, 'B61');
  const totalCertMl = certOrigine + laissezPasser;

  // 2. Marché local - Points de vente (exclut ligne 76 exprimée en unités d'œufs)
  const pvControleesT = kgToTonnesInt(
    sumCells(data, [
      'G68',
      'G69',
      'G70',
      'G71',
      'G72',
      'G73',
      'G74',
      'G75',
      'G77',
      'G78',
    ]),
  );
  const pvSaisiesT = kgToTonnesInt(
    sumCells(data, [
      'H68',
      'H69',
      'H70',
      'H71',
      'H72',
      'H73',
      'H74',
      'H75',
      'H77',
      'H78',
    ]),
  );
  const pvPointsControles = sumCells(data, [
    'E68',
    'E69',
    'E70',
    'E71',
    'E72',
    'E73',
    'E74',
    'E75',
    'E76',
    'E77',
    'E78',
  ]);

  // 3. Exportation (rubrique V)
  const exportPaoaT = kgToTonnesInt(
    sumCells(data, [
      'C237',
      'C239',
      'C246',
      'C248',
      'C250',
      'C252',
      'C255',
      'C262',
      'C265',
    ]),
  );
  const exportSousProduitsT = kgToTonnesInt(val(data, 'C259'));
  const exportAlaT = kgToTonnesInt(val(data, 'C235'));
  const exportTotalT = exportPaoaT + exportSousProduitsT + exportAlaT;

  // 4. Importation (rubrique IV)
  const importPaoaT = kgToTonnesInt(
    sumCells(data, [
      'C189',
      'C191',
      'C198',
      'C200',
      'C202',
      'C204',
      'C207',
      'C214',
      'C217',
    ]),
  );
  const importAlaT = kgToTonnesInt(val(data, 'C187'));
  const importSousProduitsT = kgToTonnesInt(val(data, 'C211'));
  const importTotalT = importPaoaT + importAlaT + importSousProduitsT;

  const indicators: DpaIndicatorRow[] = [
    // Marché local — Établissements
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités contrôlées des PAOA (t)',
      label: 'Quantités contrôlées des viandes rouges (t)',
      value: mlVrControleesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités contrôlées des PAOA (t)',
      label: 'Quantités contrôlées des viandes blanches (t)',
      value: mlVbControleesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités contrôlées des PAOA (t)',
      label: 'Quantités contrôlées des autres PAOA (t)',
      value: mlAutresPaoaControleesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités contrôlées des PAOA (t)',
      label: 'Quantités contrôlées des aliments pour animaux (t)',
      value: mlAlaControleesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités contrôlées des PAOA (t)',
      label: 'Total des quantités contrôlées PAOA (t)',
      value: mlTotalControleesT,
      isTotal: true,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités saisies des PAOA (t)',
      label: 'Quantités saisies des viandes rouges (t)',
      value: mlVrSaisiesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités saisies des PAOA (t)',
      label: 'Quantités saisies des viandes blanches (t)',
      value: mlVbSaisiesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités saisies des PAOA (t)',
      label: 'Quantités saisies des autres PAOA (t)',
      value: mlAutresPaoaSaisiesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités saisies des PAOA (t)',
      label: 'Quantités saisies des aliments pour animaux (t)',
      value: mlAlaSaisiesT,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Quantités saisies des PAOA (t)',
      label: 'Total des quantités saisies PAOA (t)',
      value: mlTotalSaisiesT,
      isTotal: true,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de sorties de contrôle',
      label: 'Nombre de sorties des services vétérinaires',
      value: sortiesSv,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de sorties de contrôle',
      label: 'Nombre de sorties en commissions mixtes',
      value: sortiesCm,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de sorties de contrôle',
      label: 'Nombre total de sorties de contrôle',
      value: sortiesTotal,
      isTotal: true,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de sorties de contrôle',
      label: 'Nombre total d’établissements contrôlés',
      value: etabControlesTotal,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Certification sanitaire au marché local',
      label: 'Nombre de certificats sanitaires d’origine émis',
      value: certOrigine,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Certification sanitaire au marché local',
      label: 'Nombre de laissez-passer',
      value: laissezPasser,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Certification sanitaire au marché local',
      label: 'Nombre total de certificats au marché local',
      value: totalCertMl,
      isTotal: true,
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de constatation d’infraction',
      value: val(data, 'I50'),
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de consignation',
      value: val(data, 'I51'),
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de saisie',
      value: val(data, 'I52'),
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de destruction',
      value: val(data, 'I53'),
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de prélèvement d’échantillons pour investigation analytique',
      value: val(data, 'I54'),
    },
    {
      section: 'Marché local — Établissements',
      subsection: 'Nombre de PV',
      label: 'PV de mise en demeure',
      value: val(data, 'I55'),
    },

    // Marché local — Points de vente
    {
      section: 'Marché local — Points de vente',
      subsection: 'Quantités contrôlées et saisies',
      label: 'Quantités contrôlées des PAOA (t)',
      value: pvControleesT,
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Quantités contrôlées et saisies',
      label: 'Quantités saisies (t)',
      value: pvSaisiesT,
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de sorties',
      label: 'Nombre de sorties en commissions mixtes',
      value: sortiesCm,
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de sorties',
      label: 'Nombre de points de vente contrôlés',
      value: pvPointsControles,
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de constatation d’infraction',
      value: val(data, 'H82'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de consignation',
      value: val(data, 'H83'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de saisie',
      value: val(data, 'H84'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de destruction',
      value: val(data, 'H85'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de prélèvement d’échantillons pour investigation analytique',
      value: val(data, 'H86'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'PV de mise en demeure',
      value: val(data, 'H87'),
    },
    {
      section: 'Marché local — Points de vente',
      subsection: 'Nombre de PV',
      label: 'Nombre de PV d’infraction adressés au parquet',
      value: val(data, 'H82'),
    },

    // Contrôles à l'exportation
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Quantités contrôlées à l’export',
      label: 'Exportation des PAOA (t)',
      value: exportPaoaT,
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Quantités contrôlées à l’export',
      label: 'Exportation des sous-produits (t)',
      value: exportSousProduitsT,
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Quantités contrôlées à l’export',
      label: 'Exportation des aliments pour animaux (t)',
      value: exportAlaT,
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Quantités contrôlées à l’export',
      label: 'Total des exportations PAOA (t)',
      value: exportTotalT,
      isTotal: true,
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Certification à l’export',
      label: 'Dossiers traités',
      value: val(data, 'B268'),
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Certification à l’export',
      label: 'Dossiers concernés par prélèvement et analyse de laboratoire',
      value: val(data, 'B269'),
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Certification à l’export',
      label: 'Dossiers présentant des anomalies au contrôle documentaire',
      value: val(data, 'B270'),
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Certification à l’export',
      label:
        'Dossiers régularisés pour non-conformité au contrôle documentaire',
      value: val(data, 'B271'),
    },
    {
      section: 'Contrôles à l’exportation',
      subsection: 'Certification à l’export',
      label: 'Nombre de dossiers refoulés',
      value: val(data, 'B272'),
    },

    // Contrôles à l'importation
    {
      section: 'Contrôles à l’importation',
      subsection: 'Quantités contrôlées à l’import',
      label: 'Importation des PAOA (t)',
      value: importPaoaT,
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Quantités contrôlées à l’import',
      label: 'Importation des aliments pour animaux (t)',
      value: importAlaT,
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Quantités contrôlées à l’import',
      label: 'Importation des sous-produits (t)',
      value: importSousProduitsT,
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Quantités contrôlées à l’import',
      label: 'Total des importations PAOA (t)',
      value: importTotalT,
      isTotal: true,
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Dossiers traités',
      value: val(data, 'B220'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Nombre de certificats sanitaires d’admission',
      value: val(data, 'B221'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Certificats sanitaires de refoulement à l’importation',
      value: val(data, 'B222'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Dossiers concernés par prélèvement et analyse de laboratoire',
      value: val(data, 'B223'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Dossiers présentant des anomalies au contrôle documentaire',
      value: val(data, 'B224'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label:
        'Dossiers régularisés pour non-conformité au contrôle documentaire',
      value: val(data, 'B225'),
    },
    {
      section: 'Contrôles à l’importation',
      subsection: 'Certification à l’import',
      label: 'Nombre de dossiers non admis',
      value: val(data, 'B226'),
    },

    // Plans de contrôle et de surveillance
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PC de conformité',
      value: val(data, 'C277'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PC de salubrité des produits',
      value: val(data, 'C278'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PC des œufs de consommation',
      value: val(data, 'C279'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PC des aliments pour animaux',
      value: val(data, 'C280'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR chez les ovins',
      value: val(data, 'C286'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR chez les bovins',
      value: val(data, 'C287'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR chez les caprins',
      value: val(data, 'C288'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PCR chez le poulet de chair',
      value: val(data, 'C281'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PCR chez la dinde de chair',
      value: val(data, 'C282'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR chez le poulet de réforme',
      value: val(data, 'C289'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR dans le lait',
      value: val(data, 'C290'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PCR dans le miel',
      value: val(data, 'C283'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PSR dans le miel',
      value: val(data, 'C291'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'PCR dans les boyaux',
      value: val(data, 'C284'),
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'Total PC (PAOA et ALA)',
      value: val(data, 'C285'),
      isTotal: true,
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'Total PS (PAOA et ALA)',
      value: val(data, 'C292'),
      isTotal: true,
    },
    {
      section: 'Plans de contrôle et de surveillance des PAOA et ALA',
      subsection: 'Plans de contrôle et de surveillance',
      label: 'Total PCPS (PAOA et ALA)',
      value: val(data, 'C293'),
      isTotal: true,
    },
  ];

  const establishments: DpaEstablishmentRow[] = [];
  const totalEst: DpaEstablishmentRow = {
    label: 'Total',
    isTotal: true,
    evaluations: 0,
    inspections: 0,
    suspensions: 0,
    retraits: 0,
    retablissements: 0,
    agrements: 0,
    evaluationsAgrement: 0,
    evaluationsSuivi: 0,
  };

  for (const spec of ESTABLISHMENT_SPECS) {
    if ('heading' in spec) {
      establishments.push({
        label: spec.heading,
        isHeading: true,
        evaluations: 0,
        inspections: 0,
        suspensions: 0,
        retraits: 0,
        retablissements: 0,
        agrements: 0,
        evaluationsAgrement: 0,
        evaluationsSuivi: 0,
      });
      continue;
    }
    const row: DpaEstablishmentRow = {
      label: spec.label,
      ...(spec.isTopLevel ? { isTopLevel: true } : {}),
      evaluations: sumCells(
        data,
        spec.rowsA.map((r) => 'B' + r),
      ),
      inspections: sumCells(
        data,
        spec.rowsA.map((r) => 'C' + r),
      ),
      suspensions: sumCells(
        data,
        spec.rowsA.map((r) => 'D' + r),
      ),
      retraits: sumCells(
        data,
        spec.rowsA.map((r) => 'E' + r),
      ),
      retablissements: sumCells(
        data,
        spec.rowsA.map((r) => 'F' + r),
      ),
      agrements: sumCells(
        data,
        spec.rowsB.map((r) => 'B' + r),
      ),
      evaluationsAgrement: sumCells(
        data,
        spec.rowsB.map((r) => 'C' + r),
      ),
      evaluationsSuivi: sumCells(
        data,
        spec.rowsB.map((r) => 'D' + r),
      ),
    };
    totalEst.evaluations += row.evaluations;
    totalEst.inspections += row.inspections;
    totalEst.suspensions += row.suspensions;
    totalEst.retraits += row.retraits;
    totalEst.retablissements += row.retablissements;
    totalEst.agrements += row.agrements;
    totalEst.evaluationsAgrement += row.evaluationsAgrement;
    totalEst.evaluationsSuivi += row.evaluationsSuivi;
    establishments.push(row);
  }
  establishments.push(totalEst);

  const tiacRows = details.filter(
    (entry) => entry?.rubric === 'I.D' && Array.isArray(entry.values),
  );
  const provinces = new Set<string>();
  let foyers = 0;
  let personnesIntoxiquees = 0;
  let tiacAlertees = 0;
  for (const row of tiacRows) {
    foyers += Math.round(readNumber(row.values![0]) ?? 0);
    personnesIntoxiquees += Math.round(readNumber(row.values![1]) ?? 0);
    tiacAlertees += Math.round(readNumber(row.values![2]) ?? 0);
    const place = String(row.values![3] ?? '').trim();
    if (place) provinces.add(place);
  }

  return {
    indicators,
    establishments,
    tiac: {
      foyers,
      personnesIntoxiquees,
      tiacAlertees,
      provinces: [...provinces].join(', ') || '—',
    },
  };
}
