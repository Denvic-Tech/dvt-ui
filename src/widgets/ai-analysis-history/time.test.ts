import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { setViewerClock } from '@/shared/lib/time';

import { formatAnalysisRelativeTime } from './helpers';
import { useElapsedTime } from './useElapsedTime';

afterEach(() => {
  cleanup();
  setViewerClock();
});

it('does not calculate duration from unresolved history', () => {
  const unknown = '2026-01-05T12:00:00';
  const { result } = renderHook(() => useElapsedTime(unknown, true));
  expect(result.current).toBe('Пояс неизвестен');
  expect(formatAnalysisRelativeTime(unknown)).toContain('пояс неизвестен');
});
it('uses the sampled clock even with a skewed device clock', () => {
  setViewerClock('Europe/Moscow', '2026-01-05T09:01:05Z');
  const { result } = renderHook(() =>
    useElapsedTime('2026-01-05T12:00:00+03:00', true)
  );
  expect(result.current).toBe('1:05');
});
