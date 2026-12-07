import type { Kind, Status } from '@prisma/client';
import {
  isFullReportingPeriod,
  type RegionName,
} from './demo-presentation';
import type { DppaRubricId } from './dppa-canevas';
import { defaultDppaRubricsForKind } from './dppa-forms';

const COASTAL_MARITIME_HINTS = [
  'casablanca',
  'mohammedia',
  'el jadida',
  'safi',
  'essaouira',
  'agadir',
  'chtouka',
  'tiznit',
  'sidi ifni',
  'guelmim',
  'tan-tan',
  'laayoune',
  'laâyoune',
  'boujdour',
  'oued ed-dahab',
  'oued eddahab',
  'dakhla',
  'tanger',
  'mdiq',
  'm’diq',
  'tetouan',
  'tétouan',
  'fahs-anjra',
  'larache',
  'hoceïma',
  'hoceima',
  'nador',
  'driouch',
  'berkane',
  'rabat',
  'salé',
  'sale',
  'skhirat',
  'kénitra',
  'kenitra',
];

const DPPA_REGION_INCOMPLETE_RATIOS: Record<RegionName, readonly number[]> = {
  'Casablanca-Settat': [0.75, 1.0, 0.75, 0.75, 1.0, 0.75, 0.75, 1.0, 0.75, 0.5],
  'Souss-Massa': [1.0, 0.75, 0.75, 0.75, 1.0, 0.75, 0.75, 0.75, 1.0, 0.5],
  'Dakhla-Oued Ed-Dahab': [0.67, 1.0, 0.67, 0.67, 0.67, 1.0, 0.67, 0.67, 1.0, 0.33],
  'Tanger-Tétouan-Al Hoceïma': [0.75, 0.5, 0.75, 0.75, 0.75, 0.75, 0.5, 0.75, 0.75, 0.25],
  'Laâyoune-Sakia El Hamra': [0.67, 0.67, 1.0, 0.67, 0.67, 0.67, 0.67, 0.67, 0.67, 0.33],
  'Marrakech-Safi': [0.5, 0.75, 0.5, 0.75, 0.5, 0.75, 0.5, 0.75, 0.5, 0.25],
  'Rabat-Salé-Kénitra': [0.75, 0.75, 1.0, 0.5, 0.75, 0.75, 0.75, 0.75, 0.75, 0.5],
  'L’Oriental': [0.5, 0.5, 0.5, 0.75, 0.5, 0.5, 0.5, 0.75, 0.5, 0.25],
  'Guelmim-Oued Noun': [0.33, 0.67, 0.33, 0.67, 0.67, 0.33, 0.67, 0.33, 0.67, 0.33],
  'Fès-Meknès': [0.5, 0.5, 0.5, 0.5, 0.75, 0.5, 0.5, 0.5, 0.5, 0.25],
  'Béni Mellal-Khénifra': [0.33, 0.67, 0.33, 0.67, 0.33, 0.67, 0.33, 0.67, 0.33, 0.33],
  'Drâa-Tafilalet': [0.33, 0.33, 0.33, 0.67, 0.33, 0.33, 0.33, 0.67, 0.33, 0.33],
};

const MONTH_SLOT: Record<number, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  7: 6,
  9: 7,
  11: 8,
  12: 9,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isCoastalService(serviceName: string): boolean {
  const lower = serviceName.toLocaleLowerCase('fr');
  return COASTAL_MARITIME_HINTS.some((hint) => lower.includes(hint));
}

