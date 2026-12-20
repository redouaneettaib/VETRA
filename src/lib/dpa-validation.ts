import { labelAt, readNumber } from './forms';

export type DpaBusinessRuleId =
  | 'IA1_TONNAGE_GT_EFFECTIF'
  | 'IA1_VIANDES_GT_ABATS'
  | 'IA1_SAISIES_VIANDES_GT_ABATS'
  | 'IA1_VIANDES_GTE_SAISIES'
  | 'IA1_ABATS_GTE_SAISIES'
  | 'IA3_VIF_GTE_INSPECTEE'
  | 'IA3_SAISIE_LTE_INSPECTEE'
  | 'IA4_VIF_GTE_INSPECTEE'
  | 'IA4_SAISIE_LTE_INSPECTEE'
  | 'IA5_CONTROLEE_GTE_SAISIE'
  | 'IB1_CONTROLEE_GTE_SAISIE'
  | 'IC2_COMMERCIAL_REQUIRES_IC1'
  | 'IC2_SOCIAL_REQUIRES_IC1'
  | 'IIC_ORIGINE_GTE_DISTRIBUEE'
  | 'IIC_DISTRIBUEE_GTE_RESTANT'
  | 'IV_CONTROLEE_GTE_NON_ADMISE'
  | 'IV_REFOULEMENT_LTE_ADMISSION'
  | 'V_CONTROLEE_GTE_NON_ADMISE'
  | 'V_REFOULES_LTE_TRAITES';

export type DpaBusinessRuleViolation = {
  id: DpaBusinessRuleId;
  rubric: string;
  relatedRubric?: string;
  message: string;
  fieldKeys: string[];
  dynamicRowIndex?: number;
  dynamicFieldIndices?: number[];
};

const IA1_SPECIES_COLS = ['B', 'C', 'D', 'E', 'F', 'G'] as const;
const IA3_ROWS = [24, 25, 26, 27, 28, 29] as const;
const IA4_ROWS = [34] as const;
const IA5_ROWS = [38, 39, 40, 41, 42, 43, 44, 45] as const;
const IB1_ROWS = [68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78] as const;

export const IC1_SOCIAL_ROWS = [
  94, 95, 96, 97, 98, 99, 100, 101, 102, 104, 105, 106, 107,
] as const;
export const IC1_COMMERCIAL_ROW = 109;
export const IC2_COLS = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const IC2_COMMERCIAL_ROW = 114;
export const IC2_SOCIAL_ROW = 115;

const IV_PRODUCT_ROWS = [
  182, 183, 184, 185, 186, 188, 190, 192, 193, 194, 195, 196, 197, 199, 200,
  201, 203, 205, 206, 208, 209, 210, 212, 213, 215, 216,
] as const;

const V_PRODUCT_ROWS = [
  230, 231, 232, 233, 234, 236, 238, 240, 241, 242, 243, 244, 245, 247, 248,
  249, 251, 253, 254, 256, 257, 258, 260, 261, 263, 264,
] as const;

function numAt(data: Record<string, unknown>, address: string): number {
  return readNumber(data[address]) ?? 0;
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
}

/**
 * Détermine si les lignes Commercial (114) et Social (115) de la rubrique I.C.2
 * peuvent être renseignées en fonction des valeurs saisies dans I.C.1.
 */
export function getRcC2Availability(data: Record<string, unknown>): {
  commercialAllowed: boolean;
  socialAllowed: boolean;
} {
  const commercialAllowed =
    numAt(data, `B${IC1_COMMERCIAL_ROW}`) +
      numAt(data, `C${IC1_COMMERCIAL_ROW}`) +
      numAt(data, `D${IC1_COMMERCIAL_ROW}`) >
    0;

  let socialTotal = 0;
  for (const r of IC1_SOCIAL_ROWS) {
    socialTotal +=
      numAt(data, `B${r}`) + numAt(data, `C${r}`) + numAt(data, `D${r}`);
  }
  const socialAllowed = socialTotal > 0;

  return { commercialAllowed, socialAllowed };
}

/**
 * Évalue l'ensemble des règles de gestion métier DPA.
 * Sans impact sur les cellules vides ou à 0 (aucun faux positif sur une rubrique non encore saisie).
 */
