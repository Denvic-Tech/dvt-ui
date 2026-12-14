import { Box, Typography } from '@mui/material';

import type { MasterFormSchemaSnapshotSchema } from '@/shared/gatewayClient';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/primitives';

export const ReadMasterFormSchemaPreview = ({
  schema,
}: {
  schema: MasterFormSchemaSnapshotSchema;
}) => {
  const keyFields = new Set(schema.unique_key_field_ids);

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        maxHeight: '42%',
        mx: 2,
        mb: 2,
        '& .MuiTableContainer-root': { overflow: 'auto' },
      }}
    >
      <Typography variant='subtitle2' component='h3' sx={{ mb: 1 }}>
        Схема выходных данных
      </Typography>
      {schema.fields.length ? (
        <Table stickyHeader aria-label='Схема выходных данных'>
          <TableHeader>
            <TableRow hover={false}>
              <TableHead>Колонка</TableHead>
              <TableHead>Тип</TableHead>
              <TableHead>Обязательное</TableHead>
              <TableHead>Ключ</TableHead>
              <TableHead>Описание</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {schema.fields.map(field => (
              <TableRow key={field.field_id ?? field.name}>
                <TableCell component='th' scope='row'>
                  {field.name}
                </TableCell>
                <TableCell>{field.kind}</TableCell>
                <TableCell>{field.nullable === false ? 'Да' : '—'}</TableCell>
                <TableCell>
                  {field.field_id && keyFields.has(field.field_id) ? 'Да' : '—'}
                </TableCell>
                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                  {field.description || '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <Typography variant='body2' color='text.secondary'>
          В схеме нет колонок.
        </Typography>
      )}
    </Box>
  );
};
