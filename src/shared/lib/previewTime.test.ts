import { afterEach, expect, it } from 'vitest';

import { previewTime } from './previewTime';
import { setViewerClock } from './time';

afterEach(() => setViewerClock());
it('uses the viewer clock only for instants', () => {
  setViewerClock('America/New_York');
  expect(previewTime('2026-01-05')).toBe('2026-01-05');
  expect(
    previewTime('2026-01-05T00:00:00.000', {
      kind: 'scalar',
      name: 'date32[day]',
    })
  ).toBe('2026-01-05');
  expect(previewTime('2026-01-05T00:30:00.123')).toBe(
    '2026-01-05T00:30:00.123'
  );
  expect(previewTime('2026-01-05T00:30:00.123Z')).toContain('19:30:00');
  expect(previewTime('2026-01-05T00:30:00.123Z')).toContain('GMT-5');
  expect(previewTime('2026-01-05T00:30:00.123456789Z')).toMatch(
    /19:30:00[.,]123456789/
  );
  expect(previewTime('2026-01-05T00:30:00.123456Z', null, 'UTC')).toMatch(
    /00:30:00[.,]123456/
  );
  expect(previewTime(null)).toBeNull();
});

it('uses explicit Arrow units and preserves ambiguous numbers', () => {
  setViewerClock('America/New_York');
  expect(previewTime(86400000)).toBe('86400000');
  expect(previewTime(86400000, { kind: 'timestamp', unit: 'ms' })).toBe(
    '1970-01-02T00:00:00.000'
  );
  expect(previewTime(-1, { kind: 'timestamp', unit: 'us' })).toBe(
    '1969-12-31T23:59:59.999999'
  );
  expect(
    previewTime('86400000000000', {
      kind: 'timestamp',
      unit: 'ns',
      timezone: 'UTC',
    })
  ).toContain('19:00:00');
  expect(
    previewTime(86400, { kind: 'timestamp', unit: 's', timezone: 'UTC' })
  ).toContain('19:00:00');
});
