import { useMemo } from 'react';

import { currentDevice, resolveTimeZone } from './resolveTimeZone';
import { useCurrentUser } from './useCurrentUser';

export { resolveTimeZone };
export function useTimeZone() {
  // SessionBoundary loads the signed-in profile and refreshes it on focus.
  // Display-only consumers (including pre-login UI) must not trigger a login check.
  const { user } = useCurrentUser(false);
  return useMemo(() => resolveTimeZone(user, currentDevice()), [user]);
}