export function buildDppaDcspDemoReportData(
  serviceIndex: number,
  year: number,
  month: number,
  serviceName = '',
): Record<string, unknown> {
  const s = Math.max(0, serviceIndex);
  const yShift = Math.max(0, year - 2022);
  const season = 1 + ((month * 3 + s) % 6) * 0.07 + yShift * 0.04;
  const dec = (base: number, step: number) =>
    round2((base + ((s * 7 + month * 3 + yShift * 5) % 9) * step) * season);
  const cnt = (base: number, step: number) =>
    Math.max(1, Math.round((base + ((s * 3 + month * 2) % 7) * step) * season));

  const isTanger = /tanger/i.test(serviceName);
  const isAgadir = /agadir/i.test(serviceName);
  const isDakhla = /oued|dakhla/i.test(serviceName);
  const mult = isAgadir ? 1.35 : isDakhla ? 1.25 : isTanger ? 1.15 : 1.0;

  const conservesExp = round2(dec(118.4, 14.25) * mult);
  const congelesExp = round2(dec(245.65, 22.8) * mult);
  const fraisExp = round2(dec(86.2, 9.45) * mult);
  const huileExp = round2(dec(42.15, 6.1) * mult);
  const farineExp = round2(dec(64.8, 7.35) * mult);
  const aqFraisExp = round2(dec(18.4, 3.2) * mult);

  const conservesImp = round2(dec(34.75, 4.1) * mult);
  const congelesImp = round2(dec(76.3, 8.65) * mult);
  const aqCongImp = round2(dec(12.25, 2.15) * mult);

  const ppExpTotal = round2(conservesExp + congelesExp + fraisExp);
  const ueT = round2(ppExpTotal * 0.48);
  const afriqueT = round2(ppExpTotal * 0.24);
  const usaT = round2(ppExpTotal * 0.11);
  const chineT = round2(ppExpTotal * 0.09);
  const autresT = round2(ppExpTotal - ueT - afriqueT - usaT - chineT);

  const ppCertUe = cnt(24, 3);
  const ppCertAfrique = cnt(10, 2);
  const ppCertUsa = cnt(5, 1);
  const ppCertChine = cnt(3, 1);
  const ppCertAutres = cnt(4, 1);
  const ppCertExpTotal =
    ppCertUe + ppCertAfrique + ppCertUsa + ppCertChine + ppCertAutres;

  const pdpExpTotal = round2(huileExp + farineExp);
  const sppUeT = round2(pdpExpTotal * 0.56);
  const sppAutresT = round2(pdpExpTotal - sppUeT);
  const sppCertUe = cnt(6, 1);
  const sppCertAutres = cnt(4, 1);
  const pdpCertExpTotal = sppCertUe + sppCertAutres;

  const aqUeT = round2(aqFraisExp * 0.8);
  const aqGolfeT = round2(aqFraisExp - aqUeT);
  const aqCertUe = cnt(4, 1);
  const aqCertGolfe = 1;
  const aqCertExpTotal = aqCertUe + aqCertGolfe;

  const data: Record<string, unknown> = {
    __demo: true,
    __division: 'DPPA',
    __completed: ['DPPA.V', 'DPPA.VI', 'DPPA.IX'],
    V_pp_conserves_imp_admis: conservesImp,
    V_pp_conserves_imp_non_admis: (s + month) % 4 === 0 ? 1.45 : 0,
    V_pp_conserves_exp_controle: conservesExp,
    V_pp_conserves_exp_refoule: (s + month) % 5 === 0 ? 0.85 : 0,
    V_pp_congeles_imp_admis: congelesImp,
    V_pp_congeles_imp_non_admis: (s + month) % 6 === 0 ? 2.1 : 0,
    V_pp_congeles_exp_controle: congelesExp,
    V_pp_congeles_exp_refoule: 0,
    V_pp_frais_exp_controle: fraisExp,
    V_pp_cert_imp_admis: cnt(14, 2),
    V_pp_cert_imp_non_admis: (s + month) % 4 === 0 ? 1 : 0,
    V_pp_cert_exp_controle: ppCertExpTotal,
    V_pp_cert_exp_refoule: (s + month) % 5 === 0 ? 1 : 0,

    V_pdp_huile_exp_controle: huileExp,
    V_pdp_farine_exp_controle: farineExp,
    V_pdp_cert_exp_controle: pdpCertExpTotal,

    V_aq_congeles_imp_admis: aqCongImp,
    V_aq_frais_exp_controle: aqFraisExp,
    V_aq_cert_imp_admis: cnt(4, 1),
    V_aq_cert_exp_controle: aqCertExpTotal,

    VI_pp_t_ue: ueT,
    VI_pp_cert_ue: ppCertUe,
    VI_pp_t_afrique: afriqueT,
    VI_pp_cert_afrique: ppCertAfrique,
    VI_pp_t_usa: usaT,
    VI_pp_cert_usa: ppCertUsa,
    VI_pp_t_chine: chineT,
    VI_pp_cert_chine: ppCertChine,
    VI_pp_t_autres: autresT,
    VI_pp_cert_autres: ppCertAutres,

    VI_spp_t_ue: sppUeT,
    VI_spp_cert_ue: sppCertUe,
    VI_spp_t_autres: sppAutresT,
    VI_spp_cert_autres: sppCertAutres,

    VI_aq_t_ue: aqUeT,
    VI_aq_cert_ue: aqCertUe,
    VI_aq_t_golfe: aqGolfeT,
    VI_aq_cert_golfe: aqCertGolfe,
  };

  return data;
}

