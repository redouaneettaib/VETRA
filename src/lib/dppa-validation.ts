import {
  calculateDppa,
  dppaCalculated,
  dppaFields,
  DPPA_III_DYNAMIC_FIELDS,
  formatDppaValue,
  readDppaNumber,
} from './dppa-forms';

function roundDecimal2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type DppaBusinessRuleId =
  | 'IVA_PDP_INSP_CERT'
  | 'IVA_PP_INSP_CERT'
  | 'IVB_INSP_CERT'
  | 'V_VI_PP_TONNES'
  | 'V_VI_PP_CERT'
  | 'V_VI_PDP_TONNES'
  | 'V_VI_PDP_CERT'
  | 'V_VI_AQ_TONNES'
  | 'V_VI_AQ_CERT';

export type DppaRuleTone =
  | 'olive'
  | 'peach'
  | 'slate'
  | 'purple'
  | 'green'
  | 'orange';

export type DppaBusinessRuleViolation = {
  id: DppaBusinessRuleId;
  rubric: 'DPPA.IV.A' | 'DPPA.IV.B' | 'DPPA.VI';
  relatedRubric?: 'DPPA.V';
  tone: DppaRuleTone;
  title: string;
  message: string;
  fieldKeys: string[];
  totalKeys: string[];
};

export type DppaVtoVICorrelationItem = {
  id: 'pp' | 'pdp' | 'aq';
  tone: 'purple' | 'green' | 'orange';
  colorLabel: string;
  label: string;
  vTonnes: number;
  viTonnes: number;
  tonnesMatch: boolean;
  vCert: number;
  viCert: number;
  certMatch: boolean;
  vTotalKeys: string[];
  vCertKeys: string[];
  viTotalKey: string;
  viCertKey: string;
};

export function getDppaVtoVICorrelationSummary(
  data: Record<string, unknown>,
): DppaVtoVICorrelationItem[] {
  const vPpT = roundDecimal2(calculateDppa('V_pp_total_exp_controle', data) ?? 0);
  const viPpT = roundDecimal2(calculateDppa('VI_pp_t_total', data) ?? 0);
  const vPpCert = Math.round(calculateDppa('V_pp_cert_exp_controle', data) ?? 0);
  const viPpCert = Math.round(calculateDppa('VI_pp_cert_total', data) ?? 0);

  const vPdpT = roundDecimal2(calculateDppa('V_pdp_total_exp_controle', data) ?? 0);
  const viSppT = roundDecimal2(calculateDppa('VI_spp_t_total', data) ?? 0);
  const vPdpCert = Math.round(calculateDppa('V_pdp_cert_exp_controle', data) ?? 0);
  const viSppCert = Math.round(calculateDppa('VI_spp_cert_total', data) ?? 0);

  const vAqT = roundDecimal2(
    (calculateDppa('V_aq_total_exp_controle', data) ?? 0) +
      (calculateDppa('V_na_total_exp_controle', data) ?? 0),
  );
  const viAqT = roundDecimal2(calculateDppa('VI_aq_t_total', data) ?? 0);
  const vAqCert = Math.round(calculateDppa('V_aq_all_cert_exp_controle', data) ?? 0);
  const viAqCert = Math.round(calculateDppa('VI_aq_cert_total', data) ?? 0);

  return [
    {
      id: 'pp',
      tone: 'purple',
      colorLabel: 'Mauve',
      label: 'Produits de la pêche (PP)',
      vTonnes: vPpT,
      viTonnes: viPpT,
      tonnesMatch: Math.abs(vPpT - viPpT) < 0.005,
      vCert: vPpCert,
      viCert: viPpCert,
      certMatch: vPpCert === viPpCert,
      vTotalKeys: ['V_pp_total_exp_controle'],
      vCertKeys: ['V_pp_cert_exp_controle'],
      viTotalKey: 'VI_pp_t_total',
      viCertKey: 'VI_pp_cert_total',
    },
    {
      id: 'pdp',
      tone: 'green',
      colorLabel: 'Vert',
      label: 'Produits dérivés / Sous-produits de la pêche (PDP)',
      vTonnes: vPdpT,
      viTonnes: viSppT,
      tonnesMatch: Math.abs(vPdpT - viSppT) < 0.005,
      vCert: vPdpCert,
      viCert: viSppCert,
      certMatch: vPdpCert === viSppCert,
      vTotalKeys: ['V_pdp_total_exp_controle'],
      vCertKeys: ['V_pdp_cert_exp_controle'],
      viTotalKey: 'VI_spp_t_total',
      viCertKey: 'VI_spp_cert_total',
    },
    {
      id: 'aq',
      tone: 'orange',
      colorLabel: 'Orange',
      label: 'Produits de l’aquaculture (Aquaculture + Naissains/Escargots)',
      vTonnes: vAqT,
      viTonnes: viAqT,
      tonnesMatch: Math.abs(vAqT - viAqT) < 0.005,
      vCert: vAqCert,
      viCert: viAqCert,
      certMatch: vAqCert === viAqCert,
      vTotalKeys: ['V_aq_total_exp_controle', 'V_na_total_exp_controle'],
      vCertKeys: ['V_aq_cert_exp_controle', 'V_na_cert_exp_controle'],
      viTotalKey: 'VI_aq_t_total',
      viCertKey: 'VI_aq_cert_total',
    },
  ];
}

