import { MenuItem, Stack, TextField, Typography } from '@mui/material';

import { TimeZoneSelect } from '@/shared/ui/time-zone-select';

export type DateTimePolicy =
  | { version: 2; mode: 'strict' | 'keep_wall' }
  | { version: 2; mode: 'source_zone'; source_zone: string };

type Props = {
  value: DateTimePolicy | undefined;
  onChange: (policy: DateTimePolicy | undefined) => void;
};

export const DateTimePolicyField = ({ value, onChange }: Props) => (
  <Stack spacing={1}>
    <TextField
      fullWidth
      select
      size='small'
      label='Сопоставление даты и времени'
      value={value?.mode ?? 'legacy'}
      onChange={event => {
        const mode = event.target.value;
        if (mode === 'source_zone')
          onChange({ version: 2, mode, source_zone: '' });
        else if (mode === 'strict' || mode === 'keep_wall')
          onChange({ version: 2, mode });
        else onChange(undefined);
      }}
    >
      <MenuItem value='legacy'>Прежние правила</MenuItem>
      <MenuItem value='strict'>Запретить смешение типов</MenuItem>
      <MenuItem value='source_zone'>Указать исходный пояс</MenuItem>
      <MenuItem value='keep_wall'>Сохранить показания часов</MenuItem>
    </TextField>
    {value?.mode === 'source_zone' && (
      <TimeZoneSelect
        label='Пояс значений без смещения'
        value={value.source_zone}
        onChange={source_zone => onChange({ ...value, source_zone })}
      />
    )}
    {value && (
      <Typography variant='caption' color='text.secondary'>
        Два значения с поясом сравниваются по моменту времени.{' '}
        {value.mode === 'keep_wall'
          ? 'При смешении типов сохраняется время на часах.'
          : value.mode === 'source_zone'
            ? 'Время без смещения относится к указанному поясу.'
            : 'Значение и колонка должны быть оба с поясом или оба без него.'}{' '}
        Перед публикацией сравните результат с прежними правилами.
      </Typography>
    )}
  </Stack>
);
