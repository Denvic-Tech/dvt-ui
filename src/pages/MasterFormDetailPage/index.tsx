import { useEffect, useId, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { skipToken } from '@reduxjs/toolkit/query';
import { IconArrowLeft, IconPencil } from '@tabler/icons-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { MasterFormDataTab } from '@/widgets/master-forms/data-tab';
import { MasterFormFieldsTab } from '@/widgets/master-forms/fields-tab';
import { MasterFormVersionsTab } from '@/widgets/master-forms/versions-tab';

import { useGetMasterFormQuery } from '@/entities/master-form';

import type { MasterFormDetailsSchema } from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import {
  Alert,
  Badge,
  Button,
  Page,
  Panel,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/shared/ui/primitives';

import { EditMasterFormMetaDialog } from './ui/EditMasterFormMetaDialog';

const WORKSPACE_TABS = [
  { value: 'data', label: 'Данные' },
  { value: 'fields', label: 'Поля' },
  { value: 'versions', label: 'Версии' },
] as const;

type WorkspaceTab = (typeof WORKSPACE_TABS)[number]['value'];

function MasterFormWorkspace({
  details,
}: {
  details: MasterFormDetailsSchema;
}) {
  const { form, active_version: active, migrating_version: draft } = details;
  const tabId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<
    number | 'migrating' | null
  >(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const requestedTab = searchParams.get('tab');
  const activeTab: WorkspaceTab =
    requestedTab === 'fields' || requestedTab === 'versions'
      ? requestedTab
      : 'data';
  const [openedTabs, setOpenedTabs] = useState<WorkspaceTab[]>([activeTab]);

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
    if (version !== undefined) setSelectedVersionNumber(version);
    setActiveTab('data');
  };

  const tabContent = {
    data: (
      <MasterFormDataTab
        details={details}
        selectedVersionNumber={selectedVersionNumber}
        onSelectVersionNumber={setSelectedVersionNumber}
      />
    ),
    fields: (
      <MasterFormFieldsTab details={details} onSwitchToDataTab={openDataTab} />
    ),
    versions: (
      <MasterFormVersionsTab
        details={details}
        onOpenVersionInDataTab={openDataTab}
      />
    ),
  };

  return (
    <>
      <Panel padding='lg'>
        <Stack spacing={2}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            alignItems='flex-start'
            justifyContent='space-between'
            spacing={2}
          >
            <Stack spacing={0.5} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography component='h1' variant='h4'>
                {form.name}
              </Typography>
              {form.description && (
                <Typography
                  color='text.secondary'
                  sx={{ whiteSpace: 'pre-wrap' }}
                >
                  {form.description}
                </Typography>
              )}
            </Stack>
            <Button
              variant='outline'
              size='sm'
              startIcon={<IconPencil size={16} />}
              onClick={() => setIsEditOpen(true)}
            >
              Изменить название и описание
            </Button>
          </Stack>

          <Stack direction='row' flexWrap='wrap' gap={1}>
            {active && (
              <Badge variant='primary'>
                v{active.version_number}
                {active.version_tag && ` · ${active.version_tag}`}
              </Badge>
            )}
            <Badge>Строки · {details.row_count}</Badge>
            <Badge>Проекты · {details.reader_project_count}</Badge>
          </Stack>

          {draft && (
            <Button
              variant='outline'
              onClick={() => openDataTab('migrating')}
              sx={{
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
                py: 1,
              }}
            >
              <Badge variant='warning'>
                Черновик миграции v{draft.version_number}
              </Badge>
              Открыть черновик
            </Button>
          )}
        </Stack>
      </Panel>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <Panel padding='sm' sx={{ py: 0 }}>
          <TabsList>
            {WORKSPACE_TABS.map(({ value, label }) => (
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
        </Panel>
        {WORKSPACE_TABS.map(({ value }) => (
          <Box
            key={value}
            role='tabpanel'
            id={`${tabId}-${value}-panel`}
            aria-labelledby={`${tabId}-${value}`}
            hidden={activeTab !== value}
            sx={{ mt: 2 }}
          >
            {(activeTab === value || openedTabs.includes(value)) &&
              tabContent[value]}
          </Box>
        ))}
      </Tabs>

      {isEditOpen && (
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
    <Page sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Box>
          <Button
            component={Link}
            {...{ to: '/master-forms' }}
            variant='outline'
            size='sm'
            startIcon={<IconArrowLeft size={16} />}
          >
            К мастер-формам
          </Button>
        </Box>

        {(isNotFound || isError) && (
          <Alert variant='destructive'>
            {isNotFound
              ? 'Мастер-форма не найдена.'
              : 'Не удалось загрузить мастер-форму.'}
          </Alert>
        )}
        {details && !isNotFound ? (
          <MasterFormWorkspace key={details.form.id} details={details} />
        ) : isFetching ? (
          <Panel
            padding='lg'
            aria-busy='true'
            aria-label='Загрузка мастер-формы'
          >
            <Stack spacing={2}>
              <Skeleton width='45%' height={40} />
              <Skeleton width='65%' />
              <Skeleton height={140} />
            </Stack>
          </Panel>
        ) : null}
      </Stack>
    </Page>
  );
}
