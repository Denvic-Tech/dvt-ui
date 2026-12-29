import { afterEach, expect, it } from 'vitest';

import {
  calendarDay,
  displayTime,
  instantMs,
  logStamp,
  serverNow,
  setViewerClock,
  startOfCalendarDay,
} from './time';

afterEach(() => setViewerClock());
it('separates ambiguous legacy readings from instants', () => {
  setViewerClock('Europe/Moscow');
  expect(displayTime('2026-01-05T09:00:00Z')).toContain('12:00');
  expect(logStamp('2026-01-05T12:00:00+03:00')).toBe(
    '2026-01-05T09:00:00.000Z'
  );
  expect(logStamp('2026-01-05T09:00:00')).toContain('пояс неизвестен');
  expect(instantMs('2026-01-05')).toBeNaN();
});
it('uses the server clock and clears a previous session', () => {
  setViewerClock('UTC', '2000-01-01T00:00:00Z');
  expect(Math.abs(serverNow() - Date.UTC(2000, 0, 1))).toBeLessThan(1000);
  setViewerClock();
  expect(Math.abs(serverNow() - Date.now())).toBeLessThan(50);
});
it.each([
  ['2026-03-29', 23],
  ['2026-10-25', 25],
])('measures calendar day %s in Berlin', (date, hours) => {
  const day = calendarDay(Date.parse(date + 'T12:00:00Z'), 'Europe/Berlin');
  expect(
    startOfCalendarDay(day + 1, 'Europe/Berlin') -
      startOfCalendarDay(day, 'Europe/Berlin')
  ).toBe(hours * 3600);
});
