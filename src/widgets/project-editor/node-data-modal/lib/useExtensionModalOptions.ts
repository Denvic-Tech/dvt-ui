import { useEffect, useState } from 'react';

import type {
  NodeModalDialogSize,
  NodeModalPresentationConfig,
} from '@/app/providers/node-extensions/lib/types.ts';

import { loadExtensionFrontend } from './loadExtensionFrontend';

export type ResolvedExtensionModalOptions = {
  presentation: NodeModalPresentationConfig | null;
  dialogSize: NodeModalDialogSize | undefined;
};

const NONE: ResolvedExtensionModalOptions = {
  presentation: null,
  dialogSize: undefined,
};
const CONTENT_WIDTHS = new Set(['compact', 'regular', 'wide']);

// Remembered per session so a reopened modal gets its size and layout at once.
const resolved = new Map<string, ResolvedExtensionModalOptions>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const toPresentation = (value: unknown): NodeModalPresentationConfig | null => {
  if (!isRecord(value)) return null;
  if (value['type'] === 'fluid') return { type: 'fluid' };
  if (value['type'] === 'workspace') return { type: 'workspace' };
  const width = value['contentWidth'];
  if (value['type'] === 'centered' && CONTENT_WIDTHS.has(String(width)))
    return {
      type: 'centered',
      contentWidth: width as 'compact' | 'regular' | 'wide',
    };
  return null;
};

const isLength = (value: unknown): value is number | string =>
  (typeof value === 'number' && Number.isFinite(value) && value > 0) ||
  (typeof value === 'string' && value.trim().length > 0);

const toDialogSize = (value: unknown): NodeModalDialogSize | undefined => {
  if (!isRecord(value)) return undefined;
  const size: NodeModalDialogSize = {};
  if (isLength(value['width'])) size.width = value['width'];
  if (isLength(value['height'])) size.height = value['height'];
  return size.width === undefined && size.height === undefined
    ? undefined
    : size;
};

/**
 * Modal layout and size an extension declares for its node editor in
 * `register()` → `modals[nodeName]`. Until the extension frontend is loaded,
 * when it declares nothing, or when it fails to load, the defaults apply.
 */
export const useExtensionModalOptions = (
  extensionName: string | null,
  nodeName: string | undefined
): ResolvedExtensionModalOptions => {
  const key = extensionName && nodeName ? `${extensionName}/${nodeName}` : null;
  const [loaded, setLoaded] = useState<{
    key: string;
    value: ResolvedExtensionModalOptions;
  } | null>(null);

  useEffect(() => {
    if (!extensionName || !nodeName) return undefined;
    const resolvedKey = `${extensionName}/${nodeName}`;
    if (resolved.has(resolvedKey)) return undefined;
    let active = true;
    loadExtensionFrontend(extensionName)
      .then(registry => {
        const options = registry.modals?.[nodeName];
        const value: ResolvedExtensionModalOptions = {
          presentation: toPresentation(options?.presentation),
          dialogSize: toDialogSize(options?.dialogSize),
        };
        resolved.set(resolvedKey, value);
        if (active) setLoaded({ key: resolvedKey, value });
      })
      .catch(() => {
        // ExtensionEditorProxy reports the load error; keep the defaults here.
        if (active) setLoaded({ key: resolvedKey, value: NONE });
      });
    return () => {
      active = false;
    };
  }, [extensionName, nodeName]);

  if (!key) return NONE;
  return resolved.get(key) ?? (loaded?.key === key ? loaded.value : NONE);
};
