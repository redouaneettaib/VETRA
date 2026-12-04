import {
  DPPA_RUBRIC_IDS,
  type DppaRubricId,
} from './dppa-canevas';

export type DppaFieldKind = 'decimal' | 'integer' | 'text';

export type DppaFieldDef = {
  key: string;
  rubric: DppaRubricId;
  label: string;
  kind: DppaFieldKind;
  unit?: string;
};

export type DppaFormulaDef = {
  key: string;
  rubric: DppaRubricId;
  label: string;
  kind: 'decimal' | 'integer';
  unit?: string;
  compute: (read: (key: string) => number | undefined) => number | undefined;
};

export const DPPA_I_SITES = [
  { id: 'quais', label: 'Quais de débarquement*' },
  { id: 'halles', label: 'Halles aux poisson' },
  { id: 'pda', label: 'PDA / VDP' },
  { id: 'mg', label: 'Marchés de Gros' },
] as const;

export const DPPA_I_SPECIES = [
  { id: 'poissons', label: 'Poissons' },
  { id: 'crustaces', label: 'Crustacés' },
  { id: 'mollusques', label: 'Mollusques (autres que les coquillages)' },
  { id: 'bivalves', label: 'Mollusques bivalves' },
] as const;

export const DPPA_I_CERTS = [
  {
    key: 'I_cert_attest_halles_mg',
    label:
      "Nombre d'Attestation de salubrité délivrées au niveau des halles et MG",
  },
  {
    key: 'I_cert_rapports_pda_vdp',
    label: "Nombre de Rapports d'inspection délivrés au niveau des PDA et VDP",
  },
  {
    key: 'I_cert_rapports_pelagiques',
    label:
      'Nombre des rapports de contrôle des poissons pélagiques au débarquement',
  },
  {
    key: 'I_cert_cso',
    label: "Nombre de certificats sanitaires d'origine",
  },
] as const;

export const DPPA_II_FIELDS = [
  {
    key: 'II_sorties_mixtes',
    label: 'Nombre de sorties en commissions mixtes',
    kind: 'integer' as const,
  },
  {
    key: 'II_sorties_sv',
    label: 'Nombre de sorties des Services Vétérinaires',
    kind: 'integer' as const,
  },
  {
    key: 'II_qte_controlee',
    label: 'Quantités contrôlées (en Tonne)',
    kind: 'decimal' as const,
    unit: 'T',
  },
  {
    key: 'II_lieux_controles',
    label: 'Nombre Total des lieux contrôlés',
    kind: 'integer' as const,
  },
  {
    key: 'II_qte_saisie',
    label: 'Quantités saisies (en Tonne)',
    kind: 'decimal' as const,
    unit: 'T',
  },
  {
    key: 'II_pv_saisie_destr',
    label: 'PV de saisie et destruction',
    kind: 'integer' as const,
  },
  {
    key: 'II_pv_autres',
    label: 'Autres PV dressés',
    kind: 'integer' as const,
  },
] as const;

export const DPPA_III_DYNAMIC_FIELDS = [
  { label: 'Nature du Produit rappelé/ retiré', kind: 'text' as const },
  { label: 'Quantité rappelée ou retirée', kind: 'decimal' as const },
  { label: 'Unité utilisée (T ou boites)', kind: 'text' as const },
  { label: 'Motif du Rappel/Retrait', kind: 'text' as const },
  { label: 'Lieu de détection de la non conformité', kind: 'text' as const },
  { label: 'SV initiateur du Rappel/Retrait', kind: 'text' as const },
  { label: "Etablissement de production d'origine", kind: 'text' as const },
  { label: 'Autres Mesures prises', kind: 'text' as const },
] as const;

export const DPPA_IVB_ROWS = [
  { id: 'cond', label: 'Centres de conditionnement' },
  { id: 'purif', label: 'Centres de purification' },
  { id: 'fermes', label: 'Fermes aquacoles' },
] as const;

export const DPPA_V_COLS = [
  { id: 'imp_admis', group: 'Importations', label: 'Admis' },
  { id: 'imp_non_admis', group: 'Importations', label: 'Non admis' },
  { id: 'exp_controle', group: 'Exportations', label: 'Contrôlé' },
  { id: 'exp_refoule', group: 'Exportations', label: 'Refoulé' },
] as const;

