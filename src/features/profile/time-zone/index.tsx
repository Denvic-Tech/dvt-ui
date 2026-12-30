import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import {
  saveTimeZone,
  useCurrentUser,
} from '@/entities/user/model/useCurrentUser';
import { useTimeZone } from '@/entities/user/model/useTimeZone';

import type { UserTimeZoneUpdate } from '@/shared/gatewayClient';
import { TimeZoneSelect } from '@/shared/ui/time-zone-select';

function Editor({ close }: { close?: () => void }) {
  const { user } = useCurrentUser(false);
  const current = useTimeZone();
  const [mode, setMode] = useState(current.mode);
  const [name, setName] = useState(user?.time_zone ?? current.zone);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const dirty =
    mode !== current.mode || (mode === 'named' && name !== user?.time_zone);

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await saveTimeZone({ mode, time_zone: mode === 'named' ? name : null });
      close?.();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (!current.supported) return null;
  return (
    <Stack spacing={1.5} sx={{ maxWidth: 430, pt: 1 }}>
      <TextField
        select
        fullWidth
        size='small'
        label='Часовой пояс отображения'
        value={mode}
        disabled={saving}
        onChange={event =>
          setMode(event.target.value as UserTimeZoneUpdate['mode'])
        }
      >
        <MenuItem value='instance'>Как в DVT · {current.instanceZone}</MenuItem>
        <MenuItem value='device'>
          Устройство · {current.deviceZone ?? 'не определён'}
        </MenuItem>
        <MenuItem value='named'>Выбрать часовой пояс</MenuItem>
      </TextField>
      {mode === 'named' && (
        <TimeZoneSelect value={name} onChange={setName} disabled={saving} />
      )}
      <Typography variant='body2' color='text.secondary'>
        Сейчас используется {current.zone}. Выбор сохраняется в учётной записи.
        Существующие расписания и данные не изменятся.
      </Typography>
      {current.fallback && (
        <Alert severity='warning'>
          Выбранный часовой пояс недоступен. Показываем время в {current.zone}.
        </Alert>
      )}
      {failed && (
        <Alert severity='error'>
          Не удалось сохранить часовой пояс. Повторите попытку.
        </Alert>
      )}
      <Stack direction='row' spacing={1} alignSelf='flex-start'>
        <Button
          size='small'
          variant='contained'
          disabled={saving || !dirty}
          onClick={() => void save()}
        >
          Сохранить
        </Button>
        {close && (
          <Button size='small' onClick={close} disabled={saving}>
            Отмена
          </Button>
        )}
      </Stack>
    </Stack>
  );
}

export function TimeZonePreference({ compact = false }: { compact?: boolean }) {
  const { user } = useCurrentUser(false);
  const current = useTimeZone();
  const [open, setOpen] = useState(false);
  if (!current.supported || !user) return null;
  const key = JSON.stringify([
    user.organization_id,
    user.email,
    current.mode,
    user.time_zone,
  ]);
  if (!compact) return <Editor key={key} />;
  return (
    <>
      <Button
        size='small'
        variant='text'
        aria-label='Изменить часовой пояс'
        onClick={() => setOpen(true)}
      >
        {current.fallback ? 'Временный пояс · ' : ''}
        {current.zone}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth='xs'
        aria-labelledby='clock-title'
      >
        <DialogTitle id='clock-title'>Личный часовой пояс</DialogTitle>
        <DialogContent>
          <Editor key={key} close={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
