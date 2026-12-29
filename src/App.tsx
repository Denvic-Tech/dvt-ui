import React from 'react';
import { Box, Button } from '@mui/material';
import CircularProgress from '@mui/material/CircularProgress';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { Provider as ReduxProvider } from 'react-redux';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { PersistGate } from 'redux-persist/integration/react';

import { GlobalErrorBoundary } from '@/app/errors/ui/GlobalErrorBoundary';
import { AlertStack } from '@/app/notifications';
import { ConfirmDialogProvider } from '@/app/providers/confirm-dialog';
import { LanguageProvider } from '@/app/providers/language';
import { RuntimeConfigProvider } from '@/app/providers/runtime-config';
import {
  clearSessionState,
  persistor,
  store,
} from '@/app/providers/store/store';
import { AppThemeProvider } from '@/app/providers/theme/AppThemeProvider';
import { PageTitle } from '@/app/router/ui/PageTitle';
import { ProtectedRoute } from '@/app/router/ui/ProtectedRoute';
import { RouteFallback } from '@/app/router/ui/RouteFallback';
import { useSetup } from '@/app/setup';

import SignInPage from '@/pages/SigninPage';

import { MenuAppBar } from '@/widgets/menu-app-bar';

import { useBuildVersion } from '@/features/profile/build-version-info';
import { SystemUpdateOverlayHost } from '@/features/profile/system-update';
import { SystemAvailabilityGate } from '@/features/system-availability';

import { NodeInputExpressionsConfigProvider } from '@/entities/config/expressions-config';
import { useCurrentUser } from '@/entities/user';

import { can, isMasterFormsOnly, landingPath } from '@/shared/lib/permissions';

import { useAuth } from '@/contexts/AuthContext';
import { AuthProvider } from '@/contexts/AuthProvider';

import '@/App.css';

// Every page except sign-in is its own chunk. The project editor carries
// React Flow, the node-extension registry and the Monaco wrappers, so keeping
// it out of the entry bundle is what makes the first load fast.
const HomePage = React.lazy(() => import('@/pages/HomePage'));
const ProjectsPage = React.lazy(() => import('@/pages/ProjectsPage'));
const MasterFormsPage = React.lazy(() => import('@/pages/MasterFormsPage'));
const MasterFormDetailPage = React.lazy(
  () => import('@/pages/MasterFormDetailPage')
);
const SetupPage = React.lazy(() => import('@/pages/SetupPage'));
const SettingsPage = React.lazy(() => import('@/pages/SettingsPage'));
const UserProfilePage = React.lazy(() => import('@/pages/UserProfilePage'));
const ProjectEditorRoute = React.lazy(() =>
  import('@/pages/ProjectEditorPage').then(module => ({
    default: module.ProjectEditorRoute,
  }))
);
// The UI kit is a development showcase; Vite drops the import (and the chunk)
// from production builds.
const UIKitPage = import.meta.env.DEV
  ? React.lazy(() => import('@/pages/UIKitPage'))
  : null;

function SetupStatusGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { user } = useCurrentUser(isAuthenticated);
  if (isAuthenticated && isMasterFormsOnly(user?.permissions))
    return <>{children}</>;
  return <CheckSetupStatus>{children}</CheckSetupStatus>;
}

