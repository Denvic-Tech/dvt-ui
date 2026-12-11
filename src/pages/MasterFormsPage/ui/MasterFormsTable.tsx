import { Box, Stack, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';

import type { MasterFormSummarySchema } from '@/shared/gatewayClient';
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/primitives';

export function MasterFormsTable({
  forms,
  onClone,
  onDelete,
}: {
  forms: MasterFormSummarySchema[];
  onClone: (source: MasterFormSummarySchema) => void;
  onDelete: (form: MasterFormSummarySchema['form']) => void;
}) {
  return (
    <Table aria-label='Список мастер-форм' sx={{ minWidth: 760 }}>
      <TableHeader>
        <TableRow hover={false}>
          <TableHead scope='col'>Название</TableHead>
          <TableHead scope='col'>Версии</TableHead>
          <TableHead scope='col' align='right'>
            Строки
          </TableHead>
          <TableHead scope='col' align='right'>
            Проекты
          </TableHead>
          <TableHead scope='col'>Обновлено</TableHead>
          <TableHead scope='col' align='right'>
            Действия
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {forms.map(item => {
          const {
            form,
            active_version: active,
            migrating_version: draft,
          } = item;
          const path = `/master-forms/${encodeURIComponent(form.id)}`;

          return (
            <TableRow key={form.id}>
              <TableCell component='th' scope='row' sx={{ minWidth: 180 }}>
                <Box
                  component={Link}
                  to={path}
                  sx={{
                    display: 'block',
                    color: 'text.primary',
                    textDecoration: 'none',
                    overflowWrap: 'anywhere',
                    '&:hover .MuiTypography-root:first-of-type': {
                      textDecoration: 'underline',
                    },
                  }}
                >
                  <Typography variant='body2' sx={{ fontWeight: 600 }}>
                    {form.name}
                  </Typography>
                  {form.description && (
                    <Typography variant='body2' color='text.secondary'>
                      {form.description}
                    </Typography>
                  )}
                </Box>
              </TableCell>
              <TableCell>
                <Stack direction='row' flexWrap='wrap' gap={0.75}>
                  {active && (
                    <Badge variant='primary'>
                      v{active.version_number}
                      {active.version_tag && ` · ${active.version_tag}`}
                    </Badge>
                  )}
                  {draft && (
                    <Badge variant='warning'>
                      Черновик миграции v{draft.version_number}
                    </Badge>
                  )}
                  {!active && !draft && '—'}
                </Stack>
              </TableCell>
              <TableCell align='right'>{item.row_count}</TableCell>
              <TableCell align='right'>{item.reader_project_count}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                <Typography
                  component='time'
                  dateTime={form.updated_at}
                  variant='body2'
                >
                  {dayjs(form.updated_at).format('DD.MM.YYYY HH:mm')}
                </Typography>
              </TableCell>
              <TableCell>
                <Stack
                  direction='row'
                  justifyContent='flex-end'
                  flexWrap='wrap'
                  gap={0.5}
                >
                  <Button
                    component={Link}
                    {...{ to: path }}
                    size='xs'
                    variant='outline'
                  >
                    Открыть
                  </Button>
                  <Button
                    size='xs'
                    variant='ghost'
                    onClick={() => onClone(item)}
                  >
                    Клонировать структуру
                  </Button>
                  <Button
                    size='xs'
                    variant='ghost'
                    sx={{ color: 'error.main' }}
                    onClick={() => onDelete(form)}
                  >
                    Удалить
                  </Button>
                </Stack>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
