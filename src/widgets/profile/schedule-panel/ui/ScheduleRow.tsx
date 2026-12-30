import { Box, Skeleton } from '@mui/material';

import { useTimeZone } from '@/entities/user/model/useTimeZone';

import type { ProjectScheduleResponse } from '@/shared/gatewayClient';
import { formatInstant } from '@/shared/lib/time';
import { RunTicks } from '@/shared/ui/run-ticks/RunTicks';
import { TokenListRowMenu } from '@/shared/ui/token-list';

import * as S from './styles';

const formatNextRun = (zone: string, value?: string | null) =>
  value
    ? formatInstant(value, zone, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'shortOffset',
      })
    : null;

type ScheduleRowProps = {
  schedule: ProjectScheduleResponse;
  name: string;
  isPending: boolean;
  onToggle: () => void;
  onSuspend?: (() => void) | undefined;
  onEdit: () => void;
  onDelete: () => void;
};

export const ScheduleRow = ({
  schedule,
  name,
  isPending,
  onToggle,
  onSuspend,
  onEdit,
  onDelete,
}: ScheduleRowProps) => {
  const enabled = !schedule.disabled;
  const { zone } = useTimeZone();
  const nextRun = formatNextRun(zone, schedule.next_run_time);
  const ruleZone = schedule.time_zone ?? 'UTC';
  const occurrence = schedule.latest_occurrence;
  const detail = [
    nextRun &&
      zone +
        ' · ' +
        nextRun +
        ' · ' +
        formatInstant(schedule.next_run_time, 'UTC') +
        ' UTC',
    schedule.suspension_reason,
    schedule.latest_run_chain?.clock_hold_reason,
    occurrence &&
      [
        occurrence.id,
        occurrence.disposition,
        'План: ' + formatInstant(occurrence.planned_at, zone),
        'Обработка: ' + formatInstant(occurrence.observed_at, zone),
      ].join(' · '),
    schedule.latest_run_chain?.next_retry_at &&
      'Повтор: ' + formatInstant(schedule.latest_run_chain.next_retry_at, zone),
  ]
    .filter(Boolean)
    .join('\n');
  const hasRuns = (schedule.recent_runs?.length ?? 0) > 0;

  return (
    <S.ScheduleRowRoot>
      <S.ScheduleSwitch
        type='button'
        role='switch'
        checked={enabled}
        aria-checked={enabled}
        aria-label={enabled ? 'Выключить расписание' : 'Включить расписание'}
        disabled={isPending}
        onClick={onToggle}
      />

      <S.ScheduleNameCell>
        <S.ScheduleName enabled={enabled} title={name}>
          {name}
        </S.ScheduleName>
      </S.ScheduleNameCell>

      <S.ScheduleCron title={schedule.cron + ' ' + ruleZone}>
        {schedule.cron}
        <br />
        {ruleZone}
      </S.ScheduleCron>

      <S.ScheduleNextRun title={detail} muted={!enabled || !nextRun}>
        {schedule.suspension_reason
          ? 'Приостановлено'
          : schedule.latest_run_chain?.clock_hold_reason
            ? 'Проверить время'
            : enabled
              ? (nextRun ?? 'Не рассчитано')
              : 'Отключено'}
      </S.ScheduleNextRun>

      <S.ScheduleHistory>
        {hasRuns ? (
          <RunTicks runs={schedule.recent_runs} name={name} />
        ) : (
          <S.ScheduleNoRuns>Не запускался</S.ScheduleNoRuns>
        )}
      </S.ScheduleHistory>

      <TokenListRowMenu
        label={`Действия с расписанием ${name}`}
        actions={[
          { label: 'Изменить', onSelect: onEdit },
          ...(onSuspend
            ? [
                {
                  label: schedule.suspension_reason
                    ? 'Возобновить запуски'
                    : 'Приостановить запуски',
                  onSelect: onSuspend,
                },
              ]
            : []),
          { label: 'Удалить', onSelect: onDelete, danger: true },
        ]}
      />
    </S.ScheduleRowRoot>
  );
};

const Bone = ({
  width,
  height,
  radius = 6,
}: {
  width: number;
  height: number;
  radius?: number;
}) => (
  <Skeleton
    variant='rounded'
    animation='wave'
    width={width}
    height={height}
    sx={{ flexShrink: 0, borderRadius: `${radius}px`, bgcolor: '#F1F3F8' }}
  />
);

// Repeats the geometry of ScheduleRow, so the list does not shift on load.
export const ScheduleRowSkeleton = ({ nameWidth }: { nameWidth: number }) => (
  <S.ScheduleRowRoot aria-hidden>
    <Bone width={26} height={16} radius={8} />
    <S.ScheduleNameCell>
      <Bone width={nameWidth} height={12} />
    </S.ScheduleNameCell>
    <Box sx={{ width: 120, flexShrink: 0 }}>
      <Bone width={76} height={10} />
    </Box>
    <Box sx={{ width: 150, flexShrink: 0 }}>
      <Bone width={104} height={10} />
    </Box>
    <S.ScheduleHistory>
      <Bone width={40} height={12} radius={3} />
    </S.ScheduleHistory>
    <Box sx={{ width: 28, flexShrink: 0 }} />
  </S.ScheduleRowRoot>
);