const CheckSetupStatus: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthLoading, isAuthenticated } = useAuth();
  const { status, loadSetupStatus } = useSetup();
  const [isChecking, setIsChecking] = React.useState(true);
  const [hasResolvedSetup, setHasResolvedSetup] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;

    const verifySetupStatus = async () => {
      setIsChecking(true);
      setHasResolvedSetup(false);

      try {
        await loadSetupStatus();

        if (!mounted) {
          return;
        }
        setHasResolvedSetup(true);
      } catch {
        if (mounted) {
          setHasResolvedSetup(true);
        }
      } finally {
        if (mounted) {
          setIsChecking(false);
        }
      }
    };

    void verifySetupStatus();

    return () => {
      mounted = false;
    };
  }, [loadSetupStatus, location.pathname, location.search]);

  React.useEffect(() => {
    const isSetupRoute = location.pathname.startsWith('/setup');

    if (isChecking || !hasResolvedSetup || !status) {
      return;
    }

    if (!status.initialized) {
      if (isSetupRoute) {
        return;
      }

      navigate('/setup', {
        replace: true,
        state: {
          from: location.pathname + location.search,
        },
      });
      return;
    }

    if (!isSetupRoute || isAuthLoading) {
      return;
    }

    navigate(isAuthenticated ? '/' : '/sign_in', {
      replace: true,
    });
  }, [
    hasResolvedSetup,
    isAuthLoading,
    isAuthenticated,
    isChecking,
    location.pathname,
    location.search,
    navigate,
    status,
  ]);

  // Only the first check blocks rendering: later ones run in the background so
  // that navigation does not remount the whole route tree.
  if (isChecking && !status) {
    return <RouteFallback />;
  }

  return <>{children}</>;
};

