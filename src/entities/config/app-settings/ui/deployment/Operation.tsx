import { useEffect, useState } from 'react';
import { Link, Stack } from '@mui/material';
import { IconExternalLink, IconX } from '@tabler/icons-react';

import type { DeploymentConfig } from '@/shared/gatewayClient';
import { displayTime, serverNow, viewerZone } from '@/shared/lib/time';
import {
  SettingButton,
  SettingDialog,
  SettingDiff,
  SettingIconButton,
  SettingLinkButton,
  SettingNote,
  SettingsBanner,
} from '@/shared/ui/settings-layout';

import {
  browserOrigin,
  describeChanges,
  groupLabel,
  stages,
} from '../../model/deployment';
import type { Deployment } from '../../model/hooks/useDeployment';

function Countdown({ deadline }: { deadline: string }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.ceil((Date.parse(deadline) - now) / 1000);
  return (
    <>
      {displayTime(deadline)} · {viewerZone()} ·{' '}
      {left > 0
        ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
        : 'время вышло, проверяем результат'}
    </>
  );
}

const mainOrigin = (config: DeploymentConfig) =>
  browserOrigin(config.network.public_urls[0]);

/** Opens the settings right away, so access can be confirmed there. */
const settingsUrl = (origin: string) => origin + '/settings/network';

function AccessLinks({
  config,
  manager,
}: {
  config: DeploymentConfig;
  manager?: string | null | undefined;
}) {
  const origin = mainOrigin(config);
  return (
    <Stack
      direction='row'
      flexWrap='wrap'
      columnGap='16px'
      sx={{ overflowWrap: 'anywhere' }}
    >
      {origin && (
        <Link
          href={settingsUrl(origin)}
          target='_blank'
          rel='noopener noreferrer'
          underline='hover'
        >
          {origin}
        </Link>
      )}
      {manager && browserOrigin(manager) && (
        <Link
          href={manager}
          target='_blank'
          rel='noopener noreferrer'
          underline='hover'
        >
          Менеджер установки
        </Link>
      )}
    </Stack>
  );
}

const warningLabels: Record<string, string> = {
  network_drift:
    'Локальные изменения сети сохранятся. Согласуйте их отдельно в разделе «Сеть».',
  workers_drift:
    'Локальные изменения воркеров сохранятся. Согласуйте их отдельно в разделе «Воркеры».',
  wildcard_binding: 'DVT будет виден и из внешних сетей.',
  loopback_only: 'Напрямую DVT откроется только на этом сервере.',
  new_binding:
    'Проверьте, что межсетевой экран пропускает новые адреса и порты.',
  single_worker:
    'При одном воркере вложенная задача не начнётся, пока родительская ждёт её завершения.',
};

