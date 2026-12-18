import { MarkerType } from '@xyflow/react';
import equal from 'fast-deep-equal';

import type { RootState } from '@/app/providers/store';

import {
  type CustomEdgeType,
  generateShortEdgeID,
  type InputEdgeChanges,
} from '@/entities/project-editor/graph';

import type { NodeMetadata } from '@/shared/gatewayClient';
import { getConstValue } from '@/shared/lib/node-input-values';
import { expandIoTypes, isIoTypeCompatible } from '@/shared/lib/node-io';

import type { ExtensionConnectionChoice } from './extensionRegistry';

const sqlDialects = new Set([
  'postgres',
  'postgresql',
  'mysql',
  'mssql',
  'sqlserver',
  'microsoftsqlserver',
  'clickhouse',
]);

// Only expose the connection descriptor. In particular DBMetadata can also
// contain a connection string and the entire database catalog.
const connectionDescriptor = (metadata: NodeMetadata[string]) => {
  if (metadata?.type === 'ONE_C' && metadata.connection_type === 'one_c_web') {
    const { type, connection_id, connection_revision, connection_type, name } =
      metadata;
    if (connection_id && connection_revision) {
      return {
        type,
        connection_id,
        connection_revision,
        connection_type,
        name,
      };
    }
  }
  if (metadata?.type === 'DATABASE') {
    const { type, connection_id, connection_revision, dialect } = metadata;
    const engine = dialect?.split('+')[0].replace(/ /g, '').toLowerCase();
    if (connection_id && sqlDialects.has(engine)) {
      return {
        type,
        connection_id,
        connection_revision: connection_revision ?? null,
        database_name: metadata.database_name ?? null,
        dialect,
      };
    }
  }
  return null;
};

const inputNameOf = (edge: CustomEdgeType) =>
  edge.targetHandle?.replace(/^input-/, '');
const outputNameOf = (edge: CustomEdgeType) =>
  edge.sourceHandle?.replace(/^output-/, '');

export function getExtensionConnections(
  state: Pick<
    RootState,
    'graph' | 'nodeDefinition' | 'nodeMetadata' | 'projects'
  >,
  nodeID: string
) {
  const { graph, nodeDefinition, nodeMetadata } = state;
  const target = graph.nodeDataByID[nodeID];
  const definition = target && nodeDefinition.nodesDefinitionsMap[target.name];
  const projectID = state.projects.selectedProject?.id;
  if (
    !projectID ||
    projectID !== graph.lastLoadedProjectID ||
    !graph.graphLoaded ||
    !graph.nodesByID[nodeID] ||
    definition?.name !== 'ReadDenvic1C' ||
    !definition.input_definitions?.['web_projection'] ||
    definition.extension_name !== '1c-connector-for-dvt-denvic'
  )
    return null;

  const sources: [string, string][] = [];
  const outputs = new Set<string>();
  const incoming: CustomEdgeType[] = [];
  for (const edge of Object.values(graph.edgesByID)) {
    const input = inputNameOf(edge);
    const output = outputNameOf(edge);
    if (edge.target === nodeID && input) {
      sources.push([input, edge.source]);
      incoming.push(edge);
    }
    if (edge.source === nodeID && output) outputs.add(output);
  }

  const connectionChoices: ExtensionConnectionChoice[] = [];
  for (const [nodeId, data] of Object.entries(graph.nodeDataByID)) {
    if (
      nodeId === nodeID ||
      !graph.nodesByID[nodeId] ||
      !nodeMetadata.nodeMetadataActuality[nodeId]
    )
      continue;
    const web = data.name === 'GetExistOneCConnection';
    if (!web && data.name !== 'GetExistDBConnection') continue;
    const inputName = web ? 'connection_1c' : 'connection';
    const expectedType = web ? 'ONE_C_CONNECTION' : 'DB_CONNECTION';
    const input = definition.input_definitions[inputName];
    const source = nodeDefinition.nodesDefinitionsMap[data.name];
    if (
      !input ||
      input.use_connection === false ||
      input.allow_multiple_connections ||
      !expandIoTypes(input.type).includes(expectedType) ||
      !source
    )
      continue;

    for (const output of Object.values(source.output_definitions)) {
      if (
        !expandIoTypes(output.type).includes(expectedType) ||
        !isIoTypeCompatible(output.type, input.type)
      )
        continue;
      const outputName = output.attr_name;
      const metadata = connectionDescriptor(
        nodeMetadata.nodeMetadataByID[nodeId]?.[outputName]
      );
      if (
        !metadata ||
        metadata.type !== (web ? 'ONE_C' : 'DATABASE') ||
        metadata.connection_id !==
          getConstValue(data.inputValues['connection_id'])
      )
        continue;

      connectionChoices.push({
        nodeId,
        outputName,
        inputName,
        metadata,
        label: data.displayName || source.display_name || nodeId,
      });
    }
  }

  return {
    projectID,
    nodeID,
    incoming,
    inputValues: target.inputValues,
    connectionChoices,
    connectedSources: Object.fromEntries(sources),
    connectedOutputs: [...outputs],
  };
}

export type ConnectionSnapshot = NonNullable<
  ReturnType<typeof getExtensionConnections>
>;

export function resolveEdgeChanges(
  state: RootState,
  snapshot: ConnectionSnapshot,
  choices: ExtensionConnectionChoice[]
): InputEdgeChanges | null {
  const { nodeID, projectID } = snapshot;
  const current = getExtensionConnections(state, nodeID);
  if (
    !current ||
    current.projectID !== projectID ||
    !equal(current.inputValues, snapshot.inputValues) ||
    !equal(current.connectedSources, snapshot.connectedSources) ||
    !equal(current.connectedOutputs, snapshot.connectedOutputs)
  )
    return null;

  const changes: InputEdgeChanges = { deleteIds: [], create: [] };
  const seen = new Set<string>();
  for (const choice of choices) {
    if (!choice || seen.has(choice.inputName)) return null;
    const { nodeId, inputName, outputName, metadata } = choice;
    seen.add(inputName);
    const available = current.connectionChoices.some(
      candidate =>
        candidate.nodeId === nodeId &&
        candidate.inputName === inputName &&
        candidate.outputName === outputName &&
        equal(candidate.metadata, metadata)
    );
    if (!available) return null;

    const existing = current.incoming.filter(
      edge => inputNameOf(edge) === inputName
    );
    if (
      existing.length === 1 &&
      existing[0].source === nodeId &&
      outputNameOf(existing[0]) === outputName
    )
      continue;

    changes.deleteIds.push(...existing.map(edge => edge.id));
    const sourceGroup = state.graph.nodesByID[nodeId].subgraphId;
    changes.create.push({
      id: generateShortEdgeID(),
      source: nodeId,
      sourceHandle: 'output-' + outputName,
      target: nodeID,
      targetHandle: 'input-' + inputName,
      type: 'custom',
      markerEnd: { type: MarkerType.ArrowClosed },
      subgraphId:
        sourceGroup && sourceGroup === state.graph.nodesByID[nodeID].subgraphId
          ? sourceGroup
          : null,
    });
  }
  return changes;
}
