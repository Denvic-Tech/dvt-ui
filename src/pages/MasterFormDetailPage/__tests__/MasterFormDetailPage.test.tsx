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

import type {
  MasterFormDataTabProps,
  MasterFormFieldsTabProps,
  MasterFormVersionsTabProps,
} from '@/widgets/master-forms/types';

import { masterFormsApi } from '@/entities/master-form';

import type {
  MasterFormDetailsSchema,
  MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';
import { ApiError } from '@/shared/lib/errors';

import MasterFormDetailPage from '../index';

const getCurrentUser = vi.hoisted(() => vi.fn());
vi.mock('@/entities/user', () => ({ useCurrentUser: getCurrentUser }));

const gateway = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  editor: vi.fn(),
}));

vi.mock('@/shared/gatewayClient', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/gatewayClient')>()),
  client: {
    masterForms: {
      formId: (formId: string) => ({
        get: () => gateway.get(formId),
        patch: (request: unknown) => gateway.patch(formId, request),
        editor: { post: (request: unknown) => gateway.editor(formId, request) },
      }),
    },
  },
}));

vi.mock('@/widgets/master-forms/data-tab', () => ({
  MasterFormDataTab: ({
    details,
    readOnly,
    onDirtyChange,
    selectedVersionNumber,
    onSelectVersionNumber,
  }: MasterFormDataTabProps) => (
    <>
      <p>Данные {details.form.name}</p>
      <output>{selectedVersionNumber ?? 'active'}</output>
      <input
        aria-label='Черновое значение'
        readOnly={readOnly}
        onChange={event => onDirtyChange?.(!!event.target.value)}
      />
      <button onClick={() => onSelectVersionNumber(2)}>Выбрать v2</button>
    </>
  ),
}));

vi.mock('@/widgets/master-forms/fields-tab', () => ({
  MasterFormFieldsTab: ({
    onSwitchToDataTab,
    readOnly,
  }: MasterFormFieldsTabProps) => (
    <>
      <button disabled={readOnly}>Изменить поле</button>
      <button onClick={() => onSwitchToDataTab()}>Вернуться к данным</button>
      <button onClick={() => onSwitchToDataTab('migrating')}>
        Данные черновика
      </button>
    </>
  ),
}));