function SessionBoundary({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAuthLoading, logout } = useAuth();
  const { user, loading, reload } = useCurrentUser(isAuthenticated);
  const identity =
    isAuthenticated && user
      ? JSON.stringify([user.organization_id, user.email, user.role])
      : null;
  const previousIdentity = React.useRef<string | null>(null);
  const formsOnly = isMasterFormsOnly(user?.permissions);

  // Revalidation on focus can reveal an account change in a different tab.
  // Clear persisted alerts before the first restricted frame is painted.
  React.useLayoutEffect(() => {
    if (!isAuthenticated) {
      previousIdentity.current = null;
    } else if (identity && identity !== previousIdentity.current) {
      if (formsOnly || previousIdentity.current) clearSessionState();
      previousIdentity.current = identity;
    }
  }, [formsOnly, identity, isAuthenticated]);

  React.useEffect(() => {
    if (!isAuthenticated) return;
    const refresh = () => {
      void reload({ silent: true });
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [isAuthenticated, reload]);

  if (isAuthLoading || (isAuthenticated && loading)) return <RouteFallback />;
  if (isAuthenticated && !landingPath(user?.permissions)) {
    return (
      <Box role='alert' sx={{ p: 3 }}>
        {user
          ? 'Нет доступных разделов.'
          : 'Не удалось загрузить права доступа.'}
        <Button onClick={() => void reload()}>Повторить</Button>
        <Button onClick={() => void logout()}>Выйти</Button>
      </Box>
    );
  }
  const content = (
    <React.Fragment key={identity}>
      {children}
      <AlertStack />
    </React.Fragment>
  );
  if (
    !isAuthenticated ||
    (!can(user?.permissions, 'projects') && !can(user?.permissions, 'mcp'))
  )
    return content;
  return (
    <RuntimeConfigProvider>
      {can(user?.permissions, 'projects') ? (
        <NodeInputExpressionsConfigProvider>
          {content}
        </NodeInputExpressionsConfigProvider>
      ) : (
        content
      )}
    </RuntimeConfigProvider>
  );
}

function SessionHeader() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <MenuAppBar /> : null;
}

const RoutedAppContent = () => {
  const location = useLocation();
  const isProjectEditorRoute = location.pathname.startsWith('/project-editor/');
  const isHomeRoute =
    location.pathname === '/' || location.pathname === '/home';
  // The profile shell scrolls inside and needs room for its shadow.
  const isProfileRoute = location.pathname.startsWith('/profile');
  // Known once the profile has loaded it; the update dialog shows it.
  const { versionInfo: buildVersion } = useBuildVersion();

  return (
    <LanguageProvider>
      <AuthProvider onSessionChange={clearSessionState}>
        <SystemAvailabilityGate>
          <SessionBoundary>
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                gap: '12px',
                backgroundColor: 'fafafa',
              }}
            >
              <SessionHeader />
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflow:
                    isProjectEditorRoute || isProfileRoute ? 'visible' : 'auto',
                  backgroundColor: 'background.default',
                  ...(isHomeRoute
                    ? {
                        scrollbarGutter: 'stable',
                        scrollbarWidth: 'thin',
                        scrollbarColor: '#c7cbd1 transparent',
                        '&::-webkit-scrollbar': {
                          width: 10,
                          height: 10,
                        },
                        '&::-webkit-scrollbar-track': {
                          background: 'transparent',
                        },
                        '&::-webkit-scrollbar-thumb': {
                          backgroundColor: '#c7cbd1',
                          borderRadius: 999,
                          border: '3px solid transparent',
                          backgroundClip: 'content-box',
                        },
                        '&::-webkit-scrollbar-thumb:hover': {
                          backgroundColor: '#aeb4be',
                        },
                        '&::-webkit-scrollbar-button': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-button:single-button': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-button:vertical:decrement': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-button:vertical:increment': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-button:horizontal:decrement': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-button:horizontal:increment': {
                          display: 'none',
                          width: 0,
                          height: 0,
                        },
                        '&::-webkit-scrollbar-corner': {
                          background: 'transparent',
                        },
                      }
                    : null),
                }}
              >
                <SetupStatusGuard>
                  <React.Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route
                        path='/'
                        element={
                          <ProtectedRoute permission='home'>
                            <PageTitle title='Home'>
                              <HomePage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/settings/*'
                        element={
                          <ProtectedRoute permission='system'>
                            <PageTitle title='Настройки'>
                              <SettingsPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path='/profile/*'
                        element={
                          <ProtectedRoute permission='profile'>
                            <PageTitle title='Profile'>
                              <UserProfilePage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      {UIKitPage ? (
                        <Route
                          path='/ui-kit/*'
                          element={
                            <ProtectedRoute publicPage='always'>
                              <PageTitle title='UI Kit'>
                                <UIKitPage />
                              </PageTitle>
                            </ProtectedRoute>
                          }
                        />
                      ) : null}

                      <Route
                        path='/sign_in'
                        element={
                          <ProtectedRoute publicPage='sign_in'>
                            <PageTitle title='Sign in'>
                              <SignInPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/setup'
                        element={
                          <ProtectedRoute publicPage='always'>
                            <PageTitle title='Setup'>
                              <SetupPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/home'
                        element={<Navigate to='/' replace />}
                      />

                      <Route
                        path='/projects'
                        element={
                          <ProtectedRoute permission='projects'>
                            <PageTitle title='Projects'>
                              <ProjectsPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/master-forms'
                        element={
                          <ProtectedRoute permission='master_forms'>
                            <PageTitle title='Мастер-формы'>
                              <MasterFormsPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/master-forms/:formId'
                        element={
                          <ProtectedRoute permission='master_forms'>
                            <PageTitle title='Мастер-форма'>
                              <MasterFormDetailPage />
                            </PageTitle>
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path='/project-editor/:projectID'
                        element={
                          <ProtectedRoute permission='projects'>
                            <ProjectEditorRoute />
                          </ProtectedRoute>
                        }
                      />

                      <Route path='*' element={<Navigate to='/' replace />} />
                    </Routes>
                  </React.Suspense>
                </SetupStatusGuard>
              </Box>
            </Box>
          </SessionBoundary>
        </SystemAvailabilityGate>
        <SystemUpdateOverlayHost currentVersion={buildVersion?.version} />
      </AuthProvider>
    </LanguageProvider>
  );
};

const MainContent = () => {
  return (
    <BrowserRouter>
      <RoutedAppContent />
    </BrowserRouter>
  );
};

const handleGlobalError = (error: Error, errorInfo: React.ErrorInfo) => {
  console.error('Global error caught:', {
    message: error.message,
    stack: error.stack,
    componentStack: errorInfo.componentStack,
    timestamp: new Date().toISOString(),
  });
};

function App() {
  return (
    <GlobalErrorBoundary onError={handleGlobalError}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <ReduxProvider store={store}>
          <PersistGate loading={<CircularProgress />} persistor={persistor}>
            <AppThemeProvider>
              <ConfirmDialogProvider>
                <MainContent />
              </ConfirmDialogProvider>
            </AppThemeProvider>
          </PersistGate>
        </ReduxProvider>
      </LocalizationProvider>
    </GlobalErrorBoundary>
  );
}

export default App;
