import { Box, Stack, Typography } from '@mui/material';
import { IconCopy, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router-dom';

import { useTimeZone } from '@/entities/user/model/useTimeZone';

import type { MasterFormSummarySchema } from '@/shared/gatewayClient';
import { formatInstant } from '@/shared/lib/time';
import {
  Badge,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
} from '@/shared/ui/primitives';

export function MasterFormsTable({
  forms,
  showProjects,
  onClone,
  onDelete,
}: {
  forms: MasterFormSummarySchema[];
  showProjects: boolean;
  onClone: (source: MasterFormSummarySchema) => void;
  onDelete: (form: MasterFormSummarySchema['form']) => void;
}) {
  const { zone } = useTimeZone();
  return (
    <Table aria-label='Список мастер-форм' sx={{ minWidth: 760 }}>
      <TableHeader>
        <TableRow hover={false}>
          <TableHead scope='col'>Название</TableHead>
          <TableHead scope='col'>Версии</TableHead>
          <TableHead scope='col' align='right'>
            Поля
          </TableHead>
          <TableHead scope='col' align='right'>
            Строки
          </TableHead>
          {showProjects && (
            <TableHead scope='col' align='right'>
              Проекты
            </TableHead>
          )}
          <TableHead scope='col'>
            Обновлено <small>({zone})</small>
          </TableHead>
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
              <TableCell
                component='th'
                scope='row'
                sx={{ minWidth: 180, maxWidth: 380 }}
              >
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
                    <Typography
                      variant='body2'
                      color='text.secondary'
                      noWrap
                      title={form.description}
                    >
                      {form.description}
                    </Typography>
                  )}
                </Box>
              </TableCell>
              <TableCell>
                <Stack
                  direction='row'
                  flexWrap='wrap'
                  gap={0.75}
                  sx={{ overflowWrap: 'anywhere', maxWidth: 270 }}
                >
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
              <TableCell align='right'>
                {active?.schema_snapshot.fields.length ?? '—'}
              </TableCell>
              <TableCell align='right'>
                {item.row_count.toLocaleString('ru-RU')}
              </TableCell>
              {showProjects && (
                <TableCell align='right'>
                  {item.reader_project_count ? (
                    <Tooltip title='Где используется' describeChild>
                      <Box
                        component={Link}
                        to={`${path}?tab=usage`}
                        sx={{ color: 'primary.main', textUnderlineOffset: 3 }}
                      >
                        {item.reader_project_count}
                      </Box>
                    </Tooltip>
                  ) : (
                    (item.reader_project_count ?? '—')
                  )}
                </TableCell>
              )}
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                <Typography
                  component='time'
                  dateTime={form.updated_at}
                  variant='body2'
                >
                  {formatInstant(form.updated_at, zone, {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Typography>
              </TableCell>
              <TableCell>
                <Stack
                  direction='row'
                  justifyContent='flex-end'
                  alignItems='center'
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
                  <Tooltip title='Клонировать структуру'>
                    <IconButton
                      size='xs'
                      aria-label='Клонировать структуру'
                      onClick={() => onClone(item)}
                    >
                      <IconCopy size={16} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title='Удалить'>
                    <IconButton
                      size='xs'
                      aria-label='Удалить'
                      sx={{
                        color: 'text.secondary',
                        '&:hover': { color: 'error.main' },
                      }}
                      onClick={() => onDelete(form)}
                    >
                      <IconTrash size={16} />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