export const DPPA_V_BLOCKS = [
  {
    id: 'pp',
    categoryLabel: 'Produits de la pêche (en T)',
    totalLabel: 'Total des produits de la pêche (en T)',
    certKeyPrefix: 'V_pp_cert',
    certLabel: 'Nombre de certificat Sanitaire',
    rows: [
      { id: 'conserves', label: 'Conserves' },
      { id: 'sc_sale', label: 'Semi-conserves · Salé', indent: true },
      { id: 'sc_marine', label: 'Semi-conserves · Mariné', indent: true },
      { id: 'sc_fume', label: 'Semi-conserves · Fumé', indent: true },
      {
        id: 'congeles',
        label: '(Poissons, céphalopodes, crustacés) congelés',
      },
      { id: 'frais', label: 'Poisson frais' },
      { id: 'huile_ch', label: 'Huile consommation Humaine' },
    ],
  },
  {
    id: 'pdp',
    categoryLabel: 'produits dérivés de la pêche (en T)',
    totalLabel: 'Total des produits dérivés de la pêche (en T)',
    certKeyPrefix: 'V_pdp_cert',
    certLabel: 'Nombre de certificat Sanitaire',
    rows: [
      { id: 'huile', label: 'Huile de poisson' },
      { id: 'farine', label: 'Farine de poisson' },
      {
        id: 'sp_tech',
        label:
          'Sous produits de la pêche à usage technique (Hydrolysat du foie de requin, aileron de requin, ...)',
      },
    ],
  },
  {
    id: 'aq',
    categoryLabel: "Produits issus de l'Aquaculture (en T)",
    totalLabel: "Total des produits de l'aquaculture (en T)",
    certKeyPrefix: 'V_aq_cert',
    certLabel: 'Nombre de certificat Sanitaire',
    rows: [
      { id: 'frais', label: 'Poisson frais' },
      { id: 'congeles', label: 'poissons congelés' },
      { id: 'coq_vivant', label: 'Coquillages · Vivant', indent: true },
      { id: 'coq_congele', label: 'Coquillages · Congelé', indent: true },
      { id: 'coq_trans', label: 'Coquillages · Transformé', indent: true },
    ],
  },
  {
    id: 'na',
    categoryLabel: 'Naissains et alevins / Escargots',
    totalLabel: "Total des produits de l'aquaculture (en T)",
    certKeyPrefix: 'V_na_cert',
    certLabel: "Nombre de certificat sanitaire de l'aquaculture",
    rows: [
      { id: 'naissains', label: 'Naissains/espèce (T)' },
      { id: 'alevins', label: 'Alevins/espèce (T)' },
      { id: 'esc_viv', label: 'Escargots terrestres vivants (T)' },
      { id: 'esc_trans', label: 'Escargots terrestres transformés (T)' },
    ],
  },
] as const;

export const DPPA_VI_DESTINATIONS = [
  { id: 'ue', label: 'UE' },
  { id: 'bresil', label: 'Brésil' },
  { id: 'uee', label: 'UEE' },
  { id: 'chine', label: 'Chine' },
  { id: 'afrique', label: 'Afrique' },
  { id: 'golfe', label: 'Pays du Golf' },
  { id: 'usa', label: 'USA' },
  { id: 'australie', label: 'Australie' },
  { id: 'autres', label: 'Autres' },
] as const;

export const DPPA_VI_ROWS = [
  {
    id: 'pp_t',
    label: 'Produits de la pêche',
    kind: 'decimal' as const,
    unit: 'T',
  },
  {
    id: 'pp_cert',
    label: 'Nombre de Certificat sanitaire des Produits de la pêche',
    kind: 'integer' as const,
  },
  {
    id: 'spp_t',
    label: 'Sous produits de la pêche',
    kind: 'decimal' as const,
    unit: 'T',
  },
  {
    id: 'spp_cert',
    label: 'Nombre de certificats sanitaire des sous produits de la pêche',
    kind: 'integer' as const,
  },
  {
    id: 'aq_t',
    label: "Produits de l'aquaculture",
    kind: 'decimal' as const,
    unit: 'T',
  },
  {
    id: 'aq_cert',
    label: "Nombre de certificat sanitaire des produits de l'aquaculture",
    kind: 'integer' as const,
  },
] as const;

