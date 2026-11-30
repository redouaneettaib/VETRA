import { attachment, pdfTables } from './pdf-tables';
import {
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  WORKFLOW_STAGES,
  type ManualProfileKey,
} from './user-manual-content';

const PROFILE_ORDER: ManualProfileKey[] = [
  'admin',
  'central',
  'regional',
  'service',
];

export async function buildUserManualPdf(scope: 'all' | ManualProfileKey) {
  const generatedOn = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const isSingle = scope !== 'all';
  const targetProfiles = isSingle
    ? [PROFILE_GUIDES[scope]]
    : PROFILE_ORDER.map((key) => PROFILE_GUIDES[key]);

  const title = isSingle
    ? `Manuel d’utilisation — ${PROFILE_GUIDES[scope].title}`
    : 'Manuel d’utilisation officiel — Tous profils';
  const subtitle = `Plateforme nationale e-Reporting DPA · ONSSA · Édition du ${generatedOn}`;

  const pdf = await pdfTables(title, subtitle);

  // 1. Workflow & Permissions Matrix
  pdf.sectionBanner(
    '1. Cycle de vie du workflow de saisie et de validation',
    'Statuts officiels d’un rapport mensuel, acteurs responsables et prise en compte dans le Reporting officiel',
  );
  pdf.table(
    'Étapes du circuit de validation mensuel',
    ['Statut', 'Acteur principal', 'Description opérationnelle', 'Édition / BI'],
    WORKFLOW_STAGES.map((stage) => [
      stage.code,
      stage.actor,
      stage.description,
      `${stage.editingAllowed} ${stage.visibleInBi}`,
    ]),
  );

  const permHead =
    scope === 'regional'
      ? ['Fonctionnalité', 'Directeur régional', 'Chef de division']
      : scope === 'service'
        ? ['Fonctionnalité', 'Chef de service / Directeur DCSP']
        : [
            'Fonctionnalité',
            'Admin national',
            'Direction centrale',
            'Dir. régionale',
            'Chef de division',
            'Chef de service / DCSP',
          ];

  const permRows =
    scope === 'regional'
      ? PERMISSION_MATRIX.map((row) => [
          row.capability,
          row.regional,
          row.division,
        ])
      : scope === 'service'
        ? PERMISSION_MATRIX.map((row) => [row.capability, row.service])
        : PERMISSION_MATRIX.map((row) => [
            row.capability,
            row.admin,
            row.central,
            row.regional,
            row.division,
            row.service,
          ]);

  pdf.table(
    scope === 'regional' || scope === 'service'
      ? `Vos droits et périmètre — ${PROFILE_GUIDES[scope].title}`
      : 'Matrice des droits et périmètres par profil',
    permHead,
    permRows,
  );

  // 2. Profile Guides
  targetProfiles.forEach((profile, index) => {
    pdf.sectionBanner(
      `${index + 2}. Guide opérationnel — ${profile.title} (${profile.rolesLabel})`,
      profile.scopeSummary,
    );
    pdf.note(`Mission : ${profile.mission}`);
    pdf.table(
      `Procédures pas à pas — ${profile.title}`,
      ['Étape', 'Opération & accès', 'Actions détaillées'],
      profile.steps.map((step) => [
        `${step.number} · ${step.title}`,
        step.action,
        step.details.join(' • '),
      ]),
    );
    pdf.table(
      `Bonnes pratiques & points de vigilance — ${profile.title}`,
      ['N°', 'Recommandation opérationnelle'],
      profile.bestPractices.map((tip, i) => [String(i + 1), tip]),
    );
  });

  // 3. Detailed Official Power BI Reporting Guide
  const repIndex = targetProfiles.length + 2;
  pdf.sectionBanner(
    `${repIndex}. Guide détaillé du Reporting officiel (Power BI)`,
    'Exploitation complète des filtres, indicateurs DPA, studio multi-paramètres et exports Excel/PDF',
  );
  for (const section of REPORTING_MANUAL_SECTIONS) {
    pdf.table(
      `${section.title} — ${section.subtitle}`,
      ['Composant / Commande', 'Utilisation détaillée'],
      section.items.map((item) => [item.label, item.description]),
    );
  }

  const slug = isSingle ? scope : 'complet';
  const filename = `Manuel_Utilisation_e-Reporting_ONSSA_${slug}.pdf`;
  return attachment(new Uint8Array(await pdf.save()), filename, 'pdf');
}
