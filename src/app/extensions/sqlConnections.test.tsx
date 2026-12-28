import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SqlConnectionCreateDialog,
  SqlConnectionPicker,
  useSqlConnections,
} from './public/sqlConnections';

vi.mock('@/app/notifications', () => ({
  useAlert: () => ({ showNotification: vi.fn() }),
}));
vi.mock('@/app/providers/store', () => ({ useAppDispatch: () => vi.fn() }));
vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({ user: { role: 'user' } }),
  normalizeRole: () => 'user',
}));
vi.mock('@/shared/ui/node-input', () => ({
  StaticAccordionSection: () => null,
}));
vi.mock('@/entities/data/db-connection/api/dbCatalogApi', () => ({
  invalidateDbCatalog: vi.fn(),
}));
vi.mock('@/entities/data/db-connection/api/dbConnectionsApi', () => ({
  dbConnectionsApi: {},
}));
vi.mock('@/entities/data/db-connection/model/hooks/useConnections', () => ({
  useConnections: () => catalogState,
}));
vi.mock('@/entities/data/db-connection', async () => ({
  ...(await import('@/entities/data/db-connection/ui/DatabaseConnectionCreateUpdateModal')),
  ...(await import('@/entities/data/db-connection/model/sqlPrefill')),
  ...(await import('@/entities/data/db-connection/model/issues')),
  useConnections: () => catalogState,
}));

const sql = {
  kind: 'sql',
  name: 'postgres',
  drivers: [],
  public_schema: {
    properties: {
      host: { type: 'string' },
      database: { type: 'string' },
      port: { type: 'integer' },
    },
    required: ['host'],
  },
  secrets_schema: { properties: { password: { type: 'string' } } },
};
const types = [{ kind: 'file', name: 's3' }, sql];
const kinds = [{ name: 'file' }, { name: 'sql' }];
const catalogState = {
  types,
  kinds,
  catalog: { types, kinds, typesByName: { postgres: sql, s3: types[0] } },
  connections: [
    { id: 'a', name: 'Warehouse', kind: 'sql', type: 'postgres' },
    { id: 'b', name: 'Archive', kind: 'file', type: 's3' },
    {
      id: 'c',
      name: 'Invalid',
      kind: 'sql',
      type: 'postgres',
      state: 'invalid',
    },
    {
      id: 'd',
      name: 'Deleted',
      kind: 'sql',
      type: 'postgres',
      deleted_at: 'yesterday',
    },
  ],
  loadingState: { isFetching: false, isFetchingCatalog: false },
  fetchCatalog: vi.fn(),
  fetchConnections: vi.fn(),
  createConnection: vi.fn(() => ({ unwrap: async () => ({ id: 'created' }) })),
};

const prefill = {
  type: 'PostgreSQL',
  name: 'Reader',
  database: 'warehouse',
  schema: 'unsupported',
  host: 'server.local',
  port: '5433',
  password: 'forbidden',
  secrets: { password: 'forbidden' },
  username: 'forbidden',
};

describe('SQL connection picker for extension editors', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('only offers usable SQL records and returns their ID', () => {
    const onChange = vi.fn();
    render(<SqlConnectionPicker value={null} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    fireEvent.click(screen.getByRole('option', { name: /Warehouse/ }));
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('does not silently replace an unavailable ID and keeps the manual form empty on cancel', async () => {
    const onChange = vi.fn();
    render(
      <SqlConnectionPicker
        value='missing'
        onChange={onChange}
        prefill={prefill}
      />
    );
    expect(screen.getByText(/Сохранённое подключение недоступно/)).toBeTruthy();
    fireEvent.click(screen.getByText('Создать вручную'));
    expect(screen.queryByDisplayValue('Reader')).toBeNull();
    expect(
      screen
        .getByTestId('entities/data/db-connection/modal')
        .getAttribute('data-dvt-block-node-save')
    ).toBe('true');
    expect(
      screen.getAllByTestId('entities/data/db-connection/modal-type-option')
    ).toHaveLength(1);
    fireEvent.click(
      screen.getByTestId('entities/data/db-connection/modal-cancel-button')
    );
    expect(catalogState.createConnection).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('uses the standard editable SQL form and copies only supported non-secret fields', async () => {
    const onChange = vi.fn();
    render(
      <SqlConnectionPicker value={null} onChange={onChange} prefill={prefill} />
    );
    fireEvent.click(screen.getByText('Создать с предзаполнением'));
    expect(await screen.findByDisplayValue('Reader')).toBeTruthy();
    expect(screen.queryByDisplayValue('forbidden')).toBeNull();
    expect(screen.queryByDisplayValue('unsupported')).toBeNull();
    expect(screen.getByDisplayValue('5433')).toBeTruthy();
    const host = screen.getByDisplayValue('server.local');
    const submit = screen.getByTestId(
      'entities/data/db-connection/modal-submit-button'
    );
    fireEvent.change(host, { target: { value: '' } });
    fireEvent.click(submit);
    expect(catalogState.createConnection).not.toHaveBeenCalled();
    fireEvent.change(host, { target: { value: 'edited.local' } });
    fireEvent.click(submit);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('created'));
    expect(catalogState.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Reader',
        kind: 'sql',
        type: 'postgres',
        properties: { host: 'edited.local', database: 'warehouse', port: 5433 },
      })
    );
    expect(
      JSON.stringify(catalogState.createConnection.mock.calls)
    ).not.toContain('forbidden');
  });

  it('does not request the catalog or create entries while disabled', () => {
    render(<SqlConnectionPicker value='a' onChange={vi.fn()} disabled />);
    expect(catalogState.fetchConnections).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox').hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Создать вручную').hasAttribute('disabled')).toBe(
      true
    );
  });
});

describe('SQL connections for editors with their own select', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('lists usable records without properties and refreshes on demand', () => {
    const { result } = renderHook(() => useSqlConnections());
    expect(result.current.items).toEqual([
      { id: 'a', name: 'Warehouse', type: 'postgres' },
    ]);
    expect(result.current.canCreate({ type: 'PostgreSQL' })).toBe(true);
    expect(result.current.canCreate({ type: 'Kafka' })).toBe(false);
    expect(catalogState.fetchConnections).toHaveBeenCalledTimes(1);
    result.current.refresh();
    expect(catalogState.fetchConnections).toHaveBeenCalledTimes(2);
  });

  it('waits until the list is needed', () => {
    renderHook(() => useSqlConnections(false));
    expect(catalogState.fetchConnections).not.toHaveBeenCalled();
  });

  it('opens the standard form with public fields and returns the new ID', async () => {
    const onCreated = vi.fn();
    const onClose = vi.fn();
    render(
      <SqlConnectionCreateDialog
        prefill={prefill}
        onCreated={onCreated}
        onClose={onClose}
      />
    );
    expect(await screen.findByDisplayValue('Reader')).toBeTruthy();
    expect(screen.queryByDisplayValue('forbidden')).toBeNull();
    fireEvent.click(
      screen.getByTestId('entities/data/db-connection/modal-submit-button')
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('created'));
    expect(onClose).toHaveBeenCalled();
  });

  it('ignores a prefill for an unsupported receiver type', () => {
    render(
      <SqlConnectionCreateDialog
        prefill={{ type: 'Kafka', name: 'Topic' }}
        onCreated={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByDisplayValue('Topic')).toBeNull();
  });
});
