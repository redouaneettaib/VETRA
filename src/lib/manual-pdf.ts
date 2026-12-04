import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument, rgb, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { attachment } from './pdf-tables';
import {
  AUTH_FIGURES,
  DPPA_MANUAL_SECTIONS,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  WORKFLOW_DIAGRAMS,
  WORKFLOW_STAGES,
  type ManualFigure,
  type ManualProfileKey,
} from './user-manual-content';

const PROFILE_ORDER: ManualProfileKey[] = [
  'admin',
  'central',
  'regional',
  'service',
];

const A4_W = 595.28;
const A4_H = 841.89;
const M = 36;
const INNER = A4_W - 2 * M;

const COL = {
  navy: rgb(0.047, 0.169, 0.278), // #0C2B47
  navyMid: rgb(0.086, 0.239, 0.38), // #163D61
  teal: rgb(0.043, 0.431, 0.412), // #0B6E69
  tealSoft: rgb(0.914, 0.969, 0.949), // #E9F7F2
  tealBorder: rgb(0.66, 0.86, 0.8),
  amber: rgb(0.706, 0.325, 0.035),
  amberSoft: rgb(0.996, 0.953, 0.78),
  rose: rgb(0.745, 0.071, 0.235),
  roseSoft: rgb(1, 0.894, 0.902),
  blue: rgb(0.114, 0.306, 0.847),
  ink: rgb(0.059, 0.09, 0.165), // #0F172A
  slate700: rgb(0.2, 0.255, 0.333),
  slate600: rgb(0.278, 0.333, 0.412),
  slate500: rgb(0.392, 0.455, 0.545),
  slate100: rgb(0.945, 0.961, 0.976),
  slate50: rgb(0.973, 0.98, 0.988),
  border: rgb(0.84, 0.89, 0.93),
  white: rgb(1, 1, 1),
  mintText: rgb(0.616, 0.898, 0.804), // #9DE5CD
  skyText: rgb(0.859, 0.918, 0.996), // #DBEAFE
};

const jpegBufferCache = new Map<string, Buffer | null>();

