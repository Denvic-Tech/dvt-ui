import * as React from 'react';
import { Box, CircularProgress } from '@mui/material';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';

import { AdminOrganizationsPanel } from '@/widgets/profile/admin-organizations-panel';
import { AdminUsersPanel } from '@/widgets/profile/admin-users-panel';
import { ApiKeysPanel } from '@/widgets/profile/api-keys-panel';
import { ExtensionsPanel } from '@/widgets/profile/extensions-panel';
import { McpPanel } from '@/widgets/profile/mcp-panel';
import { PreferencesPanel } from '@/widgets/profile/preferences-panel';
import { SchedulePanel } from '@/widgets/profile/schedule-panel';
import { ServicesStatusPanel } from '@/widgets/profile/services-status-panel';
import { ProfileSidebar } from '@/widgets/profile/user-pofile-sidebar';

import {
  canAccessProfilePath,
  DEFAULT_PROFILE_SECTION_PATH,
  getProfileSectionByPath,
  resolveProfileEntryPath,
} from '@/features/profile/user-profile-navigation';

import { useProfileLastSectionPreference } from '@/entities/ui-preferences';
import { useCurrentUser } from '@/entities/user';

import { PageLayout } from '@/shared/ui/page-layout';
import { getSurfaceShadow } from '@/shared/ui/surface-shadow';

const ContentShell: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => (
  <Box
    component='main'
    // The inset belongs to the content box only: the sidebar has its own offsets.
    sx={{
      boxSizing: 'border-box',
      minWidth: 0,
      minHeight: 0,
      height: '100%',
      overflow: 'hidden',
      pr: { md: 1.5 },
      py: { md: 1.5 },
    }}
  >
    {children}
  </Box>
);

const RouteLoadingState: React.FC = () => (
  <PageLayout width='fluid'>
    <Box
      sx={{
        minHeight: 360,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <CircularProgress />
    </Box>
  </PageLayout>
);

const AppSettingsRoute = () => {
  const { namespaceId } = useParams();
  const { search, hash } = useLocation();
  const path =
    namespaceId === 'dcc'
      ? 'integrations'
      : namespaceId === 'ai_mcp'
        ? 'ai'
        : namespaceId === 'runtime' || namespaceId === 'master_forms'
          ? 'general'
          : 'network';
  return (
    <Navigate to={{ pathname: '/settings/' + path, search, hash }} replace />
  );
};

export default function ProfilePage() {
  const { user: currentUser, loading: currentUserLoading } = useCurrentUser();
  const { pathname, search, hash } = useLocation();
  const { lastSectionPath, setLastSectionPath } =
    useProfileLastSectionPreference();

  // Without a loaded user access is unknown, and the redirect to the default
  // tab must not replace the saved one.
  React.useEffect(() => {
    if (
      currentUser &&
      getProfileSectionByPath(pathname) &&
      canAccessProfilePath(currentUser.permissions, pathname)
    ) {
      setLastSectionPath(pathname);
    }
  }, [currentUser, pathname, setLastSectionPath]);

  if (currentUserLoading) return <RouteLoadingState />;
  const grants = currentUser?.permissions;
  const path = pathname.replace(/\/+$/, '');
  if (path === '/profile') {
    return (
      <Navigate to={resolveProfileEntryPath(grants, lastSectionPath)} replace />
    );
  }
  if (!canAccessProfilePath(grants, path)) {
    return <Navigate to={DEFAULT_PROFILE_SECTION_PATH} replace />;
  }

  return (
    <Box
      // The shadow goes separately: a media query key next to responsive values
      // would replace the styles they generate for the same breakpoint.
      sx={[
        {
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '264px minmax(0, 1fr)' },
          gridTemplateRows: 'minmax(0, 1fr)',
          boxSizing: 'border-box',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden',
          bgcolor: { xs: 'background.default', md: 'background.paper' },
          borderRadius: { md: '14px' },
          pl: { xs: 2, sm: 3, md: 0 },
          pr: { xs: 2, sm: 3, md: 0 },
          py: { xs: 2, sm: 3, md: 0 },
        },
        theme => ({
          [theme.breakpoints.up('md')]: { boxShadow: getSurfaceShadow(theme) },
        }),
      ]}
    >
      <Box
        component='aside'
        sx={{
          display: { xs: 'none', md: 'block' },
          position: 'sticky',
          top: 0,
          alignSelf: 'start',
          height: '100%',
          minHeight: 0,
          backgroundColor: 'transparent',
        }}
      >
        <ProfileSidebar user={currentUser} />
      </Box>

      <ContentShell>
        <Routes>
          <Route path='schedule' element={<SchedulePanel />} />
          <Route path='preferences' element={<PreferencesPanel />} />
          <Route path='extensions' element={<ExtensionsPanel />} />
          <Route path='api-keys' element={<ApiKeysPanel />} />
          <Route path='mcp' element={<McpPanel />} />
          <Route
            path='admin'
            element={<AdminUsersPanel currentUser={currentUser} />}
          />
          <Route path='organizations' element={<AdminOrganizationsPanel />} />
          <Route path='app-config' element={<AppSettingsRoute />} />
          <Route path='app-settings' element={<AppSettingsRoute />} />
          <Route
            path='app-settings/:namespaceId'
            element={<AppSettingsRoute />}
          />
          <Route path='services' element={<ServicesStatusPanel />} />
          <Route
            path='update'
            element={
              <Navigate
                to={{ pathname: '/settings/maintenance', search, hash }}
                replace
              />
            }
          />
          <Route
            path='*'
            element={<Navigate to={DEFAULT_PROFILE_SECTION_PATH} replace />}
          />
        </Routes>
      </ContentShell>
    </Box>
  );
}
