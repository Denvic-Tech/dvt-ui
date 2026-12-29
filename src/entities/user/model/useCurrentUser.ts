import { useEffect, useSyncExternalStore } from 'react';

import type { UserReadSchema } from '@/shared/gatewayClient';
import { client } from '@/shared/gatewayClient';
import { setViewerClock } from '@/shared/lib/time';

import { currentDevice, resolveTimeZone } from './resolveTimeZone';

type Snapshot = { user: UserReadSchema | null; loading: boolean };
const initial: Snapshot = { user: null, loading: true };
let current = initial;
let pending: Promise<UserReadSchema | null> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(next: Snapshot) {
  setViewerClock(
    next.user ? resolveTimeZone(next.user, currentDevice()).zone : undefined,
    next.user?.server_time
  );
  current = next;
  listeners.forEach(listener => listener());
}

// A response from the previous session must never populate the new session.
export function resetCurrentUserCache() {
  pending = undefined;
  publish(initial);
}

function loadUser(options?: {
  silent?: boolean;
}): Promise<UserReadSchema | null> {
  if (pending) return pending;
  const request = client.user.info
    .get(undefined, { silent: options?.silent ?? false })
    .then(response => response.data)
    .catch(() => null)
    .then(user => {
      if (request !== pending) return null;
      pending = undefined;
      publish({ user, loading: false });
      return user;
    });
  pending = request;
  return request;
}

const getSnapshot = () => current;

export function useCurrentUser(enabled = true) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  useEffect(() => {
    // Resetting the cache during logout must not trigger a new authenticated
    // request before React unmounts the previous account's consumers.
    if (enabled && current.loading) void loadUser();
  }, [enabled]);

  return { ...snapshot, reload: loadUser } as const;
}

/** A previous focus request must not replace the freshly saved preference. */
export async function saveTimeZone(
  body: import('@/shared/gatewayClient').UserTimeZoneUpdate
) {
  const before = current.user;
  if (!before?.time_zone_preferences_enabled)
    throw new Error('No active profile');
  const { data } = await client.user.timeZone.patch({ body });
  if (current.user !== before) {
    // A focus refresh or logout won the race. Never copy a response across sessions.
    if (current.user) {
      pending = undefined;
      await loadUser({ silent: true });
    }
    return;
  }
  pending = undefined;
  publish({ user: data, loading: false });
}
