import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import SettingsPage from '..';

function Home() {
  const { pathname, hash } = useLocation();
  return <output>{pathname + hash}</output>;
}

describe('Ссылки на прежнюю страницу настроек', () => {
  it.each([
    ['/settings', '/#settings/general'],
    ['/settings/network', '/#settings/network'],
    ['/settings/network#bindings', '/#settings/network/bindings'],
    ['/settings/execution', '/#settings/workers'],
    ['/settings/execution#count', '/#settings/workers/count'],
    ['/settings/execution?group=policy', '/#settings/rules'],
    [
      '/settings/execution#runtime.oom_guard',
      '/#settings/rules/runtime.oom_guard',
    ],
    ['/settings/unknown', '/#settings/general'],
  ])('%s открывает %s', (from, to) => {
    render(
      <MemoryRouter initialEntries={[from]}>
        <Routes>
          <Route path='/settings/*' element={<SettingsPage />} />
          <Route path='/' element={<Home />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText(to)).toBeInTheDocument();
  });
});
