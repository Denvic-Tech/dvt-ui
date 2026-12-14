import { type FormEvent, useId, useMemo, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { skipToken } from '@reduxjs/toolkit/query';

import {
  newField,
  prepareSchema,
  toSchemaSnapshot,
} from '@/widgets/master-forms/fields-tab/model/schema';
import { SchemaEditor } from '@/widgets/master-forms/fields-tab/ui/SchemaEditor';

import {
  type MasterFormSchemaSnapshot,
  useCreateMasterFormFromExcelMutation,
  useCreateMasterFormMutation,
  useListMasterFormsQuery,
  useListMasterFormVersionsQuery,
} from '@/entities/master-form';

import type {
  MasterFormCreateRequest,
  MasterFormSummarySchema,
} from '@/shared/gatewayClient';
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
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/shared/ui/primitives';

import { ExcelSample, ExcelSource } from './ExcelSource';
import { creationError, useExcelSource } from './useExcelSource';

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
  const [mode, setMode] = useState(initialSource ? 'clone' : 'manual');
  const [review, setReview] = useState(false);
  const isClone = mode === 'clone';
  const isExcel = mode === 'excel';
  const excel = useExcelSource();
  const [manual, setManual] = useState<MasterFormSchemaSnapshot>(() => ({
    fields: [newField()],
    unique_key_field_ids: [],
  }));
  const schema = isExcel ? excel.schema : manual;
  const prepared = useMemo(() => schema && prepareSchema(schema), [schema]);
  const withRows = isExcel && excel.includeRows && !!excel.workbook?.row_count;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [sourceFormId, setSourceFormId] = useState(
    initialSource?.form.id ?? ''
  );
  const [sourceVersion, setSourceVersion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [createForm, { isLoading: creating }] = useCreateMasterFormMutation();
  const [createFromExcel, { isLoading: importing }] =
    useCreateMasterFormFromExcelMutation();
  const isCreating = creating || importing;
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
    !isCreating &&
    !!name.trim() &&
    (!isClone || !!(source && selectedVersion)) &&
    (!isExcel || excel.ready) &&
    (!review || !!(prepared?.schema.fields.length && !prepared.errors.size));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    if (!isClone && !review) {
      setReview(true);
      return;
    }

    const body: MasterFormCreateRequest = {
      name: name.trim(),
      description: description.trim() || null,
      version_tag: tag.trim() || null,
    };
    if (isClone) {
      body.clone_from_form_id = sourceFormId;
      if (sourceVersion) body.clone_from_version_number = Number(sourceVersion);
    } else if (prepared) {
      body.schema_snapshot = toSchemaSnapshot(prepared.schema);
    }

    try {
      const request =
        withRows && excel.file && excel.workbook
          ? createFromExcel({
              file: excel.file,
              sheet_name: excel.workbook.selected_sheet,
              header_row: excel.workbook.header_row,
              payload_json: JSON.stringify(body),
            })
          : createForm(body);
      const result = await request.unwrap();
      onCreated(result.form.id, isClone);
    } catch (err) {
      setError(
        creationError(
          err,
          'Не удалось создать мастер-форму.',
          excel.workbook?.header_row
        )
      );
    }
  };

  return (
    <Dialog
      open
      maxWidth={review ? 'md' : 'sm'}
      aria-labelledby={`${id}-title`}
      onClose={() => {
        if (!isCreating) onClose();
      }}
    >
      <Box
        component='form'
        noValidate
        onSubmit={handleSubmit}
        sx={{
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          maxHeight: 'calc(100dvh - 64px)',
        }}
      >
        <DialogHeader>
          <DialogTitle id={`${id}-title`}>Создать мастер-форму</DialogTitle>
          {!isClone && (
            <Typography
              color='text.secondary'
              variant='body2'
              sx={{ overflowWrap: 'anywhere' }}
            >
              {review
                ? `Шаг 2 из 2 · Поля формы «${name.trim()}»`
                : 'Шаг 1 из 2 · Способ создания и название'}
            </Typography>
          )}
        </DialogHeader>
        <DialogContent
          key={review ? 'review' : 'source'}
          sx={{
            overflowY: 'auto',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 2,
          }}
        >
          {review && schema && prepared ? (
            <>
              {isExcel && excel.workbook && (
                <Stack spacing={0.5}>
                  <Typography variant='body2'>
                    {withRows
                      ? `Загрузим строки с листа «${excel.workbook.selected_sheet}» (${excel.workbook.row_count}).`
                      : 'Будет создана пустая форма с полями из Excel.'}
                  </Typography>
                  <Typography variant='body2' color='text.secondary'>
                    Проверьте типы данных. Можно переименовать поля, поменять
                    порядок или удалить лишние.
                  </Typography>
                  {schema.fields.length <
                    excel.workbook.schema_snapshot.fields.length && (
                    <Button
                      type='button'
                      variant='link'
                      size='sm'
                      disabled={isCreating}
                      sx={{ alignSelf: 'flex-start' }}
                      onClick={() => {
                        setError(null);
                        excel.restore();
                      }}
                    >
                      Вернуть все поля и настройки из Excel
                    </Button>
                  )}
                </Stack>
              )}
              <SchemaEditor
                schema={schema}
                errors={prepared.errors}
                allowAdd={!isExcel}
                autoFocus={!isExcel}
                disabled={isCreating}
                onChange={next => {
                  setError(null);
                  if (isExcel) excel.setSchema(next);
                  else setManual(next);
                }}
              />
              {isExcel && excel.workbook && (
                <ExcelSample workbook={excel.workbook} schema={schema} />
              )}
            </>
          ) : (
            <>
              <Tabs
                value={mode}
                onValueChange={value => {
                  setMode(value);
                  setError(null);
                }}
              >
                <TabsList>
                  <TabsTrigger value='manual' disabled={isCreating}>
                    Вручную
                  </TabsTrigger>
                  <TabsTrigger value='excel' disabled={isCreating}>
                    Из Excel
                  </TabsTrigger>
                  <TabsTrigger value='clone' disabled={isCreating}>
                    Из другой формы
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {isExcel && (
                <ExcelSource
                  source={excel}
                  onChoose={file => {
                    if (
                      /\.xlsx$/i.test(file.name) &&
                      (!name.trim() ||
                        name === excel.file?.name.replace(/\.xlsx$/i, ''))
                    ) {
                      setName(file.name.replace(/\.xlsx$/i, ''));
                    }
                    excel.chooseFile(file);
                    setError(null);
                  }}
                />
              )}
              <Input
                label='Название'
                placeholder='Например, План продаж'
                autoFocus
                required
                value={name}
                onChange={event => setName(event.target.value)}
                disabled={isCreating}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Input
                  label='Описание'
                  multiline
                  maxRows={3}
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
              </Stack>
              {isClone && (
                <>
                  <Field
                    label={<span id={`${id}-source`}>Исходная форма</span>}
                  >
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
                  <Field
                    label={<span id={`${id}-version`}>Исходная версия</span>}
                  >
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
                    Копируются только поля, типы, правила и уникальные ключи
                    (без строк).
                  </Typography>
                </>
              )}
            </>
          )}
        </DialogContent>
        {error && (
          <Alert
            sx={{
              mx: 3,
              mb: 1,
              maxHeight: '24vh',
              overflow: 'auto',
              overflowWrap: 'anywhere',
            }}
            variant='destructive'
          >
            {error}
          </Alert>
        )}
        <DialogFooter>
          <Button
            type='button'
            variant='ghost'
            onClick={onClose}
            disabled={isCreating}
            sx={{ mr: { sm: 'auto' } }}
          >
            Отмена
          </Button>
          {review && (
            <Button
              type='button'
              variant='outline'
              disabled={isCreating}
              onClick={() => {
                setError(null);
                setReview(false);
              }}
            >
              Назад
            </Button>
          )}
          <Button type='submit' disabled={!canSubmit}>
            {isCreating
              ? 'Создание…'
              : !review && !isClone
                ? 'Далее'
                : withRows
                  ? 'Создать с данными'
                  : 'Создать'}
          </Button>
        </DialogFooter>
      </Box>
    </Dialog>
  );
}
