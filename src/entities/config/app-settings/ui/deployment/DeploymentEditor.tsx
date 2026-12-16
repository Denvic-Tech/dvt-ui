import { useState } from 'react';
import { Box, CircularProgress, FormControlLabel, Stack } from '@mui/material';
import { Link } from 'react-router-dom';

import { Alert, Button, Checkbox } from '@/shared/ui/primitives';

import {
  type Group,
  hasDrift,
  validNetwork,
  workerError,
  workerKeys,
} from '../../model/deployment';
import type { Deployment } from '../../model/hooks/useDeployment';
import { SettingsActions } from '../SettingsActions';

import { NetworkEditor, WorkerEditor } from './Editors';
import { ConfigurationDiff } from './Operation';

export function ManagerUnavailable({
  deployment: d,
}: {
  deployment: Deployment;
}) {
  if (!d.readError) return null;
  return (
    <Alert variant='warning'>
      Не удалось получить конфигурацию. {d.readError} Проверьте подключение к
      менеджеру установки или{' '}
      <Link to='/settings/maintenance'>обновите DVT</Link>. Настройки приложения
      доступны отдельно.
      <Button variant='ghost' size='sm' onClick={() => void d.refresh()}>
        Повторить
      </Button>
    </Alert>
  );
}

export function DeploymentEditor({
  deployment: d,
  group,
}: {
  deployment: Deployment;
  group: Group;
}) {
  const [ack, setAck] = useState('');
  const { state, live, drafts } = d;
  if (!state || !live)
    return d.readError ? null : <CircularProgress size={20} />;
  const network = drafts.network ?? live.network;
  const workers = drafts.workers ?? live.workers;
  const drift = state.observed && hasDrift(group, state.config, state.observed);
  const otherDrift =
    state.observed &&
    hasDrift(
      group === 'workers' ? 'network' : 'workers',
      state.config,
      state.observed
    );
  const fingerprint = JSON.stringify([state.revision, group, state.observed]);
  const reconcile = !!drift && ack === fingerprint;
  const invalid =
    group === 'network'
      ? !validNetwork(network)
      : workerKeys.some(key => !!workerError(key, workers[key]));
  return (
    <Stack gap={2} flex={1}>
      {state.blocked_reason && (
        <Alert variant='warning'>
          {state.blocked_reason}{' '}
          <Button size='xs' variant='ghost' onClick={() => void d.refresh()}>
            Обновить
          </Button>
        </Alert>
      )}
      {otherDrift && (
        <Alert variant='warning'>
          {drift
            ? 'После применения останутся локальные изменения в разделе '
            : 'Сначала согласуйте локальные настройки в разделе '}
          <Link
            to={
              group === 'workers' ? '/settings/network' : '/settings/execution'
            }
          >
            {group === 'workers' ? 'Сеть' : 'Воркеры'}
          </Link>
          .
        </Alert>
      )}
      {drift && state.observed && (
        <Alert variant='warning'>
          Обнаружены локальные изменения. Сравните их перед применением.
          <ConfigurationDiff
            group={group}
            before={state.config}
            after={state.observed}
            headings={['Подтверждено', 'На хосте']}
          />
          <FormControlLabel
            label='Разрешаю заменить локальные настройки этой группы'
            control={
              <Checkbox
                checked={reconcile}
                onCheckedChange={checked => setAck(checked ? fingerprint : '')}
              />
            }
          />
        </Alert>
      )}
      {d.stale(group) && (
        <Alert variant='warning'>
          Конфигурация изменилась после начала редактирования. Сбросьте черновик
          и повторите изменения с актуальными значениями.
        </Alert>
      )}
      <Box
        component='fieldset'
        sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
        disabled={
          d.pending ||
          !!state.active ||
          !!state.blocked_reason ||
          d.stale(group)
        }
      >
        {group === 'network' ? (
          <NetworkEditor
            interfaces={state.interfaces}
            initial={d.base.network ?? live.network}
            value={network}
            change={value => d.edit('network', value)}
          />
        ) : (
          <WorkerEditor
            initial={d.base.workers ?? live.workers}
            value={workers}
            change={value => d.edit('workers', value)}
          />
        )}
      </Box>
      {d.error && !d.review && !state.active && (
        <Alert variant='destructive'>{d.error}</Alert>
      )}
      <Box flex={1} />
      <SettingsActions
        dirty={!!drafts[group] || reconcile}
        pending={d.pending}
        disabled={
          invalid ||
          (!!otherDrift && !drift) ||
          !!state.active ||
          !!state.blocked_reason ||
          !!d.readError ||
          d.stale(group) ||
          (!!drift && !reconcile)
        }
        onDiscard={() => {
          setAck('');
          d.edit(group, undefined);
        }}
        onSubmit={() => void d.prepare(group, reconcile)}
        action='Проверить изменения'
      >
        {group === 'network'
          ? 'Перезапуск прокси'
          : 'Только контейнеры воркеров'}
      </SettingsActions>
    </Stack>
  );
}
