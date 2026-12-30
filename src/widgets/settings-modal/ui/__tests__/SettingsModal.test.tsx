import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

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
import { useSettingsLink } from '@/shared/lib/settings-modal';

import { SettingsModalHost } from '../SettingsModalHost';

const user = vi.hoisted(() => ({
  role: 'superadmin',
  permissions: ['system'],
  email: 'operator@example.com',
}));
vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({ user, loading: false }),
}));
vi.mock('@/widgets/profile/system-update-panel', () => ({
  OperatorUpdatePanel: () => <div>Обновления</div>,
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true }),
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
  interfaces: [
    { name: 'LAN', address: '192.168.0.5' },
    { name: 'VPN', address: '10.8.0.2' },
  ],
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

function Page() {
  const { pathname, search, hash } = useLocation();
  const link = useSettingsLink('ai');
  return (
    <>
      <output>{pathname + search + hash}</output>
      <Link {...link}>Открыть настройки</Link>
    </>
  );
}
function open(hash = '#settings', path = '/project-editor/p1?tab=2') {
  const store = configureStore({
    reducer: { appSettings: appSettingsReducer },
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path + hash]}>
        <Routes>
          <Route path='*' element={<Page />} />
        </Routes>
        <SettingsModalHost />
      </MemoryRouter>
    </Provider>
  );
  return store;
}
// The page under the window is hidden from the accessibility tree.
const address = () => document.querySelector('output')?.textContent;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const findButton = (name: string | RegExp) =>
  screen.findByRole('button', { name });
const change = (elem: HTMLElement, value: string) =>
  fireEvent.change(elem, { target: { value } });
