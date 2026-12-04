import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'tutoriel', 'images');
fs.mkdirSync(OUT_DIR, { recursive: true });

type FontkitFont = ReturnType<typeof fontkit.create>;
let cachedFont: FontkitFont | null = null;

function getFont(): FontkitFont {
  if (!cachedFont) {
    const bytes = fs.readFileSync(path.join(ROOT, 'public', 'DejaVuSans.ttf'));
    cachedFont = fontkit.create(bytes);
  }
  return cachedFont;
}

function measureText(raw: string, fontSize: number): number {
  const font = getFont();
  const run = font.layout(raw);
  const scale = fontSize / font.unitsPerEm;
  let adv = 0;
  for (const p of run.positions) adv += p.xAdvance;
  return adv * scale;
}

function textPath(
  rawText: string,
  x: number,
  y: number,
  fontSize: number,
  fill: string,
  opts: { align?: 'start' | 'middle' | 'end'; bold?: boolean } = {},
): string {
  const text = String(rawText ?? '')
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/\u202f|\u00a0/g, ' ');
  if (!text) return '';

  const font = getFont();
  const run = font.layout(text);
  const scale = fontSize / font.unitsPerEm;
  let adv = 0;
  for (const p of run.positions) adv += p.xAdvance;
  const widthPx = adv * scale;

  let startX = x;
  if (opts.align === 'middle') startX = x - widthPx / 2;
  else if (opts.align === 'end') startX = x - widthPx;

  const strokeAttrs = opts.bold
    ? ` stroke="${fill}" stroke-width="${Math.round(font.unitsPerEm * 0.028)}" stroke-linejoin="round"`
    : '';

  const parts: string[] = [];
  let cursorX = 0;
  for (let i = 0; i < run.glyphs.length; i++) {
    const glyph = run.glyphs[i];
    const pos = run.positions[i];
    const d = glyph.path?.toSVG?.();
    if (d) {
      const gx = cursorX + (pos.xOffset || 0);
      const gy = pos.yOffset || 0;
      parts.push(
        `<path d="${d}" transform="translate(${gx}, ${gy})" fill="${fill}"${strokeAttrs}/>`,
      );
    }
    cursorX += pos.xAdvance;
  }
  if (!parts.length) return '';
  return `<g transform="translate(${startX.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(5)}, ${(-scale).toFixed(5)})">${parts.join('')}</g>`;
}

function wrapLines(raw: string, maxW: number, fontSize: number): string[] {
  const words = raw.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measureText(next, fontSize) > maxW) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function wrappedText(
  raw: string,
  x: number,
  y: number,
  maxW: number,
  fontSize: number,
  lineH: number,
  fill: string,
  opts: { align?: 'start' | 'middle' | 'end'; bold?: boolean } = {},
): string {
  const lines = wrapLines(raw, maxW, fontSize);
  return lines
    .map((ln, i) => textPath(ln, x, y + i * lineH, fontSize, fill, opts))
    .join('\n');
}

function arrowRight(x1: number, y: number, x2: number, color: string, dashed = false): string {
  const dash = dashed ? ' stroke-dasharray="7 5"' : '';
  return `
    <line x1="${x1}" y1="${y}" x2="${x2 - 10}" y2="${y}" stroke="${color}" stroke-width="2.6"${dash}/>
    <polygon points="${x2},${y} ${x2 - 12},${y - 6} ${x2 - 12},${y + 6}" fill="${color}"/>
  `;
}

function arrowDown(x: number, y1: number, y2: number, color: string, dashed = false): string {
  const dash = dashed ? ' stroke-dasharray="6 4"' : '';
  return `
    <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 - 10}" stroke="${color}" stroke-width="2.4"${dash}/>
    <polygon points="${x},${y2} ${x - 6},${y2 - 11} ${x + 6},${y2 - 11}" fill="${color}"/>
  `;
}

