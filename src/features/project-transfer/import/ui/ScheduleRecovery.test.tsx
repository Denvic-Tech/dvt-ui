import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ScheduleRecovery } from './ScheduleRecovery';

const endpoints = vi.hoisted(() => ({
  scheduled: { get: vi.fn() },
  preview: { post: vi.fn() },
  schedule: { post: vi.fn() },
}));

vi.mock('@/shared/gatewayClient', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/gatewayClient')>()),
  client: { projects: { scheduler: { v2: endpoints } } },
}));

const issue = {
  code: 'schedule_import_failed' as const,
  message: 'Schedule not applied',
  details: {
    project_id: 'target',
    schedule: {
      cron: '15 8 * * MON',
      time_zone: 'Europe/Moscow',
      disabled: true,
      max_retries: 3,
    },
  },
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('rechecks the destination and confirms the forecast before retrying a disabled schedule', async () => {
  endpoints.scheduled.get.mockResolvedValue({ data: [] });
  endpoints.preview.post.mockResolvedValue({
    data: {
      preview_token: 'forecast',
      next_runs: [
        { planned_at: '2027-01-04T05:15:00Z', local_time: '2027-01-04 08:15' },
      ],
    },
  });
  endpoints.schedule.post.mockResolvedValue({ data: {} });
  render(<ScheduleRecovery issue={issue} />);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('2027-01-04 08:15');
  expect(endpoints.schedule.post).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Сохранить отключённым' })
  );
  await screen.findByText('Расписание сохранено');
  expect(endpoints.scheduled.get).toHaveBeenCalledTimes(2);
  const { body } = endpoints.schedule.post.mock.calls[0][0];
  expect(body).toMatchObject({
    ...issue.details.schedule,
    project_id: 'target',
    preview_token: 'forecast',
  });
  expect(body).not.toHaveProperty('expected_row_version');
});

it('never overwrites a rule created between preview and retry', async () => {
  endpoints.scheduled.get
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValueOnce({
      data: [{ project_id: 'target', cron: '0 9 * * *', time_zone: 'UTC' }],
    });
  endpoints.preview.post.mockResolvedValue({
    data: { preview_token: 'forecast', next_runs: [] },
  });
  render(<ScheduleRecovery issue={issue} />);
  fireEvent.click(screen.getByRole('button'));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Сохранить отключённым' })
  );
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toContain('0 9 * * * · UTC')
  );
  expect(endpoints.schedule.post).not.toHaveBeenCalled();
});
