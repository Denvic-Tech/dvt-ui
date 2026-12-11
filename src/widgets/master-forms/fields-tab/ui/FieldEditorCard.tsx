import { useId } from 'react';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';

import type { MasterFormFieldSpec } from '@/entities/master-form';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  IconButton,
  Input,
  Select,
  Switch,
} from '@/shared/ui/primitives';

import {
  FIELD_KIND_LABELS,
  type FieldErrors,
  isFieldKind,
} from '../model/schema';

import { DefaultValueInput } from './DefaultValueInput';
import { FieldRules } from './FieldRules';

const KIND_OPTIONS = Object.entries(FIELD_KIND_LABELS).map(
  ([value, label]) => ({
    value,
    label,
  })
);

interface FieldEditorCardProps {
  field: MasterFormFieldSpec;
  index: number;
  total: number;
  disabled: boolean;
  isKey: boolean;
  errors: FieldErrors | undefined;
  onChange: (patch: Partial<MasterFormFieldSpec>) => void;
  onKeyChange: (checked: boolean) => void;
  onMove: (index: number) => void;
  onDelete: () => void;
}

export function FieldEditorCard({
  field,
  index,
  total,
  disabled,
  isKey,
  errors,
  onChange,
  onKeyChange,
  onMove,
  onDelete,
}: FieldEditorCardProps) {
  const titleId = useId();
  const kindLabelId = useId();
  const caption = field.name.trim() || `Поле ${index + 1}`;

  return (
    <Card role='region' aria-labelledby={titleId}>
      <CardHeader
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 0,
        }}
      >
        <CardTitle id={titleId} sx={{ overflowWrap: 'anywhere' }}>
          {caption}
        </CardTitle>
        <Stack direction='row' spacing={0.5}>
          <IconButton
            type='button'
            aria-label={`Поднять поле «${caption}»`}
            title='Поднять поле'
            disabled={disabled || index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowUpwardRoundedIcon fontSize='small' />
          </IconButton>
          <IconButton
            type='button'
            aria-label={`Опустить поле «${caption}»`}
            title='Опустить поле'
            disabled={disabled || index === total - 1}
            onClick={() => onMove(index + 1)}
          >
            <ArrowDownwardRoundedIcon fontSize='small' />
          </IconButton>
          <IconButton
            type='button'
            aria-label={`Удалить поле «${caption}»`}
            title='Удалить поле'
            disabled={disabled || total <= 1}
            onClick={onDelete}
          >
            <DeleteOutlineRoundedIcon fontSize='small' />
          </IconButton>
        </Stack>
      </CardHeader>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Input
              label='Название поля (колонка в ETL)'
              required
              value={field.name}
              error={Boolean(errors?.name)}
              helperText={errors?.name}
              disabled={disabled}
              onChange={event => onChange({ name: event.target.value })}
            />
            <Field label={<span id={kindLabelId}>Тип данных</span>}>
              <Select
                labelId={kindLabelId}
                value={field.kind}
                options={KIND_OPTIONS}
                disabled={disabled}
                onChange={kind => {
                  if (isFieldKind(kind) && kind !== field.kind) {
                    onChange({ kind, type_params: {}, default_value: null });
                  }
                }}
              />
            </Field>
          </Stack>
          <Input
            label='Описание / комментарий'
            multiline
            minRows={2}
            value={field.description ?? ''}
            disabled={disabled}
            onChange={event => onChange({ description: event.target.value })}
          />
          <Stack direction='row' useFlexGap flexWrap='wrap' gap={2}>
            <FormControlLabel
              label='Обязательное'
              control={
                <Switch
                  checked={!field.nullable}
                  onCheckedChange={checked => onChange({ nullable: !checked })}
                />
              }
              disabled={disabled}
            />
            <FormControlLabel
              label='Уникальный ключ'
              control={<Switch checked={isKey} onCheckedChange={onKeyChange} />}
              disabled={disabled}
            />
            <FormControlLabel
              label='Использовать значение по умолчанию'
              control={
                <Switch
                  checked={field.has_default}
                  onCheckedChange={checked =>
                    onChange({ has_default: checked })
                  }
                />
              }
              disabled={disabled}
            />
          </Stack>
          {field.has_default && (
            <DefaultValueInput
              field={field}
              disabled={disabled}
              error={errors?.defaultValue}
              onChange={default_value => onChange({ default_value })}
            />
          )}
          <FieldRules
            field={field}
            disabled={disabled}
            error={errors?.rules}
            onChange={type_params => onChange({ type_params })}
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
