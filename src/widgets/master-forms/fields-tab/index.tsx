import { type FormEvent, useId, useMemo, useState } from 'react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { v4 } from 'uuid';

import { useAlert } from '@/app/notifications/hooks/useAlert';

import {
  classifySchemaChange,
  type MasterFormSchemaSnapshot,
  useSaveMasterFormSchemaMutation,
} from '@/entities/master-form';

import type { MasterFormVersionReadSchema } from '@/shared/gatewayClient';
import { Alert, Badge, Button, Input } from '@/shared/ui/primitives';

import type { MasterFormFieldsTabProps } from '../types';

import {
  prepareSchema,
  readSchemaSnapshot,
  schemaChangeDescriptions,
} from './model/schema';
import {
  describeSchemaSaveError,
  type SchemaSaveError,
} from './model/schemaSaveError';
import { FieldEditorCard } from './ui/FieldEditorCard';

interface SchemaEdit {
  revision: string;
  draft: MasterFormSchemaSnapshot;
}

export function MasterFormFieldsTab(props: MasterFormFieldsTabProps) {
  return <FieldsEditor key={props.details.form.id} {...props} />;
}

function FieldsEditor({
  details,
  onSwitchToDataTab,
}: MasterFormFieldsTabProps) {
  const [saveSchema, { isLoading: isSaving }] =
    useSaveMasterFormSchemaMutation();
  const { showNotification } = useAlert();
  const statusId = useId();
  const [edit, setEdit] = useState<SchemaEdit | null>(null);
  const [tag, setTag] = useState('');
  const [saveError, setSaveError] = useState<SchemaSaveError | null>(null);
  const [saved, setSaved] = useState<{
    previousRevision: string;
    version: MasterFormVersionReadSchema;
  } | null>(null);

  const active = details.active_version;
  const revision = active ? `${active.id}:${active.schema_rev}` : '';
  // Use the saved version until the details query observes the mutation.
  if (
    saved &&
    (saved.previousRevision !== revision ||
      details.migrating_version?.id === saved.version.id)
  ) {
    setSaved(null);
  }
  const pending = saved?.previousRevision === revision ? saved.version : null;
  const migrating =
    details.migrating_version ??
    (pending?.status === 'MIGRATING' ? pending : null);
  const activeSnapshot =
    pending?.status === 'ACTIVE'
      ? pending.schema_snapshot
      : active?.schema_snapshot;
  const activeSchema = useMemo(
    () => readSchemaSnapshot(activeSnapshot),
    [activeSnapshot]
  );
  const draft = edit?.draft ?? activeSchema;
  const prepared = useMemo(() => draft && prepareSchema(draft), [draft]);
  const diff = useMemo(
    () =>
      activeSchema &&
      prepared &&
      classifySchemaChange(activeSchema, prepared.schema),
    [activeSchema, prepared]
  );
  const stale = edit !== null && edit.revision !== revision;
  const editingDisabled = Boolean(migrating || pending || stale || isSaving);
  const newVersion = diff?.kind === 'new_version';
  const nextVersionNumber = details.form.latest_version_number + 1;
  const canSave = Boolean(
    diff &&
    diff.kind !== 'none' &&
    prepared &&
    prepared.errors.size === 0 &&
    !editingDisabled
  );

  function updateDraft(
    update: (current: MasterFormSchemaSnapshot) => MasterFormSchemaSnapshot
  ) {
    if (editingDisabled || !activeSchema) return;
    setSaveError(null);
    setEdit(current => ({
      revision,
      draft: update(current?.draft ?? activeSchema),
    }));
  }

  function addField() {
    const fieldId = v4();
    updateDraft(current => ({
      ...current,
      fields: [
        ...current.fields,
        {
          field_id: fieldId,
          name: '',
          kind: 'STRING',
          nullable: true,
          has_default: false,
          type_params: {},
        },
      ],
    }));
  }

  function resetDraft() {
    setEdit(null);
    setTag('');
    setSaveError(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !prepared || !diff) return;
    setSaveError(null);

    try {
      const outcome = await saveSchema({
        formId: details.form.id,
        body: {
          schema_snapshot: {
            fields: prepared.schema.fields.map(field => ({
              ...field,
              type_params: { ...field.type_params },
            })),
            unique_key_field_ids: prepared.schema.unique_key_field_ids,
          },
          version_tag: newVersion ? tag.trim() || null : null,
          expected_schema_rev: active?.schema_rev ?? null,
        },
      }).unwrap();

      const version = outcome.version.version_number;
      resetDraft();
      if (outcome.change_kind !== 'none') {
        setSaved({ previousRevision: revision, version: outcome.version });
      }

      if (outcome.version.status === 'MIGRATING') {
        showNotification({
          type: 'warning',
          title: `Создан черновик v${version}`,
          description: `Перед публикацией исправьте строки с ошибками (${outcome.invalid_row_count}).`,
        });
        onSwitchToDataTab('migrating');
      } else if (outcome.version.status === 'ACTIVE') {
        showNotification({
          type: 'success',
          title:
            outcome.change_kind === 'new_version'
              ? `Опубликована версия v${version}`
              : 'Схема сохранена',
        });
      }
    } catch (error) {
      setSaveError(describeSchemaSaveError(error, diff.kind === 'in_place'));
    }
  }

  return (
    <Stack component='form' noValidate spacing={2} onSubmit={handleSave}>
      {migrating && (
        <Alert variant='warning'>
          <Stack spacing={1} alignItems='flex-start'>
            Версия v{migrating.version_number} ожидает миграции строк. Завершите
            миграцию или удалите черновик, чтобы снова редактировать схему.
            <Button
              size='sm'
              type='button'
              variant='outline'
              onClick={() => onSwitchToDataTab('migrating')}
            >
              Перейти к миграции строк
            </Button>
          </Stack>
        </Alert>
      )}

      {!draft && (
        <Alert variant='destructive'>
          Схема содержит поля, которые нельзя отредактировать.
        </Alert>
      )}

      {stale && (
        <Alert variant='warning'>
          <Stack spacing={1} alignItems='flex-start'>
            Появилась новая редакция схемы. Загрузка актуальной схемы сбросит
            ваши несохранённые изменения.
            <Button
              size='sm'
              type='button'
              variant='outline'
              onClick={resetDraft}
            >
              Загрузить актуальную схему
            </Button>
          </Stack>
        </Alert>
      )}

      {draft?.fields.map((field, index) => (
        <FieldEditorCard
          key={field.field_id}
          field={field}
          index={index}
          total={draft.fields.length}
          disabled={editingDisabled}
          isKey={draft.unique_key_field_ids.includes(field.field_id)}
          errors={prepared?.errors.get(field.field_id)}
          onChange={patch =>
            updateDraft(current => ({
              ...current,
              fields: current.fields.map(item =>
                item.field_id === field.field_id ? { ...item, ...patch } : item
              ),
            }))
          }
          onKeyChange={checked =>
            updateDraft(current => ({
              ...current,
              unique_key_field_ids: checked
                ? [...current.unique_key_field_ids, field.field_id]
                : current.unique_key_field_ids.filter(
                    id => id !== field.field_id
                  ),
            }))
          }
          onMove={target =>
            updateDraft(current => {
              const fields = [...current.fields];
              [fields[index], fields[target]] = [fields[target], fields[index]];
              return { ...current, fields };
            })
          }
          onDelete={() =>
            updateDraft(current => ({
              fields: current.fields.filter(
                item => item.field_id !== field.field_id
              ),
              unique_key_field_ids: current.unique_key_field_ids.filter(
                id => id !== field.field_id
              ),
            }))
          }
        />
      ))}

      <Box id={statusId} aria-live='polite'>
        {!editingDisabled && diff?.kind === 'in_place' && (
          <Badge>
            Обновит текущую версию v{active?.version_number} на месте (без
            выпуска новой версии)
          </Badge>
        )}
        {!editingDisabled && newVersion && diff && (
          <Stack spacing={1.25} alignItems='flex-start'>
            <Badge variant='primary'>
              Будет выпущена новая версия v{nextVersionNumber}
            </Badge>
            <Box
              component='ul'
              sx={{ m: 0, pl: 2.5, overflowWrap: 'anywhere' }}
            >
              {schemaChangeDescriptions(diff.summary).map(text => (
                <Typography
                  key={text}
                  component='li'
                  variant='body2'
                  color='text.secondary'
                >
                  {text}
                </Typography>
              ))}
            </Box>
          </Stack>
        )}
      </Box>

      {newVersion && !migrating && (
        <Box sx={{ maxWidth: 360 }}>
          <Input
            label='Тег версии'
            placeholder='Зима-2026'
            value={tag}
            disabled={editingDisabled}
            onChange={event => {
              setTag(event.target.value);
              setSaveError(null);
            }}
          />
        </Box>
      )}

      {saveError && (
        <Alert variant='destructive'>
          {saveError.message}
          {'issues' in saveError && saveError.issues.length > 0 && (
            <Box component='ul' sx={{ my: 0.75, pl: 2.5 }}>
              {saveError.issues.map((issue, index) => (
                <li key={index}>
                  Строка {issue.rowNumber}
                  {issue.field && `, поле «${issue.field}»`} — {issue.message}
                </li>
              ))}
            </Box>
          )}
        </Alert>
      )}

      <Stack
        direction='row'
        useFlexGap
        flexWrap='wrap'
        justifyContent='space-between'
        spacing={1.5}
      >
        <Button
          type='button'
          variant='outline'
          startIcon={<AddRoundedIcon />}
          disabled={editingDisabled || !draft}
          onClick={addField}
        >
          Добавить поле
        </Button>
        <Button type='submit' aria-describedby={statusId} disabled={!canSave}>
          {isSaving ? 'Сохранение…' : 'Сохранить схему'}
        </Button>
      </Stack>
    </Stack>
  );
}
