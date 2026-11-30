import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildUserManualPdf } from '../src/lib/manual-pdf';
import {
  mapUserRoleToManualProfile,
  PERMISSION_MATRIX,
  PROFILE_GUIDES,
  REPORTING_MANUAL_SECTIONS,
  WORKFLOW_STAGES,
} from '../src/lib/user-manual-content';

describe('Manuel d’utilisation par profil & export PDF', () => {
  it('couvre les 4 profils officiels, le workflow complet et le reporting Power BI sans mention de Qlik', () => {
    expect(Object.keys(PROFILE_GUIDES)).toEqual([
      'admin',
      'central',
      'regional',
      'service',
    ]);
    expect(WORKFLOW_STAGES.length).toBe(6);
    expect(PERMISSION_MATRIX.length).toBeGreaterThanOrEqual(8);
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
    }).toLowerCase();
    expect(serialized).not.toContain('qlik');
  });

  it('restreint la visibilité du manuel : intégralité pour Admin et Direction centrale, section dédiée pour les autres profils', async () => {
    const {
      allowedManualProfiles,
      canViewFullManual,
      resolveAuthorizedManualScope,
    } = await import('../src/lib/user-manual-content');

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

  it('génère le manuel PDF complet ainsi que les PDF filtrés par profil', async () => {
    const fullRes = await buildUserManualPdf('all');
    const fullPdf = await PDFDocument.load(await fullRes.arrayBuffer());
    expect(fullPdf.getPageCount()).toBeGreaterThanOrEqual(4);

    const regionalRes = await buildUserManualPdf('regional');
    const regionalPdf = await PDFDocument.load(await regionalRes.arrayBuffer());
    expect(regionalPdf.getPageCount()).toBeGreaterThanOrEqual(2);

    const serviceRes = await buildUserManualPdf('service');
    const servicePdf = await PDFDocument.load(await serviceRes.arrayBuffer());
    expect(servicePdf.getPageCount()).toBeGreaterThanOrEqual(2);
  });
});
