import { useSyncExternalStore } from 'react';

import { subscribeViewerZone, viewerZone } from '../time';

/** Subscribe only to display-zone changes, without loading an account. */
export const useViewerZone = () =>
  useSyncExternalStore(subscribeViewerZone, viewerZone, viewerZone);
