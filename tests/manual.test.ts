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
  mapUserRoleToManualProfile,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  resolveAuthorizedManualScope,
  WORKFLOW_DIAGRAMS,
  WORKFLOW_STAGES,
} from '../src/lib/user-manual-content';

describe('Manuel d’utilisation illustré par profil (Web, PDF & PPTX)', () => {
  it('couvre les 4 profils officiels, les workflows illustrés et le reporting Power BI sans mention de Qlik', () => {
    expect(Object.keys(PROFILE_GUIDES)).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(WORKFLOW_STAGES.length).toBe(6);
    expect(PERMISSION_MATRIX.length).toBeGreaterThanOrEqual(9);
    expect(REPORTING_MANUAL_SECTIONS.length).toBe(4);

    expect(mapUserRoleToManualProfile('ADMIN_NATIONAL')).toBe('admin');
    expect(mapUserRoleToManualProfile('DIRECTION_CENTRALE')).toBe('central');
    expect(mapUserRoleToManualProfile('DIRECTEUR_REGIONAL')).toBe('regional');
    expect(mapUserRoleToManualProfile('CHEF_DIVISION')).toBe('regional');
    expect(mapUserRoleToManualProfile('CHEF_SERVICE')).toBe('service');
    expect(mapUserRoleToManualProfile('DIRECTEUR_DCSP')).toBe('service');

    const serialized = JSON.stringify({
      PROFILE_GUIDES,
      WORKFLOW_STAGES,
      PERMISSION_MATRIX,
      REPORTING_MANUAL_SECTIONS,
      WORKFLOW_DIAGRAMS,
      AUTH_FIGURES,
    }).toLowerCase();
    expect(serialized).not.toContain('qlik');
  });

  it('vérifie que tous les schémas de workflow et captures HD référencés existent dans public/tutoriel/images/', () => {
    const imgDir = path.join(process.cwd(), 'public', 'tutoriel', 'images');
    const allFigures = [
      ...Object.values(WORKFLOW_DIAGRAMS),
      ...AUTH_FIGURES,
      ...Object.values(PROFILE_GUIDES).flatMap((g) => [
        g.workflowDiagram,
        ...g.steps.flatMap((s) => s.figures ?? []),
      ]),
      ...REPORTING_MANUAL_SECTIONS.flatMap((s) => s.figures ?? []),
    ];

    expect(allFigures.length).toBeGreaterThanOrEqual(20);
    for (const f of allFigures) {
      const fullPath = path.join(imgDir, f.filename);
      expect(fs.existsSync(fullPath), `Missing image ${f.filename}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(20_000);
    }
  });

  it('restreint la visibilité du manuel : intégralité pour Admin et Direction centrale, section dédiée pour les autres profils', () => {
    expect(canViewFullManual('ADMIN_NATIONAL')).toBe(true);
    expect(canViewFullManual('DIRECTION_CENTRALE')).toBe(true);
    expect(canViewFullManual('DIRECTEUR_REGIONAL')).toBe(false);
    expect(canViewFullManual('CHEF_DIVISION')).toBe(false);
    expect(canViewFullManual('CHEF_SERVICE')).toBe(false);
    expect(canViewFullManual('DIRECTEUR_DCSP')).toBe(false);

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
    expect(allowedManualProfiles('DIRECTEUR_REGIONAL')).toEqual(['regional']);
    expect(allowedManualProfiles('CHEF_DIVISION')).toEqual(['regional']);
    expect(allowedManualProfiles('CHEF_SERVICE')).toEqual(['service']);
    expect(allowedManualProfiles('DIRECTEUR_DCSP')).toEqual(['service']);

    // Garde serveur : même en forçant ?profile=all ou ?profile=admin, un profil régional/service reste strictement borné
    expect(resolveAuthorizedManualScope('ADMIN_NATIONAL', 'all')).toBe('all');
    expect(resolveAuthorizedManualScope('DIRECTION_CENTRALE', 'service')).toBe(
      'service',
    );
    expect(resolveAuthorizedManualScope('DIRECTEUR_REGIONAL', 'all')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('CHEF_DIVISION', 'admin')).toBe(
      'regional',
    );
    expect(resolveAuthorizedManualScope('CHEF_SERVICE', 'all')).toBe('service');
    expect(resolveAuthorizedManualScope('DIRECTEUR_DCSP', 'central')).toBe(
      'service',
    );
  });

  it('génère le manuel PDF illustré complet ainsi que les PDF illustrés filtrés par profil', async () => {
    const fullRes = await buildUserManualPdf('all');
    const fullBuf = await fullRes.arrayBuffer();
    const fullPdf = await PDFDocument.load(fullBuf);
    expect(fullBuf.byteLength).toBeGreaterThan(1_000_000);
    expect(fullPdf.getPageCount()).toBeGreaterThanOrEqual(15);

    const regionalRes = await buildUserManualPdf('regional');
    const regionalBuf = await regionalRes.arrayBuffer();
    const regionalPdf = await PDFDocument.load(regionalBuf);
    expect(regionalBuf.byteLength).toBeGreaterThan(500_000);
    expect(regionalPdf.getPageCount()).toBeGreaterThanOrEqual(8);
    expect(fullPdf.getPageCount()).toBeGreaterThan(regionalPdf.getPageCount());

    const serviceRes = await buildUserManualPdf('service');
    const serviceBuf = await serviceRes.arrayBuffer();
    const servicePdf = await PDFDocument.load(serviceBuf);
    expect(serviceBuf.byteLength).toBeGreaterThan(500_000);
    expect(servicePdf.getPageCount()).toBeGreaterThanOrEqual(8);
    expect(fullPdf.getPageCount()).toBeGreaterThan(servicePdf.getPageCount());
  }, 20_000);

  it('génère les présentations PowerPoint (.pptx) illustrées complète et filtrées par profil', async () => {
    const fullRes = await buildUserManualPptx('all');
    expect(fullRes.headers.get('content-type')).toContain(
      'officedocument.presentationml.presentation',
    );
    const fullBytes = new Uint8Array(await fullRes.arrayBuffer());
    // Valid OOXML ZIP header "PK"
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
  }, 20_000);
});
