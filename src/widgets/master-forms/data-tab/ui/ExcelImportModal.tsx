import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';

import {
  applyTsvPasteToRows,
  type ExcelImportMode,
  type MasterFormRowItem,
  type MasterFormSchemaSnapshot,
  useCommitMasterFormExcelMutation,
  usePreviewMasterFormExcelMutation,
  validateTableRows,
} from '@/entities/master-form';

import type {
  ExcelPreviewResponse,
  FormRowsSnapshotResponse,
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
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import { bindCommitIssues, stageExcelRows } from '../model/excelRows';
import {
  clearEditedIssues,
  clearPastedIssues,
  indexIssues,
  readApiError,
} from '../model/issues';

import { ExcelFileDrop } from './ExcelFileDrop';
import { ExcelImportSummary } from './ExcelImportSummary';
import { RowErrorFilter, RowsTable } from './RowsTable';

interface ExcelImportModalProps {
  formId: string;
  versionNumber: number;
  schema: MasterFormSchemaSnapshot;
  existingRows: readonly MasterFormRowItem[];
  onClose: () => void;
  onCommitted: (snapshot: FormRowsSnapshotResponse) => void;
}

interface ImportSettings {
  file: File | null;
  mode: ExcelImportMode;
  sheetName: string | null;
  header: string;
  mapping: Record<string, string> | null;
}

const initialSettings: ImportSettings = {
  file: null,
  mode: 'replace',
  sheetName: null,
  header: '1',
  mapping: null,
};

const modes = [
  { value: 'replace', label: 'Заменить все строки' },
  { value: 'append', label: 'Добавить строки в конец' },
  { value: 'upsert_by_key', label: 'Обновить совпадения по уникальному ключу' },
] as const;

function rowWord(count: number) {
  if (count % 100 >= 11 && count % 100 <= 14) return 'строк';
  if (count % 10 === 1) return 'строку';
  return count % 10 >= 2 && count % 10 <= 4 ? 'строки' : 'строк';
}

export function ExcelImportModal({
  formId,
  versionNumber,
  schema,
  existingRows,
  onClose,
  onCommitted,
}: ExcelImportModalProps) {
  const id = useId();
  const [settings, setSettings] = useState(initialSettings);
  const [workbook, setWorkbook] = useState<ExcelPreviewResponse | null>(null);
  const [stage, setStage] = useState<ReturnType<typeof stageExcelRows> | null>(
    null
  );
  const [jump, setJump] = useState<{
    rowId: string;
    fieldId: string | null;
  } | null>(null);
  const [modified, setModified] = useState(false);
  const [confirmation, setConfirmation] = useState<
    'empty' | 'discard' | 'settings' | null
  >(null);
  const [review, setReview] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewExcel] = usePreviewMasterFormExcelMutation();
  const [commitExcel, { isLoading: committing }] =
    useCommitMasterFormExcelMutation();
  const previewRequest = useRef<ReturnType<typeof previewExcel> | null>(null);
  const validation = useMemo(
    () =>
      stage && validateTableRows(schema, stage.rows, { applyDefaults: true }),
    [schema, stage]
  );
  const issues = useMemo(
    () =>
      stage && indexIssues(stage.rows, stage.issues, validation?.issues ?? []),
    [stage, validation]
  );

  const firstIssue = issues?.byRow.values().next().value?.[0];
  const firstRow = firstIssue
    ? (stage?.rows.findIndex(row => row.row_id === firstIssue.row_id) ?? -1)
    : -1;
  const firstField = schema.fields.find(
    field => field.field_id === firstIssue?.field_id
  );
  const close = () => {
    if (committing) return;
    if (modified) setConfirmation('discard');
    else onClose();
  };
  const back = () => {
    setReview(false);
    setError(null);
    setJump(null);
  };

  useEffect(
    () => () => {
      previewRequest.current?.abort();
      previewRequest.current = null;
    },
    []
  );

  const requestPreview = async (next: ImportSettings) => {
    setJump(null);
    setModified(false);
    setSettings(next);
    setStage(null);
    setOnlyErrors(false);
    setError(null);
    previewRequest.current?.abort();
    previewRequest.current = null;

    const header = Number(next.header);
    if (!next.file) {
      setPreviewing(false);
      return;
    }
    if (!/^[0-9]+$/.test(next.header) || header < 1 || header > 1_048_576) {
      setError('Введите номер строки заголовков от 1 до 1 048 576.');
      setPreviewing(false);
      return;
    }

    setPreviewing(true);
    const request = previewExcel({
      formId,
      file: next.file,
      importMode: next.mode,
      sheetName: next.sheetName,
      headerRow: header - 1,
      columnMapping: next.mapping,
      targetVersionNumber: versionNumber,
    });
    previewRequest.current = request;
    try {
      const result = await request.unwrap();
      if (previewRequest.current !== request) return;
      setWorkbook(result);
      setSettings(current => ({
        ...current,
        sheetName: result.selected_sheet,
        mapping: result.column_mapping,
      }));
      setStage(stageExcelRows(result));
    } catch (err) {
      if (previewRequest.current !== request) return;
      setError(
        readApiError(err, 'Не удалось загрузить предпросмотр Excel.').message
      );
    } finally {
      if (previewRequest.current === request) {
        previewRequest.current = null;
        setPreviewing(false);
      }
    }
  };

  const changeMapping = (fieldId: string, header: string) => {
    const mapping = settings.mapping ?? {};
    const previousHeader = Object.keys(mapping).find(
      key => mapping[key] === fieldId
    );
    const mappingEntries = Object.entries(mapping).filter(
      ([key, value]) => key !== header && value !== fieldId
    );
    const displacedField = Object.prototype.hasOwnProperty.call(mapping, header)
      ? mapping[header]
      : undefined;
    if (previousHeader && displacedField) {
      mappingEntries.push([previousHeader, displacedField]);
    }
    mappingEntries.push([header, fieldId]);
    void requestPreview({
      ...settings,
      mapping: Object.fromEntries(mappingEntries),
    });
  };

  const editCell = (rowId: string, fieldId: string, value: unknown) => {
    setModified(true);
    setStage(
      current =>
        current && {
          rows: current.rows.map(row =>
            row.row_id === rowId
              ? {
                  ...row,
                  values_by_field_id: {
                    ...row.values_by_field_id,
                    [fieldId]: value,
                  },
                }
              : row
          ),
          issues: clearEditedIssues(current.issues, schema, rowId, fieldId),
        }
    );
    setError(null);
  };

  const pasteRange = (
    cells: string[][],
    rowIndex: number,
    fieldId?: string
  ) => {
    setModified(true);
    setOnlyErrors(false);
    setStage(current => {
      if (!current) return current;
      const rows = [
        ...applyTsvPasteToRows({
          cells,
          fields: schema.fields,
          rows: current.rows,
          startRowIndex: rowIndex,
          startFieldId: fieldId ?? null,
        }),
      ];
      return {
        rows,
        issues: clearPastedIssues(current.issues, schema, current.rows, rows),
      };
    });
    setError(null);
  };

  const commit = async () => {
    if (!workbook || !stage || !validation || issues?.count || committing)
      return;
    setError(null);
    try {
      const result = await commitExcel({
        formId,
        body: {
          import_mode: workbook.import_mode,
          rows: validation.canonicalRows,
          expected_data_rev: workbook.expected_data_rev,
          target_version_number: versionNumber,
        },
      }).unwrap();
      onCommitted(result);
    } catch (err) {
      const error = readApiError(err, 'Не удалось сохранить строки из Excel.');
      const rowIssues = bindCommitIssues(
        error.issues,
        workbook.import_mode,
        schema,
        stage.rows,
        validation.canonicalRows,
        existingRows
      );
      if (rowIssues.length) {
        setStage(current => current && { ...current, issues: rowIssues });
      }
      if (error.conflict) {
        setError(
          'Данные на сервере изменились. Вернитесь к настройкам и обновите предпросмотр.'
        );
      } else if (!rowIssues.length) {
        setError(
          error.issues.length
            ? [...new Set(error.issues.map(issue => issue.message))].join(' · ')
            : error.message
        );
      }
    }
  };

  return (
    <Dialog
      open
      maxWidth={review ? 'lg' : 'md'}
      aria-labelledby={`${id}-title`}
      onClose={close}
      slotProps={{
        paper: {
          sx: {
            '& > .MuiBox-root': {
              minHeight: 0,
              gridTemplateColumns: 'minmax(0,1fr)',
              gridTemplateRows: 'auto minmax(0, 1fr) auto',
            },
          },
        },
      }}
    >
      <DialogHeader sx={{ py: 1.5 }}>
        <DialogTitle id={`${id}-title`}>Импорт .xlsx</DialogTitle>
        <Typography variant='body2' color='text.secondary'>
          {review
            ? 'Шаг 2 из 2 · Проверка строк'
            : 'Шаг 1 из 2 · Файл и сопоставление столбцов'}
        </Typography>
      </DialogHeader>
      <DialogContent
        sx={{
          overflow: 'auto',
          minHeight: 0,
          py: 2,
          gap: 1.5,
          gridTemplateColumns: 'minmax(0,1fr)',
        }}
      >
        {error && <Alert variant='destructive'>{error}</Alert>}
        {review && stage && issues ? (
          <>
            <Typography variant='body2' color='text.secondary' noWrap>
              {settings.file?.name} · {workbook?.selected_sheet} ·{' '}
              {modes.find(mode => mode.value === workbook?.import_mode)?.label}
            </Typography>
            {workbook && validation && (
              <ExcelImportSummary
                workbook={workbook}
                schema={schema}
                existingRows={existingRows}
                incoming={validation.canonicalRows}
              />
            )}
            <Stack direction='row' gap={1} alignItems='center' flexWrap='wrap'>
              {firstIssue && firstRow >= 0 && (
                <>
                  <Typography variant='body2' color='error.main' role='status'>
                    Ошибок {issues.count} · Строка {firstRow + 1}
                    {firstField ? ' · ' + firstField.name : ''} ·{' '}
                    {firstIssue.message}
                  </Typography>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      setJump({
                        rowId: stage.rows[firstRow].row_id,
                        fieldId: firstField?.field_id ?? null,
                      })
                    }
                  >
                    К первой ошибке
                  </Button>
                </>
              )}
              {!issues.count && (
                <Typography variant='body2' color='text.secondary'>
                  Ошибок нет. Проверьте значения перед сохранением.
                </Typography>
              )}
              <RowErrorFilter
                count={issues.byRow.size}
                enabled={onlyErrors}
                onToggle={() => setOnlyErrors(value => !value)}
              />
            </Stack>
            <RowsTable
              schema={schema}
              rows={stage.rows}
              issues={issues.byRow}
              onlyErrors={onlyErrors}
              disabled={committing}
              jumpTo={jump}
              onEdit={editCell}
              {...(stage.rows.length > 0 ? { onPasteRange: pasteRange } : {})}
            />
          </>
        ) : (
          <>
            <ExcelFileDrop
              file={settings.file}
              onFile={file => {
                setWorkbook(null);
                void requestPreview({
                  ...initialSettings,
                  mode: settings.mode,
                  file,
                });
              }}
            />
            <Box
              sx={{
                display: 'grid',
                gap: 1.5,
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'minmax(0,2fr) minmax(0,1fr) 165px',
                },
              }}
            >
              <Field label='Режим импорта'>
                <Select
                  inputProps={{ 'aria-label': 'Режим импорта' }}
                  value={settings.mode}
                  options={modes.map(mode => ({
                    ...mode,
                    disabled:
                      mode.value === 'upsert_by_key' &&
                      !schema.unique_key_field_ids.length,
                  }))}
                  onChange={value => {
                    const mode = modes.find(option => option.value === value);
                    if (mode)
                      void requestPreview({ ...settings, mode: mode.value });
                  }}
                />
              </Field>
              <Field label='Лист Excel'>
                <Select
                  inputProps={{ 'aria-label': 'Лист Excel' }}
                  placeholder='Выберите файл'
                  disabled={!workbook}
                  value={settings.sheetName ?? ''}
                  options={
                    workbook?.sheet_names.map(name => ({
                      value: name,
                      label: name,
                    })) ?? []
                  }
                  onChange={sheetName =>
                    void requestPreview({
                      ...settings,
                      sheetName,
                      mapping: null,
                    })
                  }
                />
              </Field>
              <Field label='Строка заголовков' htmlFor={`${id}-header`}>
                <Input
                  id={`${id}-header`}
                  type='number'
                  inputProps={{ min: 1, max: 1_048_576, step: 1 }}
                  value={settings.header}
                  onChange={event =>
                    void requestPreview({
                      ...settings,
                      header: event.target.value,
                      mapping: null,
                    })
                  }
                />
              </Field>
            </Box>
            {!workbook &&
              existingRows.length > 0 &&
              settings.mode === 'replace' && (
                <Alert variant='warning'>
                  При замене данные из файла займут место всех текущих строк. Вы
                  сможете проверить изменения перед сохранением.
                </Alert>
              )}
            {previewing && (
              <Stack direction='row' alignItems='center' gap={1} role='status'>
                <Spinner /> Загрузка предпросмотра…
              </Stack>
            )}
            {workbook && stage && validation && (
              <>
                <ExcelImportSummary
                  workbook={workbook}
                  schema={schema}
                  existingRows={existingRows}
                  incoming={validation.canonicalRows}
                />
                <Typography variant='body2' color='text.secondary'>
                  Сопоставлено полей{' '}
                  {Object.keys(workbook.column_mapping).length} из{' '}
                  {schema.fields.length}.
                  {workbook.unmapped_headers.length > 0 &&
                    ' Эти столбцы не попадут в форму — ' +
                      workbook.unmapped_headers.join(', ') +
                      '.'}
                  {workbook.missing_field_ids.length > 0 &&
                    ' Для полей без столбца можно ввести значения при проверке строк.'}
                </Typography>
                <Table aria-label='Сопоставление столбцов Excel'>
                  <TableHeader>
                    <TableRow hover={false}>
                      <TableHead>Поле формы</TableHead>
                      <TableHead>Столбец Excel</TableHead>
                      <TableHead>Пример из файла</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schema.fields.map(field => (
                      <TableRow key={field.field_id}>
                        <TableCell sx={{ py: 0.75 }}>
                          {field.name}
                          {!field.nullable && (
                            <Box
                              component='span'
                              color='error.main'
                              aria-label='Обязательное поле'
                            >
                              {' '}
                              *
                            </Box>
                          )}
                          {schema.unique_key_field_ids.includes(
                            field.field_id
                          ) && (
                            <Typography
                              variant='caption'
                              display='block'
                              color='text.secondary'
                            >
                              Уникальный ключ
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ py: 0.75, minWidth: 200 }}>
                          <Select
                            inputProps={{
                              'aria-label': `Столбец Excel для ${field.name}`,
                            }}
                            disabled={!stage}
                            options={workbook.headers.map(header => ({
                              value: header,
                              label: header,
                            }))}
                            placeholder='Столбец не сопоставлен'
                            value={
                              Object.keys(settings.mapping ?? {}).find(
                                header =>
                                  settings.mapping?.[header] === field.field_id
                              ) ?? ''
                            }
                            onChange={header =>
                              changeMapping(field.field_id, header)
                            }
                          />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 210, py: 0.75 }}>
                          <Typography
                            variant='body2'
                            color='text.secondary'
                            noWrap
                          >
                            {cellText(
                              workbook.rows[0]?.raw_values_by_field_id[
                                field.field_id
                              ]
                            ) || '—'}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogFooter sx={{ py: 1.5, flexWrap: 'wrap' }}>
        <Button variant='ghost' disabled={committing} onClick={close}>
          Закрыть
        </Button>
        {review ? (
          <>
            {issues && issues.count > 0 && (
              <Typography variant='body2' color='error.main' role='status'>
                Исправьте ошибки перед сохранением
              </Typography>
            )}
            <Button
              variant='outline'
              disabled={committing}
              onClick={() => (modified ? setConfirmation('settings') : back())}
            >
              К настройкам
            </Button>
            <Button
              disabled={!stage || Boolean(issues?.count) || committing}
              onClick={() =>
                !stage?.rows.length &&
                existingRows.length > 0 &&
                workbook?.import_mode === 'replace'
                  ? setConfirmation('empty')
                  : void commit()
              }
            >
              Сохранить {stage?.rows.length ?? 0}{' '}
              {rowWord(stage?.rows.length ?? 0)}
            </Button>
          </>
        ) : (
          <>
            {settings.file && !previewing && (
              <Button
                variant='outline'
                onClick={() => void requestPreview(settings)}
              >
                Обновить предпросмотр
              </Button>
            )}
            <Button
              disabled={!stage || previewing}
              onClick={() => setReview(true)}
            >
              Проверить строки
            </Button>
          </>
        )}
      </DialogFooter>
      {confirmation && (
        <Dialog
          open
          aria-labelledby={id + '-confirm'}
          onClose={() => setConfirmation(null)}
        >
          <DialogHeader>
            <DialogTitle id={id + '-confirm'}>
              {confirmation === 'empty'
                ? 'Очистить таблицу?'
                : 'Отменить исправления?'}
            </DialogTitle>
          </DialogHeader>
          <DialogContent>
            <Typography variant='body2'>
              {confirmation === 'empty'
                ? 'Будут удалены все строки текущей версии. В файле нет данных для замены.'
                : 'Исправления в предпросмотре будут потеряны. Данные в форме останутся без изменений.'}
            </Typography>
          </DialogContent>
          <DialogFooter>
            <Button variant='ghost' onClick={() => setConfirmation(null)}>
              Назад
            </Button>
            <Button
              variant='destructive'
              onClick={() => {
                setConfirmation(null);
                if (confirmation === 'empty') void commit();
                else if (confirmation === 'discard') onClose();
                else {
                  if (workbook) setStage(stageExcelRows(workbook));
                  setModified(false);
                  setOnlyErrors(false);
                  back();
                }
              }}
            >
              {confirmation === 'empty'
                ? 'Очистить таблицу'
                : 'Отменить исправления'}
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </Dialog>
  );
}
