import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { getAvailableProfileSectionGroups } from '@/features/profile/user-profile-navigation';

import type { UserReadSchema } from '@/shared/gatewayClient';

import {
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemLabel,
  MenuSection,
  SidebarContainer,
} from './styles';

type ProfileSidebarProps = {
  user: UserReadSchema | null;
};

export const ProfileSidebar: React.FC<ProfileSidebarProps> = ({ user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isSelected = (to: string) =>
    location.pathname === to || location.pathname.startsWith(`${to}/`);

  const groups = React.useMemo(
    () => getAvailableProfileSectionGroups(user?.permissions),
    [user?.permissions]
  );

  return (
    <SidebarContainer>
      <MenuSection>
        {groups.map(group => (
          <MenuGroup key={group.id}>
            <MenuGroupLabel>{group.label}</MenuGroupLabel>
            {group.items.map(item => {
              const selected = isSelected(item.to);
              const Icon = item.icon;

              return (
                <MenuItem
                  key={item.to}
                  disableRipple
                  selected={selected}
                  onClick={() => navigate(item.to)}
                >
                  <MenuItemIcon>
                    <Icon />
                  </MenuItemIcon>
                  <MenuItemLabel primary={item.label} />
                </MenuItem>
              );
            })}
          </MenuGroup>
        ))}
      </MenuSection>
    </SidebarContainer>
  );
};
