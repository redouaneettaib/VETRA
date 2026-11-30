import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import sharp from 'sharp';

const PALETTE = [
  '#0B6E69', // ONSSA Teal
  '#1D4ED8', // Royal Blue
  '#D97706', // Amber
  '#BE123C', // Crimson
  '#4F46E5', // Indigo
  '#0F766E', // Deep Cyan
  '#64748B', // Slate
  '#7C3AED', // Violet
];

// Load DejaVuSans.ttf once from public/ and render every label as pure SVG <path>
// glyphs. This guarantees 100% OS-font-independent rendering (zero tofu □ boxes
// on Railway, Docker slim images, Alpine, Linux, iOS, or Windows).
type FontkitFont = ReturnType<typeof fontkit.create>;
let cachedFont: FontkitFont | null = null;

function getFont(): FontkitFont {
  if (!cachedFont) {
    const ttfPath = path.join(process.cwd(), 'public', 'DejaVuSans.ttf');
    const bytes = fs.readFileSync(ttfPath);
    cachedFont = fontkit.create(bytes);
  }
  return cachedFont;
}

function trunc(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(1, max - 1)) + '…';
}

function fmtNum(n: number, compact = false): string {
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR', {
    notation: compact && Math.abs(n) >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: compact && Math.abs(n) >= 10000 ? 1 : 0,
  })
    .format(Math.round(n))
    .replace(/\u202f|\u00a0/g, ' ');
}

function niceScale(maxVal: number): { max: number; step: number } {
  if (maxVal <= 0) return { max: 4, step: 1 };
  const rawStep = maxVal / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * pow;
  return { max: step * 4, step };
}

/**
 * Renders any Unicode/French string into pure vector SVG <path> outlines using
 * public/DejaVuSans.ttf via fontkit. Never relies on OS system fonts.
 */
function textPath(
  rawText: unknown,
  x: number,
  y: number,
  fontSize: number,
  fill: string,
  options: { align?: 'start' | 'middle' | 'end'; bold?: boolean } = {},
): string {
  const text = String(rawText ?? '')
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/\u202f|\u00a0/g, ' ');
  if (!text) return '';

  const font = getFont();
  const run = font.layout(text);
  const scale = fontSize / font.unitsPerEm;

  let totalAdvance = 0;
  for (const pos of run.positions) {
    totalAdvance += pos.xAdvance;
  }
  const widthPx = totalAdvance * scale;

  let startX = x;
  if (options.align === 'middle') startX = x - widthPx / 2;
  else if (options.align === 'end') startX = x - widthPx;

  const strokeAttrs = options.bold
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

function frameHeader(
  width: number,
  height: number,
  title: string,
  subtitle: string,
): string {
  return `
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
  <rect x="0.5" y="0.5" width="${width - 1}" height="52" rx="10" fill="#0F2D47"/>
  <rect x="0.5" y="40" width="${width - 1}" height="12" fill="#0F2D47"/>
  ${textPath(trunc(title, 62), 20, 24, 13.5, '#FFFFFF', { bold: true })}
  ${textPath(trunc(subtitle, 88), 20, 42, 10, '#CBD5E1')}`;
}

export type TrendSeries = {
  name: string;
  values: (number | null)[];
  color?: string;
};

