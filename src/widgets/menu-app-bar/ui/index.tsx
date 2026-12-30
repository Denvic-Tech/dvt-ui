import * as React from 'react';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { Badge as MuiBadge, Box, Typography } from '@mui/material';
import { IconLogout } from '@tabler/icons-react';
import { Link as RouterLink, useLocation, useMatch } from 'react-router-dom';

import { NotificationCenter } from '@/app/notifications';
import { useAppSelector } from '@/app/providers/store';

import { useBuildVersion } from '@/features/profile/build-version-info';
import { UserMenu } from '@/features/profile/user-menu';

import { useTaskExecutionStatus } from '@/entities/project/task-execution-status';
import { useCurrentUser } from '@/entities/user';

import { TaskExecutionStatus } from '@/shared/gatewayClient';
import { can, isMasterFormsOnly, landingPath } from '@/shared/lib/permissions';
import { useSettingsLink } from '@/shared/lib/settings-modal';
import { Button, IconButton, Panel, Tooltip } from '@/shared/ui/primitives';

import { useAuth } from '@/contexts/AuthContext';

import {
  branchBadgeSx,
  branchDotSx,
  breadcrumbButtonSx,
  chevronSx,
  currentProjectSx,
  getProjectStatusButtonSx,
  getStatusDotSx,
  headerActionsSx,
  headerBrandButtonSx,
  headerBrandDividerSx,
  headerBrandGroupSx,
  headerNavContentSx,
  headerNavSx,
  headerPanelSx,
  logoImageSx,
  notificationBadgeSx,
  productTitleAccentSx,
  productTitleBrandSx,
  productTitleMetaRowSx,
  productTitleSx,
  productVersionSx,
  ProjectBadgeVariant,
  projectStatusContentSx,
  projectStatusLabelSx,
} from './styles';

function SettingsLink() {
  const { user } = useCurrentUser();
  const link = useSettingsLink();
  if (!can(user?.permissions, 'system')) return null;
  return (
    <Button
      component={RouterLink as React.ElementType}
      {...link}
      variant='outline'
      size='xs'
      startIcon={<SettingsOutlinedIcon />}
      sx={breadcrumbButtonSx}
    >
      Настройки
    </Button>
  );
}

function MasterFormsHeader() {
  const { logout } = useAuth();
  return (
    <Panel component='header' padding='none' sx={headerPanelSx}>
      <Box
        component={RouterLink}
        to='/master-forms'
        aria-label='Мастер-формы'
        sx={headerBrandButtonSx}
      >
        <Box component='img' src='/Denvic-logo.svg' alt='' sx={logoImageSx} />
        <Typography component='div' sx={productTitleSx}>
          <Box component='span' sx={productTitleBrandSx}>
            Denvic
          </Box>
          <Box component='span' sx={productTitleAccentSx}>
            Мастер-формы
          </Box>
        </Typography>
      </Box>
      <Button
        variant='outline'
        size='xs'
        startIcon={<IconLogout size={15} />}
        onClick={() => void logout()}
      >
        Выйти
      </Button>
    </Panel>
  );
}

export const MenuAppBar = () => {
  const { user } = useCurrentUser();
  if (isMasterFormsOnly(user?.permissions)) return <MasterFormsHeader />;
  return <WorkspaceHeader />;
};

