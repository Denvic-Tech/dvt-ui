import { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';

import {
  client,
  type SchedulePreviewResponse,
  type TransferWarningSchema,
  zProjectScheduleV2Request,
} from '@/shared/gatewayClient';

export const ScheduleRecovery = ({
  issue,
}: {
  issue: TransferWarningSchema;
}) => {
  const [preview, setPreview] = useState<SchedulePreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const details = issue.details;
  const rule = details?.['schedule'];
  const parsed = zProjectScheduleV2Request
    .omit({
      preview_token: true,
      expected_row_version: true,
      instance_revision: true,
    })
    .safeParse({
      ...(typeof rule === 'object' ? rule : {}),
      project_id: details?.['project_id'],
    });
  if (!parsed.success) return <p>{issue.message}</p>;
  const { mode, retry_backoff, ...body } = parsed.data;
  const api = client.projects.scheduler.v2;
  const retry = async () => {
    setBusy(true);
    setMessage('');
    try {
      const { data: existing } = await api.scheduled.get(
        {},
        { requestValidator: async data => data }
      );
      const current = existing.find(x => x.project_id === body.project_id);
      if (current) {
        setMessage(
          'Расписание уже существует: ' +
            current.cron +
            ' · ' +
            (current.time_zone ?? 'UTC') +
            '. Проверьте его в разделе Schedule Projects.'
        );
        setPreview(null);
        return;
      }
      if (!preview) {
        const { data } = await api.preview.post({
          body: {
            project_id: body.project_id,
            cron: body.cron,
            time_zone: body.time_zone,
          },
        });
        setPreview(data);
      } else {
        // Creation only. Never replace a destination rule after a lost reply.
        await api.schedule.post({
          body: {
            ...body,
            ...(mode ? { mode } : {}),
            ...(retry_backoff ? { retry_backoff } : {}),
            preview_token: preview.preview_token,
          },
        });
        setMessage('Расписание сохранено');
        setDone(true);
      }
    } catch {
      setPreview(null);
      setMessage(
        'Не удалось подтвердить применение. Повторно проверьте расписание.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box sx={{ my: 2 }}>
      <Typography variant='body2'>
        {body.project_id} · {body.cron} · {body.time_zone}
      </Typography>
      <div role='status'>{message}</div>
      {preview &&
        !done &&
        preview.next_runs.map(slot => (
          <div key={slot.planned_at}>{slot.local_time}</div>
        ))}
      {!done && (
        <Button disabled={busy} onClick={() => void retry()}>
          {preview
            ? body.disabled
              ? 'Сохранить отключённым'
              : 'Сохранить и включить'
            : 'Проверить только расписание'}
        </Button>
      )}
    </Box>
  );
};
