import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs/promises';
import path from 'node:path';

export type PdfKpiCard = {
  label: string;
  value: string;
  sub?: string;
  delta?: string;
  positive?: boolean | null;
  accent?: 'navy' | 'teal' | 'blue' | 'amber' | 'rose' | 'emerald';
};

export type PdfBarItem = {
  label: string;
  primary: number;
  secondary?: number;
  suffix?: string;
};

export async function pdfTables(title: string, subtitle: string) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const asset = (name: string) =>
    fs.readFile(path.join(process.cwd(), 'public', name));
  const [font, left, right] = await Promise.all([
    asset('DejaVuSans.ttf').then((bytes) =>
      doc.embedFont(bytes, { subset: true }),
    ),
    asset('onssa-transparent.png').then((bytes) => doc.embedPng(bytes)),
    asset('e-reporting-officiel.jpg').then((bytes) => doc.embedJpg(bytes)),
  ]);
  const ink = rgb(0.06, 0.17, 0.27),
    navy = rgb(0.06, 0.18, 0.28),
    teal = rgb(0.03, 0.36, 0.36),
    blue = rgb(0.11, 0.31, 0.85),
    amber = rgb(0.75, 0.45, 0.04),
    rose = rgb(0.75, 0.11, 0.24),
    emerald = rgb(0.05, 0.5, 0.36),
    muted = rgb(0.36, 0.45, 0.54),
    white = rgb(1, 1, 1),
    grey = rgb(0.95, 0.97, 0.98),
    border = rgb(0.84, 0.89, 0.93);
  const accentColors = { navy, teal, blue, amber, rose, emerald };

  const width = 842,
    margin = 32,
    inner = width - 2 * margin;
  let page = doc.addPage([width, 595]),
    y = 0;

  const draw = (
    text: string,
    x: number,
    at: number,
    size: number,
    color = ink,
  ) => page.drawText(text, { x, y: at, font, size, color });

  function wrap(raw: unknown, max: number, size: number) {
    const text = String(raw ?? '—').replace(/[\x00-\x1f]/g, ' ');
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      if (!word) continue;
      if (line && font.widthOfTextAtSize(line + ' ' + word, size) > max) {
        lines.push(line);
        line = '';
      }
      if (font.widthOfTextAtSize(word, size) <= max)
        line += (line ? ' ' : '') + word;
      else
        for (const char of word) {
          if (font.widthOfTextAtSize(line + char, size) > max) {
            lines.push(line);
            line = '';
          }
          line += char;
        }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  function header() {
    const a = left.scaleToFit(85, 32),
      b = right.scaleToFit(85, 32);
    page.drawImage(left, { x: margin, y: 542, ...a });
    page.drawImage(right, { x: width - margin - b.width, y: 542, ...b });
    draw(title, margin, 520, 15, navy);
    const subLines = wrap(subtitle, inner, 8.8);
    subLines.forEach((line, i) => draw(line, margin, 504 - i * 11.5, 8.8, muted));
    page.drawLine({
      start: { x: margin, y: 493 - (subLines.length - 1) * 11.5 },
      end: { x: width - margin, y: 493 - (subLines.length - 1) * 11.5 },
      thickness: 0.8,
      color: border,
    });
    draw('ONSSA · e-Reporting DPA — Tableau de bord BI officiel', margin, 20, 8, muted);
    draw(`Page ${doc.getPageCount()}`, width - margin - 38, 20, 8, muted);
    y = 482 - 11.5 * (subLines.length - 1);
  }
  header();

  function nextPage() {
    page = doc.addPage([width, 595]);
    header();
  }

  function sectionBanner(heading: string, detail?: string) {
    if (y < 95) nextPage();
    const h = detail ? 34 : 23;
    page.drawRectangle({
      x: margin,
      y: y - h,
      width: inner,
      height: h,
      color: navy,
    });
    draw(heading, margin + 10, y - 15, 10.5, white);
    if (detail) {
      draw(wrap(detail, inner - 20, 8)[0] ?? '', margin + 10, y - 28, 8, rgb(0.82, 0.89, 0.95));
    }
    y -= h + 10;
  }

  function kpiCards(items: PdfKpiCard[]) {
    if (!items.length) return;
    const cols = 4;
    const gap = 8;
    const cardW = (inner - gap * (cols - 1)) / cols;
    const cardH = 62;
    const rows = Math.ceil(items.length / cols);
    const totalH = rows * cardH + (rows - 1) * gap;
    if (y - totalH < 48) nextPage();

    items.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = margin + col * (cardW + gap);
      const topY = y - row * (cardH + gap);
      const accent = accentColors[item.accent ?? 'teal'];

      page.drawRectangle({
        x,
        y: topY - cardH,
        width: cardW,
        height: cardH,
        color: white,
        borderColor: border,
        borderWidth: 0.7,
      });
      page.drawRectangle({
        x,
        y: topY - 3,
        width: cardW,
        height: 3,
        color: accent,
      });
      const labelLines = wrap(item.label, cardW - 14, 7.5).slice(0, 2);
      labelLines.forEach((line, li) =>
        draw(line, x + 7, topY - 14 - li * 9, 7.5, muted),
      );
      draw(item.value, x + 7, topY - 40, 13.5, navy);
      if (item.sub) {
        draw(wrap(item.sub, cardW - 60, 7)[0] ?? '', x + 7, topY - 53, 7, muted);
      }
      if (item.delta) {
        const dColor =
          item.positive === true
            ? emerald
            : item.positive === false
              ? rose
              : muted;
        const dw = font.widthOfTextAtSize(item.delta, 7.5);
        draw(item.delta, x + cardW - dw - 7, topY - 53, 7.5, dColor);
      }
    });
    y -= totalH + 14;
  }

  function barChart(
    caption: string,
    items: PdfBarItem[],
    legend?: [string, string?],
  ) {
    const rows = items.slice(0, 8);
    if (!rows.length) return;
    const hasSecondary = Boolean(legend?.[1]);
    const rowH = hasSecondary ? 26 : 19;
    const needed = 42 + rows.length * rowH + 18;
    if (y - needed < 48) nextPage();

    for (const line of wrap(caption, inner, 10.5)) {
      draw(line, margin, y - 10, 10.5, navy);
      y -= 13;
    }
    y -= 4;

    const labelW = 205;
    const valueW = 72;
    const barX = margin + labelW + 8;
    const barMaxW = inner - labelW - valueW - 14;
    const maxVal = Math.max(
      1,
      ...rows.map((r) => Math.max(r.primary, r.secondary ?? 0)),
    );
    const fmt = (n: number) =>
      Math.round(n)
        .toLocaleString('fr-FR')
        .replace(/\u202f|\u00a0/g, ' ');

    rows.forEach((item, idx) => {
      const topY = y - idx * rowH;
      const lbl = wrap(item.label, labelW - 4, 8)[0] ?? '';
      if (idx % 2 === 1) {
        page.drawRectangle({
          x: margin,
          y: topY - rowH + 2,
          width: inner,
          height: rowH,
          color: rgb(0.98, 0.99, 0.995),
        });
      }
      draw(lbl, margin + 2, topY - (hasSecondary ? 14 : 12), 8, ink);
      const w1 = Math.max(
        item.primary > 0 ? 2 : 0,
        (item.primary / maxVal) * barMaxW,
      );
      if (!hasSecondary) {
        page.drawRectangle({
          x: barX,
          y: topY - 14,
          width: barMaxW,
          height: 9,
          color: grey,
        });
        if (w1 > 0) {
          page.drawRectangle({
            x: barX,
            y: topY - 14,
            width: w1,
            height: 9,
            color: teal,
          });
        }
        draw(
          fmt(item.primary) + (item.suffix ? ' ' + item.suffix : ''),
          barX + barMaxW + 6,
          topY - 12.5,
          8,
          navy,
        );
      } else {
        const sVal = item.secondary ?? 0;
        const w2 = Math.max(sVal > 0 ? 2 : 0, (sVal / maxVal) * barMaxW);
        if (w1 > 0) {
          page.drawRectangle({
            x: barX,
            y: topY - 11,
            width: w1,
            height: 7,
            color: teal,
          });
        }
        draw(fmt(item.primary), barX + w1 + 5, topY - 10, 7.5, teal);
        if (w2 > 0) {
          page.drawRectangle({
            x: barX,
            y: topY - 20,
            width: w2,
            height: 7,
            color: blue,
          });
        }
        draw(fmt(sVal), barX + w2 + 5, topY - 19, 7.5, blue);
      }
    });

    y -= rows.length * rowH + 6;
    if (legend?.[0]) {
      page.drawRectangle({ x: margin, y: y - 7, width: 10, height: 6, color: teal });
      draw(legend[0], margin + 14, y - 7, 7.8, muted);
      if (legend[1]) {
        page.drawRectangle({
          x: margin + 180,
          y: y - 7,
          width: 10,
          height: 6,
          color: blue,
        });
        draw(legend[1], margin + 194, y - 7, 7.8, muted);
      }
      y -= 14;
    }
    y -= 6;
  }

  function note(text: string) {
    for (const line of wrap(text, inner, 8.8)) {
      if (y < 52) nextPage();
      draw(line, margin, y - 10, 8.8, muted);
      y -= 12.5;
    }
    y -= 6;
  }

  function table(name: string, columns: string[], rows: unknown[][]) {
    if (!rows.length || !columns.length) return;
    const widths = columns.map((_, i) =>
      columns.length > 1
        ? i === 0
          ? inner * Math.max(0.28, 1 / columns.length)
          : (inner * (1 - Math.max(0.28, 1 / columns.length))) /
            (columns.length - 1)
        : inner,
    );
    const size = columns.length > 8 ? 7 : 8.2,
      leading = size + 3;
    const lines = (row: unknown[]) =>
      columns.map((_, i) => wrap(row[i], widths[i] - 8, size));
    const head = lines(columns);
    const height = (cells: string[][]) =>
      Math.max(...cells.map((cell) => cell.length)) * leading + 8;

    function print(
      cells: string[][],
      background: typeof white,
      color: typeof ink,
    ) {
      const h = height(cells);
      let x = margin;
      cells.forEach((cell, i) => {
        page.drawRectangle({
          x,
          y: y - h,
          width: widths[i],
          height: h,
          color: background,
          borderColor: border,
          borderWidth: 0.4,
        });
        cell.forEach((line, j) =>
          draw(line, x + 4, y - 5 - size - j * leading, size, color),
        );
        x += widths[i];
      });
      y -= h;
    }

    function tableHeader() {
      const caption = wrap(name, inner, 10.5);
      caption.forEach((line, i) =>
        draw(line, margin, y - 10 - i * 12.5, 10.5, navy),
      );
      y -= caption.length * 12.5 + 5;
      print(head, teal, white);
    }

    if (y < height(head) + 90) nextPage();
    tableHeader();
    rows.forEach((row, index) => {
      const cells = lines(row);
      let offset = 0;
      const length = Math.max(...cells.map((cell) => cell.length));
      while (offset < length) {
        const capacity = Math.floor((y - 46) / leading);
        if (
          capacity < 1 ||
          (offset === 0 && length > capacity && length <= 20)
        ) {
          nextPage();
          tableHeader();
        }
        const take = Math.min(
          length - offset,
          Math.max(1, Math.floor((y - 46) / leading)),
        );
        print(
          cells.map((cell) => cell.slice(offset, offset + take)),
          index % 2 ? grey : white,
          ink,
        );
        offset += take;
      }
    });
    y -= 14;
  }

  function chart(
    caption: string,
    periods: string[],
    series: { name: string; values: (number | null)[] }[],
    percent: boolean,
  ) {
    const values = series.flatMap((item) =>
      item.values.filter((value): value is number => value != null),
    );
    if (!values.length) return;
    if (y < 235) nextPage();
    const colors = [
      teal,
      blue,
      amber,
      rgb(0.53, 0.25, 0.64),
      rose,
    ];
    const legend = series.map((item) => wrap(item.name, inner - 40, 8));
    for (const line of wrap(caption, inner, 10.5)) {
      if (y < 224) nextPage();
      draw(line, margin, y - 10, 10.5, navy);
      y -= 13.5;
    }
    const upper = y - 10,
      bottom = upper - 135,
      max = percent ? 100 : Math.max(...values) || 1;
    const start = margin + 62,
      span = inner - 78;
    const x = (i: number) =>
      start + (i * span) / Math.max(1, periods.length - 1);
    const py = (value: number) => bottom + ((upper - bottom) * value) / max;
    const number = new Intl.NumberFormat('fr-FR', {
      notation: max >= 1e6 ? 'compact' : 'standard',
      maximumSignificantDigits: 4,
    });
    for (let i = 0; i <= 4; i++) {
      const value = (max * i) / 4,
        at = py(value);
      page.drawLine({
        start: { x: start, y: at },
        end: { x: x(periods.length - 1), y: at },
        thickness: 0.5,
        color: border,
      });
      draw(
        number.format(value).replace(/\u202f|\u00a0/g, ' ') +
          (percent ? ' %' : ''),
        margin,
        at - 3,
        7.8,
        muted,
      );
    }
    periods.forEach((label, i) =>
      draw(label, x(i) - 9, bottom - 13, 7.8, muted),
    );
    series.forEach((item, k) =>
      item.values.forEach((value, i) => {
        if (value == null) return;
        const previous = item.values[i - 1];
        if (previous != null)
          page.drawLine({
            start: { x: x(i - 1), y: py(previous) },
            end: { x: x(i), y: py(value) },
            color: colors[k % colors.length],
            thickness: 1.9,
          });
        page.drawCircle({
          x: x(i),
          y: py(value),
          size: 3,
          color: colors[k % colors.length],
        });
      }),
    );
    y = bottom - 26;
    legend.forEach((lines, index) =>
      lines.forEach((line, i) => {
        if (y < 48) nextPage();
        if (i === 0)
          page.drawCircle({
            x: margin + 4,
            y: y - 4,
            size: 3,
            color: colors[index % colors.length],
          });
        draw(line, margin + 15, y - 7, 8, ink);
        y -= 11.5;
      }),
    );
    y -= 10;
  }

  return {
    note,
    table,
    chart,
    kpiCards,
    barChart,
    sectionBanner,
    nextPage,
    save: () => doc.save(),
  };
}

export function attachment(
  bytes: Uint8Array<ArrayBuffer>,
  filename: string,
  type: 'pdf' | 'xlsx',
) {
  return new Response(bytes, {
    headers: {
      'Content-Type':
        type === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
