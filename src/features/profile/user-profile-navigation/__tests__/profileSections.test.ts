import { describe, expect, it } from 'vitest';

import {
  canAccessProfilePath,
  canAccessProfileSection,
  getAvailableProfileSectionGroups,
  getAvailableProfileSections,
  getProfileSectionByPath,
  PROFILE_SECTION_PATHS,
  resolveProfileEntryPath,
} from '@/features/profile/user-profile-navigation';

import { grants } from '@/entities/user/model/__tests__/grants';

describe('features/user-profile-navigation', () => {
  it('opens the saved section only when the role can access it', () => {
    expect(
      resolveProfileEntryPath(grants('user'), PROFILE_SECTION_PATHS.mcp)
    ).toBe(PROFILE_SECTION_PATHS.mcp);
    expect(
      resolveProfileEntryPath(grants('user'), PROFILE_SECTION_PATHS.admin)
    ).toBe(PROFILE_SECTION_PATHS.preferences);
    expect(resolveProfileEntryPath(grants('user'), '/profile/unknown')).toBe(
      PROFILE_SECTION_PATHS.preferences
    );
    expect(resolveProfileEntryPath(grants('user'), null)).toBe(
      PROFILE_SECTION_PATHS.preferences
    );
    expect(
      resolveProfileEntryPath(
        grants('superadmin'),
        '/profile/app-settings/runtime'
      )
    ).toBe(PROFILE_SECTION_PATHS.preferences);
  });

  it('allows public sections for regular users', () => {
    const items = getAvailableProfileSections(grants('user'));

    expect(items.map(item => item.to)).toEqual([
      PROFILE_SECTION_PATHS.preferences,
      PROFILE_SECTION_PATHS.apiKeys,
      PROFILE_SECTION_PATHS.mcp,
    ]);
  });

  it('builds grouped navigation without changing role-based access', () => {
    expect(getAvailableProfileSectionGroups(grants('user'))).toEqual([
      {
        id: 'general',
        label: 'Основное',
        items: [
          expect.objectContaining({
            to: PROFILE_SECTION_PATHS.preferences,
            group: 'general',
          }),
          expect.objectContaining({
            to: PROFILE_SECTION_PATHS.apiKeys,
            group: 'general',
          }),
          expect.objectContaining({
            to: PROFILE_SECTION_PATHS.mcp,
            group: 'general',
          }),
        ],
      },
    ]);
    expect(
      getAvailableProfileSectionGroups(grants('superadmin')).map(
        group => group.id
      )
    ).toEqual(['general', 'admin', 'system']);
  });

  it('allows admin sections for admin and superadmin roles', () => {
    expect(
      canAccessProfilePath(grants('admin'), PROFILE_SECTION_PATHS.admin)
    ).toBe(true);
    expect(
      canAccessProfilePath(
        grants('superadmin'),
        PROFILE_SECTION_PATHS.organizations
      )
    ).toBe(true);
    expect(
      canAccessProfilePath(grants('admin'), PROFILE_SECTION_PATHS.organizations)
    ).toBe(false);
    expect(
      canAccessProfilePath(grants('superadmin'), PROFILE_SECTION_PATHS.services)
    ).toBe(true);
    expect(
      canAccessProfilePath(grants('superadmin'), PROFILE_SECTION_PATHS.update)
    ).toBe(true);
    expect(
      canAccessProfilePath(grants('admin'), PROFILE_SECTION_PATHS.update)
    ).toBe(false);
    expect(
      canAccessProfilePath(grants('user'), PROFILE_SECTION_PATHS.update)
    ).toBe(false);
    expect(
      canAccessProfilePath(grants('user'), PROFILE_SECTION_PATHS.appSettings)
    ).toBe(false);
    expect(
      canAccessProfilePath(
        grants('superadmin'),
        PROFILE_SECTION_PATHS.appSettings
      )
    ).toBe(true);
    expect(
      canAccessProfilePath(
        grants('superadmin'),
        '/profile/app-settings/runtime'
      )
    ).toBe(true);
    expect(
      canAccessProfilePath(grants('superadmin'), '/profile/app-config')
    ).toBe(true);
    expect(canAccessProfilePath(null, PROFILE_SECTION_PATHS.admin)).toBe(false);
  });

  it('keeps path-based lookup synchronized with section access rules', () => {
    const adminSection = getProfileSectionByPath(PROFILE_SECTION_PATHS.admin);
    const scheduleSection = getProfileSectionByPath(
      PROFILE_SECTION_PATHS.schedule
    );

    expect(adminSection).not.toBeNull();
    expect(scheduleSection).not.toBeNull();
    expect(
      adminSection != null &&
        canAccessProfileSection(grants('admin'), adminSection)
    ).toBe(true);
    expect(
      adminSection != null &&
        canAccessProfileSection(grants('user'), adminSection)
    ).toBe(false);
    expect(
      getProfileSectionByPath(PROFILE_SECTION_PATHS.organizations)
    ).not.toBeNull();
    expect(
      scheduleSection != null &&
        canAccessProfileSection(undefined, scheduleSection)
    ).toBe(false);
    expect(canAccessProfilePath(grants('admin'), '/profile/unknown')).toBe(
      false
    );
  });
});