export const DPPA_VII_ROWS = [
  { key: 'VII_bateaux_cotiers', label: 'Bateaux de la pêche cotière' },
  { key: 'VII_bateaux_hauturiers', label: 'Bateaux de la pêche hauturière' },
  { key: 'VII_quai', label: 'Quai de débarquement' },
  { key: 'VII_halles_pda', label: 'Halles aux poissons/PDA' },
  { key: 'VII_marches_gros', label: 'Marchés de gros aux poissons' },
  {
    key: 'VII_etab_pp',
    label:
      "Etablissements de manipulation, de traitement et d'entreposage des produits de la pêche",
  },
  {
    key: 'VII_etab_farine_huile',
    label: 'Etablissements de farine et huile de poisson',
  },
  { key: 'VII_fabriques_glace', label: 'Fabriques de glace' },
  {
    key: 'VII_cond_coquillages',
    label: 'Centre de conditionnement des coquillages',
  },
  {
    key: 'VII_purif_coquillages',
    label: 'Centres de purification des coquillages',
  },
  { key: 'VII_fermes_aq', label: 'Fermes aquacoles' },
  {
    key: 'VII_cond_escargots',
    label: 'Centres de conditionnement des escargots',
  },
  {
    key: 'VII_trans_escargots',
    label: 'Etablissement de Transformation des Escargots terrestres',
  },
] as const;

export const DPPA_VIII_ROWS = [
  { id: 'pp', label: 'Produits de la pêche' },
  { id: 'pdp', label: 'produits dérivés de la pêche' },
  { id: 'bivalves', label: 'Mollusques bivalves' },
] as const;

export const DPPA_X_ROWS = [
  {
    key: 'X_pv_halles',
    label:
      'PV administratif de saisie et destruction au niveau des halles aux poissons',
  },
  {
    key: 'X_pv_etab',
    label:
      'PV administratif de saisie et destruction au niveau des établissements',
  },
  {
    key: 'X_pv_points_vente',
    label:
      "PV d'infraction dressés au tribunal au niveau des points de vente",
  },
  {
    key: 'X_pv_bisulfites',
    label:
      "PV d'infraction dressés au tribunal des opérations spot des bisulfites",
  },
] as const;

export const dppaFields = new Map<string, DppaFieldDef>();
export const dppaCalculated = new Map<string, DppaFormulaDef>();

function addField(def: DppaFieldDef) {
  dppaFields.set(def.key, def);
}

function addCalc(def: DppaFormulaDef) {
  dppaCalculated.set(def.key, def);
}

function roundDecimal2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sumKeys(
  keys: string[],
  read: (k: string) => number | undefined,
  kind: 'decimal' | 'integer',
): number | undefined {
  const vals = keys.map((k) => read(k));
  if (vals.every((v) => v === undefined)) return undefined;
  const total = vals.reduce<number>((acc, v) => acc + (v ?? 0), 0);
  return kind === 'integer' ? Math.round(total) : roundDecimal2(total);
}

