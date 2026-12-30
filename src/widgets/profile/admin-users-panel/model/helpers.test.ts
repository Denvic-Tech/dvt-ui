import { describe, expect, it } from 'vitest';

import {
  getRoleChipColor,
  getRoleLabel,
  isAdminAreaRole,
  roleOptions,
} from '@/entities/user';

import type { AdminUserReadSchema } from '@/shared/gatewayClient';

import {
  buildCreateUserPayload,
  buildEditUserPayload,
  emptyCreateForm,
  getInitialEditForm,
} from './helpers';

describe('Master Forms only role', () => {
  const role = 'master_forms_only';
  const account: AdminUserReadSchema = {
    id: 'example',
    email: 'example@example.org',
    organization_id: 'organization',
    auth_provider: 'email',
    role,
  };

  it('recognizes the server role and displays its label without admin privileges', () => {
    expect(roleOptions).toContain(role);
    expect(getRoleLabel(role)).toBe('Master Forms only');
    expect(getRoleChipColor(role)).not.toBe('warning');
    expect(isAdminAreaRole(role)).toBe(false);
  });

  it('preserves role selection on create, edit and reassignment', () => {
    const restricted = getInitialEditForm(account);
    expect(restricted.role).toBe(role);
    expect(buildCreateUserPayload({ ...emptyCreateForm, role }).role).toBe(
      role
    );
    expect(buildEditUserPayload(restricted, account)).toEqual({
      user_id: 'example',
    });
    expect(
      buildEditUserPayload(restricted, { ...account, role: 'user' }).role
    ).toBe(role);
    expect(
      buildEditUserPayload({ ...restricted, role: 'user' }, account).role
    ).toBe('user');
  });
});
