import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildUserManualPdf } from '../src/lib/manual-pdf';
import { buildUserManualPptx } from '../src/lib/manual-pptx';
import {
  allowedManualProfiles,
  AUTH_FIGURES,
  canViewFullManual,
  DPPA_MANUAL_SECTIONS,
  mapUserRoleToManualProfile,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  resolveAuthorizedManualScope,
  WORKFLOW_DIAGRAMS,
  WORKFLOW_STAGES,
} from '../src/lib/user-manual-content';

describe('Manuel d’utilisation illustré e-Reporting par profil (Web, PDF & PPTX)', () => {
  it('couvre les 4 volets, aligne DIRECTEUR_DCSP sur DIRECTEUR_REGIONAL (droit de regard) et exclut Qlik / VETRA', () => {
    expect(Object.keys(PROFILE_GUIDES)).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(WORKFLOW_STAGES.length).toBe(6);
    expect(PERMISSION_MATRIX.length).toBeGreaterThanOrEqual(11);
    expect(REPORTING_MANUAL_SECTIONS.length).toBe(4);
    expect(DPPA_MANUAL_SECTIONS.length).toBe(4);

    // Vérifie explicitement la gouvernance des 8 rôles (DCA, DPA, DPPA + territoriaux)
    expect(mapUserRoleToManualProfile('ADMIN_NATIONAL')).toBe('admin');
    expect(mapUserRoleToManualProfile('DIRECTION_CENTRALE')).toBe('central');
    expect(mapUserRoleToManualProfile('DIRECTION_DPPA')).toBe('central');
    expect(mapUserRoleToManualProfile('DIRECTION_DCA')).toBe('central');
    expect(mapUserRoleToManualProfile('DIRECTEUR_REGIONAL')).toBe('regional');
    expect(mapUserRoleToManualProfile('DIRECTEUR_DCSP')).toBe('regional');
    expect(mapUserRoleToManualProfile('CHEF_DIVISION')).toBe('regional');
    expect(mapUserRoleToManualProfile('CHEF_SERVICE')).toBe('service');

    // Vérifie dans la matrice des droits que DIRECTEUR_DCSP ne valide pas et ne saisit pas
    const validationRow = PERMISSION_MATRIX.find((r) =>
      r.capability.includes('Validation officielle'),
    );
    expect(validationRow?.regional.toLowerCase()).toContain('non');
    expect(validationRow?.dcspDirector.toLowerCase()).toContain('non');
    expect(validationRow?.division.toLowerCase()).toContain('oui');

    const saisieRow = PERMISSION_MATRIX.find((r) =>
      r.capability.includes('Saisie mensuelle'),
    );
    expect(saisieRow?.regional.toLowerCase()).toContain('lecture seule');
    expect(saisieRow?.dcspDirector.toLowerCase()).toContain('lecture seule');
    expect(saisieRow?.service.toLowerCase()).toContain('saisie complète');

    const serialized = JSON.stringify({
      PROFILE_GUIDES,
      WORKFLOW_STAGES,
      PERMISSION_MATRIX,
      DPPA_MANUAL_SECTIONS,
      REPORTING_MANUAL_SECTIONS,
      WORKFLOW_DIAGRAMS,
      AUTH_FIGURES,
    }).toLowerCase();
    expect(serialized).not.toContain('qlik');
    expect(serialized).not.toContain('vetra');
    expect(serialized).not.toContain('veille & analyse ia');
    expect(serialized).toContain('dppa');
    expect(serialized).toContain('section ix');
  });

  it('vérifie que les 29 schémas de workflow (DPA, DPPA & DCA) et captures live e-Reporting existent dans public/tutoriel/images/', () => {
    const imgDir = path.join(process.cwd(), 'public', 'tutoriel', 'images');
    const allFigures = [
      ...Object.values(WORKFLOW_DIAGRAMS),
      ...AUTH_FIGURES,
      ...Object.values(PROFILE_GUIDES).flatMap((g) => [
        g.workflowDiagram,
        ...g.steps.flatMap((s) => s.figures ?? []),
      ]),
      ...DPPA_MANUAL_SECTIONS.flatMap((s) => s.figures ?? []),
      ...REPORTING_MANUAL_SECTIONS.flatMap((s) => s.figures ?? []),
    ];

    const uniqueFiles = new Set(allFigures.map((f) => f.filename));
    expect(uniqueFiles.size).toBeGreaterThanOrEqual(29);
    for (const filename of uniqueFiles) {
      const fullPath = path.join(imgDir, filename);
      expect(fs.existsSync(fullPath), `Missing image ${filename}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(20_000);
    }
  });

  it('restreint la visibilité du manuel : intégralité pour Admin et Directions centrales (DCA/DPA/DPPA), section dédiée pour les autres profils', () => {
    expect(canViewFullManual('ADMIN_NATIONAL')).toBe(true);
    expect(canViewFullManual('DIRECTION_CENTRALE')).toBe(true);
    expect(canViewFullManual('DIRECTION_DPPA')).toBe(true);
    expect(canViewFullManual('DIRECTION_DCA')).toBe(true);
    expect(canViewFullManual('DIRECTEUR_REGIONAL')).toBe(false);
    expect(canViewFullManual('DIRECTEUR_DCSP')).toBe(false);
    expect(canViewFullManual('CHEF_DIVISION')).toBe(false);
    expect(canViewFullManual('CHEF_SERVICE')).toBe(false);

    expect(allowedManualProfiles('ADMIN_NATIONAL')).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(allowedManualProfiles('DIRECTION_CENTRALE')).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(allowedManualProfiles('DIRECTION_DPPA')).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(allowedManualProfiles('DIRECTION_DCA')).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(allowedManualProfiles('DIRECTEUR_REGIONAL')).toEqual(['regional']);
    expect(allowedManualProfiles('DIRECTEUR_DCSP')).toEqual(['regional']);
    expect(allowedManualProfiles('CHEF_DIVISION')).toEqual(['regional']);
    expect(allowedManualProfiles('CHEF_SERVICE')).toEqual(['service']);

    // Garde serveur : même en forçant ?profile=all ou ?profile=admin, un profil régional/DCSP/service reste strictement borné
    expect(resolveAuthorizedManualScope('ADMIN_NATIONAL', 'all')).toBe('all');
    expect(resolveAuthorizedManualScope('DIRECTION_CENTRALE', 'service')).toBe(
      'service',
    );
    expect(resolveAuthorizedManualScope('DIRECTION_DPPA', 'all')).toBe('all');
    expect(resolveAuthorizedManualScope('DIRECTION_DCA', 'all')).toBe('all');
    expect(resolveAuthorizedManualScope('DIRECTEUR_REGIONAL', 'all')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('DIRECTEUR_DCSP', 'all')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('DIRECTEUR_DCSP', 'central')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('CHEF_DIVISION', 'admin')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('CHEF_SERVICE', 'all')).toBe('service');
  });

  it('génère le manuel PDF illustré e-Reporting complet ainsi que les PDF filtrés par profil', async () => {
    const fullRes = await buildUserManualPdf('all');
    expect(fullRes.headers.get('content-disposition')).toContain(
      'Manuel_Utilisation_e-Reporting_ONSSA_complet.pdf',
    );
    const fullBuf = await fullRes.arrayBuffer();
    const fullPdf = await PDFDocument.load(fullBuf);
    expect(fullBuf.byteLength).toBeGreaterThan(500_000);
    expect(fullPdf.getPageCount()).toBeGreaterThanOrEqual(18);

    const regionalRes = await buildUserManualPdf('regional');
    const regionalBuf = await regionalRes.arrayBuffer();
    const regionalPdf = await PDFDocument.load(regionalBuf);
    expect(regionalBuf.byteLength).toBeGreaterThan(250_000);
    expect(regionalPdf.getPageCount()).toBeGreaterThanOrEqual(9);
    expect(fullPdf.getPageCount()).toBeGreaterThan(regionalPdf.getPageCount());

    const serviceRes = await buildUserManualPdf('service');
    const serviceBuf = await serviceRes.arrayBuffer();
    const servicePdf = await PDFDocument.load(serviceBuf);
    expect(serviceBuf.byteLength).toBeGreaterThan(250_000);
    expect(servicePdf.getPageCount()).toBeGreaterThanOrEqual(9);
    expect(fullPdf.getPageCount()).toBeGreaterThan(servicePdf.getPageCount());
  }, 25_000);

  it('génère les présentations PowerPoint (.pptx) illustrées e-Reporting complète et filtrées par profil', async () => {
    const fullRes = await buildUserManualPptx('all');
    expect(fullRes.headers.get('content-type')).toContain(
      'officedocument.presentationml.presentation',
    );
    expect(fullRes.headers.get('content-disposition')).toContain(
      'Presentation_e-Reporting_ONSSA_complet.pptx',
    );
    const fullBytes = new Uint8Array(await fullRes.arrayBuffer());
    expect(fullBytes[0]).toBe(0x50);
    expect(fullBytes[1]).toBe(0x4b);
    expect(fullBytes.byteLength).toBeGreaterThan(1_500_000);

    const regionalRes = await buildUserManualPptx('regional');
    const regionalBytes = new Uint8Array(await regionalRes.arrayBuffer());
    expect(regionalBytes[0]).toBe(0x50);
    expect(regionalBytes[1]).toBe(0x4b);
    expect(regionalBytes.byteLength).toBeGreaterThan(500_000);
    expect(fullBytes.byteLength).toBeGreaterThan(regionalBytes.byteLength);

    const serviceRes = await buildUserManualPptx('service');
    const serviceBytes = new Uint8Array(await serviceRes.arrayBuffer());
    expect(serviceBytes[0]).toBe(0x50);
    expect(serviceBytes[1]).toBe(0x4b);
    expect(serviceBytes.byteLength).toBeGreaterThan(500_000);
    expect(fullBytes.byteLength).toBeGreaterThan(serviceBytes.byteLength);
  }, 25_000);
});