/**
 * Évalue les règles de gestion métier DPPA :
 * 1. Section IV (PDP — Farine et huile de poisson) : Total Inspectés > 0 ⇔ Total Certificats (CSO / Laissez-Passer) > 0
 * 2. Section IV (Établissements PP) : Total Inspectés > 0 ⇔ Total Certificats (CSO / Laissez-Passer) > 0
 * 3. Section IV bis (Mollusques bivalves & Aquaculture) : Total Inspectés > 0 (au moins un des 3 lieux) ⇔ Total Certificats > 0
 * 4. Corrélation Section V (Exportations · Contrôlé) ↔ Section VI (TOTAL par destination) :
 *    - Mauve (Produits de la pêche) : Tonnages et Certificats sanitaires
 *    - Vert (Produits dérivés / Sous-produits de la pêche) : Tonnages et Certificats sanitaires
 *    - Orange (Produits de l'aquaculture + Naissains/Escargots) : Tonnages et Certificats sanitaires
 */
export function evaluateDppaBusinessRules(
  data: Record<string, unknown>,
  options?: {
    expected?: readonly string[];
    checkCrossVtoVI?: boolean;
  },
): DppaBusinessRuleViolation[] {
  const expected = options?.expected;
  const checkCrossVtoVI = options?.checkCrossVtoVI ?? true;
  const violations: DppaBusinessRuleViolation[] = [];

  // Règle 1 : Section IV (Établissements PDP & Établissements PP)
  if (!expected || expected.includes('DPPA.IV.A')) {
    const pdpInsp = calculateDppa('IVA_pdp_total_insp', data) ?? 0;
    const pdpCert = calculateDppa('IVA_pdp_total_cert', data) ?? 0;
    if (pdpInsp > 0 && pdpCert <= 0) {
      violations.push({
        id: 'IVA_PDP_INSP_CERT',
        rubric: 'DPPA.IV.A',
        tone: 'olive',
        title: 'Établissements PDP — Certificats obligatoires',
        message:
          'Section IV (Établissements PDP — Farine et huile de poisson) : la quantité « Inspectés » est supérieure à 0 — vous devez obligatoirement renseigner le nombre de certificats (Certificat Sanitaire d’Origine et/ou Laissez-Passer, Total Certificats > 0).',
        fieldKeys: ['IVA_pdp_cso', 'IVA_pdp_lp'],
        totalKeys: ['IVA_pdp_total_insp', 'IVA_pdp_total_cert'],
      });
    } else if (pdpCert > 0 && pdpInsp <= 0) {
      violations.push({
        id: 'IVA_PDP_INSP_CERT',
        rubric: 'DPPA.IV.A',
        tone: 'olive',
        title: 'Établissements PDP — Quantité « Inspectés » obligatoire',
        message:
          'Section IV (Établissements PDP — Farine et huile de poisson) : le nombre de certificats est renseigné — vous devez revenir renseigner la colonne « Inspectés » (Total > 0).',
        fieldKeys: ['IVA_pdp_insp'],
        totalKeys: ['IVA_pdp_total_insp', 'IVA_pdp_total_cert'],
      });
    }

    const ppInsp = calculateDppa('IVA_pp_total_insp', data) ?? 0;
    const ppCert = calculateDppa('IVA_pp_total_cert', data) ?? 0;
    if (ppInsp > 0 && ppCert <= 0) {
      violations.push({
        id: 'IVA_PP_INSP_CERT',
        rubric: 'DPPA.IV.A',
        tone: 'peach',
        title: 'Établissements PP — Certificats obligatoires',
        message:
          'Section IV (Établissements PP) : la quantité « Inspectés » est supérieure à 0 — vous devez obligatoirement renseigner le nombre de certificats (CS d’Origine et/ou Laissez-Passer des PP, Total Certificats > 0).',
        fieldKeys: ['IVA_pp_cso', 'IVA_pp_lp'],
        totalKeys: ['IVA_pp_total_insp', 'IVA_pp_total_cert'],
      });
    } else if (ppCert > 0 && ppInsp <= 0) {
      violations.push({
        id: 'IVA_PP_INSP_CERT',
        rubric: 'DPPA.IV.A',
        tone: 'peach',
        title: 'Établissements PP — Quantité « Inspectés » obligatoire',
        message:
          'Section IV (Établissements PP) : le nombre de certificats est renseigné — vous devez revenir renseigner la colonne « Inspectés » (Total > 0).',
        fieldKeys: ['IVA_pp_insp'],
        totalKeys: ['IVA_pp_total_insp', 'IVA_pp_total_cert'],
      });
    }
  }

  // Règle 2 : Section IV bis (Mollusques bivalves vivants et poissons vivants)
  if (!expected || expected.includes('DPPA.IV.B')) {
    const ivbInsp = calculateDppa('IVB_total_insp', data) ?? 0;
    const ivbCert = calculateDppa('IVB_total_cert', data) ?? 0;
    if (ivbInsp > 0 && ivbCert <= 0) {
      violations.push({
        id: 'IVB_INSP_CERT',
        rubric: 'DPPA.IV.B',
        tone: 'slate',
        title: 'Mollusques & Aquaculture — Certificats obligatoires',
        message:
          'Section IV bis (Lieux de provenance des mollusques) : le Total « Inspectés » est supérieur à 0 — vous devez obligatoirement renseigner le nombre de certificats (Certificat Sanitaire d’Origine et/ou Laissez-Passer, Total Certificats > 0).',
        fieldKeys: ['IVB_cso', 'IVB_lp'],
        totalKeys: ['IVB_total_insp', 'IVB_total_cert'],
      });
    } else if (ivbCert > 0 && ivbInsp <= 0) {
      violations.push({
        id: 'IVB_INSP_CERT',
        rubric: 'DPPA.IV.B',
        tone: 'slate',
        title: 'Mollusques & Aquaculture — Quantité « Inspectés » obligatoire',
        message:
          'Section IV bis (Lieux de provenance des mollusques) : le nombre de certificats est renseigné — vous devez revenir renseigner la colonne « Inspectés » sur au moins l’un des 3 lieux (Centres de conditionnement, Centres de purification ou Fermes aquacoles).',
        fieldKeys: ['IVB_cond_insp', 'IVB_purif_insp', 'IVB_fermes_insp'],
        totalKeys: ['IVB_total_insp', 'IVB_total_cert'],
      });
    }
  }

  // Règle 3 : Corrélation Section V (Exportations · Contrôlé) ↔ Section VI (TOTAL par destination)
  if (
    checkCrossVtoVI &&
    (!expected || (expected.includes('DPPA.V') && expected.includes('DPPA.VI')))
  ) {
    const items = getDppaVtoVICorrelationSummary(data);
    for (const item of items) {
      if (!item.tonnesMatch) {
        const ruleId: DppaBusinessRuleId =
          item.id === 'pp'
            ? 'V_VI_PP_TONNES'
            : item.id === 'pdp'
              ? 'V_VI_PDP_TONNES'
              : 'V_VI_AQ_TONNES';
        violations.push({
          id: ruleId,
          rubric: 'DPPA.VI',
          relatedRubric: 'DPPA.V',
          tone: item.tone,
          title: `Corrélation ${item.colorLabel} — ${item.label} (Tonnes)`,
          message: `Corrélation ${item.colorLabel} (${item.label} — Tonnes) : la valeur « Exportations · Contrôlé » de la section V (${formatDppaValue(item.vTonnes, 'decimal')} T) doit correspondre au « TOTAL » de la section VI (${formatDppaValue(item.viTonnes, 'decimal')} T).`,
          fieldKeys: [],
          totalKeys: [...item.vTotalKeys, item.viTotalKey],
        });
      }
      if (!item.certMatch) {
        const ruleId: DppaBusinessRuleId =
          item.id === 'pp'
            ? 'V_VI_PP_CERT'
            : item.id === 'pdp'
              ? 'V_VI_PDP_CERT'
              : 'V_VI_AQ_CERT';
        violations.push({
          id: ruleId,
          rubric: 'DPPA.VI',
          relatedRubric: 'DPPA.V',
          tone: item.tone,
          title: `Corrélation ${item.colorLabel} — ${item.label} (Certificats)`,
          message: `Corrélation ${item.colorLabel} (${item.label} — Certificats sanitaires) : la valeur « Exportations · Contrôlé » de la section V (${formatDppaValue(item.vCert, 'integer')}) doit correspondre au « TOTAL » de la section VI (${formatDppaValue(item.viCert, 'integer')}).`,
          fieldKeys: [...item.vCertKeys],
          totalKeys: [...item.vCertKeys, item.viCertKey],
        });
      }
    }
  }

  return violations;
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

  // Règles de gestion métier DPPA (IV.A, IV.B, et corrélation V ↔ VI dès que VI est complétée)
  const violations = evaluateDppaBusinessRules(next, {
    expected,
    checkCrossVtoVI: completed.includes('DPPA.VI'),
  });
  if (violations.length > 0) {
    return {
      ok: false,
      error: violations[0].message,
      status: 400,
    };
  }

  return { ok: true, next };
}

