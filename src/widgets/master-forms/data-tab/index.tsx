import { Stack } from '@mui/material';
import type React from 'react';

import {
  useGetMasterFormRowsQuery,
  useListMasterFormVersionsQuery,
} from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { Alert, Button, Select, Spinner } from '@/shared/ui/primitives';

import type { MasterFormDataTabProps } from '../types';

import { readApiError } from './model/issues';
import { DataGrid } from './ui/DataGrid';

type VersionSelection = MasterFormDataTabProps['selectedVersionNumber'];

function versionLabel(version: MasterFormVersionReadSchema) {
  const status = {
    ACTIVE: 'Активна',
    MIGRATING: 'Черновик миграции',
    LOCKED: 'Только чтение',
  };
  const tag = version.status === 'ACTIVE' && version.version_tag;
  return `v${version.version_number}${tag ? ` · ${tag}` : ''} [${status[version.status]}]`;
}

export const MasterFormDataTab: React.FC<MasterFormDataTabProps> = ({
  details,
  readOnly = false,
  showProjects = false,
  onDirtyChange,
  selectedVersionNumber,
  onSelectVersionNumber,
}) => {
  const formId = details.form.id;
  const active = details.active_version;
  const rawDraft = details.migrating_version;
  const includeMigrating =
    selectedVersionNumber === 'migrating' ||
    (rawDraft !== null && selectedVersionNumber === rawDraft.version_number);
  const versionNumber = includeMigrating
    ? (rawDraft?.version_number ?? null)
    : selectedVersionNumber;
  const versions = useListMasterFormVersionsQuery(formId);
  const rows = useGetMasterFormRowsQuery({
    formId,
    versionNumber,
    includeMigrating,
  });
  const response = rows.currentData;
  const draft =
    rawDraft &&
    (!response ||
      response.version.status === 'MIGRATING' ||
      rawDraft.version_number > response.version.version_number)
      ? rawDraft
      : includeMigrating && response?.version.status === 'MIGRATING'
        ? response.version
        : null;
  const snapshot =
    selectedVersionNumber === null &&
    active &&
    response &&
    response.version.version_number < active.version_number
      ? undefined
      : response;
  const history = (versions.currentData ?? [])
    .filter(version => version.status === 'LOCKED')
    .sort((left, right) => right.version_number - left.version_number);
  if (
    snapshot?.version.status === 'LOCKED' &&
    !history.some(
      version => version.version_number === snapshot.version.version_number
    )
  )
    history.unshift(snapshot.version);

  const options = [
    ...(active ? [{ value: 'active', label: versionLabel(active) }] : []),
    ...(draft ? [{ value: 'migrating', label: versionLabel(draft) }] : []),
    ...history.map(version => ({
      value: String(version.version_number),
      label: versionLabel(version),
    })),
  ];
  const selected =
    includeMigrating ||
    (draft && selectedVersionNumber === draft.version_number)
      ? 'migrating'
      : selectedVersionNumber === null ||
          selectedVersionNumber === active?.version_number
        ? 'active'
        : String(selectedVersionNumber);

  const renderSelector = (
    onSelect: (version: VersionSelection) => void,
    disabled = false
  ) => (
    <Select
      sx={{ width: 215, maxWidth: '24vw', height: 32 }}
      inputProps={{ 'aria-label': 'Версия' }}
      disabled={disabled || !options.length}
      options={options}
      placeholder='Выберите версию'
      value={options.some(option => option.value === selected) ? selected : ''}
      onChange={value =>
        onSelect(
          value === 'active'
            ? null
            : value === 'migrating'
              ? value
              : Number(value)
        )
      }
    />
  );

  return (
    <Stack gap={1} sx={{ minWidth: 0, flex: 1, minHeight: 0 }}>
      {versions.isError && (
        <Alert
          variant='warning'
          action={
            <Button
              size='sm'
              variant='ghost'
              onClick={() => void versions.refetch()}
            >
              Повторить
            </Button>
          }
        >
          {
            readApiError(versions.error, 'Не удалось загрузить историю версий.')
              .message
          }
        </Alert>
      )}
      {snapshot &&
      (!includeMigrating || snapshot.version.status === 'MIGRATING') ? (
        <DataGrid
          key={`${formId}:${snapshot.version.id}`}
          readOnly={readOnly}
          showProjects={showProjects}
          onDirtyChange={onDirtyChange}
          snapshot={snapshot}
          draft={draft}
          renderSelector={renderSelector}
          onSelectVersionNumber={onSelectVersionNumber}
          loadLatest={() => rows.refetch().unwrap()}
        />
      ) : (
        <>
          {renderSelector(onSelectVersionNumber)}
          {rows.isFetching ? (
            <Stack direction='row' gap={1} alignItems='center' role='status'>
              <Spinner /> Загрузка строк…
            </Stack>
          ) : rows.isError ? (
            <Alert
              variant='destructive'
              action={
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => void rows.refetch()}
                >
                  Повторить
                </Button>
              }
            >
              {readApiError(rows.error, 'Не удалось загрузить строки.').message}
            </Alert>
          ) : (
            <Alert>
              {includeMigrating
                ? 'Черновик миграции недоступен.'
                : 'У мастер-формы пока нет доступной версии.'}
            </Alert>
          )}
        </>
      )}
    </Stack>
  );
};