vi.mock('@/widgets/master-forms/versions-tab', () => ({
  MasterFormVersionsTab: ({
    onOpenVersionInDataTab,
    readOnly,
    disableOpen,
  }: MasterFormVersionsTabProps) => (
    <>
      <button disabled={readOnly}>Изменить тег</button>
      <button disabled={disableOpen} onClick={() => onOpenVersionInDataTab(1)}>
        Открыть v1
      </button>
    </>
  ),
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
const details: MasterFormDetailsSchema = {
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

function WorkspaceRoute() {
  const { pathname, search } = useLocation();
  return (
    <>
      <output aria-label='URL'>
        {pathname}
        {search}
      </output>
      <MasterFormDetailPage />
    </>
  );
}

function renderWorkspace(initialEntry = '/master-forms/form-1') {
  const store = configureStore({
    reducer: { [masterFormsApi.reducerPath]: masterFormsApi.reducer },
    middleware: getDefault => getDefault().concat(masterFormsApi.middleware),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path='/master-forms/:formId' element={<WorkspaceRoute />} />
          <Route path='/master-forms' element={<h1>Каталог</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

describe('MasterFormDetailPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUser.mockReturnValue({
      user: { permissions: ['master_forms', 'projects'] },
      loading: false,
    });
    gateway.get.mockResolvedValue({ data: details });
    gateway.editor.mockResolvedValue({ data: true });
  });

  it('removes usage deep links without mounting project content and keeps all form tabs editable', async () => {
    getCurrentUser.mockReturnValue({
      user: { permissions: ['master_forms'] },
      loading: false,
    });
    gateway.get.mockResolvedValue({
      data: {
        ...details,
        readers: [{ project_id: 'p', project_name: 'Расчёт', node_ui_id: 'n' }],
      },
    });
    renderWorkspace('/master-forms/form-1?tab=usage&keep=1');
    expect(
      await screen.findByRole('tabpanel', { name: 'Данные' })
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText('URL')).toHaveTextContent(
        /^\/master-forms\/form-1\?keep=1$/
      )
    );
    expect(screen.queryByText(/Где используется|Проекты|Расчёт/)).toBeNull();
    expect(document.querySelector('a[href*="project-editor"]')).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    await waitFor(() =>
      expect(screen.getByLabelText('Черновое значение')).not.toHaveAttribute(
        'readonly'
      )
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Поля' }));
    expect(screen.getByRole('button', { name: 'Изменить поле' })).toBeEnabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Версии' }));
    expect(screen.getByRole('button', { name: 'Изменить тег' })).toBeEnabled();
    expect(
      screen.getByRole('link', { name: 'К мастер-формам' })
    ).toHaveAttribute('href', '/master-forms');
  });

  it('loads the form and starts on the active data version', async () => {
    renderWorkspace();

    expect(screen.getByLabelText('Загрузка мастер-формы')).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(
      await screen.findByRole('heading', { name: 'Справочник' })
    ).toBeVisible();
    expect(gateway.get).toHaveBeenCalledWith('form-1');
    expect(screen.getByText('Коды товаров')).toBeVisible();
    expect(screen.getByText('v3 · Зима-2026')).toBeVisible();
    expect(screen.getByText('Строки · 12')).toBeVisible();
    expect(screen.getByText('Проекты · 2')).toBeVisible();
    expect(screen.getByText('Черновик миграции v4')).toBeVisible();
    const data = screen.getByRole('tabpanel', { name: 'Данные' });
    expect(within(data).getByText('Данные Справочник')).toBeVisible();
    expect(within(data).getByRole('status')).toHaveTextContent('active');
  });

  it('opens fields from the URL and passes drafts and history versions to the data tab', async () => {
    renderWorkspace('/master-forms/form-1?tab=fields');

    expect(await screen.findByRole('tabpanel', { name: 'Поля' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Данные черновика' }));
    const dataVersion = () =>
      within(screen.getByRole('tabpanel', { name: 'Данные' })).getByRole(
        'status'
      );
    expect(dataVersion()).toHaveTextContent('migrating');
    expect(screen.getByLabelText('URL')).toHaveTextContent(
      /^\/master-forms\/form-1$/
    );

    fireEvent.click(screen.getByRole('button', { name: 'Выбрать v2' }));
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Черновое значение' }),
      {
        target: { value: 'Несохранённая строка' },
      }
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Поля' }));
    fireEvent.click(screen.getByRole('button', { name: 'Вернуться к данным' }));
    expect(dataVersion()).toHaveTextContent('2');
    expect(
      screen.getByRole('textbox', { name: 'Черновое значение' })
    ).toHaveValue('Несохранённая строка');
    fireEvent.change(screen.getByLabelText('Черновое значение'), {
      target: { value: '' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Версии' }));
    expect(screen.getByLabelText('URL')).toHaveTextContent('?tab=versions');
    fireEvent.click(screen.getByRole('button', { name: 'Открыть v1' }));
    expect(dataVersion()).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('tab', { name: 'Поля' }));
    fireEvent.click(screen.getByText('Черновик миграции v4'));
    expect(dataVersion()).toHaveTextContent('migrating');
  });

  it('оставляет просмотр при блокировке, повторяет запрос и освобождает сессию при выходе', async () => {
    gateway.editor.mockResolvedValueOnce({ data: false });
    const page = renderWorkspace();
    expect(await screen.findByText(/Форму уже редактируют/)).toBeVisible();
    expect(screen.getByLabelText('Черновое значение')).toHaveAttribute(
      'readonly'
    );
    expect(
      screen.getByRole('button', { name: 'Изменить название и описание' })
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Поля' }));
    expect(
      screen.getByRole('button', { name: 'Изменить поле' })
    ).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Версии' }));
    expect(screen.getByRole('button', { name: 'Изменить тег' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Открыть v1' }));
    expect(
      within(screen.getByRole('tabpanel')).getByRole('status')
    ).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Черновое значение')).not.toHaveAttribute(
        'readonly'
      )
    );
    const sessionId = gateway.editor.mock.calls[0][1].body.session_id;
    expect(sessionId).toEqual(expect.any(String));
    expect(gateway.editor).toHaveBeenNthCalledWith(2, 'form-1', {
      body: { session_id: sessionId, release: false },
    });
    page.unmount();
    expect(gateway.editor).toHaveBeenLastCalledWith('form-1', {
      body: { session_id: sessionId, release: true },
    });
  });

  it('сохраняет ввод между вкладками и предупреждает о потере правок до выхода', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderWorkspace();
    const input = await screen.findByLabelText('Черновое значение');
    await waitFor(() => expect(input).not.toHaveAttribute('readonly'));
    fireEvent.change(input, { target: { value: 'Правка' } });
    expect(screen.getByText('Есть несохранённые изменения')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Версии' }));
    expect(screen.getByRole('button', { name: 'Открыть v1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Изменить тег' })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Поля' }));
    expect(
      screen.getByRole('button', { name: 'Изменить поле' })
    ).toBeDisabled();
    expect(confirm).not.toHaveBeenCalled();
    const back = screen.getByRole('link', { name: 'К мастер-формам' });
    fireEvent.click(back);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'К данным' }));
    expect(input).toBeVisible();
    expect(input).toHaveValue('Правка');
    confirm.mockReturnValue(true);
    fireEvent.click(back);
    expect(
      await screen.findByRole('heading', { name: 'Каталог' })
    ).toBeVisible();
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    ).toBe(true);
  });

  it('показывает доступные узлы, различает версии и считает проекты без дубликатов', async () => {
    const reader = {
      project_id: 'project-1',
      project_name: 'Расчёт',
      node_ui_id: 'n1',
      node_display_name: 'Цены',
      version_number: null,
      dynamic_version: false,
    };
    gateway.get.mockResolvedValue({
      data: {
        ...details,
        readers: [
          reader,
          {
            ...reader,
            node_ui_id: 'n2',
            node_display_name: 'Архив',
            version_number: 1,
          },
          {
            ...reader,
            node_ui_id: 'n3',
            node_display_name: 'Зима',
            version_number: 3,
          },
          {
            ...reader,
            node_ui_id: 'n4',
            node_display_name: 'Период',
            dynamic_version: true,
          },
        ],
      },
    });
    renderWorkspace('/master-forms/form-1?tab=usage');
    const panel = within(
      await screen.findByRole('tabpanel', { name: 'Где используется' })
    );
    expect(panel.getByText(/Показано 1 из 2/)).toBeVisible();
    const row = (name: RegExp) => within(panel.getByRole('row', { name }));
    expect(row(/Цены/).getByRole('link', { name: 'Расчёт' })).toHaveAttribute(
      'href',
      '/project-editor/project-1'
    );
    expect(row(/Цены/).getByText('Активная · v3')).toBeVisible();
    expect(row(/Архив/).getByText('Закреплена · v1')).toBeVisible();
    expect(row(/Зима/).getByText(/Получит правки этой версии/)).toBeVisible();
    expect(row(/Период/).getByText('По выражению')).toBeVisible();
  });

  it('updates metadata and lets the author clear the description', async () => {
    gateway.patch.mockImplementation(async () => {
      const updated = {
        ...details,
        form: { ...details.form, name: 'Товары', description: null },
      };
      gateway.get.mockResolvedValue({ data: updated });
      return { data: updated };
    });
    renderWorkspace();
    const edit = await screen.findByRole('button', {
      name: 'Изменить название и описание',
    });
    await waitFor(() => expect(edit).toBeEnabled());
    fireEvent.click(edit);

    const dialog = screen.getByRole('dialog');
    const name = within(dialog).getByRole('textbox', { name: /Название/ });
    const description = within(dialog).getByRole('textbox', {
      name: 'Описание',
    });
    expect(name).toHaveValue('Справочник');
    expect(description).toHaveValue('Коды товаров');
    fireEvent.change(name, { target: { value: 'Товары' } });
    fireEvent.change(description, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(
      await screen.findByRole('heading', { name: 'Товары' })
    ).toBeVisible();
    expect(gateway.patch).toHaveBeenCalledWith('form-1', {
      body: { name: 'Товары', description: null },
    });
    expect(screen.queryByText('Коды товаров')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
  });

  it('shows a missing form message and a link to the catalog', async () => {
    gateway.get.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'MASTER_FORMS_001',
        message: 'Master form not found',
      })
    );
    renderWorkspace('/master-forms/unknown');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Мастер-форма не найдена.'
    );
    fireEvent.click(screen.getByRole('link', { name: 'К мастер-формам' }));
    expect(
      await screen.findByRole('heading', { name: 'Каталог' })
    ).toBeVisible();
  });
});
