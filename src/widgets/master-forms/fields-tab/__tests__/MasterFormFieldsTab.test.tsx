import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type {
  MasterFormDetailsSchema,
  MasterFormVersionReadSchema,
  SchemaSaveOutcomeResponse,
} from '@/shared/gatewayClient';

import { MasterFormFieldsTab } from '..';

const { saveSchema, unwrap, notify, preview } = vi.hoisted(() => ({
  preview: vi.fn(),
  saveSchema: vi.fn(),
  unwrap: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@/entities/user/model/useCurrentUser', () => ({
  useCurrentUser: () => ({
    user: { master_form_instant_fields_enabled: true },
  }),
}));
vi.mock('@/shared/gatewayClient', () => ({
  client: {
    masterForms: { formId: () => ({ schema: { preview: { post: preview } } }) },
  },
}));

vi.mock('@/app/notifications/hooks/useAlert', () => ({
  useAlert: () => ({ showNotification: notify }),
}));
vi.mock('@/entities/master-form', async () => ({
  ...(await import('@/entities/master-form/model/schemaDiff')),
  ...(await import('@/entities/master-form/model/validation')),
  useSaveMasterFormSchemaMutation: () => [saveSchema, { isLoading: false }],
}));

const ORDER_ID = '25c1b07b-f7ef-4f53-9c51-7f7327611040';
const AMOUNT_ID = '25c1b07b-f7ef-4f53-9c51-7f7327611041';
const TIMESTAMP = '2026-11-01T12:00:00Z';

const active: MasterFormVersionReadSchema = {
  id: 'version-2',
  form_id: 'orders',
  version_number: 2,
  version_tag: null,
  status: 'ACTIVE',
  based_on_version_number: 1,
  schema_snapshot: {
    fields: [
      { field_id: ORDER_ID, name: 'Заказ', kind: 'STRING', nullable: false },
      { field_id: AMOUNT_ID, name: 'Сумма', kind: 'INT' },
    ],
    unique_key_field_ids: [ORDER_ID],
  },
  schema_rev: 4,
  data_rev: 1,
  created_by_user_id: 'user',
  created_at: TIMESTAMP,
  updated_at: TIMESTAMP,
  published_at: TIMESTAMP,
};

const details: MasterFormDetailsSchema = {
  form: {
    id: 'orders',
    organization_id: 'org',
    created_by_user_id: 'user',
    name: 'Заказы',
    description: null,
    active_version_number: 2,
    latest_version_number: 3,
    populate_mode: 'MANUAL',
    storage_kind: 'INTERNAL_DB',
    storage_connection_id: null,
    created_at: TIMESTAMP,
    updated_at: TIMESTAMP,
  },
  active_version: active,
  migrating_version: null,
  row_count: 5,
  reader_project_count: 0,
};

function mockOutcome(
  version: MasterFormVersionReadSchema,
  changeKind: SchemaSaveOutcomeResponse['change_kind'],
  invalidRowCount = 0
) {
  unwrap.mockResolvedValue({
    change_kind: changeKind,
    version,
    invalid_row_count: invalidRowCount,
    valid_row_count: 5 - invalidRowCount,
    active_version_number:
      version.status === 'ACTIVE' ? version.version_number : 2,
    issues: [],
  } satisfies SchemaSaveOutcomeResponse);
  saveSchema.mockReturnValue({ unwrap });
}

function field(name: string) {
  return within(screen.getByRole('region', { name }));
}

function saveButton() {
  return screen.getByRole('button', { name: 'Сохранить схему' });
}