export function buildDppaProvincialDemoReportData(
  serviceIndex: number,
  year: number,
  month: number,
  completedRubrics: readonly DppaRubricId[],
  serviceName = '',
  regionName = '',
): Record<string, unknown> {
  const done = new Set<string>(completedRubrics);
  const s = Math.max(0, serviceIndex);
  const coastal = isCoastalService(serviceName);
  const yShift = Math.max(0, year - 2022);
  const season = 1 + ((month + s * 2) % 5) * 0.06 + yShift * 0.04;
  const coastScale = coastal ? 1.65 : 0.42;

  const dec = (base: number, step: number) =>
    round2(
      (base + ((s * 4 + month * 3 + yShift * 3) % 9) * step) *
        season *
        coastScale,
    );
  const cnt = (base: number, step: number) =>
    Math.max(
      1,
      Math.round(
        (base + ((s * 3 + month * 2 + yShift * 2) % 7) * step) *
          season *
          (coastal ? 1.25 : 0.65),
      ),
    );

  const data: Record<string, unknown> = {
    __demo: true,
    __division: 'DPPA',
    __completed: [...completedRubrics],
  };
  const dynamicRows: { rubric: string; values: unknown[] }[] = [];

  if (done.has('DPPA.I')) {
    if (coastal) {
      data.I_quais_poissons_insp = dec(184.5, 18.25);
      data.I_quais_poissons_sais = round2(dec(1.85, 0.35));
      data.I_quais_crustaces_insp = dec(16.4, 2.3);
      data.I_quais_mollusques_insp = dec(28.75, 3.4);
      data.I_halles_poissons_insp = dec(142.8, 15.1);
      data.I_halles_poissons_sais = round2(dec(1.4, 0.25));
      data.I_pda_poissons_insp = dec(48.6, 5.2);
    }
    data.I_mg_poissons_insp = dec(68.4, 7.15);
    data.I_mg_poissons_sais = round2(dec(0.95, 0.18));
    data.I_mg_crustaces_insp = dec(5.2, 0.85);
    data.I_cert_attest_halles_mg = cnt(coastal ? 34 : 12, 4);
    if (coastal) {
      data.I_cert_rapports_pda_vdp = cnt(14, 2);
      data.I_cert_rapports_pelagiques = cnt(22, 3);
    }
    data.I_cert_cso = cnt(coastal ? 18 : 4, 3);
  }

  if (done.has('DPPA.II')) {
    data.II_sorties_mixtes = cnt(8, 2);
    data.II_sorties_sv = cnt(16, 3);
    data.II_qte_controlee = round2(dec(14.8, 2.15));
    data.II_lieux_controles = cnt(24, 4);
    data.II_qte_saisie = round2(((s + month) % 3 === 0 ? 0.42 : 0.18) * coastScale);
    data.II_pv_saisie_destr = (s + month) % 2 === 0 ? 2 : 1;
    data.II_pv_autres = (s + month) % 3;
  }

  if (done.has('DPPA.III') && (s + month) % 5 === 0) {
    dynamicRows.push({
      rubric: 'DPPA.III',
      values: [
        'Conserves de sardines à l’huile',
        round2(1.25 + ((s + month) % 4) * 0.4),
        'T',
        'Histamine / défaut de sertissage',
        `Point de vente · ${regionName || 'Zone urbaine'}`,
        serviceName || 'SV Provincial',
        `Unité agréée ${regionName || 'Maroc'}`,
        'Retrait du lot & destruction sous PV',
      ],
    });
  }

  if (done.has('DPPA.IV.A') && coastal) {
    data.IVA_pdp_insp = dec(28.4, 4.15);
    data.IVA_pdp_sais = (s + month) % 4 === 0 ? 0.65 : 0;
    data.IVA_pdp_cso = cnt(6, 1);
    data.IVA_pdp_lp = cnt(3, 1);

    data.IVA_pp_insp = dec(116.25, 12.4);
    data.IVA_pp_sais = round2(dec(0.85, 0.15));
    data.IVA_pp_cso = cnt(18, 3);
    data.IVA_pp_lp = cnt(9, 2);
  }

  if (done.has('DPPA.IV.B') && coastal && s % 2 === 0) {
    data.IVB_cond_insp = dec(9.6, 1.45);
    data.IVB_purif_insp = dec(6.2, 0.9);
    data.IVB_fermes_insp = dec(11.4, 1.8);
    data.IVB_cso = cnt(5, 1);
    data.IVB_lp = cnt(2, 1);
  }

  const provCertUe = cnt(9, 1);
  const provCertAfrique = cnt(4, 1);
  const provCertAutres = cnt(2, 1);
  const provCertTotal = provCertUe + provCertAfrique + provCertAutres;

  if (done.has('DPPA.V') && coastal) {
    data.V_pp_conserves_exp_controle = dec(38.4, 4.5);
    data.V_pp_congeles_exp_controle = dec(54.2, 6.2);
    data.V_pp_frais_exp_controle = dec(21.6, 2.8);
    data.V_pp_cert_exp_controle = provCertTotal;
    data.V_pp_conserves_imp_admis = dec(6.5, 1.1);
    data.V_pp_cert_imp_admis = cnt(3, 1);
  }

  if (done.has('DPPA.VI') && coastal) {
    const ppExp = round2(
      Number(data.V_pp_conserves_exp_controle ?? 0) +
        Number(data.V_pp_congeles_exp_controle ?? 0) +
        Number(data.V_pp_frais_exp_controle ?? 0),
    );
    if (ppExp > 0) {
      const viUe = round2(ppExp * 0.62);
      const viAfrique = round2(ppExp * 0.25);
      const viAutres = round2(ppExp - viUe - viAfrique);
      data.VI_pp_t_ue = viUe;
      data.VI_pp_cert_ue = provCertUe;
      data.VI_pp_t_afrique = viAfrique;
      data.VI_pp_cert_afrique = provCertAfrique;
      data.VI_pp_t_autres = viAutres;
      data.VI_pp_cert_autres = provCertAutres;
    }
  }

  if (done.has('DPPA.VII')) {
    if (coastal) {
      data.VII_bateaux_cotiers = cnt(18, 3);
      data.VII_bateaux_hauturiers = s % 2 === 0 ? cnt(5, 1) : 0;
      data.VII_quai = cnt(6, 1);
      data.VII_halles_pda = cnt(4, 1);
      data.VII_etab_pp = cnt(9, 2);
      data.VII_fabriques_glace = cnt(4, 1);
    }
    data.VII_marches_gros = cnt(2, 1);
  }

  if (done.has('DPPA.VIII')) {
    data.VIII_pp_microbio = cnt(coastal ? 12 : 4, 2);
    data.VIII_pp_chimie = cnt(coastal ? 6 : 2, 1);
    data.VIII_pp_nc = (s + month) % 4 === 0 ? 1 : 0;
    if (Number(data.VIII_pp_nc) > 0) {
      data.VIII_pp_nature = 'Teneur en bisulfites / ABVT non conforme';
    }
    if (coastal) {
      data.VIII_bivalves_microbio = cnt(4, 1);
      data.VIII_bivalves_chimie = cnt(2, 1);
      data.VIII_bivalves_nc = 0;
    }
  }

  if (done.has('DPPA.X')) {
    if (coastal) {
      data.X_pv_halles = (s + month) % 3 === 0 ? 2 : 1;
      data.X_pv_etab = (s + month) % 2;
    }
    data.X_pv_points_vente = (s + month) % 2 === 0 ? 2 : 1;
    data.X_pv_bisulfites = coastal && (s + month) % 4 === 0 ? 1 : 0;
  }

  if (dynamicRows.length) {
    data.__tables = dynamicRows;
  }
  return data;
}

