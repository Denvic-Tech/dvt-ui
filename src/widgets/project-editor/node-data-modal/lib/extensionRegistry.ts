import type React from 'react';

import type { NodeModalExtensionProps } from '@/app/providers/node-extensions/lib/types';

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

export type ExtensionRegistry = {
  editors?: Record<string, React.ComponentType<ExtensionEditorProps>>;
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
