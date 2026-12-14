import { useMemo } from 'react';
import { Stack, Typography } from '@mui/material';

import type {
  MasterFormRowItem,
  MasterFormSchemaSnapshot,
} from '@/entities/master-form';

import type { ExcelPreviewResponse } from '@/shared/gatewayClient';
import { Alert } from '@/shared/ui/primitives';

import { excelMatchCount } from '../model/excelRows';

interface Props {
  workbook: ExcelPreviewResponse;
  schema: MasterFormSchemaSnapshot;
  existingRows: readonly MasterFormRowItem[];
  incoming: readonly Record<string, unknown>[];
}

export function ExcelImportSummary({
  workbook,
  schema,
  existingRows,
  incoming,
}: Props) {
  const replace = workbook.import_mode === 'replace';
  const upsert = workbook.import_mode === 'upsert_by_key';
  const updated = useMemo(
    () => (upsert ? excelMatchCount(schema, incoming, existingRows) : 0),
    [schema, incoming, existingRows, upsert]
  );
  const added = incoming.length - updated;
  const before = existingRows.length;
  const total = replace ? incoming.length : before + added;
  return (
    <Stack gap={1} aria-live='polite'>
      <Stack direction='row' gap={2} flexWrap='wrap'>
        <Typography variant='body2'>
          Строк к импорту <b>{incoming.length}</b>
        </Typography>
        {replace ? (
          <Typography variant='body2'>
            Будет заменено <b>{before}</b>
          </Typography>
        ) : (
          <Typography variant='body2'>
            Добавится <b>{added}</b>
          </Typography>
        )}
        {upsert && (
          <Typography variant='body2'>
            Обновится <b>{updated}</b>
          </Typography>
        )}
        <Typography variant='body2'>
          Строк после импорта <b>{total}</b>
        </Typography>
      </Stack>
      {replace && before > 0 && (
        <Alert variant='warning'>
          {incoming.length === 0
            ? 'В файле нет строк. Сохранение очистит таблицу.'
            : 'При сохранении все текущие строки будут удалены. Чтобы сохранить их, выберите «Добавить строки в конец».'}
        </Alert>
      )}
      {upsert && updated > 0 && workbook.missing_field_ids.length > 0 && (
        <Alert variant='warning'>
          В совпавших строках поля без столбца Excel будут очищены или получат
          значения по умолчанию.
        </Alert>
      )}
    </Stack>
  );
}
