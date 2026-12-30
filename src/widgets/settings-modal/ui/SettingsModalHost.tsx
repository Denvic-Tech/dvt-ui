import { lazy, Suspense } from 'react';

import { useCurrentUser } from '@/entities/user';

import { can } from '@/shared/lib/permissions';
import { useSettingsModal } from '@/shared/lib/settings-modal';

import { useAuth } from '@/contexts/AuthContext';

const SettingsModal = lazy(() =>
  import('./SettingsModal').then(module => ({ default: module.SettingsModal }))
);

function AuthorizedSettings() {
  const { user } = useCurrentUser();
  if (!user || !can(user.permissions, 'system')) return null;
  return (
    <Suspense fallback={null}>
      <SettingsModal key={user.email} user={user} />
    </Suspense>
  );
}

/** Shows the settings window over any page while the URL asks for it. */
export function SettingsModalHost() {
  const { isAuthenticated } = useAuth();
  const { target } = useSettingsModal();
  return isAuthenticated && target ? <AuthorizedSettings /> : null;
}
