import fs from 'node:fs/promises';
import path from 'node:path';
import { buildUserManualPdf } from '../src/lib/manual-pdf';
import { buildUserManualPptx } from '../src/lib/manual-pptx';

async function main() {
  const outDir = path.join(process.cwd(), 'public', 'tutoriel');
  await fs.mkdir(outDir, { recursive: true });

  // Clean up obsolete legacy VETRA filenames if present
  for (const legacy of [
    'Tutoriel_VETRA_ONSSA_DPA.pdf',
    'Presentation_VETRA_ONSSA_DPA.pptx',
    'Tutoriel_VETRA_ONSSA_DPA.html',
  ]) {
    await fs.rm(path.join(outDir, legacy), { force: true });
  }

  const [pdfRes, pptxRes] = await Promise.all([
    buildUserManualPdf('all'),
    buildUserManualPptx('all'),
  ]);

  const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
  const pptxBytes = new Uint8Array(await pptxRes.arrayBuffer());

  const pdfOut = path.join(outDir, 'Tutoriel_e-Reporting_ONSSA_DPA.pdf');
  const pptxOut = path.join(outDir, 'Presentation_e-Reporting_ONSSA_DPA.pptx');

  await fs.writeFile(pdfOut, pdfBytes);
  await fs.writeFile(pptxOut, pptxBytes);

  console.log(
    `Refreshed static e-Reporting manuals: PDF ${(pdfBytes.byteLength / 1024 / 1024).toFixed(2)} MB, PPTX ${(pptxBytes.byteLength / 1024 / 1024).toFixed(2)} MB`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
