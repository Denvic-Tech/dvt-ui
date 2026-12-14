import { configureStore } from '@reduxjs/toolkit';
import { expect, it, vi } from 'vitest';

import { masterFormsApi } from './masterFormsApi';

const { getRows } = vi.hoisted(() => ({ getRows: vi.fn() }));

vi.mock('@/shared/gatewayClient', () => ({
  client: {
    masterForms: {
      formId: (id: string) => ({
        rows: { get: (params: unknown) => getRows(id, params) },
      }),
    },
  },
}));

it('keeps limited previews separate from the full form and other versions', async () => {
  const store = configureStore({
    reducer: { [masterFormsApi.reducerPath]: masterFormsApi.reducer },
    middleware: defaults => defaults().concat(masterFormsApi.middleware),
  });
  const rows = masterFormsApi.endpoints.getMasterFormRows;
  const full = { formId: 'products', versionNumber: 2 };
  const preview = { ...full, limit: 100 };
  const previous = { ...preview, versionNumber: 1 };
  getRows
    .mockResolvedValueOnce({ data: { rows: ['preview'] } })
    .mockResolvedValueOnce({ data: { rows: ['full'] } })
    .mockResolvedValueOnce({ data: { rows: ['previous'] } });
  await store.dispatch(rows.initiate(preview)).unwrap();
  await store.dispatch(rows.initiate(full)).unwrap();
  await store.dispatch(rows.initiate(previous)).unwrap();

  expect(getRows.mock.calls).toEqual([
    [
      'products',
      { query: { version_number: 2, include_migrating: false, limit: 100 } },
    ],
    ['products', { query: { version_number: 2, include_migrating: false } }],
    [
      'products',
      { query: { version_number: 1, include_migrating: false, limit: 100 } },
    ],
  ]);
  const state = store.getState();
  expect(rows.select(preview)(state).data?.rows).toEqual(['preview']);
  expect(rows.select(full)(state).data?.rows).toEqual(['full']);
  expect(rows.select(previous)(state).data?.rows).toEqual(['previous']);
  store.dispatch(masterFormsApi.util.resetApiState());
});