export function evaluateDpaBusinessRules(
  data: Record<string, unknown>,
  options?: {
    expected?: readonly string[];
    rubrics?: readonly string[];
  },
): DpaBusinessRuleViolation[] {
  const violations: DpaBusinessRuleViolation[] = [];
  const shouldCheck = (rubricId: string) => {
    if (options?.rubrics && !options.rubrics.includes(rubricId)) return false;
    if (options?.expected && !options.expected.includes(rubricId)) return false;
    return true;
  };

  // 1. I.A.1 — Contrôle des viandes rouges
  if (shouldCheck('I.A.1')) {
    for (const col of IA1_SPECIES_COLS) {
      const species = labelAt(`${col}8`) || col;
      const effectif = numAt(data, `${col}9`);
      const viandes = numAt(data, `${col}10`);
      const abats = numAt(data, `${col}11`);
      const saisiesViandes = numAt(data, `${col}12`);
      const saisiesAbats = numAt(data, `${col}13`);

      if ((effectif > 0 || viandes > 0) && viandes <= effectif) {
        violations.push({
          id: 'IA1_TONNAGE_GT_EFFECTIF',
          rubric: 'I.A.1',
          message: `I.A.1 (${species}) : le tonnage des viandes contrôlées (${fmt(viandes)} kg) doit être strictement supérieur à l’effectif abattu (${fmt(effectif)} têtes).`,
          fieldKeys: [`${col}9`, `${col}10`],
        });
      }

      if ((viandes > 0 || abats > 0) && viandes <= abats) {
        violations.push({
          id: 'IA1_VIANDES_GT_ABATS',
          rubric: 'I.A.1',
          message: `I.A.1 (${species}) : le tonnage des viandes contrôlées (${fmt(viandes)} kg) doit être strictement supérieur au tonnage des abats contrôlés (${fmt(abats)} kg).`,
          fieldKeys: [`${col}10`, `${col}11`],
        });
      }

      if (saisiesAbats > 0 && saisiesViandes <= saisiesAbats) {
        violations.push({
          id: 'IA1_SAISIES_VIANDES_GT_ABATS',
          rubric: 'I.A.1',
          message: `I.A.1 (${species}) : le poids des saisies viandes (${fmt(saisiesViandes)} kg) doit être strictement supérieur au poids des saisies abats (${fmt(saisiesAbats)} kg).`,
          fieldKeys: [`${col}12`, `${col}13`],
        });
      }

      if (saisiesViandes > viandes) {
        violations.push({
          id: 'IA1_VIANDES_GTE_SAISIES',
          rubric: 'I.A.1',
          message: `I.A.1 (${species}) : le tonnage des viandes contrôlées (${fmt(viandes)} kg) doit être supérieur ou égal aux saisies viandes (${fmt(saisiesViandes)} kg).`,
          fieldKeys: [`${col}10`, `${col}12`],
        });
      }

      if (saisiesAbats > abats) {
        violations.push({
          id: 'IA1_ABATS_GTE_SAISIES',
          rubric: 'I.A.1',
          message: `I.A.1 (${species}) : le tonnage des abats contrôlés (${fmt(abats)} kg) doit être supérieur ou égal aux saisies abats (${fmt(saisiesAbats)} kg).`,
          fieldKeys: [`${col}11`, `${col}13`],
        });
      }
    }
  }

  // 2. I.A.3 — Contrôle des viandes blanches dans les abattoirs
  if (shouldCheck('I.A.3')) {
    for (const row of IA3_ROWS) {
      const label = labelAt(`A${row}`) || `Ligne ${row}`;
      const vif = numAt(data, `C${row}`);
      const inspectee = numAt(data, `D${row}`);
      const saisie = numAt(data, `E${row}`);

      if (vif < inspectee) {
        violations.push({
          id: 'IA3_VIF_GTE_INSPECTEE',
          rubric: 'I.A.3',
          message: `I.A.3 (${label}) : le tonnage vif abattu (${fmt(vif)} kg) doit être supérieur ou égal à la quantité de viandes et abats inspectée (${fmt(inspectee)} kg).`,
          fieldKeys: [`C${row}`, `D${row}`],
        });
      }
      if (saisie > inspectee) {
        violations.push({
          id: 'IA3_SAISIE_LTE_INSPECTEE',
          rubric: 'I.A.3',
          message: `I.A.3 (${label}) : la quantité saisie (${fmt(saisie)} kg) doit être inférieure ou égale à la quantité de viandes et abats inspectée (${fmt(inspectee)} kg).`,
          fieldKeys: [`D${row}`, `E${row}`],
        });
      }
    }
  }

  // 3. I.A.4 — Contrôle des lagomorphes dans les abattoirs
  if (shouldCheck('I.A.4')) {
    for (const row of IA4_ROWS) {
      const label = labelAt(`A${row}`) || 'Lapins';
      const vif = numAt(data, `C${row}`);
      const inspectee = numAt(data, `D${row}`);
      const saisie = numAt(data, `E${row}`);

      if (vif < inspectee) {
        violations.push({
          id: 'IA4_VIF_GTE_INSPECTEE',
          rubric: 'I.A.4',
          message: `I.A.4 (${label}) : le tonnage vif abattu (${fmt(vif)} kg) doit être supérieur ou égal à la quantité de viandes et abats inspectée (${fmt(inspectee)} kg).`,
          fieldKeys: [`C${row}`, `D${row}`],
        });
      }
      if (saisie > inspectee) {
        violations.push({
          id: 'IA4_SAISIE_LTE_INSPECTEE',
          rubric: 'I.A.4',
          message: `I.A.4 (${label}) : la quantité saisie (${fmt(saisie)} kg) doit être inférieure ou égale à la quantité de viandes et abats inspectée (${fmt(inspectee)} kg).`,
          fieldKeys: [`D${row}`, `E${row}`],
        });
      }
    }
  }

  // 4. I.A.5 — Sorties de contrôle des services vétérinaires hors visite d'évaluation régulière
  if (shouldCheck('I.A.5')) {
    for (const row of IA5_ROWS) {
      const label = labelAt(`A${row}`) || `Ligne ${row}`;
      const controlee = numAt(data, `C${row}`);
      const saisie = numAt(data, `D${row}`);

      if (controlee < saisie) {
        violations.push({
          id: 'IA5_CONTROLEE_GTE_SAISIE',
          rubric: 'I.A.5',
          message: `I.A.5 (${label}) : la quantité contrôlée (${fmt(controlee)} kg) doit être supérieure ou égale à la quantité saisie (${fmt(saisie)} kg).`,
          fieldKeys: [`C${row}`, `D${row}`],
        });
      }
    }
  }

  // 5. I.B.1 — Sorties de contrôle en commission mixte
  if (shouldCheck('I.B.1')) {
    for (const row of IB1_ROWS) {
      const label = labelAt(`F${row}`) || `Ligne ${row}`;
      const controlee = numAt(data, `G${row}`);
      const saisie = numAt(data, `H${row}`);
      const unit = row === 76 ? 'unités' : 'kg';

      if (controlee < saisie) {
        violations.push({
          id: 'IB1_CONTROLEE_GTE_SAISIE',
          rubric: 'I.B.1',
          message: `I.B.1 (${label}) : la quantité contrôlée (${fmt(controlee)} ${unit}) doit être supérieure ou égale à la quantité saisie (${fmt(saisie)} ${unit}).`,
          fieldKeys: [`G${row}`, `H${row}`],
        });
      }
    }
  }

  // 6. I.C.2 — Saisie des produits dans les lieux de restauration collective (conditionnée par I.C.1)
  if (shouldCheck('I.C.2')) {
    const { commercialAllowed, socialAllowed } = getRcC2Availability(data);

    if (!commercialAllowed) {
      const filledCommercial = IC2_COLS.map((c) => `${c}${IC2_COMMERCIAL_ROW}`).filter(
        (addr) => numAt(data, addr) > 0,
      );
      if (filledCommercial.length > 0) {
        violations.push({
          id: 'IC2_COMMERCIAL_REQUIRES_IC1',
          rubric: 'I.C.2',
          relatedRubric: 'I.C.1',
          message:
            'I.C.2 (Commercial) : la saisie pour la restauration commerciale n’est autorisée que si au moins une valeur est renseignée dans I.C.1 pour les « Établissements de RC à caractère commercial ».',
          fieldKeys: filledCommercial,
        });
      }
    }

    if (!socialAllowed) {
      const filledSocial = IC2_COLS.map((c) => `${c}${IC2_SOCIAL_ROW}`).filter(
        (addr) => numAt(data, addr) > 0,
      );
      if (filledSocial.length > 0) {
        violations.push({
          id: 'IC2_SOCIAL_REQUIRES_IC1',
          rubric: 'I.C.2',
          relatedRubric: 'I.C.1',
          message:
            'I.C.2 (Social) : la saisie pour la restauration sociale n’est autorisée que si au moins une rubrique d’« Établissements de RC à caractère social » est renseignée dans I.C.1.',
          fieldKeys: filledSocial,
        });
      }
    }
  }

  // 7. II.C — Retrait / rappel de produits au niveau des établissements
  if (shouldCheck('II.C') && Array.isArray(data.__tables)) {
    let iicIndex = 0;
    for (const rawRow of data.__tables) {
      const row = rawRow as { rubric?: unknown; values?: unknown[] } | null;
      if (!row || row.rubric !== 'II.C' || !Array.isArray(row.values)) continue;
      const currentIdx = iicIndex;
      iicIndex += 1;
      const values = row.values;
      if (!values.some((v) => v !== '' && v !== null && v !== undefined)) {
        continue;
      }
      const displayNum = currentIdx + 1;
      const origine = readNumber(values[7]) ?? 0;
      const distribuee = readNumber(values[8]) ?? 0;
      const restant = readNumber(values[9]) ?? 0;

      if (origine < distribuee) {
        violations.push({
          id: 'IIC_ORIGINE_GTE_DISTRIBUEE',
          rubric: 'II.C',
          message: `II.C (Déclaration #${displayNum}) : la quantité totale à l’origine (${fmt(origine)}) doit être supérieure ou égale à la quantité totale à l’origine distribuée avant le rappel (${fmt(distribuee)}).`,
          fieldKeys: [],
          dynamicRowIndex: currentIdx,
          dynamicFieldIndices: [7, 8],
        });
      }
      if (distribuee < restant) {
        violations.push({
          id: 'IIC_DISTRIBUEE_GTE_RESTANT',
          rubric: 'II.C',
          message: `II.C (Déclaration #${displayNum}) : la quantité totale à l’origine distribuée avant le rappel (${fmt(distribuee)}) doit être supérieure ou égale à la quantité totale restant à l’entreprise (${fmt(restant)}).`,
          fieldKeys: [],
          dynamicRowIndex: currentIdx,
          dynamicFieldIndices: [8, 9],
        });
      }
    }
  }

  // 8. IV — Activités relatives à l'importation
  if (shouldCheck('IV')) {
    for (const row of IV_PRODUCT_ROWS) {
      const label = labelAt(`B${row}`) || labelAt(`A${row}`) || `Ligne ${row}`;
      const controlee = numAt(data, `C${row}`);
      const nonAdmise = numAt(data, `D${row}`);
      const unit = row === 199 ? 'unités' : 'kg';

      if (controlee < nonAdmise) {
        violations.push({
          id: 'IV_CONTROLEE_GTE_NON_ADMISE',
          rubric: 'IV',
          message: `IV (${label}) : la quantité contrôlée (${fmt(controlee)} ${unit}) doit être supérieure ou égale à la quantité non admise (${fmt(nonAdmise)} ${unit}).`,
          fieldKeys: [`C${row}`, `D${row}`],
        });
      }
    }

    const admission = numAt(data, 'B221');
    const refoulement = numAt(data, 'B222');
    if (refoulement > admission) {
      violations.push({
        id: 'IV_REFOULEMENT_LTE_ADMISSION',
        rubric: 'IV',
        message: `IV : le nombre de certificats sanitaires de refoulement (${fmt(refoulement)}) doit être inférieur ou égal au nombre de certificats sanitaires d’admission (${fmt(admission)}).`,
        fieldKeys: ['B221', 'B222'],
      });
    }
  }

  // 9. V — Activités relatives à l'exportation
  if (shouldCheck('V')) {
    for (const row of V_PRODUCT_ROWS) {
      const label = labelAt(`B${row}`) || labelAt(`A${row}`) || `Ligne ${row}`;
      const controlee = numAt(data, `C${row}`);
      const nonAdmise = numAt(data, `D${row}`);
      const unit = row === 247 ? 'unités' : 'kg';

      if (controlee < nonAdmise) {
        violations.push({
          id: 'V_CONTROLEE_GTE_NON_ADMISE',
          rubric: 'V',
          message: `V (${label}) : la quantité contrôlée (${fmt(controlee)} ${unit}) doit être supérieure ou égale à la quantité non admise (${fmt(nonAdmise)} ${unit}).`,
          fieldKeys: [`C${row}`, `D${row}`],
        });
      }
    }

    const traites = numAt(data, 'B268');
    const refoules = numAt(data, 'B272');
    if (refoules > traites) {
      violations.push({
        id: 'V_REFOULES_LTE_TRAITES',
        rubric: 'V',
        message: `V : le nombre de dossiers refoulés (${fmt(refoules)}) doit être inférieur ou égal au nombre de dossiers traités (${fmt(traites)}).`,
        fieldKeys: ['B268', 'B272'],
      });
    }
  }

  return violations;
}
