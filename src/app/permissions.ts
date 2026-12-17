// SPEC 8.2: GET /rest/api/3/mypermissions?permissions=...&issueKey=... (issue level; the space level is not enough on JSM)

export const PANEL_PERMISSIONS = ['EDIT_ISSUES', 'CREATE_ISSUES', 'LINK_ISSUES', 'ADMINISTER_PROJECTS'] as const;
export type PanelPermission = (typeof PANEL_PERMISSIONS)[number] | 'ADMINISTER';

export type PermissionMap = Partial<Record<PanelPermission, boolean>>;

/** Anything not reported as granted counts as not granted. */
export function parsePermissions(json: unknown, wanted: readonly PanelPermission[]): PermissionMap {
  const perms = (json as { permissions?: Record<string, { havePermission?: boolean }> } | undefined)?.permissions ?? {};
  return Object.fromEntries(wanted.map((p) => [p, perms[p]?.havePermission === true])) as PermissionMap;
}
