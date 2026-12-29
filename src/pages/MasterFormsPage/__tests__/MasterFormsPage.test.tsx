import { configureStore } from '@reduxjs/toolkit';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { masterFormsApi } from '@/entities/master-form';

import type {
  ExcelInferenceResponse,
  MasterFormSummarySchema,
  MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';
import { ApiError } from '@/shared/lib/errors';

import MasterFormsPage from '../index';

const getCurrentUser = vi.hoisted(() => vi.fn());
vi.mock('@/entities/user', () => ({ useCurrentUser: getCurrentUser }));

const gateway = vi.hoisted(() => ({
  list: vi.fn(),
  excel: vi.fn(),
  create: vi.fn(),
  versions: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@/shared/gatewayClient', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/gatewayClient')>()),
  client: {
    post: gateway.excel,
    masterForms: {
      get: gateway.list,
      post: gateway.create,
      formId: (formId: string) => ({
        delete: () => gateway.delete(formId),
        versions: { get: () => gateway.versions(formId) },
      }),
    },
  },
}));

const date = '2026-12-10T10:00:00Z';
const active: MasterFormVersionReadSchema = {
  id: 'version-3',
  form_id: 'form-1',
  version_number: 3,
  version_tag: 'Зима-2026',
  status: 'ACTIVE',
  based_on_version_number: 2,
  schema_snapshot: { fields: [] },
  schema_rev: 3,
  data_rev: 1,
  created_by_user_id: 'user-1',
  created_at: date,
  updated_at: date,
  published_at: date,
};
const summary: MasterFormSummarySchema = {
  form: {
    id: 'form-1',
    organization_id: 'org-1',
    created_by_user_id: 'user-1',
    name: 'Справочник',
    description: 'Коды товаров',
    active_version_number: 3,
    latest_version_number: 4,
    populate_mode: 'MANUAL',
    storage_kind: 'INTERNAL_DB',
    storage_connection_id: null,
    created_at: date,
    updated_at: date,
  },
  active_version: active,
  migrating_version: { ...active, version_number: 4, status: 'MIGRATING' },
  row_count: 12,
  reader_project_count: 2,
};

function Destination() {
  const { pathname, search } = useLocation();
  return (
    <main>
      {pathname}
      {search}
    </main>
  );
}