const pick = async (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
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

// Whole scenarios over the full window are slow on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

describe('Окно настроек', () => {
  it.each(['admin', 'user', 'superadmin'])(
    'без права system не загружает данные для роли %s',
    role => {
      user.role = role;
      user.permissions = [];
      open('#settings/integrations');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(appSettingsApi.get).not.toHaveBeenCalled();
      expect(deploymentApi.read).not.toHaveBeenCalled();
    }
  );
  it('показывает настройки часового пояса DVT в новом окне', async () => {
    vi.mocked(appSettingsApi.definitions).mockResolvedValue([
      field('runtime.time_zone', 'general', 'string'),
      field('runtime.zoned_schedules_enabled', 'general', 'boolean'),
    ]);
    vi.mocked(appSettingsApi.get).mockResolvedValue({
      runtime: { time_zone: 'Asia/Tokyo', zoned_schedules_enabled: true },
    });
    open('#settings/general');
    expect(
      await screen.findByRole('combobox', { name: 'Часовой пояс' })
    ).toHaveValue('Asia/Tokyo');
    expect(
      screen.getByRole('switch', { name: 'Расписания в местном времени' })
    ).toBeChecked();
  });
  it('открывается поверх любой страницы и возвращает на неё', async () => {
    open('');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Открыть настройки'));
    await screen.findByRole('dialog', { name: 'Настройки' });
    expect(address()).toBe('/project-editor/p1?tab=2#settings/ai');
    fireEvent.click(button('История'));
    expect(address()).toBe('/project-editor/p1?tab=2#settings/history');
    fireEvent.click(button('Закрыть настройки'));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(address()).toBe('/project-editor/p1?tab=2');
  });
  it('не передаёт нажатия клавиш странице под окном', async () => {
    const onKeyDown = vi.fn();
    document.addEventListener('keydown', onKeyDown);
    onTestFinished(() => document.removeEventListener('keydown', onKeyDown));
    open();
    fireEvent.keyDown(await findButton('Сеть'), { key: 'Backspace' });
    expect(onKeyDown).not.toHaveBeenCalled();
  });
  it('спрашивает о закрытии только при несохранённых изменениях', async () => {
    open('#settings/general');
    change(await screen.findByLabelText('Лимит строк мастер-формы'), '700');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(
      await screen.findByText('Пропадут изменения: «Общие».')
    ).toBeInTheDocument();
    fireEvent.click(button('Продолжить'));
    await waitFor(() =>
      expect(screen.queryByText(/Пропадут изменения/)).not.toBeInTheDocument()
    );
    expect(screen.getByLabelText('Лимит строк мастер-формы')).toHaveValue(
      '700'
    );
    fireEvent.click(button('Закрыть настройки'));
    fireEvent.click(await findButton('Закрыть'));
    await waitFor(() => expect(address()).toBe('/project-editor/p1?tab=2'));
    expect(appSettingsApi.upsert).not.toHaveBeenCalled();
  });
  it('отделяет проверку воркеров от применения и сохраняет посторонние правки', async () => {
    open('#settings/network');
    change(await screen.findByLabelText('Порт'), '8080');
    const search = screen.getByRole('searchbox');
    change(search, 'replicas');
    fireEvent.keyDown(search, { key: 'Enter' });
    const count = await screen.findByLabelText('Количество воркеров');
    expect(count).toHaveFocus();
    expect(count).toHaveValue('2');
    change(count, '1');
    expect(screen.getByText(/При одном воркере/)).toBeInTheDocument();
    change(count, '4');
    fireEvent.click(button('Проверить изменения'));
    const apply = await findButton('Применить');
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
    expect(await screen.findByText('Применено')).toBeInTheDocument();
    fireEvent.click(await findButton(/^Сеть/));
    expect(await screen.findByLabelText('Порт')).toHaveValue('8080');
    fireEvent.click(button('Вернуть Порт: 80'));
    expect(screen.getByLabelText('Порт')).toHaveValue('80');
    expect(
      screen.queryByRole('button', { name: 'Проверить изменения' })
    ).not.toBeInTheDocument();
  });
  it('добавляет, меняет и удаляет другие адреса и сети', async () => {
    open('#settings/network');
    fireEvent.click(await findButton('Добавить адрес'));
    fireEvent.click(button('Добавить'));
    expect(screen.getByRole('alert')).toHaveTextContent(/без пути/);
    const url = screen.getByRole('textbox', { name: 'Адрес' });
    change(url, 'http://10.8.0.2:8080');
    fireEvent.keyDown(url, { key: 'Enter' });
    expect(
      await screen.findByText('Порт 8080 на 10.8.0.2 не открыт')
    ).toBeInTheDocument();

    await waitFor(() => button('Добавить сеть'));
    fireEvent.click(button('Добавить сеть'));
    // A network that is not used yet is offered first.
    expect(screen.getByRole('combobox', { name: 'Сеть' })).toHaveTextContent(
      'VPN · 10.8.0.2'
    );
    change(screen.getByRole('textbox', { name: 'Порт' }), '8080');
    fireEvent.click(button('Добавить'));
    const chip = await findButton('VPN 10.8.0.2, порт 8080');
    expect(screen.queryByText(/не открыт/)).not.toBeInTheDocument();
    fireEvent.click(chip);
    change(screen.getByRole('textbox', { name: 'Порт' }), '9090');
    fireEvent.click(button('Готово'));
    fireEvent.click(await findButton('Удалить адрес http://10.8.0.2:8080'));
    await pick('Сеть', 'Все сети');
    expect(screen.getByText(/из внешних сетей/)).toBeInTheDocument();

    fireEvent.click(await findButton('Проверить изменения'));
    await waitFor(() =>
      expect(deploymentApi.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          network: {
            public_urls: config.network.public_urls,
            bindings: [
              { address: '0.0.0.0', port: 80 },
              { address: '10.8.0.2', port: 9090 },
            ],
          },
        })
      )
    );
  });
  it('использует тот же ключ при повторной отправке после обрыва связи', async () => {
    vi.mocked(deploymentApi.apply).mockRejectedValueOnce(new Error('timeout'));
    open('#settings/workers');
    change(await screen.findByLabelText('Количество воркеров'), '4');
    fireEvent.click(button('Проверить изменения'));
    fireEvent.click(await findButton('Применить'));
    const retry = await findButton('Повторить запрос');
    await waitFor(() => expect(retry).toBeEnabled());
    fireEvent.click(retry);
    await screen.findByText('Применено');
    const calls = vi.mocked(deploymentApi.apply).mock.calls;
    expect(calls[1]).toEqual(calls[0]);
  });
  it('применяет только явное согласование расхождения на сервере', async () => {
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
    open('#settings/workers');
    const count = await screen.findByLabelText('Количество воркеров');
    change(count, '3');
    expect(
      screen.getByText(/останутся локальные изменения/)
    ).toBeInTheDocument();
    expect(button('Проверить изменения')).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(button('Проверить изменения'));
    await findButton('Применить');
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
    fireEvent.click(await findButton('Отменить ожидание'));
    expect(deploymentApi.action).toHaveBeenCalledWith(op.id, 'cancel');
    expect(await screen.findByText('Ожидание отменено')).toBeInTheDocument();
  });
  it.each([true, false])(
    'даёт подтвердить доступ только с нового адреса · совпадение %s',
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
      open('#settings/network');
      await screen.findByText('Подтвердите доступ');
      expect(!!screen.queryByRole('button', { name: 'Подтвердить' })).toBe(
        same
      );
      const link = screen.queryByRole('link', { name: 'Открыть новый адрес' });
      if (same) expect(link).toBeNull();
      else expect(link).toHaveAttribute('href', origin + '/settings/network');
      expect(screen.getByLabelText('Порт')).toBeDisabled();
    }
  );
  it('показывает недоступность менеджера и повторяет запрос', async () => {
    vi.mocked(deploymentApi.read).mockRejectedValueOnce(new Error('offline'));
    open('#settings/workers');
    expect(
      await screen.findByText('Менеджер установки не подключён')
    ).toBeInTheDocument();
    fireEvent.click(button('Повторить'));
    expect(
      await screen.findByLabelText('Количество воркеров')
    ).toBeInTheDocument();
  });
  it('сохраняет один раздел, не трогая правки в другом', async () => {
    vi.mocked(deploymentApi.read).mockRejectedValue(new Error('offline'));
    open('#settings/general');
    change(await screen.findByLabelText('Лимит строк мастер-формы'), '700');
    const search = screen.getByRole('searchbox');
    change(search, 'timeout');
    fireEvent.keyDown(search, { key: 'Enter' });
    const duration = await screen.findByLabelText('Максимальное время задачи');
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
    const store = open('#settings/integrations');
    const password = await screen.findByLabelText('Пароль DCC');
    expect(password).toHaveValue('');
    change(password, 'example-secret');
    fireEvent.click(button('Показать пароль'));
    expect(password).toHaveAttribute('type', 'text');
    expect(JSON.stringify(store.getState())).not.toContain('example-secret');
    const search = screen.getByRole('searchbox');
    change(search, 'example-secret');
    expect(screen.getByText('Ничего не найдено')).toBeInTheDocument();
    change(search, 'private-user');
    expect(screen.getByText('Ничего не найдено')).toBeInTheDocument();
    change(search, '');
    change(password, '');
    change(screen.getByLabelText('Пользователь DCC'), 'new');
    fireEvent.click(button('Сохранить'));
    await screen.findByText('Сохранено');
    expect(appSettingsApi.upsert).toHaveBeenCalledWith({
      dcc: { username: 'new' },
    });
    fireEvent.click(button('Удалить пароль'));
    fireEvent.click(button('Сохранить'));
    await waitFor(() =>
      expect(appSettingsApi.upsert).toHaveBeenLastCalledWith({
        dcc: { password: null },
      })
    );
  });
  it('сохраняет зависимости полей MCP и проверяет минимальный интервал', async () => {
    open('#settings/ai');
    const toggle = await screen.findByRole('switch', { name: 'MCP-сервер' });
    const fetch = screen.getByRole('switch', { name: 'Загрузка навыков' });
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
    expect(screen.getByText('Раз в 2 ч. Не чаще раза в час')).toBeVisible();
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
    open('#settings/history');
    const restore = await findButton('Вернуть · Лимит строк мастер-формы');
    expect(document.body.textContent).not.toMatch(/test-old|test-new/);
    expect(button('Заменить · Пароль DCC')).toBeEnabled();
    fireEvent.click(restore);
    expect(
      await screen.findByLabelText('Лимит строк мастер-формы')
    ).toHaveValue('250');
    expect(appSettingsApi.upsert).not.toHaveBeenCalled();
  });
  it('не предлагает вернуть изменение, которое не вступило в силу', async () => {
    vi.mocked(deploymentApi.read).mockResolvedValue({
      ...state,
      history: [op, { ...op, id: 'op2', stage: 'rolled_back' }],
    });
    open('#settings/history');
    expect(
      await screen.findByText('Вернулись прежние настройки')
    ).toBeInTheDocument();
    fireEvent.click(button('Вернуть · Количество воркеров'));
    expect(
      await screen.findByLabelText('Количество воркеров')
    ).toBeInTheDocument();
  });
});
