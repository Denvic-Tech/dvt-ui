import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  appSettingsApi,
  type AppSettingsDefinition,
  appSettingsReducer,
} from '@/entities/config/app-settings';
import { deploymentApi } from '@/entities/config/app-settings/api/deploymentApi';

import type {
  DeploymentConfig,
  SettingsOperation,
} from '@/shared/gatewayClient';

import SettingsPage from '..';

const user = vi.hoisted(() => ({
  role: 'superadmin',
  permissions: ['system'],
  email: 'operator@example.com',
}));
vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({ user, loading: false }),
  normalizeRole: (role: string) => role,
}));
vi.mock('@/widgets/profile/system-update-panel', () => ({
  OperatorUpdatePanel: () => <div>Обновления</div>,
}));

const field = (
  key: string,
  section: string,
  type: string,
  extra: Partial<AppSettingsDefinition> = {}
): AppSettingsDefinition => ({
  key,
  name: key,
  namespace: key.split('.')[0],
  value_type: { type },
  nullable: false,
  runtime_editable: true,
  required: false,
  secret: false,
  bootstrap: false,
  read_env: false,
  setup_type: 'text',
  superadmin_only: true,
  section,
  ...extra,
});
const definitions = [
  field('runtime.max_task_duration_sec', 'execution', 'integer', {
    ge: 1,
    nullable: true,
    keywords: ['timeout'],
  }),
  field('runtime.oom_guard', 'execution', 'object', { keywords: ['OOM'] }),
  field('master_forms.max_rows_per_form', 'general', 'integer', { ge: 100 }),
  field('ai_mcp.enabled', 'ai', 'boolean'),
  field('ai_mcp.skills_fetch_enabled', 'ai', 'boolean'),
  field('ai_mcp.skills_fetch_interval_sec', 'ai', 'integer', { ge: 3600 }),
  field('dcc.password', 'integrations', 'string', {
    secret: true,
    nullable: true,
  }),
  field('dcc.username', 'integrations', 'string', { nullable: true }),
];
const settings = {
  dcc: { password: '**********', username: 'private-user' },
  ai_mcp: {
    enabled: false,
    skills_fetch_enabled: true,
    skills_fetch_interval_sec: 3600,
  },
  runtime: { max_task_duration_sec: 60 },
  master_forms: { max_rows_per_form: 500 },
};
const config: DeploymentConfig = {
  network: {
    bindings: [{ address: '192.168.0.5', port: 80 }],
    public_urls: ['https://dvt.example.com'],
  },
  workers: { count: 2, cpu_limit: null, memory_mib: null },
};
const state = {
  config,
  revision: 'current',
  interfaces: [{ name: 'LAN', address: '192.168.0.5' }],
};
const after = { ...config, workers: { ...config.workers, count: 4 } };
const op: SettingsOperation = {
  group: 'workers',
  stage: 'succeeded',
  id: 'op1',
  created_at: new Date().toISOString(),
  actor: 'operator',
  before: config,
  after,
};

