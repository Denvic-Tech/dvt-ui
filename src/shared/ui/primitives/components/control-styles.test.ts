import { expect, it } from 'vitest';

import { mergeSx } from './control-styles';

it('keeps the single-line input styles flat when highlighting draft fields', () => {
  const input = { p: 1 };
  const singleLine = { height: 38 };
  const changed = { bgcolor: 'action.selected' };
  const base = mergeSx(input, singleLine);
  expect(mergeSx(base, changed)).toEqual([input, singleLine, changed]);
  expect(mergeSx(base, [changed, false])).toEqual([
    input,
    singleLine,
    changed,
    false,
  ]);
  expect(mergeSx(base)).toBe(base);
});
