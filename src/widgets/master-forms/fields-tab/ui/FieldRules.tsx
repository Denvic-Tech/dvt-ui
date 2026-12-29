import { useState } from 'react';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';

import type {
  MasterFormFieldSpec,
  MasterFormFieldTypeParams,
} from '@/entities/master-form';
import { useCurrentUser } from '@/entities/user/model/useCurrentUser';

import {
  Button,
  Chip,
  Field,
  IconButton,
  Input,
  Select,
} from '@/shared/ui/primitives';

interface FieldRulesProps {
  field: MasterFormFieldSpec;
  disabled: boolean;
  error: string | undefined;
  onChange: (params: MasterFormFieldTypeParams) => void;
}

export function FieldRules({
  field,
  disabled,
  error,
  onChange,
}: FieldRulesProps) {
  const params = field.type_params;
  const { user } = useCurrentUser(false);
  if (
    field.kind === 'DATETIME' &&
    (user?.master_form_instant_fields_enabled || params.time_semantics)
  ) {
    return (
      <Field
        label='Формат времени'
        description='Для точного момента укажите Z или смещение до минуты. Например, 2026-01-05T09:00:00+03:00 сохранится как 2026-01-05T06:00:00Z.'
        error={error}
      >
        <Select
          inputProps={{ 'aria-label': 'Формат времени' }}
          value={params.time_semantics ?? 'legacy'}
          disabled={disabled}
          options={[
            { value: 'legacy', label: 'Дата и время без пояса' },
            { value: 'instant_v1', label: 'Точный момент · UTC' },
          ]}
          onChange={mode =>
            onChange(
              mode === 'instant_v1' ? { time_semantics: 'instant_v1' } : {}
            )
          }
        />
      </Field>
    );
  }

  function updateNumericRule(
    key: 'max_length' | 'scale' | 'min_value' | 'max_value',
    value: number | string
  ) {
    const next = { ...params };
    if (value === '') {
      delete next[key];
    } else if (key === 'min_value' || key === 'max_value') {
      next[key] = value;
    } else {
      next[key] = Number(value);
    }
    onChange(next);
  }

  if (field.kind === 'CHOICE') {
    return (
      <ChoiceOptions
        disabled={disabled}
        error={error}
        options={params.options ?? []}
        onChange={options => onChange({ ...params, options })}
      />
    );
  }

  if (field.kind === 'STRING') {
    return (
      <Field error={error}>
        <Input
          label='Макс. длина'
          type='number'
          value={params.max_length ?? ''}
          inputProps={{ min: 1, step: 1 }}
          disabled={disabled}
          error={Boolean(error)}
          onChange={event =>
            updateNumericRule('max_length', event.target.value)
          }
        />
      </Field>
    );
  }

  if (field.kind !== 'INT' && field.kind !== 'DECIMAL') return null;

  return (
    <Field error={error}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        {field.kind === 'DECIMAL' && (
          <Input
            label='Знаков после запятой'
            type='number'
            value={params.scale ?? ''}
            inputProps={{ min: 0, max: 18, step: 1 }}
            disabled={disabled}
            onChange={event => updateNumericRule('scale', event.target.value)}
          />
        )}
        <Input
          label='Минимум'
          value={params.min_value ?? ''}
          inputProps={{
            inputMode: field.kind === 'INT' ? 'numeric' : 'decimal',
          }}
          disabled={disabled}
          onChange={event => updateNumericRule('min_value', event.target.value)}
        />
        <Input
          label='Максимум'
          value={params.max_value ?? ''}
          inputProps={{
            inputMode: field.kind === 'INT' ? 'numeric' : 'decimal',
          }}
          disabled={disabled}
          onChange={event => updateNumericRule('max_value', event.target.value)}
        />
      </Stack>
    </Field>
  );
}

interface ChoiceOptionsProps {
  disabled: boolean;
  error: string | undefined;
  options: string[];
  onChange: (options: string[]) => void;
}

function ChoiceOptions({
  disabled,
  error,
  options,
  onChange,
}: ChoiceOptionsProps) {
  const [input, setInput] = useState('');
  const option = input.trim();
  const isDuplicate = options.includes(option);
  const canAdd = !disabled && Boolean(option) && !isDuplicate;

  function addOption() {
    if (!canAdd) return;
    onChange([...options, option]);
    setInput('');
  }

  return (
    <Field error={error}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <Input
          label='Допустимые варианты'
          placeholder='Введите вариант или вставьте список из Excel'
          value={input}
          disabled={disabled}
          error={isDuplicate}
          helperText={
            isDuplicate ? 'Этот вариант уже есть в списке' : undefined
          }
          onChange={event => setInput(event.target.value)}
          onPaste={event => {
            const text = event.clipboardData.getData('text/plain');
            if (!/[\t\r\n]/.test(text)) return;
            event.preventDefault();
            const values = text
              .split(/[\t\r\n]+/)
              .map(item => item.trim())
              .filter(Boolean);
            onChange([...new Set([...options, ...values])]);
            setInput('');
          }}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              addOption();
            }
          }}
        />
        <Button
          type='button'
          variant='outline'
          disabled={!canAdd}
          sx={{ alignSelf: { sm: 'flex-start' }, whiteSpace: 'nowrap' }}
          onClick={addOption}
        >
          Добавить вариант
        </Button>
      </Stack>
      {options.length > 0 && (
        <Stack direction='row' useFlexGap flexWrap='wrap' spacing={1}>
          {options.map(item => (
            <Box
              key={item}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.25,
                maxWidth: '100%',
              }}
            >
              <Chip title={item} sx={{ minWidth: 0 }}>
                {item}
              </Chip>
              <IconButton
                type='button'
                size='xs'
                aria-label={`Удалить вариант «${item}»`}
                disabled={disabled}
                onClick={() =>
                  onChange(options.filter(value => value !== item))
                }
              >
                <CloseRoundedIcon fontSize='small' />
              </IconButton>
            </Box>
          ))}
        </Stack>
      )}
    </Field>
  );
}
