import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resetCurrentUserCache,
  saveTimeZone,
  useCurrentUser,
} from '@/entities/user/model/useCurrentUser';
import {
  resolveTimeZone,
  useTimeZone,
} from '@/entities/user/model/useTimeZone';

import type { UserReadSchema } from '@/shared/gatewayClient';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';

import { TimeZonePreference } from './index';

const { info, save, catalog } = vi.hoisted(() => ({
  info: vi.fn(),
  save: vi.fn(),
  catalog: vi.fn(),
}));
vi.mock('@/shared/gatewayClient', () => ({
  client: {
    user: {
      info: { get: info },
      timeZones: { get: catalog },
      timeZone: { patch: save },
    },
  },
}));

const profile: UserReadSchema = {
  email: 'editor@example.com',
  organization_id: 'o',
  time_zone_preferences_enabled: true,
  instance_time_zone: 'Europe/Moscow',
  instance_time_zone_revision: 4,
  permissions: ['master_forms'],
  assignable_roles: [],
  time_zone_mode: 'instance',
};

afterEach(() => {
  act(() => resetCurrentUserCache());
  vi.clearAllMocks();
});

describe('Personal time display', () => {
  it('preserves device display with old servers and understands explicit versus inherited zones', () => {
    expect(resolveTimeZone(null, 'Asia/Tokyo')).toMatchObject({
      zone: 'Asia/Tokyo',
      supported: false,
    });
    expect(resolveTimeZone(profile, 'Asia/Tokyo')).toMatchObject({
      zone: 'Europe/Moscow',
      instanceRevision: 4,
    });
    const device = { ...profile, time_zone_mode: null };
    expect(resolveTimeZone(device, 'America/New_York').zone).toBe(
      'America/New_York'
    );
    expect(resolveTimeZone(device, null)).toMatchObject({
      zone: 'Europe/Moscow',
      fallback: true,
    });
    const named: UserReadSchema = {
      ...profile,
      time_zone_mode: 'named',
      time_zone: 'Asia/Kathmandu',
    };
    expect(resolveTimeZone(named, 'America/New_York').zone).toBe(
      'Asia/Kathmandu'
    );
    expect(
      resolveTimeZone({ ...named, personal_time_zone_available: false }, null)
    ).toMatchObject({ zone: 'Europe/Moscow', fallback: true });
    expect(
      resolveTimeZone({ ...named, time_zone: 'Unknown/Region' }, null)
    ).toMatchObject({ zone: 'UTC', fallback: true });
  });

  it('provides the catalog on demand and accepts a keyboard selection', async () => {
    catalog.mockResolvedValue({ data: ['UTC', 'Asia/Kathmandu'] });
    const select = vi.fn();
    render(<TimeZoneSelect value='UTC' onChange={select} />);
    expect(catalog).not.toHaveBeenCalled();
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Kath' } });
    await screen.findByRole('option', { name: 'Asia/Kathmandu' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(select).toHaveBeenCalledWith('Asia/Kathmandu');
  });

  it('lets a forms-only account update its own display without opening profile navigation', async () => {
    info.mockResolvedValue({ data: profile });
    save.mockResolvedValue({ data: { ...profile, time_zone_mode: 'device' } });
    const { result } = renderHook(() => {
      useCurrentUser();
      return useTimeZone();
    });
    render(<TimeZonePreference compact />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Изменить часовой пояс' })
    );
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: /Устройство/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(result.current.mode).toBe('device'));
    expect(save).toHaveBeenCalledWith({
      body: { mode: 'device', time_zone: null },
    });
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('ignores a delayed save after sign-out', async () => {
    info.mockResolvedValue({ data: profile });
    const hook = renderHook(() => useCurrentUser());
    await waitFor(() => expect(hook.result.current.user).toBe(profile));
    let finish!: (value: unknown) => void;
    save.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    );
    const pending = saveTimeZone({ mode: 'device' });
    act(() => resetCurrentUserCache());
    await act(async () => {
      finish({ data: profile });
      await pending;
    });
    expect(hook.result.current.user).toBeNull();
  });
});
