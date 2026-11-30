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
    'Architecture territoriale nationale (12 DR · 12 Divisions · 71 SV territoriaux + 5 DCSP = 76 services) et cloisonnement RBAC des 6 profils',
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
    'Écran de connexion officiel VETRA | e-Reporting DPA (ONSSA) avec authentification sécurisée par profil',
    'screen',
  ),
  fig(
    '02_mot_de_passe_oublie.png',
    'Procédure « Mot de passe oublié » : réinitialisation automatique par e-mail ou transmission directe à l’Administrateur national',
    'screen',
  ),
];

export function mapUserRoleToManualProfile(
  role?: string | null,
): ManualProfileKey {
  switch (role) {
    case 'ADMIN_NATIONAL':
      return 'admin';
    case 'DIRECTION_CENTRALE':
      return 'central';
    case 'DIRECTEUR_REGIONAL':
    case 'CHEF_DIVISION':
      return 'regional';
    case 'CHEF_SERVICE':
    case 'DIRECTEUR_DCSP':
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
    actor: 'Chef de service / Directeur DCSP',
    tone: 'slate',
    description:
      'Aucune donnée n’a encore été enregistrée pour ce service sur le mois et l’année sélectionnés. Le service apparaît dans le suivi des retards.',
    editingAllowed: 'Ouvert à la création par le service habilité.',
    visibleInBi: 'Non comptabilisé dans les indicateurs validés.',
  },
  {
    code: 'BROUILLON',
    label: 'Brouillon en cours',
    actor: 'Chef de service / Directeur DCSP',
    tone: 'violet',
    description:
      'Saisie progressive par section, sous-section et rubrique avec sauvegardes intermédiaires libres. Les rubriques se débloquent séquentiellement jusqu’à 100 %.',
    editingAllowed: 'Modifiable librement par le Chef de service / Directeur DCSP.',
    visibleInBi:
      'Non inclus dans le Reporting officiel (visible uniquement dans le tableau de bord de suivi).',
  },
  {
    code: 'SOUMIS',
    label: 'Soumis à validation',
    actor: 'Chef de service → Chef de division / Direction centrale',
    tone: 'amber',
    description:
      'Toutes les rubriques habilitées sont complétées à 100 % et le rapport est transmis officiellement pour contrôle hiérarchique.',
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
      'Un contrôleur renvoie le rapport avec un motif obligatoire détaillant les anomalies à rectifier. L’origine (REVOQUE DV ou REVOQUE DC) est tracée dans l’historique.',
    editingAllowed:
      'Rouvert automatiquement en édition pour le Chef de service / Directeur DCSP concerné.',
    visibleInBi:
      'Exclu des indicateurs validés jusqu’à re-validation ; signalé dans la liste « À corriger ».',
  },
  {
    code: 'CORRIGE',
    label: 'Corrigé et retransmis',
    actor: 'Chef de service / Directeur DCSP',
    tone: 'blue',
    description:
      'Le service a appliqué les rectifications demandées suite au motif de révocation et a retransmis le rapport corrigé à sa hiérarchie.',
    editingAllowed: 'Verrouillé en lecture seule pendant la relecture.',
    visibleInBi: 'Prioritaire dans la cloche « À traiter » jusqu’à validation finale.',
  },
  {
    code: 'VALIDE',
    label: 'Validé officiellement',
    actor: 'Chef de division ou Direction centrale',
    tone: 'emerald',
    description:
      'Rapport contrôlé et définitivement approuvé. Il alimente instantanément la consolidation « Total des rapports » et le Reporting officiel Power BI.',
    editingAllowed:
      'Verrouillé définitivement (seule une révocation motivée REVOQUE DC ou DV peut le rouvrir).',
    visibleInBi:
      'Inclus intégralement dans les 8 KPI, courbes, graphiques Power BI, tableaux croisés et exports Excel/PDF.',
  },
];

