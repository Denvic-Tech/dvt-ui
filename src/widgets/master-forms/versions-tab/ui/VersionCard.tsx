import { useId } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { classifySchemaChange } from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { useViewerZone } from '@/shared/lib/hooks/useViewerZone';
import { formatInstant } from '@/shared/lib/time';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/shared/ui/primitives';

import {
  readSchemaSnapshot,
  schemaChangeDescriptions,
} from '../../fields-tab/model/schema';

import { VersionTagEditor } from './VersionTagEditor';

const STATUS = {
  ACTIVE: { label: 'Активна', variant: 'success' },
  MIGRATING: { label: 'Миграция', variant: 'warning' },
  LOCKED: { label: 'Заблокирована', variant: 'default' },
} as const;

interface VersionCardProps {
  version: MasterFormVersionReadSchema;
  previous: MasterFormVersionReadSchema | undefined;
  nextVersionNumber: number;
  readOnly: boolean;
  disableOpen: boolean;
  onOpen: () => void;
  onRestore?: () => void;
}

export function VersionCard({
  version,
  previous,
  nextVersionNumber,
  readOnly,
  disableOpen,
  onOpen,
  onRestore,
}: VersionCardProps) {
  const titleId = useId();
  const zone = useViewerZone();
  const status = STATUS[version.status];
  const { fields, unique_key_field_ids: keyIds = [] } = version.schema_snapshot;
  const namesById = new Map(fields.map(field => [field.field_id, field.name]));
  const dateTime = version.published_at ?? version.created_at;
  const date = new Date(dateTime);
  const schema = readSchemaSnapshot(version.schema_snapshot);
  const previousSchema =
    previous && readSchemaSnapshot(previous.schema_snapshot);
  const changes =
    schema && previousSchema
      ? schemaChangeDescriptions(
          classifySchemaChange(previousSchema, schema).summary
        )
      : null;

  return (
    <Card role='article' aria-labelledby={titleId}>
      <CardHeader sx={{ pb: 0 }}>
        <Stack
          direction='row'
          useFlexGap
          flexWrap='wrap'
          alignItems='center'
          spacing={1}
        >
          <CardTitle id={titleId}>v{version.version_number}</CardTitle>
          <Badge variant={status.variant}>{status.label}</Badge>
          {version.based_on_version_number != null && (
            <Typography variant='body2' color='text.secondary'>
              на основе v{version.based_on_version_number}
            </Typography>
          )}
        </Stack>
      </CardHeader>
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction='row'
            useFlexGap
            flexWrap='wrap'
            columnGap={2}
            rowGap={0.5}
          >
            {Number.isFinite(date.getTime()) && (
              <Typography variant='body2' color='text.secondary'>
                {version.published_at ? 'Публикация' : 'Создание'}{' '}
                <time dateTime={dateTime}>
                  {formatInstant(dateTime, zone, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </Typography>
            )}
            <Typography variant='body2' color='text.secondary'>
              Полей — {fields.length}
            </Typography>
            <Typography
              variant='body2'
              color='text.secondary'
              sx={{ overflowWrap: 'anywhere' }}
            >
              Уникальный ключ —{' '}
              {keyIds.length
                ? keyIds.map(id => namesById.get(id) ?? id).join(', ')
                : 'не задан'}
            </Typography>
          </Stack>
          {previous && changes && (
            <Box>
              <Typography variant='body2' color='text.secondary'>
                {changes.length
                  ? `Изменения относительно v${previous.version_number}`
                  : `Структура совпадает с v${previous.version_number}`}
              </Typography>
              {changes.length > 0 && (
                <Box
                  component='ul'
                  sx={{ mt: 0.5, mb: 0, pl: 2.5, overflowWrap: 'anywhere' }}
                >
                  {changes.map(change => (
                    <Typography variant='body2' component='li' key={change}>
                      {change}
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          )}
          <VersionTagEditor version={version} readOnly={readOnly} />
          <Stack direction='row' useFlexGap flexWrap='wrap' spacing={1}>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={disableOpen}
              onClick={onOpen}
            >
              Открыть данные
            </Button>
            {onRestore && (
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={onRestore}
              >
                Восстановить структуру как v{nextVersionNumber}
              </Button>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
