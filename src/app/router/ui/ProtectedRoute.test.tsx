import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { grants } from '@/entities/user/model/__tests__/grants';

import type { ModulePermission } from '@/shared/gatewayClient';
import { landingPath, localReturnUrl } from '@/shared/lib/permissions';

import { ProtectedRoute } from './ProtectedRoute';

const session = vi.hoisted(() => ({
  isAuthenticated: true,
  isAuthLoading: false,
  loading: false,
  user: { permissions: [] as ModulePermission[] },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => session }));
vi.mock('@/entities/user', () => ({ useCurrentUser: () => session }));

function Location() {
  const { pathname, search } = useLocation();
  return <div>{pathname + search}</div>;
}

function visit(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Location />
      <Routes>
        <Route
          path='/sign_in'
          element={<ProtectedRoute publicPage='sign_in'>login</ProtectedRoute>}
        />
        <Route
          path='/'
          element={<ProtectedRoute permission='home'>dashboard</ProtectedRoute>}
        />
        <Route
          path='/master-forms'
          element={
            <ProtectedRoute permission='master_forms'>
              forms list
            </ProtectedRoute>
          }
        />
        <Route
          path='/master-forms/:formId'
          element={
            <ProtectedRoute permission='master_forms'>
              form details
            </ProtectedRoute>
          }
        />
        <Route
          path='/setup'
          element={<ProtectedRoute publicPage='always'>setup</ProtectedRoute>}
        />
        <Route
          path='/ui-kit/*'
          element={<ProtectedRoute publicPage='always'>UI kit</ProtectedRoute>}
        />
        <Route
          path='/projects'
          element={
            <ProtectedRoute permission='projects'>
              private projects
            </ProtectedRoute>
          }
        />
        <Route
          path='/profile/*'
          element={
            <ProtectedRoute permission='profile'>profile panel</ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  session.loading = false;
  session.isAuthenticated = true;
  session.user.permissions = [];
});

describe('route permissions', () => {
  it('does not mount private content until grants resolve', () => {
    session.loading = true;
    visit('/projects');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('private projects')).not.toBeInTheDocument();
  });

  it.each(['/projects', '/sign_in?returnUrl=%2Fprojects'])(
    'guards %s before mounting',
    async path => {
      session.user.permissions = ['profile'];
      visit(path);
      expect(await screen.findByText('profile panel')).toBeInTheDocument();
      expect(screen.queryByText('private projects')).not.toBeInTheDocument();
      expect(screen.getByText('/profile')).toBeInTheDocument();
    }
  );

  it.each([
    '/',
    '/projects',
    '/profile/api-keys',
    '/setup',
    '/ui-kit/inputs',
    '/sign_in',
    '/sign_in?returnUrl=%2Fprojects',
  ])('sends a forms-only session at %s to the catalog', async path => {
    session.user.permissions = grants('master_forms_only');
    visit(path);
    expect(await screen.findByText('forms list')).toBeInTheDocument();
    expect(screen.getByText('/master-forms')).toBeInTheDocument();
  });

  it('restores an authorized form deep link after login', async () => {
    session.user.permissions = grants('master_forms_only');
    visit('/sign_in?returnUrl=%2Fmaster-forms%2Fabc%3Ftab%3Dversions');
    expect(await screen.findByText('form details')).toBeInTheDocument();
    expect(
      screen.getByText('/master-forms/abc?tab=versions')
    ).toBeInTheDocument();
  });

  it.each(['user', 'admin', 'superadmin'])(
    'keeps the dashboard as the default for %s',
    async role => {
      session.user.permissions = grants(role);
      visit('/sign_in');
      expect(await screen.findByText('dashboard')).toBeInTheDocument();
      expect(screen.getByText('/')).toBeInTheDocument();
    }
  );

  it('keeps allowed deep links and query strings', async () => {
    session.user.permissions = ['projects', 'profile'];
    visit('/sign_in?returnUrl=%2Fprojects%3Fview%3Dlist');
    expect(await screen.findByText('/projects?view=list')).toBeInTheDocument();
    expect(screen.getByText('private projects')).toBeInTheDocument();
  });

  it('sends anonymous visitors through the original login page', async () => {
    session.isAuthenticated = false;
    visit('/projects');
    expect(await screen.findByText('login')).toBeInTheDocument();
    expect(
      screen.getByText('/sign_in?returnUrl=%2Fprojects')
    ).toBeInTheDocument();
  });

  it.each([
    ['#settings/network', '%23settings%2Fnetwork'],
    ['#pairing=private', ''],
  ])(
    'keeps only a settings fragment when signing in from %s',
    async (hash, suffix) => {
      session.isAuthenticated = false;
      visit('/projects?view=list' + hash);
      expect(await screen.findByText('login')).toBeInTheDocument();
      expect(
        screen.getByText(
          '/sign_in?returnUrl=%2Fprojects%3Fview%3Dlist' + suffix
        )
      ).toBeInTheDocument();
    }
  );

  it('does not invent a default grant or return to another origin', () => {
    expect(landingPath([])).toBeNull();
    expect(landingPath(undefined)).toBeNull();
    expect(localReturnUrl('//example.org')).toBe('/');
    expect(localReturnUrl('https://example.org')).toBe('/');
  });
});