describe('MasterFormFieldsTab', () => {
  it('перемещает фокус по Enter, добавляет поля без замены существующих и отменяет правки', () => {
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );
    const amount = screen.getByDisplayValue('Сумма');
    expect(screen.queryByLabelText('Минимум')).not.toBeInTheDocument();
    fireEvent.keyDown(amount, { key: 'Enter' });
    const blank = field('Поле 3').getByRole('textbox');
    expect(blank).toHaveFocus();
    fireEvent.keyDown(blank, { key: 'Enter', shiftKey: true });
    expect(amount).toHaveFocus();
    fireEvent.paste(blank, {
      clipboardData: { getData: () => 'Статус\r\nМенеджер\r\n' },
    });
    expect(screen.getByDisplayValue('Менеджер')).toHaveFocus();
    fireEvent.paste(amount, {
      clipboardData: { getData: () => 'Дата\tВремя' },
    });
    expect(
      screen.getAllByRole('region').map(row => row.getAttribute('aria-label'))
    ).toEqual(['Заказ', 'Сумма', 'Дата', 'Время', 'Статус', 'Менеджер']);
    fireEvent.click(screen.getByRole('button', { name: 'Отменить изменения' }));
    expect(screen.getAllByRole('region')).toHaveLength(2);
    expect(saveButton()).toBeDisabled();
  });

  it('сохраняет порядок и комментарии в текущую версию с исходными UUID', async () => {
    mockOutcome({ ...active, schema_rev: 5 }, 'in_place');
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );
    expect(saveButton()).toBeDisabled();

    const handle = field('Сумма').getByRole('button', {
      name: /Переместить поле/,
    });
    handle.focus();
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(handle).toHaveFocus();
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(
      screen.getByText(
        'Обновит текущую версию v2 на месте (без выпуска новой версии)'
      )
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Тег версии')).not.toBeInTheDocument();
    fireEvent.click(field('Сумма').getByRole('button', { name: 'Правила' }));
    fireEvent.change(field('Сумма').getByLabelText('Описание / комментарий'), {
      target: { value: 'Сумма в рублях' },
    });
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith({
        type: 'success',
        title: 'Схема сохранена',
      })
    );
    expect(saveSchema).toHaveBeenCalledWith({
      formId: 'orders',
      body: {
        schema_snapshot: {
          fields: [
            expect.objectContaining({
              field_id: AMOUNT_ID,
              description: 'Сумма в рублях',
            }),
            expect.objectContaining({ field_id: ORDER_ID }),
          ],
          unique_key_field_ids: [ORDER_ID],
        },
        version_tag: null,
        expected_schema_rev: 4,
      },
    });
  });

  it('перетаскивает поле через несколько строк, сохраняя порядок остальных полей и их правила', () => {
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );
    fireEvent.paste(screen.getByDisplayValue('Сумма'), {
      clipboardData: { getData: () => 'Дата\tВремя' },
    });
    const order = () =>
      screen.getAllByRole('region').map(row => row.getAttribute('aria-label'));
    const handle = field('Заказ').getByRole('button', {
      name: /Переместить поле/,
    });
    expect(handle).toHaveAttribute('draggable', 'true');
    const dataTransfer = { setData: vi.fn() };
    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.dragOver(screen.getByDisplayValue('Время'), { dataTransfer });
    fireEvent.dragEnd(handle);
    expect(order()).toEqual(['Заказ', 'Сумма', 'Дата', 'Время']);
    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.dragOver(screen.getByDisplayValue('Время'), { dataTransfer });
    fireEvent.drop(screen.getByDisplayValue('Время'), { dataTransfer });
    expect(order()).toEqual(['Сумма', 'Дата', 'Время', 'Заказ']);
    expect(field('Заказ').queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      field('Заказ').getByRole('img', { name: 'Обязательное поле' })
    ).toBeVisible();
    expect(
      field('Заказ').getByRole('img', { name: 'Уникальный ключ' })
    ).toBeVisible();
    fireEvent.click(field('Заказ').getByRole('button', { name: 'Правила' }));
    fireEvent.click(
      field('Заказ').getByRole('checkbox', { name: 'Обязательное' })
    );
    fireEvent.click(
      field('Заказ').getByRole('checkbox', { name: 'Уникальный ключ' })
    );
    expect(field('Заказ').queryByRole('img')).not.toBeInTheDocument();
    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.drop(screen.getByDisplayValue('Сумма'), { dataTransfer });
    expect(order()).toEqual(['Заказ', 'Сумма', 'Дата', 'Время']);
  });

  it('показывает структурное изменение, сохраняет тег и открывает миграцию', async () => {
    const switchToData = vi.fn();
    const migrating = {
      ...active,
      id: 'version-4',
      status: 'MIGRATING',
      version_number: 4,
      published_at: null,
    } as const;
    mockOutcome(migrating, 'new_version', 2);
    const { rerender } = render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={switchToData} />
    );

    fireEvent.change(
      field('Сумма').getByRole('textbox', { name: /Название поля/ }),
      {
        target: { value: 'Сумма заказа' },
      }
    );
    const firstRow = screen.getAllByRole('region')[0];
    expect(screen.getByText('Будет выпущена новая версия v4')).toAppearBefore(
      firstRow
    );
    expect(screen.getByLabelText('Тег версии')).toAppearBefore(firstRow);
    expect(screen.getByText(/Сумма → Сумма заказа/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Тег версии'), {
      target: { value: ' Зима-2026 ' },
    });
    fireEvent.click(saveButton());

    await waitFor(() => expect(switchToData).toHaveBeenCalledWith('migrating'));
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        title: 'Создан черновик v4',
        description: expect.stringContaining('2'),
      })
    );
    expect(saveSchema).toHaveBeenCalledWith({
      formId: 'orders',
      body: {
        schema_snapshot: {
          fields: [
            expect.objectContaining({ field_id: ORDER_ID }),
            expect.objectContaining({
              field_id: AMOUNT_ID,
              name: 'Сумма заказа',
            }),
          ],
          unique_key_field_ids: [ORDER_ID],
        },
        version_tag: 'Зима-2026',
        expected_schema_rev: 4,
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Версия v4 ожидает миграции строк'
    );
    rerender(
      <MasterFormFieldsTab
        details={{ ...details, migrating_version: migrating }}
        onSwitchToDataTab={switchToData}
      />
    );
    rerender(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={switchToData} />
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      field('Сумма').getByRole('textbox', { name: /Название поля/ })
    ).toBeEnabled();
  });

  it('выдаёт новому полю UUID и исключает удалённое поле из составного ключа', async () => {
    mockOutcome(
      { ...active, id: 'version-4', version_number: 4, schema_rev: 1 },
      'new_version'
    );
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );

    fireEvent.click(field('Сумма').getByRole('button', { name: 'Правила' }));
    fireEvent.click(
      field('Сумма').getByRole('checkbox', { name: 'Уникальный ключ' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Добавить поле' }));
    fireEvent.change(
      field('Поле 3').getByRole('textbox', { name: /Название поля/ }),
      {
        target: { value: 'Категория' },
      }
    );
    fireEvent.click(
      field('Категория').getByRole('button', { name: 'Правила' })
    );
    fireEvent.click(
      field('Категория').getByRole('checkbox', { name: 'Уникальный ключ' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Удалить поле «Заказ»' })
    );
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith({
        type: 'success',
        title: 'Опубликована версия v4',
      })
    );
    const schema = saveSchema.mock.calls[0][0].body.schema_snapshot;
    expect(schema.fields.map((item: { name: string }) => item.name)).toEqual([
      'Сумма',
      'Категория',
    ]);
    const addedId = schema.fields[1].field_id;
    expect(addedId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(schema.unique_key_field_ids).toEqual([AMOUNT_ID, addedId]);
  });

  it('проверяет названия, границы, варианты и значение по умолчанию', () => {
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );

    const amountName = field('Сумма').getByRole('textbox', {
      name: /Название поля/,
    });
    fireEvent.change(amountName, { target: { value: ' Заказ ' } });
    expect(
      screen.getAllByText('Названия полей должны быть уникальными')
    ).toHaveLength(2);
    expect(saveButton()).toBeDisabled();
    fireEvent.change(amountName, { target: { value: 'Сумма' } });

    fireEvent.click(field('Сумма').getByRole('button', { name: 'Правила' }));
    fireEvent.change(field('Сумма').getByLabelText('Минимум'), {
      target: { value: '10' },
    });
    fireEvent.change(field('Сумма').getByLabelText('Максимум'), {
      target: { value: '5' },
    });
    expect(
      screen.getByText('Минимум должен быть меньше или равен максимуму')
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    const select = field('Сумма').getByRole('combobox', { name: 'Тип данных' });
    expect(select.querySelector('svg')).toBeInTheDocument();
    fireEvent.mouseDown(select);
    for (const option of screen.getAllByRole('option')) {
      expect(option.querySelector('svg')).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('option', { name: 'Выбор из списка' }));
    expect(
      screen.getByText('Добавьте хотя бы один вариант')
    ).toBeInTheDocument();
    fireEvent.change(field('Сумма').getByLabelText('Допустимые варианты'), {
      target: { value: ' Оплачен ' },
    });
    fireEvent.click(
      field('Сумма').getByRole('button', { name: 'Добавить вариант' })
    );
    expect(saveButton()).toBeEnabled();
    fireEvent.change(field('Сумма').getByLabelText('Допустимые варианты'), {
      target: { value: 'Оплачен' },
    });
    expect(
      field('Сумма').getByRole('button', { name: 'Добавить вариант' })
    ).toBeDisabled();

    fireEvent.click(
      field('Сумма').getByRole('checkbox', { name: 'Обязательное' })
    );
    fireEvent.click(
      field('Сумма').getByRole('checkbox', {
        name: 'Использовать значение по умолчанию',
      })
    );
    expect(
      screen.getByText('Поле обязательно для заполнения')
    ).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    fireEvent.mouseDown(
      field('Сумма').getByRole('combobox', { name: 'Значение по умолчанию' })
    );
    fireEvent.click(screen.getByRole('option', { name: 'Оплачен' }));
    expect(saveButton()).toBeEnabled();
    fireEvent.click(
      field('Сумма').getByRole('button', { name: 'Удалить вариант «Оплачен»' })
    );
    expect(saveButton()).toBeDisabled();
    fireEvent.paste(field('Сумма').getByLabelText('Допустимые варианты'), {
      clipboardData: { getData: () => 'Оплачен\nНе оплачен\nОплачен\n' },
    });
    expect(
      field('Сумма').getByRole('button', {
        name: 'Удалить вариант «Не оплачен»',
      })
    ).toBeVisible();
    expect(saveButton()).toBeEnabled();
    expect(saveSchema).not.toHaveBeenCalled();
  });

  it('показывает количество строк с ошибками и примеры полей при ответе 422', async () => {
    saveSchema.mockReturnValue({ unwrap });
    unwrap.mockRejectedValue({
      status: 422,
      name: 'MASTER_FORM_ROW_VALIDATION_FAILED',
      code: 'MASTER_FORMS_008',
      meta: {
        raw: {
          issues: [
            {
              row_id: 'r1',
              row_index: 0,
              field_name: 'Заказ',
              code: 'TOO_LONG',
              message: 'Too long',
            },
            {
              row_id: 'r1',
              row_index: 0,
              field_name: 'Сумма',
              code: 'OUT_OF_RANGE',
              message: 'Out of range',
            },
            {
              row_id: 'r4',
              row_index: 3,
              field_name: 'Заказ',
              code: 'TOO_LONG',
              message: 'Too long',
            },
          ],
        },
      },
    });
    render(
      <MasterFormFieldsTab details={details} onSwitchToDataTab={vi.fn()} />
    );
    fireEvent.click(field('Заказ').getByRole('button', { name: 'Правила' }));
    fireEvent.change(field('Заказ').getByLabelText('Макс. длина'), {
      target: { value: '1' },
    });
    fireEvent.click(saveButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Строки с нарушениями новых ограничений — 2'
    );
    expect(alert).toHaveTextContent(
      'Строка 4, поле «Заказ» — Превышена максимальная длина'
    );
    expect(saveButton()).toBeEnabled();
  });

  it('при правке данных блокирует запись и сохраняет черновик полей до разблокировки', () => {
    const props = { details, onSwitchToDataTab: vi.fn() };
    const { rerender } = render(<MasterFormFieldsTab {...props} />);
    fireEvent.change(screen.getByDisplayValue('Сумма'), {
      target: { value: 'Цена' },
    });
    expect(saveButton()).toBeEnabled();
    rerender(<MasterFormFieldsTab {...props} readOnly />);
    expect(screen.getByDisplayValue('Цена')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Добавить поле' })
    ).toBeDisabled();
    expect(saveButton()).toBeDisabled();
    fireEvent.click(field('Цена').getByRole('button', { name: 'Правила' }));
    expect(screen.getByLabelText('Минимум')).toBeDisabled();
    rerender(<MasterFormFieldsTab {...props} />);
    expect(screen.getByDisplayValue('Цена')).toBeEnabled();
    expect(saveButton()).toBeEnabled();
  });

  it('блокирует редактор при открытой миграции и ведёт к строкам черновика', () => {
    const switchToData = vi.fn();
    const migratingVersion = {
      ...active,
      id: 'version-4',
      version_number: 4,
      status: 'MIGRATING',
    } as const;
    render(
      <MasterFormFieldsTab
        details={{ ...details, migrating_version: migratingVersion }}
        onSwitchToDataTab={switchToData}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Версия v4 ожидает миграции строк'
    );
    expect(
      field('Сумма').getByRole('textbox', { name: /Название поля/ })
    ).toBeDisabled();
    expect(
      field('Сумма').getByRole('button', { name: /Переместить поле/ })
    ).toBeDisabled();
    fireEvent.click(field('Сумма').getByRole('button', { name: 'Правила' }));
    expect(
      field('Сумма').getByRole('checkbox', { name: 'Уникальный ключ' })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Добавить поле' })
    ).toBeDisabled();
    expect(saveButton()).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Перейти к миграции строк' })
    );
    expect(switchToData).toHaveBeenCalledWith('migrating');
  });

  it('сохраняет несохранённый ввод при обновлении активной редакции и блокирует запись', () => {
    const props = { details, onSwitchToDataTab: vi.fn() };
    const { rerender } = render(<MasterFormFieldsTab {...props} />);
    fireEvent.click(field('Сумма').getByRole('button', { name: 'Правила' }));
    fireEvent.change(field('Сумма').getByLabelText('Описание / комментарий'), {
      target: { value: 'Мой комментарий' },
    });
    rerender(
      <MasterFormFieldsTab
        {...props}
        details={{ ...details, active_version: { ...active, schema_rev: 5 } }}
      />
    );

    expect(field('Сумма').getByLabelText('Описание / комментарий')).toHaveValue(
      'Мой комментарий'
    );
    expect(saveButton()).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Загрузить актуальную схему' })
    );
    expect(field('Сумма').getByLabelText('Описание / комментарий')).toHaveValue(
      ''
    );
  });
});

