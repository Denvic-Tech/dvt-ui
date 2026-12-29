import { useEffect, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';

import { client } from '@/shared/gatewayClient';
import { formatInstant, serverNow } from '@/shared/lib/time';

interface Props {
  value: string;
  label?: string;
  disabled?: boolean | undefined;
  options?: string[];
  onChange: (zone: string) => void;
  error?: string | undefined;
}

export function TimeZoneSelect({
  value,
  label = 'Часовой пояс',
  onChange,
  disabled = false,
  options,
  error,
}: Props) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<string[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (options || !open || catalog) return;
    let active = true;
    setFailed(false);
    void client.user.timeZones
      .get({}, { requestValidator: async data => data, silent: true })
      .then(
        response => {
          if (active) setCatalog(response.data);
        },
        () => {
          if (active) setFailed(true);
        }
      );
    return () => {
      active = false;
    };
  }, [options, open, catalog]);

  const choices = options ?? catalog;
  const sample =
    value &&
    formatInstant(serverNow(), value, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'shortOffset',
    });
  return (
    <Autocomplete
      fullWidth
      size='small'
      disabled={disabled}
      disableClearable
      options={choices ?? []}
      value={value}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      loading={!choices && !failed}
      loadingText='Получаем список часовых поясов…'
      noOptionsText={
        failed
          ? 'Не удалось получить список. Откройте ещё раз.'
          : 'Часовой пояс не найден'
      }
      onChange={(_, next) => onChange(next)}
      renderInput={({ InputLabelProps: _labelProps, ...params }) => (
        <TextField
          {...params}
          size='small'
          label={label}
          error={!!error || failed}
          helperText={
            error || (failed ? 'Список недоступен. Повторите попытку.' : sample)
          }
        />
      )}
    />
  );
}
