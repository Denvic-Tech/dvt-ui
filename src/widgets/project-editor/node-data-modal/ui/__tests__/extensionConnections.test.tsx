import { useState } from 'react';
import { configureStore, type Middleware } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import { useSyncInputEdges } from '@/features/project-editor/sync-graph/model/hooks';
import {
  syncGraphMiddleware,
  syncGraphReducer,
} from '@/features/project-editor/sync-graph/model/slice';
import { uiLayoutActions, uiLayoutReducer } from '@/features/ui-layout';

import {
  nodeMetadataActions,
  nodeMetadataReducer,
} from '@/entities/node/node-metadata';
import {
  type CustomEdgeType,
  fetchGraph,
  graphActions,
  graphReducer,
} from '@/entities/project-editor/graph';

import { makeConst } from '@/shared/lib/node-input-values';

import type { ExtensionEditorProps } from '../../lib/extensionRegistry';
import { NodeDataModal } from '../index';

const editor = vi.hoisted(() => vi.fn((_props: ExtensionEditorProps) => null));

vi.mock('../../lib/loadExtensionFrontend', () => ({
  loadExtensionFrontend: async () => ({ editors: { ReadDenvic1C: editor } }),
}));
vi.mock('@/app/providers/node-extensions', () => ({
  useNodeModalExtensions: () => [],
  useNodeModalStepperExtensions: () => [],
  useNodeVariableGroups: () => ({ variables: [] }),
}));
vi.mock('@/entities/project/projects', () => ({
  useCurrentProject: () => ({ currentProject: { id: 'p' } }),
}));
vi.mock('@/entities/node/node-documentation-viewer', () => ({
  useNodeDocumentationViewer: () => ({ openViewer: vi.fn() }),
}));
vi.mock('@/shared/ui/confirm-dialog', () => ({
  useConfirmDialog: () => ({
    openDialog: ({
      actions,
    }: {
      actions: { id: string; handler: () => void }[];
    }) => actions.find(action => action.id === 'discard')?.handler(),
  }),
}));
vi.mock('../NodeDefaultEditor', () => ({ NodeDefaultEditor: () => null }));
vi.mock('../StepperModalRenderer', () => ({
  NodeModalStepperRenderer: () => null,
}));

const web = {
  type: 'ONE_C' as const,
  connection_type: 'one_c_web' as const,
  connection_id: 'web',
  connection_revision: 'v1',
  name: 'Web',
};
const sql = {
  type: 'DATABASE' as const,
  connection_id: 'sql',
  connection_revision: 'v2',
  dialect: 'postgresql+psycopg',
  database_name: 'sales',
  connection_string: 'not-for-extension',
  tables: [],
};
const node = (id: string, name: string) => ({
  id,
  type: 'custom' as const,
  position: { x: 0, y: 0 },
  subgraphId: 'group',
  data: {
    name,
    displayName: id,
    inputValues:
      id === 'read'
        ? { route: makeConst('odata') }
        : { connection_id: makeConst(id) },
  },
});
const edge = (
  id: string,
  source: string,
  target: string,
  inputName: string
) => ({
  id,
  source,
  target,
  sourceHandle: 'output-connection',
  targetHandle: 'input-' + inputName,
});
const input = (attr_name: string, type: string) => ({
  attr_name,
  type,
  optional: true,
});
const sourceDefinition = (type: string) => ({
  output_definitions: { connection: { attr_name: 'connection', type } },
});

function Canvas({ edges }: { edges: CustomEdgeType[] }) {
  const [visible, setEdges] = useState(edges);
  useSyncInputEdges(setEdges);
  return (
    <div data-testid='canvas'>
      {visible
        .map(edge => edge.id)
        .sort()
        .join(',')}
    </div>
  );
}