function open(path = '/settings') {
  const store = configureStore({
    reducer: { appSettings: appSettingsReducer },
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Link to='/'>Выйти из настроек</Link>
        <Routes>
          <Route path='/settings/*' element={<SettingsPage />} />
          <Route path='/' element={<div>Главная</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return store;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const change = (elem: HTMLElement, value: string) =>
  fireEvent.change(elem, { target: { value } });
beforeEach(() => {
  user.role = 'superadmin';
  user.permissions = ['system'];
  vi.spyOn(deploymentApi, 'read').mockResolvedValue(state);
  vi.spyOn(deploymentApi, 'preview').mockResolvedValue({
    before: config,
    after,
    services: ['task-worker'],
    wait_for_tasks: false,
    warnings: ['network_drift'],
  });
  vi.spyOn(deploymentApi, 'apply').mockResolvedValue(op);
  vi.spyOn(appSettingsApi, 'definitions').mockResolvedValue(definitions);
  vi.spyOn(appSettingsApi, 'get').mockResolvedValue(settings);
  vi.spyOn(appSettingsApi, 'upsert').mockResolvedValue(settings);
  vi.spyOn(appSettingsApi, 'allHistory').mockResolvedValue([]);
});

describe('Настройки DVT', () => {
  it.each(['admin', 'user'])('не загружает данные для роли %s', async role => {
    user.role = role;
    user.permissions = [];
    open('/settings/integrations');
    expect(await screen.findByText('Главная')).toBeInTheDocument();
    expect(appSettingsApi.get).not.toHaveBeenCalled();
    expect(deploymentApi.read).not.toHaveBeenCalled();
  });
  it('отделяет проверку воркеров от применения и сохраняет посторонние правки', async () => {
    open();
    change(await screen.findByLabelText('Порт 1'), '8080');
    const search = screen.getByRole('searchbox');
    change(search, 'replicas');
    fireEvent.keyDown(search, { key: 'Enter' });
    const count = screen.getByLabelText('Количество воркеров');
    expect(count).toHaveFocus();
    expect(count).toHaveValue('2');
    change(count, '1');
    expect(screen.getByText(/При одном воркере/)).toBeInTheDocument();
    change(count, '4');
    fireEvent.click(button('Проверить изменения'));
    const apply = await screen.findByRole('button', { name: 'Применить' });
    const body = {
      workers: after.workers,
      revision: 'current',
      reconcile: false,
    };
    expect(
      screen.getByText(/Локальные изменения сети сохранятся/)
    ).toBeInTheDocument();
    expect(deploymentApi.preview).toHaveBeenCalledWith(body);
    expect(deploymentApi.apply).not.toHaveBeenCalled();
    vi.mocked(deploymentApi.read).mockResolvedValue({
      ...state,
      config: after,
      history: [op],
      revision: 'new',
    });
    fireEvent.click(apply);
    fireEvent.click(apply);
    expect(deploymentApi.apply).toHaveBeenCalledTimes(1);
    expect(deploymentApi.apply).toHaveBeenCalledWith(
      body,
      expect.stringMatching(/^[\da-f-]{36}$/)
    );
    expect(
      await screen.findByText(/применены и проверены/)
    ).toBeInTheDocument();
    fireEvent.click(button(/^Сеть/));
    expect(screen.getByLabelText('Порт 1')).toHaveValue('8080');
    fireEvent.click(button(/Отменить изменение · Порт 1/));
    expect(screen.getByLabelText('Порт 1')).toHaveValue('80');
    expect(button('Проверить изменения')).toBeDisabled();
  });
  it('использует тот же ключ при повторной отправке после обрыва связи', async () => {
    vi.mocked(deploymentApi.apply).mockRejectedValueOnce(new Error('timeout'));
    open('/settings/execution');
    change(await screen.findByLabelText('Количество воркеров'), '4');
    fireEvent.click(button('Проверить изменения'));
    fireEvent.click(await screen.findByRole('button', { name: 'Применить' }));
    const retry = await screen.findByRole('button', {
      name: 'Повторить запрос',
    });
    await waitFor(() => expect(retry).toBeEnabled());
    fireEvent.click(retry);
    await screen.findByText(/применены и проверены/);
    const calls = vi.mocked(deploymentApi.apply).mock.calls;
    expect(calls[1]).toEqual(calls[0]);
  });
  it('применяет только явное согласование расхождения на хосте', async () => {
    vi.mocked(deploymentApi.read).mockResolvedValue({
      ...state,
      observed: {
        ...after,
        network: {
          ...after.network,
          bindings: [{ address: '127.0.0.1', port: 8080 }],
        },
      },
    });
    open('/settings/execution');
    const count = await screen.findByLabelText('Количество воркеров');
    change(count, '3');
    expect(screen.getByText(/После применения останутся/)).toBeInTheDocument();
    expect(button('Проверить изменения')).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button('Проверить изменения'));
    await screen.findByRole('dialog');
    expect(deploymentApi.preview).toHaveBeenCalledWith(
      expect.objectContaining({ reconcile: true })
    );
  });
  it('возобновляет наблюдение и позволяет отменить ожидание', async () => {
    vi.mocked(deploymentApi.read).mockResolvedValueOnce({
      ...state,
      active: { ...op, stage: 'waiting' },
    });
    vi.spyOn(deploymentApi, 'action').mockResolvedValue({
      ...op,
      stage: 'cancelled',
    });
    open();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Отменить ожидание' })
    );
    expect(deploymentApi.action).toHaveBeenCalledWith(op.id, 'cancel');
    expect(await screen.findByText(/Операция отменена/)).toBeInTheDocument();
  });
  it.each([true, false])(
    'проверяет основной адрес перед подтверждением · совпадение %s',
    async same => {
      const origin = same ? window.location.origin : 'https://next.example.com';
      vi.mocked(deploymentApi.read).mockResolvedValue({
        ...state,
        active: {
          ...op,
          group: 'network',
          stage: 'confirming',
          after: {
            ...config,
            network: { ...config.network, public_urls: [origin] },
          },
        },
      });
      open();
      const link = await screen.findByRole('link', { name: /в новой вкладке/ });
      expect(link).toHaveAttribute('href', origin + '/settings/network');
      expect(
        !!screen.queryByRole('button', { name: 'Подтвердить доступ' })
      ).toBe(same);
    }
  );
  it('ограничивает отправку выбранной политикой, допускает сброс таймаута и предупреждает об уходе', async () => {
    vi.mocked(deploymentApi.read).mockRejectedValue(new Error('offline'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    open('/settings/general');
    change(await screen.findByLabelText('Лимит строк мастер-формы'), '700');
    fireEvent.click(screen.getByText('Выйти из настроек'));
    expect(confirm).toHaveBeenCalledOnce();
    const search = screen.getByRole('searchbox');
    change(search, 'timeout');
    fireEvent.keyDown(search, { key: 'Enter' });
    const duration = screen.getByLabelText('Максимальное время задачи');
    expect(duration).toHaveFocus();
    change(duration, '1.5');
    expect(button('Сохранить')).toBeDisabled();
    change(duration, '');
    fireEvent.click(button('Сохранить'));
    expect(appSettingsApi.upsert).toHaveBeenCalledWith({
      runtime: { max_task_duration_sec: null },
    });
    await screen.findByText('Сохранено');
    fireEvent.click(button(/^Общие/));
    expect(screen.getByLabelText('Лимит строк мастер-формы')).toHaveValue(
      '700'
    );
  });
  it('не ищет по значениям, не пересылает маску и удаляет пароль только явно', async () => {
    const store = open('/settings/integrations');
    const password = await screen.findByLabelText('Пароль');
    expect(password).toHaveValue('');
    change(password, 'example-secret');
    fireEvent.click(button('Показать пароль'));
    expect(password).toHaveAttribute('type', 'text');
    expect(JSON.stringify(store.getState())).not.toContain('example-secret');
    const search = screen.getByRole('searchbox');
    change(search, 'example-secret');
    expect(screen.getByText('Совпадений нет')).toBeInTheDocument();
    change(search, 'private-user');
    expect(screen.getByText('Совпадений нет')).toBeInTheDocument();
    change(password, '');
    change(screen.getByLabelText('Пользователь'), 'new');
    fireEvent.click(button('Сохранить'));
    await screen.findByText('Сохранено');
    expect(appSettingsApi.upsert).toHaveBeenCalledWith({
      dcc: { username: 'new' },
    });
    fireEvent.click(button('Удалить пароль'));
    fireEvent.click(button('Сохранить'));
    await screen.findByText('Сохранено');
    expect(appSettingsApi.upsert).toHaveBeenLastCalledWith({
      dcc: { password: null },
    });
  });
  it('сохраняет зависимости полей MCP и проверяет минимальный интервал', async () => {
    open('/settings/ai');
    const toggle = await screen.findByRole('switch', {
      name: 'MCP-сервер для AI-агентов',
    });
    const fetch = screen.getByRole('switch', {
      name: 'Загрузка навыков агентов',
    });
    const interval = screen.getByLabelText('Интервал проверки навыков');
    expect(fetch).toBeDisabled();
    expect(interval).toBeDisabled();
    fireEvent.click(toggle);
    expect(interval).toBeEnabled();
    fireEvent.click(fetch);
    expect(interval).toBeDisabled();
    fireEvent.click(fetch);
    change(interval, '300');
    expect(button('Сохранить')).toBeDisabled();
    change(interval, '7200');
    fireEvent.click(button('Сохранить'));
    await screen.findByText('Сохранено');
    expect(appSettingsApi.upsert).toHaveBeenCalledWith({
      ai_mcp: { enabled: true, skills_fetch_interval_sec: 7200 },
    });
  });
  it('скрывает секреты журнала и возвращает старое значение только в черновик', async () => {
    vi.mocked(appSettingsApi.allHistory).mockResolvedValue([
      {
        key: 'dcc.password',
        old_value: 'test-old',
        new_value: 'test-new',
        changed_at: op.created_at,
      },
      {
        key: 'master_forms.max_rows_per_form',
        old_value: 250,
        new_value: 500,
        changed_at: op.created_at,
      },
    ]);
    open('/settings/history');
    const restore = await screen.findByRole('button', {
      name: 'Загрузить прежнее значение',
    });
    expect(document.body.textContent).not.toMatch(/test-old|test-new/);
    fireEvent.click(restore);
    expect(screen.getByLabelText('Лимит строк мастер-формы')).toHaveValue(
      '250'
    );
    expect(appSettingsApi.upsert).not.toHaveBeenCalled();
  });
});
