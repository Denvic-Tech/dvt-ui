import type React from 'react';

import type {
  NodeModalDialogSize,
  NodeModalExtensionProps,
  NodeModalPresentationConfig,
} from '@/app/providers/node-extensions/lib/types';

import type { NodeMetadata } from '@/shared/gatewayClient';

import type { AnyDict } from '../ui/types';

export type ExtensionConnectedInputMetadata = NodeMetadata[string];

export type ExtensionConnectionChoice = {
  nodeId: string;
  outputName: string;
  label: string;
  metadata: NodeMetadata[string];
  inputName: string;
};

export type ExtensionConnections = {
  connectionChoices: ExtensionConnectionChoice[];
  connectedSources: Record<string, string>;
  connectedOutputs: string[];
  stageConnections: (choices: ExtensionConnectionChoice[]) => void;
};

export type ExtensionEditorProps = NodeModalExtensionProps<AnyDict> &
  Partial<ExtensionConnections> & {
    nodeID: string;
    nodeName: string;
    extensionName: string;
    getConnectedInputMetadata: (
      inputName: string
    ) => ExtensionConnectedInputMetadata;
  };

/** How the node settings modal hosts an extension editor (same options as built-in modal extensions). */
export type ExtensionNodeModalOptions = {
  /** Body layout. Defaults to the padded `fluid` body; `workspace` is edge-to-edge and full height. */
  presentation?: NodeModalPresentationConfig;
  /** Dialog size. Defaults to almost the whole window. */
  dialogSize?: NodeModalDialogSize;
};

export type ExtensionRegistry = {
  editors?: Record<string, React.ComponentType<ExtensionEditorProps>>;
  /** Optional modal options per node, keyed like `editors`. */
  modals?: Record<string, ExtensionNodeModalOptions>;
};

export type ExtensionFrontendMetadata = {
  extension_name: string;
  bundle_url: string;
  entrypoint: string;
  entry_file: string;
};

export const extensionFrontendRegistryCache = new Map<
  string,
  Promise<ExtensionRegistry>
>();

export type RegisterFunction = (
  host: any
) => ExtensionRegistry | Promise<ExtensionRegistry>;
