export type ManualProfileKey = 'admin' | 'central' | 'regional' | 'service';

export type ManualFigure = {
  filename: string;
  src: string;
  caption: string;
  kind: 'workflow' | 'screen';
};

export type ManualStep = {
  number: string;
  title: string;
  action: string;
  details: string[];
  figures?: ManualFigure[];
};

export type ManualProfileGuide = {
  key: ManualProfileKey;
  voletNumber: string;
  title: string;
  rolesLabel: string;
  scopeSummary: string;
  mission: string;
  keyModules: string[];
  workflowDiagram: ManualFigure;
  steps: ManualStep[];
  bestPractices: string[];
};

export type WorkflowStage = {
  code: string;
  label: string;
  actor: string;
  tone: 'slate' | 'violet' | 'amber' | 'rose' | 'blue' | 'emerald';
  description: string;
  editingAllowed: string;
  visibleInBi: string;
};

export type PermissionMatrixRow = {
  capability: string;
  admin: string;
  central: string;
  regional: string;
  dcspDirector: string;
  division: string;
  service: string;
};

export type ReportingManualSection = {
  id: string;
  title: string;
  subtitle: string;
  items: { label: string; description: string }[];
  figures?: ManualFigure[];
};

const fig = (
  filename: string,
  caption: string,
  kind: 'workflow' | 'screen' = 'screen',
): ManualFigure => ({
  filename,
  src: `/tutoriel/images/${filename}`,
  caption,
  kind,
});

export const WORKFLOW_DIAGRAMS = {
  cycleVie: fig(
    'wf_01_cycle_vie_rapport.png',
    'Workflow complet du cycle de vie d’un rapport mensuel — de NON INTRODUIT à VALIDE avec boucle tracée REVOQUE DV / REVOQUE DC et alimentation Power BI',
    'workflow',
  ),
  gouvernance: fig(
    'wf_02_gouvernance_perimetres.png',
    'Architecture territoriale nationale (12 DR · 12 Divisions · 76 Services : 71 SV + 5 DCSP) et cloisonnement RBAC des 6 profils (incluant droit de regard DR & Directeur DCSP)',
    'workflow',
  ),
  saisieCascade: fig(
    'wf_03_saisie_mensuelle.png',
    'Parcours opérationnel de saisie mensuelle guidée en cascade (Section › Sous-section › Rubrique complète, totaux automatiques Σ et soumission à 100 %)',
    'workflow',
  ),
  reportingPowerBi: fig(
    'wf_04_reporting_powerbi.png',
    'Chaîne analytique complète du Reporting officiel Power BI : filtres de périmètre, 4 onglets décisionnels, studio multi-paramètres et exports Excel / PDF',
    'workflow',
  ),
  studioPowerBi: fig(
    'wf_05_studio_powerbi_schema.png',
    'Guide visuel annoté du Studio Power BI multi-paramètres (sélection 1–8 paramètres, horizons Période / Année / Entre années, mode Ensemble vs Séparément et tableau croisé)',
    'workflow',
  ),
} as const;

export const AUTH_FIGURES: ManualFigure[] = [
  fig(
    '01_connexion.png',
    'Écran de connexion officiel e-Reporting (Reporting DPA — ONSSA) avec authentification sécurisée par profil',
    'screen',
  ),
  fig(
    '02_mot_de_passe_oublie.png',
    'Procédure « Mot de passe oublié » : réinitialisation automatique par e-mail ou relais direct vers l’Administrateur national',
    'screen',
  ),
];

/**
 * Maps each application Role to its dedicated manual volet.
 * Note: DIRECTEUR_DCSP has an oversight / "droit de regard" role (no data entry,
 * no validation), strictly equivalent to DIRECTEUR_REGIONAL on his DCSP scope.
 */
export function mapUserRoleToManualProfile(
  role?: string | null,
): ManualProfileKey {
  switch (role) {
    case 'ADMIN_NATIONAL':
      return 'admin';
    case 'DIRECTION_CENTRALE':
      return 'central';
    case 'DIRECTEUR_REGIONAL':
    case 'DIRECTEUR_DCSP':
    case 'CHEF_DIVISION':
      return 'regional';
    case 'CHEF_SERVICE':
    default:
      return 'service';
  }
}

export function canViewFullManual(role?: string | null): boolean {
  return role === 'ADMIN_NATIONAL' || role === 'DIRECTION_CENTRALE';
}

export function allowedManualProfiles(
  role?: string | null,
): ManualProfileKey[] {
  if (canViewFullManual(role)) {
    return ['admin', 'central', 'regional', 'service'];
  }
  return [mapUserRoleToManualProfile(role)];
}

export function resolveAuthorizedManualScope(
  role?: string | null,
  requested?: string | null,
): 'all' | ManualProfileKey {
  if (!canViewFullManual(role)) {
    return mapUserRoleToManualProfile(role);
  }
  const valid = ['all', 'admin', 'central', 'regional', 'service'] as const;
  return (valid as readonly string[]).includes(requested ?? '')
    ? (requested as 'all' | ManualProfileKey)
    : 'all';
}

