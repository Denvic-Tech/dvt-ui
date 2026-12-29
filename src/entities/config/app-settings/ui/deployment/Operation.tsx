import { useEffect, useState } from 'react';
import { Box, Link, Stack, Typography } from '@mui/material';
import { IconArrowRight } from '@tabler/icons-react';

import type {
  DeploymentConfig,
  SettingsOperation,
} from '@/shared/gatewayClient';
import { displayTime, serverNow, viewerZone } from '@/shared/lib/time';
import { HeaderCopyChip } from '@/shared/ui/header-copy-chip';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/primitives';

import {
  browserOrigin,
  type Group,
  groupLabel,
  stages,
  workerKeys,
  workerLabels,
} from '../../model/deployment';
import type { Deployment } from '../../model/hooks/useDeployment';

export function ConfigurationDiff({
  before,
  after,
  group,
  headings = ['Было', 'Станет'],
}: {
  before: DeploymentConfig;
  after: DeploymentConfig;
  group: Group;
  headings?: string[];
}) {
  const side = (config: DeploymentConfig, heading: string) => (
    <Stack gap={0.5} sx={{ minWidth: 0 }}>
      <Typography variant='caption' color='text.secondary'>
        {heading}
      </Typography>
      {group === 'network' ? (
        <>
          {config.network.bindings.map(({ address, port }, i) => (
            <Typography variant='body2' key={i}>
              {address.includes(':') ? '[' + address + ']' : address}:{port} →
              80
            </Typography>
          ))}
          {config.network.public_urls.map((url, i) => (
            <Typography variant='body2' key={i}>
              {i === 0 ? 'Основной' : 'Дополнительный'} · {url}
            </Typography>
          ))}
        </>
      ) : (
        workerKeys.map(key => (
          <Typography
            key={key}
            variant='body2'
            fontWeight={before.workers[key] === after.workers[key] ? 400 : 600}
          >
            {workerLabels[key]} · {config.workers[key] ?? 'без ограничения'}
          </Typography>
        ))
      )}
    </Stack>
  );
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '1fr 20px 1fr' },
        alignItems: 'center',
        gap: 1.5,
        overflowWrap: 'anywhere',
        fontVariantNumeric: 'tabular-nums',
        '& svg': { transform: { xs: 'rotate(90deg)', sm: 'none' } },
      }}
    >
      {side(before, headings[0])}
      <IconArrowRight size={18} />
      {side(after, headings[1])}
    </Box>
  );
}

function Countdown({ deadline }: { deadline: string }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.ceil((Date.parse(deadline) - now) / 1000);
  return (
    <Typography fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
      {displayTime(deadline)} · {viewerZone()}
      <br />
      {left > 0
        ? 'До автоматического возврата ' +
          Math.floor(left / 60) +
          ':' +
          String(left % 60).padStart(2, '0')
        : 'Окно подтверждения истекло. Проверяем результат…'}
    </Typography>
  );
}

function AccessPaths({
  config,
  manager,
}: {
  config: DeploymentConfig;
  manager?: string | null | undefined;
}) {
  const origin = browserOrigin(config.network.public_urls[0]);
  return (
    <Stack gap={0.5} sx={{ overflowWrap: 'anywhere' }}>
      {origin && (
        <Link
          href={origin + '/settings/network'}
          target='_blank'
          rel='noopener noreferrer'
        >
          Открыть {origin} в новой вкладке
        </Link>
      )}
      {manager && browserOrigin(manager) && (
        <Link href={manager} target='_blank' rel='noopener noreferrer'>
          Независимый менеджер установки · {manager}
        </Link>
      )}
    </Stack>
  );
}

const warningLabels: Record<string, string> = {
  network_drift:
    'Локальные изменения сети сохранятся. Согласуйте их отдельно в разделе «Сеть».',
  workers_drift:
    'Локальные изменения воркеров сохранятся. Согласуйте их отдельно в разделе «Выполнение и ресурсы».',
  wildcard_binding:
    'Прокси будет принимать подключения на всех интерфейсах выбранного семейства IP, включая внешние.',
  loopback_only: 'Прямой доступ будет возможен только с этого сервера.',
  new_binding:
    'Проверьте правила межсетевого экрана для новых адресов и портов.',
  single_worker:
    'Одному воркеру недоступен синхронный запуск вложенного конвейера.',
};

