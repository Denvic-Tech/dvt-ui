import { useState } from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useListMasterFormVersionsQuery } from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { Alert, Button, Spinner } from '@/shared/ui/primitives';

import type { MasterFormVersionsTabProps } from '../types';

import { describeVersionError } from './model/versionErrors';
import { RestoreVersionDialog } from './ui/RestoreVersionDialog';
import { VersionCard } from './ui/VersionCard';

export function MasterFormVersionsTab(props: MasterFormVersionsTabProps) {
  return <VersionsHistory key={props.details.form.id} {...props} />;
}

function VersionsHistory({
  details,
  onOpenVersionInDataTab,
  readOnly = false,
  disableOpen = false,
}: MasterFormVersionsTabProps) {
  const { currentData, error, isFetching, isError, refetch } =
    useListMasterFormVersionsQuery(details.form.id);
  const [restoreSource, setRestoreSource] =
    useState<MasterFormVersionReadSchema | null>(null);

  const versions = [...(currentData ?? [])].sort(
    (left, right) => right.version_number - left.version_number
  );
  const latest = Math.max(
    details.form.latest_version_number,
    versions[0]?.version_number ?? 0
  );
  const hasMigration =
    details.migrating_version != null ||
    versions.some(version => version.status === 'MIGRATING');

  return (
    <Stack spacing={2} aria-busy={isFetching}>
      {!currentData && isFetching && (
        <Spinner aria-label='Загрузка истории версий' />
      )}
      {isError && (
        <Alert
          variant='destructive'
          action={
            <Button
              type='button'
              variant='ghost'
              size='sm'
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              Повторить
            </Button>
          }
        >
          {describeVersionError(error, 'Не удалось загрузить историю версий.')}
        </Alert>
      )}
      {currentData?.length === 0 && (
        <Typography color='text.secondary'>
          У мастер-формы пока нет версий.
        </Typography>
      )}
      {versions.map((version, index) => (
        <VersionCard
          key={version.id}
          version={version}
          readOnly={readOnly}
          disableOpen={disableOpen}
          previous={versions[index + 1]}
          nextVersionNumber={latest + 1}
          onOpen={() =>
            onOpenVersionInDataTab(
              version.status === 'MIGRATING'
                ? 'migrating'
                : version.version_number
            )
          }
          {...(!readOnly && version.status === 'LOCKED' && !hasMigration
            ? { onRestore: () => setRestoreSource(version) }
            : {})}
        />
      ))}
      {!readOnly && restoreSource && (
        <RestoreVersionDialog
          version={restoreSource}
          nextVersionNumber={latest + 1}
          hasMigration={hasMigration}
          onClose={() => setRestoreSource(null)}
          onRestored={version => {
            setRestoreSource(null);
            onOpenVersionInDataTab(version);
          }}
        />
      )}
    </Stack>
  );
}