async function loadOptimizedJpeg(filename: string): Promise<Buffer | null> {
  if (jpegBufferCache.has(filename)) return jpegBufferCache.get(filename) ?? null;
  try {
    const fullPath = path.join(
      process.cwd(),
      'public',
      'tutoriel',
      'images',
      filename,
    );
    const bytes = await fs.readFile(fullPath);
    const jpg = await sharp(bytes)
      .flatten({ background: '#ffffff' })
      .resize({ width: 1400, withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    jpegBufferCache.set(filename, jpg);
    return jpg;
  } catch {
    jpegBufferCache.set(filename, null);
    return null;
  }
}

export async function buildUserManualPdf(scope: 'all' | ManualProfileKey) {
  const generatedOn = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const isSingle = scope !== 'all';
  const targetProfiles = isSingle
    ? [PROFILE_GUIDES[scope]]
    : PROFILE_ORDER.map((k) => PROFILE_GUIDES[k]);

  const docTitle = isSingle
    ? `Manuel d’utilisation — ${PROFILE_GUIDES[scope].title}`
    : 'Manuel complet d’utilisation — Tous profils (4 Volets)';

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(docTitle);
  doc.setAuthor('ONSSA — Direction du Contrôle de l’Alimentation (DCA · DPA & DPPA)');
  doc.setSubject('Documentation officielle illustrée e-Reporting (DCA · DPA & DPPA — ONSSA)');

  const publicFile = (rel: string) =>
    fs.readFile(path.join(process.cwd(), 'public', rel));

  const [font, onssaLogo, appLogo] = await Promise.all([
    publicFile('DejaVuSans.ttf').then((b) => doc.embedFont(b, { subset: true })),
    publicFile('ONSSA_officiel.jpg').then((b) => doc.embedJpg(b)),
    publicFile('e-reporting-officiel.jpg').then((b) => doc.embedJpg(b)),
  ]);

  // Cache embedded images so identical figures are embedded only once per PDF
  const imageCache = new Map<string, PDFImage | null>();
  async function loadFigureImage(filename: string): Promise<PDFImage | null> {
    if (imageCache.has(filename)) return imageCache.get(filename) ?? null;
    const jpg = await loadOptimizedJpeg(filename);
    if (!jpg) {
      imageCache.set(filename, null);
      return null;
    }
    const img = await doc.embedJpg(jpg);
    imageCache.set(filename, img);
    return img;
  }

  function wrap(raw: unknown, maxW: number, size: number): string[] {
    const clean = String(raw ?? '')
      .replace(/[\x00-\x1f]/g, ' ')
      .replace(/\u202f|\u00a0/g, ' ')
      .trim();
    if (!clean) return [''];
    const lines: string[] = [];
    let cur = '';
    for (const word of clean.split(/\s+/)) {
      if (!word) continue;
      if (cur && font.widthOfTextAtSize(`${cur} ${word}`, size) > maxW) {
        lines.push(cur);
        cur = '';
      }
      if (font.widthOfTextAtSize(word, size) <= maxW) {
        cur += (cur ? ' ' : '') + word;
      } else {
        for (const ch of word) {
          if (font.widthOfTextAtSize(cur + ch, size) > maxW) {
            lines.push(cur);
            cur = '';
          }
          cur += ch;
        }
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function drawText(
    p: PDFPage,
    text: string,
    x: number,
    yPos: number,
    size: number,
    color = COL.ink,
  ) {
    p.drawText(text, { x, y: yPos, font, size, color });
  }

  // =========================================================================
  // PAGE 1 — INSTITUTIONAL COVER PAGE (NAVY & TEAL)
  // =========================================================================
  {
    const cover = doc.addPage([A4_W, A4_H]);
    cover.drawRectangle({ x: 0, y: 0, width: A4_W, height: A4_H, color: COL.navy });
    cover.drawRectangle({ x: 0, y: 0, width: A4_W, height: 185, color: COL.navyMid });
    cover.drawRectangle({ x: 0, y: 0, width: 14, height: A4_H, color: COL.teal });
    cover.drawRectangle({ x: 0, y: 185, width: A4_W, height: 4, color: COL.teal });

    // Top White Logo Pill (ONSSA + e-Reporting)
    const pillW = 254;
    const pillH = 66;
    cover.drawRectangle({
      x: M + 8,
      y: A4_H - 106,
      width: pillW,
      height: pillH,
      color: COL.white,
    });
    const onssaFit = onssaLogo.scaleToFit(98, 46);
    const appFit = appLogo.scaleToFit(110, 46);
    cover.drawImage(onssaLogo, {
      x: M + 22,
      y: A4_H - 106 + (pillH - onssaFit.height) / 2,
      width: onssaFit.width,
      height: onssaFit.height,
    });
    cover.drawLine({
      start: { x: M + 132, y: A4_H - 96 },
      end: { x: M + 132, y: A4_H - 50 },
      thickness: 1,
      color: COL.border,
    });
    cover.drawImage(appLogo, {
      x: M + 144,
      y: A4_H - 106 + (pillH - appFit.height) / 2,
      width: appFit.width,
      height: appFit.height,
    });

    // Cover Eyebrow & Main Title
    drawText(
      cover,
      'DOCUMENTATION OFFICIELLE ILLUSTRÉE · ONSSA – DCA (DPA & DPPA)',
      M + 8,
      A4_H - 150,
      9.5,
      COL.mintText,
    );

    const coverTitleLines = wrap(
      isSingle
        ? `Manuel d’utilisation illustré\n${PROFILE_GUIDES[scope].title}`
        : 'Manuel complet d’utilisation — Plateforme e-Reporting (DCA · DPA & DPPA)',
      INNER - 16,
      22,
    );
    let cy = A4_H - 186;
    for (const line of coverTitleLines) {
      drawText(cover, line, M + 8, cy, 22, COL.white);
      cy -= 28;
    }

    const coverSub = isSingle
      ? `${PROFILE_GUIDES[scope].voletNumber} (${PROFILE_GUIDES[scope].rolesLabel}) — Procédures illustrées DPA & DPPA, schémas de workflow officiels, canevas DPPA (Sections I–X) et Reporting Power BI.`
      : 'Guide opérationnel complet en 4 volets (Administrateur national, Directions centrales DCA / DPA / DPPA, Direction régionale / Dir. DCSP / Division, Chef de service SV & DCSP), architecture multidivisionnelle DCA, canevas DPA & DPPA et Reporting officiel Power BI.';
    cy -= 6;
    for (const line of wrap(coverSub, INNER - 16, 10.8)) {
      drawText(cover, line, M + 8, cy, 10.8, COL.skyText);
      cy -= 15.5;
    }

    // Highlight Metrics Strip on Cover
    const kpiTop = cy - 22;
    const stats = [
      { v: 'DPA & DPPA', l: 'Pilotage transversal DCA' },
      { v: '76 Services', l: '12 DR · 71 SV + 5 DCSP' },
      {
        v: isSingle ? PROFILE_GUIDES[scope].voletNumber : '4 Volets',
        l: isSingle ? PROFILE_GUIDES[scope].rolesLabel : '8 Profils RBAC',
      },
      { v: 'Power BI', l: 'BI DPA, BI DPPA & DCA' },
    ];
    const statW = (INNER - 16 - 3 * 10) / 4;
    stats.forEach((st, idx) => {
      const sx = M + 8 + idx * (statW + 10);
      cover.drawRectangle({
        x: sx,
        y: kpiTop - 54,
        width: statW,
        height: 54,
        color: COL.navyMid,
        borderColor: COL.teal,
        borderWidth: 1,
      });
      drawText(cover, st.v, sx + 10, kpiTop - 24, 13.5, COL.mintText);
      const lbl = wrap(st.l, statW - 16, 7.6)[0] ?? st.l;
      drawText(cover, lbl, sx + 10, kpiTop - 42, 7.6, COL.skyText);
    });

    // Cover Content Cards
    const cardsStart = kpiTop - 78;
    if (!isSingle) {
      const cardW = (INNER - 16 - 12) / 2;
      const cardH = 104;
      PROFILE_ORDER.forEach((key, idx) => {
        const g = PROFILE_GUIDES[key];
        const colIdx = idx % 2;
        const rowIdx = Math.floor(idx / 2);
        const cx = M + 8 + colIdx * (cardW + 12);
        const cardY = cardsStart - rowIdx * (cardH + 12) - cardH;
        cover.drawRectangle({
          x: cx,
          y: cardY,
          width: cardW,
          height: cardH,
          color: COL.navyMid,
          borderColor: COL.border,
          borderWidth: 0.6,
        });
        cover.drawRectangle({
          x: cx,
          y: cardY + cardH - 4,
          width: cardW,
          height: 4,
          color: COL.teal,
        });
        const cardTitle = wrap(`${g.voletNumber} · ${g.title}`, cardW - 22, 9.6)[0] ?? g.title;
        drawText(cover, cardTitle, cx + 11, cardY + cardH - 22, 9.6, COL.white);
        drawText(cover, g.rolesLabel, cx + 11, cardY + cardH - 35, 7.4, COL.mintText);
        let ty = cardY + cardH - 50;
        for (const ln of wrap(g.mission, cardW - 22, 8).slice(0, 4)) {
          drawText(cover, ln, cx + 11, ty, 8, COL.skyText);
          ty -= 11.2;
        }
      });
    } else {
      const g = PROFILE_GUIDES[scope];
      const boxH = 204;
      const boxY = cardsStart - boxH;
      cover.drawRectangle({
        x: M + 8,
        y: boxY,
        width: INNER - 16,
        height: boxH,
        color: COL.navyMid,
        borderColor: COL.teal,
        borderWidth: 1,
      });
      drawText(cover, `Périmètre officiel — ${g.title}`, M + 22, boxY + boxH - 24, 11.5, COL.mintText);
      let ty = boxY + boxH - 43;
      for (const ln of wrap(g.scopeSummary, INNER - 48, 9)) {
        drawText(cover, ln, M + 22, ty, 9, COL.white);
        ty -= 13;
      }
      ty -= 8;
      drawText(cover, 'Modules couverts dans cette édition dédiée :', M + 22, ty, 9.2, COL.mintText);
      ty -= 15;
      for (const mod of g.keyModules.slice(0, 5)) {
        const modLn = wrap(`• ${mod}`, INNER - 52, 8.4)[0] ?? mod;
        drawText(cover, modLn, M + 24, ty, 8.4, COL.skyText);
        ty -= 13.5;
      }
    }

    // Cover Footer Metadata
    drawText(
      cover,
      'Office National de Sécurité Sanitaire des Produits Alimentaires (ONSSA)',
      M + 8,
      142,
      10,
      COL.white,
    );
    drawText(
      cover,
      'Direction du Contrôle de l’Alimentation (DCA) — Division des Produits Animaux (DPA) & Division des Produits de la Pêche et de l’Aquaculture (DPPA)',
      M + 8,
      125,
      8.1,
      COL.skyText,
    );
    drawText(
      cover,
      `Édition officielle illustrée · Générée le ${generatedOn}`,
      M + 8,
      64,
      8.8,
      COL.mintText,
    );
    drawText(
      cover,
      isSingle
        ? `Diffusion restreinte : profil ${PROFILE_GUIDES[scope].title}`
        : 'Diffusion complète : Administrateur national & Directions centrales (DCA, DPA, DPPA)',
      M + 8,
      46,
      8.5,
      COL.skyText,
    );
  }

  // =========================================================================
  // CONTENT PAGES ENGINE
  // =========================================================================
  let page: PDFPage = doc.addPage([A4_W, A4_H]);
  let y = A4_H - 68;
  let figureCounter = 0;

  function drawRunningHeader(p: PDFPage) {
    p.drawRectangle({ x: 0, y: A4_H - 44, width: A4_W, height: 44, color: COL.slate50 });
    p.drawLine({
      start: { x: M, y: A4_H - 44 },
      end: { x: A4_W - M, y: A4_H - 44 },
      thickness: 0.8,
      color: COL.border,
    });
    const smallLogo = onssaLogo.scaleToFit(54, 24);
    p.drawImage(onssaLogo, {
      x: M,
      y: A4_H - 34,
      width: smallLogo.width,
      height: smallLogo.height,
    });
    const headerTitle =
      wrap(`ONSSA · DCA (DPA & DPPA) · ${docTitle}`, INNER - smallLogo.width - 96, 8.2)[0] ??
      docTitle;
    drawText(
      p,
      headerTitle,
      M + smallLogo.width + 12,
      A4_H - 25,
      8.2,
      COL.navy,
    );
    drawText(p, generatedOn, A4_W - M - 76, A4_H - 25, 7.8, COL.slate500);
  }

  drawRunningHeader(page);

  function newPage() {
    page = doc.addPage([A4_W, A4_H]);
    drawRunningHeader(page);
    y = A4_H - 66;
  }

  function ensureSpace(needed: number) {
    if (y - needed < 48) newPage();
  }

  function drawSectionBanner(tag: string, heading: string, subtitle?: string, forceNewPage = false) {
    if (forceNewPage && y < A4_H - 110) newPage();
    const headLines = wrap(heading, INNER - 28, 13);
    const subLines = subtitle ? wrap(subtitle, INNER - 28, 8.5) : [];
    const h = 28 + headLines.length * 16 + subLines.length * 11.5;
    ensureSpace(h + 24);
    page.drawRectangle({ x: M, y: y - h, width: INNER, height: h, color: COL.navy });
    page.drawRectangle({ x: M, y: y - h, width: 6, height: h, color: COL.teal });
    drawText(page, tag.toUpperCase(), M + 16, y - 16, 7.8, COL.mintText);
    headLines.forEach((ln, idx) => {
      drawText(page, ln, M + 16, y - 33 - idx * 16, 13, COL.white);
    });
    const subStart = y - 33 - headLines.length * 16 + 2;
    subLines.forEach((ln, idx) => {
      drawText(page, ln, M + 16, subStart - idx * 11.5, 8.5, COL.skyText);
    });
    y -= h + 14;
  }

  function drawSubheading(heading: string, badge?: string) {
    ensureSpace(34);
    page.drawRectangle({ x: M, y: y - 18, width: 4, height: 18, color: COL.teal });
    const badgeW = badge ? Math.min(220, font.widthOfTextAtSize(badge, 7.4) + 14) : 0;
    const headMaxW = INNER - 16 - (badge ? badgeW + 10 : 0);
    const headLine = wrap(heading, headMaxW, 10.8)[0] ?? heading;
    drawText(page, headLine, M + 12, y - 13, 10.8, COL.navy);
    if (badge) {
      const bx = A4_W - M - badgeW;
      page.drawRectangle({ x: bx, y: y - 18, width: badgeW, height: 16, color: COL.tealSoft });
      const badgeLine = wrap(badge, badgeW - 10, 7.4)[0] ?? badge;
      drawText(page, badgeLine, bx + 6, y - 13, 7.4, COL.teal);
    }
    y -= 26;
  }

  function drawParagraph(text: string, size = 9.2, color = COL.slate700, indent = 0) {
    const lines = wrap(text, INNER - indent, size);
    const lh = size + 4.2;
    for (const ln of lines) {
      ensureSpace(lh + 4);
      drawText(page, ln, M + indent, y - size, size, color);
      y -= lh;
    }
    y -= 4;
  }

  function drawCallout(title: string, bullets: string[], tone: 'teal' | 'amber' = 'teal') {
    const lineH = 12.5;
    const wrappedBullets = bullets.map((b) => wrap(b, INNER - 34, 8.6));
    const totalLines = wrappedBullets.reduce((acc, ls) => acc + ls.length, 0);
    const boxH = 26 + totalLines * lineH + bullets.length * 3;
    ensureSpace(boxH + 12);

    const bg = tone === 'teal' ? COL.tealSoft : COL.amberSoft;
    const bar = tone === 'teal' ? COL.teal : COL.amber;
    page.drawRectangle({
      x: M,
      y: y - boxH,
      width: INNER,
      height: boxH,
      color: bg,
      borderColor: tone === 'teal' ? COL.tealBorder : COL.amber,
      borderWidth: 0.7,
    });
    page.drawRectangle({ x: M, y: y - boxH, width: 4.5, height: boxH, color: bar });
    drawText(page, title, M + 14, y - 16, 9.5, COL.navy);

    let cy = y - 31;
    for (const lines of wrappedBullets) {
      lines.forEach((ln, i) => {
        drawText(page, i === 0 ? `• ${ln}` : `  ${ln}`, M + 14, cy, 8.5, COL.slate700);
        cy -= lineH;
      });
      cy -= 3;
    }
    y -= boxH + 12;
  }

  async function drawFigure(fig: ManualFigure, maxHeight = 250) {
    const img = await loadFigureImage(fig.filename);
    if (!img) return;
    figureCounter += 1;

    const pad = 8;
    const maxImgW = INNER - 2 * pad;
    const scale = Math.min(maxImgW / img.width, maxHeight / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const capText = `Figure ${figureCounter} — ${fig.caption}`;
    const capLines = wrap(capText, INNER - 16, 8.1);
    const capH = 10 + capLines.length * 11;
    const totalH = pad + drawH + 8 + capH + 6;

    ensureSpace(totalH + 10);

    page.drawRectangle({
      x: M,
      y: y - totalH,
      width: INNER,
      height: totalH,
      color: COL.white,
      borderColor: COL.border,
      borderWidth: 0.9,
    });

    if (fig.kind === 'workflow') {
      page.drawRectangle({
        x: M,
        y: y - 3,
        width: INNER,
        height: 3,
        color: COL.teal,
      });
    }

    const imgX = M + (INNER - drawW) / 2;
    const imgY = y - pad - drawH;
    page.drawImage(img, { x: imgX, y: imgY, width: drawW, height: drawH });

    const capTop = imgY - 6;
    page.drawRectangle({
      x: M + 0.5,
      y: y - totalH + 0.5,
      width: INNER - 1,
      height: capH + 5,
      color: COL.slate50,
    });
    capLines.forEach((ln, idx) => {
      drawText(page, ln, M + 10, capTop - 11 - idx * 11, 8, COL.navy);
    });

    y -= totalH + 14;
  }

  function drawTable(head: string[], rows: string[][], colRatios?: number[]) {
    const ratios = colRatios ?? head.map(() => 1 / head.length);
    const colWidths = ratios.map((r) => r * INNER);
    const fontSize = head.length >= 7 ? 6.6 : head.length >= 5 ? 7.2 : 8;
    const headH = 22;

    const drawHeader = () => {
      ensureSpace(headH + 28);
      page.drawRectangle({ x: M, y: y - headH, width: INNER, height: headH, color: COL.navy });
      let x = M;
      head.forEach((h, i) => {
        const hl = wrap(h, colWidths[i] - 8, fontSize)[0] ?? '';
        drawText(page, hl, x + 4, y - 14, fontSize, COL.white);
        x += colWidths[i];
      });
      y -= headH;
    };

    drawHeader();

    rows.forEach((row, rIdx) => {
      const cells = row.map((cell, ci) => wrap(cell, colWidths[ci] - 8, fontSize));
      const maxLines = Math.max(1, ...cells.map((c) => c.length));
      const rowH = Math.max(18, maxLines * (fontSize + 3.1) + 8);
      if (y - rowH < 48) {
        newPage();
        drawHeader();
      }
      page.drawRectangle({
        x: M,
        y: y - rowH,
        width: INNER,
        height: rowH,
        color: rIdx % 2 === 0 ? COL.white : COL.slate50,
        borderColor: COL.border,
        borderWidth: 0.5,
      });
      let x = M;
      cells.forEach((lines, ci) => {
        lines.forEach((ln, li) => {
          drawText(
            page,
            ln,
            x + 4,
            y - 11.5 - li * (fontSize + 3.1),
            fontSize,
            ci === 0 ? COL.navy : COL.slate700,
          );
        });
        if (ci > 0) {
          page.drawLine({
            start: { x, y },
            end: { x, y: y - rowH },
            thickness: 0.4,
            color: COL.border,
          });
        }
        x += colWidths[ci];
      });
      y -= rowH;
    });
    y -= 12;
  }

  // =========================================================================
  // CHAPTER 1: ACCÈS & AUTHENTIFICATION
  // =========================================================================
  drawSectionBanner(
    'Chapitre 1 · Prise en main & Sécurité',
    'Connexion sécurisée unique e-Reporting (DCA · DPA & DPPA) et mot de passe',
    'Authentification unique, comptes mutualisés, bascule d’espace métier et réinitialisation assistée',
  );
  drawParagraph(
    'L’accès à la plateforme nationale multidivisionnelle e-Reporting (Direction du Contrôle de l’Alimentation — DPA & DPPA — ONSSA) repose sur une authentification unique (adresse e-mail professionnelle + mot de passe). Dès la connexion, l’interface, le sélecteur d’espace (Pilotage DCA, Espace DPA, Espace DPPA), les tableaux de bord, les consolidations, le Reporting Power BI et le présent manuel s’adaptent automatiquement à votre profil et à votre périmètre territorial.',
  );
  for (const af of AUTH_FIGURES) {
    await drawFigure(af, 215);
  }

  // =========================================================================
  // CHAPTER 2: WORKFLOW OFFICIEL & DROITS D'ACCÈS
  // =========================================================================
  drawSectionBanner(
    'Chapitre 2 · Gouvernance & Circuit de validation',
    'Workflow officiel du rapport mensuel & Matrice des droits',
    'Statuts officiels de NON INTRODUIT à VALIDE, boucle de révocation tracée DV / DC et droit de regard DR / Dir. DCSP',
    true,
  );
  await drawFigure(WORKFLOW_DIAGRAMS.cycleVie, 295);

  if (!isSingle || scope === 'admin' || scope === 'central') {
    await drawFigure(WORKFLOW_DIAGRAMS.gouvernance, 295);
  }

  drawSubheading('Détail des 6 statuts officiels du circuit mensuel');
  drawTable(
    ['Statut', 'Acteur principal', 'Description opérationnelle', 'Édition & Reporting BI'],
    WORKFLOW_STAGES.map((s) => [
      s.code,
      s.actor,
      s.description,
      `${s.editingAllowed} ${s.visibleInBi}`,
    ]),
    [0.16, 0.21, 0.34, 0.29],
  );

  const permHead =
    scope === 'regional'
      ? ['Module / Fonctionnalité', 'Directeur régional', 'Directeur DCSP', 'Chef de division']
      : scope === 'service'
        ? ['Module / Fonctionnalité', 'Chef de service (SV provincial & frontalier DCSP)']
        : [
            'Module / Action',
            'Admin',
            'Dir. centrale',
            'Dir. régionale',
            'Dir. DCSP',
            'Chef division',
            'Chef service',
          ];
  const permRatios =
    scope === 'regional'
      ? [0.28, 0.24, 0.24, 0.24]
      : scope === 'service'
        ? [0.42, 0.58]
        : [0.22, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13];
  const permRows =
    scope === 'regional'
      ? PERMISSION_MATRIX.map((r) => [
          r.capability,
          r.regional,
          r.dcspDirector,
          r.division,
        ])
      : scope === 'service'
        ? PERMISSION_MATRIX.map((r) => [r.capability, r.service])
        : PERMISSION_MATRIX.map((r) => [
            r.capability,
            r.admin,
            r.central,
            r.regional,
            r.dcspDirector,
            r.division,
            r.service,
          ]);

  drawSubheading(
    scope === 'regional' || scope === 'service'
      ? `Vos droits et responsabilités (DPA & DPPA) — ${PROFILE_GUIDES[scope].title}`
      : 'Matrice complète des droits et périmètres (8 rôles RBAC — DCA · DPA & DPPA)',
  );
  drawTable(permHead, permRows, permRatios);

  // =========================================================================
  // CHAPTERS 3..N: PROFILE GUIDES (ILLUSTRATED WITH WORKFLOW + HD SCREENSHOTS)
  // =========================================================================
  for (let pIdx = 0; pIdx < targetProfiles.length; pIdx++) {
    const profile = targetProfiles[pIdx];
    const chapNum = pIdx + 3;
    drawSectionBanner(
      `Chapitre ${chapNum} · ${profile.voletNumber} (${profile.rolesLabel})`,
      `Guide opérationnel — ${profile.title}`,
      profile.scopeSummary,
      true,
    );

    drawCallout('Mission principale & Modules accessibles', [
      profile.mission,
      `Modules autorisés : ${profile.keyModules.join(' · ')}`,
    ]);

    if (profile.workflowDiagram.filename !== WORKFLOW_DIAGRAMS.cycleVie.filename || !isSingle) {
      await drawFigure(profile.workflowDiagram, 270);
    }

    for (const step of profile.steps) {
      drawSubheading(`Étape ${step.number} — ${step.title}`, step.action);
      for (const detail of step.details) {
        drawParagraph(`• ${detail}`, 9, COL.slate700, 8);
      }
      if (step.figures?.length) {
        for (const f of step.figures) {
          await drawFigure(f, 235);
        }
      }
    }

    drawCallout(
      `Bonnes pratiques & points de vigilance — ${profile.title}`,
      profile.bestPractices,
      'amber',
    );
  }

  // =========================================================================
  // DEDICATED CHAPTER: ESPACE DPPA (PÊCHE & AQUACULTURE) & PILOTAGE DCA
  // =========================================================================
  const dppaChapNum = targetProfiles.length + 3;
  drawSectionBanner(
    `Chapitre ${dppaChapNum} · Architecture DCA & Espace DPPA`,
    'Espace DPPA (Pêche & Aquaculture) & Pilotage transversal DCA',
    'Canevas officiel DPPA (Sections I à X), Section IX auto-calculée, périmètre DCSP (V, VI & IX), BI DPPA et gouvernance transversale DCA',
    true,
  );
  drawParagraph(
    'La plateforme e-Reporting fédère sous la Direction du Contrôle de l’Alimentation (DCA) l’espace DPA (Produits Animaux, conservé à 100 %) et le nouvel espace métier DPPA (Produits de la Pêche et de l’Aquaculture) avec un compte unique mutualisé pour les services territoriaux/frontaliers et régionaux, des circuits de reporting et d’exports strictement indépendants par division, et un tableau de bord transversal DCA à ségrégation stricte des grandeurs opérationnelles.',
  );

  for (const section of DPPA_MANUAL_SECTIONS) {
    drawSubheading(section.title);
    drawParagraph(section.subtitle, 8.8, COL.slate500);
    drawTable(
      ['Composant / Règle métier', 'Fonctionnement opérationnel détaillé'],
      section.items.map((it) => [it.label, it.description]),
      [0.32, 0.68],
    );
    if (section.figures?.length) {
      for (const f of section.figures) {
        await drawFigure(f, 285);
      }
    }
  }

  // =========================================================================
  // FINAL CHAPTER: DETAILED OFFICIAL POWER BI REPORTING GUIDE
  // =========================================================================
  const repChapNum = targetProfiles.length + 4;
  drawSectionBanner(
    `Chapitre ${repChapNum} · Décisionnel & Power BI`,
    'Guide complet du Reporting officiel (Power BI & Exports — DPA & DPPA)',
    'Exploitation des filtres de périmètre, 4 onglets BI (DPA & DPPA), Studio multi-paramètres et exports synchronisés Excel / PDF',
    true,
  );
  drawParagraph(
    'Le module Reporting officiel consolide exclusivement les rapports au statut VALIDE dans votre division active (DPA ou DPPA) et votre périmètre autorisé (Service vétérinaire, Direction DCSP, Direction régionale ou National). Il offre un pilotage exécutif de niveau Power BI permettant de sélectionner librement un ou plusieurs paramètres d’une section pour les comparer sur une période, sur l’année ou entre années, séparément ou ensemble, en graphiques et en tableaux croisés.',
  );

  await drawFigure(WORKFLOW_DIAGRAMS.reportingPowerBi, 285);

  for (const section of REPORTING_MANUAL_SECTIONS) {
    drawSubheading(section.title);
    drawParagraph(section.subtitle, 8.8, COL.slate500);
    drawTable(
      ['Composant / Commande', 'Utilisation opérationnelle détaillée'],
      section.items.map((it) => [it.label, it.description]),
      [0.3, 0.7],
    );
    if (section.figures?.length) {
      for (const f of section.figures) {
        await drawFigure(f, 265);
      }
    }
  }

  // Stamp running footers "Page X / Y" on all content pages (skip cover page 1)
  const pages = doc.getPages();
  const totalPages = pages.length;
  for (let i = 1; i < totalPages; i++) {
    const p = pages[i];
    p.drawLine({
      start: { x: M, y: 34 },
      end: { x: A4_W - M, y: 34 },
      thickness: 0.6,
      color: COL.border,
    });
    drawText(
      p,
      'ONSSA · Direction du Contrôle de l’Alimentation (DCA · DPA & DPPA) — Plateforme nationale e-Reporting',
      M,
      20,
      7.4,
      COL.slate500,
    );
    const pgLabel = `Page ${i + 1} / ${totalPages}`;
    const pgW = font.widthOfTextAtSize(pgLabel, 7.8);
    drawText(p, pgLabel, A4_W - M - pgW, 20, 7.8, COL.navy);
  }

  const slug = isSingle ? scope : 'complet';
  const filename = `Manuel_Utilisation_e-Reporting_ONSSA_${slug}.pdf`;
  return attachment(new Uint8Array(await doc.save()), filename, 'pdf');
}
