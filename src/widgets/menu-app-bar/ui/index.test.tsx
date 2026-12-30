import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { grants } from '@/entities/user/model/__tests__/grants';

import { MenuAppBar } from './index';

const session = vi.hoisted(() => ({
  role: 'superadmin',
  logout: vi.fn(),
  readTaskStatus: vi.fn(() => ({ status: 'IDLE', error: null })),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => session }));

const mockState = {
  projects: {
    selectedProject: {
      id: 'project-1',
      name: 'Test Project',
    },
    projects: [
      {
        id: 'project-1',
        name: 'Test Project',
      },
    ],
  },
  alerts: {
    history: [],
    notificationsById: {},
  },
};

vi.mock('@/app/providers/store', () => ({
  useAppSelector: (selector: (state: typeof mockState) => unknown) =>
    selector(mockState),
}));

vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({
    user: { role: session.role, permissions: grants(session.role) },
  }),
  normalizeRole: (role: string) => role,
}));

vi.mock('@/entities/project/task-execution-status', () => ({
  useTaskExecutionStatus: session.readTaskStatus,
}));

vi.mock('@/features/profile/build-version-info', () => ({
  useBuildVersion: () => ({
    versionInfo: { version: 'v1.19.0rc5' },
    isLoading: false,
    loadBuildVersion: vi.fn(),
  }),
}));

vi.mock('@/app/notifications', () => ({
  NotificationCenter: () => null,
}));

vi.mock('@/features/profile/user-menu', () => ({
  UserMenu: () => <button type='button'>Профиль</button>,
}));

describe('app/ui/common/Header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.role = 'superadmin';
  });

  it('shows only the catalog link and sign-out action in a forms-only session', () => {
    session.role = 'master_forms_only';
    render(
      <MemoryRouter initialEntries={['/master-forms/abc']}>
        <MenuAppBar />
      </MemoryRouter>
    );

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Мастер-формы' })).toHaveAttribute(
      'href',
      '/master-forms'
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('v1.19.0rc5')).not.toBeInTheDocument();
    expect(session.readTaskStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Выйти' }));
    expect(session.logout).toHaveBeenCalledTimes(1);
  });

  it('renders brand version, projects breadcrumb and user menu', () => {
    render(
      <MemoryRouter initialEntries={['/project-editor/project-1']}>
        <MenuAppBar />
      </MemoryRouter>
    );

    // In-app navigation (no full page reload) to the home route.
    expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(
      screen.queryByRole('link', { name: 'Мастер-формы' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Настройки' })).toHaveAttribute(
      'href',
      '/project-editor/project-1#settings/general'
    );
    expect(screen.getByText('v1.19.0rc5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Профиль' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /проекты/i })).toHaveAttribute(
      'href',
      '/projects'
    );
  });

  it('does not render on home route', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <MenuAppBar />
      </MemoryRouter>
    );

    expect(
      screen.queryByRole('link', { name: 'На главную' })
    ).not.toBeInTheDocument();
  });
});