// 1. DPPA.I
for (const site of DPPA_I_SITES) {
  for (const sp of DPPA_I_SPECIES) {
    addField({
      key: `I_${site.id}_${sp.id}_insp`,
      rubric: 'DPPA.I',
      label: `${site.label} · ${sp.label} — Inspectées (T)`,
      kind: 'decimal',
      unit: 'T',
    });
    addField({
      key: `I_${site.id}_${sp.id}_sais`,
      rubric: 'DPPA.I',
      label: `${site.label} · ${sp.label} — Saisies (T)`,
      kind: 'decimal',
      unit: 'T',
    });
  }
}
for (const sp of DPPA_I_SPECIES) {
  addCalc({
    key: `I_tot_${sp.id}_insp`,
    rubric: 'DPPA.I',
    label: `Total ${sp.label} — Inspectées (T)`,
    kind: 'decimal',
    unit: 'T',
    compute: (read) =>
      sumKeys(
        DPPA_I_SITES.map((s) => `I_${s.id}_${sp.id}_insp`),
        read,
        'decimal',
      ),
  });
  addCalc({
    key: `I_tot_${sp.id}_sais`,
    rubric: 'DPPA.I',
    label: `Total ${sp.label} — Saisies (T)`,
    kind: 'decimal',
    unit: 'T',
    compute: (read) =>
      sumKeys(
        DPPA_I_SITES.map((s) => `I_${s.id}_${sp.id}_sais`),
        read,
        'decimal',
      ),
  });
}
addCalc({
  key: 'I_total_inspecte',
  rubric: 'DPPA.I',
  label: 'Total Inspecté (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) =>
    sumKeys(
      DPPA_I_SPECIES.flatMap((sp) =>
        DPPA_I_SITES.map((s) => `I_${s.id}_${sp.id}_insp`),
      ),
      read,
      'decimal',
    ),
});
addCalc({
  key: 'I_total_saisie',
  rubric: 'DPPA.I',
  label: 'Total Saisie (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) =>
    sumKeys(
      DPPA_I_SPECIES.flatMap((sp) =>
        DPPA_I_SITES.map((s) => `I_${s.id}_${sp.id}_sais`),
      ),
      read,
      'decimal',
    ),
});
for (const cert of DPPA_I_CERTS) {
  addField({
    key: cert.key,
    rubric: 'DPPA.I',
    label: cert.label,
    kind: 'integer',
  });
}
addCalc({
  key: 'I_cert_total',
  rubric: 'DPPA.I',
  label: 'Total des certificats /Rapports/Attestations',
  kind: 'integer',
  compute: (read) =>
    sumKeys(
      DPPA_I_CERTS.map((c) => c.key),
      read,
      'integer',
    ),
});

// 2. DPPA.II
for (const f of DPPA_II_FIELDS) {
  addField({
    key: f.key,
    rubric: 'DPPA.II',
    label: f.label,
    kind: f.kind,
    unit: 'unit' in f ? f.unit : undefined,
  });
}

// 4. DPPA.IV.A
addField({
  key: 'IVA_pdp_insp',
  rubric: 'DPPA.IV.A',
  label: 'Farine et huile de poisson (PDP) — Inspectés (T)',
  kind: 'decimal',
  unit: 'T',
});
addField({
  key: 'IVA_pdp_sais',
  rubric: 'DPPA.IV.A',
  label: 'Farine et huile de poisson (PDP) — Saisies (T)',
  kind: 'decimal',
  unit: 'T',
});
addCalc({
  key: 'IVA_pdp_total_insp',
  rubric: 'DPPA.IV.A',
  label: 'Total PDP — Inspectés (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) => sumKeys(['IVA_pdp_insp'], read, 'decimal'),
});
addCalc({
  key: 'IVA_pdp_total_sais',
  rubric: 'DPPA.IV.A',
  label: 'Total PDP — Saisies (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) => sumKeys(['IVA_pdp_sais'], read, 'decimal'),
});
addField({
  key: 'IVA_pdp_cso',
  rubric: 'DPPA.IV.A',
  label:
    "Nombre de Certificat Sanitaire d'Origine des produits dérivés de la pêche (PDP)",
  kind: 'integer',
});
addField({
  key: 'IVA_pdp_lp',
  rubric: 'DPPA.IV.A',
  label: 'Nombre de Laissez Passé (PDP)',
  kind: 'integer',
});
addCalc({
  key: 'IVA_pdp_total_cert',
  rubric: 'DPPA.IV.A',
  label: 'Total Certificats (PDP)',
  kind: 'integer',
  compute: (read) => sumKeys(['IVA_pdp_cso', 'IVA_pdp_lp'], read, 'integer'),
});

addField({
  key: 'IVA_pp_insp',
  rubric: 'DPPA.IV.A',
  label: 'Établissements PP — Inspectés (T)',
  kind: 'decimal',
  unit: 'T',
});
addField({
  key: 'IVA_pp_sais',
  rubric: 'DPPA.IV.A',
  label: 'Établissements PP — Saisies (T)',
  kind: 'decimal',
  unit: 'T',
});
addCalc({
  key: 'IVA_pp_total_insp',
  rubric: 'DPPA.IV.A',
  label: 'Total Établissements PP — Inspectés (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) => sumKeys(['IVA_pp_insp'], read, 'decimal'),
});
addCalc({
  key: 'IVA_pp_total_sais',
  rubric: 'DPPA.IV.A',
  label: 'Total Établissements PP — Saisies (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) => sumKeys(['IVA_pp_sais'], read, 'decimal'),
});
addField({
  key: 'IVA_pp_cso',
  rubric: 'DPPA.IV.A',
  label: "Nombre de CS d'Origine des PP",
  kind: 'integer',
});
addField({
  key: 'IVA_pp_lp',
  rubric: 'DPPA.IV.A',
  label: 'Nombre de laissez passé des PP',
  kind: 'integer',
});
addCalc({
  key: 'IVA_pp_total_cert',
  rubric: 'DPPA.IV.A',
  label: 'Total Certificats des PP',
  kind: 'integer',
  compute: (read) => sumKeys(['IVA_pp_cso', 'IVA_pp_lp'], read, 'integer'),
});