export const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    code: 'NON INTRODUIT',
    label: 'Non introduit',
    actor: 'Chef de service (SV provincial ou SV frontalier DCSP)',
    tone: 'slate',
    description:
      'Aucune donnée n’a encore été enregistrée pour ce service sur le mois et l’année sélectionnés. Le service apparaît dans le suivi des retards.',
    editingAllowed: 'Ouvert à la création par le Chef de service habilité.',
    visibleInBi: 'Non comptabilisé dans les indicateurs validés.',
  },
  {
    code: 'BROUILLON',
    label: 'Brouillon en cours',
    actor: 'Chef de service (SV provincial ou SV frontalier DCSP)',
    tone: 'violet',
    description:
      'Saisie progressive via la navigation en cascade (Section › Sous-section › Rubrique) avec sauvegardes intermédiaires libres jusqu’à 100 %.',
    editingAllowed: 'Modifiable librement par le Chef de service uniquement.',
    visibleInBi:
      'Non inclus dans le Reporting officiel (visible uniquement dans le tableau de bord de suivi).',
  },
  {
    code: 'SOUMIS',
    label: 'Soumis à validation',
    actor: 'Chef de service → Chef de division / Direction centrale',
    tone: 'amber',
    description:
      'Toutes les rubriques habilitées sont complétées à 100 % et le rapport est transmis pour contrôle. Le Directeur régional et le Directeur DCSP disposent d’un droit de regard en lecture seule.',
    editingAllowed: 'Verrouillé en lecture seule pour le service émetteur.',
    visibleInBi:
      'Comptabilisé dans l’onglet « Suivi des transmissions » comme dossier en attente de validation.',
  },
  {
    code: 'REVOQUE DV / DC',
    label: 'Révoqué pour correction',
    actor: 'Chef de division (DV) ou Direction centrale (DC)',
    tone: 'rose',
    description:
      'Un contrôleur habilité renvoie le rapport avec un motif obligatoire détaillant les anomalies à rectifier. L’origine (REVOQUE DV ou REVOQUE DC) est tracée dans l’historique.',
    editingAllowed:
      'Rouvert automatiquement en édition pour le Chef de service concerné.',
    visibleInBi:
      'Exclu des indicateurs validés jusqu’à re-validation ; signalé dans la liste « À corriger ».',
  },
  {
    code: 'CORRIGE',
    label: 'Corrigé et retransmis',
    actor: 'Chef de service (SV provincial ou SV frontalier DCSP)',
    tone: 'blue',
    description:
      'Le service a appliqué les rectifications demandées suite au motif de révocation et a retransmis le rapport corrigé à sa hiérarchie.',
    editingAllowed: 'Verrouillé en lecture seule pendant la relecture.',
    visibleInBi: 'Prioritaire dans la cloche « À traiter » jusqu’à validation finale.',
  },
  {
    code: 'VALIDE',
    label: 'Validé officiellement',
    actor: 'Chef de division (DV) ou Direction centrale (DC)',
    tone: 'emerald',
    description:
      'Rapport contrôlé et définitivement approuvé. Il alimente instantanément la consolidation « Total consolidé » et le Reporting officiel Power BI.',
    editingAllowed:
      'Verrouillé définitivement (seule une révocation motivée REVOQUE DC ou DV peut le rouvrir).',
    visibleInBi:
      'Inclus intégralement dans les 8 KPI, graphiques Power BI, tableaux croisés et exports Excel/PDF.',
  },
];

export const PERMISSION_MATRIX: PermissionMatrixRow[] = [
  {
    capability: 'Périmètre des données',
    admin: 'National (12 DR · 76 SV)',
    central: 'National (12 DR · 76 SV)',
    regional: 'Sa Région (SV + DCSP région)',
    dcspDirector: 'Son service frontalier DCSP (rattaché au DR)',
    division: 'Sa Division (SV + DCSP division)',
    service: 'Son Service vétérinaire uniquement',
  },
  {
    capability: 'Tableau de bord & Carte',
    admin: 'National complet',
    central: 'National complet',
    regional: 'Régional (droit de regard)',
    dcspDirector: 'Périmètre DCSP (droit de regard)',
    division: 'Régional / Division',
    service: 'Service uniquement',
  },
  {
    capability: 'Saisie mensuelle & Brouillon',
    admin: 'Consultation / support',
    central: 'Lecture seule',
    regional: 'Lecture seule (ne saisit pas)',
    dcspDirector: 'Lecture seule (ne saisit pas)',
    division: 'Lecture seule',
    service: 'Saisie complète (rubriques habilitées)',
  },
  {
    capability: 'Soumission & Retransmission (CORRIGE)',
    admin: 'Non',
    central: 'Non',
    regional: 'Non (droit de regard)',
    dcspDirector: 'Non (droit de regard)',
    division: 'Non',
    service: 'Oui (après 100 % des rubriques)',
  },
  {
    capability: 'Validation officielle (VALIDE)',
    admin: 'Supervision',
    central: 'Oui (niveau national)',
    regional: 'Non (droit de regard uniquement)',
    dcspDirector: 'Non (droit de regard uniquement)',
    division: 'Oui (validation division)',
    service: 'Non',
  },
  {
    capability: 'Révocation motivée (REVOQUE)',
    admin: 'Supervision',
    central: 'Oui (REVOQUE DC)',
    regional: 'Non (droit de regard)',
    dcspDirector: 'Non (droit de regard)',
    division: 'Oui (REVOQUE DV)',
    service: 'Non (reçoit le motif et corrige)',
  },
  {
    capability: 'Consolidation & Exports rapports',
    admin: 'Total consolidé (National / DR)',
    central: 'Total consolidé (National / DR)',
    regional: 'Total consolidé régional',
    dcspDirector: 'Exports du service DCSP (une fois validé)',
    division: 'Total consolidé division',
    service: 'Exports individuels (une fois validé)',
  },
  {
    capability: 'Reporting officiel (Power BI + Exports)',
    admin: 'National / Comparatif',
    central: 'National / Comparatif',
    regional: 'Régional / Comparatif SV',
    dcspDirector: 'Power BI de son service DCSP',
    division: 'Division / Comparatif SV',
    service: 'Power BI de son service',
  },
  {
    capability: 'Manuel d’utilisation (Web, PDF & PPTX)',
    admin: 'Intégral (4 volets)',
    central: 'Intégral (4 volets)',
    regional: 'Volet Régional / DCSP & BI',
    dcspDirector: 'Volet Régional / DCSP & BI',
    division: 'Volet Régional / DCSP & BI',
    service: 'Volet Chef de service & BI',
  },
  {
    capability: 'Administration (Comptes, Structure, Droits)',
    admin: 'Accès complet exclusif',
    central: 'Non',
    regional: 'Non',
    dcspDirector: 'Non',
    division: 'Non',
    service: 'Non',
  },
];

