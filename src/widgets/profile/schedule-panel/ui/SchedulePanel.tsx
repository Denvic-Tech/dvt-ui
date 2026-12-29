import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import { Box, Button, Divider, Menu, Stack, Tooltip } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { IconCalendarTime, IconPencil, IconPlus } from '@tabler/icons-react';

import { useAlert } from '@/app/notifications';

import {
  buildRetryPayload,
  buildRetrySettings,
  DEFAULT_RETRY_SETTINGS,
  isRetrySettingsValid,
  type RetrySettingsFormData,
} from '@/widgets/profile/schedule-panel/model/retrySettings';
import { CronBuilder } from '@/widgets/profile/schedule-panel/ui/CronBuilder';

import { normalizeRole, useCurrentUser } from '@/entities/user';
import { useTimeZone } from '@/entities/user/model/useTimeZone';

import {
  client,
  type ProjectReadSchema,
  type ProjectSchedulePatchRequest,
  type ProjectScheduleRequest,
  type ProjectScheduleResponse,
  type ScheduleCapabilities,
} from '@/shared/gatewayClient';
import { isApiError } from '@/shared/lib/errors';
import { useDelayedLoading } from '@/shared/lib/hooks/useDelayedLoading';
import { useConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  CancelButton,
  CreateButton,
} from '@/shared/ui/create-entity-dialog/styles';
import { PageLayout } from '@/shared/ui/page-layout';
import { SingleOptionDropdownSelect } from '@/shared/ui/select/SingleOptionDropdownSelect';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';
import { TokenDialog } from '@/shared/ui/token-form';
import {
  getTokenListBoxHeight,
  TokenListBox,
  TokenListCreateButton,
  TokenListEmptyLink,
  TokenListEmptyState,
  TokenListScroll,
} from '@/shared/ui/token-list';

import { useSchedulePreview } from '../model/useSchedulePreview';

import { ClockHolds } from './ClockHolds';
import { ScheduleForecast } from './ScheduleForecast';
import { ScheduleRow, ScheduleRowSkeleton } from './ScheduleRow';
import * as S from './styles';

type ScheduleEntry = ProjectScheduleResponse;
type ScheduleFormData = ProjectScheduleRequest;
type SchedulePatchData = ProjectSchedulePatchRequest;
type ProjectOption = Pick<ProjectReadSchema, 'id' | 'name' | 'user_email'>;

const SKELETON_ROWS = [
  { nameWidth: 180 },
  { nameWidth: 132 },
  { nameWidth: 216 },
  { nameWidth: 156 },
];

const RETRY_BACKOFF_OPTIONS = [
  { value: 'fixed', label: 'Фиксированная' },
  { value: 'exponential', label: 'Экспоненциальная' },
];

// Options use the same text as the select trigger.
const retryBackoffOptionTextSx: SxProps<Theme> = theme => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: 13,
  fontWeight: 400,
  color: 'text.primary',
});

type RetryFieldLabelProps = {
  children: React.ReactNode;
  htmlFor?: string;
  tooltip: string;
};

const RetryFieldLabel: React.FC<RetryFieldLabelProps> = ({
  children,
  htmlFor,
  tooltip,
}) => (
  <S.RetryFieldLabel htmlFor={htmlFor}>
    {children}
    <Tooltip title={tooltip} placement='top' arrow>
      <S.RetryHelpIcon
        tabIndex={0}
        aria-label={`Подсказка: ${String(children).toLowerCase()}`}
      >
        <HelpOutlineRoundedIcon sx={{ fontSize: 14 }} />
      </S.RetryHelpIcon>
    </Tooltip>
  </S.RetryFieldLabel>
);

const defaultFormData: ScheduleFormData = {
  project_id: '',
  cron: '0 0 * * *',
  mode: 'full',
  force_exec: false,
};

const buildSchedulePayload = (
  schedule: Pick<ScheduleEntry, 'project_id' | 'cron' | 'mode' | 'force_exec'>
): ScheduleFormData => ({
  project_id: schedule.project_id,
  cron: schedule.cron,
  mode: schedule.mode ?? 'full',
  force_exec: schedule.force_exec ?? false,
});

