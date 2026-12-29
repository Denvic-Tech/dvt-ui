import dayjs from 'dayjs';
import { expect, it } from 'vitest';

import { isTokenExpiryValid, resolveTokenExpiresAt } from './tokenExpiryForm';

it.each([
  ['2026-03-29', '2026-03-29T22:00Z'],
  ['2026-10-25', '2026-10-25T23:00Z'],
])('valid through the entire %s in Berlin', (date, end) => {
  const form = {
    expiryMode: 'date' as const,
    expiryDate: dayjs(date),
    expiryZone: 'Europe/Berlin',
  };
  expect(resolveTokenExpiresAt(form)).toBe(Date.parse(end) / 1000);
  expect(isTokenExpiryValid(form, dayjs(end))).toBe(false);
});
it('rejects a missing date instead of issuing an unlimited token', () => {
  const form = {
    expiryMode: 'date' as const,
    expiryDate: dayjs('2011-12-30'),
    expiryZone: 'Pacific/Apia',
  };
  expect(isTokenExpiryValid(form, dayjs('2011-12-20'))).toBe(false);
  expect(() => resolveTokenExpiresAt(form)).toThrow();
});

it('keeps the intended local hour for calendar presets and handles leap days', () => {
  const preset = {
    expiryZone: 'Europe/Berlin',
    expiryDate: null,
    chosenAt: Date.parse('2026-03-10T08:00:00Z'),
  };
  expect(resolveTokenExpiresAt({ ...preset, expiryMode: '30d' })).toBe(
    Date.parse('2026-04-09T07:00:00Z') / 1000
  );
  expect(
    resolveTokenExpiresAt({
      ...preset,
      expiryMode: '1y',
      chosenAt: Date.parse('2024-02-29T08:00Z'),
    })
  ).toBe(Date.parse('2025-02-28T08:00Z') / 1000);
  expect(resolveTokenExpiresAt({ ...preset, expiryMode: 'never' })).toBeNull();
});

it.each([
  // Device New York observes a gap on 8 March. Berlin does not.
  ['2026-03-08T01:30Z', '2026-04-07T00:30Z'],
  ['2026-02-06T01:30Z', '2026-03-08T01:30Z'],
  // Berlin gap shifts forward by the gap, fold chooses the earlier reading.
  ['2026-02-27T01:30Z', '2026-03-29T01:30Z'],
  ['2026-09-25T00:30Z', '2026-10-25T00:30Z'],
])(
  'keeps Berlin calendar presets independent of the device at %s',
  (source, expected) => {
    expect(
      resolveTokenExpiresAt({
        expiryMode: '30d',
        expiryZone: 'Europe/Berlin',
        expiryDate: null,
        chosenAt: Date.parse(source),
      })
    ).toBe(Date.parse(expected) / 1000);
  }
);

it('rejects a calendar preset landing on a skipped date', () => {
  expect(() =>
    resolveTokenExpiresAt({
      expiryMode: '30d',
      expiryZone: 'Pacific/Apia',
      expiryDate: null,
      chosenAt: Date.parse('2011-11-30T22:00Z'),
    })
  ).toThrow();
});
