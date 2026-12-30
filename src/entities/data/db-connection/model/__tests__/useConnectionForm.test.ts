import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { invalidateDbCatalog } from '../../api/dbCatalogApi';
import { normalizeConnection } from '../adapters';
import { useConnectionForm } from '../hooks/useConnectionForm';

const { dispatch, refreshCatalog, showNotification, updateConnection } =
  vi.hoisted(() => ({
    dispatch: vi.fn(),
    refreshCatalog: vi.fn(),
    showNotification: vi.fn(),
    updateConnection: vi.fn(),
  }));

vi.mock('@/app/notifications', () => ({
  useAlert: () => ({ showNotification }),
}));
vi.mock('@/app/providers/store', () => ({ useAppDispatch: () => dispatch }));
vi.mock('@/entities/user', () => ({
  normalizeRole: () => 'user',
  useCurrentUser: () => ({ user: { role: 'user' } }),
}));
vi.mock('../../api/dbConnectionsApi', () => ({
  dbConnectionsApi: { refreshCatalog },
}));
vi.mock('../hooks/useConnections', () => ({
  useConnections: () => ({ updateConnection, catalog: null }),
}));

async function submitEdit(kind: string, type: string) {
  const editingConnection = normalizeConnection({
    id: 'c1',
    name: 'ERP',
    kind,
    type,
  });
  updateConnection.mockReturnValue({ unwrap: async () => editingConnection });
  const { result } = renderHook(() =>
    useConnectionForm({ isOpen: true, editingConnection })
  );

  await act(async () => {
    expect(await result.current.handleSubmit()).toBe('c1');
  });
  expect(updateConnection).toHaveBeenCalledWith('c1', expect.any(Object));
}

describe('useConnectionForm catalog refresh after editing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('saves 1C Web without requesting or invalidating the SQL catalog', async () => {
    await submitEdit('one_c', 'one_c_web');

    expect(refreshCatalog).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalledWith(invalidateDbCatalog('c1'));
    expect(showNotification).not.toHaveBeenCalled();
  });

  it('refreshes and invalidates the SQL catalog after saving', async () => {
    refreshCatalog.mockResolvedValueOnce('v2');
    await submitEdit('sql', 'postgres');

    expect(refreshCatalog).toHaveBeenCalledWith('c1');
    expect(dispatch).toHaveBeenCalledWith(invalidateDbCatalog('c1'));
    expect(showNotification).not.toHaveBeenCalled();
  });

  it('keeps the saved SQL edit and warns if the catalog refresh fails', async () => {
    refreshCatalog.mockRejectedValueOnce(new Error('Refresh failed'));
    await submitEdit('sql', 'postgres');

    expect(dispatch).toHaveBeenCalledWith(invalidateDbCatalog('c1'));
    expect(showNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        title: 'Подключение сохранено',
      })
    );
  });
});
