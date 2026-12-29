import { Navigate, useLocation } from 'react-router-dom';

import {
  settingsHash,
  type SettingsSectionId,
  settingsSectionIds,
} from '@/shared/lib/settings-modal';

const workerFields = ['count', 'cpu_limit', 'memory_mib'];

// Links to the former settings page keep working: they open the settings window
// over the home page. "Execution" has since split into rules and workers.
export default function SettingsPage() {
  const { pathname, search, hash } = useLocation();
  const path = pathname.replace(/^\/settings\/?/, '');
  const field = hash.slice(1) || undefined;
  const isPolicy =
    new URLSearchParams(search).get('group') === 'policy' ||
    (!!field && !workerFields.includes(field));
  const section: SettingsSectionId | undefined =
    path === 'execution'
      ? isPolicy
        ? 'rules'
        : 'workers'
      : settingsSectionIds.find(id => id === path);
  return (
    <Navigate
      to={{ pathname: '/', hash: settingsHash(section, field) }}
      replace
    />
  );
}