it('checks collisions on the read-only preview route and binds the save to the displayed revisions', async () => {
  saveSchema.mockClear();
  mockOutcome(
    { ...active, version_number: 4, status: 'MIGRATING' },
    'new_version',
    2
  );
  preview.mockResolvedValue({
    data: {
      version_number: 2,
      data_rev: 9,
      schema_rev: 4,
      row_count: 5,
      invalid_row_count: 2,
      duplicate_row_count: 2,
      issues: [],
    },
  });
  const local = {
    ...active,
    schema_snapshot: {
      fields: [
        { field_id: AMOUNT_ID, name: 'Когда', kind: 'DATETIME' as const },
      ],
      unique_key_field_ids: [AMOUNT_ID],
    },
  };
  render(
    <MasterFormFieldsTab
      details={{ ...details, active_version: local }}
      onSwitchToDataTab={vi.fn()}
    />
  );
  fireEvent.click(field('Когда').getByRole('button', { name: 'Правила' }));
  fireEvent.mouseDown(
    field('Когда').getByRole('combobox', { name: 'Формат времени' })
  );
  fireEvent.click(screen.getByRole('option', { name: /Точный момент/ }));
  fireEvent.click(screen.getByRole('button', { name: /Проверить строки/ }));
  expect(await screen.findByText(/Совпадающие ключи · 2/)).toBeInTheDocument();
  expect(saveSchema).not.toHaveBeenCalled();
  fireEvent.click(saveButton());
  await waitFor(() =>
    expect(saveSchema).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          expected_version: 2,
          expected_data_rev: 9,
          expected_schema_rev: 4,
        }),
      })
    )
  );
});
