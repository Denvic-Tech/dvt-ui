import type { ElementType } from 'react';

import type { ModulePermission } from '@/shared/gatewayClient';

export type ProfileSectionGroupId = 'general' | 'admin' | 'settings' | 'system';

export type ProfileSectionGroupConfig = {
  id: ProfileSectionGroupId;
  label: string;
};

export type ProfileSectionConfig = {
  to: string;
  label: string;
  icon: ElementType;
  group: ProfileSectionGroupId;
  permission: ModulePermission;
};

export type ProfileSectionGroup = ProfileSectionGroupConfig & {
  items: ProfileSectionConfig[];
};