// 5. DPPA.IV.B
for (const r of DPPA_IVB_ROWS) {
  addField({
    key: `IVB_${r.id}_insp`,
    rubric: 'DPPA.IV.B',
    label: `${r.label} — Inspectés (T)`,
    kind: 'decimal',
    unit: 'T',
  });
  addField({
    key: `IVB_${r.id}_sais`,
    rubric: 'DPPA.IV.B',
    label: `${r.label} — Saisies (T)`,
    kind: 'decimal',
    unit: 'T',
  });
}
addCalc({
  key: 'IVB_total_insp',
  rubric: 'DPPA.IV.B',
  label: 'Total mollusques & poissons vivants — Inspectés (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) =>
    sumKeys(
      DPPA_IVB_ROWS.map((r) => `IVB_${r.id}_insp`),
      read,
      'decimal',
    ),
});
addCalc({
  key: 'IVB_total_sais',
  rubric: 'DPPA.IV.B',
  label: 'Total mollusques & poissons vivants — Saisies (T)',
  kind: 'decimal',
  unit: 'T',
  compute: (read) =>
    sumKeys(
      DPPA_IVB_ROWS.map((r) => `IVB_${r.id}_sais`),
      read,
      'decimal',
    ),
});
addField({
  key: 'IVB_cso',
  rubric: 'DPPA.IV.B',
  label: "Nombre de Certificat Sanitaire d'Origine (Aquaculture / Mollusques)",
  kind: 'integer',
});
addField({
  key: 'IVB_lp',
  rubric: 'DPPA.IV.B',
  label: 'Nombre de Laissez Passé (Aquaculture / Mollusques)',
  kind: 'integer',
});
addCalc({
  key: 'IVB_total_cert',
  rubric: 'DPPA.IV.B',
  label: 'Total Certificats (Mollusques & Aquaculture)',
  kind: 'integer',
  compute: (read) => sumKeys(['IVB_cso', 'IVB_lp'], read, 'integer'),
});

// 6. DPPA.V
for (const block of DPPA_V_BLOCKS) {
  for (const row of block.rows) {
    for (const col of DPPA_V_COLS) {
      addField({
        key: `V_${block.id}_${row.id}_${col.id}`,
        rubric: 'DPPA.V',
        label: `${block.categoryLabel} · ${row.label} — ${col.group} ${col.label}`,
        kind: 'decimal',
        unit: 'T',
      });
    }
  }
  for (const col of DPPA_V_COLS) {
    addCalc({
      key: `V_${block.id}_total_${col.id}`,
      rubric: 'DPPA.V',
      label: `${block.totalLabel} — ${col.group} ${col.label}`,
      kind: 'decimal',
      unit: 'T',
      compute: (read) =>
        sumKeys(
          block.rows.map((r) => `V_${block.id}_${r.id}_${col.id}`),
          read,
          'decimal',
        ),
    });
    addField({
      key: `${block.certKeyPrefix}_${col.id}`,
      rubric: 'DPPA.V',
      label: `${block.certLabel} (${block.categoryLabel}) — ${col.group} ${col.label}`,
      kind: 'integer',
    });
  }
}
for (const col of DPPA_V_COLS) {
  addCalc({
    key: `V_aq_all_cert_${col.id}`,
    rubric: 'DPPA.V',
    label: `Total certificats sanitaires Aquaculture — ${col.group} ${col.label}`,
    kind: 'integer',
    compute: (read) =>
      sumKeys(
        [`V_aq_cert_${col.id}`, `V_na_cert_${col.id}`],
        read,
        'integer',
      ),
  });
}