const buildSchedulePatchPayload = (
  entry: ScheduleEntry,
  form: ScheduleFormData,
  retry: RetrySettingsFormData
): SchedulePatchData => {
  const { project_id: _id, ...current } = buildSchedulePayload(entry);
  const savedRetry = buildRetryPayload(buildRetrySettings(entry));
  const previous = { ...current, ...savedRetry };
  const desired = {
    cron: form.cron,
    mode: form.mode ?? 'full',
    force_exec: form.force_exec ?? false,
    // Hidden inputs are not part of a disable request.
    ...(retry.enabled
      ? buildRetryPayload(retry)
      : { ...savedRetry, max_retries: 0 }),
  };
  return Object.fromEntries(
    Object.entries(desired).filter(
      ([key, value]) => previous[key as keyof typeof previous] !== value
    )
  );
};

const resolveEnabled = (schedule: ScheduleEntry) => !schedule.disabled;

export const SchedulePanel: React.FC = () => {
  const { showAlert } = useAlert();
  const { confirm } = useConfirmDialog();
  const { user: currentUser } = useCurrentUser();
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [schedulerUnavailableMessage, setSchedulerUnavailableMessage] =
    useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null);
  const [projectMenuAnchor, setProjectMenuAnchor] =
    useState<HTMLElement | null>(null);
  const [projectMenuWidth, setProjectMenuWidth] = useState<
    number | undefined
  >();
  const [projectSearch, setProjectSearch] = useState('');
  const [pendingByProjectId, setPendingByProjectId] = useState<
    Record<string, boolean>
  >({});
  const [formData, setFormData] = useState<ScheduleFormData>(defaultFormData);
  const [retrySettings, setRetrySettings] = useState<RetrySettingsFormData>(
    DEFAULT_RETRY_SETTINGS
  );

  const viewer = useTimeZone();
  const [capability, setCapability] = useState<ScheduleCapabilities | null>(
    null
  );
  const [zone, setZone] = useState('UTC');
  const [draftV2, setDraftV2] = useState(false);
  const latestRequest = useRef(0);
  const [instanceRevision, setInstanceRevision] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const [recheck, setRecheck] = useState(0);
  const allowZones = Boolean(
    viewer.zonedSchedulesEnabled && capability?.zoned_schedules_enabled
  );
  const ruleChanged =
    !editingEntry ||
    (editingEntry.time_zone ?? 'UTC') !== zone ||
    formData.cron !== editingEntry.cron;
  const protocolChanged =
    draftV2 !== viewer.supported || draftV2 !== Boolean(capability);
  const lockedRule =
    ruleChanged &&
    !allowZones &&
    (zone !== 'UTC' || (editingEntry?.time_zone ?? 'UTC') !== 'UTC');
  const defaultChanged =
    instanceRevision !== undefined &&
    capability &&
    (instanceRevision !== String(capability.instance_time_zone_revision) ||
      zone !== capability.instance_time_zone);
  const forecast = useSchedulePreview(
    dialogOpen &&
      capability &&
      !protocolChanged &&
      !defaultChanged &&
      formData.project_id &&
      formData.cron.trim()
      ? {
          project_id: formData.project_id,
          cron: formData.cron,
          time_zone: zone,
          ...(instanceRevision ? { instance_revision: instanceRevision } : {}),
        }
      : null,
    JSON.stringify([recheck, capability?.calculation_version, allowZones])
  );
  const preview = forecast?.preview;
  const changingZone = Boolean(
    editingEntry && (editingEntry.time_zone ?? 'UTC') !== zone
  );
  const currentUserRole = normalizeRole(currentUser?.role);
  const canShowProjectAuthor =
    currentUserRole === 'admin' || currentUserRole === 'superadmin';

  const projectNames = useMemo(
    () =>
      Object.fromEntries(
        projects.map(project => [project.id, project.name || project.id])
      ),
    [projects]
  );
  const filteredProjects = useMemo(() => {
    const normalizedQuery = projectSearch.trim().toLowerCase();

    // Legacy POST replaces the entire schedule. Existing rules must use edit.
    const scheduled = new Set(schedules.map(entry => entry.project_id));
    return projects.filter(project => {
      if (scheduled.has(project.id)) return false;
      if (!normalizedQuery) return true;
      const name = (project.name || project.id).toLowerCase();
      const email = project.user_email?.toLowerCase() ?? '';
      const id = project.id.toLowerCase();

      return (
        name.includes(normalizedQuery) ||
        email.includes(normalizedQuery) ||
        id.includes(normalizedQuery)
      );
    });
  }, [projectSearch, projects, schedules]);

  const fetchData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    try {
      const projResp = await client.projects.get();
      if (request !== latestRequest.current) return;
      const projectsList = (projResp as { data?: unknown })?.data ?? projResp;
      const validProjects = Array.isArray(projectsList) ? projectsList : [];
      setProjects(validProjects as ProjectOption[]);

      if (validProjects.length > 0) {
        try {
          const features = viewer.supported
            ? (
                await client.projects.scheduler.v2.capabilities.get(
                  {},
                  { requestValidator: async data => data, silent: true }
                )
              ).data
            : null;
          if (viewer.supported && !features?.calculation_version)
            throw new Error('Scheduler capability missing');
          if (request !== latestRequest.current) return;
          const resp = await (
            features
              ? client.projects.scheduler.v2.scheduled
              : client.projects.scheduler.scheduled
          ).get(
            {},
            {
              requestValidator: async data => data,
              silent: true,
            }
          );

          if (request !== latestRequest.current) return;
          setCapability(features);
          setSchedulerUnavailableMessage(null);
          const taskData = (resp as { data?: unknown })?.data ?? resp;
          setSchedules(
            Array.isArray(taskData) ? (taskData as ScheduleEntry[]) : []
          );
        } catch (error) {
          if (request !== latestRequest.current) return;
          setSchedules([]);
          setCapability(null);
          setSchedulerUnavailableMessage(
            'Проверьте доступность и совместимость сервиса расписаний.'
          );

          if (isApiError(error) && error.payload.status === 503) {
            setSchedulerUnavailableMessage(
              error.payload.description ??
                'Сервис расписаний временно недоступен. Попробуйте позже.'
            );
          } else {
            throw error;
          }
        }
      } else {
        setSchedules([]);
        setCapability(null);
        setSchedulerUnavailableMessage(null);
      }
    } catch (error) {
      if (request !== latestRequest.current) return;
      console.error('Ошибка загрузки данных:', error);
      setSchedulerUnavailableMessage(
        'Не удалось получить данные планировщика.'
      );
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [viewer.supported]);

  useEffect(() => {
    void fetchData();
  }, [fetchData, viewer.zonedSchedulesEnabled, viewer.instanceRevision]);

  const handleOpenDialog = (entry?: ScheduleEntry) => {
    if (
      loading ||
      saving ||
      schedulerUnavailableMessage ||
      viewer.supported !== Boolean(capability)
    ) {
      return;
    }

    if (entry) {
      setEditingEntry(entry);
      setFormData(buildSchedulePayload(entry));
      setRetrySettings(buildRetrySettings(entry));
    } else {
      setEditingEntry(null);
      setFormData(defaultFormData);
      setRetrySettings(buildRetrySettings());
    }
    setSaveError('');
    setDraftV2(Boolean(capability));
    setConfirmed('');
    const inherit =
      !entry &&
      allowZones &&
      viewer.mode === 'instance' &&
      !viewer.fallback &&
      capability;
    setZone(
      entry?.time_zone ??
        (entry || !allowZones
          ? 'UTC'
          : inherit
            ? inherit.instance_time_zone
            : viewer.zone)
    );
    setInstanceRevision(
      inherit ? String(inherit.instance_time_zone_revision) : undefined
    );
    setDialogOpen(true);
  };

  const handleOpenProjectMenu = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (editingEntry) {
      return;
    }

    if (projectMenuAnchor) {
      handleCloseProjectMenu();
      return;
    }

    setProjectSearch('');
    setProjectMenuWidth(event.currentTarget.clientWidth);
    setProjectMenuAnchor(event.currentTarget);
  };

  const handleCloseProjectMenu = () => {
    setProjectMenuAnchor(null);
    setProjectSearch('');
  };

  const handleSave = async () => {
    if (saveBlocked) return;
    setSaving(true);
    setSaveError('');
    try {
      const api = client.projects.scheduler;
      if (!capability && (viewer.supported || zone !== 'UTC'))
        throw new Error('Проверьте версию планировщика');
      if (editingEntry) {
        const body = buildSchedulePatchPayload(
          editingEntry,
          formData,
          retrySettings
        );
        if (capability) {
          if (!editingEntry.row_version)
            throw new Error('Нет версии расписания');
          if (ruleChanged && !preview) return;
          if (Object.keys(body).length || changingZone)
            await api.v2.schedule.projectId(editingEntry.project_id).patch({
              body: {
                ...body,
                expected_row_version: editingEntry.row_version,
                ...(ruleChanged
                  ? {
                      time_zone: zone,
                      preview_token: preview?.preview_token ?? null,
                      ...(instanceRevision
                        ? { instance_revision: instanceRevision }
                        : {}),
                    }
                  : {}),
              },
            });
        } else if (Object.keys(body).length)
          await api.schedule.projectId(editingEntry.project_id).patch({ body });
      } else {
        const body = {
          ...formData,
          ...buildRetryPayload(
            retrySettings.enabled ? retrySettings : DEFAULT_RETRY_SETTINGS
          ),
        };
        if (capability) {
          if (!preview) return;
          await api.v2.schedule.post({
            body: {
              ...body,
              time_zone: zone,
              preview_token: preview.preview_token,
              ...(instanceRevision
                ? { instance_revision: instanceRevision }
                : {}),
            },
          });
        } else await api.schedule.post({ body });
      }
      setDialogOpen(false);
      await fetchData();
    } catch (error) {
      const detail = isApiError(error) ? error.payload.description : null;
      setSaveError(
        detail ||
          'Не удалось подтвердить сохранение. Сверьте текущее расписание перед повторной отправкой.'
      );
      setConfirmed('');
      setRecheck(i => i + 1);
      await fetchData();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: ScheduleEntry) => {
    const projectId = entry.project_id;
    const confirmed = await confirm({
      title: 'Удалить расписание?',
      message: 'Расписание будет удалено без возможности восстановления.',
      confirmLabel: 'Удалить',
      cancelLabel: 'Отмена',
      confirmColor: 'error',
    });
    if (!confirmed) return;

    try {
      if (capability && entry.row_version)
        await client.projects.scheduler.v2.schedule
          .projectId(projectId)
          .delete({ query: { expected_row_version: entry.row_version } });
      else if (!viewer.supported && (entry.time_zone ?? 'UTC') === 'UTC')
        await client.projects.scheduler.schedule.projectId(projectId).delete();
      else throw new Error('Refresh required');
      setSchedules(prev =>
        prev.filter(schedule => schedule.project_id !== projectId)
      );
    } catch (error) {
      console.error('Ошибка при удалении:', error);
      await fetchData();
      showAlert({
        type: 'error',
        title: 'Не удалось подтвердить удаление. Проверьте текущее расписание.',
      });
    }
  };

  const handleToggle = useCallback(
    async (schedule: ScheduleEntry) => {
      const projectId = schedule.project_id;
      const currentlyEnabled = resolveEnabled(schedule);

      setPendingByProjectId(prev => ({ ...prev, [projectId]: true }));
      try {
        const api = client.projects.scheduler;
        if (capability && schedule.row_version) {
          let previewToken: string | undefined;
          if (!currentlyEnabled) {
            const { data } = await api.v2.preview.post({
              body: {
                project_id: projectId,
                cron: schedule.cron,
                time_zone: schedule.time_zone ?? 'UTC',
              },
            });
            if (
              !(await confirm({
                title: 'Включить расписание?',
                message:
                  'Ближайшие запуски · ' +
                  data.time_zone +
                  ' · ' +
                  data.next_runs
                    .map(item => item.local_time.replace('T', ' '))
                    .join(', '),
                confirmLabel: 'Включить',
                cancelLabel: 'Отмена',
              }))
            )
              return;
            previewToken = data.preview_token;
          } else if (
            schedule.latest_run_chain &&
            !schedule.latest_run_chain.finished_at &&
            !(await confirm({
              title: 'Отключить расписание?',
              message:
                'Активная цепочка повторов будет отменена. Запущенная задача продолжит работу.',
              confirmLabel: 'Отключить',
              cancelLabel: 'Отмена',
            }))
          )
            return;
          await api.v2.schedule.projectId(projectId).patch({
            body: {
              disabled: currentlyEnabled,
              expected_row_version: schedule.row_version,
              ...(previewToken ? { preview_token: previewToken } : {}),
            },
          });
        } else if (!viewer.supported && (schedule.time_zone ?? 'UTC') === 'UTC')
          await api.schedule
            .projectId(projectId)
            .patch({ body: { disabled: currentlyEnabled } });
        else throw new Error('Refresh required');
        await fetchData();
      } catch (error) {
        console.error('Failed to toggle schedule:', error);
        await fetchData();
        showAlert({
          type: 'error',
          title: 'Не удалось обновить расписание.',
          description: currentlyEnabled
            ? 'Выключение расписания завершилось ошибкой.'
            : 'Включение расписания завершилось ошибкой.',
        });
      } finally {
        setPendingByProjectId(prev => {
          const next = { ...prev };
          delete next[projectId];
          return next;
        });
      }
    },
    [showAlert, capability, fetchData, viewer.supported, confirm]
  );

  const suspend = async (entry: ScheduleEntry) => {
    if (!entry.row_version) return;
    const resume = Boolean(entry.suspension_reason);
    if (
      !(await confirm({
        title: resume ? 'Возобновить запуски?' : 'Приостановить новые запуски?',
        message:
          'Текущая цепочка повторов сохраняется. Пропущенные запуски не будут повторены.',
        confirmLabel: resume ? 'Возобновить' : 'Приостановить',
        cancelLabel: 'Отмена',
      }))
    )
      return;
    try {
      await client.projects.scheduler.v2.suspend
        .projectId(entry.project_id)
        .post({
          body: {
            expected_row_version: entry.row_version,
            reason: resume ? null : 'Приостановлено суперадминистратором',
          },
        });
    } catch {
      showAlert({
        type: 'error',
        title: 'Не удалось изменить состояние расписания.',
      });
    }
    await fetchData();
  };
  const latest = schedules.find(
    item => item.project_id === formData.project_id
  );
  const stale =
    !loading &&
    !schedulerUnavailableMessage &&
    (editingEntry
      ? !latest ||
        latest.row_version !== editingEntry.row_version ||
        (!draftV2 &&
          (latest.cron !== editingEntry.cron ||
            latest.disabled !== editingEntry.disabled ||
            JSON.stringify(buildRetrySettings(latest)) !==
              JSON.stringify(buildRetrySettings(editingEntry))))
      : Boolean(latest));
  const saveBlocked =
    saving ||
    loading ||
    stale ||
    protocolChanged ||
    lockedRule ||
    Boolean(schedulerUnavailableMessage) ||
    (draftV2 &&
      ruleChanged &&
      (!preview || (changingZone && confirmed !== preview.preview_token))) ||
    !formData.project_id ||
    !formData.cron.trim() ||
    !isRetrySettingsValid(retrySettings);

  // Reloads after saving must not bring the skeleton back over the list.
  const hasLoadedRef = useRef(false);
  if (!loading) {
    hasLoadedRef.current = true;
  }
  const isLoadingList = !hasLoadedRef.current;
  const showSkeleton = useDelayedLoading(isLoadingList);

  return (
    <>
      <PageLayout
        width='default'
        title='Schedule Projects'
        icon={IconCalendarTime}
        headerActions={
          <TokenListCreateButton
            disableRipple
            disabled={
              loading ||
              saving ||
              Boolean(schedulerUnavailableMessage) ||
              projects.length === 0
            }
            onClick={() => handleOpenDialog()}
          >
            <AddRoundedIcon sx={{ fontSize: 16 }} />
            Создать запуск
          </TokenListCreateButton>
        }
        fitContent
      >
        {schedulerUnavailableMessage ? (
          <S.SchedulerWarning>
            <S.SchedulerWarningTitle>
              Сервис расписаний недоступен
            </S.SchedulerWarningTitle>
            <S.SchedulerWarningText>
              {schedulerUnavailableMessage}{' '}
              <button
                type='button'
                onClick={() => void fetchData()}
                disabled={loading}
              >
                Обновить
              </button>
            </S.SchedulerWarningText>
          </S.SchedulerWarning>
        ) : null}

        {capability && (
          <ClockHolds
            projectNames={projectNames}
            onResolved={() => void fetchData()}
          />
        )}
        <TokenListBox
          aria-label='Расписания'
          sx={{ flex: `0 1 ${getTokenListBoxHeight(schedules.length)}px` }}
        >
          {showSkeleton ? (
            SKELETON_ROWS.map(row => (
              <ScheduleRowSkeleton
                key={row.nameWidth}
                nameWidth={row.nameWidth}
              />
            ))
          ) : isLoadingList ? null : schedulerUnavailableMessage &&
            schedules.length === 0 ? (
            <TokenListEmptyState title='Список недоступен'>
              Пока невозможно загрузить список расписаний.
            </TokenListEmptyState>
          ) : projects.length === 0 ? (
            <TokenListEmptyState title='Проектов пока нет'>
              Для создания расписания нужен доступный проект.
            </TokenListEmptyState>
          ) : schedules.length === 0 ? (
            <TokenListEmptyState title='Расписаний пока нет'>
              <TokenListEmptyLink
                type='button'
                onClick={() => handleOpenDialog()}
              >
                Создайте запуск
              </TokenListEmptyLink>
              , чтобы проект выполнялся по расписанию.
            </TokenListEmptyState>
          ) : (
            <TokenListScroll>
              {schedules.map(schedule => (
                <ScheduleRow
                  key={`${schedule.project_id}-${schedule.cron}`}
                  schedule={schedule}
                  name={
                    projectNames[schedule.project_id] || schedule.project_id
                  }
                  isPending={
                    loading ||
                    Boolean(schedulerUnavailableMessage) ||
                    pendingByProjectId[schedule.project_id] === true ||
                    (!allowZones &&
                      Boolean(schedule.disabled) &&
                      (schedule.time_zone ?? 'UTC') !== 'UTC')
                  }
                  onSuspend={
                    capability && currentUserRole === 'superadmin'
                      ? () => void suspend(schedule)
                      : undefined
                  }
                  onToggle={() => void handleToggle(schedule)}
                  onEdit={() => handleOpenDialog(schedule)}
                  onDelete={() => void handleDelete(schedule)}
                />
              ))}
            </TokenListScroll>
          )}
        </TokenListBox>
      </PageLayout>

      <TokenDialog
        open={dialogOpen}
        icon={
          editingEntry ? <IconPencil stroke={1.5} /> : <IconPlus stroke={1.5} />
        }
        title={editingEntry ? 'Настройка' : 'Новый запуск'}
        subtitle={
          editingEntry
            ? projectNames[editingEntry.project_id] || editingEntry.project_id
            : 'Выберите проект и расписание запуска'
        }
        actions={
          <>
            <CancelButton
              type='button'
              disabled={saving}
              onClick={() => setDialogOpen(false)}
            >
              Отмена
            </CancelButton>
            <CreateButton
              type='button'
              onClick={() => void handleSave()}
              disabled={saveBlocked}
            >
              {editingEntry ? 'Сохранить изменения' : 'Создать'}
            </CreateButton>
          </>
        }
      >
        <Stack
          spacing={2.5}
          divider={<Divider flexItem sx={{ borderColor: '#f3f4f6' }} />}
        >
          <Box>
            <S.ProjectSelectButton
              type='button'
              aria-label='Проект'
              disabled={!!editingEntry}
              onClick={handleOpenProjectMenu}
            >
              <S.ProjectSelectText placeholder={!formData.project_id}>
                {formData.project_id
                  ? projectNames[formData.project_id] || formData.project_id
                  : 'Выберите проект...'}
              </S.ProjectSelectText>
              <S.ChevronIcon
                open={Boolean(projectMenuAnchor)}
                hidden={!!editingEntry}
              >
                <svg
                  width='16'
                  height='16'
                  viewBox='0 0 16 16'
                  fill='none'
                  xmlns='http://www.w3.org/2000/svg'
                >
                  <path
                    d='M4 6.5L8 10L12 6.5'
                    stroke='currentColor'
                    strokeWidth='1.6'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </svg>
              </S.ChevronIcon>
            </S.ProjectSelectButton>
            <Menu
              anchorEl={projectMenuAnchor}
              open={Boolean(projectMenuAnchor)}
              onClose={handleCloseProjectMenu}
              variant='menu'
              disableAutoFocusItem
              transitionDuration={{ enter: 100, exit: 0 }}
              anchorOrigin={{
                vertical: 'bottom',
                horizontal: 'left',
              }}
              transformOrigin={{
                vertical: 'top',
                horizontal: 'left',
              }}
              MenuListProps={{ disablePadding: true }}
              PaperProps={{
                style: {
                  width: projectMenuWidth,
                  borderRadius: 12,
                  border: `1px solid ${S.colors.gray200}`,
                  boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)',
                  marginTop: 6,
                  overflow: 'hidden',
                  maxHeight: 340,
                },
              }}
            >
              <S.ProjectMenuContent>
                <S.ProjectSearchWrap>
                  <S.ProjectSearchInput
                    autoFocus={Boolean(projectMenuAnchor)}
                    type='text'
                    value={projectSearch}
                    placeholder='Поиск проекта...'
                    onChange={event => setProjectSearch(event.target.value)}
                    onKeyDown={event => event.stopPropagation()}
                  />
                </S.ProjectSearchWrap>
                <S.ProjectMenuScrollArea>
                  {filteredProjects.length > 0 ? (
                    filteredProjects.map(project => (
                      <S.ProjectMenuButton
                        key={project.id}
                        type='button'
                        selected={formData.project_id === project.id}
                        onClick={() => {
                          setFormData({
                            ...formData,
                            project_id: project.id,
                          });
                          handleCloseProjectMenu();
                        }}
                      >
                        <S.ProjectMenuLabel>
                          {project.name || project.id}
                        </S.ProjectMenuLabel>
                        {canShowProjectAuthor && project.user_email ? (
                          <S.ProjectAuthorBadge title={project.user_email}>
                            {project.user_email}
                          </S.ProjectAuthorBadge>
                        ) : null}
                      </S.ProjectMenuButton>
                    ))
                  ) : (
                    <S.ProjectMenuEmptyState>
                      {projectSearch.trim()
                        ? 'Ничего не найдено'
                        : 'У всех проектов уже есть расписание'}
                    </S.ProjectMenuEmptyState>
                  )}
                </S.ProjectMenuScrollArea>
              </S.ProjectMenuContent>
            </Menu>
          </Box>
          <S.RetrySection>
            <S.RetryToggleRow>
              <S.RetryToggleCopy>
                <S.RetryToggleTitle>Повторять при ошибке</S.RetryToggleTitle>
                <S.RetryToggleDescription>
                  Повторно запускать задачу после неудачного выполнения.
                </S.RetryToggleDescription>
              </S.RetryToggleCopy>
              <S.ToggleTrack
                type='button'
                enabled={retrySettings.enabled}
                aria-label='Повторять при ошибке'
                aria-pressed={retrySettings.enabled}
                onClick={() =>
                  setRetrySettings(current => ({
                    ...current,
                    enabled: !current.enabled,
                  }))
                }
              >
                <S.ToggleThumb enabled={retrySettings.enabled} />
              </S.ToggleTrack>
            </S.RetryToggleRow>

            {retrySettings.enabled ? (
              <S.RetrySettingsGrid>
                <S.RetryField>
                  <RetryFieldLabel
                    htmlFor='schedule-max-retries'
                    tooltip='Сколько раз система повторит запуск после неудачного основного запуска.'
                  >
                    КОЛИЧЕСТВО ПОВТОРОВ
                  </RetryFieldLabel>
                  <S.Input
                    id='schedule-max-retries'
                    type='number'
                    min={1}
                    max={10}
                    step={1}
                    value={retrySettings.maxRetries}
                    onChange={event =>
                      setRetrySettings(current => ({
                        ...current,
                        maxRetries: event.target.value,
                      }))
                    }
                  />
                </S.RetryField>

                <S.RetryField>
                  <RetryFieldLabel
                    tooltip={
                      'Фиксированная задержка — одинаковая пауза перед ' +
                      'каждой повторной попыткой. Экспоненциальная — ' +
                      'пауза удваивается после каждой неудачной попытки.'
                    }
                  >
                    ТИП ЗАДЕРЖКИ
                  </RetryFieldLabel>
                  <SingleOptionDropdownSelect
                    ariaLabel='Тип задержки'
                    value={retrySettings.backoff}
                    options={RETRY_BACKOFF_OPTIONS}
                    optionTextSx={retryBackoffOptionTextSx}
                    popperMinWidth={0}
                    textFieldSx={{
                      height: 38,
                      minHeight: 38,
                      padding: '8px 12px',
                      borderRadius: '8px',
                      fontSize: 13,
                    }}
                    onChange={backoff =>
                      setRetrySettings(current => ({
                        ...current,
                        backoff: backoff as 'fixed' | 'exponential',
                      }))
                    }
                  />
                </S.RetryField>

                <S.RetryField>
                  <RetryFieldLabel
                    htmlFor='schedule-retry-delay'
                    tooltip={
                      'Через сколько секунд выполнить первую повторную ' +
                      'попытку. При фиксированной задержке это время ' +
                      'используется для всех повторов.'
                    }
                  >
                    ЗАДЕРЖКА, СЕКУНДЫ
                  </RetryFieldLabel>
                  <S.Input
                    id='schedule-retry-delay'
                    type='number'
                    min={1}
                    max={86400}
                    step={1}
                    value={retrySettings.delaySeconds}
                    onChange={event =>
                      setRetrySettings(current => ({
                        ...current,
                        delaySeconds: event.target.value,
                      }))
                    }
                  />
                </S.RetryField>

                {retrySettings.backoff === 'exponential' ? (
                  <S.RetryField>
                    <RetryFieldLabel
                      htmlFor='schedule-retry-max-delay'
                      tooltip='Максимальная пауза между повторными попытками при экспоненциальной задержке.'
                    >
                      МАКС. ЗАДЕРЖКА, СЕКУНДЫ
                    </RetryFieldLabel>
                    <S.Input
                      id='schedule-retry-max-delay'
                      type='number'
                      min={1}
                      max={86400}
                      step={1}
                      value={retrySettings.maxDelaySeconds}
                      onChange={event =>
                        setRetrySettings(current => ({
                          ...current,
                          maxDelaySeconds: event.target.value,
                        }))
                      }
                    />
                  </S.RetryField>
                ) : null}
              </S.RetrySettingsGrid>
            ) : null}
            {retrySettings.enabled &&
              retrySettings.backoff === 'exponential' &&
              Number(retrySettings.maxDelaySeconds) <
                Number(retrySettings.delaySeconds) && (
                <Box role='alert'>
                  Максимальная задержка не может быть меньше первой.
                </Box>
              )}
          </S.RetrySection>
          <Box>
            {capability && (
              <Box sx={{ mb: 1 }}>
                <TimeZoneSelect
                  label='Часовой пояс расписания'
                  value={zone}
                  disabled={!allowZones || saving}
                  onChange={v => {
                    setZone(v);
                    setInstanceRevision(undefined);
                    setConfirmed('');
                  }}
                />
                {allowZones &&
                  (zone !== capability.instance_time_zone ||
                    defaultChanged ||
                    changingZone) && (
                    <Box
                      sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}
                    >
                      {(zone !== capability.instance_time_zone ||
                        defaultChanged) && (
                        <Button
                          size='small'
                          sx={{ textTransform: 'none', fontSize: 12 }}
                          type='button'
                          onClick={() => {
                            setZone(capability.instance_time_zone);
                            setInstanceRevision(
                              String(capability.instance_time_zone_revision)
                            );
                            setConfirmed('');
                          }}
                        >
                          DVT · {capability.instance_time_zone}
                        </Button>
                      )}
                      {editingEntry && changingZone && (
                        <Button
                          size='small'
                          sx={{ textTransform: 'none', fontSize: 12 }}
                          type='button'
                          onClick={() => {
                            setZone(editingEntry.time_zone ?? 'UTC');
                            setInstanceRevision(undefined);
                            setConfirmed('');
                          }}
                        >
                          Сохранённый пояс · {editingEntry.time_zone ?? 'UTC'}
                        </Button>
                      )}
                    </Box>
                  )}
              </Box>
            )}
            <CronBuilder
              zone={zone}
              key={String(dialogOpen) + formData.project_id}
              value={formData.cron}
              onChange={newCron => setFormData({ ...formData, cron: newCron })}
            />
          </Box>
          {protocolChanged || schedulerUnavailableMessage ? (
            <Box role='alert'>
              Сервис расписаний недоступен или его версия изменилась. Проверьте
              соединение и откройте расписание заново.{' '}
              <button
                type='button'
                disabled={loading}
                onClick={() => void fetchData()}
              >
                Обновить
              </button>
            </Box>
          ) : lockedRule ? (
            <Box role='alert'>
              Изменение расписаний с часовым поясом временно отключено. Черновик
              сохранён в этом окне.
            </Box>
          ) : defaultChanged ? (
            <Box role='alert'>
              Часовой пояс DVT изменился. Выберите актуальный пояс DVT или{' '}
              <button
                type='button'
                onClick={() => setInstanceRevision(undefined)}
              >
                оставить {zone}
              </button>
            </Box>
          ) : (
            capability &&
            formData.project_id && (
              <Box>
                {preview ? (
                  <ScheduleForecast
                    data={preview}
                    viewer={viewer.zone}
                    previous={editingEntry}
                  />
                ) : forecast?.failed ? (
                  <Box role='alert'>
                    Не удалось рассчитать время. Проверьте пояс и CRON.{' '}
                    <button
                      type='button'
                      disabled={loading}
                      onClick={() => {
                        void fetchData();
                        setRecheck(i => i + 1);
                      }}
                    >
                      Обновить
                    </button>
                  </Box>
                ) : (
                  'Расчёт времени…'
                )}
                {changingZone && preview && (
                  <label>
                    <input
                      type='checkbox'
                      checked={confirmed === preview.preview_token}
                      onChange={e =>
                        setConfirmed(
                          e.target.checked ? preview.preview_token : ''
                        )
                      }
                    />
                    Подтверждаю новые даты и время запусков
                  </label>
                )}
              </Box>
            )
          )}
          {(saveError || stale) && (
            <Box role='alert'>
              {saveError ||
                'Расписание изменилось. Обновите данные перед сохранением.'}{' '}
              {latest && (
                <>
                  Сейчас сохранено: {latest.cron} · {latest.time_zone ?? 'UTC'}{' '}
                  <button
                    type='button'
                    onClick={() => handleOpenDialog(latest)}
                  >
                    Загрузить сохранённое
                  </button>
                </>
              )}
            </Box>
          )}
        </Stack>
      </TokenDialog>
    </>
  );
};