async function openEditor(projectionSupported = true) {
  const graph = graphReducer(
    undefined,
    fetchGraph.fulfilled(
      {
        projectID: 'p',
        subgraphs: [],
        nodes: [
          node('read', 'ReadDenvic1C'),
          node('web', 'GetExistOneCConnection'),
          node('sql', 'GetExistDBConnection'),
          node('old', 'GetExistOneCConnection'),
          node('other', 'Other'),
          node('sink', 'Other'),
        ],
        edges: [
          edge('old-web', 'old', 'read', 'connection_1c'),
          edge('other-reader', 'old', 'other', 'connection_1c'),
          edge('file', 'other', 'read', 's3_connection'),
          {
            ...edge('downstream', 'read', 'sink', 'df'),
            sourceHandle: 'output-data',
          },
        ],
      },
      'request',
      { projectID: 'p' }
    )
  );
  const metadata = nodeMetadataReducer(
    undefined,
    nodeMetadataActions.setNodesMetadata({
      web: { connection: web },
      sql: { connection: sql },
      old: {
        connection: {
          ...web,
          connection_id: 'old',
          connection_type: 'one_c_odata',
        },
      },
      other: { connection: { ...sql, connection_id: 'other' } },
    })
  );
  const store = configureStore({
    reducer: {
      graph: graphReducer,
      // Keep synchronization local while exercising listener and project binding.
      systemAvailability: () => ({ phase: 'updating', knownUpdate: true }),
      nodeMetadata: nodeMetadataReducer,
      syncGraph: syncGraphReducer,
      uiLayout: uiLayoutReducer,
      selectNode: () => ({ selectedNodeID: 'read' }),
      projects: () => ({ selectedProject: { id: 'p' } }),
      nodeDefinition: () => ({
        nodesDefinitionsMap: {
          ReadDenvic1C: {
            name: 'ReadDenvic1C',
            extension_name: '1c-connector-for-dvt-denvic',
            input_definitions: {
              connection_1c: input('connection_1c', 'ONE_C_CONNECTION'),
              connection: input('connection', 'DB_CONNECTION'),
              route: input('route', 'STRING'),
              ...(projectionSupported && {
                web_projection: {
                  ...input('web_projection', 'DICT'),
                  is_hidden: true,
                },
              }),
            },
          },
          GetExistOneCConnection: sourceDefinition('ONE_C_CONNECTION'),
          GetExistDBConnection: sourceDefinition('DB_CONNECTION'),
        },
      }),
    },
    preloadedState: { graph, nodeMetadata: metadata },
    middleware: defaults =>
      defaults().prepend(syncGraphMiddleware as Middleware),
  });
  store.dispatch(uiLayoutActions.setNodeDataModalOpen(true));
  render(
    <Provider store={store}>
      <Canvas edges={Object.values(graph.edgesByID)} />
      <NodeDataModal />
    </Provider>
  );
  await waitFor(() => expect(editor).toHaveBeenCalled());
  const props = editor.mock.lastCall![0];
  return {
    store,
    props,
    choices: props.connectionChoices!,
    stage: props.stageConnections!,
  };
}

const save = () =>
  fireEvent.click(
    screen.getByTestId('widgets/project-editor/node-data-modal/save-button')
  );

