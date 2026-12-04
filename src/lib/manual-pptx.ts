import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import {
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  WORKFLOW_DIAGRAMS,
  type ManualProfileKey,
} from './user-manual-content';

const C = {
  navy: '0C2B47',
  navyDark: '081D31',
  navyMid: '163D61',
  teal: '0B6E69',
  tealBright: '15946F',
  tealSoft: 'E7F5F0',
  amber: 'B45309',
  amberSoft: 'FEF3C7',
  rose: 'BE123C',
  roseSoft: 'FFE4E6',
  slate900: '0F172A',
  slate700: '334155',
  slate600: '475569',
  slate500: '64748B',
  slate100: 'F1F5F9',
  slate50: 'F8FAFC',
  border: 'CBD5E1',
  white: 'FFFFFF',
  mint: '9DE5CD',
  sky: 'DBEAFE',
};

const FONT = 'Calibri';

function publicAsset(rel: string): string {
  return path.join(process.cwd(), 'public', rel);
}

function imgPath(filename: string): string {
  return publicAsset(path.join('tutoriel', 'images', filename));
}

function exists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

export async function buildUserManualPptx(scope: 'all' | ManualProfileKey) {
  const isSingle = scope !== 'all';
  const generatedOn = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in (16:9)
  pptx.author = 'ONSSA — Direction du Contrôle de l’Alimentation (DCA · DPA & DPPA)';
  pptx.company = 'ONSSA · DCA (DPA & DPPA)';
  pptx.subject = isSingle
    ? `Manuel d’utilisation e-Reporting — ${PROFILE_GUIDES[scope].title}`
    : 'Manuel complet d’utilisation e-Reporting (DCA · DPA & DPPA — 4 Volets)';
  pptx.title = pptx.subject;

  const onssaLogo = publicAsset('ONSSA_officiel.jpg');
  const appLogo = publicAsset('e-reporting-officiel.jpg');

  let slideCount = 0;

  function addHeader(
    slide: PptxGenJS.Slide,
    eyebrow: string,
    title: string,
  ) {
    slideCount += 1;
    slide.background = { color: C.slate50 };

    // Top Institutional Banner
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 1.08,
      fill: { color: C.navy },
      line: { type: 'none' },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 1.08,
      w: 13.33,
      h: 0.06,
      fill: { color: C.tealBright },
      line: { type: 'none' },
    });

    slide.addText(eyebrow.toUpperCase(), {
      x: 0.55,
      y: 0.14,
      w: 9.6,
      h: 0.24,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: C.mint,
    });
    slide.addText(title, {
      x: 0.55,
      y: 0.39,
      w: 9.9,
      h: 0.52,
      fontFace: FONT,
      fontSize: 19.5,
      bold: true,
      color: C.white,
    });

    // Right Logo Pill (ONSSA + e-Reporting)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 10.68,
      y: 0.18,
      w: 2.12,
      h: 0.72,
      rectRadius: 0.08,
      fill: { color: C.white },
      line: { type: 'none' },
    });
    if (exists(onssaLogo)) {
      slide.addImage({
        path: onssaLogo,
        x: 10.78,
        y: 0.25,
        w: 0.85,
        h: 0.56,
        sizing: { type: 'contain', w: 0.85, h: 0.56 },
      });
    }
    if (exists(appLogo)) {
      slide.addImage({
        path: appLogo,
        x: 11.72,
        y: 0.25,
        w: 0.96,
        h: 0.56,
        sizing: { type: 'contain', w: 0.96, h: 0.56 },
      });
    }

    // Bottom Institutional Footer
    slide.addShape(pptx.ShapeType.line, {
      x: 0.55,
      y: 7.05,
      w: 12.23,
      h: 0,
      line: { color: C.border, width: 0.75 },
    });
    slide.addText(
      `ONSSA · Direction du Contrôle de l’Alimentation (DCA · DPA & DPPA) — Manuel officiel e-Reporting · ${generatedOn}`,
      {
        x: 0.55,
        y: 7.1,
        w: 10.5,
        h: 0.28,
        fontFace: FONT,
        fontSize: 8.6,
        color: C.slate500,
      },
    );
    slide.addText(`Diapositive ${slideCount}`, {
      x: 11.2,
      y: 7.1,
      w: 1.58,
      h: 0.28,
      fontFace: FONT,
      fontSize: 8.8,
      bold: true,
      color: C.navy,
      align: 'right',
    });
  }

  function addImageFrame(
    slide: PptxGenJS.Slide,
    filename: string,
    x: number,
    y: number,
    w: number,
    h: number,
    caption: string,
  ) {
    const full = imgPath(filename);
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w,
      h: h + 0.36,
      rectRadius: 0.08,
      fill: { color: C.white },
      line: { color: C.border, width: 1 },
    });
    if (exists(full)) {
      slide.addImage({
        path: full,
        x: x + 0.08,
        y: y + 0.08,
        w: w - 0.16,
        h: h - 0.12,
        sizing: { type: 'contain', w: w - 0.16, h: h - 0.12 },
      });
    }
    slide.addText(caption, {
      x: x + 0.12,
      y: y + h - 0.02,
      w: w - 0.24,
      h: 0.34,
      fontFace: FONT,
      fontSize: 9,
      bold: true,
      color: C.navy,
      valign: 'middle',
    });
  }

  function addBulletCard(
    slide: PptxGenJS.Slide,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    bullets: string[],
    accent = C.teal,
  ) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w,
      h,
      rectRadius: 0.1,
      fill: { color: C.white },
      line: { color: C.border, width: 1 },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x,
      y,
      w: 0.09,
      h,
      fill: { color: accent },
      line: { type: 'none' },
    });
    slide.addText(title, {
      x: x + 0.22,
      y: y + 0.12,
      w: w - 0.34,
      h: 0.32,
      fontFace: FONT,
      fontSize: 12,
      bold: true,
      color: C.navy,
    });
    slide.addText(
      bullets.map((b) => ({
        text: b,
        options: { bullet: { code: '2022', color: accent }, paraSpaceAfter: 6 },
      })),
      {
        x: x + 0.22,
        y: y + 0.46,
        w: w - 0.36,
        h: h - 0.56,
        fontFace: FONT,
        fontSize: 10,
        color: C.slate700,
        valign: 'top',
      },
    );
  }

  // =========================================================================
  // SLIDE 1 — BRANDED INSTITUTIONAL COVER
  // =========================================================================
  {
    slideCount += 1;
    const s = pptx.addSlide();
    s.background = { color: C.navyDark };
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 0.22,
      h: 7.5,
      fill: { color: C.tealBright },
      line: { type: 'none' },
    });
    s.addShape(pptx.ShapeType.rect, {
      x: 7.6,
      y: 0,
      w: 5.73,
      h: 7.5,
      fill: { color: C.navy },
      line: { type: 'none' },
    });

    // Logo Pill (ONSSA + e-Reporting)
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y: 0.52,
      w: 3.55,
      h: 0.92,
      rectRadius: 0.12,
      fill: { color: C.white },
      line: { type: 'none' },
    });
    if (exists(onssaLogo)) {
      s.addImage({
        path: onssaLogo,
        x: 0.82,
        y: 0.62,
        w: 1.4,
        h: 0.72,
        sizing: { type: 'contain', w: 1.4, h: 0.72 },
      });
    }
    if (exists(appLogo)) {
      s.addImage({
        path: appLogo,
        x: 2.38,
        y: 0.62,
        w: 1.62,
        h: 0.72,
        sizing: { type: 'contain', w: 1.62, h: 0.72 },
      });
    }

    s.addText('DOCUMENTATION OFFICIELLE ILLUSTRÉE · ONSSA – DCA (DPA & DPPA)', {
      x: 0.65,
      y: 1.82,
      w: 6.7,
      h: 0.3,
      fontFace: FONT,
      fontSize: 10.5,
      bold: true,
      color: C.mint,
    });
    s.addText(
      isSingle
        ? `Manuel d’utilisation\n${PROFILE_GUIDES[scope].title}`
        : 'Manuel complet d’utilisation\ne-Reporting · DCA (DPA & DPPA)',
      {
        x: 0.65,
        y: 2.18,
        w: 6.7,
        h: 1.55,
        fontFace: FONT,
        fontSize: isSingle ? 26 : 29,
        bold: true,
        color: C.white,
      },
    );
    s.addText(
      isSingle
        ? `${PROFILE_GUIDES[scope].voletNumber} (${PROFILE_GUIDES[scope].rolesLabel}) — Architecture DCA, espaces DPA & DPPA (Sections I–X), captures HD et Reporting officiel Power BI.`
        : 'Guide illustré en 4 volets (Admin, Directions centrales DCA/DPA/DPPA, Direction régionale / Dir. DCSP / Division, Chef de service SV & DCSP), canevas DPA & DPPA et Reporting Power BI.',
      {
        x: 0.65,
        y: 3.84,
        w: 6.5,
        h: 1.05,
        fontFace: FONT,
        fontSize: 12.6,
        color: C.sky,
      },
    );

    // 4 KPI Tiles on Cover
    const kpis = [
      { v: 'DPA & DPPA', l: 'Pilotage transversal DCA' },
      { v: '76 SV', l: '12 DR · 71 SV + 5 DCSP' },
      {
        v: isSingle ? PROFILE_GUIDES[scope].voletNumber : '4 Volets',
        l: isSingle ? PROFILE_GUIDES[scope].rolesLabel : '8 Profils RBAC',
      },
      { v: 'Power BI', l: 'BI DPA, BI DPPA & DCA' },
    ];
    kpis.forEach((k, i) => {
      const kx = 0.65 + (i % 2) * 3.32;
      const ky = 5.18 + Math.floor(i / 2) * 0.96;
      s.addShape(pptx.ShapeType.roundRect, {
        x: kx,
        y: ky,
        w: 3.12,
        h: 0.82,
        rectRadius: 0.09,
        fill: { color: C.navyMid },
        line: { color: C.teal, width: 1 },
      });
      s.addText(k.v, {
        x: kx + 0.16,
        y: ky + 0.08,
        w: 2.8,
        h: 0.36,
        fontFace: FONT,
        fontSize: 15.5,
        bold: true,
        color: C.mint,
      });
      s.addText(k.l, {
        x: kx + 0.16,
        y: ky + 0.45,
        w: 2.8,
        h: 0.28,
        fontFace: FONT,
        fontSize: 9.2,
        color: C.sky,
      });
    });

    // Right-side Live HD Visual Previews
    const heroImg =
      scope === 'service'
        ? '19_chef_saisie_cascade.png'
        : scope === 'regional'
          ? '17_dr_dashboard.png'
          : '08_central_dashboard.png';
    addImageFrame(
      s,
      heroImg,
      7.95,
      0.72,
      4.95,
      2.82,
      scope === 'service'
        ? 'Saisie guidée en cascade (Section › Sous-section › Rubrique)'
        : scope === 'regional'
          ? 'Tableau de bord régional & DCSP — Droit de regard en temps réel'
          : 'Pilotage national e-Reporting — 76 Services & Carte du Maroc',
    );
    addImageFrame(
      s,
      '11_reporting_bi_kpi.png',
      7.95,
      4.02,
      4.95,
      2.75,
      'Reporting officiel Power BI — 4 Onglets, 8 KPI & Studio multi-paramètres',
    );
  }

  // =========================================================================
  // SLIDE 2 — CONNEXION & SÉCURITÉ D'ACCÈS
  // =========================================================================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Prise en main & Authentification',
      'Accès sécurisé e-Reporting par profil et réinitialisation de mot de passe',
    );
    addImageFrame(
      s,
      '01_connexion.png',
      0.55,
      1.36,
      5.95,
      3.72,
      'Écran de connexion officiel e-Reporting — Accès nominatif cloisonné selon votre profil RBAC',
    );
    addImageFrame(
      s,
      '02_mot_de_passe_oublie.png',
      6.83,
      1.36,
      5.95,
      3.72,
      'Mot de passe oublié — Envoi automatique ou relais direct vers l’Administrateur national',
    );
    addBulletCard(
      s,
      0.55,
      5.52,
      5.95,
      1.38,
      'Session unique mutualisée & Cloisonnement automatique',
      [
        'Un seul compte donne accès aux espaces DPA et DPPA selon votre rôle (sélection dans la barre latérale).',
        'La cloche « À traiter » signale en temps réel les dossiers soumis, corrigés ou révoqués de la division active.',
      ],
      C.navy,
    );
    addBulletCard(
      s,
      6.83,
      5.52,
      5.95,
      1.38,
      'Assistance rapide en cas d’oubli d’identifiants',
      [
        'Cliquez sur « Mot de passe oublié ? » et saisissez votre adresse e-mail professionnelle.',
        'L’Administrateur national reçoit une alerte orange instantanée pour débloquer le compte.',
      ],
      C.teal,
    );
  }

  // =========================================================================
  // SLIDE 3 — WORKFLOW COMPLET DU CYCLE DE VIE D'UN RAPPORT
  // =========================================================================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Workflow métier & Traçabilité',
      'Cycle de vie complet d’un rapport mensuel — de la saisie à Power BI',
    );
    addImageFrame(
      s,
      WORKFLOW_DIAGRAMS.cycleVie.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Flux nominal (NON INTRODUIT → BROUILLON → SOUMIS → VALIDE) et boucle de révocation (REVOQUE DV / DC → CORRIGE → VALIDE) · Droit de regard DR & Dir. DCSP',
    );
  }

  // =========================================================================
  // SLIDE 4 (FULL / ADMIN / CENTRAL) — ARCHITECTURE TERRITORIALE & RBAC
  // =========================================================================
  if (!isSingle || scope === 'admin' || scope === 'central') {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Architecture territoriale & Gouvernance',
      'Hiérarchie nationale ONSSA · DCA (DPA & DPPA) : 12 DR · 12 Divisions · 76 Services',
    );
    addImageFrame(
      s,
      WORKFLOW_DIAGRAMS.gouvernance.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Cloisonnement serveur strict des 8 rôles : Admin national, Directions centrales (DCA, DPA, DPPA), DR & Dir. DCSP (droit de regard), Chef de division (validation) et Chef de service (71 SV + 5 DCSP)',
    );
  }

  // =========================================================================
  // DEDICATED DPPA & DCA SLIDES (3 ILLUSTRATED SLIDES FOR ALL PROFILES)
  // =========================================================================
  {
    const sArch = pptx.addSlide();
    addHeader(
      sArch,
      'Architecture multidivisionnelle · Direction du Contrôle de l’Alimentation (DCA)',
      'Plateforme unique e-Reporting : Pilotage transversal DCA, Espace DPA & Espace DPPA',
    );
    addImageFrame(
      sArch,
      WORKFLOW_DIAGRAMS.dcaArchitecture.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Authentification unique et comptes mutualisés pour 76 Services (71 SV + 5 DCSP), 2 espaces métiers indépendants (DPA & DPPA), 8 rôles RBAC et pilotage transversal DCA',
    );
  }

  {
    const sCan = pptx.addSlide();
    addHeader(
      sCan,
      'Espace DPPA · Division des Produits de la Pêche et de l’Aquaculture',
      'Canevas mensuel officiel DPPA (Sections I à X) & Section IX auto-calculée',
    );
    addImageFrame(
      sCan,
      WORKFLOW_DIAGRAMS.dppaCanevas.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      '11 rubriques officielles (Sections I à X), quantités en Tonnes à 2 décimales, Rappels dynamiques Section III, périmètre DCSP (V, VI & IX) et Section IX 100 % auto-calculée (lecture seule, non bloquante)',
    );
  }

  {
    const sOps = pptx.addSlide();
    addHeader(
      sOps,
      'Espace DPPA & Pilotage transversal DCA · Exploitation opérationnelle',
      'Saisie DPPA, Périmètre DCSP, Reporting BI DPPA & Tableau de bord transversal DCA',
    );
    addBulletCard(
      sOps,
      0.55,
      1.36,
      5.95,
      2.65,
      '1. Règles de saisie DPPA & Périmètre DCSP',
      [
        'Tonnes (T) validées à 2 décimales (0,00 T) ; effectifs, PV, inspections et certificats en entiers >= 0.',
        'Section III (Rappels/Retraits) : tableau dynamique multi-lignes (ou validation à vide si aucun rappel).',
        'Section IX (Certification) : agrégation automatique en temps réel depuis I, IV, IV bis et V (lecture seule, non bloquante).',
        'Services frontaliers DCSP (5 postes) : habilitation automatique sur Sections V, VI (9 destinations + CSE) et IX.',
      ],
      C.teal,
    );
    addBulletCard(
      sOps,
      6.83,
      1.36,
      5.95,
      2.65,
      '2. Workflow indépendant & Consolidation DPPA',
      [
        'Un service dispose d’un rapport DPA et d’un rapport DPPA totalement indépendants pour un même mois.',
        'Validation (VALIDE) et révocation (REVOQUE DV / REVOQUE DC) tracées séparément pour chaque division.',
        'Carte interactive des 12 Régions et tableau de bord dédiés aux taux de transmission et de validation DPPA.',
        'Barre « Total consolidé DPPA » (National, DR ou Division) : exports 1 clic Excel (.xlsx), PDF et E-mail.',
      ],
      C.navy,
    );
    addBulletCard(
      sOps,
      0.55,
      4.24,
      5.95,
      2.65,
      '3. Reporting officiel BI DPPA & Exports dédiés',
      [
        'Consolide exclusivement les rapports DPPA au statut VALIDE sur votre périmètre territorial.',
        '4 onglets BI : Tableau de bord (8 KPI Pêche & Aquaculture), Indicateurs DPPA, Suivi des transmissions et Détail par rubrique.',
        'Studio Power BI multi-paramètres : comparaisons Période, Année et Entre années (Ensemble ou Fiches).',
        'Classeur Excel DPPA multi-feuilles fidèle au canevas (Sections I–X) et rapport exécutif PDF institutionnel.',
      ],
      C.tealBright,
    );
    addBulletCard(
      sOps,
      6.83,
      4.24,
      5.95,
      2.65,
      '4. Pilotage transversal DCA (DIRECTION_DCA & Admin)',
      [
        'Vue consolidée globale (taux de transmission, taux de validation, retards et rapports manquants DPA & DPPA).',
        'Ségrégation stricte : les grandeurs métiers DPA et DPPA restent toujours présentées séparément (zéro mélange d’unités).',
        'Comparatif des 12 Régions DPA vs DPPA (Mensuel, Annuel, Interannuel) et accès direct aux rapports manquants.',
        'Exports transversaux DCA en 1 clic : Dossier exécutif PDF, Classeur Excel multi-onglets et envoi par E-mail.',
      ],
      C.amber,
    );
  }

  // =========================================================================
  // VOLET 1 — ADMINISTRATEUR NATIONAL (ONLY IF ALL OR ADMIN)
  // =========================================================================
  if (!isSingle || scope === 'admin') {
    const s1 = pptx.addSlide();
    addHeader(
      s1,
      'Volet 1 · Administrateur national (ADMIN_NATIONAL)',
      'Administration de la structure territoriale (12 DR · 12 Divisions · 76 Services)',
    );
    addImageFrame(
      s1,
      '03_admin_organisation.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Onglet Organisation : pilotage des 12 Directions régionales, 12 Divisions et Directeurs DCSP',
    );
    addImageFrame(
      s1,
      '04_admin_services.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Onglet Services : catalogue des 71 SV provinciaux et 5 SV frontaliers DCSP',
    );
    addBulletCard(
      s1,
      0.55,
      5.42,
      5.95,
      1.48,
      'Structure hiérarchique & héritage automatique',
      [
        'Chaque service rattaché à une Division remonte automatiquement dans la région parente.',
        'Préservez l’historique interannuel (2024–2026) en renommant plutôt qu’en supprimant.',
      ],
      C.navy,
    );
    addBulletCard(
      s1,
      6.83,
      5.42,
      5.95,
      1.48,
      'Typage Provincial vs Frontalier (DCSP) — DPA & DPPA',
      [
        'PROVINCIAL : 19 rubriques DPA (I, II, III, V, VI) + 11 rubriques DPPA (Sections I à X).',
        'FRONTALIER (DCSP) : Section IV en DPA + Sections V, VI et IX auto-calculée en DPPA.',
      ],
      C.teal,
    );

    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Volet 1 · Administrateur national (ADMIN_NATIONAL)',
      'Comptes utilisateurs (8 rôles), Habilitations DPA / DPPA & Messagerie',
    );
    addImageFrame(
      s2,
      '05_admin_comptes.png',
      0.55,
      1.36,
      3.92,
      3.12,
      'Comptes, 8 rôles RBAC & alertes MDP',
    );
    addImageFrame(
      s2,
      '06_admin_habilitations.png',
      4.7,
      1.36,
      3.92,
      3.12,
      'Habilitations par rubrique (DPA & DPPA)',
    );
    addImageFrame(
      s2,
      '07_admin_messagerie.png',
      8.85,
      1.36,
      3.92,
      3.12,
      'Messagerie & diagnostic SMTP',
    );
    addBulletCard(
      s2,
      0.55,
      4.98,
      6.0,
      1.92,
      'Gestion des 8 rôles & habilitations DPA / DPPA',
      [
        'Assignez les rôles centraux dédiés (DIRECTION_CENTRALE DPA, DIRECTION_DPPA, DIRECTION_DCA) et territoriaux.',
        'Basculez entre DPA et DPPA dans « Habilitations » : la jauge 100 % se recalcule par division.',
        'Désactivation instantanée d’un compte sans perte de l’historique d’audit.',
      ],
      C.teal,
    );
    addBulletCard(
      s2,
      6.78,
      4.98,
      6.0,
      1.92,
      'Support utilisateurs & Diagnostic Messagerie',
      [
        'Badge orange dédié aux demandes de réinitialisation de mot de passe en attente.',
        'Génération de lien ou mot de passe temporaire sécurisé depuis la fiche utilisateur.',
        'Onglet Messagerie (SMTP) pour tester la délivrabilité des alertes et rapports PDF.',
      ],
      C.amber,
    );
  }

  // =========================================================================
  // VOLET 2 — DIRECTION CENTRALE (ONLY IF ALL OR CENTRAL)
  // =========================================================================
  if (!isSingle || scope === 'central') {
    const s1 = pptx.addSlide();
    addHeader(
      s1,
      'Volet 2 · Directions centrales (DCA · DPA · DPPA)',
      'Pilotage national (DPA, DPPA & DCA) & Carte interactive des 12 Régions',
    );
    addImageFrame(
      s1,
      '08_central_dashboard.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Tableau de bord national — 76 services attendus (DPA ou DPPA), taux de validation et filtres Type/DR',
    );
    addImageFrame(
      s1,
      '09_central_carte.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Carte interactive des 12 Régions du Maroc et classement avec écarts mensuels (DPA & DPPA)',
    );
    addBulletCard(
      s1,
      0.55,
      5.42,
      12.23,
      1.48,
      'Suivi opérationnel national cloisonné par division (DPA · DPPA · Pilotage transversal DCA)',
      [
        'DIRECTION_CENTRALE pilote DPA, DIRECTION_DPPA pilote DPPA et DIRECTION_DCA supervise les deux divisions avec ségrégation stricte des unités.',
        'Filtrez par période, type de service (71 SV / 5 DCSP) ou DR et cliquez sur une région ou un rapport manquant pour relancer les retards.',
      ],
      C.teal,
    );

    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Volet 2 · Directions centrales (DCA · DPA · DPPA)',
      'Contrôle national, Validation, Révocation DC & Total consolidé (DPA & DPPA)',
    );
    addImageFrame(
      s2,
      '10_central_rapports.png',
      0.55,
      1.36,
      7.95,
      5.14,
      'Rapports et validation — Barre « Total consolidé » (Excel, PDF, E-mail), complétude et actions de validation/révocation DC',
    );
    addBulletCard(
      s2,
      8.78,
      1.36,
      4.0,
      2.62,
      'Total consolidé DPA / DPPA en 1 clic',
      [
        'Consolide automatiquement les rapports validés de la division active (National ou par DR).',
        'Recalcule les totaux DPA (TIAC, II.A/II.B) ou DPPA (Sections I–X & IX) sans ressaisie.',
        'Export immédiat en Excel (.xlsx), PDF officiel ou envoi E-mail.',
      ],
      C.teal,
    );
    addBulletCard(
      s2,
      8.78,
      4.2,
      4.0,
      2.66,
      'Contrôle qualité & Révocation DC',
      [
        'Cloche « À traiter » pour filtrer les rapports SOUMIS et CORRIGE de la division.',
        'Validation officielle (VALIDE) ou Révocation motivée (REVOQUE DC) par DPA ou DPPA.',
        'DIRECTION_DCA consulte et exporte le tableau de bord transversal sans interférer dans le workflow.',
      ],
      C.rose,
    );
  }

  // =========================================================================
  // VOLET 3 — DIRECTION RÉGIONALE, DIRECTEUR DCSP & CHEF DE DIVISION (2 SLIDES)
  // =========================================================================
  if (!isSingle || scope === 'regional') {
    // Slide 3A — Droit de regard (Directeur régional & Directeur DCSP — équivalents, sans validation)
    const sA = pptx.addSlide();
    addHeader(
      sA,
      'Volet 3 · Directeur régional & Directeur DCSP (Droit de regard)',
      'Supervision en lecture seule — Sans saisie et sans validation',
    );
    addImageFrame(
      sA,
      '17_dr_dashboard.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Directeur régional : droit de regard sur les SV provinciaux & le service DCSP de la région',
    );
    addImageFrame(
      sA,
      '22_dcsp_directeur_dashboard.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Directeur DCSP : droit de regard équivalent sur son poste frontalier DCSP (rattaché au DR)',
    );
    addBulletCard(
      sA,
      0.55,
      5.42,
      5.95,
      1.48,
      'Directeur régional (DIRECTEUR_REGIONAL — Compte unique DPA & DPPA)',
      [
        'Droit de regard complet sur les SV territoriaux et le service DCSP de sa région dans DPA et DPPA (ne saisit pas, ne valide pas).',
        'Bascule d’un clic entre DPA et DPPA pour exporter le Total consolidé régional et consulter Power BI.',
      ],
      C.navyMid,
    );
    addBulletCard(
      sA,
      6.83,
      5.42,
      5.95,
      1.48,
      'Directeur DCSP (DIRECTEUR_DCSP — Compte unique DPA & DPPA)',
      [
        'Rôle strictement équivalent au Directeur régional : droit de regard uniquement (ne saisit pas, ne valide pas).',
        'Suit la Section IV (DPA) et les Sections V, VI & IX (DPPA) de son poste DCSP, télécharge les exports et utilise Power BI.',
      ],
      C.teal,
    );

    // Slide 3B — Validation régionale (Chef de division)
    const sB = pptx.addSlide();
    addHeader(
      sB,
      'Volet 3 · Chef de division vétérinaire (CHEF_DIVISION — DPA & DPPA)',
      'Contrôle qualité, Validation (VALIDE), Révocation (REVOQUE DV) & Total consolidé',
    );
    addImageFrame(
      sB,
      '18_division_validation.png',
      0.55,
      1.36,
      7.95,
      5.14,
      'Chef de division — Contrôle détaillé des dossiers SOUMIS/CORRIGE (DPA & DPPA, SV & DCSP), validation et Total consolidé',
    );
    addBulletCard(
      sB,
      8.78,
      1.36,
      4.0,
      2.62,
      'Arbitrage exclusif par division (DPA & DPPA)',
      [
        'Seul le Chef de division valide (VALIDE) ou révoque (REVOQUE DV) les rapports DPA et DPPA de la division.',
        'Valide à la fois les SV territoriaux et le service frontalier DCSP rattaché de façon indépendante par division.',
        'La validation alimente aussitôt Power BI (DPA/DPPA) et le tableau de bord transversal DCA.',
      ],
      C.teal,
    );
    addBulletCard(
      sB,
      8.78,
      4.2,
      4.0,
      2.66,
      'Révocation motivée & Consolidation',
      [
        'En cas d’anomalie, renvoie en REVOQUE DV avec motif obligatoire précis sur la division concernée.',
        'Le rapport se déverrouille aussitôt chez le Chef de service pour retransmission (CORRIGE).',
        'Export 1 clic du Total consolidé division (DPA ou DPPA) en Excel / PDF.',
      ],
      C.rose,
    );
  }

  // =========================================================================
  // VOLET 4 — CHEF DE SERVICE (PROVINCIAL & FRONTALIER DCSP)
  // =========================================================================
  if (!isSingle || scope === 'service') {
    const s1 = pptx.addSlide();
    addHeader(
      s1,
      'Volet 4 · Chef de service vétérinaire (CHEF_SERVICE)',
      'Parcours guidé de saisie mensuelle en cascade (Section › Sous-section › Rubrique)',
    );
    addImageFrame(
      s1,
      WORKFLOW_DIAGRAMS.saisieCascade.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Navigation hiérarchique claire sans troncature : Section → Sous-section → Rubrique active complète, totaux automatiques Σ et soumission à 100 %',
    );

    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Volet 4 · Chef de service vétérinaire (SV Provincial & DCSP — DPA & DPPA)',
      'Saisie guidée DPA & DPPA (Sections I–X), DCSP (IV / V–VI–IX) et Correction',
    );
    addImageFrame(
      s2,
      '19_chef_saisie_cascade.png',
      0.55,
      1.36,
      3.92,
      3.12,
      'SV Provincial : cascade DPA & totaux Σ',
    );
    addImageFrame(
      s2,
      '20_chef_saisie_sommaire.png',
      4.7,
      1.36,
      3.92,
      3.12,
      'Panneau « Sommaire » : coches 100 %',
    );
    addImageFrame(
      s2,
      '21_dcsp_saisie.png',
      8.85,
      1.36,
      3.92,
      3.12,
      'SV Frontalier DCSP : IV (DPA) · V/VI/IX (DPPA)',
    );
    addBulletCard(
      s2,
      0.55,
      4.98,
      6.0,
      1.92,
      'Un seul compte pour DPA et DPPA',
      [
        'Basculez entre DPA (19 rubriques / Sec. IV DCSP) et DPPA (Sections I–X à 2 décimales / Sec. V, VI & IX DCSP).',
        'Rappels DPPA Section III & TIAC DPA I.D en tableau dynamique ; Section IX DPPA auto-calculée en lecture seule.',
        'Soumission indépendante à 100 % par division : le DR/Dir. DCSP consulte et le Chef de division valide.',
      ],
      C.teal,
    );
    addBulletCard(
      s2,
      6.78,
      4.98,
      6.0,
      1.92,
      'Traitement rapide d’une révocation (REVOQUE DV / DC)',
      [
        'Un bandeau rouge affiche le motif exact transmis par le Chef de division ou la Direction centrale (DPA ou DPPA).',
        'Le formulaire se déverrouille aussitôt : corrigez uniquement les rubriques ciblées sans impacter l’autre division.',
        'Cliquez sur « Retransmettre le rapport corrigé » (statut CORRIGE) pour validation.',
      ],
      C.rose,
    );
  }

  // =========================================================================
  // REPORTING OFFICIEL POWER BI (4 RICH ILLUSTRATED SLIDES FOR ALL PROFILES)
  // =========================================================================
  {
    const s1 = pptx.addSlide();
    addHeader(
      s1,
      'Reporting officiel (Power BI) · Vue d’ensemble',
      'Chaîne décisionnelle complète : de la donnée validée aux exports Excel & PDF',
    );
    addImageFrame(
      s1,
      WORKFLOW_DIAGRAMS.reportingPowerBi.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Les 4 étapes du Reporting officiel : Filtres Période/Périmètre → 4 Onglets DPA → Studio Power BI multi-paramètres → Exports synchronisés',
    );
  }

  {
    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Reporting officiel (Power BI) · Tableau de bord BI & Architecture Studio',
      'Ruban des 8 KPI DPA avec sparklines & Anatomie du Studio multi-paramètres',
    );
    addImageFrame(
      s2,
      '11_reporting_bi_kpi.png',
      0.55,
      1.36,
      5.95,
      4.9,
      'Onglet « Tableau de bord BI » : filtres Mensuel/Annuel, 4 onglets et 8 cartes KPI sparklines',
    );
    addImageFrame(
      s2,
      WORKFLOW_DIAGRAMS.studioPowerBi.filename,
      6.83,
      1.36,
      5.95,
      4.9,
      'Guide visuel annoté : 1 à 8 paramètres, 3 horizons temporels et mode Ensemble vs Séparément',
    );
  }

  {
    const s3 = pptx.addSlide();
    addHeader(
      s3,
      'Reporting officiel (Power BI) · Studio multi-paramètres en direct',
      'Comparaison interannuelle (2024–2026) : Mode Ensemble vs Séparément (Fiches)',
    );
    addImageFrame(
      s3,
      '12_reporting_studio_bi.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Studio Power BI — Mode « Entre années · Ensemble (Superposé) » + tableau croisé',
    );
    addImageFrame(
      s3,
      '13_reporting_studio_fiches.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Studio Power BI — Mode « Séparément (Fiches) » : 1 carte graphique par paramètre',
    );
    addBulletCard(
      s3,
      0.55,
      5.42,
      5.95,
      1.48,
      '3 horizons : Période · Sur l’année · Entre années',
      [
        'Sélectionnez 1 à 8 paramètres par Section / Rubrique ou via les pré-sélections métier.',
        'Comparez M vs M-1, l’évolution Jan → Déc ou plusieurs exercices (2024, 2025, 2026).',
      ],
      C.navy,
    );
    addBulletCard(
      s3,
      6.83,
      5.42,
      5.95,
      1.48,
      'Séparément (Fiches) : idéal pour unités hétérogènes',
      [
        'Chaque paramètre dispose de sa propre échelle verticale (tonnes vs têtes vs actes).',
        'Le choix Ensemble / Fiches est automatiquement reproduit dans les exports Excel & PDF.',
      ],
      C.teal,
    );
  }

  {
    const s4 = pptx.addSlide();
    addHeader(
      s4,
      'Reporting officiel (Power BI) · Onglets complémentaires & Exports',
      'Indicateurs DPA, Suivi des transmissions, Détail par rubrique & Exports BI',
    );
    addImageFrame(
      s4,
      '14_reporting_dpa.png',
      0.55,
      1.36,
      3.92,
      3.12,
      'Onglet « Indicateurs DPA » (Synthèse & TIAC)',
    );
    addImageFrame(
      s4,
      '15_reporting_suivi.png',
      4.7,
      1.36,
      3.92,
      3.12,
      'Onglet « Suivi des transmissions » (Couverture)',
    );
    addImageFrame(
      s4,
      '16_reporting_rubriques.png',
      8.85,
      1.36,
      3.92,
      3.12,
      'Onglet « Détail par rubrique » (Exploration fine)',
    );

    const highlights = [
      {
        t: 'Classeur Excel BI (.xlsx)',
        d: '6+ onglets mobile-ready (sans blocage horizontal), graphiques vectoriels nets et onglet « Analyse comparative » synchronisé.',
        c: C.teal,
      },
      {
        t: 'Dossier exécutif PDF (.pdf)',
        d: 'En-tête officiel ONSSA / e-Reporting au nom exact de votre service ou région, 8 KPI, graphiques Ensemble ou Fiches et synthèse DPA.',
        c: C.navy,
      },
      {
        t: 'E-mail & Partage 1 clic',
        d: 'Expédition directe du dossier PDF par e-mail aux destinataires et partage rapide depuis la barre supérieure.',
        c: C.amber,
      },
    ];
    highlights.forEach((h, i) => {
      const hx = 0.55 + i * 4.14;
      s4.addShape(pptx.ShapeType.roundRect, {
        x: hx,
        y: 5.05,
        w: 3.94,
        h: 1.8,
        rectRadius: 0.1,
        fill: { color: C.white },
        line: { color: C.border, width: 1 },
      });
      s4.addShape(pptx.ShapeType.rect, {
        x: hx,
        y: 5.05,
        w: 3.94,
        h: 0.08,
        fill: { color: h.c },
        line: { type: 'none' },
      });
      s4.addText(h.t, {
        x: hx + 0.16,
        y: 5.22,
        w: 3.62,
        h: 0.34,
        fontFace: FONT,
        fontSize: 11.8,
        bold: true,
        color: h.c,
      });
      s4.addText(h.d, {
        x: hx + 0.16,
        y: 5.62,
        w: 3.62,
        h: 1.12,
        fontFace: FONT,
        fontSize: 9.8,
        color: C.slate600,
      });
    });
  }

  // =========================================================================
  // FINAL SLIDE — ROLE-SCOPED PERMISSIONS MATRIX (6 ROLES INCLUDING DIR. DCSP)
  // =========================================================================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Synthèse & Matrice des droits (RBAC · DCA / DPA / DPPA)',
      scope === 'regional' || scope === 'service'
        ? `Vos droits et périmètre (DPA & DPPA) — ${PROFILE_GUIDES[scope].title}`
        : 'Matrice complète des droits et responsabilités (8 rôles RBAC — DCA · DPA & DPPA)',
    );

    const headerCells: PptxGenJS.TableCell[] =
      scope === 'regional'
        ? [
            { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
            { text: 'Directeur régional', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
            { text: 'Directeur DCSP', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
            { text: 'Chef de division', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
          ]
        : scope === 'service'
          ? [
              { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
              { text: 'Chef de service (SV provincial & frontalier DCSP — DPA & DPPA)', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
            ]
          : [
              { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
              { text: 'Admin', options: { bold: true, color: C.white, fill: { color: C.navy }, align: 'center' } },
              { text: 'Dir. centrales', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
              { text: 'Dir. régionale', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
              { text: 'Dir. DCSP', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
              { text: 'Chef division', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
              { text: 'Chef service', options: { bold: true, color: C.white, fill: { color: C.navy }, align: 'center' } },
            ];

    const bodyRows: PptxGenJS.TableRow[] = PERMISSION_MATRIX.map((r, idx) => {
      const bg = idx % 2 === 0 ? C.white : C.slate50;
      if (scope === 'regional') {
        return [
          { text: r.capability, options: { bold: true, color: C.navy, fill: { color: bg } } },
          { text: r.regional, options: { align: 'center', fill: { color: bg } } },
          { text: r.dcspDirector, options: { align: 'center', fill: { color: bg } } },
          { text: r.division, options: { align: 'center', fill: { color: bg } } },
        ];
      }
      if (scope === 'service') {
        return [
          { text: r.capability, options: { bold: true, color: C.navy, fill: { color: bg } } },
          { text: r.service, options: { align: 'center', fill: { color: bg } } },
        ];
      }
      return [
        { text: r.capability, options: { bold: true, color: C.navy, fill: { color: bg } } },
        { text: r.admin, options: { align: 'center', fill: { color: bg } } },
        { text: r.central, options: { align: 'center', fill: { color: bg } } },
        { text: r.regional, options: { align: 'center', fill: { color: bg } } },
        { text: r.dcspDirector, options: { align: 'center', fill: { color: bg } } },
        { text: r.division, options: { align: 'center', fill: { color: bg } } },
        { text: r.service, options: { align: 'center', fill: { color: bg } } },
      ];
    });

    const colW =
      scope === 'regional'
        ? [3.53, 2.9, 2.9, 2.9]
        : scope === 'service'
          ? [5.43, 6.8]
          : [2.51, 1.62, 1.62, 1.62, 1.62, 1.62, 1.62];

    s.addTable([headerCells, ...bodyRows], {
      x: 0.55,
      y: 1.26,
      w: 12.23,
      colW,
      rowH: 0.4,
      fontFace: FONT,
      fontSize: scope === 'all' || scope === 'admin' || scope === 'central' ? 7.8 : 9.2,
      color: C.slate900,
      border: { type: 'solid', color: C.border, pt: 0.7 },
      valign: 'middle',
      autoPage: false,
    });

    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.55,
      y: 6.38,
      w: 12.23,
      h: 0.52,
      rectRadius: 0.08,
      fill: { color: C.tealSoft },
      line: { color: C.teal, width: 1 },
    });
    s.addText(
      'Règle de gouvernance (DCA · DPA & DPPA) : le Directeur régional et le Directeur DCSP exercent un droit de regard en lecture seule ; la validation relève du Chef de division ou de la Direction centrale (DPA / DPPA).',
      {
        x: 0.75,
        y: 6.46,
        w: 11.83,
        h: 0.34,
        fontFace: FONT,
        fontSize: 9.4,
        bold: true,
        color: C.navy,
      },
    );
  }

  const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const slug = isSingle ? scope : 'complet';
  const filename = `Presentation_e-Reporting_ONSSA_${slug}.pptx`;

  return new Response(new Uint8Array(out), {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
