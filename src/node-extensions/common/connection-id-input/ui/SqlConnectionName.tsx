import { Typography } from '@mui/material';

import type { NodeContentExtensionProps } from '@/app/providers/node-extensions';
import { useAppSelector } from '@/app/providers/store';

import {
  isBrokenConnection,
  selectDbConnectionsEntities,
} from '@/entities/data/db-connection';

import { getConstValue } from '@/shared/lib/node-input-values';

// The canvas only observes the existing catalog. Rendering a graph must not
// fetch connection records or check a database.
export const SqlConnectionName = ({ data }: NodeContentExtensionProps) => {
  const id = getConstValue(data.inputValues['sql_connection_id']);
  const record = useAppSelector(state =>
    typeof id === 'string' ? selectDbConnectionsEntities(state)[id] : undefined
  );
  if (
    !record ||
    record.kind !== 'sql' ||
    record.deleted_at ||
    isBrokenConnection(record)
  )
    return null;

  return (
    <Typography
      variant='caption'
      color='text.secondary'
      noWrap
      title={record.name}
    >
      Сохранённое SQL-подключение · {record.name}
    </Typography>
  );
};
