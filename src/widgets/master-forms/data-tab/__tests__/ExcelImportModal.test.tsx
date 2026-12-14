import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MasterFormSchemaSnapshot } from '@/entities/master-form';

import type { ExcelPreviewResponse } from '@/shared/gatewayClient';

import { ExcelImportModal } from '../ui/ExcelImportModal';

const { preview, commit } = vi.hoisted(() => ({
  preview: vi.fn(),
  commit: vi.fn(),
}));
vi.mock('@/entities/master-form', async importOriginal => ({
  ...(await importOriginal<typeof import('@/entities/master-form')>()),
  usePreviewMasterFormExcelMutation: () => [preview],
  useCommitMasterFormExcelMutation: () => [commit, { isLoading: false }],
}));

const schema: MasterFormSchemaSnapshot = {
  fields: [
    {
      field_id: 'code',
      name: 'Код',
      kind: 'INT',
      nullable: false,
      has_default: false,
      type_params: {},
    },
  ],
  unique_key_field_ids: ['code'],
};
const workbook: ExcelPreviewResponse = {
  selected_sheet: 'Склад',
  sheet_names: ['Склад'],
  headers: ['Код'],
  column_mapping: { Код: 'code' },
  missing_field_ids: [],
  unmapped_headers: [],
  expected_data_rev: 7,
  import_mode: 'replace',
  rows: [],
  issues: [],
};

function mount(result: ExcelPreviewResponse) {
  preview.mockReturnValue({ unwrap: async () => result, abort: vi.fn() });
  commit.mockReturnValue({ unwrap: async () => ({}) });
  render(
    <ExcelImportModal
      formId='products'
      versionNumber={3}
      schema={schema}
      existingRows={[
        {
          row_id: 'one',
          row_rev: 1,
          sort_key: 1,
          values_by_field_id: { code: 1 },
        },
      ]}
      onClose={vi.fn()}
      onCommitted={vi.fn()}
    />
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const drop = (name: string) =>
  fireEvent.drop(screen.getByText('Перетащите файл Excel сюда'), {
    dataTransfer: { files: [new File(['fixture'], name)] },
  });
async function review() {
  drop('codes.xlsx');
  await waitFor(() => expect(button('Проверить строки')).toBeEnabled());
  fireEvent.click(button('Проверить строки'));
}

describe('Excel import review', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects invalid files and requires confirmation before replacing existing rows with an empty sheet', async () => {
    mount(workbook);
    drop('codes.csv');
    expect(screen.getByText(/Выберите один файл/)).toBeVisible();
    expect(preview).not.toHaveBeenCalled();
    await review();
    expect(screen.getByText(/Сохранение очистит таблицу/)).toBeVisible();
    fireEvent.click(button('Сохранить 0 строк'));
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(button('Очистить таблицу'));
    expect(commit).toHaveBeenCalledExactlyOnceWith({
      formId: 'products',
      body: {
        import_mode: 'replace',
        rows: [],
        expected_data_rev: 7,
        target_version_number: 3,
      },
    });
  });

  it('jumps to the invalid field and keeps the correction until the operator explicitly discards it', async () => {
    mount({
      ...workbook,
      rows: [
        {
          row_index: 0,
          matched_row_id: null,
          raw_values_by_field_id: { code: 'bad' },
          canonical_values_by_field_id: {},
        },
      ],
    });
    await review();
    const code = () => screen.getByRole('textbox', { name: 'Код, строка 1' });
    fireEvent.click(button('К первой ошибке'));
    expect(code()).toHaveFocus();
    fireEvent.change(code(), { target: { value: '7' } });
    fireEvent.click(button('Закрыть'));
    fireEvent.click(button('Назад'));
    expect(code()).toHaveValue('7');
    fireEvent.click(button('К настройкам'));
    fireEvent.click(button('Отменить исправления'));
    fireEvent.click(button('Проверить строки'));
    expect(code()).toHaveValue('bad');
    expect(preview).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
  });

  it('recalculates key matches after editing an upsert preview', async () => {
    mount({
      ...workbook,
      import_mode: 'upsert_by_key',
      rows: [
        {
          row_index: 0,
          matched_row_id: 'one',
          raw_values_by_field_id: { code: '1' },
          canonical_values_by_field_id: { code: 1 },
        },
      ],
    });
    await review();
    expect(screen.getByText('Обновится')).toHaveTextContent('Обновится 1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Код, строка 1' }), {
      target: { value: '2' },
    });
    expect(screen.getByText('Обновится')).toHaveTextContent('Обновится 0');
    expect(screen.getByText('Добавится')).toHaveTextContent('Добавится 1');
    expect(screen.getByText('Строк после импорта')).toHaveTextContent(
      'Строк после импорта 2'
    );
  });
});
