import { useId } from 'react';

import type { MasterFormFieldSpec } from '@/entities/master-form';

import { DateTimeField, Field, Input, Select } from '@/shared/ui/primitives';

const LABEL = 'Значение по умолчанию';

interface DefaultValueInputProps {
  field: MasterFormFieldSpec;
  disabled: boolean;
  error: string | undefined;
  onChange: (value: unknown) => void;
}

export function DefaultValueInput({
  field,
  disabled,
  error,
  onChange,
}: DefaultValueInputProps) {
  const id = useId();
  const value = String(field.default_value ?? '');
  if (field.kind === 'BOOLEAN' || field.kind === 'CHOICE') {
    const options =
      field.kind === 'BOOLEAN'
        ? [
            { value: 'true', label: 'Да' },
            { value: 'false', label: 'Нет' },
          ]
        : (field.type_params.options ?? []).map(option => ({
            value: option,
            label: option,
          }));
    const selected = options.some(option => option.value === value)
      ? value
      : '';
    return (
      <Field label={<span id={id}>{LABEL}</span>} error={error}>
        <Select
          labelId={id}
          value={selected}
          options={[{ value: '', label: 'Пустое значение' }, ...options]}
          placeholder='Пустое значение'
          disabled={disabled}
          error={Boolean(error)}
          onChange={next => onChange(next === '' ? null : next)}
        />
      </Field>
    );
  }

  if (field.kind === 'DATETIME' && !field.type_params.time_semantics) {
    return (
      <Field label={LABEL} htmlFor={id} error={error}>
        <DateTimeField
          id={id}
          value={value}
          disabled={disabled}
          error={Boolean(error)}
          onValueChange={onChange}
        />
      </Field>
    );
  }

  const inputMode =
    field.kind === 'INT'
      ? 'numeric'
      : field.kind === 'DECIMAL'
        ? 'decimal'
        : 'text';
  return (
    <Field label={LABEL} htmlFor={id} error={error}>
      <Input
        id={id}
        type={field.kind === 'DATE' ? 'date' : 'text'}
        inputProps={{
          inputMode,
          ...(field.type_params.time_semantics
            ? { placeholder: '2026-01-05T06:00:00Z' }
            : {}),
        }}
        value={value}
        disabled={disabled}
        error={Boolean(error)}
        onChange={event => onChange(event.target.value)}
      />
    </Field>
  );
}
