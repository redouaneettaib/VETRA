export type RevokedByRole =
  | 'CHEF_DIVISION'
  | 'DIRECTION_CENTRALE'
  | 'DIRECTION_DPPA'
  | 'DIRECTION_DCA'
  | string
  | null
  | undefined;

/**
 * Retourne le libellé explicite du statut d'un rapport.
 * Pour un rapport révoqué, distingue l'origine de la révocation :
 * - REVOQUE DV : révocation effectuée par le Chef de division
 * - REVOQUE DC : révocation effectuée par la Direction centrale DPA
 * - REVOQUE DPPA : révocation effectuée par la Direction centrale DPPA
 * - REVOQUE DCA : révocation effectuée par la Direction du Contrôle de l'Alimentation
 */
export function formatReportStatus(
  status?: string | null,
  revokedByRole?: RevokedByRole,
): string {
  if (!status) return 'NON INTRODUIT';
  if (status === 'REVOQUE') {
    if (revokedByRole === 'CHEF_DIVISION') return 'REVOQUE DV';
    if (revokedByRole === 'DIRECTION_CENTRALE') return 'REVOQUE DC';
    if (revokedByRole === 'DIRECTION_DPPA') return 'REVOQUE DPPA';
    if (revokedByRole === 'DIRECTION_DCA') return 'REVOQUE DCA';
    return 'REVOQUE';
  }
  return status;
}

/**
 * Retourne un complément textuel décrivant l'auteur de la révocation
 * (ex. pour le bandeau d'alerte dans l'écran de saisie).
 */
export function revocationOriginLabel(revokedByRole?: RevokedByRole): string {
  if (revokedByRole === 'CHEF_DIVISION') return 'par le Chef de division (DV)';
  if (revokedByRole === 'DIRECTION_CENTRALE') {
    return 'par la Direction centrale DPA (DC)';
  }
  if (revokedByRole === 'DIRECTION_DPPA') {
    return 'par la Direction centrale DPPA';
  }
  if (revokedByRole === 'DIRECTION_DCA') {
    return 'par la Direction du Contrôle de l’Alimentation (DCA)';
  }
  return '';
}