// 7. DPPA.VI
for (const row of DPPA_VI_ROWS) {
  for (const dest of DPPA_VI_DESTINATIONS) {
    addField({
      key: `VI_${row.id}_${dest.id}`,
      rubric: 'DPPA.VI',
      label: `${row.label} — ${dest.label}`,
      kind: row.kind,
      unit: 'unit' in row ? row.unit : undefined,
    });
  }
  addCalc({
    key: `VI_${row.id}_total`,
    rubric: 'DPPA.VI',
    label: `TOTAL — ${row.label}`,
    kind: row.kind,
    unit: 'unit' in row ? row.unit : undefined,
    compute: (read) =>
      sumKeys(
        DPPA_VI_DESTINATIONS.map((d) => `VI_${row.id}_${d.id}`),
        read,
        row.kind,
      ),
  });
}
addCalc({
  key: 'VI_total_t_exporte',
  rubric: 'DPPA.VI',
  label: 'Total (T) exporté',
  kind: 'decimal',
  unit: 'T',
  compute: (read) =>
    sumKeys(
      ['pp_t', 'spp_t', 'aq_t'].flatMap((rid) =>
        DPPA_VI_DESTINATIONS.map((d) => `VI_${rid}_${d.id}`),
      ),
      read,
      'decimal',
    ),
});
addCalc({
  key: 'VI_total_cse',
  rubric: 'DPPA.VI',
  label: 'Total CSE',
  kind: 'integer',
  compute: (read) =>
    sumKeys(
      ['pp_cert', 'spp_cert', 'aq_cert'].flatMap((rid) =>
        DPPA_VI_DESTINATIONS.map((d) => `VI_${rid}_${d.id}`),
      ),
      read,
      'integer',
    ),
});

// 8. DPPA.VII
for (const row of DPPA_VII_ROWS) {
  addField({
    key: row.key,
    rubric: 'DPPA.VII',
    label: `${row.label} — Inspections partielles`,
    kind: 'integer',
  });
}
addCalc({
  key: 'VII_total',
  rubric: 'DPPA.VII',
  label: 'Total inspections partielles',
  kind: 'integer',
  compute: (read) =>
    sumKeys(
      DPPA_VII_ROWS.map((r) => r.key),
      read,
      'integer',
    ),
});

// 9. DPPA.VIII
for (const row of DPPA_VIII_ROWS) {
  addField({
    key: `VIII_${row.id}_microbio`,
    rubric: 'DPPA.VIII',
    label: `${row.label} — Microbiologie`,
    kind: 'integer',
  });
  addField({
    key: `VIII_${row.id}_chimie`,
    rubric: 'DPPA.VIII',
    label: `${row.label} — Chimie`,
    kind: 'integer',
  });
  addField({
    key: `VIII_${row.id}_nc`,
    rubric: 'DPPA.VIII',
    label: `${row.label} — Nombre de N-C`,
    kind: 'integer',
  });
  addField({
    key: `VIII_${row.id}_nature`,
    rubric: 'DPPA.VIII',
    label: `${row.label} — Nature de la Non-conformité`,
    kind: 'text',
  });
}
for (const metric of ['microbio', 'chimie', 'nc'] as const) {
  addCalc({
    key: `VIII_tot_${metric}`,
    rubric: 'DPPA.VIII',
    label: `Total ${metric === 'microbio' ? 'Microbiologie' : metric === 'chimie' ? 'Chimie' : 'Nombre de N-C'}`,
    kind: 'integer',
    compute: (read) =>
      sumKeys(
        DPPA_VIII_ROWS.map((r) => `VIII_${r.id}_${metric}`),
        read,
        'integer',
      ),
  });
}

