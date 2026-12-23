import { describe, expect, it } from 'vitest';
import {
  evaluateDpaBusinessRules,
  getRcC2Availability,
} from '../src/lib/dpa-validation';
import { RUBRICS } from '../src/lib/canevas';
import { tables } from '../src/lib/forms';
import {
  planDemoReport,
  PRESENTATION_SERVICES,
} from '../src/lib/demo-presentation';
import { buildDcspDemoReportData } from '../src/lib/demo-dcsp';

describe('Règles de gestion métier DPA & renommage I.C.2', () => {
  it('renomme la rubrique I.C.2 en « Saisie des produits dans les lieux de restauration collective »', () => {
    const ic2 = RUBRICS.find(([id]) => id === 'I.C.2');
    expect(ic2).toBeDefined();
    expect(ic2?.[3]).toBe(
      'Saisie des produits dans les lieux de restauration collective',
    );
    expect(tables['I.C.2'][0]?.title).toBe(
      'Saisie des produits dans les lieux de restauration collective',
    );
  });

  it('I.A.1 (Viandes rouges) : contrôle toutes les inégalités par espèce sans faux positifs sur les colonnes à 0', () => {
    // Données vides ou nulles : aucune erreur
    expect(evaluateDpaBusinessRules({}, { rubrics: ['I.A.1'] })).toEqual([]);
    expect(
      evaluateDpaBusinessRules(
        { B9: 0, B10: 0, B11: 0, B12: 0, B13: 0 },
        { rubrics: ['I.A.1'] },
      ),
    ).toEqual([]);

    // Cas valide complet pour Bovins (col B)
    expect(
      evaluateDpaBusinessRules(
        { B9: 120, B10: 28000, B11: 3200, B12: 450, B13: 180 },
        { rubrics: ['I.A.1'] },
      ),
    ).toEqual([]);

    // Cas valide sans saisie abats (saisiesAbats = 0, saisiesViandes = 0)
    expect(
      evaluateDpaBusinessRules(
        { C9: 50, C10: 1000, C11: 120, C12: 0, C13: 0 },
        { rubrics: ['I.A.1'] },
      ),
    ).toEqual([]);

    // Tonnage <= Effectif
    const vEffectif = evaluateDpaBusinessRules(
      { B9: 500, B10: 500, B11: 50 },
      { rubrics: ['I.A.1'] },
    );
    expect(vEffectif.map((v) => v.id)).toContain('IA1_TONNAGE_GT_EFFECTIF');

    // Viandes <= Abats
    const vAbats = evaluateDpaBusinessRules(
      { B9: 10, B10: 1000, B11: 1000 },
      { rubrics: ['I.A.1'] },
    );
    expect(vAbats.map((v) => v.id)).toContain('IA1_VIANDES_GT_ABATS');

    // Saisie d'abats sans saisie de viande (ex. 1 bovin, viande salubre, abats saisis pour strongylose) ou abats saisis >= viandes saisies : autorisé
    expect(
      evaluateDpaBusinessRules(
        { B9: 1, B10: 250, B11: 35, B12: 0, B13: 15 },
        { rubrics: ['I.A.1'] },
      ),
    ).toEqual([]);
    expect(
      evaluateDpaBusinessRules(
        { B9: 10, B10: 5000, B11: 1000, B12: 100, B13: 200 },
        { rubrics: ['I.A.1'] },
      ),
    ).toEqual([]);

    // Viandes < Saisies viandes et Abats < Saisies abats
    const vBounds = evaluateDpaBusinessRules(
      { B9: 10, B10: 1000, B11: 300, B12: 1200, B13: 400 },
      { rubrics: ['I.A.1'] },
    );
    expect(vBounds.map((v) => v.id)).toContain('IA1_VIANDES_GTE_SAISIES');
    expect(vBounds.map((v) => v.id)).toContain('IA1_ABATS_GTE_SAISIES');
  });

  it('I.A.3 (Viandes blanches) et I.A.4 (Lagomorphes) : Vif >= Inspectée >= Saisie', () => {
    expect(
      evaluateDpaBusinessRules(
        { C24: 10000, D24: 8000, E24: 150, C34: 500, D34: 320, E34: 10 },
        { rubrics: ['I.A.3', 'I.A.4'] },
      ),
    ).toEqual([]);

    // Égalités exactes autorisées (>= et <=)
    expect(
      evaluateDpaBusinessRules(
        { C25: 1000, D25: 1000, E25: 1000, C34: 200, D34: 200, E34: 200 },
        { rubrics: ['I.A.3', 'I.A.4'] },
      ),
    ).toEqual([]);

    const bad = evaluateDpaBusinessRules(
      { C24: 500, D24: 600, E24: 700, C34: 100, D34: 150, E34: 200 },
      { rubrics: ['I.A.3', 'I.A.4'] },
    );
    expect(bad.map((v) => v.id)).toEqual(
      expect.arrayContaining([
        'IA3_VIF_GTE_INSPECTEE',
        'IA3_SAISIE_LTE_INSPECTEE',
        'IA4_VIF_GTE_INSPECTEE',
        'IA4_SAISIE_LTE_INSPECTEE',
      ]),
    );
  });

  it('I.A.5 et I.B.1 : Quantité contrôlée >= Quantité saisie', () => {
    expect(
      evaluateDpaBusinessRules(
        { C38: 1200, D38: 1200, G68: 500, H68: 120 },
        { rubrics: ['I.A.5', 'I.B.1'] },
      ),
    ).toEqual([]);

    const bad = evaluateDpaBusinessRules(
      { C38: 100, D38: 150, G69: 40, H69: 60 },
      { rubrics: ['I.A.5', 'I.B.1'] },
    );
    expect(bad.map((v) => v.id)).toEqual([
      'IA5_CONTROLEE_GTE_SAISIE',
      'IB1_CONTROLEE_GTE_SAISIE',
    ]);
  });

  it('I.C.2 : n’autorise Commercial (114) et Social (115) que si la catégorie correspondante est renseignée dans I.C.1', () => {
    expect(getRcC2Availability({})).toEqual({
      commercialAllowed: false,
      socialAllowed: false,
    });

    // Remplissage commercial sans I.C.1 ligne 109 → bloqué
    const onlyCommercialBad = evaluateDpaBusinessRules(
      { B94: 5, B114: 12 },
      { rubrics: ['I.C.2'] },
    );
    expect(getRcC2Availability({ B94: 5 })).toEqual({
      commercialAllowed: false,
      socialAllowed: true,
    });
    expect(onlyCommercialBad.map((v) => v.id)).toEqual([
      'IC2_COMMERCIAL_REQUIRES_IC1',
    ]);

    // Remplissage social sans lignes sociales I.C.1 (94..107) → bloqué
    const onlySocialBad = evaluateDpaBusinessRules(
      { B109: 4, C115: 25 },
      { rubrics: ['I.C.2'] },
    );
    expect(getRcC2Availability({ B109: 4 })).toEqual({
      commercialAllowed: true,
      socialAllowed: false,
    });
    expect(onlySocialBad.map((v) => v.id)).toEqual([
      'IC2_SOCIAL_REQUIRES_IC1',
    ]);

    // Les deux catégories renseignées dans I.C.1 → autorisées
    expect(
      evaluateDpaBusinessRules(
        { B109: 2, D104: 1, B114: 15, E115: 40 },
        { rubrics: ['I.C.2'] },
      ),
    ).toEqual([]);
  });

  it('II.C (Retrait/rappel) : Quantité à l’origine >= Distribuée avant rappel >= Restant à l’entreprise', () => {
    const makeRow = (
      origine: number | string,
      distribuee: number | string,
      restant: number | string,
    ) => ({
      rubric: 'II.C',
      values: [
        '1',
        'Établissement test',
        '2',
        '2026-03-10',
        'Produit',
        'Marque',
        'LOT-1',
        origine,
        distribuee,
        restant,
        '0',
        '0',
        'Motif',
        'Mesure',
      ],
    });

    expect(
      evaluateDpaBusinessRules(
        { __tables: [makeRow(1000, 600, 400)] },
        { rubrics: ['II.C'] },
      ),
    ).toEqual([]);

    // Ligne vide avant une ligne invalide → dynamicRowIndex aligné sur l'index affiché (1)
    const bad = evaluateDpaBusinessRules(
      {
        __tables: [
          { rubric: 'II.C', values: Array(14).fill('') },
          makeRow(500, 700, 800),
        ],
      },
      { rubrics: ['II.C'] },
    );
    expect(bad.map((v) => v.id)).toEqual([
      'IIC_ORIGINE_GTE_DISTRIBUEE',
      'IIC_DISTRIBUEE_GTE_RESTANT',
    ]);
    expect(bad[0]?.dynamicRowIndex).toBe(1);
    expect(bad[0]?.dynamicFieldIndices).toEqual([7, 8]);
    expect(bad[1]?.dynamicRowIndex).toBe(1);
    expect(bad[1]?.dynamicFieldIndices).toEqual([8, 9]);
  });

  it('IV (Importation) et V (Exportation) : Contrôlées >= Non admises et Refoulement <= Admission / Traités', () => {
    expect(
      evaluateDpaBusinessRules(
        {
          C182: 5000,
          D182: 120,
          B221: 40,
          B222: 3,
          C230: 8000,
          D230: 250,
          B268: 55,
          B272: 2,
        },
        { rubrics: ['IV', 'V'] },
      ),
    ).toEqual([]);

    const bad = evaluateDpaBusinessRules(
      {
        C182: 100,
        D182: 150,
        B221: 5,
        B222: 6,
        C230: 80,
        D230: 120,
        B268: 10,
        B272: 12,
      },
      { rubrics: ['IV', 'V'] },
    );
    expect(bad.map((v) => v.id)).toEqual([
      'IV_CONTROLEE_GTE_NON_ADMISE',
      'IV_REFOULEMENT_LTE_ADMISSION',
      'V_CONTROLEE_GTE_NON_ADMISE',
      'V_REFOULES_LTE_TRAITES',
    ]);
  });

  it('tous les rapports de démonstration DPA (territoriaux et frontaliers DCSP) respectent les nouvelles règles métier', async () => {
    const { defaultRubricsForKind } = await import('../src/lib/forms');
    for (let idx = 0; idx < PRESENTATION_SERVICES.length; idx++) {
      const svc = PRESENTATION_SERVICES[idx];
      const plan = planDemoReport({
        serviceName: svc.name,
        serviceIndex: idx,
        serviceIndexInRegion: 0,
        regionServiceCount: 5,
        serviceKind: svc.kind,
        regionName: svc.regionName,
        year: 2026,
        month: 6,
        currentYear: 2026,
        currentMonth: 12,
        permittedRubrics: defaultRubricsForKind(svc.kind),
      });
      if (!plan) continue;
      const violations = evaluateDpaBusinessRules(plan.data);
      expect(
        violations,
        `Violations inattendues pour ${svc.name}: ${violations.map((v) => v.message).join(' | ')}`,
      ).toEqual([]);
    }

    for (let s = 0; s < 5; s++) {
      const dcsp = buildDcspDemoReportData(s, 2026, 6);
      expect(evaluateDpaBusinessRules(dcsp)).toEqual([]);
    }
  });
});
