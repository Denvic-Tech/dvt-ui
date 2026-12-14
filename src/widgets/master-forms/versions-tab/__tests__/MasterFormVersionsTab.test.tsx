import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  MasterFormDetailsSchema,
  MasterFormVersionReadSchema,
  SchemaSaveOutcomeResponse,
} from '@/shared/gatewayClient';

import { MasterFormVersionsTab } from '..';

const { listVersions, updateTag, restoreVersion, unwrapTag, unwrapRestore } =
  vi.hoisted(() => ({
    listVersions: vi.fn(),
    updateTag: vi.fn(),
    restoreVersion: vi.fn(),
    unwrapTag: vi.fn(),
    unwrapRestore: vi.fn(),
  }));
vi.mock('@/entities/master-form', async () => ({
  ...(await import('@/entities/master-form/model/schemaDiff')),
  useListMasterFormVersionsQuery: listVersions,
  useUpdateMasterFormVersionTagMutation: () => [
    updateTag,
    { isLoading: false },
  ],
  useRestoreMasterFormVersionMutation: () => [
    restoreVersion,
    { isLoading: false },
  ],
}));

const TIMESTAMP = '2026-11-01T12:00:00Z';
const v1: MasterFormVersionReadSchema = {
  id: 'version-1',
  form_id: 'orders',
  version_number: 1,
  version_tag: 'Осень-2026',
  status: 'LOCKED',
  based_on_version_number: null,
  schema_snapshot: {
    fields: [
      { field_id: 'number', name: 'Заказ', kind: 'STRING' },
      { field_id: 'store', name: 'Магазин', kind: 'STRING' },
    ],
    unique_key_field_ids: ['number', 'store'],
  },
  schema_rev: 1,
  data_rev: 2,
  created_by_user_id: 'user',
  created_at: TIMESTAMP,
  updated_at: TIMESTAMP,
  published_at: TIMESTAMP,
};
const v2: MasterFormVersionReadSchema = {
  ...v1,
  id: 'version-2',
  version_number: 2,
  version_tag: null,
  status: 'ACTIVE',
  based_on_version_number: 1,
  schema_snapshot: {
    fields: [
      ...v1.schema_snapshot.fields,
      { field_id: 'amount', name: 'Сумма', kind: 'INT' },
    ],
    unique_key_field_ids: ['number', 'store'],
  },
};
const details: MasterFormDetailsSchema = {
  form: {
    id: 'orders',
    organization_id: 'org',
    created_by_user_id: 'user',
    name: 'Заказы',
    description: null,
    active_version_number: 2,
    latest_version_number: 2,
    populate_mode: 'MANUAL',
    storage_kind: 'INTERNAL_DB',
    storage_connection_id: null,
    created_at: TIMESTAMP,
    updated_at: TIMESTAMP,
  },
  active_version: v2,
  migrating_version: null,
  row_count: 5,
  reader_project_count: 0,
};

const restoreName = 'Восстановить структуру как v3';

function card(name: string) {
  return within(screen.getByRole('article', { name }));
}

function mockRestored(status: 'ACTIVE' | 'MIGRATING') {
  unwrapRestore.mockResolvedValue({
    change_kind: 'new_version',
    version: { ...v1, id: 'version-3', version_number: 3, status },
    active_version_number: status === 'ACTIVE' ? 3 : 2,
    invalid_row_count: status === 'ACTIVE' ? 0 : 2,
    valid_row_count: status === 'ACTIVE' ? 5 : 3,
    issues: [],
  } satisfies SchemaSaveOutcomeResponse);
}

beforeEach(() => {
  listVersions.mockReturnValue({
    currentData: [v1, v2],
    isFetching: false,
    isError: false,
  });
  updateTag.mockReturnValue({ unwrap: unwrapTag });
  restoreVersion.mockReturnValue({ unwrap: unwrapRestore });
});

