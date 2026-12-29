import { useState } from 'react';
import { CircularProgress, FormControlLabel, Stack } from '@mui/material';
import { IconPlugConnectedX } from '@tabler/icons-react';

import type { SettingsSectionId } from '@/shared/lib/settings-modal';
import { MONO_FONT_FAMILY, tokens } from '@/shared/ui/clean-minimal/tokens';
import { Checkbox } from '@/shared/ui/primitives';
import {
  SettingButton,
  SettingDiff,
  SettingNote,
  SettingsBody,
} from '@/shared/ui/settings-layout';

import {
  describeChanges,
  type Group,
  hasDrift,
  validNetwork,
  workerError,
  workerKeys,
} from '../../model/deployment';
import type { Deployment } from '../../model/hooks/useDeployment';
import { SettingsActions } from '../SettingsActions';

import { NetworkEditor, WorkerEditor } from './Editors';

type Go = (section: SettingsSectionId) => void;

function ManagerUnavailable({ deployment: d, go }: DeploymentProps) {
  return (
    <SettingsBody
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
      }}
    >
      <IconPlugConnectedX size={28} stroke={1.5} color={tokens.textMuted} />
      <h3
        style={{
          margin: '14px 0 0',
          fontSize: 14,
          lineHeight: '20px',
          fontWeight: 600,
        }}
      >
        Менеджер установки не подключён
      </h3>
      <p style={{ maxWidth: 380, margin: '4px 0 0', color: tokens.textMuted }}>
        Без него нельзя изменить сеть и воркеры. Проверьте подключение или
        обновите DVT.
      </p>
      <p
        style={{
          maxWidth: 480,
          margin: '12px 0 0',
          fontFamily: MONO_FONT_FAMILY,
          fontSize: 12,
          lineHeight: '18px',
          color: tokens.textMuted,
          overflowWrap: 'anywhere',
        }}
      >
        {d.readError}
      </p>
      <Stack direction='row' gap='8px' mt='20px' mb='16px'>
        <SettingButton onClick={() => go('maintenance')}>
          Открыть обслуживание
        </SettingButton>
        <SettingButton primary onClick={() => void d.refresh()}>
          Повторить
        </SettingButton>
      </Stack>
    </SettingsBody>
  );
}

interface DeploymentProps {
  deployment: Deployment;
  go: Go;
}

export function DeploymentEditor({
  deployment: d,
  group,
  go,
  oomWarning = false,
}: DeploymentProps & { group: Group; oomWarning?: boolean }) {
  const [ack, setAck] = useState('');
  const { state, live, drafts } = d;
  if (!state || !live)
    return d.readError ? (
      <ManagerUnavailable deployment={d} go={go} />
    ) : (
      <SettingsBody sx={{ pt: '16px' }}>
        <CircularProgress size={20} />
      </SettingsBody>
    );
  const network = drafts.network ?? live.network;
  const workers = drafts.workers ?? live.workers;
  const drift = state.observed && hasDrift(group, state.config, state.observed);
  const other: Group = group === 'workers' ? 'network' : 'workers';
  const otherDrift =
    state.observed && hasDrift(other, state.config, state.observed);
  const fingerprint = JSON.stringify([state.revision, group, state.observed]);
  const reconcile = !!drift && ack === fingerprint;
  const stale = d.stale(group);
  const locked = !!state.active || !!state.blocked_reason || stale;
  const invalid =
    group === 'network'
      ? !validNetwork(network)
      : workerKeys.some(key => !!workerError(key, workers[key]));
  const retry = (
    <button type='button' className='link' onClick={() => void d.refresh()}>
      Повторить
    </button>
  );
  return (
    <>
      <SettingsBody>
        {d.readError && (
          <SettingNote>
            Нет связи с менеджером установки. {d.readError} {retry}
          </SettingNote>
        )}
        {state.blocked_reason && (
          <SettingNote>
            {state.blocked_reason} {retry}
          </SettingNote>
        )}
        {otherDrift && (
          <SettingNote>
            {drift
              ? 'После применения на сервере останутся локальные изменения в разделе '
              : 'Сначала согласуйте локальные изменения в разделе '}
            <button type='button' className='link' onClick={() => go(other)}>
              {other === 'network' ? 'Сеть' : 'Воркеры'}
            </button>
            .
          </SettingNote>
        )}
        {drift && state.observed && (
          <>
            <SettingNote>
              Настройки на сервере изменили в обход DVT. Сравните их перед
              применением.
            </SettingNote>
            {describeChanges(
              group,
              state.config,
              state.observed,
              state.interfaces
            ).map(({ label, from, to }) => (
              <SettingDiff
                key={label}
                label={label}
                from={'В DVT: ' + from}
                to={'На сервере: ' + to}
              />
            ))}
            <FormControlLabel
              label='Заменить настройки на сервере'
              slotProps={{
                typography: { fontSize: 13, fontFamily: 'inherit' },
              }}
              control={
                <Checkbox
                  checked={reconcile}
                  onCheckedChange={checked =>
                    setAck(checked ? fingerprint : '')
                  }
                />
              }
            />
          </>
        )}
        {stale && (
          <SettingNote>
            Настройки изменились, пока вы их правили. Сбросьте свои изменения и
            внесите их заново.
          </SettingNote>
        )}
        {group === 'network' ? (
          <NetworkEditor
            interfaces={state.interfaces}
            initial={d.base.network ?? live.network}
            value={network}
            change={value => d.edit('network', value)}
            disabled={d.pending || locked}
          />
        ) : (
          <WorkerEditor
            initial={d.base.workers ?? live.workers}
            value={workers}
            change={value => d.edit('workers', value)}
            disabled={d.pending || locked}
            oomWarning={oomWarning}
          />
        )}
      </SettingsBody>
      <SettingsActions
        hint={
          group === 'network'
            ? 'Перезапустится прокси'
            : 'Затронет только контейнеры воркеров'
        }
        error={d.review || state.active ? undefined : d.error || undefined}
        dirty={!!drafts[group] || reconcile}
        pending={d.pending}
        disabled={
          invalid ||
          (!!otherDrift && !drift) ||
          locked ||
          !!d.readError ||
          (!!drift && !reconcile)
        }
        onDiscard={() => {
          setAck('');
          d.edit(group, undefined);
        }}
        onSubmit={() => void d.prepare(group, reconcile)}
        action='Проверить изменения'
      />
    </>
  );
}
