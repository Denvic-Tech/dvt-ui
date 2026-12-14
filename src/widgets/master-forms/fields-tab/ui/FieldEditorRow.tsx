import { memo, useCallback, useId, useState } from 'react';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { Box, FormControlLabel, Stack, Typography } from '@mui/material';

import type { MasterFormFieldSpec } from '@/entities/master-form';

import {
  Button,
  Checkbox,
  IconButton,
  Input,
  Select,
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

interface FieldEditorRowProps {
  field: MasterFormFieldSpec;
  index: number;
  total: number;
  disabled: boolean;
  isKey: boolean;
  errors: FieldErrors | undefined;
  registerInput: (id: string, input: HTMLInputElement | null) => void;
  onEnter: (index: number, backwards: boolean) => void;
  onPasteNames: (index: number, text: string) => void;
  updateField: (index: number, patch: Partial<MasterFormFieldSpec>) => void;
  onKeyChange: (id: string, checked: boolean) => void;
  onMove: (index: number, target: number) => void;
  onDelete: (id: string) => void;
}

export const FieldEditorRow = memo(function FieldEditorRow({
  field,
  index,
  total,
  disabled,
  isKey,
  errors,
  registerInput,
  onEnter,
  onPasteNames,
  updateField,
  onKeyChange,
  onMove,
  onDelete,
}: FieldEditorRowProps) {
  const rulesId = useId();
  const inputRef = useCallback(
    (input: HTMLInputElement | null) => registerInput(field.field_id, input),
    [field.field_id, registerInput]
  );
  const onChange = (patch: Partial<MasterFormFieldSpec>) =>
    updateField(index, patch);
  const [expanded, setExpanded] = useState(false);
  const [touched, setTouched] = useState(false);
  const caption = field.name.trim() || `Поле ${index + 1}`;
  const nameError = touched || field.name ? errors?.name : undefined;
  const ruleError = errors?.rules || errors?.defaultValue;
  const configured =
    field.has_default ||
    !!field.description ||
    Object.values(field.type_params).some(value => value != null);
  return (
    <Box
      role='region'
      aria-label={caption}
      sx={{ borderTop: 1, borderColor: 'divider' }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'var(--field-columns)',
          alignItems: 'center',
          gap: 0.75,
          px: 1,
          py: 0.75,
        }}
      >
        <Typography textAlign='center' variant='caption' color='text.secondary'>
          {index + 1}
        </Typography>
        <Input
          ref={inputRef}
          placeholder='Название'
          inputProps={{ 'aria-label': 'Название поля' }}
          required
          value={field.name}
          error={Boolean(nameError)}
          disabled={disabled}
          onBlur={() => setTouched(true)}
          onChange={event => onChange({ name: event.target.value })}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              setTouched(true);
              onEnter(index, event.shiftKey);
            }
          }}
          onPaste={event => {
            const text = event.clipboardData
              .getData('text/plain')
              .replace(/(?:\r\n|\n|\r)$/, '');
            if (!/[\t\r\n]/.test(text)) return;
            event.preventDefault();
            onPasteNames(index, text);
          }}
        />
        <Select
          inputProps={{ 'aria-label': 'Тип данных' }}
          value={field.kind}
          options={KIND_OPTIONS}
          disabled={disabled}
          onChange={kind => {
            if (isFieldKind(kind) && kind !== field.kind) {
              if (kind === 'CHOICE' || field.has_default) setExpanded(true);
              onChange({ kind, type_params: {}, default_value: null });
            }
          }}
        />
        <Checkbox
          inputProps={{ 'aria-label': 'Обязательное' }}
          sx={{ justifySelf: 'center' }}
          disabled={disabled}
          checked={!field.nullable}
          onCheckedChange={checked => onChange({ nullable: !checked })}
        />
        <Checkbox
          inputProps={{ 'aria-label': 'Уникальный ключ' }}
          sx={{ justifySelf: 'center' }}
          disabled={disabled}
          checked={isKey}
          onCheckedChange={checked => onKeyChange(field.field_id, checked)}
        />
        <Button
          type='button'
          size='xs'
          aria-expanded={expanded}
          aria-controls={expanded ? rulesId : undefined}
          variant={configured || expanded ? 'subtle' : 'ghost'}
          endIcon={
            expanded ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />
          }
          onClick={() => setExpanded(!expanded)}
        >
          Правила
        </Button>
        <Stack direction='row'>
          <IconButton
            type='button'
            aria-label={`Поднять поле «${caption}»`}
            title='Поднять поле'
            disabled={disabled || index === 0}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUpwardRoundedIcon fontSize='small' />
          </IconButton>
          <IconButton
            type='button'
            aria-label={`Опустить поле «${caption}»`}
            title='Опустить поле'
            disabled={disabled || index === total - 1}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDownwardRoundedIcon fontSize='small' />
          </IconButton>
          <IconButton
            type='button'
            aria-label={`Удалить поле «${caption}»`}
            title='Удалить поле'
            disabled={disabled || total <= 1}
            onClick={() => onDelete(field.field_id)}
          >
            <DeleteOutlineRoundedIcon fontSize='small' />
          </IconButton>
        </Stack>
        {(nameError || (!expanded && ruleError)) && (
          <Typography
            variant='caption'
            color='error'
            sx={{ gridColumn: '2 / -1' }}
          >
            {nameError || ruleError}
          </Typography>
        )}
      </Box>
      {expanded && (
        <Stack
          id={rulesId}
          onKeyDown={event => {
            if (
              event.key === 'Enter' &&
              event.target instanceof HTMLInputElement
            )
              event.preventDefault();
          }}
          spacing={1.5}
          sx={{ pl: 5, pr: 2, py: 2, bgcolor: 'action.hover' }}
        >
          <FieldRules
            field={field}
            disabled={disabled}
            error={errors?.rules}
            onChange={type_params => onChange({ type_params })}
          />
          <Stack direction='row' spacing={2} alignItems='center'>
            <FormControlLabel
              sx={{ flexShrink: 0 }}
              label='Использовать значение по умолчанию'
              control={
                <Checkbox
                  checked={field.has_default}
                  onCheckedChange={checked =>
                    onChange({ has_default: checked })
                  }
                />
              }
              disabled={disabled}
            />
            {field.has_default && (
              <DefaultValueInput
                field={field}
                disabled={disabled}
                error={errors?.defaultValue}
                onChange={default_value => onChange({ default_value })}
              />
            )}
          </Stack>
          <Input
            label='Описание / комментарий'
            multiline
            maxRows={4}
            value={field.description ?? ''}
            disabled={disabled}
            onChange={event => onChange({ description: event.target.value })}
          />
        </Stack>
      )}
    </Box>
  );
});