/** Progress of applying the network or worker settings. */
export function OperationBanner({ deployment: d }: { deployment: Deployment }) {
  const [dismissed, setDismissed] = useState('');
  const op = d.operation;
  // Success and a cancelled wait are reported in the window header.
  if (!op || op.stage === 'succeeded' || op.stage === 'cancelled') return null;
  const manager = d.state?.manager_url;
  const error = d.review || !d.state?.active ? undefined : d.error || undefined;
  const title = groupLabel[op.group] + ' · ' + stages[op.stage];

  if (op.stage === 'waiting')
    return (
      <SettingsBanner
        title={stages.waiting}
        error={error}
        actions={
          <SettingButton
            disabled={d.pending}
            onClick={() => void d.act('cancel')}
          >
            Отменить ожидание
          </SettingButton>
        }
      >
        Воркеры обновятся, когда закончатся текущие задачи. Новые запуски
        приостановлены.
      </SettingsBanner>
    );

  if (op.stage === 'applying')
    return (
      <SettingsBanner title={title} error={error}>
        {op.group === 'network' ? (
          <>
            Соединение может прерваться. Новый адрес нужно будет подтвердить.
            <AccessLinks config={op.after} manager={manager} />
          </>
        ) : (
          'Воркеры перезапускаются с новыми настройками.'
        )}
      </SettingsBanner>
    );

  if (op.stage === 'confirming') {
    const origin = mainOrigin(op.after);
    // Access counts only when confirmed from the new address itself.
    const onNewAddress = origin === window.location.origin;
    return (
      <SettingsBanner
        title={stages.confirming}
        aside={op.deadline ? <Countdown deadline={op.deadline} /> : undefined}
        error={error}
        actions={
          <>
            <SettingButton
              disabled={d.pending}
              onClick={() => void d.act('rollback')}
            >
              Вернуть прежние
            </SettingButton>
            {onNewAddress ? (
              <SettingButton
                primary
                disabled={d.pending}
                onClick={() => void d.act('confirm')}
              >
                Подтвердить
              </SettingButton>
            ) : (
              origin && (
                <SettingLinkButton primary href={settingsUrl(origin)}>
                  Открыть новый адрес
                  <IconExternalLink size={15} />
                </SettingLinkButton>
              )
            )}
          </>
        }
      >
        {onNewAddress
          ? 'Новый адрес работает. Подтвердите его, иначе вернутся прежние настройки сети.'
          : 'Откройте DVT по новому адресу и подтвердите там. Иначе вернутся прежние настройки сети.'}
      </SettingsBanner>
    );
  }

  if (dismissed === op.id) return null;
  return (
    <SettingsBanner
      title={title}
      error={error}
      actions={
        op.stage === 'recovery_required' ? undefined : (
          <SettingIconButton
            aria-label='Скрыть сообщение'
            onClick={() => setDismissed(op.id)}
          >
            <IconX size={16} />
          </SettingIconButton>
        )
      }
    >
      {op.detail}
      {op.stage !== 'rolled_back' && (
        <>
          <div>Проверьте состояние сервисов, прежде чем пробовать снова.</div>
          <AccessLinks config={op.before} manager={manager} />
        </>
      )}
    </SettingsBanner>
  );
}

export function ReviewDialog({ deployment: d }: { deployment: Deployment }) {
  const review = d.review;
  if (!review) return null;
  const { group, preview } = review;
  const network = group === 'network';
  return (
    <SettingDialog
      width={520}
      title={
        network ? 'Применить настройки сети?' : 'Применить настройки воркеров?'
      }
      onClose={d.closeReview}
      actions={
        <>
          <SettingButton disabled={d.pending} onClick={d.closeReview}>
            Назад
          </SettingButton>
          <SettingButton
            primary
            disabled={d.pending || !!d.state?.active}
            onClick={() => void d.apply()}
          >
            {d.uncertain ? 'Повторить запрос' : 'Применить'}
          </SettingButton>
        </>
      }
    >
      {describeChanges(
        group,
        preview.before,
        preview.after,
        d.state?.interfaces ?? []
      ).map(row => (
        <SettingDiff key={row.label} {...row} />
      ))}
      <p style={{ margin: 0, padding: '14px 0 6px' }}>
        {network
          ? 'Прокси перезапустится, соединение может прерваться. Подтвердите доступ по новому адресу за две минуты, иначе вернутся прежние настройки.'
          : preview.wait_for_tasks
            ? 'DVT дождётся завершения текущих задач и заменит воркеры. Новые запуски приостановятся, ожидание можно отменить.'
            : 'Новые воркеры начнут принимать задачи сразу. Текущие продолжат работу без перезапуска.'}
      </p>
      {network && (
        <AccessLinks config={preview.after} manager={d.state?.manager_url} />
      )}
      {preview.warnings?.map(warning => (
        <SettingNote key={warning}>
          {warningLabels[warning] ?? warning}
        </SettingNote>
      ))}
      {d.error && <SettingNote tone='error'>{d.error}</SettingNote>}
      {d.uncertain && (
        <SettingNote>
          Ответ не получен. Проверяем, началось ли применение. Повторный запрос
          не применит изменения дважды.
        </SettingNote>
      )}
    </SettingDialog>
  );
}