export function OperationStatus({ deployment: d }: { deployment: Deployment }) {
  const op = d.operation;
  if (!op) return null;
  const canConfirm =
    browserOrigin(op.after.network.public_urls[0]) === window.location.origin;
  const failed = op.stage === 'failed' || op.stage === 'recovery_required';
  const switching =
    op.group === 'network' &&
    (op.stage === 'applying' || op.stage === 'confirming');
  return (
    <Alert
      variant={
        failed ? 'destructive' : op.stage === 'succeeded' ? 'success' : 'info'
      }
      sx={{ '& .MuiAlert-message': { minWidth: 0, width: '100%' } }}
    >
      <Stack gap={1} alignItems='start'>
        <Typography fontWeight={600}>
          {groupLabel[op.group]} · {stages[op.stage]}
        </Typography>
        <HeaderCopyChip
          label='Операция'
          value={op.id}
          copyLabel='Скопировать номер операции'
        />
        {op.detail && <Typography variant='body2'>{op.detail}</Typography>}
        {op.stage === 'waiting' && (
          <>
            Задачи и их вложенные запуски могут завершиться. Отмена ожидания
            сохраняет текущих воркеров.
            <Button
              size='sm'
              variant='outline'
              onClick={() => void d.act('cancel')}
              disabled={d.pending}
            >
              Отменить ожидание
            </Button>
          </>
        )}
        {switching && (
          <>
            Откройте новый адрес и при необходимости войдите как
            суперадминистратор. Без подтверждения менеджер вернёт предыдущие
            настройки.
            <AccessPaths config={op.after} manager={d.state?.manager_url} />
            {op.stage === 'confirming' && (
              <>
                {op.deadline && <Countdown deadline={op.deadline} />}
                <Stack direction='row' gap={1} flexWrap='wrap'>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => void d.act('rollback')}
                    disabled={d.pending}
                  >
                    Вернуть прежний адрес
                  </Button>
                  {canConfirm && (
                    <Button
                      size='sm'
                      onClick={() => void d.act('confirm')}
                      disabled={d.pending}
                    >
                      Подтвердить доступ
                    </Button>
                  )}
                </Stack>
              </>
            )}
          </>
        )}
        {failed && (
          <>
            Проверьте состояние сервисов и параметры установки перед повторной
            попыткой.
            <AccessPaths config={op.before} manager={d.state?.manager_url} />
          </>
        )}
        {d.error && !d.review && d.state?.active && (
          <Typography color='error'>{d.error}</Typography>
        )}
      </Stack>
    </Alert>
  );
}

export function ReviewDialog({ deployment: d }: { deployment: Deployment }) {
  const review = d.review;
  if (!review) return null;
  const { group, preview } = review;
  return (
    <Dialog
      open
      onClose={d.closeReview}
      aria-labelledby='review-heading'
      slotProps={{ paper: { sx: { overflow: 'auto' } } }}
    >
      <DialogHeader>
        <DialogTitle id='review-heading'>
          Проверка изменений · {groupLabel[group]}
        </DialogTitle>
        <Typography variant='body2' color='text.secondary'>
          Сервисы · {preview.services.join(', ')}
        </Typography>
      </DialogHeader>
      <DialogContent>
        <ConfigurationDiff {...preview} group={group} />
        {group === 'network' ? (
          <>
            <Alert variant='warning'>
              При перезапуске прокси соединение может прерваться. Подтвердите
              доступ по основному адресу в течение двух минут после запуска.
              Иначе менеджер вернёт предыдущие настройки.
            </Alert>
            <AccessPaths
              config={preview.after}
              manager={d.state?.manager_url}
            />
          </>
        ) : (
          <Alert variant={preview.wait_for_tasks ? 'warning' : 'info'}>
            {preview.wait_for_tasks
              ? 'Перед заменой или удалением воркеров DVT дождётся завершения текущих задач. Новые запуски приостанавливаются, задания по расписанию откладываются. Совпадающие запуски пропускаются по обычным правилам. Ожидание можно отменить.'
              : 'Дополнительные воркеры смогут принимать задачи без перезапуска занятых воркеров.'}
          </Alert>
        )}
        {preview.warnings?.map((warning, i) => (
          <Alert key={i} variant='warning'>
            {warningLabels[warning] ?? warning}
          </Alert>
        ))}
        <Typography variant='body2' color='text.secondary'>
          Изменится только эта группа. Остальные правки останутся в черновике.
        </Typography>
        {d.error && <Alert variant='destructive'>{d.error}</Alert>}
        {d.uncertain && (
          <Alert variant='warning'>
            Ответ не получен. Проверяем состояние операции. При повторной
            отправке будет использован тот же ключ.
          </Alert>
        )}
      </DialogContent>
      <DialogFooter>
        <Button variant='ghost' onClick={d.closeReview} disabled={d.pending}>
          Назад
        </Button>
        <Button
          onClick={() => void d.apply()}
          disabled={d.pending || !!d.state?.active}
        >
          {d.uncertain ? 'Повторить запрос' : 'Применить'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
