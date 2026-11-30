export type ManualProfileKey = 'admin' | 'central' | 'regional' | 'service';

export type ManualStep = {
  number: string;
  title: string;
  action: string;
  details: string[];
};

export type ManualProfileGuide = {
  key: ManualProfileKey;
  title: string;
  rolesLabel: string;
  scopeSummary: string;
  mission: string;
  keyModules: string[];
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
};

export function mapUserRoleToManualProfile(role?: string | null): ManualProfileKey {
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

export function allowedManualProfiles(role?: string | null): ManualProfileKey[] {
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
      'Aucune donnée n’a encore été enregistrée pour ce service sur le mois et l’année sélectionnés.',
    editingAllowed: 'Ouvert à la création par le service habilité.',
    visibleInBi: 'Non comptabilisé dans les indicateurs validés.',
  },
  {
    code: 'BROUILLON',
    label: 'Brouillon en cours',
    actor: 'Chef de service / Directeur DCSP',
    tone: 'violet',
    description:
      'Saisie en cours avec sauvegardes intermédiaires. Les rubriques se débloquent séquentiellement jusqu’à 100 % d’avancement.',
    editingAllowed: 'Modifiable librement par le Chef de service / Directeur DCSP.',
    visibleInBi: 'Non inclus dans le Reporting officiel (suivi uniquement dans le tableau de bord).',
  },
  {
    code: 'SOUMIS',
    label: 'Soumis à validation',
    actor: 'Chef de service → Chef de division / Direction centrale',
    tone: 'amber',
    description:
      'Toutes les rubriques habilitées sont complètes et le rapport est transmis officiellement pour contrôle hiérarchique.',
    editingAllowed: 'Verrouillé en lecture seule pour le service émetteur.',
    visibleInBi: 'Compté dans les rapports transmis (onglet Suivi des transmissions), en attente de validation.',
  },
  {
    code: 'REVOQUE DV / DC',
    label: 'Révoqué pour correction',
    actor: 'Chef de division (DV) ou Direction centrale (DC)',
    tone: 'rose',
    description:
      'Un contrôleur renvoie le rapport avec un motif obligatoire expliquant les anomalies ou pièces à rectifier. L’origine exacte (DV ou DC) est tracée.',
    editingAllowed: 'Rouvert automatiquement en édition pour le Chef de service concerné.',
    visibleInBi: 'Exclu des chiffres validés jusqu’à nouvelle validation ; signalé dans les rapports à corriger.',
  },
  {
    code: 'CORRIGE',
    label: 'Corrigé et retransmis',
    actor: 'Chef de service / Directeur DCSP',
    tone: 'blue',
    description:
      'Le service a appliqué les rectifications demandées suite à une révocation et a retransmis le rapport au niveau hiérarchique.',
    editingAllowed: 'Verrouillé en lecture seule pendant la relecture.',
    visibleInBi: 'Visible dans la file « À traiter » jusqu’à validation finale.',
  },
  {
    code: 'VALIDE',
    label: 'Validé officiellement',
    actor: 'Chef de division ou Direction centrale',
    tone: 'emerald',
    description:
      'Rapport contrôlé et définitivement approuvé. Il alimente instantanément la consolidation et le Reporting officiel Power BI.',
    editingAllowed: 'Verrouillé (seule une révocation motivée par la Direction centrale ou le Chef de division peut le rouvrir).',
    visibleInBi: 'Inclus intégralement dans tous les KPI, graphiques, tableaux croisés et exports Excel/PDF.',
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
    capability: 'Tableau de bord & Carte',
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
    title: 'Administrateur national',
    rolesLabel: 'ADMIN_NATIONAL',
    scopeSummary: 'Périmètre national complet : 12 Directions régionales, 12 Divisions vétérinaires, 71 SV territoriaux et 5 SV frontaliers DCSP (76 services).',
    mission:
      'Paramétrer la structure territoriale, gérer le cycle de vie des comptes utilisateurs, configurer les habilitations de rubriques par service et garantir la continuité opérationnelle et sécuritaire de la plateforme.',
    keyModules: [
      'Administration — Organisation & Structure territoriale',
      'Administration — Comptes utilisateurs & Rôles',
      'Administration — Matrice des habilitations par rubrique',
      'Administration — Réinitialisation de mots de passe & Messagerie',
      'Tableau de bord, Rapports & Reporting officiel (supervision nationale)',
    ],
    steps: [
      {
        number: '01',
        title: 'Gérer la structure territoriale (Régions, Divisions, Services)',
        action: 'Menu Administration → Onglet Organisation',
        details: [
          'Consultez les 12 Directions régionales, les 12 Divisions vétérinaires et les 76 services vétérinaires officiels (71 provinciaux/préfectoraux et 5 frontaliers DCSP).',
          'Créez ou renommez un service en précisant impérativement son type : PROVINCIAL (marché local, établissements, transport, export, laboratoire) ou FRONTALIER (DCSP — importation).',
          'Rattachez chaque service à sa Division vétérinaire régionale afin que le Directeur régional et le Chef de division en héritent automatiquement dans leur périmètre.',
        ],
      },
      {
        number: '02',
        title: 'Créer et administrer les comptes utilisateurs',
        action: 'Menu Administration → Onglet Utilisateurs',
        details: [
          'Créez chaque compte avec nom, prénom, adresse e-mail professionnelle, téléphone et rôle exact (ADMIN_NATIONAL, DIRECTION_CENTRALE, DIRECTEUR_REGIONAL, CHEF_DIVISION, DIRECTEUR_DCSP, CHEF_SERVICE).',
          'Associez le périmètre cohérent : aucun rattachement spécifique pour Direction centrale / Admin ; Région pour Directeur régional ; Division pour Chef de division ; Service précis (et Région parente pour Directeur DCSP) pour Chef de service.',
          'Activez ou désactivez un compte instantanément en cas de mutation ou départ, sans jamais perdre l’historique d’audit des rapports déjà saisis ou validés.',
        ],
      },
      {
        number: '03',
        title: 'Configurer les habilitations de rubriques par service',
        action: 'Menu Administration → Onglet Habilitations / Droits par service',
        details: [
          'Par défaut, un service PROVINCIAL dispose des 19 rubriques (sections I, II, III, V et VI, hors rubrique IV) et un service FRONTALIER (DCSP) dispose de la rubrique IV (Contrôles à l’importation).',
          'Activez ou désactivez finement chaque rubrique selon la réalité opérationnelle d’un service : les rubriques désactivées sont automatiquement masquées en saisie et exclues du calcul de complétude.',
          'Si une nouvelle rubrique est activée sur un service ayant déjà commencé un brouillon, les étapes déjà complétées restent préservées sans perte de données.',
        ],
      },
      {
        number: '04',
        title: 'Traiter les demandes de réinitialisation et surveiller la messagerie',
        action: 'Menu Administration → Badge orange / Réinitialisations & Diagnostic e-mail',
        details: [
          'Un compteur ambre dans la barre latérale et la cloche de notification signale les demandes manuelles de réinitialisation de mot de passe en attente.',
          'Depuis la fiche d’un utilisateur, générez un lien sécurisé ou un mot de passe temporaire : si la messagerie SMTP/Resend est active, l’e-mail part automatiquement ; sinon, copiez la valeur pour transmission sécurisée.',
          'Utilisez le panneau Diagnostic messagerie pour vérifier l’état de l’envoi des notifications et rapports par e-mail.',
        ],
      },
      {
        number: '05',
        title: 'Superviser les remontées et le Reporting officiel national',
        action: 'Menus Tableau de bord, Rapports et validation, Reporting officiel',
        details: [
          'Suivez la couverture nationale mois par mois sur la carte du Maroc et dans les indicateurs de statuts.',
          'Contrôlez la cohérence des consolidations nationales (« Total des rapports ») et vérifiez les exports Power BI Excel et PDF.',
        ],
      },
    ],
    bestPractices: [
      'Ne supprimez jamais un service ayant déjà transmis des rapports : renommez-le ou désactivez les comptes associés afin de préserver la traçabilité pluriannuelle.',
      'Vérifiez toujours le type (PROVINCIAL vs FRONTALIER) lors de la création d’un nouveau service afin d’appliquer immédiatement le bon jeu de rubriques.',
      'Contrôlez régulièrement le badge des demandes de réinitialisation pour éviter tout blocage d’un Chef de service en période de clôture mensuelle.',
    ],
  },

  central: {
    key: 'central',
    title: 'Direction centrale',
    rolesLabel: 'DIRECTION_CENTRALE',
    scopeSummary: 'Vision nationale consolidée sur les 12 Directions régionales et les 76 services vétérinaires (provinciaux et frontaliers DCSP).',
    mission:
      'Piloter la collecte mensuelle nationale, assurer le contrôle qualité et la validation finale des rapports, arbitrer les révocations de niveau central et produire les analyses décisionnelles officielles de la DPA.',
    keyModules: [
      'Tableau de bord national & Carte interactive du Maroc',
      'Rapports et validation (Contrôle national, Validation, Révocation DC, Consolidation)',
      'Saisie mensuelle (Consultation en lecture seule de chaque service)',
      'Reporting officiel (Studio Power BI multi-paramètres & Exports Excel/PDF)',
    ],
    steps: [
      {
        number: '01',
        title: 'Piloter l’avancement national depuis le Tableau de bord',
        action: 'Menu Tableau de bord → Ruban de période + Filtres Type & Région',
        details: [
          'Sélectionnez le mois et l’année dans le ruban de période supérieur.',
          'Filtrez par type de service (Tous, Provinciaux, Frontaliers DCSP) ou par Direction régionale pour isoler immédiatement les zones en retard.',
          'Cliquez sur l’une des cartes KPI (Non introduits, Brouillons, Soumis, Validés, Révoqués) ou directement sur une région de la carte interactive pour afficher les services correspondants.',
        ],
      },
      {
        number: '02',
        title: 'Contrôler, valider ou révoquer les rapports (niveau central)',
        action: 'Menu Rapports et validation → Filtres Région / Statut',
        details: [
          'Repérez rapidement les rapports soumis ou corrigés grâce à la cloche de notification en haut à droite (« À traiter »).',
          'Ouvrez un rapport en lecture détaillée (icône Œil) pour vérifier la cohérence des tonnages, des sorties de contrôle, des établissements II.A/II.B et des foyers TIAC.',
          'Cliquez sur Valider pour officialiser le rapport (statut VALIDE), ou sur Révoquer en saisissant un motif explicite : le rapport passe alors en statut REVOQUE DC et se rouvre automatiquement chez le Chef de service.',
        ],
      },
      {
        number: '03',
        title: 'Générer la consolidation nationale (« Total des rapports »)',
        action: 'Menu Rapports et validation → Barre de consolidation en haut de liste',
        details: [
          'Choisissez le périmètre (National ou une Direction régionale précise) et vérifiez le nombre de rapports validés pris en compte.',
          'Téléchargez le classeur Excel consolidé (2 feuilles : Rapport DPA nouveau canevas + Indicateurs DPA) ou le rapport consolidé PDF officiel avec logos ONSSA/DPA.',
          'Les totaux et taux calculés (rubriques chiffrées, TIAC en ligne, établissements II.A/II.B) sont automatiquement recalculés à l’échelle consolidée.',
        ],
      },
      {
        number: '04',
        title: 'Conduire des analyses décisionnelles dans le Reporting officiel',
        action: 'Menu Reporting officiel → Studio Power BI & Comparaisons',
        details: [
          'Comparez plusieurs Directions régionales ou services côte à côte en activant Comparer → Régions ou Services.',
          'Utilisez le Studio d’analyse multi-paramètres (Power BI) pour croiser 1 à 8 indicateurs sur la période, sur l’année ou entre années (2024, 2025, 2026).',
          'Exportez le classeur BI Excel complet (avec graphiques vectoriels et tableau croisé) ou le dossier exécutif PDF, ou envoyez-le directement par e-mail aux décideurs.',
        ],
      },
    ],
    bestPractices: [
      'Privilégiez des motifs de révocation précis (rubrique, ligne et valeur attendue) afin que le Chef de service corrige en un seul aller-retour.',
      'Avant toute réunion de direction, vérifiez l’onglet Suivi des transmissions dans Reporting officiel pour connaître le taux exact de couverture des données consolidées.',
      'Utilisez le mode Séparément (Fiches) dans le studio Power BI dès que vous comparez des paramètres d’unités différentes (ex. tonnes vs nombre de sorties).',
    ],
  },

  regional: {
    key: 'regional',
    title: 'Direction régionale & Division vétérinaire',
    rolesLabel: 'DIRECTEUR_REGIONAL · CHEF_DIVISION',
    scopeSummary: 'Périmètre régional complet : tous les Services vétérinaires provinciaux/préfectoraux de la région ainsi que le Service vétérinaire frontalier (DCSP) rattaché à la région.',
    mission:
      'Coordonner la remontée mensuelle de tous les services de la région, vérifier la qualité technique des chiffres soumis, valider ou demander correction (Chef de division) et piloter la performance sanitaire régionale (Directeur régional).',
    keyModules: [
      'Tableau de bord régional & Suivi des services de la région',
      'Rapports et validation (Vérification, Validation, Révocation DV, Consolidation régionale)',
      'Saisie mensuelle (Relecture rubrique par rubrique d’un service de la région)',
      'Reporting officiel régional (Power BI & Classement des services de la région)',
    ],
    steps: [
      {
        number: '01',
        title: 'Suivre les délais de remontée des services de la région',
        action: 'Menu Tableau de bord → Sélection du mois et de l’année',
        details: [
          'Visualisez immédiatement combien de services de votre région (provinciaux et DCSP) sont en statut Non introduit, Brouillon, Soumis, Révoqué ou Validé.',
          'Cliquez sur les cartes KPI pour filtrer la liste des services en retard et relancer les Chefs de service concernés avant la date limite.',
          'Le taux de validation régional s’actualise en temps réel après chaque validation.',
        ],
      },
      {
        number: '02',
        title: 'Vérifier et valider les rapports soumis (Chef de division)',
        action: 'Menu Rapports et validation → Rapports en statut SOUMIS ou CORRIGE',
        details: [
          'Utilisez la cloche de notification en haut à droite pour filtrer instantanément les rapports qui attendent votre décision.',
          'Consultez le détail du rapport (toutes les sections habilitées, totaux automatiques, TIAC et PV dressés) avant de trancher.',
          'Si le rapport est conforme, cliquez sur Valider : le rapport passe en statut VALIDE et alimente aussitôt les tableaux régionaux et nationaux.',
        ],
      },
      {
        number: '03',
        title: 'Révoquer un rapport incomplet ou incohérent (REVOQUE DV)',
        action: 'Menu Rapports et validation → Bouton Révoquer + Motif obligatoire',
        details: [
          'En cas d’anomalie (ex. oubli de saisies, écart inhabituel sur les abattages ou contrôle II.A), cliquez sur Révoquer et rédigez un motif clair.',
          'Le statut passe en REVOQUE DV : le Chef de service voit un bandeau d’alerte avec votre motif exact et peut modifier immédiatement son rapport.',
          'Dès que le service retransmet le rapport (statut CORRIGE), vous êtes notifié pour effectuer la validation définitive.',
        ],
      },
      {
        number: '04',
        title: 'Consolider et analyser l’activité régionale (Directeur régional & Chef de division)',
        action: 'Menus Rapports et validation (Consolidation) & Reporting officiel',
        details: [
          'Depuis Rapports et validation, exportez la consolidation régionale (« Total des rapports ») en Excel ou PDF pour les comptes rendus de la Direction régionale.',
          'Dans Reporting officiel, le périmètre affiche automatiquement « Direction régionale · [Nom de votre région] » et propose le classement comparatif de tous les services vétérinaires de la région.',
          'Utilisez Comparer → Services pour confronter deux ou plusieurs services de la région sur un même indicateur ou via le Studio Power BI multi-paramètres.',
        ],
      },
    ],
    bestPractices: [
      'N’oubliez pas de suivre aussi le service frontalier DCSP rattaché à votre région : il apparaît automatiquement dans votre tableau de bord et votre consolidation.',
      'Validez les rapports au fil de l’eau plutôt qu’en fin de mois afin que le Reporting officiel régional et national reste à jour en continu.',
      'Utilisez l’onglet Indicateurs DPA dans Reporting officiel pour disposer en un clin d’œil de la synthèse régionale prête pour vos présentations.',
    ],
  },

  service: {
    key: 'service',
    title: 'Chef de service & Directeur DCSP',
    rolesLabel: 'CHEF_SERVICE · DIRECTEUR_DCSP',
    scopeSummary: 'Périmètre strictement dédié à votre Service vétérinaire (19 rubriques par défaut pour un SV provincial/préfectoral ; rubrique IV Importation pour un Directeur DCSP).',
    mission:
      'Saisir mensuellement avec exactitude les données d’activité vétérinaire de son service, valider séquentiellement chaque rubrique habilitée, transmettre le rapport à la hiérarchie, corriger rapidement en cas de révocation et suivre ses propres indicateurs dans le Reporting officiel.',
    keyModules: [
      'Tableau de bord (État des rapports du service sur la période)',
      'Saisie mensuelle (Formulaire guidé en cascade Section › Sous-section › Rubrique)',
      'Rapports et validation (Suivi du statut, Exports Excel/PDF individuels, Envoi e-mail)',
      'Reporting officiel (Analyses Power BI dédiées au périmètre du service)',
    ],
    steps: [
      {
        number: '01',
        title: 'Choisir la période et ouvrir la Saisie mensuelle',
        action: 'Menu Saisie mensuelle → Ruban de période (Mois & Année)',
        details: [
          'Vérifiez le mois et l’année sélectionnés dans le bandeau de période avant de commencer la saisie.',
          'Le nom complet de votre service et le statut courant du rapport (NON INTRODUIT, BROUILLON, SOUMIS, REVOQUE DV/DC, CORRIGE ou VALIDE) s’affichent en tête d’écran.',
          'La barre de progression indique en temps réel le nombre de rubriques complétées et le pourcentage d’avancement.',
        ],
      },
      {
        number: '02',
        title: 'Naviguer facilement dans les sections, sous-sections et rubriques',
        action: 'Barre des Sections → Sélecteur en cascade Sous-section › Rubrique active',
        details: [
          'Cliquez sur la section principale souhaitée (ex. I · Marché local, II · Établissements, III · Transport, V · Exportation, VI · Laboratoire — ou IV · Importation pour un service DCSP).',
          'Utilisez le sélecteur en cascade juste en dessous pour choisir directement la Sous-section (ex. I.A · Établissements) puis la Rubrique active affichée avec son intitulé complet (ex. I.A.1 · Contrôle des viandes rouges).',
          'Utilisez les boutons Précédente / Suivante ou le bouton Sommaire pour parcourir rapidement l’ensemble des rubriques habilitées.',
        ],
      },
      {
        number: '03',
        title: 'Saisir les chiffres, enregistrer un brouillon et progresser étape par étape',
        action: 'Grille de saisie → Boutons Enregistrer brouillon / Valider la rubrique',
        details: [
          'Saisissez les valeurs numériques demandées (chiffres entiers, quantités en tonnes ou nombres d’actes). Les colonnes Total (Σ) et indicateurs dérivés sont calculés automatiquement.',
          'Pour la rubrique I.D (Foyers TIAC), ajoutez autant de lignes que de foyers enregistrés durant le mois ; si aucun foyer n’est survenu, laissez la table vide et validez la rubrique.',
          'Cliquez sur Enregistrer en brouillon à tout moment pour sauvegarder votre travail en cours, puis validez chaque rubrique pour débloquer la suivante jusqu’à atteindre 100 %.',
        ],
      },
      {
        number: '04',
        title: 'Soumettre le rapport mensuel à la hiérarchie',
        action: 'Une fois 100 % complété → Bouton Soumettre le rapport',
        details: [
          'Lorsque toutes les rubriques habilitées sont cochées (100 %), cliquez sur Soumettre le rapport et confirmez l’envoi dans la fenêtre de validation.',
          'Le rapport passe au statut SOUMIS et bascule automatiquement en lecture seule pour garantir l’intégrité des données pendant le contrôle.',
          'Vous pouvez immédiatement télécharger votre rapport individuel en Excel ou PDF depuis Rapports et validation.',
        ],
      },
      {
        number: '05',
        title: 'Corriger un rapport révoqué (REVOQUE DV ou REVOQUE DC)',
        action: 'Menu Saisie mensuelle → Bandeau d’alerte rouge + Bouton Retransmettre (CORRIGE)',
        details: [
          'Si le Chef de division (REVOQUE DV) ou la Direction centrale (REVOQUE DC) renvoie votre rapport, un bandeau d’alerte s’affiche en haut de l’écran avec le motif précis de la révocation.',
          'La saisie est automatiquement déverrouillée : accédez directement aux rubriques concernées, corrigez les valeurs erronées et enregistrez.',
          'Cliquez ensuite sur Retransmettre le rapport corrigé : le statut passe en CORRIGE et retourne immédiatement pour validation finale.',
        ],
      },
      {
        number: '06',
        title: 'Exploiter le Reporting officiel sur votre propre service',
        action: 'Menu Reporting officiel → Tableau de bord BI & Exports',
        details: [
          'Dès que vos rapports sont validés, consultez l’évolution mensuelle et interannuelle (2024–2026) des activités de votre service dans Reporting officiel.',
          'L’en-tête et les exports affichent explicitement le nom officiel de votre service vétérinaire (avec graphiques Power BI et synthèses DPA prêtes à l’impression).',
        ],
      },
    ],
    bestPractices: [
      'Enregistrez régulièrement en brouillon durant le mois dès que vous recevez les chiffres des abattoirs, points de vente ou laboratoires.',
      'Vérifiez toujours les totaux automatiques (Σ) et les unités (tonnes vs têtes vs nombre d’actes) avant de cliquer sur Soumettre.',
      'En cas de mot de passe oublié, utilisez le lien de réinitialisation sur l’écran de connexion : votre demande est soit traitée immédiatement par e-mail, soit transmise à l’Administrateur national.',
    ],
  },
};

