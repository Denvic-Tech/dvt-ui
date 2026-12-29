import { useEffect } from 'react';

import { parseSettingsHash } from '@/shared/lib/settings-modal';

/**
 * Holds the window open while it has unsaved changes: the browser's Back button
 * asks first, and so does leaving the site.
 */
export function useUnsavedGuard(dirty: boolean, askToClose: () => void) {
  useEffect(() => {
    if (!dirty) return;
    const entry = window.history.state;
    const url = window.location.href;
    const onPopState = (event: PopStateEvent) => {
      if (parseSettingsHash(window.location.hash)) return;
      // Return to the entry of the window before the router sees the change.
      event.stopImmediatePropagation();
      const delta = entry?.idx - event.state?.idx;
      if (Number.isInteger(delta) && delta !== 0) window.history.go(delta);
      else window.history.pushState(entry, '', url);
      askToClose();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('popstate', onPopState, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('popstate', onPopState, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty, askToClose]);
}