export type PlannedDppaDemoReport = {
  status: Status;
  completedRubrics: DppaRubricId[];
  data: Record<string, unknown>;
  reason: string | null;
};

export function planDppaDemoReport(input: {
  serviceName: string;
  serviceIndex: number;
  serviceIndexInRegion: number;
  regionServiceCount: number;
  serviceKind: Kind;
  regionName: string;
  year: number;
  month: number;
  currentYear: number;
  currentMonth: number;
  permittedRubrics?: readonly DppaRubricId[];
}): PlannedDppaDemoReport | null {
  const {
    serviceName,
    serviceIndex,
    serviceIndexInRegion,
    regionServiceCount,
    serviceKind,
    regionName,
    year,
    month,
    currentYear,
    currentMonth,
  } = input;

  // Mois de décembre 2026 volontairement vidé (0 rapport) pour les tests terrain
  if (year === 2026 && month === 12) {
    return null;
  }

  const isDcsp = serviceKind === 'FRONTALIER' || /\bdcsp\b/i.test(serviceName);
  const fullRubrics = [
    ...(input.permittedRubrics && input.permittedRubrics.length
      ? input.permittedRubrics
      : defaultDppaRubricsForKind(serviceKind)),
  ];

  const makePayload = (
    status: Status,
    completedCount: number,
  ): PlannedDppaDemoReport => {
    const effectiveCount =
      status === 'VALIDE' || status === 'SOUMIS'
        ? fullRubrics.length
        : Math.max(1, Math.min(fullRubrics.length, completedCount));
    const completedRubrics = fullRubrics.slice(0, effectiveCount);
    const data = isDcsp
      ? buildDppaDcspDemoReportData(serviceIndex, year, month, serviceName)
      : buildDppaProvincialDemoReportData(
          serviceIndex,
          year,
          month,
          completedRubrics,
          serviceName,
          regionName,
        );
    return {
      status,
      completedRubrics,
      data,
      reason:
        status === 'REVOQUE'
          ? 'Vérifier les tonnages décimaux déclarés en section I et IV avant re-transmission.'
          : null,
    };
  };

  if (isFullReportingPeriod(year, month, currentYear)) {
    return makePayload('VALIDE', fullRubrics.length);
  }

  const slot = MONTH_SLOT[month] ?? 0;
  const regionRatios =
    DPPA_REGION_INCOMPLETE_RATIOS[regionName as RegionName];
  const targetRatio = regionRatios
    ? regionRatios[slot % regionRatios.length]
    : 0.67;
  const count = Math.max(1, regionServiceCount);
  const recordedTarget = Math.max(
    1,
    Math.min(count, Math.round(count * targetRatio)),
  );

  if (serviceIndexInRegion >= recordedTarget) {
    return null;
  }

  const isCurrent = year === currentYear && month === currentMonth;
  if (isDcsp) {
    return makePayload('VALIDE', fullRubrics.length);
  }

  if (isCurrent) {
    const profiles: { status: Status; rubrics: number }[] = [
      { status: 'VALIDE', rubrics: 11 },
      { status: 'SOUMIS', rubrics: 11 },
      { status: 'CORRIGE', rubrics: 10 },
      { status: 'BROUILLON', rubrics: 8 },
      { status: 'REVOQUE', rubrics: 7 },
      { status: 'BROUILLON', rubrics: 5 },
      { status: 'VALIDE', rubrics: 11 },
    ];
    const p = profiles[(serviceIndex + serviceIndexInRegion + 2) % profiles.length];
    return makePayload(p.status, p.rubrics);
  }

  const pastProfiles: { status: Status; rubrics: number }[] = [
    { status: 'VALIDE', rubrics: 11 },
    { status: 'VALIDE', rubrics: 11 },
    { status: 'SOUMIS', rubrics: 11 },
    { status: 'CORRIGE', rubrics: 9 },
    { status: 'VALIDE', rubrics: 11 },
    { status: 'REVOQUE', rubrics: 8 },
  ];
  const p = pastProfiles[(serviceIndex + month + 1) % pastProfiles.length];
  return makePayload(p.status, p.rubrics);
}
