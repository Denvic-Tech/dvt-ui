import { afterEach, expect, it } from 'vitest';

import { setViewerClock } from '@/shared/lib/time';

import { buildDisplayLog, serializeLogs } from './lib';

const log = {
  level: 'INFO',
  service_name: 'worker',
  message: 'Started',
  created_at: '2026-01-05T12:00:00.123456+03:00',
};

afterEach(() => setViewerClock());

it('shows the account clock and keeps microseconds in the UTC copy for both live and historical entries', () => {
  setViewerClock('Europe/Moscow');
  const live = buildDisplayLog(log);
  const history = buildDisplayLog({
    ...log,
    created_at: '2026-01-05T09:00:00.123456Z',
  });
  expect(live.formattedTime).toBe('12:00:00');
  expect(live.formattedTimestamp).toBe(history.formattedTimestamp);
  expect(serializeLogs([live])).toContain('2026-01-05T09:00:00.123456Z');
  expect(serializeLogs([live])).toEqual(serializeLogs([history]));
});
it('preserves an unresolved reading without attaching the viewer zone', () => {
  setViewerClock('Europe/Moscow');
  const row = buildDisplayLog({
    ...log,
    created_at: '2026-01-05T12:00:00.123456',
  });
  expect(row.formattedTimestamp).toContain('пояс неизвестен');
  expect(row.formattedTimestamp).not.toContain('Europe/Moscow');
  expect(serializeLogs([row])).toContain(
    '2026-01-05T12:00:00.123456 (пояс неизвестен)'
  );
});