export function renderTrendChartSvg(opts: {
  title: string;
  subtitle: string;
  labels: string[];
  series: TrendSeries[];
  unit?: string;
  percent?: boolean;
  width?: number;
  height?: number;
}): string {
  const W = opts.width ?? 760;
  const H = opts.height ?? 360;
  const left = 74;
  const right = 26;
  const top = 74;
  const bottom = 68;
  const plotW = W - left - right;
  const plotH = H - top - bottom;

  const allVals = opts.series.flatMap((s) =>
    s.values.filter((v): v is number => v != null && Number.isFinite(v)),
  );
  const rawMax = Math.max(0, ...allVals);
  const { max } = opts.percent ? { max: 100 } : niceScale(rawMax);
  const count = Math.max(1, opts.labels.length);
  const xAt = (i: number) =>
    count === 1 ? left + plotW / 2 : left + (plotW * i) / (count - 1);
  const yAt = (v: number) => top + plotH - (plotH * Math.max(0, v)) / (max || 1);

  const gridLines: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const val = (max * i) / 4;
    const yy = yAt(val);
    gridLines.push(
      `<line x1="${left}" y1="${yy.toFixed(1)}" x2="${W - right}" y2="${yy.toFixed(1)}" stroke="${i === 0 ? '#94A3B8' : '#E2E8F0'}" stroke-width="${i === 0 ? 1 : 0.8}" ${i > 0 ? 'stroke-dasharray="4 3"' : ''}/>`,
      textPath(
        `${fmtNum(val, true)}${opts.percent ? ' %' : ''}`,
        left - 10,
        yy + 3.5,
        9.8,
        '#475569',
        { align: 'end' },
      ),
    );
  }

  const xLabels = opts.labels
    .map((lbl, i) => {
      const short = lbl.length > 5 ? lbl.slice(0, 3) : lbl;
      return textPath(short, xAt(i), top + plotH + 18, 9.8, '#334155', {
        align: 'middle',
      });
    })
    .join('');

  const paths: string[] = [];
  const defs: string[] = [];

  opts.series.forEach((s, idx) => {
    const color = s.color ?? PALETTE[idx % PALETTE.length];
    const pts: { x: number; y: number; v: number; i: number }[] = [];
    s.values.forEach((v, i) => {
      if (v != null && Number.isFinite(v)) {
        pts.push({ x: xAt(i), y: yAt(v), v, i });
      }
    });
    if (!pts.length) return;

    if (idx === 0 && pts.length > 1) {
      defs.push(
        `<linearGradient id="areaGrad0" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.20"/><stop offset="100%" stop-color="${color}" stop-opacity="0.01"/></linearGradient>`,
      );
      const areaD =
        `M ${pts[0].x.toFixed(1)} ${(top + plotH).toFixed(1)} ` +
        pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${pts[pts.length - 1].x.toFixed(1)} ${(top + plotH).toFixed(1)} Z`;
      paths.push(`<path d="${areaD}" fill="url(#areaGrad0)"/>`);
    }

    if (pts.length > 1) {
      const lineD = pts
        .map(
          (p, k) => `${k === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
        )
        .join(' ');
      paths.push(
        `<path d="${lineD}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }

    const maxPoint = pts.reduce((a, b) => (b.v > a.v ? b : a), pts[0]);
    pts.forEach((p, k) => {
      paths.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.8" fill="${color}" stroke="#FFFFFF" stroke-width="1.5"/>`,
      );
      if (
        opts.series.length <= 2 &&
        (p === maxPoint || k === pts.length - 1 || pts.length <= 6) &&
        p.v > 0
      ) {
        const labelY = Math.max(top + 11, p.y - 9);
        paths.push(
          textPath(
            `${fmtNum(p.v, true)}${opts.percent ? '%' : ''}`,
            p.x,
            labelY,
            9.2,
            color,
            { align: 'middle', bold: true },
          ),
        );
      }
    });
  });

  const visibleLegend = opts.series.slice(0, 4);
  const legendStep = visibleLegend.length <= 3 ? 215 : 168;
  const legendMaxChars = visibleLegend.length <= 3 ? 28 : 22;
  const legendItems = visibleLegend.map((s, idx) => {
    const color = s.color ?? PALETTE[idx % PALETTE.length];
    const lx = left + idx * legendStep;
    const ly = H - 17;
    return (
      `<rect x="${lx}" y="${ly - 8}" width="12" height="8" rx="2" fill="${color}"/>` +
      textPath(trunc(s.name, legendMaxChars), lx + 17, ly, 9.8, '#1E293B')
    );
  });

  const emptyNote =
    allVals.length === 0 || rawMax === 0
      ? textPath(
          'Aucune donnée chiffrée sur la période',
          left + plotW / 2,
          top + plotH / 2,
          11.5,
          '#64748B',
          { align: 'middle' },
        )
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>${defs.join('')}</defs>
    ${frameHeader(W, H, opts.title, opts.subtitle + (opts.unit ? ` (${opts.unit})` : ''))}
    ${gridLines.join('')}
    ${xLabels}
    ${paths.join('')}
    ${emptyNote}
    ${legendItems.join('')}
  </svg>`;
}

export function renderHorizontalBarChartSvg(opts: {
  title: string;
  subtitle: string;
  items: { label: string; primary: number; secondary?: number }[];
  primaryLabel: string;
  secondaryLabel?: string;
  unit?: string;
  primaryColor?: string;
  secondaryColor?: string;
  width?: number;
  height?: number;
}): string {
  const W = opts.width ?? 760;
  const H = opts.height ?? 360;
  const rows = opts.items.slice(0, 8);
  const labelW = 232;
  const left = labelW + 14;
  const right = 88;
  const top = 74;
  const bottom = 44;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const hasSecondary = Boolean(opts.secondaryLabel);
  const c1 = opts.primaryColor ?? '#0B6E69';
  const c2 = opts.secondaryColor ?? '#1D4ED8';

  const maxVal = Math.max(
    1,
    ...rows.map((r) => Math.max(r.primary, r.secondary ?? 0)),
  );
  const rowStep = rows.length ? plotH / rows.length : plotH;
  const barH = hasSecondary
    ? Math.min(11, Math.max(6, rowStep * 0.28))
    : Math.min(18, Math.max(9, rowStep * 0.48));

  const bars = rows
    .map((r, i) => {
      const cy = top + i * rowStep + rowStep / 2;
      const w1 = Math.max(r.primary > 0 ? 3 : 0, (r.primary / maxVal) * plotW);
      const sep =
        i > 0
          ? `<line x1="18" y1="${(top + i * rowStep).toFixed(1)}" x2="${W - 18}" y2="${(top + i * rowStep).toFixed(1)}" stroke="#F1F5F9" stroke-width="1"/>`
          : '';
      if (!hasSecondary) {
        return `${sep}
        ${textPath(trunc(r.label, 33), labelW, cy + 3.5, 10, '#1E293B', { align: 'end' })}
        <rect x="${left}" y="${(cy - barH / 2).toFixed(1)}" width="${plotW}" height="${barH.toFixed(1)}" rx="3" fill="#F1F5F9"/>
        <rect x="${left}" y="${(cy - barH / 2).toFixed(1)}" width="${w1.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${c1}"/>
        ${textPath(`${fmtNum(r.primary)}${opts.unit ? ' ' + opts.unit : ''}`, left + plotW + 10, cy + 3.5, 10, '#0F2D47', { bold: true })}`;
      }
      const sVal = r.secondary ?? 0;
      const w2 = Math.max(sVal > 0 ? 3 : 0, (sVal / maxVal) * plotW);
      const y1 = cy - barH - 1.5;
      const y2 = cy + 1.5;
      return `${sep}
      ${textPath(trunc(r.label, 33), labelW, cy + 3.5, 10, '#1E293B', { align: 'end' })}
      <rect x="${left}" y="${y1.toFixed(1)}" width="${w1.toFixed(1)}" height="${barH.toFixed(1)}" rx="2.5" fill="${c1}"/>
      ${textPath(fmtNum(r.primary), left + w1 + 6, y1 + barH - 1, 9.2, c1, { bold: true })}
      <rect x="${left}" y="${y2.toFixed(1)}" width="${w2.toFixed(1)}" height="${barH.toFixed(1)}" rx="2.5" fill="${c2}"/>
      ${textPath(fmtNum(sVal), left + w2 + 6, y2 + barH - 1, 9.2, c2, { bold: true })}`;
    })
    .join('');

  const legendY = H - 15;
  const legend = `
    <rect x="20" y="${legendY - 8}" width="12" height="8" rx="2" fill="${c1}"/>
    ${textPath(opts.primaryLabel, 37, legendY, 9.8, '#1E293B')}
    ${
      hasSecondary && opts.secondaryLabel
        ? `<rect x="220" y="${legendY - 8}" width="12" height="8" rx="2" fill="${c2}"/>
           ${textPath(opts.secondaryLabel, 237, legendY, 9.8, '#1E293B')}`
        : ''
    }`;

  const emptyNote = !rows.length
    ? textPath(
        'Aucune activité enregistrée sur cette période',
        W / 2,
        H / 2,
        11.5,
        '#64748B',
        { align: 'middle' },
      )
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${frameHeader(W, H, opts.title, opts.subtitle)}
    ${bars}
    ${emptyNote}
    ${legend}
  </svg>`;
}

