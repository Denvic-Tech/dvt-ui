import { useCallback, useMemo } from 'react';
import { type To, useLocation, useNavigate } from 'react-router-dom';

import {
  parseSettingsHash,
  settingsHash,
  type SettingsSectionId,
} from './settingsHash';

// Marks a history entry added by opening the window, so closing can go back.
const OPENED = 'settingsOpened';

/** Props of a router link that opens the settings over the current page. */
export function useSettingsLink(
  section?: SettingsSectionId,
  field?: string
): { to: To; state: object } {
  const { pathname, search, state } = useLocation();
  return {
    to: { pathname, search, hash: settingsHash(section, field) },
    state: { ...state, [OPENED]: true },
  };
}

export function useSettingsModal() {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const target = useMemo(() => parseSettingsHash(hash), [hash]);
  const isOpen = target !== null;

  const open = useCallback(
    (section?: SettingsSectionId, field?: string) => {
      void navigate(
        { pathname, search, hash: settingsHash(section, field) },
        // Sections of an open window share one history entry.
        isOpen
          ? { replace: true, state }
          : { state: { ...state, [OPENED]: true } }
      );
    },
    [isOpen, navigate, pathname, search, state]
  );
  const close = useCallback(() => {
    if (state?.[OPENED]) void navigate(-1);
    else void navigate({ pathname, search }, { replace: true, state });
  }, [navigate, pathname, search, state]);

  return { target, open, close };
}
