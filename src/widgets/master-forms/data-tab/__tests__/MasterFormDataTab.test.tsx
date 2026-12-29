import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { VirtuosoMockContext } from 'react-virtuoso';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { privateDraft } from '@/entities/master-form';

import type {
  ExcelPreviewResponse,
  FormRowsSnapshotResponse,
  MasterFormDetailsSchema,
  MasterFormVersionReadSchema,
  RowValidationIssueSchema,
} from '@/shared/gatewayClient';

import { MasterFormDataTab } from '..';

const {
  getRows,
  getVersions,
  patchRows,
  publishDraft,
  discardDraft,
  previewExcel,
  commitExcel,
  downloadExcel,
  refetch,
} = vi.hoisted(() => ({
  getRows: vi.fn(),
  getVersions: vi.fn(),
  patchRows: vi.fn(),
  publishDraft: vi.fn(),
  discardDraft: vi.fn(),
  previewExcel: vi.fn(),
  commitExcel: vi.fn(),
  downloadExcel: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@/entities/master-form', async importOriginal => ({
  ...(await importOriginal<typeof import('@/entities/master-form')>()),
  privateDraft: {
    get: vi.fn(async () => null),
    save: vi.fn(async () => undefined),
    discard: vi.fn(async () => undefined),
  },
  downloadMasterFormExcel: downloadExcel,
  useGetMasterFormRowsQuery: getRows,
  useListMasterFormVersionsQuery: getVersions,
  usePatchMasterFormRowsMutation: () => [patchRows, { isLoading: false }],
  usePublishMasterFormDraftMutation: () => [publishDraft, { isLoading: false }],
  useDiscardMasterFormDraftMutation: () => [discardDraft, { isLoading: false }],
  usePreviewMasterFormExcelMutation: () => [previewExcel, { isLoading: false }],
  useCommitMasterFormExcelMutation: () => [commitExcel, { isLoading: false }],
}));

const form: MasterFormDetailsSchema['form'] = {
  id: 'form-id',
  name: 'Товары',
  description: null,
  organization_id: 'org-id',
  created_by_user_id: 'user-id',
  active_version_number: 2,
  latest_version_number: 2,
  populate_mode: 'MANUAL',
  storage_kind: 'INTERNAL_DB',
  storage_connection_id: null,
  created_at: '2026-12-11',
  updated_at: '2026-12-11',
};

const active: MasterFormVersionReadSchema = {
  id: 'version-id-2',
  form_id: form.id,
  version_number: 2,
  version_tag: 'Продажи',
  status: 'ACTIVE',
  based_on_version_number: 1,
  schema_snapshot: {
    fields: [
      { field_id: 'name', name: 'Товар', kind: 'STRING', nullable: false },
      {
        field_id: 'quantity',
        name: 'Количество',
        kind: 'INT',
        nullable: false,
      },
    ],
    unique_key_field_ids: ['name'],
  },
  schema_rev: 1,
  data_rev: 7,
  created_at: form.created_at,
  updated_at: form.updated_at,
  created_by_user_id: form.created_by_user_id,
  published_at: form.updated_at,
};

const snapshot: FormRowsSnapshotResponse = {
  form,
  version: active,
  rows: [
    {
      row_id: 'row-1',
      sort_key: 1024,
      row_rev: 3,
      values_by_field_id: { name: 'Чай', quantity: 12 },
      updated_by_user_id: null,
      updated_at: form.updated_at,
    },
  ],
  issues: [],
};

const details: MasterFormDetailsSchema = {
  form,
  active_version: active,
  migrating_version: null,
  row_count: 1,
  reader_project_count: 0,
};

const draft: MasterFormVersionReadSchema = {
  ...active,
  id: 'version-id-3',
  status: 'MIGRATING',
  version_number: 3,
  version_tag: null,
  based_on_version_number: 2,
  published_at: null,
};

const issue: RowValidationIssueSchema = {
  row_id: null,
  row_index: 0,
  field_id: 'quantity',
  field_name: 'Количество',
  raw_value: '12abc',
  code: 'INVALID_TYPE',
  message: 'Ожидается целое число',
};