// 10. DPPA.IX (100% auto-calculé à partir de I, IV.A, IV.B, V)
export const DPPA_IX_ROWS = [
  {
    key: 'IX_attest_halles_mg',
    label: 'Attestation de salubrité au niveau halles et MG',
    sources: ['I_cert_attest_halles_mg'],
    isTotal: false,
  },
  {
    key: 'IX_cso_halles_pda_mg',
    label: "Certificat Sanitaire d'origine au niveau des Halles/PDA/MG",
    sources: ['I_cert_cso'],
    isTotal: false,
  },
  {
    key: 'IX_cso_etab_pp',
    label: "Certificats sanitaires d'origine des PP au niveau des établissements",
    sources: ['IVA_pp_cso'],
    isTotal: false,
  },
  {
    key: 'IX_cso_etab_pdp',
    label:
      "Certificats sanitaires d'origine des PDP au niveau des établissements",
    sources: ['IVA_pdp_cso'],
    isTotal: false,
  },
  {
    key: 'IX_cso_aq',
    label:
      "Certificats sanitaires d'origine des Produits de l'Aquaculture (marché local)",
    sources: ['IVB_cso'],
    isTotal: false,
  },
  {
    key: 'IX_total_cso',
    label: 'Nombre total des CSO',
    sources: [
      'I_cert_attest_halles_mg',
      'I_cert_cso',
      'IVA_pp_cso',
      'IVA_pdp_cso',
      'IVB_cso',
    ],
    isTotal: true,
  },
  {
    key: 'IX_lp_pp',
    label: 'Laissez-Passer PP',
    sources: ['IVA_pp_lp'],
    isTotal: false,
  },
  {
    key: 'IX_lp_spp',
    label: 'Laissez-Passer SPP',
    sources: ['IVA_pdp_lp'],
    isTotal: false,
  },
  {
    key: 'IX_lp_pa',
    label: 'Laissez-Passer (PA)',
    sources: ['IVB_lp'],
    isTotal: false,
  },
  {
    key: 'IX_total_lp',
    label: 'Nombre total des LP',
    sources: ['IVA_pp_lp', 'IVA_pdp_lp', 'IVB_lp'],
    isTotal: true,
  },
  {
    key: 'IX_cse_pp',
    label: "Certificats sanitaire d'exportation des PP",
    sources: ['V_pp_cert_exp_controle'],
    isTotal: false,
  },
  {
    key: 'IX_cse_pdp',
    label: "Certificats sanitaires d'exportation des PDP",
    sources: ['V_pdp_cert_exp_controle'],
    isTotal: false,
  },
  {
    key: 'IX_cse_pa',
    label: "Certificats sanitaire d'exportation PA",
    sources: ['V_aq_cert_exp_controle', 'V_na_cert_exp_controle'],
    isTotal: false,
  },
  {
    key: 'IX_total_cse',
    label: "Nombre total des Certificats à l'export",
    sources: [
      'V_pp_cert_exp_controle',
      'V_pdp_cert_exp_controle',
      'V_aq_cert_exp_controle',
      'V_na_cert_exp_controle',
    ],
    isTotal: true,
  },
  {
    key: 'IX_csi_pp',
    label: "Certificats sanitaires d'admission à l'importation des PP",
    sources: ['V_pp_cert_imp_admis', 'V_pdp_cert_imp_admis'],
    isTotal: false,
  },
  {
    key: 'IX_csi_pa',
    label: "Certificats sanitaires d'admission à l'importation des PA",
    sources: ['V_aq_cert_imp_admis', 'V_na_cert_imp_admis'],
    isTotal: false,
  },
  {
    key: 'IX_total_csi',
    label: "Nombre total des Certificats à l'Import",
    sources: [
      'V_pp_cert_imp_admis',
      'V_pdp_cert_imp_admis',
      'V_aq_cert_imp_admis',
      'V_na_cert_imp_admis',
    ],
    isTotal: true,
  },
  {
    key: 'IX_non_adm_imp',
    label: "Certificats sanitaires de non admission à l'importation",
    sources: [
      'V_pp_cert_imp_non_admis',
      'V_pdp_cert_imp_non_admis',
      'V_aq_cert_imp_non_admis',
      'V_na_cert_imp_non_admis',
    ],
    isTotal: false,
  },
  {
    key: 'IX_refoul_exp',
    label: "Certificats sanitaires de refoulement à l'Exportation",
    sources: [
      'V_pp_cert_exp_refoule',
      'V_pdp_cert_exp_refoule',
      'V_aq_cert_exp_refoule',
      'V_na_cert_exp_refoule',
    ],
    isTotal: false,
  },
  {
    key: 'IX_total_general',
    label: 'Total',
    sources: [
      'I_cert_attest_halles_mg',
      'I_cert_cso',
      'IVA_pp_cso',
      'IVA_pdp_cso',
      'IVB_cso',
      'IVA_pp_lp',
      'IVA_pdp_lp',
      'IVB_lp',
      'V_pp_cert_exp_controle',
      'V_pdp_cert_exp_controle',
      'V_aq_cert_exp_controle',
      'V_na_cert_exp_controle',
      'V_pp_cert_imp_admis',
      'V_pdp_cert_imp_admis',
      'V_aq_cert_imp_admis',
      'V_na_cert_imp_admis',
      'V_pp_cert_imp_non_admis',
      'V_pdp_cert_imp_non_admis',
      'V_aq_cert_imp_non_admis',
      'V_na_cert_imp_non_admis',
      'V_pp_cert_exp_refoule',
      'V_pdp_cert_exp_refoule',
      'V_aq_cert_exp_refoule',
      'V_na_cert_exp_refoule',
    ],
    isTotal: true,
    isGrandTotal: true,
  },
] as const;

