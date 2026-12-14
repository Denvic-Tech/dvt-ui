import { memo } from 'react';
import { Typography } from '@mui/material';

import {
  CatalogTablePreview,
  DataPreviewTableSkeleton,
} from '@/features/node/data-preview-table';

import { useGetMasterFormRowsQuery } from '@/entities/master-form';
import { cellText } from '@/entities/master-form/lib/cellText';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { Alert, Button } from '@/shared/ui/primitives';

import { ReadMasterFormSchemaPreview } from './ReadMasterFormSchemaPreview';

const PREVIEW_LIMIT = 100;

export const ReadMasterFormPreview = memo(function ReadMasterFormPreview({
  formId,
  version,
}: {
  formId: string;
  version: MasterFormVersionReadSchema;
}) {
  const { currentData, isError, refetch } = useGetMasterFormRowsQuery(
    { formId, versionNumber: version.version_number, limit: PREVIEW_LIMIT },
    { skip: !version.schema_snapshot.fields.length }
  );
  const schema =
    currentData?.version.schema_snapshot ?? version.schema_snapshot;
  const columns = schema.fields.map(({ name, kind }) => ({
    name,
    dtype: kind,
  }));
  const rows = currentData?.rows.slice(0, PREVIEW_LIMIT).map(row =>
    schema.fields.map(({ field_id }) => {
      const value = field_id ? row.values_by_field_id[field_id] : null;
      return value == null ? null : cellText(value);
    })
  );

  return (
    <>
      <ReadMasterFormSchemaPreview schema={schema} />
      {columns.length > 0 && (
        <>
          <Typography variant='subtitle2' component='h3' sx={{ mx: 2 }}>
            Первые {PREVIEW_LIMIT} строк
          </Typography>
          {isError ? (
            <Alert
              variant='warning'
              sx={{ m: 2 }}
              action={
                <Button variant='ghost' onClick={() => void refetch()}>
                  Повторить
                </Button>
              }
            >
              Не удалось загрузить строки мастер-формы.
            </Alert>
          ) : !rows ? (
            <DataPreviewTableSkeleton columns={columns} />
          ) : rows.length ? (
            <CatalogTablePreview preview={{ columns, rows }} />
          ) : (
            <Typography variant='body2' color='text.secondary' sx={{ m: 2 }}>
              В этой версии нет строк.
            </Typography>
          )}
        </>
      )}
    </>
  );
});
