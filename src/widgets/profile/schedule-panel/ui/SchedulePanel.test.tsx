import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SchedulePanel } from './SchedulePanel';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  scheduler: {
    scheduled: { get: vi.fn() },
    schedule: { post: vi.fn(), projectId: vi.fn() },
    v2: {
      scheduled: { get: vi.fn() },
      capabilities: { get: vi.fn() },
      preview: { post: vi.fn() },
      schedule: { post: vi.fn(), projectId: vi.fn() },
    },
  },
}));
const view = vi.hoisted(() => ({
  supported: false,
  zonedSchedulesEnabled: false,
  zone: 'Europe/Moscow',
  mode: 'instance',
  instanceRevision: 2,
}));
vi.mock('@/shared/gatewayClient', () => ({ client: { projects: api } }));
vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({ user: { role: 'admin' } }),
  normalizeRole: (value: string) => value,
}));
vi.mock('@/entities/user/model/useTimeZone', () => ({
  useTimeZone: () => view,
}));
vi.mock('@/app/notifications', () => ({ useAlert: () => ({}) }));
vi.mock('@/shared/ui/confirm-dialog', () => ({ useConfirmDialog: () => ({}) }));
vi.mock('./ClockHolds', () => ({ ClockHolds: () => null }));

const weekly = { project_id: 'w', cron: '15 8 * * MON', max_retries: 1 };
const custom = { project_id: 'c', cron: '7,37 8-18/2 * * MON-FRI' };
const hourly = { project_id: 'h', cron: '5 * * * *' };
const v2 = api.scheduler.v2;
const features = () => ({
  data: {
    calculation_version: 'v2',
    instance_time_zone: view.zone,
    instance_time_zone_revision: view.instanceRevision,
    zoned_schedules_enabled: view.zonedSchedulesEnabled,
  },
});

beforeEach(() => {
  api.get.mockResolvedValue({
    data: [
      { id: 'w', name: 'Weekly' },
      { id: 'c', name: 'Custom rule' },
      { id: 'h', name: 'Hourly' },
      { id: 'n', name: 'New project' },
    ],
  });
  api.scheduler.scheduled.get.mockResolvedValue({
    data: [weekly, custom, hourly],
  });
  v2.scheduled.get.mockResolvedValue({ data: [] });
  v2.capabilities.get.mockImplementation(features);
  v2.preview.post.mockImplementation(async ({ body }) => ({
    data: {
      ...body,
      preview_token: 'preview',
      next_runs: [],
      skipped_slots: [],
      repeated_slots: [],
    },
  }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  view.supported = view.zonedSchedulesEnabled = false;
  view.zone = 'Europe/Moscow';
  view.instanceRevision = 2;
});

const click = (text: string) => fireEvent.click(screen.getByText(text));
async function edit(name: string) {
  fireEvent.click(
    await screen.findByLabelText('Действия с расписанием ' + name)
  );
  click('Изменить');
  return screen.findByRole('dialog');
}
async function create() {
  await waitFor(() =>
    expect(
      (screen.getByText('Создать запуск') as HTMLButtonElement).disabled
    ).toBe(false)
  );
  click('Создать запуск');
  fireEvent.click(screen.getByLabelText('Проект'));
  const list = await screen.findByRole('menu');
  if (!view.supported) expect(within(list).queryByText('Weekly')).toBeNull();
  click('New project');
}
const createButton = () => screen.getByText('Создать') as HTMLButtonElement;

it('submits untouched midnight UTC on a legacy gateway without replacing another rule', async () => {
  render(<SchedulePanel />);
  await create();
  click('Создать');
  await waitFor(() =>
    expect(api.scheduler.schedule.post).toHaveBeenCalledTimes(1)
  );
  const { body } = api.scheduler.schedule.post.mock.calls[0][0];
  expect(body).toMatchObject({ project_id: 'n', cron: '0 0 * * *' });
  expect(body).not.toHaveProperty('time_zone');
  expect(v2.capabilities.get).not.toHaveBeenCalled();
});

it('keeps custom cron on reopen and resets the grid for an unrelated project', async () => {
  render(<SchedulePanel />);
  await edit('Custom rule');
  fireEvent.change(screen.getByLabelText('CRON'), {
    target: { value: '0 0 1 2 *' },
  });
  click('Отмена');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await edit('Custom rule');
  expect((screen.getByLabelText('CRON') as HTMLInputElement).value).toBe(
    custom.cron
  );
  click('Сохранить изменения');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.scheduler.schedule.projectId).not.toHaveBeenCalled();
  const dialog = await edit('Hourly');
  expect(within(dialog).getByText('05').getAttribute('aria-pressed')).toBe(
    'true'
  );
  expect(screen.queryByLabelText('CRON')).toBeNull();
});

it('sends a narrow legacy retry patch and leaves disabled UTC timing alone', async () => {
  const patch = vi.fn();
  api.scheduler.schedule.projectId.mockReturnValue({ patch });
  api.scheduler.scheduled.get.mockResolvedValue({
    data: [{ ...weekly, disabled: true }],
  });
  render(<SchedulePanel />);
  const dialog = await edit('Weekly');
  fireEvent.change(within(dialog).getAllByRole('spinbutton')[1], {
    target: { value: '30' },
  });
  click('Сохранить изменения');
  await waitFor(() =>
    expect(patch).toHaveBeenCalledWith({ body: { retry_delay_seconds: 30 } })
  );
  fireEvent.click(await screen.findByRole('switch'));
  await waitFor(() =>
    expect(patch).toHaveBeenLastCalledWith({ body: { disabled: false } })
  );
});

it('requires a fresh choice after a default change and blocks a downgrade on a lost response', async () => {
  view.supported = view.zonedSchedulesEnabled = true;
  const panel = render(<SchedulePanel />);
  await create();
  await waitFor(() => expect(createButton().disabled).toBe(false));
  expect(v2.preview.post.mock.calls[0][0].body).toMatchObject({
    time_zone: 'Europe/Moscow',
    instance_revision: '2',
  });
  view.zone = 'Europe/Berlin';
  view.instanceRevision++;
  panel.rerender(<SchedulePanel />);
  const choose = await screen.findByText('DVT · Europe/Berlin');
  expect(createButton().disabled).toBe(true);
  fireEvent.click(choose);
  await waitFor(() => expect(createButton().disabled).toBe(false));
  v2.schedule.post.mockRejectedValueOnce(new Error('lost response'));
  v2.scheduled.get.mockResolvedValue({
    data: [
      {
        project_id: 'n',
        cron: '0 0 * * *',
        time_zone: 'Europe/Berlin',
        row_version: 1,
      },
    ],
  });
  click('Создать');
  await screen.findByText('Загрузить сохранённое');
  expect(v2.schedule.post.mock.calls[0][0].body).toMatchObject({
    project_id: 'n',
    time_zone: 'Europe/Berlin',
    instance_revision: '3',
    preview_token: 'preview',
  });
  expect(createButton().disabled).toBe(true);
  view.supported = view.zonedSchedulesEnabled = false;
  panel.rerender(<SchedulePanel />);
  await waitFor(() => expect(api.scheduler.scheduled.get).toHaveBeenCalled());
  fireEvent.click(createButton());
  expect(api.scheduler.schedule.post).not.toHaveBeenCalled();
  expect(v2.schedule.post).toHaveBeenCalledTimes(1);
});
