import { useEffect, useId, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { skipToken } from '@reduxjs/toolkit/query';
import { IconArrowLeft, IconPencil } from '@tabler/icons-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { MasterFormDataTab } from '@/widgets/master-forms/data-tab';
import { MasterFormFieldsTab } from '@/widgets/master-forms/fields-tab';
import { MasterFormVersionsTab } from '@/widgets/master-forms/versions-tab';

import {
  useGetMasterFormQuery,
  useMasterFormEditor,
} from '@/entities/master-form';
import { useCurrentUser } from '@/entities/user';

import type { MasterFormDetailsSchema } from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import { can } from '@/shared/lib/permissions';
import {
  Alert,
  Badge,
  Button,
  IconButton,
  Page,
  Panel,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tooltip,
} from '@/shared/ui/primitives';

import { EditMasterFormMetaDialog } from './ui/EditMasterFormMetaDialog';
import { UsageTab } from './ui/UsageTab';
import { useConfirmDataLeave } from './useConfirmDataLeave';

const FORM_TABS = [
  { value: 'data', label: 'Данные' },
  { value: 'fields', label: 'Поля' },
  { value: 'versions', label: 'Версии' },
] as const;
const WORKSPACE_TABS = [
  ...FORM_TABS,
  { value: 'usage', label: 'Где используется' },
] as const;

type WorkspaceTab = (typeof WORKSPACE_TABS)[number]['value'];

function CatalogLink() {
  return (
    <Tooltip title='К мастер-формам'>
      <IconButton
        component={Link}
        {...{ to: '/master-forms' }}
        aria-label='К мастер-формам'
      >
        <IconArrowLeft size={18} />
      </IconButton>
    </Tooltip>
  );
}

function MasterFormWorkspace({
  details,
}: {
  details: MasterFormDetailsSchema;
}) {
  const { form, active_version: active, migrating_version: draft } = details;
  const { user, loading } = useCurrentUser();
  const showProjects = !loading && can(user?.permissions, 'projects');
  const tabs = showProjects ? WORKSPACE_TABS : FORM_TABS;
  const editor = useMasterFormEditor(form.id);
  const readOnly = editor.state !== 'editable';
  const tabId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<
    number | 'migrating' | null
  >(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  useConfirmDataLeave(dirty);
  const requestedTab = searchParams.get('tab');
  const activeTab =
    tabs.find(tab => tab.value === requestedTab)?.value ?? 'data';
  const [openedTabs, setOpenedTabs] = useState<WorkspaceTab[]>([activeTab]);

  useEffect(() => {
    if (loading || showProjects || requestedTab !== 'usage') return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('tab');
    setSearchParams(nextParams, { replace: true, preventScrollReset: true });
  }, [loading, requestedTab, searchParams, setSearchParams, showProjects]);

  useEffect(() => {
    setOpenedTabs(tabs =>
      tabs.includes(activeTab) ? tabs : [...tabs, activeTab]
    );
  }, [activeTab]);

  const setActiveTab = (tab: string) => {
    if (tab === activeTab) return;
    const nextParams = new URLSearchParams(searchParams);
    if (tab === 'data') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', tab);
    }
    setSearchParams(nextParams, { preventScrollReset: true });
  };

  const openDataTab = (version?: number | 'migrating' | null) => {
    if (!dirty && version !== undefined) setSelectedVersionNumber(version);
    setActiveTab('data');
  };

  const tabContent = {
    data: (
      <MasterFormDataTab
        details={details}
        showProjects={showProjects}
        readOnly={readOnly}
        onDirtyChange={setDirty}
        selectedVersionNumber={selectedVersionNumber}
        onSelectVersionNumber={setSelectedVersionNumber}
      />
    ),
    fields: (
      <MasterFormFieldsTab
        details={details}
        readOnly={readOnly || dirty}
        onSwitchToDataTab={openDataTab}
      />
    ),
    versions: (
      <MasterFormVersionsTab
        details={details}
        readOnly={readOnly || dirty}
        disableOpen={dirty}
        onOpenVersionInDataTab={openDataTab}
      />
    ),
    usage: <UsageTab details={details} />,
  };

  return (
    <>
      <Panel padding='sm' sx={{ flexShrink: 0, py: 0.75 }}>
        <Stack direction='row' gap={1} alignItems='center' flexWrap='wrap'>
          <CatalogLink />
          <Typography
            component='h1'
            variant='h6'
            noWrap
            title={form.name}
            sx={{ maxWidth: '55%' }}
          >
            {form.name}
          </Typography>
          <Tooltip title='Изменить название и описание'>
            <span>
              <IconButton
                size='xs'
                aria-label='Изменить название и описание'
                disabled={readOnly || dirty}
                onClick={() => setIsEditOpen(true)}
              >
                <IconPencil size={16} />
              </IconButton>
            </span>
          </Tooltip>
          {form.description && (
            <Tooltip title={form.description}>
              <Typography
                variant='body2'
                color='text.secondary'
                noWrap
                sx={{ flex: '1 1 140px', minWidth: 0 }}
              >
                {form.description}
              </Typography>
            </Tooltip>
          )}
          {active && (
            <Box
              sx={{ ml: 'auto', maxWidth: '100%', overflowWrap: 'anywhere' }}
            >
              <Badge variant='primary' title='Активная версия'>
                v{active.version_number}
                {active.version_tag && ` · ${active.version_tag}`}
              </Badge>
            </Box>
          )}
          {draft && (
            <Button
              variant='ghost'
              size='xs'
              disabled={dirty}
              onClick={() => openDataTab('migrating')}
            >
              <Badge variant='warning'>
                Черновик миграции v{draft.version_number}
              </Badge>
            </Button>
          )}
        </Stack>
        <Stack
          direction='row'
          gap={1}
          alignItems='center'
          justifyContent='space-between'
          flexWrap='wrap'
        >
          <Box sx={{ minWidth: 0 }}>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList>
                {tabs.map(({ value, label }) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    id={`${tabId}-${value}`}
                    aria-controls={`${tabId}-${value}-panel`}
                  >
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </Box>
          <Stack direction='row' gap={1} alignItems='center' flexWrap='wrap'>
            {dirty && (
              <Badge variant='warning'>Есть несохранённые изменения</Badge>
            )}
            <Typography variant='body2' color='text.secondary'>
              Строки · {details.row_count.toLocaleString('ru-RU')}
            </Typography>
            {showProjects && details.reader_project_count != null && (
              <Button
                size='xs'
                variant='ghost'
                onClick={() => setActiveTab('usage')}
              >
                Проекты · {details.reader_project_count}
              </Button>
            )}
          </Stack>
        </Stack>
      </Panel>
      {readOnly && (
        <Alert
          sx={{ flexShrink: 0 }}
          variant={editor.state === 'checking' ? 'info' : 'warning'}
          action={
            editor.state !== 'checking' && (
              <Button size='xs' variant='outline' onClick={editor.retry}>
                Повторить
              </Button>
            )
          }
        >
          {editor.state === 'checking'
            ? 'Проверяем доступ к редактированию…'
            : editor.state === 'locked'
              ? 'Форму уже редактируют в другом окне. Пока доступен только просмотр.'
              : 'Не удалось получить доступ к редактированию. Пока доступен только просмотр.'}
        </Alert>
      )}
      {dirty && (activeTab === 'fields' || activeTab === 'versions') && (
        <Alert
          sx={{ flexShrink: 0 }}
          action={
            <Button size='xs' variant='outline' onClick={() => openDataTab()}>
              К данным
            </Button>
          }
        >
          Чтобы изменить поля или версию, сначала сохраните или отмените правки
          в таблице.
        </Alert>
      )}
      {tabs.map(({ value }) => (
        <Box
          key={value}
          role='tabpanel'
          id={`${tabId}-${value}-panel`}
          aria-labelledby={`${tabId}-${value}`}
          hidden={activeTab !== value}
          sx={{
            display: activeTab === value ? 'flex' : 'none',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            overflow: 'auto',
          }}
        >
          {(activeTab === value || openedTabs.includes(value)) &&
            tabContent[value]}
        </Box>
      ))}
      {isEditOpen && !readOnly && !dirty && (
        <EditMasterFormMetaDialog
          form={form}
          onClose={() => setIsEditOpen(false)}
        />
      )}
    </>
  );
}

export default function MasterFormDetailPage() {
  const { formId } = useParams<'formId'>();
  const {
    currentData: details,
    error,
    isFetching,
    isError,
  } = useGetMasterFormQuery(formId ?? skipToken);
  const isNotFound =
    !formId || (error as ApiErrorPayload | undefined)?.status === 404;

  return (
    <Page
      size='full'
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 420,
        gap: 1.25,
        pb: 1.5,
      }}
    >
      {!details && (
        <Box>
          <CatalogLink />
        </Box>
      )}
      {(isNotFound || isError) && (
        <Alert variant='destructive'>
          {isNotFound
            ? 'Мастер-форма не найдена.'
            : 'Не удалось загрузить мастер-форму.'}
        </Alert>
      )}
      {details ? (
        <MasterFormWorkspace key={details.form.id} details={details} />
      ) : isFetching ? (
        <Panel padding='lg' aria-busy='true' aria-label='Загрузка мастер-формы'>
          <Stack spacing={2}>
            <Skeleton width='45%' height={40} />
            <Skeleton width='65%' />
            <Skeleton height={140} />
          </Stack>
        </Panel>
      ) : null}
    </Page>
  );
}
