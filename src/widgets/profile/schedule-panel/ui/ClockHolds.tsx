import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { client, type ClockHold } from '@/shared/gatewayClient';
import { isApiError } from '@/shared/lib/errors';
import { isInstant } from '@/shared/lib/time';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';

type Props = {
  onResolved?: () => void;
  projectNames?: Record<string, string>;
};

const size = 25;
const fieldLabel = (hold: ClockHold) =>
  hold.field === 'next_retry_at'
    ? 'Время следующей попытки'
    : 'Начало ожидания задачи';

export const ClockHolds = ({ onResolved, projectNames }: Props) => {
  const [rows, setRows] = useState<ClockHold[]>([]);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ClockHold>();
  const [zone, setZone] = useState('');
  const [clock, setClock] = useState('');
  const [evidence, setEvidence] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [formError, setFormError] = useState('');
  const latest = useRef<symbol | null>(null);

  const load = useCallback(async (after?: string) => {
    const id = Symbol();
    latest.current = id;
    setLoading(true);
    try {
      const { data } = await client.projects.scheduler.clockHolds.get(
        { query: { limit: size + 1, ...(after ? { after } : {}) } },
        { silent: true }
      );
      if (latest.current !== id) return;
      setRows(previous => [...(after ? previous : []), ...data.slice(0, size)]);
      setMore(data.length > size);
      setError('');
    } catch {
      if (latest.current === id) {
        setError('Не удалось проверить приостановленные попытки.');
      }
    } finally {
      if (latest.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      latest.current = null;
    };
  }, [load]);

  const open = (row: ClockHold) => {
    setSelected(row);
    setZone('');
    setClock(row.raw ?? '');
    setEvidence('');
    setFormError('');
  };

  const submit = async () => {
    if (saving || !selected || !zone || !isInstant(clock) || !evidence.trim())
      return;
    setSaving(true);
    try {
      await client.projects.scheduler.clockHolds
        .runId(selected.run_id)
        .resolve.post(
          {
            body: {
              fingerprint: selected.fingerprint,
              instant: clock,
              source_zone: zone,
              evidence: evidence.trim(),
            },
          },
          { silent: true }
        );
      setSelected(undefined);
      onResolved?.();
      await load();
    } catch (err) {
      const status = isApiError(err) ? err.payload.status : undefined;
      if (status === 422) {
        setFormError(
          'Проверьте исходное время, часовой пояс и смещение на эту дату.'
        );
      } else {
        setSelected(undefined);
        await load();
        setError(
          status === 409 || status === 404
            ? 'Данные изменились или идёт обслуживание. Проверьте состояние попытки.'
            : 'Ответ не получен. Проверьте состояние попытки перед повторным подтверждением.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  if (!rows.length && !error) return null;
  return (
    <>
      <Alert severity='warning' sx={{ mb: 2 }}>
        <Stack spacing={1}>
          {error && (
            <div>
              {error}{' '}
              <Button
                size='small'
                onClick={() => void load()}
                disabled={loading}
              >
                Обновить
              </Button>
            </div>
          )}
          {rows.length > 0 && (
            <Typography variant='body2'>
              Неизвестен часовой пояс сохранённой попытки. До уточнения новые
              запуски этих проектов по расписанию приостановлены.
            </Typography>
          )}
          {rows.map(row => (
            <Stack
              key={row.run_id}
              direction={{ xs: 'column', sm: 'row' }}
              alignItems={{ sm: 'center' }}
              spacing={1}
            >
              <Typography
                variant='body2'
                sx={{ overflowWrap: 'anywhere', flex: 1 }}
              >
                {projectNames?.[row.project_id] ?? row.project_id} ·{' '}
                {fieldLabel(row)} · {row.raw ?? 'нет данных'}
              </Typography>
              <Button size='small' disabled={loading} onClick={() => open(row)}>
                Уточнить
              </Button>
            </Stack>
          ))}
          {more && (
            <Button
              disabled={loading}
              onClick={() => void load(rows[rows.length - 1]?.run_id)}
            >
              Показать ещё
            </Button>
          )}
        </Stack>
      </Alert>
      <Dialog
        fullWidth
        maxWidth='sm'
        open={!!selected}
        onClose={() => !saving && setSelected(undefined)}
        aria-labelledby='clock-hold-title'
      >
        <DialogTitle id='clock-hold-title'>
          Уточнение времени попытки
        </DialogTitle>
        {selected && (
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Typography variant='body2' sx={{ overflowWrap: 'anywhere' }}>
                {projectNames?.[selected.project_id] ?? selected.project_id} ·{' '}
                {selected.run_id}
                <br />
                {fieldLabel(selected)} · {selected.raw ?? 'нет данных'}
              </Typography>
              <TimeZoneSelect
                label='Исходный часовой пояс'
                value={zone}
                disabled={saving}
                onChange={setZone}
              />
              <TextField
                size='small'
                label='Исходное время со смещением'
                value={clock}
                disabled={saving}
                onChange={e => setClock(e.target.value.trim())}
                helperText='Укажите точное время и смещение на дату события, например 2026-01-05T12:00:00+03:00.'
              />
              <TextField
                size='small'
                label='Основание для исправления'
                value={evidence}
                disabled={saving}
                onChange={e => setEvidence(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 512 } }}
                helperText='Укажите источник подтверждения без паролей и других секретов.'
              />
              <Alert severity='warning'>
                После подтверждения планировщик может сразу запустить повтор или
                завершить ожидание задачи.
              </Alert>
              {formError && <Alert severity='error'>{formError}</Alert>}
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button disabled={saving} onClick={() => setSelected(undefined)}>
            Отмена
          </Button>
          <Button
            variant='contained'
            disabled={saving || !zone || !isInstant(clock) || !evidence.trim()}
            onClick={() => void submit()}
          >
            Подтвердить время
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
