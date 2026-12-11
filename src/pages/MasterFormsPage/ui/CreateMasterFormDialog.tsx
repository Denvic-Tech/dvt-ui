import { type FormEvent, useId, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { skipToken } from '@reduxjs/toolkit/query';

import {
  useCreateMasterFormMutation,
  useListMasterFormsQuery,
  useListMasterFormVersionsQuery,
} from '@/entities/master-form';

import type {
  MasterFormSchemaSnapshotSchema,
  MasterFormSummarySchema,
} from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  Textarea,
} from '@/shared/ui/primitives';

const STARTER_SCHEMA: MasterFormSchemaSnapshotSchema = {
  fields: [
    {
      field_id: '',
      name: 'Код',
      kind: 'STRING',
      nullable: false,
      has_default: false,
      type_params: {},
    },
  ],
};

const MODES = [
  { value: 'new', label: 'Новая форма' },
  { value: 'clone', label: 'Клонировать структуру существующей формы' },
];

export function CreateMasterFormDialog({
  initialSource,
  onClose,
  onCreated,
}: {
  initialSource: MasterFormSummarySchema | null;
  onClose: () => void;
  onCreated: (formId: string, isClone: boolean) => void;
}) {
  const id = useId();
  const [isClone, setIsClone] = useState(initialSource !== null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [sourceFormId, setSourceFormId] = useState(
    initialSource?.form.id ?? ''
  );
  const [sourceVersion, setSourceVersion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [createForm, { isLoading: isCreating }] = useCreateMasterFormMutation();
  const {
    currentData: catalog,
    isError: hasCatalogError,
    isFetching: isFetchingCatalog,
  } = useListMasterFormsQuery(isClone ? undefined : skipToken);
  const {
    currentData: versions,
    isError: hasVersionsError,
    isFetching: isFetchingVersions,
  } = useListMasterFormVersionsQuery(
    isClone && sourceFormId ? sourceFormId : skipToken
  );

  const sourceForms = catalog ?? [];
  const availableForms =
    initialSource &&
    !sourceForms.some(item => item.form.id === initialSource.form.id)
      ? [initialSource, ...sourceForms]
      : sourceForms;
  const source = availableForms.find(item => item.form.id === sourceFormId);
  const active = source?.active_version;
  const activeLabel = active
    ? `Активная версия v${active.version_number}${active.version_tag ? ` · ${active.version_tag}` : ''}`
    : 'Выберите версию';
  const versionOptions = [
    ...(active ? [{ value: '', label: activeLabel }] : []),
    ...(versions ?? [])
      .filter(version => version.version_number !== active?.version_number)
      .map(version => ({
        value: String(version.version_number),
        label: `v${version.version_number}${version.version_tag ? ` · ${version.version_tag}` : ''}${version.status === 'MIGRATING' ? ' · Черновик миграции' : ''}`,
      })),
  ];
  const selectedVersion = versionOptions.find(
    option => option.value === sourceVersion
  );
  const canSubmit =
    !isCreating && !!name.trim() && (!isClone || !!(source && selectedVersion));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    try {
      const result = await createForm({
        name: name.trim(),
        description: description.trim() || null,
        version_tag: tag.trim() || null,
        ...(isClone
          ? {
              clone_from_form_id: sourceFormId,
              ...(sourceVersion
                ? { clone_from_version_number: Number(sourceVersion) }
                : {}),
            }
          : { schema_snapshot: STARTER_SCHEMA }),
      }).unwrap();
      onCreated(result.form.id, isClone);
    } catch (error) {
      setError(
        (error as ApiErrorPayload)?.message ||
          'Не удалось создать мастер-форму.'
      );
    }
  };

  return (
    <Dialog
      open
      aria-labelledby={`${id}-title`}
      onClose={() => {
        if (!isCreating) onClose();
      }}
    >
      <Box
        component='form'
        onSubmit={handleSubmit}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          maxHeight: 'calc(100dvh - 64px)',
        }}
      >
        <DialogHeader>
          <DialogTitle id={`${id}-title`}>Создать мастер-форму</DialogTitle>
        </DialogHeader>
        <DialogContent sx={{ overflowY: 'auto' }}>
          <Field label={<span id={`${id}-mode`}>Способ создания</span>}>
            <Select
              labelId={`${id}-mode`}
              options={MODES}
              value={isClone ? 'clone' : 'new'}
              onChange={mode => setIsClone(mode === 'clone')}
              disabled={isCreating}
            />
          </Field>
          <Input
            label='Название'
            autoFocus
            required
            value={name}
            onChange={event => setName(event.target.value)}
            disabled={isCreating}
          />
          <Textarea
            label='Описание'
            value={description}
            onChange={event => setDescription(event.target.value)}
            disabled={isCreating}
          />
          <Input
            label='Тег первой версии v1'
            placeholder='Зима-2026'
            value={tag}
            onChange={event => setTag(event.target.value)}
            disabled={isCreating}
          />
          {isClone && (
            <>
              <Field label={<span id={`${id}-source`}>Исходная форма</span>}>
                <Select
                  labelId={`${id}-source`}
                  value={source?.form.id ?? ''}
                  options={availableForms.map(item => ({
                    value: item.form.id,
                    label: item.form.name,
                  }))}
                  placeholder={
                    isFetchingCatalog
                      ? 'Загрузка…'
                      : availableForms.length
                        ? 'Выберите форму'
                        : 'Нет доступных форм'
                  }
                  onChange={formId => {
                    setSourceFormId(formId);
                    setSourceVersion('');
                  }}
                  disabled={isCreating || !availableForms.length}
                />
              </Field>
              {hasCatalogError && (
                <Alert variant='destructive'>
                  Не удалось загрузить список исходных форм.
                </Alert>
              )}
              <Field label={<span id={`${id}-version`}>Исходная версия</span>}>
                <Select
                  labelId={`${id}-version`}
                  value={selectedVersion?.value ?? ''}
                  options={versionOptions}
                  placeholder={
                    active
                      ? activeLabel
                      : isFetchingVersions
                        ? 'Загрузка…'
                        : 'Выберите версию'
                  }
                  onChange={setSourceVersion}
                  disabled={isCreating || !versionOptions.length}
                />
              </Field>
              {hasVersionsError && (
                <Alert variant='destructive'>
                  Не удалось загрузить список версий.
                </Alert>
              )}
              <Typography color='text.secondary' variant='body2'>
                Копируются только поля, типы, правила и уникальные ключи (без
                строк).
              </Typography>
            </>
          )}
          {error && <Alert variant='destructive'>{error}</Alert>}
        </DialogContent>
        <DialogFooter>
          <Button variant='outline' onClick={onClose} disabled={isCreating}>
            Отмена
          </Button>
          <Button type='submit' disabled={!canSubmit}>
            {isCreating ? 'Создание…' : 'Создать'}
          </Button>
        </DialogFooter>
      </Box>
    </Dialog>
  );
}
