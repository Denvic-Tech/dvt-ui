import { useState } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { NodeModalExtensionProps } from '@/app/providers/node-extensions/lib/types';

import type {
  MasterFormSummarySchema,
  MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';

import { ReadMasterFormModal } from '../ui/ReadMasterFormModal';

const { getForm, getRows, listForms, listVersions } = vi.hoisted(() => ({
  getForm: vi.fn(),
  getRows: vi.fn(),
  listForms: vi.fn(),
  listVersions: vi.fn(),
}));

vi.mock('@/entities/master-form', () => ({
  useListMasterFormsQuery: listForms,
  useGetMasterFormQuery: getForm,
  useGetMasterFormRowsQuery: getRows,
  useListMasterFormVersionsQuery: listVersions,
}));

const date = '2026-12-11T00:00:00Z';
const active: MasterFormVersionReadSchema = {
  id: 'v3',
  form_id: 'form-1',
  version_number: 3,
  version_tag: 'Зима-2026',
  status: 'ACTIVE',
  based_on_version_number: 2,
  schema_snapshot: {
    fields: [
      {
        field_id: 'sku-id',
        name: 'sku',
        kind: 'STRING',
        nullable: false,
        description: 'Артикул товара',
      },
    ],
    unique_key_field_ids: ['sku-id'],
  },
  schema_rev: 1,
  data_rev: 1,
  created_by_user_id: 'user',
  created_at: date,
  updated_at: date,
  published_at: date,
};
const locked: MasterFormVersionReadSchema = {
  ...active,
  id: 'v2',
  version_number: 2,
  version_tag: 'Архив',
  status: 'LOCKED',
  schema_snapshot: {
    fields: [{ field_id: 'old-id', name: 'legacy_id', kind: 'INT' }],
  },
};
const migrating: MasterFormVersionReadSchema = {
  ...active,
  id: 'v4',
  version_number: 4,
  version_tag: null,
  status: 'MIGRATING',
};
const form: MasterFormSummarySchema = {
  form: {
    id: 'form-1',
    name: 'Товары',
    description: null,
    organization_id: 'org',
    created_by_user_id: 'user',
    active_version_number: 3,
    latest_version_number: 4,
    populate_mode: 'MANUAL',
    storage_kind: 'INTERNAL_DB',
    storage_connection_id: null,
    created_at: date,
    updated_at: date,
  },
  active_version: active,
  migrating_version: migrating,
  row_count: 42,
  reader_project_count: 0,
};
const otherForm: MasterFormSummarySchema = {
  ...form,
  form: {
    ...form.form,
    id: 'form-2',
    name: 'Регионы',
    active_version_number: null,
  },
  active_version: null,
  migrating_version: null,
  row_count: 0,
};

type ModalProps = Parameters<typeof ReadMasterFormModal>[0];
const renderModal = (initialData: ModalProps['localInputData'] = {}) => {
  const setValidationCallback =
    vi.fn<NonNullable<ModalProps['setValidationCallback']>>();

  const Wrapper = () => {
    const [values, setValues] = useState(initialData);
    return (
      <>
        <ReadMasterFormModal
          projectID='project'
          id='node'
          data={{} as NodeModalExtensionProps['data']}
          nodeDefinition={
            {
              name: 'ReadMasterForm',
            } as NodeModalExtensionProps['nodeDefinition']
          }
          isOpen
          variables={[]}
          localInputData={values}
          setLocalInputData={setValues}
          setValidationCallback={setValidationCallback}
        />
        <output data-testid='node-values'>{JSON.stringify(values)}</output>
      </>
    );
  };

  render(<Wrapper />);
  return () => setValidationCallback.mock.lastCall?.[0]()();
};

describe('ReadMasterFormModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listForms.mockReturnValue({ currentData: [form, otherForm] });
    getForm.mockImplementation((id: string) => ({
      currentData: [form, otherForm].find(item => item.form.id === id),
    }));
    listVersions.mockImplementation((id: string) => ({
      currentData: id === 'form-1' ? [active, locked, migrating] : [],
    }));
    getRows.mockImplementation(({ versionNumber }) => ({
      currentData: {
        version: versionNumber === 2 ? locked : active,
        rows: [{ values_by_field_id: { 'sku-id': 'AB-42', 'old-id': 701 } }],
      },
    }));
  });

  it('requires a form and searches the catalog before selecting one', async () => {
    const validate = renderModal({ form_id: ' ' });
    expect(validate()).toBe(false);
    expect(screen.getByText('Выберите мастер-форму')).toBeInTheDocument();
    expect(getForm).toHaveBeenCalledWith('', { skip: true });
    expect(listVersions).toHaveBeenCalledWith('', { skip: true });
    expect(getRows).not.toHaveBeenCalled();
    expect(screen.queryByRole('table')).toBeNull();
    expect(
      screen.queryByRole('status', { name: 'Загрузка данных' })
    ).toBeNull();

    const input = screen.getByRole('combobox', { name: 'Мастер-форма' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Товар' } });
    await waitFor(() =>
      expect(listForms).toHaveBeenCalledWith({ search: 'Товар' })
    );
    const option = screen.getByRole('option', { name: /Товары/ });
    expect(option).toHaveTextContent('v3 · Зима-2026 · Строк: 42');
    expect(screen.queryByRole('option', { name: /Регионы/ })).toBeNull();
    fireEvent.click(option);

    expect(validate()).toBe(true);
    expect(getForm).toHaveBeenCalledWith('form-1', { skip: false });
    expect(listVersions).toHaveBeenCalledWith('form-1', { skip: false });
    expect(screen.getByTestId('node-values')).toHaveTextContent(
      '{"form_id":"form-1","version_number":null}'
    );
    expect(screen.getByRole('combobox', { name: /Версия/ })).toHaveTextContent(
      'Последняя активная версия (v3)'
    );

    const row = screen.getByRole('row', { name: /sku STRING/ });
    expect(within(row).getAllByText('Да')).toHaveLength(2);
    expect(within(row).getByText('Артикул товара')).toBeInTheDocument();
    expect(getRows).toHaveBeenCalledWith(
      { formId: 'form-1', versionNumber: 3, limit: 100 },
      { skip: false }
    );
    expect(screen.getByText('AB-42')).toBeInTheDocument();

    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    fireEvent.click(
      screen.getByRole('button', { name: 'Открыть мастер-форму ↗' })
    );
    expect(open).toHaveBeenCalledWith(
      '/master-forms/form-1',
      '_blank',
      'noopener,noreferrer'
    );
    open.mockRestore();
    const listLink = screen.getByRole('link', { name: 'Все мастер-формы ↗' });
    expect(listLink).toHaveAttribute('href', '/master-forms');
    expect(listLink).toHaveAttribute('target', '_blank');
  });

  it('previews a locked version, excludes migrating versions, and clears the pin when changing forms', () => {
    renderModal({ form_id: 'form-1' });

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Версия/ }));
    expect(screen.queryByRole('option', { name: /v4/ })).toBeNull();
    expect(
      screen.getByRole('option', { name: 'v3 — Зима-2026 (активна)' })
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('option', { name: 'v2 — Архив (заблокирована)' })
    );
    expect(screen.getByTestId('node-values')).toHaveTextContent(
      '"version_number":2'
    );
    expect(
      screen.getByRole('rowheader', { name: 'legacy_id' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'sku' })).toBeNull();
    expect(getRows).toHaveBeenLastCalledWith(
      { formId: 'form-1', versionNumber: 2, limit: 100 },
      { skip: false }
    );
    expect(screen.getByText('701')).toBeInTheDocument();
    expect(screen.queryByText('AB-42')).toBeNull();

    const input = screen.getByRole('combobox', { name: 'Мастер-форма' });
    fireEvent.change(input, { target: { value: 'Регион' } });
    fireEvent.click(screen.getByRole('option', { name: /Регионы/ }));
    expect(screen.getByTestId('node-values')).toHaveTextContent(
      '{"form_id":"form-2","version_number":null}'
    );
    expect(
      screen.queryByRole('table', { name: 'Схема выходных данных' })
    ).toBeNull();
    expect(screen.queryByText('701')).toBeNull();
  });

  it('shows a skeleton until a saved version is resolved', () => {
    listVersions.mockReturnValue({ isFetching: true });
    renderModal({ form_id: 'form-1', version_number: 2 });
    expect(
      screen.getByRole('status', { name: 'Загрузка данных' })
    ).toBeInTheDocument();
    expect(getRows).not.toHaveBeenCalled();
  });

  it('keeps schema visible while loading rows and ignores a previous snapshot', () => {
    getRows.mockReturnValue({
      isFetching: true,
      data: {
        version: active,
        rows: [{ values_by_field_id: { 'sku-id': 'AB-42' } }],
      },
    });
    renderModal({ form_id: 'form-1', version_number: 2 });
    expect(
      screen.getByRole('rowheader', { name: 'legacy_id' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Загрузка данных' })
    ).toBeInTheDocument();
    expect(screen.queryByText('AB-42')).toBeNull();
  });

  it('caps the preview of a saved version at 100 rows', () => {
    getRows.mockReturnValue({
      currentData: {
        version: locked,
        rows: Array.from({ length: 101 }, (_, index) => ({
          values_by_field_id: { 'old-id': index + 1000 },
        })),
      },
    });
    renderModal({ form_id: 'form-1', version_number: 2 });
    const table = screen.getByRole('table', {
      name: 'Предпросмотр данных таблицы',
    });
    expect(within(table).getAllByRole('row')).toHaveLength(101);
    expect(within(table).getByText('1099')).toBeInTheDocument();
    expect(within(table).queryByText('1100')).toBeNull();
  });

  it('allows retrying a failed preview without losing the settings', () => {
    const refetch = vi.fn();
    getRows.mockReturnValue({ isError: true, refetch });
    renderModal({ form_id: 'form-1', version_number: 2 });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Не удалось загрузить строки'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(refetch).toHaveBeenCalledOnce();
    expect(screen.getByTestId('node-values')).toHaveTextContent(
      '"version_number":2'
    );
  });

  it('shows the schema and an empty state for a version with no rows', () => {
    getRows.mockReturnValue({ currentData: { version: active, rows: [] } });
    renderModal({ form_id: 'form-1' });
    expect(screen.getByRole('rowheader', { name: 'sku' })).toBeInTheDocument();
    expect(screen.getByText('В этой версии нет строк.')).toBeInTheDocument();
  });

  it('warns about a saved form that the gateway cannot find', () => {
    getForm.mockReturnValue({ isError: true, error: { status: 404 } });
    renderModal({ form_id: 'deleted' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Сохранённая мастер-форма не найдена'
    );
  });

  it('warns about a pin with no published version and leaves the saved input intact', () => {
    renderModal({ form_id: 'form-1', version_number: 4 });
    expect(getRows).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Опубликованная версия v4 не найдена'
    );
    expect(
      screen.queryByRole('table', { name: 'Схема выходных данных' })
    ).toBeNull();
    expect(screen.getByTestId('node-values')).toHaveTextContent(
      '"version_number":4'
    );
  });
});