const preview: ExcelPreviewResponse = {
  selected_sheet: 'Данные',
  sheet_names: ['Данные', 'Архив'],
  headers: ['Товар', 'Количество'],
  column_mapping: { Товар: 'name', Количество: 'quantity' },
  missing_field_ids: [],
  unmapped_headers: [],
  expected_data_rev: 7,
  import_mode: 'replace',
  rows: [
    {
      row_index: 0,
      matched_row_id: null,
      raw_values_by_field_id: { name: 'Кофе', quantity: '12abc' },
      canonical_values_by_field_id: { name: 'Кофе', quantity: 12 },
    },
    {
      row_index: 1,
      matched_row_id: null,
      raw_values_by_field_id: { name: 'Молоко', quantity: '4' },
      canonical_values_by_field_id: { name: 'Молоко', quantity: 4 },
    },
  ],
  issues: [issue],
};

const cell = (name: string, row = 1) =>
  screen.getByRole('textbox', { name: `${name}, строка ${row}` });

const gridCell = (name: string, row = 1) =>
  screen.getByRole('gridcell', { name: name + ', строка ' + row });
function editCell(name: string, value: string, row = 1) {
  fireEvent.doubleClick(gridCell(name, row));
  const input = cell(name, row);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

const button = (name: string) => screen.getByRole('button', { name });

function renderTab(
  props: Partial<React.ComponentProps<typeof MasterFormDataTab>> = {}
) {
  return render(
    <MasterFormDataTab
      details={details}
      selectedVersionNumber={null}
      onSelectVersionNumber={vi.fn()}
      {...props}
    />
  );
}

function mockRows(currentData: FormRowsSnapshotResponse) {
  getRows.mockReturnValue({ currentData, refetch });
}

function displayPreview(result: ExcelPreviewResponse) {
  previewExcel.mockReturnValue({
    unwrap: async () => result,
    abort: vi.fn(),
  });
}

async function upload() {
  const file = new File(['fixture'], 'products.xlsx');
  fireEvent.change(screen.getByLabelText('Файл Excel'), {
    target: { files: [file] },
  });
  await waitFor(() => expect(button('Проверить строки')).toBeEnabled());
  return file;
}

describe('MasterFormDataTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRows(snapshot);
    getVersions.mockReturnValue({ currentData: [active] });
  });

  it('keeps raw inline text and saves only the edited row with revision guards', async () => {
    patchRows.mockReturnValue({
      unwrap: async () => ({
        ...snapshot,
        version: { ...active, data_rev: 8 },
        rows: [
          {
            ...snapshot.rows[0],
            row_rev: 4,
            values_by_field_id: { name: 'Чай', quantity: 21 },
          },
        ],
      }),
    });
    renderTab();

    editCell('Количество', '21abc');
    expect(gridCell('Количество')).toHaveTextContent('21abc');
    expect(gridCell('Количество')).toHaveAttribute('aria-invalid', 'true');
    expect(button('Сохранить изменения (1)')).toBeDisabled();

    editCell('Количество', '21');
    fireEvent.click(button('Сохранить изменения (1)'));
    expect(patchRows).toHaveBeenCalledWith({
      formId: form.id,
      body: {
        expected_data_rev: 7,
        target_version_number: 2,
        upserts: [
          {
            row_id: 'row-1',
            expected_row_rev: 3,
            values_by_field_id: { quantity: 21 },
          },
        ],
        deletes: [],
        reorders: [],
      },
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Отменить правки' })
      ).toBeNull()
    );
    expect(gridCell('Количество')).toHaveTextContent('21');
  });

  it('pastes a rectangular Excel range at the focused cell and appends draft rows', () => {
    renderTab();
    const first = screen.getByRole('grid');
    fireEvent.focus(first);
    fireEvent.paste(first, {
      clipboardData: { getData: () => 'Кофе\t41\r\nМолоко\t8\r\n' },
    });

    expect(gridCell('Товар')).toHaveTextContent('Кофе');
    expect(gridCell('Количество')).toHaveTextContent('41');
    expect(gridCell('Товар', 2)).toHaveTextContent('Молоко');
    expect(gridCell('Количество', 2)).toHaveTextContent('8');
    expect(button('Сохранить изменения (2)')).toBeEnabled();
  });

  it('pauses the active version and gates migration publication on saved fixes', async () => {
    const withDraft = { ...details, migrating_version: draft };
    const selectVersion = vi.fn();
    const rendered = renderTab({
      details: withDraft,
      onSelectVersionNumber: selectVersion,
    });

    expect(
      screen.getByText(/Редактирование строк активной версии приостановлено/)
    ).toBeVisible();
    expect(screen.queryByRole('textbox', { name: /Количество/ })).toBeNull();
    fireEvent.click(button('Перейти к черновику v3'));
    expect(selectVersion).toHaveBeenCalledWith('migrating');

    const migratingSnapshot = {
      ...snapshot,
      version: draft,
      rows: [
        {
          ...snapshot.rows[0],
          values_by_field_id: { name: 'Чай', quantity: '12abc' },
        },
      ],
      issues: [{ ...issue, row_id: 'row-1' }],
    };
    mockRows(migratingSnapshot);
    rendered.rerender(
      <MasterFormDataTab
        details={withDraft}
        selectedVersionNumber='migrating'
        onSelectVersionNumber={selectVersion}
      />
    );

    expect(getRows).toHaveBeenLastCalledWith({
      formId: form.id,
      versionNumber: 3,
      includeMigrating: true,
    });
    expect(screen.getByText('Осталось ошибок валидации: 1')).toBeVisible();
    expect(button('Опубликовать v3')).toBeDisabled();
    editCell('Количество', '12');
    expect(screen.getByText('Осталось ошибок валидации: 0')).toBeVisible();
    expect(button('Опубликовать v3')).toBeDisabled();

    patchRows.mockReturnValue({
      unwrap: async () => ({
        ...migratingSnapshot,
        version: { ...draft, data_rev: 8 },
        rows: snapshot.rows,
        issues: [],
      }),
    });
    fireEvent.click(button('Сохранить изменения (1)'));
    await waitFor(() => expect(button('Опубликовать v3')).toBeEnabled());

    publishDraft.mockReturnValue({ unwrap: async () => draft });
    fireEvent.click(button('Опубликовать v3'));
    await waitFor(() => expect(selectVersion).toHaveBeenLastCalledWith(null));
    expect(publishDraft).toHaveBeenCalledWith({ formId: form.id });
  });

  it('offers historical versions in order and shows locked rows as read-only', async () => {
    const locked = {
      ...active,
      id: 'version-id-1',
      status: 'LOCKED' as const,
      version_number: 1,
      version_tag: null,
    };
    getVersions.mockReturnValue({ currentData: [locked, active] });
    const selectVersion = vi.fn();
    const { rerender } = renderTab({ onSelectVersionNumber: selectVersion });

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Версия' }));
    expect(
      await screen.findByRole('option', { name: 'v2 · Продажи [Активна]' })
    ).toBeVisible();
    fireEvent.click(screen.getByRole('option', { name: 'v1 [Только чтение]' }));
    expect(selectVersion).toHaveBeenCalledWith(1);

    mockRows({ ...snapshot, version: locked });
    rerender(
      <MasterFormDataTab
        details={details}
        selectedVersionNumber={1}
        onSelectVersionNumber={selectVersion}
      />
    );
    expect(screen.getByText(/Версия v1 заблокирована/)).toBeVisible();
    expect(screen.queryByText(/Пайплайны/)).toBeNull();
    expect(gridCell('Товар')).toHaveTextContent('Чай');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Импорт .xlsx' })).toBeNull();
    expect(button('Экспорт .xlsx')).toBeEnabled();
    rerender(
      <MasterFormDataTab
        showProjects
        details={details}
        selectedVersionNumber={1}
        onSelectVersionNumber={selectVersion}
      />
    );
    expect(screen.getByText(/Пайплайны, закреплённые за v1/)).toBeVisible();
  });

  it('keeps the original row number when filtering a virtualized table', async () => {
    mockRows({
      ...snapshot,
      rows: Array.from({ length: 180 }, (_, index) => ({
        ...snapshot.rows[0],
        row_id: `row-${index + 1}`,
        sort_key: (index + 1) * 1024,
        values_by_field_id: {
          name: `Товар ${index + 1}`,
          quantity: index === 179 ? 'ошибка' : 1,
        },
      })),
    });
    render(
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 360, itemHeight: 44 }}
      >
        <MasterFormDataTab
          details={details}
          selectedVersionNumber={null}
          onSelectVersionNumber={vi.fn()}
        />
      </VirtuosoMockContext.Provider>
    );
    expect(
      await screen.findByRole('gridcell', { name: 'Товар, строка 1' })
    ).toHaveTextContent('Товар 1');
    expect(
      screen.queryByRole('gridcell', { name: 'Товар, строка 180' })
    ).toBeNull();
    fireEvent.click(button('Только строки с ошибками (1)'));
    expect(
      await screen.findByRole('gridcell', { name: 'Количество, строка 180' })
    ).toHaveTextContent('ошибка');
  });

  it('retains local edits through a conflict and refreshes only after confirmation', async () => {
    patchRows.mockReturnValue({
      unwrap: async () => {
        throw {
          status: 409,
          code: 'MASTER_FORM_CONCURRENCY_CONFLICT',
          meta: { raw: { conflicting_row_ids: ['row-1'] } },
        };
      },
    });
    refetch.mockReturnValue({ unwrap: async () => snapshot });
    renderTab();
    editCell('Товар', 'Новый чай');
    fireEvent.click(button('Сохранить изменения (1)'));

    expect(await screen.findByText(/Конфликтующие строки: №1/)).toBeVisible();
    expect(gridCell('Товар')).toHaveTextContent('Новый чай');
    fireEvent.click(button('Обновить данные с сервера'));
    const dialog = screen.getByRole('dialog');
    expect(refetch).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Обновить данные с сервера' })
    );

    await waitFor(() => expect(gridCell('Товар')).toHaveTextContent('Чай'));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('keeps invalid Excel text and lets the operator correct staged rows before committing', async () => {
    displayPreview(preview);
    commitExcel.mockReturnValue({ unwrap: async () => snapshot });
    renderTab();
    fireEvent.click(button('Импорт .xlsx'));
    const file = await upload();
    expect(previewExcel).toHaveBeenCalledWith(
      expect.objectContaining({
        file,
        formId: form.id,
        importMode: 'replace',
        headerRow: 0,
        targetVersionNumber: 2,
      })
    );
    fireEvent.click(button('Проверить строки'));

    expect(cell('Количество')).toHaveValue('12abc');
    expect(cell('Количество', 2)).toHaveValue('4');
    expect(button('Сохранить 2 строки')).toBeDisabled();
    fireEvent.click(button('Только строки с ошибками (1)'));
    expect(
      screen.queryByRole('textbox', { name: 'Количество, строка 2' })
    ).toBeNull();

    fireEvent.change(cell('Количество'), { target: { value: '13' } });
    expect(button('Сохранить 2 строки')).toBeEnabled();
    fireEvent.click(button('Сохранить 2 строки'));
    expect(commitExcel).toHaveBeenCalledWith({
      formId: form.id,
      body: {
        expected_data_rev: 7,
        import_mode: 'replace',
        target_version_number: 2,
        rows: [
          { name: 'Кофе', quantity: 13 },
          { name: 'Молоко', quantity: 4 },
        ],
      },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('re-previews header, sheet and mapping changes with the same workbook', async () => {
    displayPreview(preview);
    renderTab();
    fireEvent.click(button('Импорт .xlsx'));
    const file = await upload();

    fireEvent.change(screen.getByLabelText('Строка заголовков'), {
      target: { value: '2' },
    });
    await waitFor(() => expect(button('Проверить строки')).toBeEnabled());
    expect(previewExcel).toHaveBeenLastCalledWith(
      expect.objectContaining({ file, headerRow: 1, columnMapping: null })
    );

    displayPreview({ ...preview, selected_sheet: 'Архив' });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Лист Excel' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Архив' }));
    await waitFor(() => expect(button('Проверить строки')).toBeEnabled());
    expect(previewExcel).toHaveBeenLastCalledWith(
      expect.objectContaining({ file, sheetName: 'Архив', headerRow: 1 })
    );

    displayPreview({
      ...preview,
      selected_sheet: 'Архив',
      column_mapping: { Товар: 'quantity', Количество: 'name' },
    });
    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Столбец Excel для Товар' })
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Количество' }));
    await waitFor(() => expect(button('Проверить строки')).toBeEnabled());
    expect(previewExcel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        file,
        columnMapping: { Товар: 'quantity', Количество: 'name' },
      })
    );
  });

  it('attaches a server-side append collision to the staged row and retries without uploading', async () => {
    displayPreview({
      ...preview,
      import_mode: 'append',
      issues: [],
      rows: [
        {
          ...preview.rows[0],
          canonical_values_by_field_id: { name: 'Чай', quantity: 12 },
        },
      ],
    });
    renderTab();
    fireEvent.click(button('Импорт .xlsx'));
    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Режим импорта' })
    );
    fireEvent.click(
      await screen.findByRole('option', { name: 'Добавить строки в конец' })
    );
    await upload();
    fireEvent.click(button('Проверить строки'));

    const duplicate = {
      field_id: 'name',
      code: 'DUPLICATE_UNIQUE_KEY',
      message: 'Повторяющийся ключ',
    };
    commitExcel
      .mockReturnValueOnce({
        unwrap: async () => {
          throw {
            status: 422,
            meta: {
              raw: {
                issues: [
                  { ...duplicate, row_index: 0, row_id: 'row-1' },
                  { ...duplicate, row_index: 1, row_id: null },
                ],
              },
            },
          };
        },
      })
      .mockReturnValueOnce({ unwrap: async () => snapshot });

    fireEvent.click(button('Сохранить 1 строку'));
    await waitFor(() => expect(button('Сохранить 1 строку')).toBeDisabled());
    expect(cell('Товар')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(cell('Товар'), { target: { value: 'Новый товар' } });
    fireEvent.click(button('Сохранить 1 строку'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(commitExcel).toHaveBeenCalledTimes(2);
    expect(previewExcel).toHaveBeenCalledOnce();
  });

  it('downloads both data and template workbooks and surfaces export errors', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:master-form');
    const revokeObjectURL = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    downloadExcel
      .mockResolvedValueOnce({
        blob: new Blob(['rows']),
        fileName: 'Товары-v2.xlsx',
      })
      .mockResolvedValueOnce({
        blob: new Blob(['template']),
        fileName: 'Товары-v2-template.xlsx',
      })
      .mockRejectedValueOnce({ message: 'Сервер экспорта недоступен' });

    renderTab();

    fireEvent.click(button('Экспорт .xlsx'));
    await waitFor(() =>
      expect(downloadExcel).toHaveBeenCalledWith({
        formId: form.id,
        versionNumber: 2,
        templateOnly: false,
      })
    );
    expect(click).toHaveBeenCalledTimes(1);

    fireEvent.click(button('Шаблон .xlsx'));
    await waitFor(() =>
      expect(downloadExcel).toHaveBeenCalledWith({
        formId: form.id,
        versionNumber: 2,
        templateOnly: true,
      })
    );
    expect(click).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:master-form')
    );

    fireEvent.click(button('Экспорт .xlsx'));
    expect(await screen.findByText('Сервер экспорта недоступен')).toBeVisible();

    createObjectURL.mockRestore();
    revokeObjectURL.mockRestore();
    click.mockRestore();
  });

  it('confirms starting empty and discarding a migrating draft', async () => {
    const withDraft = { ...details, migrating_version: draft };
    const selectVersion = vi.fn();
    mockRows({
      ...snapshot,
      version: draft,
      issues: [{ ...issue, row_id: 'row-1' }],
    });
    publishDraft.mockReturnValue({ unwrap: async () => draft });
    discardDraft.mockReturnValue({ unwrap: async () => null });

    renderTab({
      details: withDraft,
      selectedVersionNumber: 'migrating',
      onSelectVersionNumber: selectVersion,
    });

    fireEvent.click(button('Начать v3 с пустой таблицей'));
    let dialog = screen.getByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Опубликовать с пустой таблицей',
      })
    );
    await waitFor(() =>
      expect(publishDraft).toHaveBeenCalledWith({
        formId: form.id,
        body: { start_empty: true },
      })
    );
    expect(selectVersion).toHaveBeenCalledWith(null);

    fireEvent.click(button('Отменить черновик'));
    dialog = screen.getByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Отменить черновик' })
    );
    await waitFor(() => expect(discardDraft).toHaveBeenCalledWith(form.id));
    expect(selectVersion).toHaveBeenCalledTimes(2);
  });

  it('handles gateway MASTER_FORMS_009 conflict codes, clears conflict on discard, and pastes TSV fixes in Excel review', async () => {
    patchRows.mockReturnValueOnce({
      unwrap: async () => {
        throw {
          status: 409,
          name: 'MASTER_FORM_CONCURRENCY_CONFLICT',
          code: 'MASTER_FORMS_009',
          meta: { raw: { conflicting_row_ids: ['row-1'] } },
        };
      },
    });
    refetch.mockReturnValue({ unwrap: async () => snapshot });

    renderTab();
    editCell('Товар', 'Улун');
    fireEvent.click(button('Сохранить изменения (1)'));
    expect(await screen.findByText(/Конфликтующие строки: №1/)).toBeVisible();

    fireEvent.click(button('Отменить правки'));
    await waitFor(() =>
      expect(screen.queryByText(/Конфликтующие строки/)).toBeNull()
    );
    expect(refetch).toHaveBeenCalled();

    displayPreview({
      ...preview,
      rows: [
        preview.rows[0],
        {
          ...preview.rows[1],
          raw_values_by_field_id: { name: 'Молоко', quantity: 'bad' },
        },
      ],
      issues: [issue, { ...issue, row_index: 1, raw_value: 'bad' }],
    });
    commitExcel.mockReturnValue({ unwrap: async () => snapshot });

    fireEvent.click(button('Импорт .xlsx'));
    await upload();
    fireEvent.click(button('Проверить строки'));
    expect(button('Сохранить 2 строки')).toBeDisabled();

    const firstQty = cell('Количество', 1);
    fireEvent.paste(firstQty, {
      clipboardData: { getData: () => '15\r\n25\r\n' },
    });
    expect(cell('Количество', 1)).toHaveValue('15');
    expect(cell('Количество', 2)).toHaveValue('25');
    expect(button('Сохранить 2 строки')).toBeEnabled();
  });

  it('saves invalid data privately and restores it only for the same revision', async () => {
    const rendered = renderTab();
    editCell('Количество', 'ошибка');
    expect(
      screen.getByLabelText(/Сохранить только для себя/)
    ).toHaveAccessibleName(
      'Сохранить только для себя. Данные мастер-формы не изменятся.'
    );
    fireEvent.click(button('В личный черновик'));
    await screen.findByText('Личный черновик сохранён');
    expect(patchRows).not.toHaveBeenCalled();
    const copy = vi.mocked(privateDraft.save).mock.calls[0][1];
    expect(copy.rows[0].values_by_field_id).toEqual({
      name: 'Чай',
      quantity: 'ошибка',
    });
    rendered.unmount();
    vi.mocked(privateDraft.get).mockResolvedValueOnce(copy);
    const second = renderTab();
    expect(
      await screen.findByText('У вас есть личный черновик.')
    ).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: 'Продолжить' }));
    expect(gridCell('Количество')).toHaveTextContent('ошибка');
    expect(button('Сохранить изменения (1)')).toBeDisabled();
    second.unmount();
    vi.mocked(privateDraft.get).mockResolvedValueOnce({
      ...copy,
      data_rev: copy.data_rev - 1,
    });
    renderTab();
    await screen.findByText(/Автоматическое восстановление/);
    expect(screen.queryByRole('button', { name: 'Продолжить' })).toBeNull();
  });

  it('reverts pasted ranges, repeats them, and replaces visible matches in one action', () => {
    renderTab();
    const grid = screen.getByRole('grid');
    fireEvent.paste(grid, {
      clipboardData: { getData: () => 'Кофе\t41\nМолоко\t8' },
    });
    expect(gridCell('Товар', 2)).toHaveTextContent('Молоко');
    fireEvent.keyDown(grid, { ctrlKey: true, key: 'z' });
    expect(gridCell('Товар')).toHaveTextContent('Чай');
    fireEvent.keyDown(grid, { ctrlKey: true, key: 'y' });
    expect(gridCell('Товар')).toHaveTextContent('Кофе');
    fireEvent.keyDown(grid, { ctrlKey: true, key: 'f' });
    fireEvent.change(screen.getByLabelText('Найти'), {
      target: { value: 'о' },
    });
    fireEvent.change(screen.getByLabelText('Заменить на'), {
      target: { value: '*' },
    });
    fireEvent.click(button('Заменить все'));
    expect(gridCell('Товар')).toHaveTextContent('К*фе');
    expect(gridCell('Товар', 2)).toHaveTextContent('М*л*к*');
    fireEvent.click(button('Отменить (Ctrl+Z)'));
    expect(gridCell('Товар', 2)).toHaveTextContent('Молоко');
    fireEvent.click(button('Итоги по видимым строкам'));
    expect(screen.getByText('Σ 49')).toBeVisible();
  });

  it('commits the cell before Ctrl+S and prevents edits after the lease is lost', async () => {
    patchRows.mockReturnValue({ unwrap: async () => snapshot });
    const rendered = renderTab();
    fireEvent.doubleClick(gridCell('Количество'));
    const input = cell('Количество');
    fireEvent.change(input, { target: { value: '230' } });
    fireEvent.keyDown(input, { ctrlKey: true, key: 's' });
    await waitFor(() => expect(patchRows).toHaveBeenCalledTimes(1));
    expect(
      patchRows.mock.calls[0][0].body.upserts[0].values_by_field_id
    ).toEqual({ quantity: 230 });
    rendered.rerender(
      <MasterFormDataTab
        details={details}
        readOnly
        selectedVersionNumber={null}
        onSelectVersionNumber={vi.fn()}
      />
    );
    expect(screen.getByRole('grid')).toHaveAttribute('aria-readonly', 'true');
    fireEvent.doubleClick(gridCell('Количество'));
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
