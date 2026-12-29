import type { ModulePermission } from '@/shared/gatewayClient';

// Example responses for component tests. The production mapping lives in DVT.
export function grants(role: string | null | undefined): ModulePermission[] {
  if (role === 'master_forms_only') return ['master_forms'];
  if (!role || !['superadmin', 'admin', 'user'].includes(role)) return [];
  const result: ModulePermission[] = [
    'home',
    'projects',
    'connections',
    'storage',
    'data_catalog',
    'master_forms',
    'profile',
    'api_keys',
    'mcp',
    'organizations',
    'extensions',
    'diagnostics',
  ];
  if (role !== 'user') result.push('users', 'schedules');
  if (role === 'superadmin') result.push('system');
  return result;
}
