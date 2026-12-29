import { useEffect, useState } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';

import type { AppSettingHistoryItemSchema } from '@/shared/gatewayClient';
import { displayTime } from '@/shared/lib/time';
import { HeaderCopyChip } from '@/shared/ui/header-copy-chip';
import { Alert, Button } from '@/shared/ui/primitives';

import { appSettingsApi } from '../api/appSettingsApi';
import { normalizeFieldValue } from '../model/adapters';
import { groupLabel, stages, toDraft } from '../model/deployment';
import type { Deployment } from '../model/hooks/useDeployment';
import type { RuntimeDrafts } from '../model/hooks/useRuntimeDrafts';
import { runtimeHistoryValue } from '../model/runtime';

import { ConfigurationDiff } from './deployment/Operation';

interface Props {
  deployment: Deployment;
  runtime: RuntimeDrafts;
  go: (section: string, key?: string) => void;
}
export function History({ deployment: d, runtime, go }: Props) {
  const [rows, setRows] = useState<AppSettingHistoryItemSchema[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    appSettingsApi
      .allHistory()
      .then(items => {
        if (!disposed) setRows(items);
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
    };
  }, []);
  const events = [
    ...(d.state?.history ?? []).map(op => ({
      time: op.created_at,
      actor: op.actor,
      op,
    })),
    ...(rows ?? []).map(row => ({
      time: row.changed_at,
      actor: row.changed_by,
      row,
    })),
  ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  return (
    <Stack gap={2}>
      {(error || runtime.error) && (
        <Alert variant='warning'>
          Не удалось загрузить историю параметров приложения.
        </Alert>
      )}
      {!rows && !error && <CircularProgress size={20} />}
      {rows && !events.length && (
        <Typography color='text.secondary'>Изменений пока нет.</Typography>
      )}
      {events.map((event, index) => {
        const meta = (
          <Typography variant='caption' color='text.secondary'>
            {displayTime(event.time)} · {event.actor || 'Система'}
          </Typography>
        );
        if ('op' in event) {
          const { op } = event;
          const { group } = op;
          const previous = toDraft(op.before);
          return (
            <Stack
              key={op.id}
              gap={1}
              sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 2 }}
            >
              <Typography variant='subtitle2'>
                {groupLabel[group]} · {stages[op.stage]}
              </Typography>
              {meta}
              <HeaderCopyChip
                label='Операция'
                value={op.id}
                copyLabel='Скопировать номер операции'
              />
              <ConfigurationDiff {...op} headings={['Было', 'Предложено']} />
              {op.detail && (
                <Typography variant='body2'>{op.detail}</Typography>
              )}
              {op.stage === 'succeeded' && (
                <Box>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={
                      !!d.drafts[group] ||
                      !!d.state?.active ||
                      d.pending ||
                      !d.live
                    }
                    onClick={() => {
                      d.edit(group, previous[group]);
                      go(group === 'workers' ? 'execution' : 'network');
                    }}
                  >
                    Загрузить прежние значения
                  </Button>
                </Box>
              )}
            </Stack>
          );
        }
        const row = event.row;
        const field = runtime.fields.find(item => item.key === row.key);
        // Unknown or removed definitions might have been secret.
        if (!field) return null;
        const secret = field.secret || field.kind === 'password';
        return (
          <Stack
            key={index}
            gap={1}
            sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 2 }}
          >
            <Typography variant='subtitle2'>
              {field.label} · Сохранено
            </Typography>
            {meta}
            {secret ? (
              <Typography variant='body2'>
                Секрет изменён. Для замены введите его заново.
              </Typography>
            ) : (
              <Typography variant='body2'>
                {runtimeHistoryValue(field, row.old_value)} →{' '}
                {runtimeHistoryValue(field, row.new_value)}
              </Typography>
            )}
            {field.runtimeEditable && (
              <Box>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={
                    field.key in runtime.draft ||
                    runtime.saving ||
                    runtime.loading ||
                    !!runtime.error
                  }
                  onClick={() => {
                    if (!secret)
                      runtime.edit(
                        field,
                        normalizeFieldValue(row.old_value, field)
                      );
                    go(field.section, field.key);
                  }}
                >
                  {secret ? 'Ввести заново' : 'Загрузить прежнее значение'}
                </Button>
              </Box>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}