function renderCatalog() {
  const store = configureStore({
    reducer: { [masterFormsApi.reducerPath]: masterFormsApi.reducer },
    middleware: getDefault => getDefault().concat(masterFormsApi.middleware),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/master-forms']}>
        <Routes>
          <Route path='/master-forms' element={<MasterFormsPage />} />
          <Route path='/master-forms/:formId' element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

describe('MasterFormsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUser.mockReturnValue({
      user: { permissions: ['master_forms', 'projects'] },
      loading: false,
    });
    gateway.list.mockResolvedValue({ data: [summary] });
    gateway.create.mockResolvedValue({
      data: { ...summary, form: { ...summary.form, id: 'created-form' } },
    });
    gateway.versions.mockResolvedValue({
      data: [
        active,
        { ...active, version_number: 2, version_tag: null, status: 'LOCKED' },
      ],
    });
  });

  it('keeps catalog actions but hides usage links and filters without project access', async () => {
    getCurrentUser.mockReturnValue({
      user: { permissions: ['master_forms'] },
      loading: false,
    });
    renderCatalog();
    const row = await screen.findByRole('row', { name: /Справочник/ });
    expect(screen.queryByRole('columnheader', { name: 'Проекты' })).toBeNull();
    expect(row.querySelector('a[href*="tab=usage"]')).toBeNull();
    expect(within(row).getByRole('link', { name: 'Открыть' })).toHaveAttribute(
      'href',
      '/master-forms/form-1'
    );
    expect(
      within(row).getByRole('button', { name: 'Клонировать структуру' })
    ).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Создать мастер-форму' })
    ).toBeEnabled();

    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Фильтр мастер-форм' })
    );
    expect(
      await screen.findByRole('option', { name: 'Без строк' })
    ).toBeVisible();
    expect(screen.queryByRole('option', { name: /ссыл(ки|ок)/i })).toBeNull();
  });

  it('shows catalog metadata and searches the API', async () => {
    renderCatalog();

    const row = await screen.findByRole('row', { name: /Справочник/ });
    expect(
      within(row).getByRole('link', { name: 'Справочник Коды товаров' })
    ).toHaveAttribute('href', '/master-forms/form-1');
    expect(within(row).getByRole('link', { name: 'Открыть' })).toHaveAttribute(
      'href',
      '/master-forms/form-1'
    );
    expect(within(row).getByText('Коды товаров')).toBeVisible();
    expect(within(row).getByText('v3 · Зима-2026')).toBeVisible();
    expect(within(row).getByText('Черновик миграции v4')).toBeVisible();
    expect(within(row).getByRole('cell', { name: '12' })).toBeVisible();
    expect(within(row).getByRole('link', { name: '2' })).toHaveAttribute(
      'href',
      '/master-forms/form-1?tab=usage'
    );
    expect(row.querySelector('time')).toHaveAttribute('datetime', date);

    gateway.list.mockResolvedValue({ data: [] });
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'товары' },
    });

    expect(await screen.findByText('Мастер-формы не найдены.')).toBeVisible();
    expect(gateway.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ search: 'товары' }),
      }),
      expect.anything()
    );
  });

  it('применяет фильтр к результатам поиска и сбрасывает его при пустом результате', async () => {
    renderCatalog();
    await screen.findByRole('row', { name: /Справочник/ });
    const filter = screen.getByRole('combobox', { name: 'Фильтр мастер-форм' });
    fireEvent.mouseDown(filter);
    fireEvent.click(
      await screen.findByRole('option', { name: 'Без прямых ссылок' })
    );
    expect(await screen.findByText('Мастер-формы не найдены.')).toBeVisible();
    expect(screen.queryByRole('row', { name: /Справочник/ })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Сбросить поиск и фильтр' })
    );
    expect(screen.getByRole('row', { name: /Справочник/ })).toBeVisible();
    expect(filter).toHaveTextContent('Все формы');
    expect(gateway.list).toHaveBeenCalledTimes(1);
  });

  it('создаёт форму с введёнными вручную полями, сохраняет их при возврате и открывает данные', async () => {
    renderCatalog();
    fireEvent.click(
      screen.getByRole('button', { name: 'Создать мастер-форму' })
    );
    const dialog = within(screen.getByRole('dialog'));
    const next = dialog.getByRole('button', { name: 'Далее' });
    expect(next).toBeDisabled();
    fireEvent.change(dialog.getByRole('textbox', { name: /Название/ }), {
      target: { value: '  Новая таблица  ' },
    });
    fireEvent.change(
      dialog.getByRole('textbox', { name: 'Тег первой версии v1' }),
      { target: { value: 'Весна' } }
    );
    fireEvent.click(next);
    expect(dialog.getByRole('button', { name: 'Создать' })).toBeDisabled();
    const first = dialog.getByRole('textbox', { name: 'Название поля' });
    fireEvent.paste(first, {
      clipboardData: { getData: () => 'Артикул\tОписание\r\n' },
    });
    const article = within(dialog.getByRole('region', { name: 'Артикул' }));
    fireEvent.click(article.getByRole('button', { name: 'Правила' }));
    fireEvent.click(article.getByRole('checkbox', { name: 'Уникальный ключ' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Назад' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Далее' }));
    expect(dialog.getByDisplayValue('Артикул')).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Создать' }));
    expect(await screen.findByText('/master-forms/created-form')).toBeVisible();
    const body = gateway.create.mock.calls[0][0].body;
    expect(body).toEqual({
      name: 'Новая таблица',
      description: null,
      version_tag: 'Весна',
      schema_snapshot: {
        fields: [
          expect.objectContaining({
            field_id: expect.any(String),
            name: 'Артикул',
            kind: 'STRING',
          }),
          expect.objectContaining({ name: 'Описание', kind: 'STRING' }),
        ],
        unique_key_field_ids: [body.schema_snapshot.fields[0].field_id],
      },
    });
  });

  const inferred = {
    sheet_names: ['План', 'Факт'],
    selected_sheet: 'План',
    header_row: 2,
    headers: ['Товар', 'Цена'],
    row_count: 2,
    schema_snapshot: {
      fields: [
        { field_id: 'product', name: 'Товар', kind: 'STRING' },
        { field_id: 'price', name: 'Цена', kind: 'DECIMAL' },
      ],
    },
    sample_rows: [
      { product: 'Карандаш', price: '12.50' },
      { product: 'Ручка', price: '23.75' },
    ],
  } satisfies ExcelInferenceResponse;

  function openExcel() {
    renderCatalog();
    fireEvent.click(
      screen.getByRole('button', { name: 'Создать мастер-форму' })
    );
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('tab', { name: 'Из Excel' }));
    fireEvent.change(dialog.getByLabelText('Файл Excel'), {
      target: { files: [new File(['data'], 'Товары.xlsx')] },
    });
    return dialog;
  }

  it('объясняет, в какой ячейке нужно заменить формулу значением', async () => {
    gateway.excel.mockRejectedValueOnce(
      new ApiError({
        status: 422,
        code: 'MASTER_FORMS_013',
        name: 'MASTER_FORM_EXCEL_INVALID',
        message: 'Paste formulas as values before uploading Excel (cell F12)',
      })
    );
    const dialog = openExcel();
    expect(
      await dialog.findByText(
        /В ячейке F12 есть формула.*вставьте их как значения/
      )
    ).toBeVisible();
  });

  it('определяет поля Excel, сохраняет связь после редактирования и повторяет импорт после ошибки', async () => {
    gateway.excel
      .mockResolvedValueOnce({ data: inferred })
      .mockRejectedValueOnce(
        new ApiError({
          status: 422,
          code: 'MASTER_FORMS_008',
          name: 'MASTER_FORM_ROW_VALIDATION_FAILED',
          message: 'Invalid',
          meta: {
            raw: {
              issues: [
                {
                  row_index: 1,
                  field_name: 'Стоимость',
                  message: 'Required',
                  code: 'REQUIRED',
                },
              ],
            },
          },
        })
      )
      .mockResolvedValueOnce({ data: { form: { id: 'created-form' } } });
    const dialog = openExcel();
    expect(await dialog.findByLabelText('Строка заголовков')).toHaveValue(3);
    expect(dialog.getByDisplayValue('Товары')).toBeVisible();
    expect(gateway.excel.mock.calls[0][0].url).toBe(
      '/master-forms/excel/infer'
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Далее' }));
    expect(dialog.getByText('Карандаш')).toBeVisible();
    expect(dialog.getByText('12.50')).toBeVisible();
    fireEvent.change(dialog.getByDisplayValue('Цена'), {
      target: { value: 'Стоимость' },
    });
    fireEvent.click(
      dialog.getByRole('button', { name: 'Удалить поле «Товар»' })
    );
    expect(dialog.queryByText('Карандаш')).toBeNull();
    const submit = dialog.getByRole('button', { name: 'Создать с данными' });
    fireEvent.click(submit);
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Строка 5, поле «Стоимость» — Поле обязательно для заполнения'
    );
    expect(gateway.create).not.toHaveBeenCalled();
    const request = gateway.excel.mock.calls[1][0];
    expect(request.url).toBe('/master-forms/excel/create');
    expect(request.body.get('sheet_name')).toBe('План');
    expect(request.body.get('header_row')).toBe('2');
    expect(request.body.get('file').name).toBe('Товары.xlsx');
    expect(
      JSON.parse(request.body.get('payload_json')).schema_snapshot.fields
    ).toEqual([
      expect.objectContaining({
        name: 'Стоимость',
        field_id: 'price',
        kind: 'DECIMAL',
      }),
    ]);
    fireEvent.click(submit);
    expect(await screen.findByText('/master-forms/created-form')).toBeVisible();
  });

  it('блокирует устаревший предпросмотр и создаёт форму без загрузки строк', async () => {
    gateway.excel
      .mockResolvedValueOnce({ data: inferred })
      .mockResolvedValueOnce({
        data: { ...inferred, selected_sheet: 'Факт', header_row: 0 },
      });
    const dialog = openExcel();
    fireEvent.mouseDown(await dialog.findByRole('combobox', { name: /Лист/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Факт' }));
    const next = dialog.getByRole('button', { name: 'Далее' });
    expect(next).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Строка заголовков'), {
      target: { value: '1' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Обновить' }));
    fireEvent.click(
      await dialog.findByRole('checkbox', {
        name: 'Загрузить данные вместе с полями',
      })
    );
    const body = gateway.excel.mock.calls[1][0].body;
    expect(body.get('header_row')).toBe('0');
    expect(body.get('sheet_name')).toBe('Факт');
    fireEvent.click(next);
    fireEvent.click(
      dialog.getByRole('button', { name: 'Удалить поле «Цена»' })
    );
    fireEvent.click(
      dialog.getByRole('button', {
        name: 'Вернуть все поля и настройки из Excel',
      })
    );
    expect(dialog.getByDisplayValue('Цена')).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Создать' }));
    expect(await screen.findByText('/master-forms/created-form')).toBeVisible();
    expect(gateway.excel).toHaveBeenCalledTimes(2);
    expect(
      gateway.create.mock.calls[0][0].body.schema_snapshot.fields
    ).toHaveLength(2);
  });

  it('prefills a clone source from its catalog row and copies a chosen version', async () => {
    renderCatalog();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Клонировать структуру' })
    );

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('combobox', { name: /Исходная форма/ })
    ).toHaveTextContent('Справочник');
    expect(
      within(dialog).getByText(
        /Копируются только поля, типы, правила и уникальные ключи/
      )
    ).toBeVisible();
    await waitFor(() =>
      expect(gateway.versions).toHaveBeenCalledWith('form-1')
    );
    const version = within(dialog).getByRole('combobox', {
      name: /Исходная версия/,
    });
    expect(version).toHaveTextContent('Активная версия v3 · Зима-2026');
    fireEvent.mouseDown(version);
    fireEvent.click(await screen.findByRole('option', { name: 'v2' }));
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: /Название/ }),
      {
        target: { value: 'Копия' },
      }
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Создать' }));

    expect(await screen.findByText('/master-forms/created-form')).toBeVisible();
    expect(gateway.create).toHaveBeenCalledWith(
      {
        body: {
          name: 'Копия',
          description: null,
          version_tag: null,
          clone_from_form_id: 'form-1',
          clone_from_version_number: 2,
        },
      },
      expect.anything()
    );
  });

  it('can select clone mode and use the source active version by default', async () => {
    renderCatalog();
    fireEvent.click(
      screen.getByRole('button', { name: 'Создать мастер-форму' })
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('tab', { name: 'Из другой формы' })
    );

    const source = within(dialog).getByRole('combobox', {
      name: /Исходная форма/,
    });
    await waitFor(() =>
      expect(source).not.toHaveAttribute('aria-disabled', 'true')
    );
    fireEvent.mouseDown(source);
    fireEvent.click(await screen.findByRole('option', { name: 'Справочник' }));
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: /Название/ }),
      {
        target: { value: 'Копия' },
      }
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Создать' }));

    expect(await screen.findByText('/master-forms/created-form')).toBeVisible();
    expect(gateway.create).toHaveBeenCalledWith(
      {
        body: {
          name: 'Копия',
          description: null,
          version_tag: null,
          clone_from_form_id: 'form-1',
        },
      },
      expect.anything()
    );
  });

  it.each([false, true])(
    'hides blocked deletion details without project access, including stale usages (%s)',
    async stale => {
      getCurrentUser.mockReturnValue({
        user: { permissions: ['master_forms'] },
        loading: false,
      });
      gateway.delete.mockRejectedValue(
        new ApiError({
          status: 409,
          name: 'MASTER_FORM_IN_USE',
          code: 'MASTER_FORMS_011',
          message: 'Мастер-форма используется в проекте «Расчёт»',
          meta: {
            raw: stale
              ? {
                  usages: [
                    {
                      project_id: 'p',
                      project_name: 'Расчёт',
                      node_display_name: 'Чтение',
                    },
                  ],
                }
              : {},
          },
        })
      );
      renderCatalog();
      fireEvent.click(await screen.findByRole('button', { name: 'Удалить' }));
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Удалить',
        })
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Мастер-форма используется',
      });
      expect(dialog).toHaveTextContent(/нельзя удалить, пока она используется/);
      expect(dialog).not.toHaveTextContent(/проект|пайплайн|Расчёт|Чтение/i);
      expect(within(dialog).queryByRole('link')).toBeNull();
      expect(
        within(dialog).queryByRole('button', { name: 'Удалить' })
      ).toBeNull();
      expect(
        within(dialog).getByRole('button', { name: 'Закрыть' })
      ).toBeEnabled();
    }
  );

  it('confirms deletion and links to pipelines that block it', async () => {
    gateway.delete.mockRejectedValue(
      new ApiError({
        status: 409,
        name: 'MASTER_FORM_IN_USE',
        code: 'MASTER_FORMS_011',
        message: 'Master form in use',
        meta: {
          raw: {
            usages: [
              {
                project_id: 'project-1',
                project_name: 'Загрузка товаров',
                node_display_name: 'Чтение формы',
              },
            ],
          },
        },
      })
    );
    renderCatalog();
    fireEvent.click(await screen.findByRole('button', { name: 'Удалить' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Удалить мастер-форму?',
    });
    expect(gateway.delete).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Удалить' }));

    const blocked = await screen.findByRole('dialog', {
      name: 'Мастер-форма используется в проектах',
    });
    expect(gateway.delete).toHaveBeenCalledWith('form-1');
    expect(
      within(blocked).getByText(
        /нельзя удалить, пока она используется в пайплайнах/
      )
    ).toBeVisible();
    expect(
      within(blocked).getByRole('link', { name: 'Загрузка товаров' })
    ).toHaveAttribute('href', '/project-editor/project-1');
    expect(within(blocked).getByRole('listitem')).toHaveTextContent(
      'Загрузка товаров — Чтение формы'
    );
    expect(
      within(blocked).queryByRole('button', { name: 'Удалить' })
    ).not.toBeInTheDocument();
  });
});
