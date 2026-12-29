import { useEffect, useSyncExternalStore } from 'react';

import type { UserReadSchema } from '@/shared/gatewayClient';
import { client } from '@/shared/gatewayClient';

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
