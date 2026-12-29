import type { ChangeEvent } from 'react';

import { type MasterFormFieldSpec, validateCell } from '@/entities/master-form';

import { Checkbox, Input, Select } from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';

const compactControl = {
  '& .MuiInputBase-input, & .MuiSelect-select': {
    py: 0.5,
    px: 1,
    minHeight: 24,
  },
  '& .MuiSelect-select': { pr: 4 },
};

interface CellEditorProps {
  field: MasterFormFieldSpec;
  label: string;
  value: unknown;
  invalid: boolean;
  disabled: boolean;
  onChange: (value: unknown) => void;
}

export function CellEditor({
  field,
  label,
  value,
  invalid,
  disabled,
  onChange,
}: CellEditorProps) {
  const inputProps = { 'aria-label': label, 'aria-invalid': invalid };
  if (field.kind === 'BOOLEAN' || field.kind === 'CHOICE') {
    const { canonicalValue, issue } = validateCell(field, value);
    const isBoolean = field.kind === 'BOOLEAN';
    if (isBoolean && !field.nullable && (!issue || value == null)) {
      return (
        <Checkbox
          checked={canonicalValue === true}
          disabled={disabled}
          indeterminate={value == null}
          inputProps={inputProps}
          onCheckedChange={onChange}
          sx={{ p: 0.5 }}
        />
      );
    }

    const choices = isBoolean
      ? [
          { value: 'true', label: 'Да' },
          { value: 'false', label: 'Нет' },
        ]
      : (field.type_params.options ?? []).map(option => ({
          value: option,
          label: option,
        }));
    const options = [
      ...(field.nullable ? [{ value: '', label: 'Пусто' }] : []),
      ...choices,
    ];
    const hasInvalidValue = Boolean(
      issue && issue.code !== 'REQUIRED' && value != null && value !== ''
    );
    const selected = hasInvalidValue
      ? cellText(value)
      : canonicalValue != null
        ? String(canonicalValue)
        : '';
    if (hasInvalidValue) {
      options.unshift({ value: selected, label: cellText(value) });
    }
    return (
      <Select
        disabled={disabled}
        error={invalid}
        inputProps={inputProps}
        options={options}
        placeholder='—'
        sx={compactControl}
        value={selected}
        onChange={next =>
          onChange(next === '' ? null : isBoolean ? next === 'true' : next)
        }
      />
    );
  }

  let text = cellText(value);
  let type = 'text';
  if (
    field.kind === 'DATE' ||
    (field.kind === 'DATETIME' && !field.type_params.time_semantics)
  ) {
    const { canonicalValue, issue } = validateCell(field, value);
    if (!issue || text.trim() === '') {
      type = field.kind === 'DATE' ? 'date' : 'datetime-local';
      text = typeof canonicalValue === 'string' ? canonicalValue : '';
    }
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) =>
    onChange(event.target.value);

  return (
    <Input
      disabled={disabled}
      error={invalid}
      inputProps={{
        ...inputProps,
        ...(field.type_params.time_semantics
          ? { placeholder: '2026-01-05T06:00:00Z' }
          : {}),
        ...(type === 'datetime-local' ? { step: 1 } : {}),
      }}
      type={type}
      value={text}
      onChange={handleChange}
    />
  );
}
