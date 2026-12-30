import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SettingsPage from '..';

const user = vi.hoisted(() => ({ permissions: ['system', 'home'] }));
vi.mock('@/entities/user', () => ({ useCurrentUser: () => ({ user }) }));

function Home() {
  const { pathname, hash } = useLocation();
  return <output>{pathname + hash}</output>;
}

describe('Ссылки на прежнюю страницу настроек', () => {
  beforeEach(() => {
    user.permissions = ['system', 'home'];
  });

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
  it.each([
    [['system', 'projects'], '/projects'],
    [['system'], '/settings'],
  ] as const)(
    'открывает старую ссылку без доступа к главной с %j',
    (permissions, target) => {
      user.permissions = [...permissions];
      render(
        <MemoryRouter initialEntries={['/settings/network']}>
          <Home />
          <Routes>
            <Route path='/settings/*' element={<SettingsPage />} />
            <Route path='/projects' element={null} />
          </Routes>
        </MemoryRouter>
      );
      expect(
        screen.getByText(target + '#settings/network')
      ).toBeInTheDocument();
    }
  );
});
