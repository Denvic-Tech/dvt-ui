import {
  IconActivity,
  IconAdjustmentsHorizontal,
  IconCalendarTime,
  IconKey,
  IconLayoutSidebar,
  IconPlugConnected,
  IconPuzzle,
  IconUsers,
} from '@tabler/icons-react';

import {
  type ProfileSectionConfig,
  type ProfileSectionGroupConfig,
} from './types';

export const PROFILE_SECTION_PATHS = {
  schedule: '/profile/schedule',
  preferences: '/profile/preferences',
  apiKeys: '/profile/api-keys',
  mcp: '/profile/mcp',
  admin: '/profile/admin',
  organizations: '/profile/organizations',
  services: '/profile/services',
  appSettings: '/profile/app-settings',
  extensions: '/profile/extensions',
  update: '/profile/update',
} as const;

export type ProfileSectionPath =
  (typeof PROFILE_SECTION_PATHS)[keyof typeof PROFILE_SECTION_PATHS];

export const profileSectionGroups = [
  {
    id: 'general',
    label: 'Основное',
  },
  {
    id: 'admin',
    label: 'Администрирование',
  },
  {
    id: 'system',
    label: 'Система',
  },
] as const satisfies readonly ProfileSectionGroupConfig[];

export const profileSections = [
  {
    to: PROFILE_SECTION_PATHS.schedule,
    permission: 'schedules',
    label: 'Schedule Projects',
    icon: IconCalendarTime,
    group: 'general',
  },
  {
    to: PROFILE_SECTION_PATHS.preferences,
    permission: 'profile',
    label: 'Preferences',
    icon: IconAdjustmentsHorizontal,
    group: 'general',
  },
  {
    to: PROFILE_SECTION_PATHS.apiKeys,
    permission: 'api_keys',
    label: 'API Keys',
    icon: IconKey,
    group: 'general',
  },
  {
    to: PROFILE_SECTION_PATHS.mcp,
    permission: 'mcp',
    label: 'MCP',
    icon: IconPlugConnected,
    group: 'general',
  },
  {
    to: PROFILE_SECTION_PATHS.admin,
    permission: 'users',
    label: 'Admin Panel',
    icon: IconLayoutSidebar,
    group: 'admin',
  },
  {
    to: PROFILE_SECTION_PATHS.organizations,
    permission: 'system',
    label: 'Organizations',
    icon: IconUsers,
    group: 'admin',
  },
  {
    to: PROFILE_SECTION_PATHS.services,
    permission: 'system',
    label: 'Services Stats Panel',
    icon: IconActivity,
    group: 'admin',
  },
  {
    to: PROFILE_SECTION_PATHS.extensions,
    permission: 'system',
    label: 'Extensions',
    icon: IconPuzzle,
    group: 'system',
  },
] as const satisfies readonly ProfileSectionConfig[];