export const PROFILE_GUIDES: Record<ManualProfileKey, ManualProfileGuide> = {
  admin: {
    key: 'admin',
    voletNumber: 'Volet 1',
    title: 'Administrateur national',
    rolesLabel: 'ADMIN_NATIONAL',
    scopeSummary:
      'Périmètre national complet : 12 Directions régionales, 12 Divisions vétérinaires, 71 SV territoriaux et 5 SV frontaliers DCSP (76 services officiels).',
    mission:
      'Paramétrer la structure territoriale, gérer le cycle de vie des comptes utilisateurs et des 6 rôles officiels, configurer les habilitations de rubriques par service, traiter les demandes de réinitialisation de mot de passe et vérifier la messagerie.',
    keyModules: [
      'Administration — Organisation nationale (12 DR & 12 Divisions)',
      'Administration — Services (71 SV territoriaux + 5 SV frontaliers DCSP)',
      'Administration — Comptes utilisateurs, rôles & demandes de réinitialisation MDP',
      'Administration — Habilitations du service par rubrique',
      'Administration — Messagerie & Diagnostic d’envoi e-mail',
      'Supervision nationale (Tableau de bord, Rapports & Reporting Power BI)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.gouvernance,
    steps: [
      {
        number: '01',
        title: 'Gérer l’organisation nationale (12 Régions & 12 Divisions)',
        action: 'Menu Administration → Onglet Organisation',
        details: [
          'Consultez l’arborescence des 12 Directions régionales ONSSA et des 12 Divisions vétérinaires.',
          'Créez ou renommez une Direction régionale ou une Division vétérinaire sans affecter les historiques de saisie existants.',
          'Chaque service rattaché à une Division hérite automatiquement de la région parente pour le Directeur régional et le Chef de division.',
        ],
        figures: [
          fig(
            '03_admin_organisation.png',
            'Administration · Onglet Organisation — Gestion des Directions régionales, Divisions vétérinaires et Directeurs DCSP',
          ),
        ],
      },
      {
        number: '02',
        title: 'Administrer le catalogue des 76 Services vétérinaires (Provinciaux & DCSP)',
        action: 'Menu Administration → Onglet Services',
        details: [
          'Gérez les 71 Services vétérinaires provinciaux/préfectoraux et les 5 Services vétérinaires frontaliers DCSP.',
          'Lors de la création d’un service, sélectionnez impérativement son type exact : Provincial (19 rubriques par défaut : Sections I, II, III, V, VI) ou Frontalier / DCSP (Section IV Importation).',
          'Ne supprimez jamais un service disposant déjà de rapports historiques : préférez le renommage ou la désactivation des comptes associés pour préserver les comparaisons interannuelles (2024–2026).',
        ],
        figures: [
          fig(
            '04_admin_services.png',
            'Administration · Onglet Services — Création et typage Provincial vs Frontalier (DCSP) et alerte réinitialisation MDP',
          ),
        ],
      },
      {
        number: '03',
        title: 'Créer et administrer les comptes utilisateurs & traiter les réinitialisations MDP',
        action: 'Menu Administration → Onglet Comptes utilisateurs',
        details: [
          'Créez chaque compte avec nom, prénom, e-mail professionnel, téléphone et rôle exact : ADMIN_NATIONAL, DIRECTION_CENTRALE, DIRECTEUR_REGIONAL, DIRECTEUR_DCSP, CHEF_DIVISION ou CHEF_SERVICE.',
          'Pour un DIRECTEUR_DCSP, sélectionnez son service frontalier DCSP : il est automatiquement rattaché hiérarchiquement au Directeur régional parent avec un rôle strict de droit de regard (sans saisie ni validation).',
          'Le compteur orange dans la barre latérale et sur l’onglet Comptes utilisateurs signale les demandes de réinitialisation de mot de passe en attente à traiter en un clic.',
        ],
        figures: [
          fig(
            '05_admin_comptes.png',
            'Administration · Onglet Comptes utilisateurs — Gestion des 6 rôles, rattachements hiérarchiques et traitement des réinitialisations MDP',
          ),
        ],
      },
      {
        number: '04',
        title: 'Configurer les habilitations de rubriques par service',
        action: 'Menu Administration → Onglet Habilitations',
        details: [
          'Activez ou désactivez finement chaque rubrique (Sections I à VI) pour un service vétérinaire donné.',
          'Toute rubrique désactivée disparaît immédiatement de la saisie du Chef de service et est exclue du calcul de complétude (100 %).',
          'La modification d’habilitations préserve intégralement les rubriques déjà complétées dans un brouillon en cours.',
        ],
        figures: [
          fig(
            '06_admin_habilitations.png',
            'Administration · Onglet Habilitations — Paramétrage précis des rubriques autorisées par service vétérinaire',
          ),
        ],
      },
      {
        number: '05',
        title: 'Contrôler la messagerie officielle et la délivrabilité des notifications',
        action: 'Menu Administration → Onglet Messagerie',
        details: [
          'Vérifiez le statut de la configuration SMTP / messagerie de la plateforme.',
          'Lancez un e-mail de test afin de garantir le bon acheminement des alertes de réinitialisation et des rapports PDF envoyés par e-mail.',
        ],
        figures: [
          fig(
            '07_admin_messagerie.png',
            'Administration · Onglet Messagerie — Diagnostic SMTP et test d’envoi des notifications e-Reporting',
          ),
        ],
      },
    ],
    bestPractices: [
      'Vérifiez toujours le type (Provincial vs Frontalier) lors de l’ajout d’un service pour appliquer immédiatement le bon canevas DPA.',
      'Pour les 5 postes frontaliers, attribuez bien le rôle CHEF_SERVICE au responsable chargé de la saisie Section IV et le rôle DIRECTEUR_DCSP au directeur assurant le droit de regard.',
      'Surveillez le badge orange des réinitialisations MDP en période de clôture mensuelle afin de débloquer rapidement les équipes terrain.',
    ],
  },

  central: {
    key: 'central',
    voletNumber: 'Volet 2',
    title: 'Direction centrale',
    rolesLabel: 'DIRECTION_CENTRALE',
    scopeSummary:
      'Vision nationale consolidée sur les 12 Directions régionales, 12 Divisions et 76 services vétérinaires (71 SV territoriaux + 5 SV frontaliers DCSP).',
    mission:
      'Piloter la collecte mensuelle nationale sur la carte du Maroc, contrôler la qualité des rapports transmis, prononcer la validation ou la révocation de niveau central (REVOQUE DC), produire le Total consolidé national et conduire les analyses décisionnelles Power BI.',
    keyModules: [
      'Tableau de bord national (76 services attendus & Carte interactive des 12 Régions)',
      'Rapports et validation (Contrôle national, Validation, Révocation DC & Total consolidé)',
      'Saisie mensuelle (Consultation en lecture seule rubrique par rubrique)',
      'Reporting officiel Power BI (4 onglets, 8 KPI, Studio multi-paramètres & Exports Excel/PDF)',
      'Manuel d’utilisation complet (Web, PDF & PowerPoint PPTX — 4 volets)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.cycleVie,
    steps: [
      {
        number: '01',
        title: 'Piloter l’avancement national et explorer la carte interactive des 12 régions',
        action: 'Menu Tableau de bord → Bandeau Période + Filtres Type & Région',
        details: [
          'Sélectionnez le mois et l’année dans le ruban supérieur (ex. Août 2026) et filtrez si nécessaire par type de service (Tous, Provinciaux, Frontaliers DCSP) ou par Direction régionale.',
          'Suivez instantanément les 76 services attendus, le nombre de rapports saisis, non introduits, brouillons, soumis, révoqués, validés et le taux national de validation.',
          'Explorez la carte interactive du Maroc et le classement des 12 Directions régionales (avec écart en points par rapport au mois précédent) pour cibler les zones à relancer.',
        ],
        figures: [
          fig(
            '08_central_dashboard.png',
            'Direction centrale · Tableau de bord national — Suivi des 76 services attendus, taux de validation et filtres',
          ),
          fig(
            '09_central_carte.png',
            'Direction centrale · Carte interactive des 12 Régions du Maroc et classement officiel avec écarts mensuels',
          ),
        ],
      },
      {
        number: '02',
        title: 'Contrôler, valider, révoquer (REVOQUE DC) et générer le Total consolidé',
        action: 'Menu Rapports et validation → Barre Total consolidé & File des rapports',
        details: [
          'Utilisez la cloche de notification en haut à droite pour filtrer les rapports SOUMIS ou CORRIGE nécessitant un contrôle.',
          'Consultez le détail complet de chaque service (icône Œil), validez les dossiers conformes ou prononcez une révocation centrale motivée (REVOQUE DC) qui rouvre aussitôt la saisie chez le Chef de service.',
          'Exploitez la barre « Total consolidé — Somme des services vétérinaires » (National ou par Direction régionale) pour télécharger en 1 clic la consolidation officielle en Excel (.xlsx), PDF ou l’envoyer par E-mail.',
        ],
        figures: [
          fig(
            '10_central_rapports.png',
            'Direction centrale · Rapports et validation — Total consolidé multi-services, complétude et actions de contrôle',
          ),
        ],
      },
      {
        number: '03',
        title: 'Conduire les analyses décisionnelles dans le Reporting officiel (Power BI)',
        action: 'Menu Reporting officiel → 4 onglets BI & Studio multi-paramètres',
        details: [
          'Analysez les 8 KPI clés DPA avec sparklines dans l’onglet Tableau de bord BI, puis explorez Indicateurs DPA, Suivi des transmissions et Détail par rubrique.',
          'Dans le Studio d’analyse multi-paramètres (Power BI), croisez librement 1 à 8 paramètres sur la période, sur l’année ou entre années (2024–2026), en mode Ensemble (Superposé) ou Séparément (Fiches).',
          'Exportez le classeur Excel BI (6+ onglets mobile-ready avec graphiques vectoriels nets) ou le dossier exécutif PDF synchronisé avec vos filtres.',
        ],
        figures: [
          fig(
            '11_reporting_bi_kpi.png',
            'Direction centrale · Reporting officiel — Onglet Tableau de bord BI : 4 onglets, bandeau Période/Périmètre et ruban des 8 KPI DPA',
          ),
        ],
      },
    ],
    bestPractices: [
      'Indiquez toujours un motif précis lors d’une révocation DC (code rubrique, ligne concernée et valeur attendue) pour éviter plusieurs allers-retours.',
      'Consultez l’onglet Suivi des transmissions avant toute diffusion officielle afin de confirmer le taux exact de couverture (ex. 76/76 validés = 100 %).',
      'Activez le mode Séparément (Fiches) dans le Studio Power BI dès que vous comparez des indicateurs d’unités différentes (tonnes vs têtes vs actes).',
    ],
  },

  regional: {
    key: 'regional',
    voletNumber: 'Volet 3',
    title: 'Direction régionale, Direction DCSP & Division vétérinaire',
    rolesLabel: 'DIRECTEUR_REGIONAL · DIRECTEUR_DCSP · CHEF_DIVISION',
    scopeSummary:
      'Directeur régional : droit de regard sur tous les SV + DCSP de sa région (ne valide pas). Directeur DCSP : droit de regard équivalent sur son service frontalier DCSP rattaché au DR (ne saisit pas, ne valide pas). Chef de division : validation (VALIDE) et révocation (REVOQUE DV) des services de sa division.',
    mission:
      'Superviser l’avancement mensuel des services de son périmètre (droit de regard complet pour le Directeur régional et le Directeur DCSP), assurer la validation technique et les révocations motivées (rôle exclusif du Chef de division au niveau régional) et piloter la performance via le Reporting officiel Power BI.',
    keyModules: [
      'Tableau de bord (Droit de regard régional pour DR · Périmètre DCSP rattaché au DR pour Directeur DCSP)',
      'Saisie mensuelle (Consultation en lecture seule rubrique par rubrique — aucune modification)',
      'Rapports et validation (Consultation & exports pour DR / Dir. DCSP ; Validation VALIDE & Révocation DV pour Chef de division)',
      'Reporting officiel Power BI (KPI, Studio multi-paramètres & Exports Excel/PDF sur votre périmètre)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.cycleVie,
    steps: [
      {
        number: '01',
        title: 'Directeur régional — Exercer le droit de regard et piloter la région (sans validation)',
        action: 'Menu Tableau de bord → Période + Découpage provincial de la région',
        details: [
          'Visualisez immédiatement l’état de tous les services vétérinaires de votre région (SV provinciaux/préfectoraux et service frontalier DCSP rattaché) : services attendus, saisis, non introduits, brouillons, soumis, révoqués et validés.',
          'Consultez la carte provinciale de votre région et cliquez sur n’importe quel service pour consulter son rapport en lecture seule afin d’exercer votre droit de regard et relancer les retards.',
          'Rappel de gouvernance : le Directeur régional dispose d’un droit de regard et de supervision complet ; il ne saisit pas et ne valide pas les rapports (la validation relève du Chef de division).',
        ],
        figures: [
          fig(
            '17_dr_dashboard.png',
            'Directeur régional · Tableau de bord régional — Droit de regard sur les services provinciaux et DCSP de la région avec carte provinciale',
          ),
        ],
      },
      {
        number: '02',
        title: 'Directeur DCSP — Exercer le droit de regard sur son poste frontalier (équivalent DR, sans validation)',
        action: 'Menu Tableau de bord / Saisie mensuelle (lecture seule) / Reporting officiel',
        details: [
          'Le manuel et les prérogatives du Directeur DCSP sont strictement équivalents à ceux du Directeur régional sur son périmètre frontalier DCSP, rattaché hiérarchiquement au Directeur régional de la région parente.',
          'Suivez depuis votre Tableau de bord l’état d’avancement du service vétérinaire frontalier DCSP (Section IV — Importation) et ouvrez le rapport en lecture seule pour vérifier les volumes contrôlés et les quantités non admises.',
          'Rappel de gouvernance : tout comme le Directeur régional, le Directeur DCSP n’a qu’un droit de regard. Il ne saisit pas (saisie effectuée par le Chef de service DCSP) et ne valide pas (validation effectuée par le Chef de division). Une fois le rapport validé, il peut exporter en Excel/PDF et exploiter le Reporting officiel Power BI.',
        ],
        figures: [
          fig(
            '22_dcsp_directeur_dashboard.png',
            'Directeur DCSP · Tableau de bord dédié au périmètre DCSP (rattaché au Directeur régional) — Droit de regard en lecture seule, sans validation',
          ),
        ],
      },
      {
        number: '03',
        title: 'Chef de division — Contrôler, valider (VALIDE) ou révoquer (REVOQUE DV)',
        action: 'Menu Rapports et validation → Onglet En validation & Cloche « À traiter »',
        details: [
          'Seul le Chef de division (au niveau régional) dispose des boutons d’arbitrage sur les rapports aux statuts SOUMIS et CORRIGE de sa division (services provinciaux et service DCSP rattaché).',
          'Ouvrez le rapport en lecture détaillée (icône Œil), vérifiez les totaux et la cohérence des rubriques, puis cliquez sur Valider (statut VALIDE) pour alimenter immédiatement la consolidation et Power BI.',
          'En cas d’anomalie, cliquez sur Révoquer en renseignant un motif obligatoire : le rapport passe en REVOQUE DV et se déverrouille aussitôt chez le Chef de service pour correction.',
        ],
        figures: [
          fig(
            '18_division_validation.png',
            'Chef de division · Rapports et validation — Contrôle de complétude, validation officielle (VALIDE), révocation motivée (REVOQUE DV) et Total consolidé',
          ),
        ],
      },
      {
        number: '04',
        title: 'Exploiter la consolidation et le Reporting officiel Power BI sur votre périmètre',
        action: 'Menus Rapports et validation (Exports / Total consolidé) & Reporting officiel',
        details: [
          'Le Directeur régional et le Chef de division peuvent exporter le Total consolidé régional/division (Excel & PDF) dès que les rapports du périmètre sont validés ; le Directeur DCSP télécharge les exports officiels de son service DCSP dès sa validation.',
          'Dans Reporting officiel, consultez les 8 KPI DPA, les Indicateurs DPA, le Suivi des transmissions et utilisez le Studio Power BI multi-paramètres (Période, Année, Entre années 2024–2026) ainsi que les exports Excel BI et PDF.',
        ],
      },
    ],
    bestPractices: [
      'Directeur régional & Directeur DCSP : utilisez le tableau de bord et la consultation en lecture seule pour accompagner les Chefs de service avant la date limite, en gardant à l’esprit que la validation relève du Chef de division.',
      'Directeur régional : intégrez systématiquement le suivi du service frontalier DCSP rattaché à votre région dans vos points de coordination.',
      'Chef de division : validez les rapports conformes au fil de l’eau afin que le Directeur régional, le Directeur DCSP et la Direction centrale disposent d’un Reporting Power BI à jour en continu.',
    ],
  },

  service: {
    key: 'service',
    voletNumber: 'Volet 4',
    title: 'Chef de service vétérinaire (Provincial & Frontalier DCSP)',
    rolesLabel: 'CHEF_SERVICE',
    scopeSummary:
      'Périmètre strictement dédié à votre Service vétérinaire : 19 rubriques habilitées (Sections I, II, III, V, VI) pour un SV provincial/préfectoral, ou Section IV (Importation) pour un SV frontalier DCSP.',
    mission:
      'Saisir mensuellement avec exactitude les données d’activité de votre service grâce à la navigation guidée en cascade, sauvegarder vos brouillons, soumettre votre rapport à 100 %, corriger immédiatement en cas de révocation DV/DC et suivre vos résultats validés dans le Reporting Power BI.',
    keyModules: [
      'Tableau de bord (État mensuel et historique des rapports de votre service)',
      'Saisie mensuelle guidée en cascade (Section › Sous-section › Rubrique active complète)',
      'Rapports et validation (Suivi du statut et exports Excel/PDF disponibles dès validation)',
      'Reporting officiel Power BI (Analyses, Studio multi-paramètres & Exports dédiés à votre service)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.saisieCascade,
    steps: [
      {
        number: '01',
        title: 'Ouvrir la Saisie mensuelle et naviguer en cascade sans amalgame',
        action: 'Menu Saisie mensuelle → Bandeau Période → Section › Sous-section › Rubrique active',
        details: [
          'Vérifiez le mois et l’année sélectionnés dans le ruban supérieur, le nom exact de votre service et le statut du rapport (NON INTRODUIT, BROUILLON, SOUMIS, REVOQUE DV/DC, CORRIGE ou VALIDE).',
          'Cliquez sur la grande Section souhaitée (I · Marché local, II · Établissements, III · Transport, V · Exportation, VI · Laboratoire), puis utilisez les deux sélecteurs en cascade juste en dessous : « Sous-section » (ex. I.A · Établissements) et « Rubrique active » affichée avec son libellé complet (ex. I.A.1 · Contrôle des viandes rouges).',
          'Naviguez à tout moment avec les boutons Précédente / Suivante : la colonne Σ Total se recalcule automatiquement dès la saisie.',
        ],
        figures: [
          fig(
            '19_chef_saisie_cascade.png',
            'Chef de service provincial · Nouvelle navigation en cascade (Section › Sous-section › Rubrique active) et grille avec totaux automatiques Σ',
          ),
        ],
      },
      {
        number: '02',
        title: 'Contrôler votre avancement global via le Sommaire du canevas',
        action: 'Bouton « Sommaire » en haut à droite de la barre de progression',
        details: [
          'Cliquez sur « Sommaire » pour déplier la vue hiérarchique complète de toutes vos sections, sous-sections et rubriques habilitées avec leurs coches d’avancement.',
          'Enregistrez en brouillon aussi souvent que nécessaire durant le mois ; pour la rubrique I.D (Foyers TIAC), ajoutez une ligne par foyer constaté ou validez la rubrique à vide si aucun foyer n’est survenu.',
        ],
        figures: [
          fig(
            '20_chef_saisie_sommaire.png',
            'Chef de service · Panneau « Sommaire » déplié montrant la hiérarchie complète Section / Sous-section / Rubrique et les coches de complétude',
          ),
        ],
      },
      {
        number: '03',
        title: 'Saisie ciblée pour un Chef de service frontalier DCSP (Section IV — Importation)',
        action: 'Menu Saisie mensuelle → Section IV · Activités relatives à l’importation',
        details: [
          'Pour les 5 Services vétérinaires frontaliers DCSP, le canevas s’adapte automatiquement à la Section IV (Importation : Aliments pour animaux, PAOA, quantités contrôlées et non admises en kg avec sous-totaux automatiques Σ).',
          'Une fois la rubrique complétée (1 / 1 rubrique — 100 %), soumettez le rapport : votre Directeur DCSP et votre Directeur régional peuvent le consulter en droit de regard, et votre Chef de division procède à sa validation.',
        ],
        figures: [
          fig(
            '21_dcsp_saisie.png',
            'Chef de service frontalier DCSP · Saisie dédiée à la Section IV (Activités relatives à l’importation) avec sous-totaux automatiques Σ',
          ),
        ],
      },
      {
        number: '04',
        title: 'Soumettre à 100 %, corriger si révoqué (REVOQUE DV/DC) et exploiter votre Reporting BI',
        action: 'Complétude 100 % → Soumettre · Si révoqué → Corriger et Retransmettre (CORRIGE)',
        details: [
          'Lorsque toutes les rubriques habilitées atteignent 100 %, cliquez sur « Soumettre le rapport » : le dossier passe au statut SOUMIS (lecture seule) pour contrôle par le Chef de division.',
          'En cas de révocation (REVOQUE DV par le Chef de division ou REVOQUE DC par la Direction centrale), un bandeau rouge affiche le motif exact et déverrouille automatiquement la saisie : rectifiez les rubriques signalées puis cliquez sur « Retransmettre le rapport corrigé » (statut CORRIGE).',
          'Dès la validation officielle (VALIDE), les exports Excel/PDF du rapport se déverrouillent et vos chiffres alimentent instantanément votre espace Reporting officiel Power BI.',
        ],
      },
    ],
    bestPractices: [
      'Enregistrez régulièrement en brouillon au fil du mois sans attendre la fin de période.',
      'Vérifiez toujours les unités demandées (têtes, kg, tonnes, nombre d’actes) et la colonne Σ Total avant de cliquer sur Soumettre.',
      'En cas de mot de passe oublié, utilisez le lien « Mot de passe oublié ? » sur l’écran Connexion à e-Reporting.',
    ],
  },
};

export const REPORTING_MANUAL_SECTIONS: ReportingManualSection[] = [
  {
    id: 'scope',
    title: '1. Bandeau « Période et périmètre » & Ruban des 8 KPI (Tableau de bord BI)',
    subtitle:
      'Définit l’univers de données validées analysé simultanément sur les 4 onglets et dans les exports Excel / PDF.',
    items: [
      {
        label: 'Type de rapport (Mensuel / Annuel) & Historique 2024–2026',
        description:
          'En mode Mensuel, les 8 KPI comparent le mois sélectionné (M) au mois précédent (M-1). En mode Annuel, les données sont cumulées sur les 12 mois de l’année (N) et comparées à l’année précédente (N-1).',
      },
      {
        label: 'Comparer (Périmètre global / Régions / Services) & Filtre Rubriques',
        description:
          'L’en-tête affiche toujours le nom exact de votre périmètre (Service vétérinaire, Direction régionale ou Périmètre national 12 DR · 76 SV). Activez Comparer pour confronter plusieurs régions ou services côte à côte, ou dépliez « Rubriques » pour cibler certaines rubriques.',
      },
      {
        label: 'Ruban exécutif des 8 KPI clés DPA avec sparklines',
        description:
          'Affiche Contrôles PAOA (t), Saisies PAOA (t), Sorties contrôle, Éval. & Inspections II.A, Agréments II.B, Importations (t), Exportations (t) et Analyses PCPS avec tendance visuelle, valeur précédente, écart et variation maîtrisée. Cliquer sur une carte trace son évolution.',
      },
      {
        label: 'Graphiques sectoriels, classement territorial & cadence',
        description:
          'Complète le Tableau de bord BI avec la répartition par filière II.A, le classement automatique des Directions régionales / Services vétérinaires, la distribution des PV et la cadence mensuelle des transmissions.',
      },
    ],
    figures: [
      fig(
        '11_reporting_bi_kpi.png',
        'Reporting officiel · Onglet Tableau de bord BI — Bandeau Période & Périmètre, barre des 4 onglets et ruban des 8 KPI DPA avec sparklines',
      ),
    ],
  },
  {
    id: 'studio-bi',
    title: '2. Studio d’analyse multi-paramètres (Power BI)',
    subtitle:
      'Sélectionnez librement 1 à 8 paramètres d’une ou plusieurs sections pour les comparer sur la période, sur l’année ou entre années — Ensemble ou Séparément.',
    items: [
      {
        label: 'Filtrage en cascade (Section › Rubrique › Recherche) & Pré-sélections métier',
        description:
          'Choisissez une Section (I · Marché local à VI · Laboratoire), affinez par Rubrique ou recherchez par mot-clé, puis cochez 1 à 8 paramètres ou activez une pré-sélection métier en 1 clic.',
      },
      {
        label: '3 horizons temporels : Sur la période · Sur l’année · Entre années',
        description:
          '« Sur la période » compare M vs M-1 ; « Sur l’année » suit l’évolution mensuelle (Jan → Déc) ; « Entre années » compare directement plusieurs exercices (2024 vs 2025 vs 2026 sur 3, 5 ou 10 ans).',
      },
      {
        label: 'Disposition : Ensemble (Superposé) vs Séparément (Fiches)',
        description:
          '« Ensemble (Superposé) » rassemble tous les paramètres sur un même graphique. « Séparément (Fiches) » affiche une carte graphique indépendante par paramètre avec sa propre échelle verticale (indispensable quand les unités diffèrent : tonnes vs têtes vs sorties).',
      },
      {
        label: 'Formats visuels : Courbes · Histogramme · Tableau croisé',
        description:
          'Basculez entre courbes d’évolution et histogrammes groupés, et exploitez le tableau croisé comparatif (Paramètre × Périodes + Total + Variation) repris automatiquement dans Excel et PDF.',
      },
    ],
    figures: [
      fig(
        '12_reporting_studio_bi.png',
        'Reporting officiel · Studio d’analyse multi-paramètres (Power BI) en mode « Entre années · Ensemble (Superposé) » avec graphique et tableau croisé',
      ),
      fig(
        '13_reporting_studio_fiches.png',
        'Reporting officiel · Studio Power BI en mode « Séparément (Fiches) » affichant une carte graphique autonome par paramètre sélectionné',
      ),
      WORKFLOW_DIAGRAMS.studioPowerBi,
    ],
  },
  {
    id: 'other-tabs',
    title: '3. Onglets « Indicateurs DPA », « Suivi des transmissions » & « Détail par rubrique »',
    subtitle:
      'Du tableau officiel consolidé DPA jusqu’au contrôle opérationnel de la couverture et à l’exploration fine par rubrique.',
    items: [
      {
        label: 'Onglet « Indicateurs DPA »',
        description:
          'Restitue la synthèse officielle consolidée DPA (Actuel, Précédent, Écart, Variation), le compteur TIAC (foyers et personnes intoxiquées) et la matrice consolidée des établissements II.A & II.B.',
      },
      {
        label: 'Onglet « Suivi des transmissions »',
        description:
          'Mesure le taux exact de couverture par Direction régionale, la répartition des statuts (Validés, En validation, À corriger, Non transmis) et la liste des dossiers en attente.',
      },
      {
        label: 'Onglet « Détail par rubrique »',
        description:
          'Affiche chaque rubrique active et chaque ligne élémentaire du canevas ; un clic sur n’importe quel libellé renvoie instantanément sur sa courbe dans le Tableau de bord BI.',
      },
    ],
    figures: [
      fig(
        '14_reporting_dpa.png',
        'Reporting officiel · Onglet Indicateurs DPA — Synthèse officielle consolidée (Actuel, Précédent, Écart, Variation et bilan TIAC)',
      ),
      fig(
        '15_reporting_suivi.png',
        'Reporting officiel · Onglet Suivi des transmissions — Taux de couverture par région, répartition des statuts et cadence mensuelle',
      ),
      fig(
        '16_reporting_rubriques.png',
        'Reporting officiel · Onglet Détail par rubrique — Exploration détaillée des indicateurs élémentaires cliquables',
      ),
    ],
  },
  {
    id: 'exports',
    title: '4. Exports officiels synchronisés (Excel BI, PDF exécutif, E-mail & Partage)',
    subtitle:
      'Les fichiers téléchargés reflètent fidèlement votre périmètre, votre période et votre sélection dans le Studio Power BI.',
    items: [
      {
        label: 'Classeur Excel BI (.xlsx) — Prêt ordinateur & mobile',
        description:
          'Conçu sans blocage horizontal sur mobile, avec hauteurs de lignes auto-ajustées et graphiques vectoriels nets : 1) Tableau de bord BI (en-tête officiel au nom exact du service/région, 8 KPI, décisions & PV, 4 graphiques HD) ; 2) Analyse comparative (tableau croisé Power BI + graphiques séparés si mode Fiches) ; 3) Indicateurs DPA (indicateurs actifs groupés par section + totaux) ; 4) Synthèse par rubrique ; 5) Couverture ; 6) Évolution ; 7+) Onglets par rubrique.',
      },
      {
        label: 'Dossier exécutif PDF (.pdf)',
        description:
          'Document institutionnel prêt à imprimer ou diffuser : logos officiels ONSSA / e-Reporting, 8 cartes KPI colorées, graphiques combinés ou séparés selon le Studio Power BI, tableau croisé comparatif et synthèse active DPA.',
      },
      {
        label: 'Diffusion directe par E-mail & Partage en 1 clic',
        description:
          'Les boutons E-mail et Partager situés dans la bannière supérieure expédient directement le dossier PDF officiel sans quitter l’application.',
      },
    ],
  },
];