describe('extension graph connections', () => {
  it('suspends Ctrl/Cmd+S while a nested form is open and restores it on close', async () => {
    const { store, props } = await openEditor();
    act(() => props.setLocalInputData({ route: 'web' }));
    const nested = render(<input data-dvt-block-node-save='true' />);
    const input = nested.container.querySelector('input')!;
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      fireEvent.keyDown(input, { code: 'KeyS', ...modifier });
      expect(store.getState().uiLayout.nodeDataModal.open).toBe(true);
      expect(store.getState().syncGraph.outbox).toEqual([]);
    }
    nested.unmount();
    fireEvent.keyDown(window, { code: 'KeyS', ctrlKey: true });
    await waitFor(() =>
      expect(store.getState().uiLayout.nodeDataModal.open).toBe(false)
    );
    expect(
      store.getState().graph.nodeDataByID['read'].inputValues['route']
    ).toEqual(makeConst('web'));
  });

  it('only offers compatible Web and SQL descriptors without raw connection data', async () => {
    const { props, choices } = await openEditor();
    expect(props.connectedSources).toEqual({
      connection_1c: 'old',
      s3_connection: 'other',
    });
    expect(props.connectedOutputs).toEqual(['data']);
    expect(choices).toEqual([
      {
        nodeId: 'web',
        outputName: 'connection',
        inputName: 'connection_1c',
        label: 'web',
        metadata: web,
      },
      {
        nodeId: 'sql',
        outputName: 'connection',
        inputName: 'connection',
        label: 'sql',
        metadata: {
          type: 'DATABASE',
          dialect: sql.dialect,
          database_name: 'sales',
          connection_id: 'sql',
          connection_revision: 'v2',
        },
      },
    ]);
  });

  it('commits settings and only the selected inputs in one graph update, retaining other consumers', async () => {
    const { store, props, choices, stage } = await openEditor();
    const before = store.getState().graph;
    const projection = {
      entity: 'Items',
      columns: [{ source: 'Name', receiver: { target: 'name' } }],
    };
    act(() => {
      props.setLocalInputData({ route: 'web', web_projection: projection });
      stage(structuredClone(choices));
    });
    expect(store.getState().graph).toBe(before);
    expect(store.getState().syncGraph.outbox).toEqual([]);
    const snapshots = new Set<typeof before>();
    const stop = store.subscribe(() => snapshots.add(store.getState().graph));
    save();
    await waitFor(() =>
      expect(store.getState().uiLayout.nodeDataModal.open).toBe(false)
    );
    stop();
    const { graph, syncGraph, nodeMetadata } = store.getState();
    expect(snapshots.size).toBe(1);
    expect(screen.getByTestId('canvas').textContent).toBe(
      Object.keys(graph.edgesByID).sort().join(',')
    );
    expect(syncGraph.projectId).toBe('p');
    expect(graph.nodeDataByID['read'].inputValues).toEqual({
      route: makeConst('web'),
      web_projection: makeConst(projection),
    });
    expect(graph.inputsByTargetNodeID['read']).toMatchObject({
      connection_1c: { nodeID: 'web' },
      connection: { nodeID: 'sql' },
      s3_connection: { nodeID: 'other' },
    });
    expect(graph.outputsBySourceNodeID['old']?.['connection'].nodeID).toBe(
      'other'
    );
    expect(graph.edgesByID['old-web']).toBeUndefined();
    for (const id of ['other-reader', 'file', 'downstream']) {
      expect(graph.edgesByID[id]).toBe(before.edgesByID[id]);
    }
    expect(syncGraph.outbox.map(op => op.type)).toEqual([
      'InputData',
      'Delete',
      'Create',
      'Create',
    ]);
    expect(syncGraph.outbox[2].payload).toMatchObject({
      source: 'web',
      target: 'read',
      sourceHandle: 'output-connection',
      targetHandle: 'input-connection_1c',
      subgraphId: 'group',
    });
    expect(nodeMetadata.nodeMetadataActuality['read']).toBe(false);
  });

  it('discards staged edges without dispatch and restores normal save after clearing', async () => {
    const { store, choices, stage } = await openEditor();
    const before = store.getState().graph;
    act(() => stage(choices));
    expect(
      screen.getByText('Есть несохранённые изменения')
    ).toBeInTheDocument();
    act(() => stage([]));
    expect(screen.queryByText('Есть несохранённые изменения')).toBeNull();
    act(() => stage(choices));
    fireEvent.click(
      screen.getByTestId('widgets/project-editor/node-data-modal/cancel-button')
    );
    expect(store.getState().uiLayout.nodeDataModal.open).toBe(false);
    expect(store.getState().graph).toBe(before);
    expect(store.getState().syncGraph.outbox).toEqual([]);
  });

  it('saves settings only when the connection draft has been cleared', async () => {
    const { store, choices, stage, props } = await openEditor();
    const before = store.getState().graph.edgesByID;
    act(() => stage(choices));
    act(() => {
      props.setLocalInputData({ route: 'web' });
      stage([]);
    });
    save();
    await waitFor(() =>
      expect(store.getState().uiLayout.nodeDataModal.open).toBe(false)
    );
    expect(store.getState().graph.edgesByID).toBe(before);
    expect(store.getState().syncGraph.outbox.map(op => op.type)).toEqual([
      'InputData',
    ]);
  });

  it('does not offer a transition to an older extension without web_projection', async () => {
    const { props } = await openEditor(false);
    expect(props.stageConnections).toBeUndefined();
    expect(props.connectionChoices).toBeUndefined();
  });

  it('rejects concurrent edits to the target node after staging', async () => {
    const { store, choices, stage } = await openEditor();
    act(() => stage(choices));
    act(() => {
      store.dispatch(
        graphActions.updateInputValue({
          nodeID: 'read',
          inputName: 'route',
          value: makeConst('changed'),
        })
      );
    });
    const before = store.getState();
    save();
    expect(
      await screen.findByText(/Подключения изменились/)
    ).toBeInTheDocument();
    expect(store.getState().graph).toBe(before.graph);
    expect(store.getState().syncGraph.outbox).toBe(before.syncGraph.outbox);
  });

  it.each(['stale', 'revision', 'wrong port', 'duplicate'])(
    'rejects the entire save for %s',
    async reason => {
      const { store, props, choices, stage } = await openEditor();
      const before = store.getState().graph;
      act(() => {
        props.setLocalInputData({ route: 'web' });
        stage(
          reason === 'wrong port'
            ? [choices[0], { ...choices[1], inputName: 's3_connection' }]
            : reason === 'duplicate'
              ? [choices[0], choices[0]]
              : choices
        );
      });
      if (reason === 'stale')
        act(() => {
          store.dispatch(
            nodeMetadataActions.setNodeMetadataActuality({
              nodeID: 'sql',
              actual: false,
            })
          );
        });
      if (reason === 'revision')
        act(() => {
          store.dispatch(
            nodeMetadataActions.setNodeMetadata({
              nodeID: 'sql',
              metadata: { connection: { ...sql, connection_revision: 'v3' } },
            })
          );
        });
      save();
      expect(
        await screen.findByText(/Подключения изменились/)
      ).toBeInTheDocument();
      expect(store.getState().graph).toBe(before);
      expect(store.getState().syncGraph.outbox).toEqual([]);
    }
  );
});