function shell(w: number, h: number, tag: string, title: string, subtitle: string, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="hdr" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0B253D"/>
      <stop offset="68%" stop-color="#133B5E"/>
      <stop offset="100%" stop-color="#0B6E69"/>
    </linearGradient>
    <filter id="shadow" x="-4%" y="-6%" width="108%" height="116%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0F172A" flood-opacity="0.08"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="18" fill="#F8FAFC"/>
  <rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="18" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>
  <path d="M 18 0 H ${w - 18} Q ${w} 0 ${w} 18 V 98 H 0 V 18 Q 0 0 18 0 Z" fill="url(#hdr)"/>
  <rect x="34" y="18" width="${Math.max(180, Math.round(measureText(tag, 11.5) + 26))}" height="24" rx="12" fill="rgba(255,255,255,0.14)"/>
  ${textPath(tag, 47, 34, 11.5, '#9DE5CD', { bold: true })}
  ${textPath(title, 34, 65, 22, '#FFFFFF', { bold: true })}
  ${textPath(subtitle, 34, 86, 12.8, '#DBEAFE')}
  ${textPath('ONSSA · DCA (DPA & DPPA) · e-Reporting', w - 34, 34, 11.5, '#CBD5E1', { align: 'end', bold: true })}
  ${body}
  <line x1="34" y1="${h - 34}" x2="${w - 34}" y2="${h - 34}" stroke="#E2E8F0" stroke-width="1"/>
  ${textPath('Schéma officiel du Manuel d’utilisation — Plateforme nationale e-Reporting · DCA (DPA & DPPA) · ONSSA', 34, h - 14, 10.5, '#64748B')}
  ${textPath('Gouvernance & Workflow', w - 34, h - 14, 10.5, '#0B6E69', { align: 'end', bold: true })}
</svg>`;
}

// ============================================================================
// DIAGRAM 1: WORKFLOW COMPLET DU CYCLE DE VIE D'UN RAPPORT MENSUEL
// ============================================================================
function buildWorkflowCycleSvg(): string {
  const W = 1400;
  const H = 720;

  const mainCards = [
    {
      x: 40,
      badge: 'ÉTAPE 1',
      code: 'NON INTRODUIT',
      actor: 'Début de période (M / A)',
      desc: 'Le service est attendu pour le mois en cours. Suivi en temps réel dans le tableau de bord.',
      bar: '#475569',
      bg: '#FFFFFF',
      pillBg: '#F1F5F9',
      pillTxt: '#334155',
      edit: 'Ouvert à la création',
    },
    {
      x: 312,
      badge: 'ÉTAPE 2',
      code: 'BROUILLON',
      actor: 'Chef de service (SV / DCSP)',
      desc: 'Saisie progressive par rubrique habilitée, totaux auto Σ, sauvegarde brouillon libre (0 → 100 %).',
      bar: '#6D28D9',
      bg: '#FFFFFF',
      pillBg: '#F5F3FF',
      pillTxt: '#5B21B6',
      edit: 'Modifiable librement',
    },
    {
      x: 584,
      badge: 'ÉTAPE 3',
      code: 'SOUMIS (100 %)',
      actor: 'Chef de service (SV / DCSP)',
      desc: 'Toutes les rubriques sont complètes. Le rapport est transmis officiellement à la hiérarchie.',
      bar: '#D97706',
      bg: '#FFFBEB',
      pillBg: '#FEF3C7',
      pillTxt: '#92400E',
      edit: 'Verrouillé lecture seule',
    },
    {
      x: 856,
      badge: 'ÉTAPE 4',
      code: 'CONTRÔLE',
      actor: 'Chef de division / DC',
      desc: 'Relecture des tonnages, contrôles II.A/II.B, TIAC et PV. Le DR et le Dir. DCSP disposent du droit de regard.',
      bar: '#1D4ED8',
      bg: '#EFF6FF',
      pillBg: '#DBEAFE',
      pillTxt: '#1E40AF',
      edit: 'Décision : Valider / Révoquer',
    },
    {
      x: 1128,
      badge: 'ÉTAPE 5',
      code: 'VALIDE',
      actor: 'Chef de division / DC',
      desc: 'Approbation officielle. Alimente instantanément la consolidation et le Reporting Power BI.',
      bar: '#0B6E69',
      bg: '#ECFDF5',
      pillBg: '#D1FAE5',
      pillTxt: '#065F46',
      edit: 'Officiel · Inclus Power BI',
    },
  ];

  const cardW = 232;
  const cardY = 148;
  const cardH = 228;

  const cardsSvg = mainCards
    .map((c, idx) => {
      const next = idx < mainCards.length - 1
        ? arrowRight(c.x + cardW + 4, cardY + 114, mainCards[idx + 1].x - 4, '#0F2D47')
        : '';
      return `
        <g filter="url(#shadow)">
          <rect x="${c.x}" y="${cardY}" width="${cardW}" height="${cardH}" rx="14" fill="${c.bg}" stroke="#CBD5E1" stroke-width="1.2"/>
          <path d="M ${c.x + 14} ${cardY} H ${c.x + cardW - 14} Q ${c.x + cardW} ${cardY} ${c.x + cardW} ${cardY + 14} V ${cardY + 46} H ${c.x} V ${cardY + 14} Q ${c.x} ${cardY} ${c.x + 14} ${cardY} Z" fill="${c.bar}"/>
        </g>
        ${textPath(c.badge, c.x + 14, cardY + 18, 9.8, 'rgba(255,255,255,0.85)', { bold: true })}
        ${textPath(c.code, c.x + 14, cardY + 37, 13.5, '#FFFFFF', { bold: true })}
        ${textPath(c.actor, c.x + 14, cardY + 70, 11.2, '#0F2D47', { bold: true })}
        ${wrappedText(c.desc, c.x + 14, cardY + 94, cardW - 28, 11, 16, '#334155')}
        <rect x="${c.x + 14}" y="${cardY + 186}" width="${cardW - 28}" height="28" rx="7" fill="${c.pillBg}"/>
        ${textPath(c.edit, c.x + cardW / 2, cardY + 204, 10.3, c.pillTxt, { align: 'middle', bold: true })}
        ${next}
      `;
    })
    .join('\n');

  // Revocation & correction loop panel below
  const loopY = 432;
  const loopSvg = `
    <!-- Connector down from Contrôle & Valide to Revocation Loop -->
    <path d="M 972 ${cardY + cardH} V 412 H 498 V ${loopY}" fill="none" stroke="#BE123C" stroke-width="2.5" stroke-dasharray="7 5"/>
    <polygon points="498,${loopY} 492,${loopY - 11} 504,${loopY - 11}" fill="#BE123C"/>
    <path d="M 1244 ${cardY + cardH} V 412 H 972" fill="none" stroke="#BE123C" stroke-width="2" stroke-dasharray="5 5"/>
    <rect x="650" y="396" width="290" height="24" rx="12" fill="#FFE4E6" stroke="#FDA4AF" stroke-width="1"/>
    ${textPath('Si anomalie détectée (DV ou DC)', 795, 412, 10.8, '#9F1239', { align: 'middle', bold: true })}

    <!-- Revocation Loop Container -->
    <rect x="40" y="${loopY}" width="1320" height="224" rx="16" fill="#FFF1F2" stroke="#FECDD3" stroke-width="1.5"/>
    ${textPath('BOUCLE DE RÉVOCATION TRACÉE & CORRECTION (GARANTIE QUALITÉ DES DONNÉES)', 64, loopY + 30, 12.5, '#9F1239', { bold: true })}

    <!-- Box A: REVOQUE DV / DC -->
    <g filter="url(#shadow)">
      <rect x="64" y="${loopY + 48}" width="388" height="154" rx="12" fill="#FFFFFF" stroke="#FDA4AF" stroke-width="1.4"/>
      <rect x="64" y="${loopY + 48}" width="8" height="154" rx="4" fill="#BE123C"/>
    </g>
    <rect x="86" y="${loopY + 62}" width="176" height="24" rx="6" fill="#FFE4E6"/>
    ${textPath('REVOQUE DV / REVOQUE DC', 94, loopY + 78, 10.8, '#9F1239', { bold: true })}
    ${textPath('Origine tracée · Motif obligatoire', 86, loopY + 104, 12.2, '#0F2D47', { bold: true })}
    ${wrappedText('• REVOQUE DV : renvoyé par le Chef de division régionale. • REVOQUE DC : renvoyé par la Direction centrale (même après validation). Le motif exact s’affiche en bandeau rouge chez le service.', 86, loopY + 124, 348, 10.8, 15.5, '#475569')}

    ${arrowRight(458, loopY + 125, 504, '#BE123C')}

    <!-- Box B: CORRECTION SERVICE -->
    <g filter="url(#shadow)">
      <rect x="510" y="${loopY + 48}" width="376" height="154" rx="12" fill="#FFFFFF" stroke="#93C5FD" stroke-width="1.4"/>
      <rect x="510" y="${loopY + 48}" width="8" height="154" rx="4" fill="#2563EB"/>
    </g>
    <rect x="532" y="${loopY + 62}" width="184" height="24" rx="6" fill="#DBEAFE"/>
    ${textPath('RÉOUVERTURE → CORRIGE', 540, loopY + 78, 10.8, '#1E40AF', { bold: true })}
    ${textPath('Rectification par le Chef de service / DCSP', 532, loopY + 104, 12.2, '#0F2D47', { bold: true })}
    ${wrappedText('Le formulaire se déverrouille aussitôt. Le service ajuste uniquement les rubriques signalées, enregistre puis clique sur « Retransmettre le rapport corrigé » (statut CORRIGE).', 532, loopY + 124, 336, 10.8, 15.5, '#475569')}

    ${arrowRight(892, loopY + 125, 938, '#0B6E69')}

    <!-- Box C: RE-VALIDATION -->
    <g filter="url(#shadow)">
      <rect x="944" y="${loopY + 48}" width="392" height="154" rx="12" fill="#FFFFFF" stroke="#6EE7B7" stroke-width="1.4"/>
      <rect x="944" y="${loopY + 48}" width="8" height="154" rx="4" fill="#0B6E69"/>
    </g>
    <rect x="966" y="${loopY + 62}" width="188" height="24" rx="6" fill="#D1FAE5"/>
    ${textPath('VALIDATION FINALE · VALIDE', 974, loopY + 78, 10.8, '#065F46', { bold: true })}
    ${textPath('Intégration Reporting Power BI & Exports', 966, loopY + 104, 12.2, '#0F2D47', { bold: true })}
    ${wrappedText('Après vérification des corrections, le contrôleur valide définitivement le rapport. Les chiffres corrigés actualisent immédiatement les consolidations, KPI et graphiques Power BI.', 966, loopY + 124, 352, 10.8, 15.5, '#475569')}
  `;

  return shell(
    W,
    H,
    'WORKFLOW OFFICIEL · CIRCUIT DE VALIDATION',
    'Cycle de vie complet d’un rapport mensuel d’activité',
    'De l’ouverture du mois à la validation officielle alimentant le Reporting Power BI — incluant la boucle tracée de révocation DV / DC',
    `${textPath('FLUX NOMINAL DE COLLECTE ET VALIDATION MENSUELLE', 40, 130, 12, '#0F2D47', { bold: true })}${cardsSvg}${loopSvg}`,
  );
}

// ============================================================================
// DIAGRAM 2: ARCHITECTURE TERRITORIALE & GOUVERNANCE RBAC (76 SERVICES)
// ============================================================================
function buildGovernanceSvg(): string {
  const W = 1400;
  const H = 720;

  const levels = [
    {
      y: 132,
      h: 112,
      title: 'NIVEAU NATIONAL (ADMINISTRATION CENTRALE · DPA)',
      color: '#0B253D',
      bg: '#F0F6FC',
      border: '#93C5FD',
      cards: [
        {
          x: 340,
          w: 485,
          role: 'ADMIN_NATIONAL · Administrateur national',
          scope: 'Périmètre : 12 DR · 12 Divisions · 76 Services (71 SV + 5 DCSP)',
          actions: 'Gestion structure, comptes, habilitations rubriques, réinitialisations MDP, supervision.',
          accent: '#0B253D',
        },
        {
          x: 845,
          w: 500,
          role: 'DIRECTION_CENTRALE · Direction centrale DPA',
          scope: 'Périmètre : National complet (toutes régions et services)',
          actions: 'Pilotage carte Maroc, Validation nationale, Révocation DC, Total consolidé, Reporting Power BI.',
          accent: '#0B6E69',
        },
      ],
    },
    {
      y: 286,
      h: 112,
      title: 'NIVEAU RÉGIONAL & DCSP (12 DR · 12 DIVISIONS · 5 DIR. DCSP)',
      color: '#0B6E69',
      bg: '#ECFDF5',
      border: '#6EE7B7',
      cards: [
        {
          x: 340,
          w: 485,
          role: 'DIRECTEUR_REGIONAL & DIRECTEUR_DCSP · Droit de regard',
          scope: 'DR : Région (SV + DCSP) · Dir. DCSP : Son poste frontalier (rattaché au DR)',
          actions: 'Supervision uniquement (ne saisit pas, ne valide pas) : Tableau de bord, Consultation, Exports & Power BI.',
          accent: '#0F766E',
        },
        {
          x: 845,
          w: 500,
          role: 'CHEF_DIVISION · Chef de division vétérinaire (12 Divisions)',
          scope: 'Périmètre : Tous les SV territoriaux + SV frontalier DCSP de sa division',
          actions: 'Contrôle qualité des rapports SOUMIS/CORRIGE, Validation (VALIDE), Révocation DV motivée & Consolidation.',
          accent: '#1D4ED8',
        },
      ],
    },
    {
      y: 440,
      h: 124,
      title: 'NIVEAU OPÉRATIONNEL (76 SERVICES VÉTÉRINAIRES OFFICIELS)',
      color: '#B45309',
      bg: '#FFFBEB',
      border: '#FCD34D',
      cards: [
        {
          x: 340,
          w: 485,
          role: 'CHEF_SERVICE · 71 Services vétérinaires territoriaux',
          scope: 'Périmètre : Son service provincial / préfectoral uniquement',
          actions: 'Saisie guidée en cascade (19 rubriques : Sections I, II, III, V, VI), Brouillon, Soumission 100 %, Corrections & BI.',
          accent: '#B45309',
        },
        {
          x: 845,
          w: 500,
          role: 'CHEF_SERVICE (Frontalier) · 5 Services vétérinaires DCSP',
          scope: 'Périmètre : Son service frontalier DCSP (validé par le Chef de division)',
          actions: 'Saisie ciblée Section IV (Contrôles à l’importation), Brouillon, Soumission 100 %, Corrections & Exports après validation.',
          accent: '#7C3AED',
        },
      ],
    },
  ];

  const rowsSvg = levels
    .map((lv, idx) => {
      const connector =
        idx < levels.length - 1
          ? arrowDown(180, lv.y + lv.h + 2, levels[idx + 1].y - 2, '#0F2D47')
          : '';
      const cardsHtml = lv.cards
        .map(
          (c) => `
          <g filter="url(#shadow)">
            <rect x="${c.x}" y="${lv.y + 12}" width="${c.w}" height="${lv.h - 24}" rx="11" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
            <rect x="${c.x}" y="${lv.y + 12}" width="7" height="${lv.h - 24}" rx="3.5" fill="${c.accent}"/>
          </g>
          ${textPath(c.role, c.x + 20, lv.y + 34, 12.2, '#0F2D47', { bold: true })}
          ${textPath(c.scope, c.x + 20, lv.y + 53, 10.6, c.accent, { bold: true })}
          ${wrappedText(c.actions, c.x + 20, lv.y + 72, c.w - 32, 10.5, 14.5, '#475569')}
        `,
        )
        .join('\n');

      return `
        <rect x="40" y="${lv.y}" width="1320" height="${lv.h}" rx="14" fill="${lv.bg}" stroke="${lv.border}" stroke-width="1.3"/>
        <rect x="54" y="${lv.y + 16}" width="268" height="${lv.h - 32}" rx="10" fill="${lv.color}"/>
        ${wrappedText(lv.title, 70, lv.y + 44, 236, 11.8, 16, '#FFFFFF', { bold: true })}
        ${cardsHtml}
        ${connector}
      `;
    })
    .join('\n');

  const bottomBanner = `
    <rect x="40" y="592" width="1320" height="72" rx="12" fill="#0F2D47"/>
    ${textPath('RÈGLE DE CLOISONNEMENT SERVEUR (RBAC STRICT) :', 64, 620, 12, '#9DE5CD', { bold: true })}
    ${textPath('Chaque utilisateur ne consulte, ne télécharge et n’exporte (Rapports, Total consolidé, Reporting Power BI, Manuel d’utilisation) que son périmètre autorisé.', 64, 643, 11.8, '#FFFFFF')}
  `;

  return shell(
    W,
    H,
    'ARCHITECTURE TERRITORIALE & SÉCURITÉ RBAC',
    'Hiérarchie nationale ONSSA – DPA : 12 DR · 12 Divisions · 76 Services',
    'Cloisonnement strict des données, des validations et du manuel d’utilisation selon les 6 rôles officiels',
    `${rowsSvg}${bottomBanner}`,
  );
}

// ============================================================================
// DIAGRAM 3: PARCOURS DE SAISIE MENSUELLE EN CASCADE (CHEF DE SERVICE / DCSP)
// ============================================================================
function buildSaisieCascadeSvg(): string {
  const W = 1400;
  const H = 700;

  // Top 5 numbered workflow steps
  const steps = [
    { n: '1', t: 'Période (M / A)', d: 'Choisir le mois et l’année dans le bandeau supérieur.' },
    { n: '2', t: 'Section (I → VI)', d: 'Sélectionner la grande section du canevas DPA.' },
    { n: '3', t: 'Cascade claire', d: 'Choisir Sous-section › Rubrique active (libellé complet).' },
    { n: '4', t: 'Saisie & Totaux Σ', d: 'Saisir les chiffres, totaux auto Σ et Enregistrer brouillon.' },
    { n: '5', t: 'Soumission 100 %', d: 'Valider chaque rubrique puis Soumettre le rapport.' },
  ];

  const stepW = 240;
  const stepsSvg = steps
    .map((st, i) => {
      const sx = 40 + i * 270;
      const arr = i < steps.length - 1 ? arrowRight(sx + stepW + 4, 178, sx + 266, '#0B6E69') : '';
      return `
        <g filter="url(#shadow)">
          <rect x="${sx}" y="128" width="${stepW}" height="104" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        </g>
        <circle cx="${sx + 28}" cy="158" r="15" fill="#0B6E69"/>
        ${textPath(st.n, sx + 28, 163, 13, '#FFFFFF', { align: 'middle', bold: true })}
        ${textPath(st.t, sx + 52, 163, 12.8, '#0F2D47', { bold: true })}
        ${wrappedText(st.d, sx + 16, 188, stepW - 32, 10.6, 15, '#475569')}
        ${arr}
      `;
    })
    .join('\n');

  // Visual Schematic of the NEW Cascading Selector (addressing user's original screenshot!)
  const uiY = 266;
  const uiSvg = `
    <rect x="40" y="${uiY}" width="1320" height="378" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
    <rect x="40" y="${uiY}" width="1320" height="44" rx="16" fill="#F1F5F9"/>
    <rect x="40" y="${uiY + 28}" width="1320" height="16" fill="#F1F5F9"/>
    ${textPath('APERÇU GUIDÉ — NAVIGATION EN CASCADE SANS AMALGAME (SECTION › SOUS-SECTION › RUBRIQUE)', 64, uiY + 27, 12, '#0F2D47', { bold: true })}

    <!-- Level 1: Sections Bar -->
    <rect x="64" y="${uiY + 62}" width="1272" height="52" rx="10" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1"/>
    ${textPath('① SECTION', 80, uiY + 93, 10.8, '#64748B', { bold: true })}
    <rect x="176" y="${uiY + 72}" width="198" height="32" rx="8" fill="#0B253D"/>
    ${textPath('I · Marché local ✓', 275, uiY + 92, 11.5, '#FFFFFF', { align: 'middle', bold: true })}
    <rect x="386" y="${uiY + 72}" width="188" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('II · Établissements ✓', 480, uiY + 92, 11.2, '#334155', { align: 'middle' })}
    <rect x="586" y="${uiY + 72}" width="150" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('III · Transport ✓', 661, uiY + 92, 11.2, '#334155', { align: 'middle' })}
    <rect x="748" y="${uiY + 72}" width="162" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('V · Exportation ✓', 829, uiY + 92, 11.2, '#334155', { align: 'middle' })}
    <rect x="922" y="${uiY + 72}" width="162" height="32" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('VI · Laboratoire ✓', 1003, uiY + 92, 11.2, '#334155', { align: 'middle' })}
    <rect x="1100" y="${uiY + 72}" width="218" height="32" rx="8" fill="#ECFDF5" stroke="#6EE7B7"/>
    ${textPath('DCSP : IV · Importation', 1209, uiY + 92, 11, '#065F46', { align: 'middle', bold: true })}

    <!-- Level 2: Cascading Sous-section + Rubrique active -->
    <rect x="64" y="${uiY + 130}" width="1272" height="82" rx="12" fill="#F0FDF4" stroke="#86EFAC" stroke-width="1.3"/>
    ${textPath('② SOUS-SECTION (MARCHÉ LOCAL)', 84, uiY + 154, 10.5, '#0B6E69', { bold: true })}
    <rect x="84" y="${uiY + 164}" width="420" height="36" rx="8" fill="#FFFFFF" stroke="#0B6E69" stroke-width="1.4"/>
    ${textPath('I.A · Établissements (7/7 complètes)  ▾', 100, uiY + 187, 12, '#0F2D47', { bold: true })}

    ${arrowRight(516, uiY + 182, 560, '#0B6E69')}

    ${textPath('③ RUBRIQUE ACTIVE (INTITULÉ COMPLET — AUCUNE TRONCATURE)', 572, uiY + 154, 10.5, '#0B6E69', { bold: true })}
    <rect x="572" y="${uiY + 164}" width="744" height="36" rx="8" fill="#FFFFFF" stroke="#0B6E69" stroke-width="1.4"/>
    ${textPath('I.A.1 · Contrôle des viandes rouges (abattoirs agréés)  ✓  ▾', 590, uiY + 187, 12, '#0F2D47', { bold: true })}

    <!-- Level 3: Data Table + Action Bar -->
    <rect x="64" y="${uiY + 228}" width="836" height="126" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
    <rect x="64" y="${uiY + 228}" width="836" height="30" rx="8" fill="#0F2D47"/>
    ${textPath('Éléments à renseigner', 80, uiY + 247, 10.8, '#FFFFFF', { bold: true })}
    ${textPath('Bovins', 440, uiY + 247, 10.8, '#FFFFFF', { align: 'middle', bold: true })}
    ${textPath('Ovins', 550, uiY + 247, 10.8, '#FFFFFF', { align: 'middle', bold: true })}
    ${textPath('Caprins', 660, uiY + 247, 10.8, '#FFFFFF', { align: 'middle', bold: true })}
    ${textPath('Σ Total auto', 816, uiY + 247, 10.8, '#9DE5CD', { align: 'middle', bold: true })}

    ${textPath('Effectif abattu (têtes)', 80, uiY + 282, 11.2, '#334155', { bold: true })}
    ${textPath('146', 440, uiY + 282, 11.5, '#0F2D47', { align: 'middle' })}
    ${textPath('437', 550, uiY + 282, 11.5, '#0F2D47', { align: 'middle' })}
    ${textPath('99', 660, uiY + 282, 11.5, '#0F2D47', { align: 'middle' })}
    <rect x="752" y="${uiY + 266}" width="128" height="24" rx="5" fill="#D1FAE5"/>
    ${textPath('682', 816, uiY + 282, 11.5, '#065F46', { align: 'middle', bold: true })}

    <line x1="76" y1="${uiY + 300}" x2="886" y2="${uiY + 300}" stroke="#E2E8F0"/>
    ${textPath('Quantités contrôlées (T)', 80, uiY + 326, 11.2, '#334155', { bold: true })}
    ${textPath('36,5', 440, uiY + 326, 11.5, '#0F2D47', { align: 'middle' })}
    ${textPath('11,2', 550, uiY + 326, 11.5, '#0F2D47', { align: 'middle' })}
    ${textPath('2,4', 660, uiY + 326, 11.5, '#0F2D47', { align: 'middle' })}
    <rect x="752" y="${uiY + 310}" width="128" height="24" rx="5" fill="#D1FAE5"/>
    ${textPath('50,1 T', 816, uiY + 326, 11.5, '#065F46', { align: 'middle', bold: true })}

    <!-- Right Action Box -->
    <rect x="920" y="${uiY + 228}" width="416" height="126" rx="10" fill="#EFF6FF" stroke="#93C5FD" stroke-width="1.2"/>
    ${textPath('④ CONTRÔLES & ACTIONS DE FIN D’ÉTAPE', 938, uiY + 252, 11, '#1E40AF', { bold: true })}
    ${wrappedText('• Enregistrer en brouillon à tout moment sans perte.\n• Boutons Précédente / Suivante & Sommaire global.\n• Déverrouillage immédiat en cas de REVOQUE DV/DC.\n• Bouton « Soumettre le rapport » actif dès 100 %.', 938, uiY + 276, 384, 10.8, 17, '#1E293B')}
  `;

  return shell(
    W,
    H,
    'WORKFLOW OPÉRATIONNEL · SAISIE MENSUELLE',
    'Parcours guidé de saisie en cascade (Chef de service provincial & frontalier DCSP)',
    'Navigation hiérarchique claire Section › Sous-section › Rubrique complète, calculs automatiques Σ et soumission à 100 %',
    `${stepsSvg}${uiSvg}`,
  );
}

// ============================================================================
// DIAGRAM 4: WORKFLOW COMPLET DU REPORTING OFFICIEL POWER BI
// ============================================================================
function buildReportingPowerBiWorkflowSvg(): string {
  const W = 1400;
  const H = 740;

  const cols = [
    {
      x: 40,
      w: 298,
      step: 'ÉTAPE 1 · FILTRES',
      title: 'Période & Périmètre',
      color: '#0B253D',
      bg: '#F0F6FC',
      items: [
        'Source : rapports VALIDE uniquement (cloisonnés par rôle).',
        'Type : Mensuel (M vs M-1) ou Annuel (N vs N-1).',
        'Exercices : 2024, 2025, 2026 et suivants.',
        'Comparer : Global, multi-Régions ou multi-Services.',
        'Filtre Rubriques : cibler 1 ou plusieurs rubriques.',
      ],
    },
    {
      x: 368,
      w: 306,
      step: 'ÉTAPE 2 · 4 ONGLETS BI',
      title: 'Pilotage exécutif DPA',
      color: '#0B6E69',
      bg: '#ECFDF5',
      items: [
        'Tableau de bord BI : ruban 8 KPI + sparklines cliquables.',
        'Graphiques filières II.A, classement DR/SV, PV & cadence.',
        'Indicateurs DPA : synthèse officielle + TIAC + matrice II.A/II.B.',
        'Suivi des transmissions : couverture %, retards & file à traiter.',
        'Détail par rubrique : exploration fine cliquable vers courbe.',
      ],
    },
    {
      x: 704,
      w: 326,
      step: 'ÉTAPE 3 · STUDIO POWER BI',
      title: 'Analyse multi-paramètres',
      color: '#1D4ED8',
      bg: '#EFF6FF',
      items: [
        'Filtrer Section › Rubrique › Recherche rapide.',
        'Sélectionner 1 à 8 paramètres (ou pré-sélection métier).',
        '3 horizons : Sur la période · Sur l’année · Entre années.',
        '2 modes : Ensemble (Superposé) vs Séparément (Fiches).',
        'Visuels : Courbes, Histogramme groupé & Tableau croisé.',
      ],
    },
    {
      x: 1060,
      w: 300,
      step: 'ÉTAPE 4 · EXPORTS OFFICIELS',
      title: 'Diffusion & Décision',
      color: '#B45309',
      bg: '#FFFBEB',
      items: [
        'Excel BI (.xlsx) : 6+ onglets, graphiques vectoriels nets, mobile-ready.',
        'Onglet « Analyse comparative » calé sur votre sélection BI.',
        'Dossier exécutif PDF (.pdf) : KPI, graphiques Ensemble/Fiches, DPA.',
        'Envoi E-mail direct (PDF joint) & Partage en 1 clic.',
        'En-tête officiel avec nom exact du service ou de la région.',
      ],
    },
  ];

  const colY = 132;
  const colH = 428;

  const colsSvg = cols
    .map((c, idx) => {
      const arr =
        idx < cols.length - 1
          ? arrowRight(c.x + c.w + 3, colY + 210, cols[idx + 1].x - 3, '#0F2D47')
          : '';
      const bullets = c.items
        .map((it, bi) => {
          const by = colY + 96 + bi * 64;
          return `
            <rect x="${c.x + 14}" y="${by - 16}" width="${c.w - 28}" height="54" rx="8" fill="#FFFFFF" stroke="#E2E8F0"/>
            <circle cx="${c.x + 28}" cy="${by + 2}" r="4" fill="${c.color}"/>
            ${wrappedText(it, c.x + 40, by + 5, c.w - 64, 10.6, 14.8, '#334155')}
          `;
        })
        .join('\n');

      return `
        <g filter="url(#shadow)">
          <rect x="${c.x}" y="${colY}" width="${c.w}" height="${colH}" rx="14" fill="${c.bg}" stroke="#CBD5E1" stroke-width="1.2"/>
          <path d="M ${c.x + 14} ${colY} H ${c.x + c.w - 14} Q ${c.x + c.w} ${colY} ${c.x + c.w} ${colY + 14} V ${colY + 66} H ${c.x} V ${colY + 14} Q ${c.x} ${colY} ${c.x + 14} ${colY} Z" fill="${c.color}"/>
        </g>
        ${textPath(c.step, c.x + 16, colY + 24, 10, 'rgba(255,255,255,0.85)', { bold: true })}
        ${textPath(c.title, c.x + 16, colY + 50, 15, '#FFFFFF', { bold: true })}
        ${bullets}
        ${arr}
      `;
    })
    .join('\n');

  const bottomTip = `
    <rect x="40" y="586" width="1320" height="96" rx="14" fill="#0B253D"/>
    ${textPath('SYNCHRONISATION TOTALE ENTRE L’ÉCRAN POWER BI ET LES EXPORTS EXCEL / PDF', 64, 616, 12.8, '#9DE5CD', { bold: true })}
    ${wrappedText('Chaque paramètre coché dans le Studio multi-paramètres, l’horizon temporel choisi (Sur la période / Sur l’année / Entre années) ainsi que la disposition retenue (Ensemble Superposé ou Séparément en Fiches individuelles) sont automatiquement reproduits à l’identique dans le classeur Excel BI et dans le dossier exécutif PDF.', 64, 640, 1272, 11.4, 17, '#E2E8F0')}
  `;

  return shell(
    W,
    H,
    'WORKFLOW DÉCISIONNEL · REPORTING OFFICIEL POWER BI',
    'Chaîne analytique complète : de la donnée validée aux exports exécutifs',
    'Exploitation interactive multi-paramètres, comparaisons mensuelles / annuelles / interannuelles et diffusion officielle Excel & PDF',
    `${colsSvg}${bottomTip}`,
  );
}

// ============================================================================
// DIAGRAM 5: VUE ANNOTÉE DU STUDIO POWER BI MULTI-PARAMÈTRES
// ============================================================================
function buildStudioPowerBiAnnotatedSvg(): string {
  const W = 1400;
  const H = 760;

  const badge = (num: string, x: number, y: number, color = '#BE123C') => `
    <circle cx="${x}" cy="${y}" r="14" fill="${color}" stroke="#FFFFFF" stroke-width="2.5"/>
    ${textPath(num, x, y + 4.5, 12.5, '#FFFFFF', { align: 'middle', bold: true })}
  `;

  const body = `
    <!-- Studio Outer Mockup Frame -->
    <g filter="url(#shadow)">
      <rect x="40" y="122" width="1320" height="468" rx="16" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.5"/>
    </g>

    <!-- Studio Top Bar -->
    <path d="M 56 122 H 1344 Q 1360 122 1360 138 V 176 H 40 V 138 Q 40 122 56 122 Z" fill="#0F2D47"/>
    ${textPath('Studio d’analyse multi-paramètres (Power BI) · Comparaison sur la période, sur l’année ou entre années', 64, 155, 13.5, '#FFFFFF', { bold: true })}
    <rect x="1126" y="135" width="210" height="28" rx="14" fill="rgba(157,229,205,0.2)"/>
    ${textPath('3 / 8 paramètres sélectionnés', 1231, 153, 11, '#9DE5CD', { align: 'middle', bold: true })}

    <!-- Row 1: Filters & Presets -->
    <rect x="62" y="192" width="1276" height="72" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
    ${textPath('Section', 78, 212, 10, '#64748B', { bold: true })}
    <rect x="78" y="219" width="230" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('I · Marché local  ▾', 92, 239, 11.2, '#0F2D47', { bold: true })}

    ${textPath('Rubrique', 324, 212, 10, '#64748B', { bold: true })}
    <rect x="324" y="219" width="286" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('I.A.1 · Contrôle des viandes rouges  ▾', 338, 239, 11.2, '#0F2D47', { bold: true })}

    ${textPath('Pré-sélections rapides métier', 630, 212, 10, '#0B6E69', { bold: true })}
    <rect x="630" y="219" width="176" height="32" rx="7" fill="#0B6E69"/>
    ${textPath('Viandes rouges (Abattage)', 718, 239, 10.6, '#FFFFFF', { align: 'middle', bold: true })}
    <rect x="816" y="219" width="172" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Contrôles & Saisies PAOA', 902, 239, 10.5, '#334155', { align: 'middle' })}
    <rect x="998" y="219" width="166" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Éval. vs Inspections II.A', 1081, 239, 10.5, '#334155', { align: 'middle' })}
    <rect x="1174" y="219" width="146" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Import vs Export', 1247, 239, 10.5, '#334155', { align: 'middle' })}
    ${badge('1', 64, 194)}

    <!-- Row 2: Selected Parameter Chips + Controls -->
    <rect x="62" y="276" width="1276" height="58" rx="10" fill="#F0F9FF" stroke="#BAE6FD"/>
    <rect x="78" y="290" width="184" height="30" rx="15" fill="#0B6E69"/>
    ${textPath('● Effectif abattu (têtes) ×', 170, 309, 10.5, '#FFFFFF', { align: 'middle', bold: true })}
    <rect x="272" y="290" width="174" height="30" rx="15" fill="#1D4ED8"/>
    ${textPath('● Quantités contrôlées (T) ×', 359, 309, 10.5, '#FFFFFF', { align: 'middle', bold: true })}
    <rect x="456" y="290" width="150" height="30" rx="15" fill="#D97706"/>
    ${textPath('● Quantités saisies (T) ×', 531, 309, 10.5, '#FFFFFF', { align: 'middle', bold: true })}
    ${badge('2', 64, 278)}

    <!-- Horizon & Layout toggles -->
    <rect x="646" y="288" width="286" height="34" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <rect x="650" y="292" width="90" height="26" rx="6" fill="#FFFFFF"/>
    ${textPath('Période', 695, 309, 10.4, '#475569', { align: 'middle' })}
    <rect x="742" y="292" width="90" height="26" rx="6" fill="#FFFFFF"/>
    ${textPath('Sur l’année', 787, 309, 10.4, '#475569', { align: 'middle' })}
    <rect x="834" y="292" width="94" height="26" rx="6" fill="#0F2D47"/>
    ${textPath('Entre années', 881, 309, 10.4, '#FFFFFF', { align: 'middle', bold: true })}
    ${badge('3', 790, 278, '#1D4ED8')}

    <rect x="946" y="288" width="222" height="34" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <rect x="950" y="292" width="104" height="26" rx="6" fill="#0B6E69"/>
    ${textPath('Ensemble', 1002, 309, 10.4, '#FFFFFF', { align: 'middle', bold: true })}
    <rect x="1056" y="292" width="108" height="26" rx="6" fill="#FFFFFF"/>
    ${textPath('Séparément', 1110, 309, 10.4, '#475569', { align: 'middle' })}
    ${badge('4', 1058, 278, '#0B6E69')}

    <rect x="1180" y="288" width="144" height="34" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Courbes | Barres', 1252, 309, 10.4, '#0F2D47', { align: 'middle', bold: true })}

    <!-- Row 3: Left Combined Chart + Right Separate Cards + Pivot Table -->
    <!-- Left panel: Combined Chart -->
    <rect x="62" y="350" width="618" height="222" rx="12" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Mode « Ensemble (Superposé) » — Comparaison interannuelle 2024 · 2025 · 2026', 80, 374, 11.5, '#0F2D47', { bold: true })}
    <!-- Simple clean vector chart bars & trend -->
    <line x1="94" y1="530" x2="652" y2="530" stroke="#94A3B8" stroke-width="1.2"/>
    <line x1="94" y1="485" x2="652" y2="485" stroke="#E2E8F0" stroke-dasharray="4 3"/>
    <line x1="94" y1="440" x2="652" y2="440" stroke="#E2E8F0" stroke-dasharray="4 3"/>
    <line x1="94" y1="395" x2="652" y2="395" stroke="#E2E8F0" stroke-dasharray="4 3"/>
    <!-- 2024 bars -->
    <rect x="148" y="454" width="32" height="76" rx="4" fill="#0B6E69"/>
    <rect x="184" y="476" width="32" height="54" rx="4" fill="#1D4ED8"/>
    <rect x="220" y="502" width="32" height="28" rx="4" fill="#D97706"/>
    ${textPath('2024', 200, 550, 11.2, '#334155', { align: 'middle', bold: true })}
    <!-- 2025 bars -->
    <rect x="322" y="426" width="32" height="104" rx="4" fill="#0B6E69"/>
    <rect x="358" y="452" width="32" height="78" rx="4" fill="#1D4ED8"/>
    <rect x="394" y="492" width="32" height="38" rx="4" fill="#D97706"/>
    ${textPath('2025', 374, 550, 11.2, '#334155', { align: 'middle', bold: true })}
    <!-- 2026 bars -->
    <rect x="496" y="402" width="32" height="128" rx="4" fill="#0B6E69"/>
    <rect x="532" y="432" width="32" height="98" rx="4" fill="#1D4ED8"/>
    <rect x="568" y="484" width="32" height="46" rx="4" fill="#D97706"/>
    ${textPath('2026', 548, 550, 11.2, '#334155', { align: 'middle', bold: true })}
    ${badge('5', 666, 364, '#0B6E69')}

    <!-- Right panel: Pivot Table + Separate Mode Preview -->
    <rect x="700" y="350" width="638" height="222" rx="12" fill="#FFFFFF" stroke="#CBD5E1"/>
    ${textPath('Tableau croisé comparatif (exporté dans Excel « Analyse comparative » & PDF)', 718, 374, 11.5, '#0F2D47', { bold: true })}
    <rect x="716" y="388" width="606" height="28" rx="6" fill="#0F2D47"/>
    ${textPath('Paramètre sélectionné', 728, 406, 10.2, '#FFFFFF', { bold: true })}
    ${textPath('2024', 1020, 406, 10.2, '#FFFFFF', { align: 'end', bold: true })}
    ${textPath('2025', 1104, 406, 10.2, '#FFFFFF', { align: 'end', bold: true })}
    ${textPath('2026', 1188, 406, 10.2, '#FFFFFF', { align: 'end', bold: true })}
    ${textPath('Évol.', 1306, 406, 10.2, '#9DE5CD', { align: 'end', bold: true })}

    ${textPath('● Effectif abattu (têtes)', 728, 440, 10.5, '#0B6E69', { bold: true })}
    ${textPath('42 180', 1020, 440, 10.5, '#334155', { align: 'end' })}
    ${textPath('48 640', 1104, 440, 10.5, '#334155', { align: 'end' })}
    ${textPath('53 910', 1188, 440, 10.5, '#0F2D47', { align: 'end', bold: true })}
    ${textPath('+10,8 %', 1306, 440, 10.5, '#059669', { align: 'end', bold: true })}

    <line x1="720" y1="454" x2="1318" y2="454" stroke="#E2E8F0"/>
    ${textPath('● Quantités contrôlées (T)', 728, 476, 10.5, '#1D4ED8', { bold: true })}
    ${textPath('9 840', 1020, 476, 10.5, '#334155', { align: 'end' })}
    ${textPath('11 420', 1104, 476, 10.5, '#334155', { align: 'end' })}
    ${textPath('12 790', 1188, 476, 10.5, '#0F2D47', { align: 'end', bold: true })}
    ${textPath('+12,0 %', 1306, 476, 10.5, '#059669', { align: 'end', bold: true })}

    <line x1="720" y1="490" x2="1318" y2="490" stroke="#E2E8F0"/>
    ${textPath('● Quantités saisies (T)', 728, 512, 10.5, '#D97706', { bold: true })}
    ${textPath('142', 1020, 512, 10.5, '#334155', { align: 'end' })}
    ${textPath('168', 1104, 512, 10.5, '#334155', { align: 'end' })}
    ${textPath('181', 1188, 512, 10.5, '#0F2D47', { align: 'end', bold: true })}
    ${textPath('+7,7 %', 1306, 512, 10.5, '#D97706', { align: 'end', bold: true })}

    <rect x="716" y="530" width="606" height="30" rx="6" fill="#ECFDF5" stroke="#A7F3D0"/>
    ${textPath('Astuce : basculez sur « Séparément » (④) pour une fiche individuelle par unité (têtes vs tonnes).', 730, 549, 10.2, '#065F46', { bold: true })}
    ${badge('6', 1326, 364, '#B45309')}

    <!-- Numbered Legend Footer -->
    <rect x="40" y="610" width="1320" height="96" rx="14" fill="#F1F5F9" stroke="#CBD5E1"/>
    ${textPath('LÉGENDE DES COMMANDES DU STUDIO POWER BI :', 62, 634, 11.2, '#0F2D47', { bold: true })}
    ${textPath('① Filtrage Section › Rubrique + Pré-sélections métier', 62, 660, 10.8, '#334155')}
    ${textPath('② Paramètres actifs cochés (1 à 8 indicateurs)', 470, 660, 10.8, '#334155')}
    ${textPath('③ Horizon : Période / Année / Entre années (3–10 ans)', 880, 660, 10.8, '#334155')}
    ${textPath('④ Disposition : Ensemble (Superposé) vs Séparément (Fiches)', 62, 686, 10.8, '#334155')}
    ${textPath('⑤ Graphique vectoriel interactif (Courbes ou Barres)', 470, 686, 10.8, '#334155')}
    ${textPath('⑥ Tableau croisé comparatif synchronisé avec Excel & PDF', 880, 686, 10.8, '#334155')}
  `;

  return shell(
    W,
    H,
    'GUIDE VISUEL ANNOTÉ · STUDIO POWER BI',
    'Exploitation du Studio d’analyse multi-paramètres (Power BI)',
    'Sélection libre de 1 à 8 paramètres, comparaisons mensuelles / annuelles / interannuelles et affichage Ensemble ou Séparément',
    body,
  );
}

// ============================================================================
// DIAGRAM 6: ARCHITECTURE MULTIDIVISIONNELLE DCA (DPA & DPPA)
// ============================================================================
function buildDcaArchitectureSvg(): string {
  const W = 1400;
  const H = 740;

  const body = `
    <!-- Top Banner: Direction du Contrôle de l'Alimentation (DCA) -->
    <g filter="url(#shadow)">
      <rect x="40" y="122" width="1320" height="106" rx="14" fill="#0F2D47" stroke="#0B6E69" stroke-width="2"/>
      <rect x="40" y="122" width="10" height="106" rx="5" fill="#15946F"/>
    </g>
    <rect x="68" y="138" width="235" height="24" rx="12" fill="#15946F"/>
    ${textPath('PILOTAGE TRANSVERSAL DCA', 185.5, 154, 11, '#FFFFFF', { align: 'middle', bold: true })}
    ${textPath('Direction du Contrôle de l’Alimentation (DCA) — Vision consolidée nationale', 320, 156, 16.5, '#FFFFFF', { bold: true })}
    ${wrappedText(
      'Rôle DIRECTION_DCA (+ ADMIN_NATIONAL) : suivi simultané DPA & DPPA (taux de transmission, taux de validation, rapports manquants, comparatif des 12 DR, exports Excel/PDF DCA) avec ségrégation stricte des grandeurs métiers (aucune addition d’unités incompatibles entre DPA et DPPA).',
      68,
      184,
      1265,
      11.5,
      16.5,
      '#DBEAFE',
    )}

    ${arrowDown(370, 228, 272, '#0B6E69')}
    ${arrowDown(1030, 228, 272, '#0369A1')}

    <!-- Left Space: DPA -->
    <g filter="url(#shadow)">
      <rect x="40" y="274" width="635" height="210" rx="14" fill="#FFFFFF" stroke="#0B6E69" stroke-width="2"/>
      <rect x="40" y="274" width="635" height="44" rx="14" fill="#0B6E69"/>
      <rect x="40" y="302" width="635" height="16" fill="#0B6E69"/>
    </g>
    ${textPath('ESPACE MÉTIER 1 · DPA (Division des Produits Animaux)', 62, 302, 14, '#FFFFFF', { bold: true })}
    ${textPath('• Direction centrale DPA (DIRECTION_CENTRALE) : périmètre DPA exclusif.', 62, 344, 11.5, '#1E293B', { bold: true })}
    ${textPath('• SV Provinciaux (71) : 19 rubriques (Sections I, II, III, V et VI).', 62, 368, 11.2, '#334155')}
    ${textPath('• SV Frontaliers DCSP (5) : Section IV (Contrôles à l’importation PAOA).', 62, 392, 11.2, '#334155')}
    ${textPath('• Workflow indépendant (BROUILLON → SOUMIS → VALIDE / REVOQUE DV ou DC).', 62, 416, 11.2, '#334155')}
    ${textPath('• Reporting BI DPA (8 KPI, Studio multi-paramètres, consolidation & exports).', 62, 440, 11.2, '#334155')}
    <rect x="62" y="452" width="590" height="22" rx="6" fill="#ECFDF5" stroke="#A7F3D0"/>
    ${textPath('Socle DPA existant 100 % préservé — historiques et règles inchangés', 357, 467, 10.5, '#065F46', { align: 'middle', bold: true })}

    <!-- Right Space: DPPA -->
    <g filter="url(#shadow)">
      <rect x="725" y="274" width="635" height="210" rx="14" fill="#FFFFFF" stroke="#0369A1" stroke-width="2"/>
      <rect x="725" y="274" width="635" height="44" rx="14" fill="#0369A1"/>
      <rect x="725" y="302" width="635" height="16" fill="#0369A1"/>
    </g>
    ${textPath('ESPACE MÉTIER 2 · DPPA (Pêche & Aquaculture)', 747, 302, 14, '#FFFFFF', { bold: true })}
    ${textPath('• Direction centrale DPPA (DIRECTION_DPPA) : périmètre DPPA exclusif.', 747, 344, 11.5, '#1E293B', { bold: true })}
    ${textPath('• SV Provinciaux (71) : 11 rubriques (Sections I à X, dont IX auto-calculée).', 747, 368, 11.2, '#334155')}
    ${textPath('• SV Frontaliers DCSP (5) : Sections V (Import/Export), VI (Destinations) & IX.', 747, 392, 11.2, '#334155')}
    ${textPath('• Workflow indépendant DPPA (aucune interférence avec les statuts DPA).', 747, 416, 11.2, '#334155')}
    ${textPath('• Reporting BI DPPA (8 KPI Pêche/Aqua., Studio BI, consolidation & exports).', 747, 440, 11.2, '#334155')}
    <rect x="747" y="452" width="590" height="22" rx="6" fill="#E0F2FE" stroke="#7DD3FC"/>
    ${textPath('Parité fonctionnelle complète : saisie décimale 2 chiffres (T) + Section IX verrouillée', 1042, 467, 10.5, '#075985', { align: 'middle', bold: true })}

    ${arrowDown(370, 484, 526, '#0F2D47')}
    ${arrowDown(1030, 484, 526, '#0F2D47')}

    <!-- Bottom Shared Layer: Mutualized Accounts & Single Sign-On -->
    <g filter="url(#shadow)">
      <rect x="40" y="528" width="1320" height="156" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.6"/>
      <rect x="40" y="528" width="1320" height="36" rx="14" fill="#F1F5F9"/>
      <rect x="40" y="550" width="1320" height="14" fill="#F1F5F9"/>
    </g>
    ${textPath('SOCLE MUTUALISÉ · AUTHENTIFICATION UNIQUE & COMPTES PARTAGÉS (12 DR · 12 DIVISIONS · 76 SERVICES)', 62, 551, 12, '#0F2D47', { bold: true })}

    <!-- 3 Shared Profile Cards -->
    <rect x="62" y="578" width="408" height="90" rx="10" fill="#F8FAFC" stroke="#CBD5E1"/>
    ${textPath('1. Services vétérinaires (71 SV + 5 DCSP)', 78, 599, 12, '#0F2D47', { bold: true })}
    ${wrappedText('Un seul compte CHEF_SERVICE pour saisir et soumettre séparément le rapport mensuel DPA et le rapport mensuel DPPA via le sélecteur d’espace.', 78, 619, 376, 10.5, 14.5, '#334155')}

    <rect x="496" y="578" width="408" height="90" rx="10" fill="#F8FAFC" stroke="#CBD5E1"/>
    ${textPath('2. Niveau régional (DR, Dir. DCSP & Chef division)', 512, 599, 12, '#0F2D47', { bold: true })}
    ${wrappedText('Un seul compte mutualisé : le Chef de division valide/révoque DPA et DPPA indépendamment ; le DR et le Dir. DCSP exercent leur droit de regard sur les deux.', 512, 619, 376, 10.5, 14.5, '#334155')}

    <rect x="930" y="578" width="408" height="90" rx="10" fill="#F8FAFC" stroke="#CBD5E1"/>
    ${textPath('3. Administration nationale (8 rôles RBAC)', 946, 599, 12, '#0F2D47', { bold: true })}
    ${wrappedText('Paramétrage des divisions autorisées par utilisateur (DPA / DPPA), gestion des rôles DIRECTION_DPPA et DIRECTION_DCA, et habilitations par division.', 946, 619, 376, 10.5, 14.5, '#334155')}
  `;

  return shell(
    W,
    H,
    'ARCHITECTURE MULTIDIVISIONNELLE · DCA',
    'Plateforme unique e-Reporting : Pilotage DCA, Espace DPA & Espace DPPA',
    'Authentification unique, comptes mutualisés, séparation stricte des canevas/workflows et gouvernance des 8 rôles',
    body,
  );
}

// ============================================================================
// DIAGRAM 7: CANEVAS OFFICIEL DPPA (SECTIONS I A X) & SECTION IX AUTO-CALCULÉE
// ============================================================================
function buildDppaCanevasWorkflowSvg(): string {
  const W = 1400;
  const H = 760;

  const cards = [
    {
      x: 40,
      y: 124,
      w: 422,
      h: 228,
      color: '#0369A1',
      soft: '#E0F2FE',
      tag: 'MARCHÉ LOCAL & RAPPELS',
      title: 'Sections I, II & III (SV Provinciaux)',
      lines: [
        '• I — Quais de débarquement, Halles aux poissons, PDA/VDP et Marchés de gros (Inspectées & Saisies en T, attestations & CSO).',
        '• II — Restauration collective & points de vente (commissions mixtes, sorties SV, tonnages contrôlés/saisis, PV).',
        '• III — Rappels & Retraits : tableau dynamique multi-lignes (nature, quantité, unité T/boîtes, motif, établissement, mesures).',
      ],
    },
    {
      x: 489,
      y: 124,
      w: 422,
      h: 228,
      color: '#0B6E69',
      soft: '#ECFDF5',
      tag: 'ÉTABLISSEMENTS & AQUACULTURE',
      title: 'Sections IV, IV bis & VII (SV Provinciaux)',
      lines: [
        '• IV — Établissements de traitement PP & PDP (farine/huile de poisson, PP inspectés/saisis en T, CSO & Laissez-Passer).',
        '• IV bis — Mollusques bivalves & poissons vivants (centres de conditionnement, purification, fermes aquacoles, CSO & LP).',
        '• VII — Suivi sanitaire (inspections partielles sur 13 catégories d’établissements, bateaux côtiers/hauturiers à escargots).',
      ],
    },
    {
      x: 938,
      y: 124,
      w: 422,
      h: 228,
      color: '#B45309',
      soft: '#FEF3C7',
      tag: 'IMPORT / EXPORT · LABO · PV',
      title: 'Sections V, VI, VIII & X',
      lines: [
        '• V (SV + DCSP) — Importations (Admis / Non admis) & Exportations (Contrôlé / Refoulé) PP, PDP, Aquaculture, Naissains, Escargots.',
        '• VI (SV + DCSP) — Exportations selon 9 destinations (UE, Brésil, UEE, Chine, Afrique, Golfe, USA, Australie, Autres) + CSE.',
        '• VIII — Prélèvements officiels (Microbiologie, Chimie, Non-conformités).  • X — Nature des 4 catégories de PV dressés.',
      ],
    },
  ];

  const cardsSvg = cards
    .map(
      (c) => `
      <g filter="url(#shadow)">
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="14" fill="#FFFFFF" stroke="${c.color}" stroke-width="1.6"/>
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="38" rx="14" fill="${c.color}"/>
        <rect x="${c.x}" y="${c.y + 24}" width="${c.w}" height="14" fill="${c.color}"/>
      </g>
      ${textPath(c.tag, c.x + 16, c.y + 24, 10.8, '#FFFFFF', { bold: true })}
      ${textPath(c.title, c.x + 16, c.y + 62, 13, '#0F2D47', { bold: true })}
      ${c.lines
        .map((ln, idx) =>
          wrappedText(ln, c.x + 16, c.y + 84 + idx * 48, c.w - 32, 10.3, 13.8, '#334155'),
        )
        .join('\n')}
    `,
    )
    .join('\n');

  const body = `
    ${cardsSvg}

    ${arrowDown(251, 352, 396, '#0369A1')}
    ${arrowDown(700, 352, 396, '#0B6E69')}
    ${arrowDown(1149, 352, 396, '#B45309')}

    <!-- Highlight Box: Section IX Auto-Calculated -->
    <g filter="url(#shadow)">
      <rect x="40" y="398" width="1320" height="122" rx="14" fill="#E0F2FE" stroke="#0369A1" stroke-width="2"/>
      <rect x="40" y="398" width="10" height="122" rx="5" fill="#0369A1"/>
    </g>
    <rect x="68" y="414" width="275" height="24" rx="12" fill="#0369A1"/>
    ${textPath('SECTION IX · AUTO-CALCULÉE', 205.5, 430, 11, '#FFFFFF', { align: 'middle', bold: true })}
    ${textPath('Certification des Produits de la Pêche et Aquaculture (Renseignement automatique — lecture seule)', 360, 432, 15, '#0F2D47', { bold: true })}
    ${wrappedText(
      'Renseignée automatiquement en temps réel à partir des certificats saisis dans les sections I (attestations & CSO halles/MG), IV (CSO & LP PP/PDP), IV bis (CSO & LP Aquaculture) et V (certificats export/import, non-admission et refoulement). Verrouillée en lecture seule et non bloquante dans la progression séquentielle (de DPPA.VIII vers DPPA.X).',
      68,
      462,
      1264,
      11.3,
      16,
      '#1E293B',
    )}

    ${arrowDown(700, 520, 560, '#0F2D47')}

    <!-- Bottom 3 Governance / Output Rules -->
    <g filter="url(#shadow)">
      <rect x="40" y="562" width="422" height="136" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
      <rect x="489" y="562" width="422" height="136" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
      <rect x="938" y="562" width="422" height="136" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
    </g>

    <rect x="40" y="562" width="422" height="7" rx="3.5" fill="#0369A1"/>
    ${textPath('Règles de saisie & Formatage DPPA', 58, 592, 13, '#0F2D47', { bold: true })}
    ${wrappedText('• Quantités en Tonnes (T) : nombres positifs à 2 décimales exactes (ex. 145,35 T). • Effectifs, PV, inspections et certificats : nombres entiers ≥ 0. • Totaux Σ recalculés côté serveur.', 58, 616, 386, 10.6, 15.5, '#334155')}

    <rect x="489" y="562" width="422" height="7" rx="3.5" fill="#0B6E69"/>
    ${textPath('Périmètre DCSP & Workflow indépendant', 507, 592, 13, '#0F2D47', { bold: true })}
    ${wrappedText('• Les 5 postes frontaliers DCSP saisissent les Sections V, VI et visualisent IX. • Validation (Chef de division) et révocation (DV ou Direction DPPA) indépendantes de DPA.', 507, 616, 386, 10.6, 15.5, '#334155')}

    <rect x="938" y="562" width="422" height="7" rx="3.5" fill="#B45309"/>
    ${textPath('Reporting BI DPPA & Exports officiels', 956, 592, 13, '#0F2D47', { bold: true })}
    ${wrappedText('• 4 onglets BI DPPA, 8 KPI Pêche/Aquaculture, Studio multi-paramètres, consolidation multi-services DPPA et exports officiels Excel (.xlsx) & PDF.', 956, 616, 386, 10.6, 15.5, '#334155')}
  `;

  return shell(
    W,
    H,
    'ESPACE MÉTIER DPPA · CANEVAS SECTIONS I À X',
    'Structure du canevas officiel DPPA, Section IX auto-calculée & Reporting BI',
    'Contrôle sanitaire des Produits de la Pêche et de l’Aquaculture — Saisie guidée, validation indépendante et restitution BI',
    body,
  );
}

async function main() {
  const diagrams: { file: string; svg: string }[] = [
    { file: 'wf_01_cycle_vie_rapport.png', svg: buildWorkflowCycleSvg() },
    { file: 'wf_02_gouvernance_perimetres.png', svg: buildGovernanceSvg() },
    { file: 'wf_03_saisie_mensuelle.png', svg: buildSaisieCascadeSvg() },
    { file: 'wf_04_reporting_powerbi.png', svg: buildReportingPowerBiWorkflowSvg() },
    { file: 'wf_05_studio_powerbi_schema.png', svg: buildStudioPowerBiAnnotatedSvg() },
    { file: 'wf_06_architecture_dca_dpa_dppa.png', svg: buildDcaArchitectureSvg() },
    { file: 'wf_07_canevas_dppa_sections.png', svg: buildDppaCanevasWorkflowSvg() },
  ];

  for (const d of diagrams) {
    if (/<text[\s>]/i.test(d.svg)) {
      throw new Error(`Unexpected <text> tag in ${d.file}`);
    }
    const png = await sharp(Buffer.from(d.svg, 'utf8')).png({ compressionLevel: 9 }).toBuffer();
    const outPath = path.join(OUT_DIR, d.file);
    fs.writeFileSync(outPath, png);
    console.log(`Generated ${d.file} (${(png.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
