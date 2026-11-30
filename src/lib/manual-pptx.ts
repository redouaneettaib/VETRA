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
  pptx.author = 'ONSSA — Direction des Produits Animaux (DPA)';
  pptx.company = 'ONSSA · DPA';
  pptx.subject = isSingle
    ? `Manuel d’utilisation VETRA — ${PROFILE_GUIDES[scope].title}`
    : 'Manuel complet d’utilisation VETRA | e-Reporting DPA (4 Volets)';
  pptx.title = pptx.subject;

  const onssaLogo = publicAsset('ONSSA_officiel.jpg');
  const vetraLogo = exists(publicAsset('VETRA_officiel.jpg'))
    ? publicAsset('VETRA_officiel.jpg')
    : publicAsset('e-reporting-officiel.jpg');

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
      fontSize: 20,
      bold: true,
      color: C.white,
    });

    // Right Logo Pill
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 10.75,
      y: 0.18,
      w: 2.05,
      h: 0.72,
      rectRadius: 0.08,
      fill: { color: C.white },
      line: { type: 'none' },
    });
    if (exists(onssaLogo)) {
      slide.addImage({
        path: onssaLogo,
        x: 10.87,
        y: 0.25,
        w: 0.85,
        h: 0.56,
        sizing: { type: 'contain', w: 0.85, h: 0.56 },
      });
    }
    if (exists(vetraLogo)) {
      slide.addImage({
        path: vetraLogo,
        x: 11.82,
        y: 0.25,
        w: 0.88,
        h: 0.56,
        sizing: { type: 'contain', w: 0.88, h: 0.56 },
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
      `ONSSA · Direction des Produits Animaux (DPA) — Manuel officiel VETRA | e-Reporting DPA · ${generatedOn}`,
      {
        x: 0.55,
        y: 7.1,
        w: 10.5,
        h: 0.28,
        fontFace: FONT,
        fontSize: 8.8,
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
      fontSize: 9.2,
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
      fontSize: 12.2,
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
        y: y + 0.48,
        w: w - 0.36,
        h: h - 0.58,
        fontFace: FONT,
        fontSize: 10.2,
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

    // Logo Pill
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y: 0.52,
      w: 3.45,
      h: 0.92,
      rectRadius: 0.12,
      fill: { color: C.white },
      line: { type: 'none' },
    });
    if (exists(onssaLogo)) {
      s.addImage({
        path: onssaLogo,
        x: 0.84,
        y: 0.62,
        w: 1.4,
        h: 0.72,
        sizing: { type: 'contain', w: 1.4, h: 0.72 },
      });
    }
    if (exists(vetraLogo)) {
      s.addImage({
        path: vetraLogo,
        x: 2.42,
        y: 0.62,
        w: 1.5,
        h: 0.72,
        sizing: { type: 'contain', w: 1.5, h: 0.72 },
      });
    }

    s.addText('DOCUMENTATION OFFICIELLE ILLUSTRÉE · ONSSA – DPA', {
      x: 0.65,
      y: 1.82,
      w: 6.7,
      h: 0.3,
      fontFace: FONT,
      fontSize: 11,
      bold: true,
      color: C.mint,
    });
    s.addText(
      isSingle
        ? `Manuel d’utilisation\n${PROFILE_GUIDES[scope].title}`
        : 'Manuel complet d’utilisation\nVETRA | e-Reporting DPA',
      {
        x: 0.65,
        y: 2.18,
        w: 6.7,
        h: 1.55,
        fontFace: FONT,
        fontSize: 30,
        bold: true,
        color: C.white,
      },
    );
    s.addText(
      isSingle
        ? `${PROFILE_GUIDES[scope].voletNumber} (${PROFILE_GUIDES[scope].rolesLabel}) — Workflow illustré, captures d’écran et guide complet du Reporting officiel Power BI.`
        : 'Guide illustré en 4 volets (Administrateur national, Direction centrale, Direction régionale & Division, Chef de service & DCSP), workflows officiels et Reporting Power BI.',
      {
        x: 0.65,
        y: 3.84,
        w: 6.5,
        h: 1.05,
        fontFace: FONT,
        fontSize: 13.5,
        color: C.sky,
      },
    );

    // 4 KPI Tiles on Cover
    const kpis = [
      { v: '12 DR', l: 'Directions régionales' },
      { v: '76 SV', l: '71 Territoriaux + 5 DCSP' },
      { v: isSingle ? PROFILE_GUIDES[scope].voletNumber : '4 Volets', l: isSingle ? PROFILE_GUIDES[scope].rolesLabel : '6 Profils RBAC' },
      { v: 'Power BI', l: 'Multi-paramètres' },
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
        fontSize: 16,
        bold: true,
        color: C.mint,
      });
      s.addText(k.l, {
        x: kx + 0.16,
        y: ky + 0.45,
        w: 2.8,
        h: 0.28,
        fontFace: FONT,
        fontSize: 9.8,
        color: C.sky,
      });
    });

    // Right-side Hero Visual Preview
    const heroImg =
      scope === 'service'
        ? 'wf_03_saisie_mensuelle.png'
        : scope === 'regional'
          ? '14_dr_dashboard.png'
          : '09_central_dashboard.png';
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
          ? 'Tableau de bord régional ONSSA — Suivi en temps réel'
          : 'Pilotage national — Tableau de bord & Carte interactive du Maroc',
    );
    addImageFrame(
      s,
      WORKFLOW_DIAGRAMS.studioPowerBi.filename,
      7.95,
      4.02,
      4.95,
      2.75,
      'Reporting officiel Power BI — Studio multi-paramètres & Exports',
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
      'Accès sécurisé par profil et procédure de réinitialisation de mot de passe',
    );
    addImageFrame(
      s,
      '01_connexion.png',
      0.55,
      1.36,
      5.95,
      3.72,
      'Écran de connexion officiel — Accès nominatif cloisonné selon votre profil RBAC',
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
      'Session sécurisée & Cloisonnement automatique',
      [
        'Chaque profil accède exclusivement à son périmètre (Service, Région ou National).',
        'La cloche « À traiter » signale en temps réel les dossiers soumis, corrigés ou révoqués.',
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
        'Cliquez sur « Mot de passe oublié » et saisissez votre adresse e-mail professionnelle.',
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
      'Schéma officiel : flux nominal (NON INTRODUIT → BROUILLON → SOUMIS → VALIDE) et boucle de révocation tracée (REVOQUE DV / REVOQUE DC → CORRIGE → VALIDE)',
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
      'Hiérarchie nationale ONSSA – DPA : 12 DR · 12 Divisions · 76 Services',
    );
    addImageFrame(
      s,
      WORKFLOW_DIAGRAMS.gouvernance.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Cloisonnement serveur strict des 6 rôles : Administrateur national, Direction centrale, Directeur régional, Chef de division, Chef de service (71 SV) et Directeur DCSP (5 SV)',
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
      'Onglet Organisation : pilotage des 12 Directions régionales et 12 Divisions vétérinaires',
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
      'Typage Provincial vs Frontalier (DCSP)',
      [
        'PROVINCIAL active par défaut 19 rubriques (Sections I, II, III, V et VI).',
        'FRONTALIER (DCSP) active par défaut la Section IV (Contrôles à l’importation).',
      ],
      C.teal,
    );

    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Volet 1 · Administrateur national (ADMIN_NATIONAL)',
      'Comptes utilisateurs, Habilitations par rubrique, Réinitialisations & Messagerie',
    );
    addImageFrame(
      s2,
      '05_admin_comptes.png',
      0.55,
      1.36,
      3.92,
      3.12,
      'Comptes & Rôles RBAC (6 profils)',
    );
    addImageFrame(
      s2,
      '07_admin_habilitations.png',
      4.7,
      1.36,
      3.92,
      3.12,
      'Matrice d’habilitations par rubrique',
    );
    addImageFrame(
      s2,
      '06_admin_reset_mdp.png',
      8.85,
      1.36,
      3.92,
      3.12,
      'Traitement des réinitialisations MDP',
    );
    addBulletCard(
      s2,
      0.55,
      4.98,
      6.0,
      1.92,
      'Contrôle fin des droits & habilitations',
      [
        'Assignez le rôle exact et le périmètre (National, Région, Division ou Service).',
        'Activez ou masquez chaque rubrique par service : la jauge 100 % se recalcule aussitôt.',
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
        'Badge orange dédié aux demandes de réinitialisation en attente.',
        'Génération de lien ou mot de passe temporaire sécurisé depuis la fiche utilisateur.',
        'Onglet Messagerie (SMTP/Resend) pour tester l’envoi des notifications et rapports PDF.',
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
      'Volet 2 · Direction centrale (DIRECTION_CENTRALE)',
      'Pilotage national en temps réel & Carte interactive des 12 Régions du Maroc',
    );
    addImageFrame(
      s1,
      '09_central_dashboard.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Tableau de bord national — Compteurs par statut, taux de validation et filtres Type/DR',
    );
    addImageFrame(
      s1,
      '10_central_carte_regionale.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Zoom régional sur la carte du Maroc — Identification immédiate des services en retard',
    );
    addBulletCard(
      s1,
      0.55,
      5.42,
      12.23,
      1.48,
      'Suivi opérationnel national (71 SV territoriaux + 5 SV frontaliers DCSP)',
      [
        'Filtrez par période (Mois/Année), type de service (Tous / Provinciaux / Frontaliers DCSP) ou Direction régionale.',
        'Cliquez sur n’importe quelle carte KPI ou sur une région de la carte interactive pour afficher la liste exacte des services et relancer les retards.',
      ],
      C.teal,
    );

    const s2 = pptx.addSlide();
    addHeader(
      s2,
      'Volet 2 · Direction centrale (DIRECTION_CENTRALE)',
      'Contrôle national, Validation, Révocation DC & Total consolidé multi-services',
    );
    addImageFrame(
      s2,
      '11_central_rapports.png',
      0.55,
      1.36,
      7.95,
      5.14,
      'Rapports et validation — Barre « Total consolidé » (Excel, PDF, E-mail), jauge de complétude et actions de validation/révocation DC',
    );
    addBulletCard(
      s2,
      8.78,
      1.36,
      4.0,
      2.62,
      'Total consolidé en 1 clic',
      [
        'Consolide automatiquement les rapports validés (National ou par DR).',
        'Recalcule les totaux DPA, TIAC et établissements II.A/II.B sans ressaisie.',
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
        'Cloche « À traiter » pour filtrer les rapports SOUMIS et CORRIGE.',
        'Validation officielle (VALIDE) ou Révocation motivée (REVOQUE DC).',
        'La révocation DC rouvre le rapport chez le service avec motif tracé.',
      ],
      C.rose,
    );
  }

  // =========================================================================
  // VOLET 3 — DIRECTION RÉGIONALE & DIVISION (ONLY IF ALL OR REGIONAL)
  // =========================================================================
  if (!isSingle || scope === 'regional') {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Volet 3 · Direction régionale & Chef de division',
      'Pilotage régional, Validation (VALIDE), Révocation DV & Consolidation régionale',
    );
    addImageFrame(
      s,
      '14_dr_dashboard.png',
      0.55,
      1.36,
      5.95,
      3.62,
      'Direction régionale : tableau de bord filtré automatiquement sur les SV et DCSP de la région',
    );
    addImageFrame(
      s,
      '15_division_validation.png',
      6.83,
      1.36,
      5.95,
      3.62,
      'Chef de division : contrôle détaillé des rapports SOUMIS/CORRIGE, validation et Total consolidé',
    );
    addBulletCard(
      s,
      0.55,
      5.42,
      5.95,
      1.48,
      'Directeur régional (DIRECTEUR_REGIONAL)',
      [
        'Suit en temps réel tous les SV provinciaux + le service DCSP rattaché à sa région.',
        'Exporte le Total consolidé régional et compare ses services dans Reporting Power BI.',
      ],
      C.navyMid,
    );
    addBulletCard(
      s,
      6.83,
      5.42,
      5.95,
      1.48,
      'Chef de division (CHEF_DIVISION)',
      [
        'Contrôle les dossiers SOUMIS/CORRIGE via la cloche « À traiter » avant validation.',
        'En cas d’anomalie, renvoie en REVOQUE DV avec motif obligatoire pour correction.',
      ],
      C.teal,
    );
  }

  // =========================================================================
  // VOLET 4 — CHEF DE SERVICE & DIRECTEUR DCSP (ONLY IF ALL OR SERVICE)
  // =========================================================================
  if (!isSingle || scope === 'service') {
    const s1 = pptx.addSlide();
    addHeader(
      s1,
      'Volet 4 · Chef de service & Directeur DCSP',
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
      'Volet 4 · Chef de service & Directeur DCSP',
      'Saisie terrain (SV Provincial & DCSP), Sommaire, Soumission et Correction',
    );
    addImageFrame(
      s2,
      '19_chef_saisie_active.png',
      0.55,
      1.36,
      3.92,
      3.12,
      'SV Provincial : saisie progressive & totaux Σ',
    );
    addImageFrame(
      s2,
      '18_chef_saisie_dcsp.png',
      4.7,
      1.36,
      3.92,
      3.12,
      'Directeur DCSP : Section IV (Importation)',
    );
    addImageFrame(
      s2,
      '17_chef_saisie_canevas_dock.png',
      8.85,
      1.36,
      3.92,
      3.12,
      'Tiroir « Sommaire » : contrôle d’avancement',
    );
    addBulletCard(
      s2,
      0.55,
      4.98,
      6.0,
      1.92,
      'Saisie fiable et sans erreur de calcul',
      [
        'Enregistrement en brouillon illimité et totaux automatiques Σ en temps réel.',
        'Rubrique I.D (TIAC) : ajoutez 1 ligne par foyer ou validez à vide si aucun foyer.',
        'Soumission sécurisée dès 100 % et téléchargement immédiat en Excel / PDF.',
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
        'Un bandeau rouge affiche le motif exact transmis par le Chef de division ou la DC.',
        'Le formulaire se déverrouille aussitôt : corrigez uniquement les rubriques ciblées.',
        'Cliquez sur « Retransmettre le rapport corrigé » (statut CORRIGE) pour validation.',
      ],
      C.rose,
    );
  }

  // =========================================================================
  // REPORTING OFFICIEL POWER BI (3 RICH ILLUSTRATED SLIDES FOR ALL PROFILES)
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
      'Reporting officiel (Power BI) · Studio multi-paramètres',
      'Sélectionner 1 à 8 paramètres : Période / Année / Entre années · Ensemble vs Séparément',
    );
    addImageFrame(
      s2,
      WORKFLOW_DIAGRAMS.studioPowerBi.filename,
      0.55,
      1.32,
      12.23,
      5.24,
      'Guide visuel annoté : filtrage Section › Rubrique, pré-sélections métier, comparaison 2024–2026, mode Ensemble (Superposé) vs Séparément (Fiches) et tableau croisé',
    );
  }

  {
    const s3 = pptx.addSlide();
    addHeader(
      s3,
      'Reporting officiel (Power BI) · Pilotage & Exports',
      'Analyses mensuelles / interannuelles & Exports officiels Excel BI et PDF',
    );
    addImageFrame(
      s3,
      '12_central_reporting.png',
      0.55,
      1.36,
      5.95,
      3.52,
      'Bandeau Période & Périmètre, suivi de couverture et indicateurs consolidés',
    );
    addImageFrame(
      s3,
      '20_central_reporting_2025.png',
      6.83,
      1.36,
      5.95,
      3.52,
      'Bilan annuel complet et comparaisons pluri-exercices (2024, 2025, 2026)',
    );
    const highlights = [
      {
        t: 'Classeur Excel BI (.xlsx)',
        d: '6+ onglets mobile-ready (sans blocage horizontal), graphiques vectoriels nets et onglet « Analyse comparative » synchronisé.',
        c: C.teal,
      },
      {
        t: 'Dossier exécutif PDF (.pdf)',
        d: 'En-tête officiel au nom exact de votre service ou région, 8 KPI, graphiques Ensemble ou Fiches et synthèse active DPA.',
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
      s3.addShape(pptx.ShapeType.roundRect, {
        x: hx,
        y: 5.36,
        w: 3.94,
        h: 1.5,
        rectRadius: 0.1,
        fill: { color: C.white },
        line: { color: C.border, width: 1 },
      });
      s3.addShape(pptx.ShapeType.rect, {
        x: hx,
        y: 5.36,
        w: 3.94,
        h: 0.08,
        fill: { color: h.c },
        line: { type: 'none' },
      });
      s3.addText(h.t, {
        x: hx + 0.16,
        y: 5.52,
        w: 3.62,
        h: 0.32,
        fontFace: FONT,
        fontSize: 11.8,
        bold: true,
        color: h.c,
      });
      s3.addText(h.d, {
        x: hx + 0.16,
        y: 5.88,
        w: 3.62,
        h: 0.88,
        fontFace: FONT,
        fontSize: 9.8,
        color: C.slate600,
      });
    });
  }

  // =========================================================================
  // FINAL SLIDE — ROLE-SCOPED PERMISSIONS MATRIX
  // =========================================================================
  {
    const s = pptx.addSlide();
    addHeader(
      s,
      'Synthèse & Matrice des droits (RBAC)',
      scope === 'regional' || scope === 'service'
        ? `Vos droits et périmètre — ${PROFILE_GUIDES[scope].title}`
        : 'Matrice complète des droits et responsabilités par profil',
    );

    const headerCells: PptxGenJS.TableCell[] =
      scope === 'regional'
        ? [
            { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
            { text: 'Directeur régional', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
            { text: 'Chef de division', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
          ]
        : scope === 'service'
          ? [
              { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
              { text: 'Chef de service / Directeur DCSP', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
            ]
          : [
              { text: 'Module / Action', options: { bold: true, color: C.white, fill: { color: C.navy } } },
              { text: 'Admin national', options: { bold: true, color: C.white, fill: { color: C.navy }, align: 'center' } },
              { text: 'Dir. centrale', options: { bold: true, color: C.white, fill: { color: C.teal }, align: 'center' } },
              { text: 'Dir. régionale', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
              { text: 'Chef division', options: { bold: true, color: C.white, fill: { color: C.navyMid }, align: 'center' } },
              { text: 'Chef service / DCSP', options: { bold: true, color: C.white, fill: { color: C.navy }, align: 'center' } },
            ];

    const bodyRows: PptxGenJS.TableRow[] = PERMISSION_MATRIX.map((r, idx) => {
      const bg = idx % 2 === 0 ? C.white : C.slate50;
      if (scope === 'regional') {
        return [
          { text: r.capability, options: { bold: true, color: C.navy, fill: { color: bg } } },
          { text: r.regional, options: { align: 'center', fill: { color: bg } } },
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
        { text: r.division, options: { align: 'center', fill: { color: bg } } },
        { text: r.service, options: { align: 'center', fill: { color: bg } } },
      ];
    });

    const colW =
      scope === 'regional'
        ? [4.63, 3.8, 3.8]
        : scope === 'service'
          ? [5.43, 6.8]
          : [2.83, 1.88, 1.88, 1.88, 1.88, 1.88];

    s.addTable([headerCells, ...bodyRows], {
      x: 0.55,
      y: 1.34,
      w: 12.23,
      colW,
      rowH: 0.45,
      fontFace: FONT,
      fontSize: scope === 'all' || scope === 'admin' || scope === 'central' ? 9.2 : 10.5,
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
      'Cloisonnement serveur strict : les données, les consolidations, le Reporting Power BI et le présent manuel (Web, PDF & PPTX) s’adaptent automatiquement à votre profil.',
      {
        x: 0.75,
        y: 6.46,
        w: 11.83,
        h: 0.34,
        fontFace: FONT,
        fontSize: 10.4,
        bold: true,
        color: C.navy,
      },
    );
  }

  const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const slug = isSingle ? scope : 'complet';
  const filename = `Presentation_VETRA_ONSSA_${slug}.pptx`;

  return new Response(new Uint8Array(out), {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
