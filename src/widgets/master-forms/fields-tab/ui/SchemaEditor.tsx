import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { Box, Stack, Typography } from '@mui/material';
import { useEventCallback } from '@mui/material/utils';

import type {
  MasterFormFieldSpec,
  MasterFormSchemaSnapshot,
} from '@/entities/master-form';
import { parseClipboardTsv } from '@/entities/master-form/model/tsvPaste';

import { Alert, Button } from '@/shared/ui/primitives';

import { type FieldErrors, newField } from '../model/schema';

import { FieldEditorRow } from './FieldEditorRow';

interface SchemaEditorProps {
  schema: MasterFormSchemaSnapshot;
  errors: Map<string, FieldErrors>;
  disabled: boolean;
  onChange: (schema: MasterFormSchemaSnapshot) => void;
  allowAdd?: boolean;
  autoFocus?: boolean;
  fitToPanel?: boolean;
}

export function SchemaEditor({
  schema,
  errors,
  disabled,
  onChange,
  allowAdd = true,
  autoFocus = false,
  fitToPanel = false,
}: SchemaEditorProps) {
  const { fields, unique_key_field_ids: keys } = schema;
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const focusId = useRef(autoFocus ? fields[0]?.field_id : undefined);
  const [pasteError, setPasteError] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const draggedIndex = draggedId
    ? fields.findIndex(field => field.field_id === draggedId)
    : -1;
  const moveHandle = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (moveHandle.current) {
      moveHandle.current.focus();
      moveHandle.current = null;
    }
    if (!focusId.current) return;
    inputs.current.get(focusId.current)?.focus();
    focusId.current = undefined;
  }, [fields]);

  function addField() {
    const field = newField();
    focusId.current = field.field_id;
    setPasteError('');
    onChange({ ...schema, fields: [...fields, field] });
  }

  // Keep the other rows memoized while one field is being typed.
  const registerInput = useCallback(
    (id: string, input: HTMLInputElement | null) => {
      if (input) inputs.current.set(id, input);
      else inputs.current.delete(id);
    },
    []
  );
  const handleEnter = useEventCallback((index: number, backwards: boolean) => {
    const target = fields[index + (backwards ? -1 : 1)];
    if (target) inputs.current.get(target.field_id)?.focus();
    else if (allowAdd && !backwards && fields[index].name.trim()) addField();
  });
  const updateField = useEventCallback(
    (index: number, patch: Partial<MasterFormFieldSpec>) => {
      setPasteError('');
      const next = [...fields];
      next[index] = { ...fields[index], ...patch };
      onChange({ ...schema, fields: next });
    }
  );
  const updateKey = useEventCallback((id: string, checked: boolean) => {
    onChange({
      ...schema,
      unique_key_field_ids: checked
        ? [...keys, id]
        : keys.filter(key => key !== id),
    });
  });
  function endDrag() {
    setDraggedId(null);
    setDropIndex(null);
  }
  const moveField = useEventCallback(
    (id: string, target: number, handle?: HTMLButtonElement) => {
      const index = fields.findIndex(field => field.field_id === id);
      if (
        disabled ||
        index < 0 ||
        index === target ||
        target < 0 ||
        target >= fields.length
      )
        return;
      const next = [...fields];
      next.splice(index, 1);
      next.splice(target, 0, fields[index]);
      moveHandle.current = handle ?? null;
      onChange({ ...schema, fields: next });
    }
  );
  const deleteField = useEventCallback((id: string) => {
    onChange({
      fields: fields.filter(item => item.field_id !== id),
      unique_key_field_ids: keys.filter(key => key !== id),
    });
  });
  const pasteNames = useEventCallback((index: number, text: string) => {
    const lines = text.split(/\r\n?|\n/);
    if (!allowAdd || (lines.length > 1 && text.includes('\t'))) {
      setPasteError(
        allowAdd
          ? 'Скопируйте только строку или столбец с названиями полей.'
          : 'При загрузке данных можно переименовать одно поле за раз.'
      );
      return;
    }
    const names = parseClipboardTsv(text)
      .flat()
      .map(name => name.trim())
      .filter(Boolean);
    if (!names.length) return;
    const next = [...fields];
    const current = fields[index];
    // Never replace an existing field or its rules when inserting several names.
    if (!current.name.trim()) {
      next[index] = { ...current, name: names[0] };
      names.shift();
    }
    next.splice(index + 1, 0, ...names.map(newField));
    focusId.current = next[index + names.length].field_id;
    setPasteError('');
    onChange({ ...schema, fields: next });
  });

  return (
    <Stack
      spacing={1.25}
      sx={{ minWidth: 0, minHeight: fitToPanel ? 180 : 'auto' }}
    >
      {allowAdd && (
        <Typography variant='body2' color='text.secondary'>
          Введите название и нажмите Enter для перехода к следующему полю. Можно
          вставить сразу строку или столбец названий из Excel.
        </Typography>
      )}
      {pasteError && <Alert variant='warning'>{pasteError}</Alert>}
      <Box
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          overflow: 'auto',
          maxHeight: fitToPanel ? 'none' : '52vh',
        }}
      >
        <Box
          sx={{
            minWidth: 616,
            '--field-columns':
              '32px 24px minmax(160px, 1fr) minmax(216px, .65fr) 98px 32px',
          }}
          onDragEnd={endDrag}
          onDragLeave={event => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
            ) {
              setDropIndex(null);
            }
          }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'var(--field-columns)',
              gap: 0.75,
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              zIndex: 1,
              bgcolor: 'background.paper',
              px: 1,
              py: 1,
              color: 'text.secondary',
              typography: 'caption',
              fontWeight: 600,
            }}
          >
            <Box sx={{ gridColumn: 2 }} textAlign='center'>
              №
            </Box>
            <Box>Название поля</Box>
            <Box>Тип данных</Box>
          </Box>
          {fields.map((field, index) => (
            <Box
              key={field.field_id}
              onDragOver={event => {
                if (disabled || draggedIndex < 0) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDropIndex(index === draggedIndex ? null : index);
              }}
              onDrop={event => {
                if (!draggedId) return;
                event.preventDefault();
                moveField(draggedId, index);
                endDrag();
              }}
              sx={{
                opacity: index === draggedIndex ? 0.5 : 1,
                boxShadow: theme =>
                  index === dropIndex
                    ? `inset 0 ${index < draggedIndex ? 2 : -2}px ${theme.palette.primary.main}`
                    : 'none',
              }}
            >
              <FieldEditorRow
                field={field}
                index={index}
                total={fields.length}
                disabled={disabled}
                isKey={keys.includes(field.field_id)}
                errors={errors.get(field.field_id)}
                registerInput={registerInput}
                onEnter={handleEnter}
                onPasteNames={pasteNames}
                updateField={updateField}
                onKeyChange={updateKey}
                onStartDrag={setDraggedId}
                onMove={moveField}
                onDelete={deleteField}
              />
            </Box>
          ))}
        </Box>
      </Box>
      <Stack direction='row' alignItems='center' spacing={2}>
        {allowAdd && (
          <Button
            type='button'
            size='sm'
            variant='outline'
            startIcon={<AddRoundedIcon />}
            disabled={disabled}
            onClick={addField}
            sx={{ flexShrink: 0 }}
          >
            Добавить поле
          </Button>
        )}
        <Typography
          variant='caption'
          color='text.secondary'
          sx={{ overflowWrap: 'anywhere' }}
        >
          {keys.length
            ? 'Проверяем уникальность по ключу «' +
              fields
                .filter(field => keys.includes(field.field_id))
                .map(field => field.name || '…')
                .join(' + ') +
              '»'
            : 'Для проверки уникальности отметьте «Уникальный ключ» в правилах одного или нескольких полей.'}
        </Typography>
      </Stack>
    </Stack>
  );
}
