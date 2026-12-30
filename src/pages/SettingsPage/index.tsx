import { Navigate, useLocation } from 'react-router-dom';

import { useCurrentUser } from '@/entities/user';

import { landingPath } from '@/shared/lib/permissions';
import {
  keepSettingsHash,
  settingsHash,
  type SettingsSectionId,
  settingsSectionIds,
} from '@/shared/lib/settings-modal';

const workerFields = ['count', 'cpu_limit', 'memory_mib'];

// Links to the former settings page keep working: they open the settings window
// over an allowed page. "Execution" has since split into rules and workers.
export default function SettingsPage() {
  const { pathname, search, hash, state } = useLocation();
  const { user } = useCurrentUser(false);
  const home = landingPath(user?.permissions);
  // With only system access the shell itself is the landing page. Closing
  // the dialog must not redirect to a forbidden dashboard and back again.
  if (!home || (home === '/settings' && state?.settingsLanding)) return null;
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
      to={{
        pathname: home,
        hash: keepSettingsHash(hash) || settingsHash(section, field),
      }}
      state={home === '/settings' ? { settingsLanding: true } : undefined}
      replace
    />
  );
}