export const PERMISSION_MATRIX: PermissionMatrixRow[] = [
  {
    capability: 'Périmètre des données',
    admin: 'National (12 DR · 76 SV)',
    central: 'National (12 DR · 76 SV)',
    regional: 'Région (SV + DCSP région)',
    division: 'Région (SV + DCSP région)',
    service: 'Service rattaché uniquement',
  },
  {
    capability: 'Tableau de bord & Carte du Maroc',
    admin: 'National complet',
    central: 'National complet',
    regional: 'Régional',
    division: 'Régional',
    service: 'Service uniquement',
  },
  {
    capability: 'Saisie mensuelle & Brouillon',
    admin: 'Consultation / support',
    central: 'Lecture seule',
    regional: 'Lecture seule',
    division: 'Lecture seule',
    service: 'Saisie complète (rubriques habilitées)',
  },
  {
    capability: 'Soumission & Retransmission (CORRIGE)',
    admin: 'Non requis',
    central: 'Non',
    regional: 'Non',
    division: 'Non',
    service: 'Oui (après 100 % des rubriques)',
  },
  {
    capability: 'Validation officielle (VALIDE)',
    admin: 'Supervision',
    central: 'Oui (niveau national)',
    regional: 'Supervision régionale',
    division: 'Oui (niveau régional)',
    service: 'Non',
  },
  {
    capability: 'Révocation motivée (REVOQUE)',
    admin: 'Supervision',
    central: 'Oui (REVOQUE DC)',
    regional: 'Suivi',
    division: 'Oui (REVOQUE DV)',
    service: 'Non (reçoit le motif et corrige)',
  },
  {
    capability: 'Consolidation « Total des rapports »',
    admin: 'Oui (National / DR)',
    central: 'Oui (National / DR)',
    regional: 'Oui (Région)',
    division: 'Oui (Région)',
    service: 'Exports individuels du service',
  },
  {
    capability: 'Reporting officiel (Power BI + Exports)',
    admin: 'National / Comparatif',
    central: 'National / Comparatif',
    regional: 'Régional / Comparatif SV',
    division: 'Régional / Comparatif SV',
    service: 'Périmètre de son service',
  },
  {
    capability: 'Manuel d’utilisation (Web, PDF & PPTX)',
    admin: 'Intégral (4 volets)',
    central: 'Intégral (4 volets)',
    regional: 'Volet Régional & BI uniquement',
    division: 'Volet Régional & BI uniquement',
    service: 'Volet Chef de service & BI uniquement',
  },
  {
    capability: 'Administration (Comptes, Structure, Droits)',
    admin: 'Accès complet exclusif',
    central: 'Non',
    regional: 'Non',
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
      'Paramétrer la structure territoriale, gérer le cycle de vie des comptes utilisateurs et des rôles, configurer les habilitations de rubriques par service, traiter les réinitialisations de mots de passe et superviser la plateforme.',
    keyModules: [
      'Administration — Organisation (12 DR & 12 Divisions)',
      'Administration — Référentiel des 76 Services (Provinciaux & DCSP)',
      'Administration — Comptes utilisateurs, rôles & périmètres',
      'Administration — Matrice des habilitations de rubriques par service',
      'Administration — Réinitialisations de mots de passe & Diagnostic messagerie',
      'Supervision nationale (Tableau de bord, Rapports & Reporting Power BI)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.gouvernance,
    steps: [
      {
        number: '01',
        title: 'Gérer l’organisation territoriale (12 Régions & 12 Divisions)',
        action: 'Menu Administration → Onglet Organisation',
        details: [
          'Consultez l’arborescence complète des 12 Directions régionales ONSSA et des 12 Divisions vétérinaires régionales.',
          'Créez ou renommez une Direction régionale ou une Division vétérinaire sans interrompre la saisie des services existants.',
          'Contrôlez le rattachement hiérarchique afin que chaque Directeur régional et Chef de division hérite automatiquement de tous les services de sa zone.',
        ],
        figures: [
          fig(
            '03_admin_organisation.png',
            'Administration · Onglet Organisation — Gestion des Directions régionales et Divisions vétérinaires',
          ),
        ],
      },
      {
        number: '02',
        title: 'Administrer le catalogue des 76 Services vétérinaires (Provinciaux & DCSP)',
        action: 'Menu Administration → Onglet Services',
        details: [
          'Visualisez les 71 Services vétérinaires provinciaux/préfectoraux et les 5 Services vétérinaires frontaliers DCSP.',
          'Lors de la création d’un service, renseignez son nom officiel, sa Division de rattachement et son type exact : PROVINCIAL (19 rubriques par défaut) ou FRONTALIER / DCSP (rubrique IV Importation).',
          'Évitez toute suppression d’un service possédant des rapports historiques : privilégiez le renommage ou la désactivation des comptes associés pour préserver l’historique interannuel (2024–2026).',
        ],
        figures: [
          fig(
            '04_admin_services.png',
            'Administration · Onglet Services — Création, typage (Provincial vs Frontalier DCSP) et rattachement à la Division',
          ),
        ],
      },
      {
        number: '03',
        title: 'Créer, modifier et contrôler les comptes utilisateurs',
        action: 'Menu Administration → Onglet Comptes',
        details: [
          'Renseignez le nom, prénom, e-mail professionnel, téléphone et rôle exact : ADMIN_NATIONAL, DIRECTION_CENTRALE, DIRECTEUR_REGIONAL, CHEF_DIVISION, DIRECTEUR_DCSP ou CHEF_SERVICE.',
          'Attribuez le périmètre de cloisonnement correspondant : National (Admin/DC), Région (DR), Division (Chef de division) ou Service précis (Chef de service / Directeur DCSP).',
          'Désactivez immédiatement un compte en cas de départ ou mutation tout en conservant la traçabilité complète des rapports antérieurs.',
        ],
        figures: [
          fig(
            '05_admin_comptes.png',
            'Administration · Onglet Comptes — Liste filtrable des comptes utilisateurs, rôles et statuts d’activation',
          ),
        ],
      },
      {
        number: '04',
        title: 'Configurer les habilitations de rubriques par service',
        action: 'Menu Administration → Onglet Habilitations',
        details: [
          'Personnalisez finement les rubriques actives pour chaque service vétérinaire (Sections I à VI) en cochant ou décochant chaque rubrique.',
          'Les rubriques désactivées disparaissent automatiquement de l’écran de saisie du Chef de service et sont exclues du calcul de complétude (100 %).',
          'Activez la rubrique IV (Importation) uniquement pour les postes frontaliers / DCSP ou services expressément mandatés.',
        ],
        figures: [
          fig(
            '07_admin_habilitations.png',
            'Administration · Onglet Habilitations — Matrice fine des rubriques autorisées par service vétérinaire',
          ),
        ],
      },
      {
        number: '05',
        title: 'Traiter les demandes de réinitialisation MDP & vérifier la messagerie',
        action: 'Menu Administration → Badge Réinitialisations & Onglet Messagerie',
        details: [
          'Le compteur ambre dans le menu latéral signale instantanément les demandes manuelles de réinitialisation de mot de passe formulées depuis l’écran de connexion.',
          'Depuis la fiche utilisateur, générez un mot de passe temporaire ou un lien sécurisé et transmettez-le au collaborateur.',
          'Utilisez l’onglet Diagnostic messagerie (SMTP / Resend) pour tester l’envoi automatique des notifications, alertes de révocation et rapports PDF par e-mail.',
        ],
        figures: [
          fig(
            '06_admin_reset_mdp.png',
            'Administration · Réinitialisation de mot de passe — Traitement des demandes en attente et génération sécurisée',
          ),
          fig(
            '08_admin_messagerie.png',
            'Administration · Messagerie & Diagnostic SMTP — Vérification de l’état d’envoi des e-mails officiels',
          ),
        ],
      },
    ],
    bestPractices: [
      'Contrôlez systématiquement le type (PROVINCIAL vs FRONTALIER) à la création d’un service afin d’appliquer immédiatement le bon jeu de rubriques DPA.',
      'Vérifiez quotidiennement le badge orange des réinitialisations MDP durant la semaine de clôture mensuelle pour éviter tout blocage terrain.',
      'Effectuez un test d’envoi dans l’onglet Messagerie après toute mise à jour de configuration SMTP afin de garantir la délivrabilité des exports PDF.',
    ],
  },

  central: {
    key: 'central',
    voletNumber: 'Volet 2',
    title: 'Direction centrale',
    rolesLabel: 'DIRECTION_CENTRALE',
    scopeSummary:
      'Vision nationale consolidée sur les 12 Directions régionales, 12 Divisions et 76 services vétérinaires (71 SV territoriaux + 5 DCSP).',
    mission:
      'Piloter la collecte mensuelle nationale sur la carte du Maroc, contrôler la qualité des rapports transmis, prononcer les validations ou révocations de niveau central (REVOQUE DC), produire le Total consolidé national et conduire les analyses décisionnelles Power BI.',
    keyModules: [
      'Tableau de bord national & Carte interactive des 12 Régions du Maroc',
      'Rapports et validation (Contrôle national, Validation, Révocation DC & Total consolidé)',
      'Saisie mensuelle (Consultation en lecture seule de chaque service)',
      'Reporting officiel Power BI (4 onglets, Studio multi-paramètres & Exports Excel/PDF)',
      'Manuel d’utilisation complet (Web, PDF & PowerPoint PPTX — 4 volets)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.cycleVie,
    steps: [
      {
        number: '01',
        title: 'Piloter l’avancement national et explorer la carte interactive du Maroc',
        action: 'Menu Tableau de bord → Période + Filtres Type & Carte régionale',
        details: [
          'Choisissez le mois et l’année dans le ruban de période supérieur puis filtrez si besoin par type de service (Tous, Provinciaux, Frontaliers DCSP).',
          'Observez instantanément les 5 compteurs de statuts (Non introduits, Brouillons, Soumis, Révoqués, Validés) et le taux global de validation.',
          'Cliquez directement sur une région de la carte interactive du Maroc pour afficher le détail de ses services vétérinaires, leur complétude et relancer les retards.',
        ],
        figures: [
          fig(
            '09_central_dashboard.png',
            'Direction centrale · Tableau de bord national — KPI de collecte, filtres et carte interactive des 12 DR',
          ),
          fig(
            '10_central_carte_regionale.png',
            'Direction centrale · Zoom sur une Direction régionale depuis la carte du Maroc — Suivi détaillé par service',
          ),
        ],
      },
      {
        number: '02',
        title: 'Contrôler les rapports, valider ou prononcer une révocation centrale (REVOQUE DC)',
        action: 'Menu Rapports et validation → Filtres Région / Statut & Cloche « À traiter »',
        details: [
          'Utilisez la cloche de notification en haut à droite pour accéder en un clic aux rapports SOUMIS ou CORRIGE en attente de contrôle.',
          'Ouvrez le rapport d’un service en lecture détaillée (icône Œil) pour vérifier les tonnages abattus/contrôlés, les établissements II.A/II.B, les foyers TIAC et les PV.',
          'Cliquez sur Valider pour officialiser le rapport (statut VALIDE), ou sur Révoquer en rédigeant un motif obligatoire : le rapport passe en REVOQUE DC et se rouvre aussitôt chez le Chef de service concerné (y compris si un rapport validé comporte une erreur ultérieurement détectée).',
        ],
        figures: [
          fig(
            '11_central_rapports.png',
            'Direction centrale · Rapports et validation — Barre « Total consolidé », jauge de complétude, validation et révocation DC',
          ),
        ],
      },
      {
        number: '03',
        title: 'Générer le « Total consolidé des rapports » (National ou par DR)',
        action: 'Menu Rapports et validation → Barre supérieure Total consolidé',
        details: [
          'Sélectionnez le périmètre voulu (National ou une Direction régionale précise) et vérifiez le compteur de rapports validés pris en compte.',
          'Exportez en 1 clic le classeur Excel consolidé (Rapport DPA nouveau canevas + Indicateurs DPA) ou le rapport consolidé PDF officiel aux couleurs ONSSA/DPA.',
          'Diffusez directement la consolidation par E-mail (PDF joint automatiquement) ou partage rapide vers la Direction Générale.',
        ],
      },
      {
        number: '04',
        title: 'Exploiter le Reporting officiel Power BI et les comparaisons interannuelles',
        action: 'Menu Reporting officiel → 4 onglets BI & Studio multi-paramètres',
        details: [
          'Basculez entre Mensuel (M vs M-1) et Annuel (cumul 12 mois N vs N-1 sur 2024, 2025, 2026) et activez Comparer → Régions ou Services pour confronter plusieurs entités côte à côte.',
          'Dans le Studio multi-paramètres Power BI, sélectionnez de 1 à 8 paramètres d’une ou plusieurs sections, choisissez l’horizon (Période, Année, Entre années) et alternez entre Ensemble (Superposé) et Séparément (Fiches individuelles).',
          'Téléchargez le classeur Excel BI complet (6+ onglets avec graphiques vectoriels et « Analyse comparative ») ou le dossier exécutif PDF.',
        ],
        figures: [
          fig(
            '12_central_reporting.png',
            'Direction centrale · Reporting officiel — Suivi annuel consolidé, couverture nationale et indicateurs clés DPA',
          ),
          fig(
            '20_central_reporting_2025.png',
            'Direction centrale · Reporting officiel interannuel — Bilan complet d’un exercice validé sur les 12 Directions régionales',
          ),
        ],
      },
    ],
    bestPractices: [
      'Formulez toujours un motif de révocation précis (code rubrique, ligne concernée et écart constaté) afin d’obtenir une correction immédiate en un seul aller-retour.',
      'Contrôlez l’onglet Suivi des transmissions dans Reporting officiel avant toute présentation pour connaître le pourcentage exact de services validés dans les chiffres.',
      'Activez le mode « Séparément (Fiches) » dans le Studio Power BI dès que vous croisez des paramètres d’unités différentes (ex. tonnes et nombre de sorties).',
    ],
  },

  regional: {
    key: 'regional',
    voletNumber: 'Volet 3',
    title: 'Direction régionale & Division vétérinaire',
    rolesLabel: 'DIRECTEUR_REGIONAL · CHEF_DIVISION',
    scopeSummary:
      'Périmètre strictement régional : tous les Services vétérinaires provinciaux/préfectoraux de votre région ainsi que le Service vétérinaire frontalier (DCSP) qui y est rattaché.',
    mission:
      'Coordonner la remontée mensuelle de tous les services de la région, relancer les retards, contrôler la cohérence technique des rapports transmis, prononcer la validation régionale (VALIDE) ou la révocation motivée (REVOQUE DV) et produire le Reporting Power BI régional.',
    keyModules: [
      'Tableau de bord régional (Suivi en temps réel des SV territoriaux & DCSP de la région)',
      'Rapports et validation (Contrôle technique, Validation, Révocation DV & Total consolidé régional)',
      'Saisie mensuelle (Consultation rubrique par rubrique d’un service de la région en lecture seule)',
      'Reporting officiel Power BI régional (KPI régionaux, Classement des services & Studio multi-paramètres)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.cycleVie,
    steps: [
      {
        number: '01',
        title: 'Suivre l’avancement mensuel de tous les services de votre région',
        action: 'Menu Tableau de bord → Période (Mois & Année)',
        details: [
          'Consultez immédiatement l’état de transmission de chaque service de votre région (provinciaux et service frontalier DCSP rattaché).',
          'Cliquez sur les compteurs Non introduits, Brouillons, Soumis, Révoqués ou Validés pour filtrer la liste et relancer rapidement les services retardataires.',
          'Le taux de couverture régional et la jauge de validation se mettent à jour en temps réel après chaque validation.',
        ],
        figures: [
          fig(
            '14_dr_dashboard.png',
            'Direction régionale · Tableau de bord filtré sur la région — Suivi des statuts, complétude et taux de validation régional',
          ),
        ],
      },
      {
        number: '02',
        title: 'Vérifier et valider les rapports soumis (Chef de division)',
        action: 'Menu Rapports et validation → Onglet En validation / Cloche « À traiter »',
        details: [
          'Repérez immédiatement via la cloche en haut à droite les rapports aux statuts SOUMIS ou CORRIGE nécessitant votre arbitrage.',
          'Ouvrez chaque rapport en lecture détaillée (icône Œil) pour contrôler les quantités contrôlées/saisies, les contrôles d’établissements II.A/II.B, les foyers TIAC et les PV dressés.',
          'Cliquez sur Valider si les données sont conformes : le rapport passe au statut VALIDE et alimente instantanément la consolidation régionale, nationale et le Reporting Power BI.',
        ],
        figures: [
          fig(
            '15_division_validation.png',
            'Chef de division · Rapports et validation — Vérification des rapports soumis, validation, révocation DV et Total consolidé',
          ),
        ],
      },
      {
        number: '03',
        title: 'Révoquer un rapport anomal avec motif traçable (REVOQUE DV)',
        action: 'Menu Rapports et validation → Bouton Révoquer + Motif obligatoire',
        details: [
          'En cas d’oubli ou d’incohérence chiffrée, cliquez sur Révoquer et saisissez un motif clair indiquant la rubrique et la correction attendue.',
          'Le rapport bascule en statut REVOQUE DV : le Chef de service voit apparaître votre motif exact en bandeau d’alerte rouge et son formulaire se déverrouille aussitôt.',
          'Dès que le service retransmet le rapport rectifié (statut CORRIGE), il revient dans votre file « À traiter » pour validation définitive.',
        ],
      },
      {
        number: '04',
        title: 'Consolider l’activité régionale et comparer vos services dans Power BI',
        action: 'Menus Rapports et validation (Total consolidé) & Reporting officiel',
        details: [
          'Dans Rapports et validation, exportez en 1 clic le Total consolidé régional (Excel DPA ou PDF institutionnel) ou envoyez-le par e-mail.',
          'Dans Reporting officiel, votre périmètre affiche automatiquement « Direction régionale · [Votre région] » avec le classement automatique de tous vos services vétérinaires.',
          'Activez Comparer → Services et utilisez le Studio Power BI multi-paramètres pour comparer l’activité de vos services sur le mois, sur l’année ou sur 2024–2026.',
        ],
      },
    ],
    bestPractices: [
      'Incluez systématiquement le suivi du service frontalier DCSP rattaché à votre Direction régionale dans vos relances mensuelles.',
      'Validez les rapports conformes dès réception au fil de l’eau afin de maintenir un Reporting Power BI régional et national à jour en continu.',
      'Utilisez l’onglet Indicateurs DPA et l’export Dossier exécutif PDF de Reporting officiel pour préparer directement vos réunions de coordination régionale.',
    ],
  },

  service: {
    key: 'service',
    voletNumber: 'Volet 4',
    title: 'Chef de service & Directeur DCSP',
    rolesLabel: 'CHEF_SERVICE · DIRECTEUR_DCSP',
    scopeSummary:
      'Périmètre strictement dédié à votre Service vétérinaire (19 rubriques habilitées pour un SV provincial/préfectoral ; rubrique IV Importation pour un Directeur DCSP).',
    mission:
      'Saisir mensuellement avec rigueur les données d’activité vétérinaire de votre service via la navigation guidée en cascade, enregistrer vos brouillons, soumettre votre rapport à 100 %, traiter rapidement toute révocation DV/DC et suivre vos propres performances dans le Reporting Power BI.',
    keyModules: [
      'Tableau de bord du service (État mensuel et historique des rapports)',
      'Saisie mensuelle guidée en cascade (Section › Sous-section › Rubrique complète)',
      'Rapports et validation (Suivi du statut, Exports Excel/PDF individuels, E-mail)',
      'Reporting officiel Power BI (Tableau de bord, Studio multi-paramètres & Exports dédiés à votre service)',
    ],
    workflowDiagram: WORKFLOW_DIAGRAMS.saisieCascade,
    steps: [
      {
        number: '01',
        title: 'Ouvrir la Saisie mensuelle et vérifier la période active',
        action: 'Menu Saisie mensuelle → Bandeau Période (Mois & Année)',
        details: [
          'Vérifiez le mois et l’année sélectionnés dans le ruban supérieur avant toute saisie.',
          'Contrôlez l’en-tête indiquant le nom officiel de votre service vétérinaire, le statut courant du rapport (NON INTRODUIT, BROUILLON, SOUMIS, REVOQUE DV/DC, CORRIGE ou VALIDE) et la barre de progression (ex. 19 / 19 rubriques — 100 %).',
          'Le canevas s’adapte automatiquement à vos habilitations : 19 rubriques (Sections I, II, III, V, VI) pour un SV provincial/préfectoral, ou Section IV (Importation) pour un Directeur DCSP.',
        ],
        figures: [
          fig(
            '16_chef_saisie_provincial.png',
            'Chef de service provincial · Écran de saisie mensuelle avec barre de progression, statut du rapport et sections habilitées',
          ),
          fig(
            '18_chef_saisie_dcsp.png',
            'Directeur DCSP · Formulaire ciblé automatiquement sur la Section IV (Contrôles à l’importation)',
          ),
        ],
      },
      {
        number: '02',
        title: 'Naviguer sans amalgame grâce au sélecteur en cascade (Section › Sous-section › Rubrique)',
        action: 'Barre des Sections → Sélecteur Sous-section › Rubrique active + Bouton Sommaire',
        details: [
          'Sélectionnez d’abord la grande Section (ex. I · Marché local, II · Établissements, III · Transport, V · Exportation, VI · Laboratoire).',
          'Utilisez les deux menus en cascade juste en dessous : choisissez la Sous-section (ex. I.A · Établissements) puis la Rubrique active affichée avec son libellé complet sans aucune troncature (ex. I.A.1 · Contrôle des viandes rouges).',
          'Utilisez les boutons Précédente / Suivante ou le bouton Sommaire (tiroir complet) pour visualiser l’avancement de toutes vos rubriques en un coup d’œil.',
        ],
        figures: [
          fig(
            '17_chef_saisie_canevas_dock.png',
            'Saisie mensuelle · Tiroir « Sommaire » du canevas permettant de vérifier l’état de complétude de chaque rubrique',
          ),
        ],
      },
      {
        number: '03',
        title: 'Saisir les chiffres, contrôler les totaux Σ et enregistrer en brouillon',
        action: 'Grille de saisie → Enregistrer brouillon / Valider la rubrique',
        details: [
          'Renseignez les champs numériques en respectant les unités indiquées (effectifs en têtes, tonnages en tonnes, nombre d’inspections ou de PV). La colonne Σ Total se calcule automatiquement sans risque d’erreur.',
          'Pour la rubrique I.D (Foyers TIAC), ajoutez une ligne par foyer constaté dans le mois ; en l’absence de foyer, laissez le tableau vide et validez directement la rubrique.',
          'Cliquez sur Enregistrer brouillon à tout moment pour sauvegarder votre travail, puis validez chaque rubrique séquentiellement jusqu’à 100 %.',
        ],
        figures: [
          fig(
            '19_chef_saisie_active.png',
            'Saisie active · Grille structurée avec totaux automatiques Σ, sauvegarde brouillon et boutons de navigation',
          ),
        ],
      },
      {
        number: '04',
        title: 'Soumettre le rapport à 100 % et télécharger vos justificatifs',
        action: 'Complétude 100 % → Bouton Soumettre le rapport → Menu Rapports et validation',
        details: [
          'Dès que toutes vos rubriques habilitées sont validées (100 %), cliquez sur Soumettre le rapport et confirmez la transmission.',
          'Le statut passe en SOUMIS et le formulaire passe en lecture seule le temps du contrôle par le Chef de division.',
          'Depuis Rapports et validation, exportez votre rapport individuel en Excel ou PDF officiel ou envoyez-le par e-mail.',
        ],
      },
      {
        number: '05',
        title: 'Corriger immédiatement un rapport révoqué (REVOQUE DV ou REVOQUE DC)',
        action: 'Menu Saisie mensuelle → Bandeau rouge du motif → Retransmettre (CORRIGE)',
        details: [
          'Si le Chef de division (REVOQUE DV) ou la Direction centrale (REVOQUE DC) renvoie votre rapport, un bandeau d’alerte rouge affiche le motif exact en haut de l’écran.',
          'Toutes vos rubriques sont déverrouillées : accédez directement à la rubrique mentionnée via le sélecteur en cascade, corrigez les chiffres et enregistrez.',
          'Cliquez ensuite sur « Retransmettre le rapport corrigé » : le rapport passe au statut CORRIGE et retourne aussitôt pour validation finale.',
        ],
      },
      {
        number: '06',
        title: 'Suivre l’activité de votre service dans le Reporting officiel Power BI',
        action: 'Menu Reporting officiel → Tableau de bord BI, Studio & Exports',
        details: [
          'Dès qu’un rapport est au statut VALIDE, ses chiffres alimentent automatiquement votre espace Reporting officiel (intitulé au nom exact de votre service vétérinaire).',
          'Comparez l’évolution de vos propres indicateurs sur le mois, sur l’année ou entre 2024, 2025 et 2026 grâce au Studio Power BI, puis exportez votre classeur Excel BI ou dossier PDF.',
        ],
      },
    ],
    bestPractices: [
      'Enregistrez en brouillon au fur et à mesure de la réception des données d’abattoirs, points de vente, établissements ou laboratoires.',
      'Relisez systématiquement la colonne Σ Total et les unités (tonnes vs têtes vs actes) avant la soumission définitive.',
      'En cas d’oubli de mot de passe, utilisez « Mot de passe oublié » sur l’écran de connexion : votre demande est traitée par e-mail ou relayée immédiatement à l’Administrateur national.',
    ],
  },
};

export const REPORTING_MANUAL_SECTIONS: ReportingManualSection[] = [
  {
    id: 'scope',
    title: '1. Bandeau « Période et périmètre »',
    subtitle:
      'Définit l’univers de données validées analysé simultanément sur les 4 onglets et dans les exports Excel / PDF.',
    items: [
      {
        label: 'Type de rapport (Mensuel / Annuel)',
        description:
          'En mode Mensuel, les KPI comparent le mois actif (M) au mois précédent (M-1). En mode Annuel, les données sont cumulées sur les 12 mois de l’année (N) et comparées à l’année précédente (N-1).',
      },
      {
        label: 'Année et Mois (historique pluriannuel)',
        description:
          'Permet de naviguer librement entre 2024, 2025, 2026 et les exercices suivants pour analyser une période précise ou l’ensemble d’une année.',
      },
      {
        label: 'Comparer (Périmètre global / Régions / Services)',
        description:
          'En « Périmètre global », l’en-tête affiche le nom exact de votre périmètre autorisé (Service vétérinaire, Direction régionale ou National). Les modes « Régions » et « Services » permettent de cocher plusieurs entités à comparer côte à côte.',
      },
      {
        label: 'Filtre Rubriques ciblées',
        description:
          'Dépliez le sélecteur « Rubriques » pour restreindre instantanément les indicateurs, graphiques et exports à une ou plusieurs rubriques précises du canevas.',
      },
    ],
    figures: [
      fig(
        '12_central_reporting.png',
        'Reporting officiel · Bandeau Période & Périmètre, sélecteur Mensuel/Annuel et boutons d’export Excel, PDF, E-mail et Partager',
      ),
    ],
  },
  {
    id: 'kpi-and-tabs',
    title: '2. Les 4 onglets décisionnels du Reporting officiel',
    subtitle:
      'Une lecture progressive allant des 8 KPI exécutifs DPA jusqu’au détail élémentaire de chaque rubrique.',
    items: [
      {
        label: 'Onglet « Tableau de bord BI »',
        description:
          'Affiche le ruban de 8 cartes KPI clés DPA (Quantités contrôlées PAOA, Saisies PAOA, Sorties de contrôle, Évaluations & Inspections II.A, Agréments II.B, Importations, Exportations, Analyses PCPS) avec sparklines et variations propres (« Nouveau », « > +999 % »). Cliquer sur une carte trace aussitôt son évolution.',
      },
      {
        label: 'Graphiques sectoriels, classement territorial & cadence',
        description:
          'Compare Évaluations vs Inspections par filière d’établissement (II.A), classe automatiquement les Directions régionales ou Services vétérinaires (triable par Volumes / Contrôles / Couverture %), détaille la répartition des Procès-verbaux (PV) et superpose la cadence des transmissions aux sorties de contrôle.',
      },
      {
        label: 'Onglet « Indicateurs DPA »',
        description:
          'Restitue le tableau officiel consolidé DPA (Actuel, Précédent, Écart, Variation), le bilan des foyers TIAC et la matrice consolidée des établissements agroalimentaires (II.A & II.B).',
      },
      {
        label: 'Onglets « Suivi des transmissions » & « Détail par rubrique »',
        description:
          '« Suivi des transmissions » indique le taux exact de couverture par DR et les dossiers en attente ou en correction. « Détail par rubrique » permet d’explorer chaque ligne active : un clic sur un indicateur ouvre sa courbe dans le Tableau de bord BI.',
      },
    ],
    figures: [
      fig(
        '20_central_reporting_2025.png',
        'Reporting officiel · Vue consolidée annuelle (couverture 100 %, indicateurs DPA et suivi par Direction régionale)',
      ),
    ],
  },
  {
    id: 'studio-bi',
    title: '3. Studio d’analyse multi-paramètres (Power BI)',
    subtitle:
      'Construisez vos propres analyses comparatives en sélectionnant librement un ou plusieurs paramètres sur une période, sur l’année ou entre années.',
    items: [
      {
        label: 'Filtrage en cascade (Section › Rubrique › Recherche)',
        description:
          'Choisissez une Section (I · Marché local à VI · Laboratoire), affinez par Rubrique ou tapez un mot-clé pour isoler instantanément les paramètres souhaités.',
      },
      {
        label: 'Multi-sélection (1 à 8 paramètres) & Pré-sélections métier',
        description:
          'Cochez de 1 à 8 paramètres (d’une même section ou de sections différentes) ou activez une pré-sélection rapide (ex. Viandes rouges, Contrôles & Saisies PAOA, Évaluations vs Inspections II.A, Import vs Export).',
      },
      {
        label: '3 horizons temporels : Sur la période · Sur l’année · Entre années',
        description:
          '« Sur la période » confronte la période active à la précédente ; « Sur l’année » suit les 12 mois (Jan → Déc) ; « Entre années » compare plusieurs exercices côte à côte sur 3, 5 ou 10 ans (ex. 2024 vs 2025 vs 2026).',
      },
      {
        label: 'Disposition : Ensemble (Superposé) vs Séparément (Fiches)',
        description:
          '« Ensemble (Superposé) » rassemble toutes les séries sur un seul graphique pour une comparaison directe. « Séparément (Fiches) » déploie une carte dédiée par paramètre avec sa propre échelle verticale (indispensable quand les unités diffèrent : tonnes vs têtes vs sorties).',
      },
      {
        label: 'Visualisations : Courbes · Histogramme · Tableau croisé',
        description:
          'Alternez entre courbes d’évolution et histogrammes groupés, et exploitez le tableau croisé comparatif (Paramètre × Périodes + Total + Variation) synchronisé avec les exports.',
      },
    ],
    figures: [WORKFLOW_DIAGRAMS.studioPowerBi],
  },
  {
    id: 'exports',
    title: '4. Exports officiels synchronisés (Excel BI, PDF exécutif, E-mail & Partage)',
    subtitle:
      'Tous les documents générés reprennent exactement votre périmètre, votre période et vos choix du Studio Power BI.',
    items: [
      {
        label: 'Classeur Excel BI (.xlsx) — Prêt ordinateur & mobile',
        description:
          'Conçu sans blocage de défilement horizontal, avec hauteurs de lignes auto-ajustées et graphiques vectoriels haute définition : 1) Tableau de bord BI (en-tête officiel au nom exact du service/région, 8 KPI, décisions & PV, 4 graphiques HD) ; 2) Analyse comparative (tableau croisé des paramètres Power BI + graphiques séparés en mode Fiches) ; 3) Indicateurs DPA (indicateurs actifs groupés par section + totaux) ; 4) Synthèse par rubrique ; 5) Couverture ; 6) Évolution ; 7+) Onglets par rubrique.',
      },
      {
        label: 'Dossier exécutif PDF (.pdf)',
        description:
          'Document institutionnel prêt à imprimer ou diffuser : logos officiels ONSSA/DPA, cartes KPI colorées, graphiques combinés ou en fiches selon votre sélection Power BI, tableau croisé comparatif, analyses sectorielles et synthèse active des indicateurs DPA.',
      },
      {
        label: 'Diffusion directe par E-mail & Partage rapide',
        description:
          'Les boutons E-mail et Partager dans la barre supérieure permettent d’envoyer directement le dossier PDF officiel à un ou plusieurs destinataires sans quitter la plateforme.',
      },
    ],
  },
];
