import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClockHolds } from './ClockHolds';

const { get, post, runId } = vi.hoisted(() => {
  const get = vi.fn();
  const post = vi.fn();
  const runId = vi.fn(() => ({ resolve: { post } }));
  return { get, post, runId };
});
vi.mock('@/shared/gatewayClient', () => ({
  client: { projects: { scheduler: { clockHolds: { get, runId } } } },
}));
vi.mock('@/shared/ui/time-zone-select', () => ({
  TimeZoneSelect: ({ onChange }: { onChange: (value: string) => void }) => (
    <button onClick={() => onChange('Europe/Moscow')}>Europe/Moscow</button>
  ),
}));

const row = {
  project_id: 'p',
  run_id: 'r',
  reason: 'UNRESOLVED_RETRY_DEADLINE',
  field: 'next_retry_at',
  raw: '2026-01-05T12:00:00.123456',
  attempt_number: 1,
  fingerprint: 'f'.repeat(64),
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe('clock holds', () => {
  it('requires evidence and an explicit offset, preserving microseconds', async () => {
    get
      .mockResolvedValueOnce({ data: [row] })
      .mockResolvedValueOnce({ data: [] });
    post.mockResolvedValueOnce({});
    const onResolved = vi.fn();
    render(
      <ClockHolds projectNames={{ p: 'Pilot' }} onResolved={onResolved} />
    );
    fireEvent.click(await screen.findByText('Уточнить'));
    const submit = screen.getByText('Подтвердить время') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByText('Europe/Moscow'));
    fireEvent.change(screen.getByLabelText('Основание для исправления'), {
      target: { value: 'Verified record' },
    });
    expect(submit.disabled).toBe(true);
    const instant = row.raw + '+03:00';
    fireEvent.change(screen.getByLabelText('Исходное время со смещением'), {
      target: { value: instant },
    });
    fireEvent.click(submit);
    await waitFor(() => expect(onResolved).toHaveBeenCalledTimes(1));
    expect(runId).toHaveBeenCalledWith('r');
    expect(post).toHaveBeenCalledWith(
      {
        body: {
          fingerprint: row.fingerprint,
          instant,
          source_zone: 'Europe/Moscow',
          evidence: 'Verified record',
        },
      },
      { silent: true }
    );
    await waitFor(() => expect(screen.queryByText('Уточнить')).toBeNull());
  });
});