function WorkspaceHeader() {
  const location = useLocation();
  const { user } = useCurrentUser();
  const showProjects = can(user?.permissions, 'projects');
  const matchProjectEditor = useMatch('/project-editor/:projectID');
  const isSignInRoute = location.pathname === '/sign_in';
  const isSetupRoute = location.pathname.startsWith('/setup');
  const isHomeRoute =
    location.pathname === '/' || location.pathname === '/home';
  const { selectedProject, projects } = useAppSelector(state => state.projects);
  const { history, notificationsById } = useAppSelector(state => state.alerts);
  const { status, error } = useTaskExecutionStatus();
  const {
    versionInfo,
    isLoading: isVersionLoading,
    loadBuildVersion,
  } = useBuildVersion();
  const [isCopied, setIsCopied] = React.useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = React.useState(false);
  const copyTimeoutRef = React.useRef<number | null>(null);

  const currentProject = matchProjectEditor?.params.projectID
    ? selectedProject?.id === matchProjectEditor.params.projectID
      ? selectedProject
      : projects?.find(
          project => project.id === matchProjectEditor.params.projectID
        )
    : undefined;
  const currentProjectName = currentProject?.name;

  const queuedStatuses = new Set<TaskExecutionStatus | 'IDLE'>([
    'QUEUED',
    'ASSIGNED',
    'PENDING',
  ]);
  const runningStatuses = new Set<TaskExecutionStatus | 'IDLE'>([
    'STARTED',
    'RUNNING',
  ]);
  const isQueued = queuedStatuses.has(status);
  const isRunning = runningStatuses.has(status);
  const isSuccess = status === 'SUCCESS';
  const isError = status === 'ERROR' || Boolean(error);
  const isCancelRequested = status === 'CANCEL_REQUESTED';
  const isCancelled = status === 'CANCELLED';

  const projectBadgeVariant: ProjectBadgeVariant = isError
    ? 'error'
    : isSuccess
      ? 'success'
      : isCancelRequested || isCancelled
        ? 'cancel'
        : isRunning
          ? 'running'
          : isQueued
            ? 'queued'
            : 'default';

  const dotBlink = isRunning || isCancelRequested;
  const statusLabels: Record<TaskExecutionStatus | 'IDLE', string> = {
    IDLE: 'Нет активной задачи',
    QUEUED: 'В очереди',
    ASSIGNED: 'Назначена',
    PENDING: 'Ожидает запуска',
    STARTED: 'Запущена',
    RUNNING: 'Выполняется',
    SUCCESS: 'Успешно завершена',
    ERROR: 'Ошибка выполнения',
    CANCELLED: 'Отменена',
    CANCEL_REQUESTED: 'Отмена запрошена',
  };
  const statusLabel = statusLabels[status] ?? 'Неизвестный статус';
  const tooltipLabel = isCopied ? 'Скопировано' : statusLabel;

  const branchName = '';
  const buildVersion = versionInfo?.version?.trim() ?? '';

  const handleCopyProjectName = React.useCallback(async () => {
    if (!currentProjectName || !navigator?.clipboard?.writeText) return;

    try {
      await navigator.clipboard.writeText(currentProjectName);
    } catch {
      return;
    }

    if (copyTimeoutRef.current) {
      window.clearTimeout(copyTimeoutRef.current);
    }
    setIsCopied(true);
    copyTimeoutRef.current = window.setTimeout(() => {
      setIsCopied(false);
      copyTimeoutRef.current = null;
    }, 1200);
  }, [currentProjectName]);

  React.useEffect(
    () => () => {
      if (copyTimeoutRef.current) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!buildVersion && !isVersionLoading) {
      void loadBuildVersion();
    }
  }, [buildVersion, isVersionLoading, loadBuildVersion]);

  const historyItems = React.useMemo(() => {
    return [...history]
      .reverse()
      .map(id => notificationsById[id])
      .filter(Boolean)
      .filter(n => !n.dismissed);
  }, [history, notificationsById]);

  const unreadCount = historyItems.length;

  if (isSignInRoute || isSetupRoute || isHomeRoute) {
    return null;
  }

  return (
    <>
      <Panel component='header' padding='none' sx={headerPanelSx}>
        <Box component='nav' aria-label='Header navigation' sx={headerNavSx}>
          <Box sx={headerBrandGroupSx}>
            <Box
              component={RouterLink}
              to={landingPath(user?.permissions) ?? '/'}
              aria-label='На главную'
              sx={headerBrandButtonSx}
            >
              <Box
                component='img'
                src='/Denvic-logo.svg'
                alt=''
                sx={logoImageSx}
              />

              <Typography component='div' sx={productTitleSx}>
                <Box component='span' sx={productTitleBrandSx}>
                  Denvic
                </Box>
                <Box component='span' sx={productTitleMetaRowSx}>
                  <Box component='span' sx={productTitleAccentSx}>
                    Visual Transformer
                  </Box>
                  {buildVersion ? (
                    <Box component='span' sx={productVersionSx}>
                      {buildVersion}
                    </Box>
                  ) : null}
                </Box>
              </Typography>
            </Box>
          </Box>

          <Box component='span' aria-hidden='true' sx={headerBrandDividerSx} />

          <Box sx={headerNavContentSx}>
            {showProjects && (
              <Button
                component={RouterLink as React.ElementType}
                {...({ to: '/projects' } as { to: string })}
                variant='outline'
                size='xs'
                startIcon={<FolderOutlinedIcon />}
                sx={breadcrumbButtonSx}
              >
                Проекты
              </Button>
            )}

            {showProjects && currentProjectName ? (
              <>
                <ChevronRightIcon sx={chevronSx} />

                <Box sx={currentProjectSx}>
                  <Tooltip title={tooltipLabel} placement='bottom'>
                    <Button
                      variant='outline'
                      size='xs'
                      onClick={handleCopyProjectName}
                      sx={getProjectStatusButtonSx({
                        variant: projectBadgeVariant,
                        copied: isCopied,
                      })}
                    >
                      <Box component='span' sx={projectStatusContentSx}>
                        <Box
                          component='span'
                          sx={getStatusDotSx({
                            variant: projectBadgeVariant,
                            blink: dotBlink,
                          })}
                        />
                        <Box component='span' sx={projectStatusLabelSx}>
                          {currentProjectName}
                        </Box>
                      </Box>
                    </Button>
                  </Tooltip>
                  {branchName && (
                    <Box component='span' sx={branchBadgeSx}>
                      <Box component='span' sx={branchDotSx} />
                      {branchName}
                    </Box>
                  )}
                </Box>
              </>
            ) : null}
          </Box>
        </Box>

        <Box sx={headerActionsSx}>
          <SettingsLink />
          <IconButton
            size='sm'
            onClick={() => setIsNotificationOpen(true)}
            aria-label='Открыть центр уведомлений'
            sx={{ color: 'text.secondary' }}
          >
            <MuiBadge
              badgeContent={unreadCount}
              max={99}
              invisible={unreadCount === 0}
              color='error'
              sx={notificationBadgeSx}
            >
              <NotificationsNoneOutlinedIcon fontSize='small' />
            </MuiBadge>
          </IconButton>

          <UserMenu />
        </Box>
      </Panel>

      <NotificationCenter
        open={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
    </>
  );
}
