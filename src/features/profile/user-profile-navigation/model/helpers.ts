import { can, type Permissions } from '@/shared/lib/permissions';

import {
  PROFILE_SECTION_PATHS,
  profileSectionGroups,
  profileSections,
} from './profileSections';
import { type ProfileSectionConfig, type ProfileSectionGroup } from './types';

export const DEFAULT_PROFILE_SECTION_PATH = PROFILE_SECTION_PATHS.preferences;

export const canAccessProfileSection = (
  permissions: Permissions,
  section: ProfileSectionConfig
): boolean =>
  can(permissions, 'profile') && can(permissions, section.permission);

export const getAvailableProfileSections = (
  permissions: Permissions
): ProfileSectionConfig[] => {
  return profileSections.filter(section =>
    canAccessProfileSection(permissions, section)
  );
};
export const getAvailableProfileSectionGroups = (
  permissions: Permissions
): ProfileSectionGroup[] => {
  const availableSections = getAvailableProfileSections(permissions);

  return profileSectionGroups
    .map(group => ({
      ...group,
      items: availableSections.filter(section => section.group === group.id),
    }))
    .filter(group => group.items.length > 0);
};
export const getProfileSectionByPath = (
  path: string
): ProfileSectionConfig | null => {
  return profileSections.find(section => section.to === path) ?? null;
};
export const canAccessProfilePath = (
  permissions: Permissions,
  path: string
): boolean => {
  if (
    path === PROFILE_SECTION_PATHS.update ||
    path === PROFILE_SECTION_PATHS.appSettings ||
    path.startsWith(`${PROFILE_SECTION_PATHS.appSettings}/`) ||
    path === '/profile/app-config'
  ) {
    return can(permissions, 'profile') && can(permissions, 'system');
  }

  const section = getProfileSectionByPath(path);

  return section != null && canAccessProfileSection(permissions, section);
};
export const resolveProfileEntryPath = (
  permissions: Permissions,
  lastSectionPath: string | null
): string =>
  lastSectionPath != null &&
  getProfileSectionByPath(lastSectionPath) &&
  canAccessProfilePath(permissions, lastSectionPath)
    ? lastSectionPath
    : DEFAULT_PROFILE_SECTION_PATH;