export function renderColumnComboChartSvg(opts: {
  title: string;
  subtitle: string;
  labels: string[];
  columns: number[];
  columnLabel: string;
  line?: number[];
  lineLabel?: string;
  width?: number;
  height?: number;
}): string {
  const W = opts.width ?? 760;
  const H = opts.height ?? 340;
  const left = 64;
  const right = opts.line ? 64 : 24;
  const top = 74;
  const bottom = 62;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const n = Math.max(1, opts.labels.length);
  const slotW = plotW / n;
  const colW = Math.min(28, Math.max(10, slotW * 0.56));

  const maxCol = niceScale(Math.max(1, ...opts.columns)).max;
  const maxLine = opts.line ? niceScale(Math.max(1, ...opts.line)).max : 1;

  const yCol = (v: number) => top + plotH - (plotH * Math.max(0, v)) / maxCol;
  const yLine = (v: number) => top + plotH - (plotH * Math.max(0, v)) / maxLine;

  const grids: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const val = (maxCol * i) / 4;
    const yy = yCol(val);
    grids.push(
      `<line x1="${left}" y1="${yy.toFixed(1)}" x2="${W - right}" y2="${yy.toFixed(1)}" stroke="${i === 0 ? '#94A3B8' : '#E2E8F0'}" stroke-width="${i === 0 ? 1 : 0.8}" ${i > 0 ? 'stroke-dasharray="4 3"' : ''}/>`,
      textPath(fmtNum(val, true), left - 8, yy + 3.5, 9.5, '#475569', {
        align: 'end',
      }),
    );
    if (opts.line) {
      const lVal = (maxLine * i) / 4;
      grids.push(
        textPath(fmtNum(lVal, true), W - right + 8, yy + 3.5, 9.5, '#D97706'),
      );
    }
  }

  const bars = opts.labels
    .map((lbl, i) => {
      const cx = left + i * slotW + slotW / 2;
      const v = opts.columns[i] ?? 0;
      const yy = yCol(v);
      const hh = Math.max(0, top + plotH - yy);
      return `
      <rect x="${(cx - colW / 2).toFixed(1)}" y="${yy.toFixed(1)}" width="${colW.toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="#1D4ED8" fill-opacity="0.82"/>
      ${v > 0 ? textPath(fmtNum(v, true), cx, yy - 5, 8.8, '#1E3A8A', { align: 'middle', bold: true }) : ''}
      ${textPath(lbl.length > 5 ? lbl.slice(0, 3) : lbl, cx, top + plotH + 17, 9.5, '#334155', { align: 'middle' })}`;
    })
    .join('');

  let lineSvg = '';
  if (opts.line && opts.line.some((v) => v > 0)) {
    const pts = opts.line.map((v, i) => ({
      x: left + i * slotW + slotW / 2,
      y: yLine(v),
    }));
    const d = pts
      .map(
        (p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      )
      .join(' ');
    lineSvg =
      `<path d="${d}" fill="none" stroke="#D97706" stroke-width="2.5" stroke-linejoin="round"/>` +
      pts
        .map(
          (p) =>
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="#D97706" stroke="#FFFFFF" stroke-width="1.4"/>`,
        )
        .join('');
  }

  const ly = H - 15;
  const legend = `
    <rect x="${left}" y="${ly - 8}" width="12" height="8" rx="2" fill="#1D4ED8" fill-opacity="0.82"/>
    ${textPath(opts.columnLabel, left + 17, ly, 9.8, '#1E293B')}
    ${
      opts.lineLabel
        ? `<line x1="${left + 210}" y1="${ly - 4}" x2="${left + 226}" y2="${ly - 4}" stroke="#D97706" stroke-width="2.6"/>
           <circle cx="${left + 218}" cy="${ly - 4}" r="3" fill="#D97706"/>
           ${textPath(opts.lineLabel, left + 233, ly, 9.8, '#1E293B')}`
        : ''
    }`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${frameHeader(W, H, opts.title, opts.subtitle)}
    ${grids.join('')}
    ${bars}
    ${lineSvg}
    ${legend}
  </svg>`;
}

export async function svgToPngBuffer(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg, 'utf8'), { density: 144 })
    .png({ compressionLevel: 6 })
    .toBuffer();
}
