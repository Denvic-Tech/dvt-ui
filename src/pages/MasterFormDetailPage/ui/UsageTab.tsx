import { Box, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';

import type {
  MasterFormDetailsSchema,
  MasterFormReaderSchema,
} from '@/shared/gatewayClient';
import {
  Alert,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/primitives';

function versionImpact(reader: MasterFormReaderSchema, active?: number) {
  if (reader.dynamic_version) {
    return ['По выражению', 'Версия определяется при запуске.'];
  }
  if (reader.version_number === null) {
    return [
      active ? `Активная · v${active}` : 'Активная',
      'Получит последние сохранённые данные активной версии.',
    ];
  }
  return [
    `Закреплена · v${reader.version_number}`,
    reader.version_number === active
      ? 'Получит правки этой версии. На новую версию сам не перейдёт.'
      : 'Изменения активной версии не повлияют на этот узел.',
  ];
}

export function UsageTab({ details }: { details: MasterFormDetailsSchema }) {
  const readers = details.readers ?? [];
  const count = details.reader_project_count ?? 0;
  const visible = new Set(readers.map(reader => reader.project_id)).size;
  return (
    <Stack spacing={1.5}>
      <Typography variant='body2' color='text.secondary'>
        Здесь видны узлы доступных проектов, в которых форма выбрана напрямую.
        Если форма определяется при запуске, такой узел в список не попадёт.
        Черновик станет доступен проектам после публикации.
      </Typography>
      {count > visible && (
        <Alert variant='info'>
          Подробности доступны не для всех проектов. Показано {visible} из{' '}
          {count}.
        </Alert>
      )}
      {readers.length > 0 ? (
        <Table
          aria-label='Использование мастер-формы'
          sx={{ minWidth: 720, overflowWrap: 'anywhere' }}
        >
          <TableHeader>
            <TableRow hover={false}>
              <TableHead scope='col'>Проект</TableHead>
              <TableHead scope='col'>Узел</TableHead>
              <TableHead scope='col'>Версия</TableHead>
              <TableHead scope='col'>При следующем запуске</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {readers.map(reader => {
              const [version, impact] = versionImpact(
                reader,
                details.active_version?.version_number
              );
              return (
                <TableRow key={`${reader.project_id}:${reader.node_ui_id}`}>
                  <TableCell component='th' scope='row'>
                    <Box
                      component={Link}
                      to={`/project-editor/${encodeURIComponent(reader.project_id)}`}
                      sx={{ color: 'primary.main', textUnderlineOffset: 3 }}
                    >
                      {reader.project_name}
                    </Box>
                  </TableCell>
                  <TableCell>
                    {reader.node_display_name || 'Чтение мастер-формы'}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{version}</TableCell>
                  <TableCell>{impact}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        count === 0 && (
          <Typography variant='body2'>
            Прямых ссылок на эту форму в проектах пока нет.
          </Typography>
        )
      )}
    </Stack>
  );
}
