import { Box, Typography } from '@mui/material';

import type {
  ProjectScheduleResponse,
  SchedulePreviewResponse,
} from '@/shared/gatewayClient';
import { formatInstant, instantMs } from '@/shared/lib/time';

const dateOptions: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'shortOffset',
};
export function ScheduleForecast({
  data,
  viewer,
  previous,
}: {
  data: SchedulePreviewResponse;
  viewer: string;
  previous?: ProjectScheduleResponse | null;
}) {
  const seasonal = data.seasonal_example;
  const runs = seasonal ? [...data.next_runs, seasonal] : data.next_runs;
  return (
    <Box
      sx={{ p: 1.5, bgcolor: '#f6f8fc', borderRadius: 2, fontSize: 12 }}
      aria-live='polite'
    >
      {previous && (
        <Box sx={{ mb: 1 }}>
          Сохранено: {previous.cron} · {previous.time_zone ?? 'UTC'}
          <br />
          Ближайшее время по текущему правилу:{' '}
          {formatInstant(previous.next_run_time, viewer, dateOptions)}
        </Box>
      )}
      <Typography fontWeight={600} fontSize={13}>
        Ближайшие запуски · {data.time_zone}
      </Typography>
      {runs.map((run, i) => (
        <Box key={i} sx={{ mt: 1 }}>
          {i >= data.next_runs.length && (
            <strong>
              После смены смещения
              <br />
            </strong>
          )}
          {/* Use the scheduler's offset even if the browser has older IANA rules. */}
          {formatInstant(
            instantMs(run.planned_at) + run.offset_seconds * 1000,
            'UTC',
            { weekday: 'short' }
          )}
          {', '}
          <b>{run.local_time.replace('T', ' ')}</b>
          {viewer !== data.time_zone && (
            <div>
              {viewer} · {formatInstant(run.planned_at, viewer, dateOptions)}
            </div>
          )}
          {viewer !== 'UTC' && data.time_zone !== 'UTC' && (
            <div>UTC · {formatInstant(run.planned_at, 'UTC', dateOptions)}</div>
          )}
        </Box>
      ))}
      {data.time_zone !== 'UTC' && (
        <Box sx={{ mt: 1, color: '#525a70' }}>
          Несуществующее время пропускается. При повторении часа запуск
          выполняется один раз, при первом наступлении.
        </Box>
      )}
      {data.skipped_slots.length > 0 && (
        <div>Пропуск: {data.skipped_slots.slice(0, 3).join(', ')}</div>
      )}
      {data.repeated_slots.length > 0 && (
        <div>Повтор времени: {data.repeated_slots.slice(0, 3).join(', ')}</div>
      )}
    </Box>
  );
}
