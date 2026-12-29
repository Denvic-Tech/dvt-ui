import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { resetCurrentUserCache, useCurrentUser } from '../useCurrentUser';

const { getUserInfoMock } = vi.hoisted(() => ({
  getUserInfoMock: vi.fn(),
}));

vi.mock('@/shared/gatewayClient', () => ({
  client: {
    user: {
      info: {
        get: (...args: unknown[]) => getUserInfoMock(...args),
      },
    },
  },
}));

describe('entities/user/useCurrentUser', () => {
  it('does not leak the previous account after the cache is reset', async () => {
    getUserInfoMock.mockResolvedValueOnce({
      data: { email: 'admin@example.com', role: 'admin' },
    });

    const first = renderHook(() => useCurrentUser());
    await waitFor(() => expect(first.result.current.user?.role).toBe('admin'));
    first.unmount();

    resetCurrentUserCache();
    getUserInfoMock.mockResolvedValueOnce({
      data: { email: 'user@example.com', role: 'user' },
    });

    const second = renderHook(() => useCurrentUser());
    expect(second.result.current.user).toBeNull();
    expect(second.result.current.loading).toBe(true);

    await waitFor(() => expect(second.result.current.user?.role).toBe('user'));
  });
});

it('shares in-flight requests and ignores responses from a signed-out session', async () => {
  resetCurrentUserCache();
  getUserInfoMock.mockClear();
  let finish!: (response: unknown) => void;
  getUserInfoMock.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    })
  );
  const first = renderHook(() => useCurrentUser());
  const second = renderHook(() => useCurrentUser());
  expect(getUserInfoMock).toHaveBeenCalledTimes(1);
  first.unmount();
  second.unmount();
  resetCurrentUserCache();
  getUserInfoMock.mockResolvedValueOnce({
    data: { role: 'user', permissions: ['profile'] },
  });
  const current = renderHook(() => useCurrentUser());
  await waitFor(() => expect(current.result.current.user?.role).toBe('user'));
  await act(async () =>
    finish({ data: { role: 'superadmin', permissions: ['system'] } })
  );
  expect(current.result.current.user?.permissions).toEqual(['profile']);
});

it('waits for the next login after logout clears the cached profile', async () => {
  resetCurrentUserCache();
  getUserInfoMock.mockClear();
  getUserInfoMock.mockResolvedValueOnce({
    data: { role: 'master_forms_only', permissions: ['master_forms'] },
  });
  const profile = renderHook(enabled => useCurrentUser(enabled), {
    initialProps: true,
  });
  await waitFor(() => expect(profile.result.current.loading).toBe(false));
  act(() => resetCurrentUserCache());
  expect(profile.result.current.user).toBeNull();
  expect(getUserInfoMock).toHaveBeenCalledTimes(1);
  profile.rerender(false);
  getUserInfoMock.mockResolvedValueOnce({ data: { role: 'user' } });
  profile.rerender(true);
  await waitFor(() => expect(profile.result.current.user?.role).toBe('user'));
});
