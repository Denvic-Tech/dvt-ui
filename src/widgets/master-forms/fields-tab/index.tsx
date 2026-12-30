import { type FormEvent, useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useAlert } from '@/app/notifications/hooks/useAlert';

import {
  classifySchemaChange,
  type MasterFormSchemaSnapshot,
  useSaveMasterFormSchemaMutation,
} from '@/entities/master-form';

import {
  client,
  type MasterFormSchemaPreviewResponse,
  type MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';
import { Alert, Badge, Button, Input } from '@/shared/ui/primitives';

import type { MasterFormFieldsTabProps } from '../types';

import {
  prepareSchema,
  readSchemaSnapshot,
  schemaChangeDescriptions,
  toSchemaSnapshot,
} from './model/schema';
import {
  describeSchemaSaveError,
  type SchemaSaveError,
} from './model/schemaSaveError';
import { SchemaEditor } from './ui/SchemaEditor';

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
  readOnly = false,
}: MasterFormFieldsTabProps) {
  const [saveSchema, { isLoading: isSaving }] =
    useSaveMasterFormSchemaMutation();
  const { showNotification } = useAlert();
  const statusId = useId();
  const [edit, setEdit] = useState<SchemaEdit | null>(null);
  const [tag, setTag] = useState('');
  const [preview, setPreview] =
    useState<MasterFormSchemaPreviewResponse | null>(null);
  const [checking, setChecking] = useState(false);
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
  const changedClock = useMemo(() => {
    const instants = (schema?: MasterFormSchemaSnapshot | null) =>
      schema?.fields
        .filter(field => field.type_params.time_semantics === 'instant_v1')
        .map(field => field.field_id)
        .sort();
    return (
      JSON.stringify(instants(activeSchema)) !==
      JSON.stringify(instants(prepared?.schema))
    );
  }, [activeSchema, prepared]);
  const editingDisabled = Boolean(
    readOnly || migrating || pending || stale || isSaving || checking
  );
  const newVersion = diff?.kind === 'new_version';
  const showVersionInfo =
    (!editingDisabled && diff?.kind === 'in_place') ||
    (newVersion && !migrating);
  const nextVersionNumber = details.form.latest_version_number + 1;
  const canSave = Boolean(
    diff &&
    diff.kind !== 'none' &&
    prepared &&
    prepared.schema.fields.length > 0 &&
    prepared.errors.size === 0 &&
    !editingDisabled
  );

  function resetDraft() {
    setEdit(null);
    setPreview(null);
    setTag('');
    setSaveError(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !prepared || !diff) return;
    setSaveError(null);

    if (changedClock && !preview) {
      setChecking(true);
      try {
        const response = await client.masterForms
          .formId(details.form.id)
          .schema.preview.post(
            {
              body: {
                schema_snapshot: toSchemaSnapshot(prepared.schema),
                expected_version: active?.version_number ?? null,
                expected_schema_rev: active?.schema_rev ?? null,
              },
            },
            { silent: true }
          );
        setPreview(response.data);
      } catch {
        setSaveError({
          message:
            'Не удалось проверить строки. Обновите данные и повторите проверку.',
        });
      } finally {
        setChecking(false);
      }
      return;
    }

    try {
      const outcome = await saveSchema({
        formId: details.form.id,
        body: {
          schema_snapshot: toSchemaSnapshot(prepared.schema),
          version_tag: newVersion ? tag.trim() || null : null,
          expected_schema_rev: active?.schema_rev ?? null,
          ...(changedClock && preview
            ? {
                expected_version: preview.version_number,
                expected_schema_rev: preview.schema_rev,
                expected_data_rev: preview.data_rev,
              }
            : {}),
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
      setPreview(null);
      setSaveError(describeSchemaSaveError(error, diff.kind === 'in_place'));
    }
  }

  return (
    <Stack
      component='form'
      noValidate
      spacing={2}
      sx={{ minHeight: 0 }}
      onSubmit={handleSave}
    >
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
              disabled={readOnly}
              onClick={resetDraft}
            >
              Загрузить актуальную схему
            </Button>
          </Stack>
        </Alert>
      )}

      {showVersionInfo && (
        <Stack direction='row' alignItems='center' flexWrap='wrap' gap={2}>
          <Box
            id={statusId}
            aria-live='polite'
            sx={{ flex: '1 1 320px', minWidth: 0 }}
          >
            {diff?.kind === 'in_place' && (
              <Badge>
                Обновит текущую версию v{active?.version_number} на месте (без
                выпуска новой версии)
              </Badge>
            )}
            {newVersion && diff && (
              <Stack spacing={1.25} alignItems='flex-start'>
                <Badge variant='primary'>
                  Будет выпущена новая версия v{nextVersionNumber}
                </Badge>
                <Box
                  component='ul'
                  sx={{
                    m: 0,
                    pl: 2.5,
                    overflowWrap: 'anywhere',
                    maxHeight: '14vh',
                    overflowY: 'auto',
                  }}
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

          {newVersion && (
            <Box sx={{ flex: '0 1 320px' }}>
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
        </Stack>
      )}

      {draft && prepared && (
        <SchemaEditor
          fitToPanel
          schema={draft}
          errors={prepared.errors}
          disabled={editingDisabled}
          onChange={next => {
            if (editingDisabled) return;
            setSaveError(null);
            setPreview(null);
            setEdit({ revision, draft: next });
          }}
        />
      )}

      {changedClock && !stale && (
        <Alert variant={preview?.invalid_row_count ? 'warning' : 'info'}>
          {preview ? (
            <Stack spacing={0.5}>
              <Typography variant='body2'>
                Проверено строк · {preview.row_count}. С ошибками ·{' '}
                {preview.invalid_row_count}. Совпадающие ключи ·{' '}
                {preview.duplicate_row_count}.
              </Typography>
              {preview.issues.slice(0, 3).map((issue, i) => (
                <Typography variant='caption' key={i}>
                  Строка {issue.row_index + 1} · {issue.field_name} ·{' '}
                  {issue.code === 'DUPLICATE_UNIQUE_KEY'
                    ? 'Совпадает ключ после преобразования'
                    : issue.code === 'INVALID_INSTANT'
                      ? 'Требуется Z или смещение'
                      : issue.message}
                </Typography>
              ))}
              <Typography variant='body2'>
                {preview.invalid_row_count
                  ? 'Будет создан черновик. Исправьте строки до публикации.'
                  : 'После подтверждения будет опубликована новая версия.'}
              </Typography>
            </Stack>
          ) : (
            'Изменится формат времени. Перед сохранением проверьте значения и уникальные ключи. Для времени без пояса смещение нужно указать вручную.'
          )}
        </Alert>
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
        justifyContent='flex-end'
        spacing={1.5}
      >
        {edit && !editingDisabled && (
          <Button type='button' variant='ghost' onClick={resetDraft}>
            Отменить изменения
          </Button>
        )}
        <Button
          type='submit'
          aria-describedby={showVersionInfo ? statusId : undefined}
          disabled={!canSave}
        >
          {checking
            ? 'Проверка…'
            : changedClock && !preview
              ? 'Проверить строки и ключи'
              : isSaving
                ? 'Сохранение…'
                : 'Сохранить схему'}
        </Button>
      </Stack>
    </Stack>
  );
}
