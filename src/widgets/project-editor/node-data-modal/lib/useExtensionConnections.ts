import { useCallback, useMemo, useState } from 'react';
import { createSelector } from '@reduxjs/toolkit';
import { useStore } from 'react-redux';

import { type RootState, useAppSelector } from '@/app/providers/store';

import {
  type ConnectionSnapshot,
  getExtensionConnections,
  resolveEdgeChanges,
} from './extensionConnections';
import type {
  ExtensionConnectionChoice,
  ExtensionConnections,
} from './extensionRegistry';

type StagedConnections = {
  snapshot: ConnectionSnapshot;
  choices: ExtensionConnectionChoice[];
};

export function useExtensionConnections(nodeID: string, enabled: boolean) {
  const store = useStore<RootState>();
  const selectSnapshot = useMemo(
    () =>
      createSelector(
        [
          (state: RootState) => state.graph,
          (state: RootState) => state.nodeDefinition,
          (state: RootState) => state.nodeMetadata,
          (state: RootState) => state.projects,
        ],
        (graph, nodeDefinition, nodeMetadata, projects) =>
          getExtensionConnections(
            { graph, nodeDefinition, nodeMetadata, projects },
            nodeID
          )
      ),
    [nodeID]
  );
  const snapshot = useAppSelector(state =>
    enabled ? selectSnapshot(state) : null
  );
  const [staged, setStaged] = useState<StagedConnections | null>(null);

  const connections = useMemo<ExtensionConnections | undefined>(() => {
    if (!snapshot) return undefined;
    const { connectedSources, connectedOutputs, connectionChoices } = snapshot;
    return {
      connectedSources,
      connectedOutputs,
      connectionChoices,
      stageConnections: choices => {
        setStaged(
          choices.length
            ? { snapshot, choices: structuredClone(choices) }
            : null
        );
      },
    };
  }, [snapshot]);

  const getEdgeChanges = useCallback(() => {
    if (!staged) return undefined;
    // Save can await extension validation. Never commit against the graph
    // captured before that await or after another editor has taken over.
    const state = store.getState();
    if (
      state.selectNode.selectedNodeID !== nodeID ||
      !state.uiLayout.nodeDataModal.open ||
      staged.snapshot.nodeID !== nodeID
    )
      return null;
    return resolveEdgeChanges(state, staged.snapshot, staged.choices);
  }, [nodeID, staged, store]);

  return { connections, getEdgeChanges, hasStagedConnections: Boolean(staged) };
}
