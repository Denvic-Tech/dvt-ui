import type { ModulePermission } from '@/shared/gatewayClient';

export type Permissions = readonly ModulePermission[] | null | undefined;

export const can = (permissions: Permissions, permission: ModulePermission) =>
  permissions?.includes(permission) === true;

export const isMasterFormsOnly = (permissions: Permissions) =>
  permissions?.length === 1 && can(permissions, 'master_forms');

// Only pages with their own top-level route can be entry points.
export function landingPath(permissions: Permissions): string | null {
  if (can(permissions, 'home')) return '/';
  if (can(permissions, 'projects')) return '/projects';
  if (can(permissions, 'master_forms')) return '/master-forms';
  if (can(permissions, 'profile')) return '/profile';
  if (can(permissions, 'system')) return '/settings';
  return null;
}

export function localReturnUrl(url: string | null | undefined) {
  if (
    !url ||
    !url.startsWith('/') ||
    url.startsWith('//') ||
    url.includes('\\')
  )
    return '/';
  return url;
}
