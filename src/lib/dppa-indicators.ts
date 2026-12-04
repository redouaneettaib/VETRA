import {
  calculateDppa,
  dppaDynamicRowsForRubric,
  DPPA_I_SPECIES,
  DPPA_VI_DESTINATIONS,
  DPPA_VII_ROWS,
  readDppaNumber,
} from './dppa-forms';

export interface DppaIndicatorItem {
  section: string;
  label: string;
  value: number;
  kind: 'decimal' | 'integer';
  unit?: string;
  isTotal?: boolean;
}

export interface DppaDestinationRow {
  id: string;
  label: string;
  ppTonnes: number;
  ppCerts: number;
  sppTonnes: number;
  sppCerts: number;
  aqTonnes: number;
  aqCerts: number;
  totalTonnes: number;
  totalCerts: number;
}

export interface DppaEstablishmentInspectionRow {
  key: string;
  label: string;
  inspectionsPartielles: number;
}

export interface DppaSynthesis {
  indicators: DppaIndicatorItem[];
  destinations: DppaDestinationRow[];
  establishments: DppaEstablishmentInspectionRow[];
  recallsCount: number;
  recallsTotalQty: number;
  totals: {
    localInspecteT: number;
    localSaisiesT: number;
    restaurationSorties: number;
    restaurationQteT: number;
    restaurationSaisiesT: number;
    restaurationPv: number;
    etabPpInspecteT: number;
    etabPdpInspecteT: number;
    aquacultureInspecteT: number;
    importAdmisT: number;
    importNonAdmisT: number;
    exportControleT: number;
    exportRefouleT: number;
    exportDestinationsT: number;
    exportDestinationsCse: number;
    inspectionsPartiellesTotal: number;
    prelevementsTotal: number;
    nonConformitesTotal: number;
    certificatsTotal: number;
    certificatsCso: number;
    certificatsLp: number;
    certificatsCse: number;
    certificatsCsi: number;
    pvTotal: number;
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function val(data: Record<string, unknown>, key: string): number {
  const calc = calculateDppa(key, data);
  return calc ?? 0;
}

export function buildDppaSynthesis(
  data: Record<string, unknown>,
): DppaSynthesis {
  const localInspecteT = round2(val(data, 'I_total_inspecte'));
  const localSaisiesT = round2(val(data, 'I_total_saisie'));
  const localCerts = Math.round(val(data, 'I_cert_total'));

  const restaurationSorties = Math.round(
    val(data, 'II_sorties_mixtes') + val(data, 'II_sorties_sv'),
  );
  const restaurationQteT = round2(val(data, 'II_qte_controlee'));
  const restaurationSaisiesT = round2(val(data, 'II_qte_saisie'));
  const restaurationPv = Math.round(
    val(data, 'II_pv_saisie_destr') + val(data, 'II_pv_autres'),
  );

  const recallRows = dppaDynamicRowsForRubric(data, 'DPPA.III');
  const recallsCount = recallRows.filter((row) =>
    row.some((v) => String(v ?? '').trim() !== ''),
  ).length;
  const recallsTotalQty = round2(
    recallRows.reduce((sum, row) => sum + (readDppaNumber(row[1]) ?? 0), 0),
  );

  const etabPpInspecteT = round2(val(data, 'IVA_pp_insp'));
  const etabPdpInspecteT = round2(val(data, 'IVA_pdp_insp'));
  const aquacultureInspecteT = round2(val(data, 'IVB_total_insp'));

  const importAdmisT = round2(
    val(data, 'V_pp_total_imp_admis') +
      val(data, 'V_pdp_total_imp_admis') +
      val(data, 'V_aq_total_imp_admis') +
      val(data, 'V_na_total_imp_admis'),
  );
  const importNonAdmisT = round2(
    val(data, 'V_pp_total_imp_non_admis') +
      val(data, 'V_pdp_total_imp_non_admis') +
      val(data, 'V_aq_total_imp_non_admis') +
      val(data, 'V_na_total_imp_non_admis'),
  );
  const exportControleT = round2(
    val(data, 'V_pp_total_exp_controle') +
      val(data, 'V_pdp_total_exp_controle') +
      val(data, 'V_aq_total_exp_controle') +
      val(data, 'V_na_total_exp_controle'),
  );
  const exportRefouleT = round2(
    val(data, 'V_pp_total_exp_refoule') +
      val(data, 'V_pdp_total_exp_refoule') +
      val(data, 'V_aq_total_exp_refoule') +
      val(data, 'V_na_total_exp_refoule'),
  );

  const destinations: DppaDestinationRow[] = DPPA_VI_DESTINATIONS.map((dest) => {
    const ppTonnes = round2(val(data, `VI_pp_t_${dest.id}`));
    const ppCerts = Math.round(val(data, `VI_pp_cert_${dest.id}`));
    const sppTonnes = round2(val(data, `VI_spp_t_${dest.id}`));
    const sppCerts = Math.round(val(data, `VI_spp_cert_${dest.id}`));
    const aqTonnes = round2(val(data, `VI_aq_t_${dest.id}`));
    const aqCerts = Math.round(val(data, `VI_aq_cert_${dest.id}`));
    return {
      id: dest.id,
      label: dest.label,
      ppTonnes,
      ppCerts,
      sppTonnes,
      sppCerts,
      aqTonnes,
      aqCerts,
      totalTonnes: round2(ppTonnes + sppTonnes + aqTonnes),
      totalCerts: Math.round(ppCerts + sppCerts + aqCerts),
    };
  });

  const exportDestinationsT = round2(val(data, 'VI_total_t_exporte'));
  const exportDestinationsCse = Math.round(val(data, 'VI_total_cse'));

  const establishments: DppaEstablishmentInspectionRow[] = DPPA_VII_ROWS.map(
    (row) => ({
      key: row.key,
      label: row.label,
      inspectionsPartielles: Math.round(val(data, row.key)),
    }),
  );
  const inspectionsPartiellesTotal = Math.round(val(data, 'VII_total'));

  const microbio = Math.round(val(data, 'VIII_tot_microbio'));
  const chimie = Math.round(val(data, 'VIII_tot_chimie'));
  const prelevementsTotal = microbio + chimie;
  const nonConformitesTotal = Math.round(val(data, 'VIII_tot_nc'));

  const certificatsCso = Math.round(val(data, 'IX_total_cso'));
  const certificatsLp = Math.round(val(data, 'IX_total_lp'));
  const certificatsCse = Math.round(val(data, 'IX_total_cse'));
  const certificatsCsi = Math.round(val(data, 'IX_total_csi'));
  const certificatsTotal = Math.round(val(data, 'IX_total_general'));
  const pvTotal = Math.round(val(data, 'X_total_pv'));

  const indicators: DppaIndicatorItem[] = [
    {
      section: 'I · Débarquements, halles & MG',
      label: 'Quantité totale inspectée (quais, halles, PDA/VDP, MG)',
      value: localInspecteT,
      kind: 'decimal',
      unit: 'T',
      isTotal: true,
    },
    ...DPPA_I_SPECIES.map((sp) => ({
      section: 'I · Débarquements, halles & MG',
      label: `${sp.label} — Quantités inspectées`,
      value: round2(val(data, `I_tot_${sp.id}_insp`)),
      kind: 'decimal' as const,
      unit: 'T',
    })),
    {
      section: 'I · Débarquements, halles & MG',
      label: 'Quantité totale saisie (quais, halles, PDA/VDP, MG)',
      value: localSaisiesT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'I · Débarquements, halles & MG',
      label: 'Total certificats / rapports / attestations (Halles, PDA, MG)',
      value: localCerts,
      kind: 'integer',
    },
    {
      section: 'II · Restauration & Points de vente',
      label: 'Sorties totales (commissions mixtes + Services Vétérinaires)',
      value: restaurationSorties,
      kind: 'integer',
      isTotal: true,
    },
    {
      section: 'II · Restauration & Points de vente',
      label: 'Lieux contrôlés',
      value: Math.round(val(data, 'II_lieux_controles')),
      kind: 'integer',
    },
    {
      section: 'II · Restauration & Points de vente',
      label: 'Quantités contrôlées (T)',
      value: restaurationQteT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'II · Restauration & Points de vente',
      label: 'Quantités saisies (T)',
      value: restaurationSaisiesT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'III · Rappel & Retrait',
      label: 'Opérations de rappel / retrait déclarées',
      value: recallsCount,
      kind: 'integer',
    },
    {
      section: 'III · Rappel & Retrait',
      label: 'Quantité totale rappelée ou retirée',
      value: recallsTotalQty,
      kind: 'decimal',
    },
    {
      section: 'IV · Établissements PP & PDP',
      label: 'PP inspectés dans les établissements de traitement (T)',
      value: etabPpInspecteT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'IV · Établissements PP & PDP',
      label: 'Farine & huile de poisson (PDP) inspectées (T)',
      value: etabPdpInspecteT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'IV bis · Mollusques & Aquaculture',
      label: 'Mollusques bivalves & poissons vivants inspectés (T)',
      value: aquacultureInspecteT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'V · Import / Export',
      label: 'Importations admises — Tous produits PP/PDP/Aquaculture (T)',
      value: importAdmisT,
      kind: 'decimal',
      unit: 'T',
      isTotal: true,
    },
    {
      section: 'V · Import / Export',
      label: 'Importations non admises (T)',
      value: importNonAdmisT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'V · Import / Export',
      label: 'Exportations contrôlées — Tous produits (T)',
      value: exportControleT,
      kind: 'decimal',
      unit: 'T',
      isTotal: true,
    },
    {
      section: 'V · Import / Export',
      label: 'Exportations refoulées (T)',
      value: exportRefouleT,
      kind: 'decimal',
      unit: 'T',
    },
    {
      section: 'VI · Destinations Export',
      label: 'Total exporté selon destinations (T)',
      value: exportDestinationsT,
      kind: 'decimal',
      unit: 'T',
      isTotal: true,
    },
    {
      section: 'VI · Destinations Export',
      label: 'Total CSE émis par destination',
      value: exportDestinationsCse,
      kind: 'integer',
    },
    {
      section: 'VII · Suivi des établissements',
      label: 'Inspections partielles (bateaux, quais, halles, établissements)',
      value: inspectionsPartiellesTotal,
      kind: 'integer',
      isTotal: true,
    },
    {
      section: 'VIII · Contrôle officiel',
      label: 'Prélèvements totaux (Microbiologie + Chimie)',
      value: prelevementsTotal,
      kind: 'integer',
    },
    {
      section: 'VIII · Contrôle officiel',
      label: 'Non-conformités détectées (N-C)',
      value: nonConformitesTotal,
      kind: 'integer',
    },
    {
      section: 'IX · Certification (auto)',
      label: 'Total certificats sanitaires (CSO + LP + CSE + CSI + Refus)',
      value: certificatsTotal,
      kind: 'integer',
      isTotal: true,
    },
    {
      section: 'X · Procès-verbaux',
      label: 'Total des PV dressés lors des saisies ou destructions',
      value: pvTotal,
      kind: 'integer',
      isTotal: true,
    },
  ];

  return {
    indicators,
    destinations,
    establishments,
    recallsCount,
    recallsTotalQty,
    totals: {
      localInspecteT,
      localSaisiesT,
      restaurationSorties,
      restaurationQteT,
      restaurationSaisiesT,
      restaurationPv,
      etabPpInspecteT,
      etabPdpInspecteT,
      aquacultureInspecteT,
      importAdmisT,
      importNonAdmisT,
      exportControleT,
      exportRefouleT,
      exportDestinationsT,
      exportDestinationsCse,
      inspectionsPartiellesTotal,
      prelevementsTotal,
      nonConformitesTotal,
      certificatsTotal,
      certificatsCso,
      certificatsLp,
      certificatsCse,
      certificatsCsi,
      pvTotal,
    },
  };
}
