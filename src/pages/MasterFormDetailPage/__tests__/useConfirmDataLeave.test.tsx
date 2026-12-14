import { act, renderHook } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useConfirmDataLeave } from '../useConfirmDataLeave';

const originalLocation = window.location.href;
const originalState = window.history.state;

afterEach(() => {
  window.history.replaceState(originalState, '', originalLocation);
});

it('возвращает исходную запись истории при отмене перехода и пропускает навигацию между вкладками формы', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
  window.history.replaceState(
    { idx: 4 },
    '',
    '/master-forms/prices?tab=fields'
  );
  const { rerender } = renderHook(
    (dirty: boolean) => useConfirmDataLeave(dirty),
    { initialProps: true, wrapper: BrowserRouter }
  );
  const pop = (path: string, idx: number) => {
    window.history.replaceState({ idx }, '', path);
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: { idx } }));
    });
  };
  pop('/master-forms', 2);
  expect(go).toHaveBeenCalledWith(2);
  pop('/master-forms/prices?tab=fields', 4);
  pop('/master-forms/prices', 3);
  expect(confirm).toHaveBeenCalledTimes(1);
  rerender(false);
  pop('/master-forms', 2);
  expect(confirm).toHaveBeenCalledTimes(1);
});