for (const row of DPPA_IX_ROWS) {
  addCalc({
    key: row.key,
    rubric: 'DPPA.IX',
    label: row.label,
    kind: 'integer',
    compute: (read) => sumKeys([...row.sources], read, 'integer'),
  });
}

// 11. DPPA.X
for (const row of DPPA_X_ROWS) {
  addField({
    key: row.key,
    rubric: 'DPPA.X',
    label: row.label,
    kind: 'integer',
  });
}
addCalc({
  key: 'X_total_pv',
  rubric: 'DPPA.X',
  label: 'Total des PV dressés',
  kind: 'integer',
  compute: (read) =>
    sumKeys(
      DPPA_X_ROWS.map((r) => r.key),
      read,
      'integer',
    ),
});

export function readDppaNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return undefined;
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

export function calculateDppa(
  key: string,
  data: Record<string, unknown>,
): number | undefined {
  const formula = dppaCalculated.get(key);
  if (!formula) {
    const field = dppaFields.get(key);
    if (!field || field.kind === 'text') return undefined;
    const raw = readDppaNumber(data[key]);
    if (raw === undefined) return undefined;
    return field.kind === 'integer' ? Math.round(raw) : roundDecimal2(raw);
  }
  return formula.compute((depKey) => calculateDppa(depKey, data));
}

export function formatDppaValue(
  value: number | null | undefined,
  kind: 'decimal' | 'integer' = 'decimal',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  if (kind === 'integer') {
    return Math.round(value).toLocaleString('fr-FR', {
      maximumFractionDigits: 0,
    });
  }
  return roundDecimal2(value).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function defaultDppaRubricsForKind(kind?: string | null): DppaRubricId[] {
  if (kind === 'FRONTALIER') {
    return ['DPPA.V', 'DPPA.VI', 'DPPA.IX'];
  }
  return [...DPPA_RUBRIC_IDS];
}

export function effectiveDppaRubrics(
  rights: { rubricId: string; enabled: boolean }[],
  kind?: string | null,
): DppaRubricId[] {
  const dppaRights = rights.filter((r) =>
    (DPPA_RUBRIC_IDS as readonly string[]).includes(r.rubricId),
  );
  if (!dppaRights.length) {
    return defaultDppaRubricsForKind(kind);
  }
  return DPPA_RUBRIC_IDS.filter((id) =>
    dppaRights.some((r) => r.rubricId === id && r.enabled),
  );
}

export function dppaReportCompletionPercent(
  report: { status?: string; data?: unknown } | null | undefined,
  rights: { rubricId: string; enabled: boolean }[] = [],
  kind?: string | null,
): number {
  if (!report) return 0;
  const permitted = effectiveDppaRubrics(rights, kind);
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

export function dppaDynamicRowsForRubric(
  data: Record<string, unknown>,
  rubric: string,
): unknown[][] {
  if (!Array.isArray(data.__tables)) return [];
  const out: unknown[][] = [];
  for (const row of data.__tables) {
    if (
      row &&
      typeof row === 'object' &&
      (row as { rubric?: unknown }).rubric === rubric &&
      Array.isArray((row as { values?: unknown }).values)
    ) {
      out.push((row as { values: unknown[] }).values);
    }
  }
  return out;
}

export function dppaRecallTotalTonnes(data: Record<string, unknown>): number {
  const rows = dppaDynamicRowsForRubric(data, 'DPPA.III');
  let sum = 0;
  for (const values of rows) {
    const qty = readDppaNumber(values[1]);
    if (qty !== undefined) sum += qty;
  }
  return roundDecimal2(sum);
}