export const REPORTING_MANUAL_SECTIONS: ReportingManualSection[] = [
  {
    id: 'scope',
    title: '1. Bandeau « Période et périmètre »',
    subtitle: 'Définit l’univers de données analysé sur l’ensemble des 4 onglets et dans les exports Excel/PDF.',
    items: [
      {
        label: 'Type de rapport (Mensuel / Annuel)',
        description:
          'En mode Mensuel, les KPI comparent le mois sélectionné (M) au mois précédent (M-1). En mode Annuel, les données sont cumulées sur les 12 mois de l’année (N) et comparées à l’année précédente (N-1).',
      },
      {
        label: 'Année et Mois',
        description:
          'Permet de remonter librement sur les exercices historiques (2024, 2025, 2026 et suivants) afin d’analyser une période précise ou l’ensemble d’une année.',
      },
      {
        label: 'Comparer (Périmètre global / Régions / Services)',
        description:
          'En « Périmètre global », l’analyse consolide tout votre périmètre autorisé (nom exact du service, Direction régionale ou périmètre national). Les modes « Régions » et « Services » permettent de cocher plusieurs entités à confronter côte à côte.',
      },
      {
        label: 'Filtre Rubriques',
        description:
          'Dépliez « Rubriques » pour limiter l’analyse et les exports à une ou plusieurs rubriques ciblées du canevas (ex. uniquement I.A.1 et II.A).',
      },
    ],
  },
  {
    id: 'kpi-and-tabs',
    title: '2. Les 4 pages du Reporting officiel',
    subtitle: 'Une architecture décisionnelle claire passant de la vue exécutive au détail par rubrique.',
    items: [
      {
        label: 'Onglet « Tableau de bord BI »',
        description:
          'Affiche le ruban des 8 KPI clés DPA (Quantités contrôlées PAOA, Saisies PAOA, Sorties de contrôle, Évaluations & Inspections II.A, Agréments II.B, Importations, Exportations, Analyses PCPS) avec mini-courbes de tendance (sparklines) et variations propres (« Nouveau », « > +999 % »). Cliquer sur un KPI met à jour la courbe d’évolution.',
      },
      {
        label: 'Graphiques sectoriels, classement territorial & cadence',
        description:
          'Présente les contrôles par filière d’établissement (Évaluations vs Inspections II.A), le classement automatique par Direction régionale (ou par Service vétérinaire) triable par Volumes / Contrôles / Couverture %, la répartition des Procès-verbaux (PV) et le graphique combiné Cadence des transmissions + Sorties de contrôle.',
      },
      {
        label: 'Onglet « Indicateurs DPA »',
        description:
          'Restitue la synthèse officielle consolidée DPA (Actuel, Précédent, Écart, Variation) ainsi que le bilan des TIAC et la matrice complète des établissements agroalimentaires (II.A & II.B).',
      },
      {
        label: 'Onglet « Suivi des transmissions »',
        description:
          'Mesure le taux de couverture par Direction régionale, le nombre de rapports validés, en attente de validation ou en correction, et la liste opérationnelle des dossiers à traiter.',
      },
      {
        label: 'Onglet « Détail par rubrique »',
        description:
          'Permet d’explorer chaque rubrique renseignée et chaque indicateur élémentaire. Un clic sur n’importe quel libellé renvoie immédiatement vers sa courbe dédiée dans le Tableau de bord BI.',
      },
    ],
  },
  {
    id: 'studio-bi',
    title: '3. Studio d’analyse multi-paramètres (Power BI)',
    subtitle: 'Sélectionnez librement un ou plusieurs paramètres pour construire vos propres comparaisons graphiques et tabulaires.',
    items: [
      {
        label: 'Filtrage en cascade (Section › Rubrique › Recherche)',
        description:
          'Choisissez une Section (I · Marché local, II · Établissements, III · Transport, IV · Importation, V · Exportation, VI · Laboratoire), affinez éventuellement par Rubrique, ou saisissez un mot-clé pour filtrer instantanément la liste des paramètres disponibles.',
      },
      {
        label: 'Sélection multi-paramètres (1 à 8 paramètres) & Pré-sélections métier',
        description:
          'Cochez de 1 à 8 paramètres (d’une même section ou de sections différentes) ou cliquez sur une pré-sélection rapide (ex. Abattages viandes rouges, Tonnages contrôlés & saisis, Évaluations vs Inspections II.A, Import vs Export PAOA).',
      },
      {
        label: '3 horizons temporels : Sur la période · Sur l’année · Entre années',
        description:
          '« Sur la période » compare la période active à la période précédente ; « Sur l’année » trace l’évolution mois par mois (Jan → Déc) ; « Entre années » compare les exercices entre eux sur 3, 5 ou 10 ans (ex. 2024 vs 2025 vs 2026).',
      },
      {
        label: 'Disposition : Ensemble (Superposé) vs Séparément (Fiches)',
        description:
          '« Ensemble (Superposé) » réunit tous les paramètres sélectionnés sur un même graphique pour une comparaison directe. « Séparément (Fiches) » affiche une grille de cartes individuelles où chaque paramètre dispose de sa propre échelle verticale (idéal lorsque les unités diffèrent).',
      },
      {
        label: 'Formats visuels : Courbes · Histogramme · Tableau croisé · Graphique + Tableau',
        description:
          'Basculez en un clic entre courbes d’évolution et histogrammes groupés, et affichez le tableau croisé comparatif (Paramètre × Périodes + Total + Variation) avec lecture interactive au survol.',
      },
    ],
  },
  {
    id: 'exports',
    title: '4. Exports officiels (Excel, PDF, E-mail et Partage)',
    subtitle: 'Les fichiers téléchargés reflètent fidèlement votre périmètre, votre période et les paramètres sélectionnés dans le studio Power BI.',
    items: [
      {
        label: 'Classeur Excel BI (.xlsx)',
        description:
          'Structuré pour une lecture immédiate sur ordinateur comme sur mobile (sans blocage de défilement horizontal, hauteurs de lignes adaptées et graphiques vectoriels nets) : 1) Tableau de bord BI (bandeau officiel avec nom exact du service/région, 8 KPI, décisions & PV, 4 graphiques haute définition) ; 2) Analyse comparative (tableau croisé des paramètres sélectionnés + graphiques séparés si le mode Fiches est activé) ; 3) Indicateurs DPA (uniquement les indicateurs actifs groupés par section + totaux) ; 4) Synthèse par rubrique ; 5) Couverture ; 6) Évolution ; 7+) Onglets par rubrique.',
      },
      {
        label: 'Dossier exécutif PDF (.pdf)',
        description:
          'Document institutionnel prêt à imprimer ou diffuser : en-tête officiel ONSSA/DPA, cartes KPI colorées, graphiques combinés ou séparés selon votre sélection Power BI, tableau croisé comparatif, analyses sectorielles, couverture et synthèse active des indicateurs DPA.',
      },
      {
        label: 'Envoi par e-mail & Partage rapide',
        description:
          'Les boutons E-mail et Partager situés dans la bannière supérieure permettent d’expédier directement le dossier PDF officiel à un destinataire ou de copier/partager le document en un clic.',
      },
    ],
  },
];
