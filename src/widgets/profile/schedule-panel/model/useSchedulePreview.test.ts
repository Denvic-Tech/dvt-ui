import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { useSchedulePreview } from './useSchedulePreview';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/gatewayClient', () => ({
  client: { projects: { scheduler: { v2: { preview: { post } } } } },
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  post.mockReset();
});
it('never reuses a preview from the previous zone or a stale response', async () => {
  vi.useFakeTimers();
  let resolve!: (v: unknown) => void;
  post
    .mockReturnValueOnce(
      new Promise(r => {
        resolve = r;
      })
    )
    .mockResolvedValueOnce({ data: { preview_token: 'new' } });
  const { result, rerender } = renderHook(
    (time_zone: string) =>
      useSchedulePreview({ project_id: 'p', cron: '0 9 * * *', time_zone }),
    { initialProps: 'UTC' }
  );
  await act(() => vi.advanceTimersByTimeAsync(301));
  rerender('Europe/Moscow');
  expect(result.current).toBeUndefined();
  await act(() => vi.advanceTimersByTimeAsync(301));
  await act(async () => {
    resolve({ data: { preview_token: 'old' } });
  });
  expect(result.current?.preview?.preview_token).toBe('new');
  rerender('Europe/Berlin');
  expect(result.current).toBeUndefined();
});