describe('MasterFormVersionsTab', () => {
  it('разрешает просмотр истории при блокировке и запрещает смену версии при несохранённых правках', () => {
    const openData = vi.fn();
    const props = { details, readOnly: true, onOpenVersionInDataTab: openData };
    const { rerender } = render(<MasterFormVersionsTab {...props} />);
    expect(card('v1').getByText(/Осень-2026/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /тег|Восстановить/ })
    ).toBeNull();
    fireEvent.click(card('v1').getByRole('button', { name: 'Открыть данные' }));
    expect(openData).toHaveBeenCalledWith(1);
    rerender(<MasterFormVersionsTab {...props} disableOpen />);
    expect(
      card('v1').getByRole('button', { name: 'Открыть данные' })
    ).toBeDisabled();
  });

  it('показывает версии по убыванию, составной ключ и изменения структуры', () => {
    const openData = vi.fn();
    render(
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={openData}
      />
    );
    expect(listVersions).toHaveBeenCalledWith('orders');
    expect(screen.getAllByRole('article')).toEqual([
      screen.getByRole('article', { name: 'v2' }),
      screen.getByRole('article', { name: 'v1' }),
    ]);
    expect(card('v2').getByText('Активна')).toBeInTheDocument();
    expect(card('v1').getByText('Заблокирована')).toBeInTheDocument();
    expect(card('v2').getByText('на основе v1')).toBeInTheDocument();
    expect(card('v2').getByText(/Добавлены поля.*Сумма/)).toBeInTheDocument();
    expect(
      card('v1').getByText(/Уникальный ключ.*Заказ, Магазин/)
    ).toBeInTheDocument();
    expect(card('v1').getByText('Полей — 2')).toBeInTheDocument();
    fireEvent.click(card('v1').getByRole('button', { name: 'Открыть данные' }));
    expect(openData).toHaveBeenCalledWith(1);
  });

  it('переименовывает и очищает тег, используя ответ сервера', async () => {
    unwrapTag
      .mockResolvedValueOnce({ ...v1, version_tag: 'Зима-2026' })
      .mockResolvedValueOnce({ ...v1, version_tag: null });
    render(
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={vi.fn()}
      />
    );
    const locked = card('v1');

    fireEvent.click(locked.getByRole('button', { name: 'Изменить тег' }));
    expect(locked.getByLabelText('Тег версии')).toHaveValue('Осень-2026');
    fireEvent.change(locked.getByLabelText('Тег версии'), {
      target: { value: ' Зима-2026 ' },
    });
    fireEvent.click(locked.getByRole('button', { name: 'Сохранить тег' }));
    expect(await locked.findByText('Зима-2026')).toBeInTheDocument();
    expect(updateTag).toHaveBeenNthCalledWith(1, {
      formId: 'orders',
      versionNumber: 1,
      versionTag: 'Зима-2026',
    });

    fireEvent.click(locked.getByRole('button', { name: 'Изменить тег' }));
    fireEvent.change(locked.getByLabelText('Тег версии'), {
      target: { value: '' },
    });
    fireEvent.click(locked.getByRole('button', { name: 'Сохранить тег' }));
    expect(
      await locked.findByRole('button', { name: 'Добавить тег' })
    ).toBeInTheDocument();
    expect(updateTag).toHaveBeenNthCalledWith(2, {
      formId: 'orders',
      versionNumber: 1,
      versionTag: null,
    });
  });

  it('показывает конфликт тега в редакторе и оставляет ввод для исправления', async () => {
    unwrapTag.mockRejectedValue({
      status: 409,
      name: 'MASTER_FORM_DUPLICATE_TAG',
    });
    render(
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={vi.fn()}
      />
    );
    const active = card('v2');
    fireEvent.click(active.getByRole('button', { name: 'Добавить тег' }));
    fireEvent.change(active.getByLabelText('Тег версии'), {
      target: { value: 'Осень-2026' },
    });
    fireEvent.click(active.getByRole('button', { name: 'Сохранить тег' }));

    expect(await active.findByRole('alert')).toHaveTextContent(
      'Этот тег уже используется в другой версии.'
    );
    expect(active.getByLabelText('Тег версии')).toHaveValue('Осень-2026');
  });

  it('восстанавливает снимок строк из диалога и открывает опубликованную версию', async () => {
    mockRestored('ACTIVE');
    const openData = vi.fn();
    render(
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={openData}
      />
    );

    fireEvent.click(card('v1').getByRole('button', { name: restoreName }));
    const dialog = within(screen.getByRole('dialog', { name: restoreName }));
    expect(
      dialog.getByRole('radio', { name: /Сохранить текущие строки/ })
    ).toBeChecked();
    fireEvent.click(
      dialog.getByRole('radio', {
        name: /Восстановить структуру вместе со снимком строк/,
      })
    );
    fireEvent.change(dialog.getByLabelText('Тег новой версии'), {
      target: { value: ' Восстановленная ' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Восстановить' }));

    await waitFor(() => expect(openData).toHaveBeenCalledWith(3));
    expect(restoreVersion).toHaveBeenCalledWith({
      formId: 'orders',
      versionNumber: 1,
      body: { mode: 'restore_version_rows', version_tag: 'Восстановленная' },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('сохраняет текущие строки и открывает миграцию при несовместимости', async () => {
    mockRestored('MIGRATING');
    const openData = vi.fn();
    render(
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={openData}
      />
    );

    fireEvent.click(card('v1').getByRole('button', { name: restoreName }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Восстановить',
      })
    );

    await waitFor(() => expect(openData).toHaveBeenCalledWith('migrating'));
    expect(restoreVersion).toHaveBeenCalledWith({
      formId: 'orders',
      versionNumber: 1,
      body: { mode: 'keep_current_rows', version_tag: null },
    });
  });

  it('скрывает восстановление при миграции и открывает строки черновика', () => {
    const openData = vi.fn();
    const migrating = {
      ...v2,
      id: 'version-3',
      version_number: 3,
      status: 'MIGRATING',
      published_at: null,
    } as const;
    listVersions.mockReturnValue({
      currentData: [v1, v2, migrating],
      isFetching: false,
      isError: false,
    });
    render(
      <MasterFormVersionsTab
        details={{ ...details, migrating_version: migrating }}
        onOpenVersionInDataTab={openData}
      />
    );

    expect(
      screen.queryByRole('button', { name: /Восстановить структуру/ })
    ).not.toBeInTheDocument();
    expect(card('v3').getByText('Миграция')).toBeInTheDocument();
    fireEvent.click(card('v3').getByRole('button', { name: 'Открыть данные' }));
    expect(openData).toHaveBeenCalledWith('migrating');
  });
});
