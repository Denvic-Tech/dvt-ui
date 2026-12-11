import { useEffect, useId, useMemo, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { Download, FileSpreadsheet, Plus, Upload } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  applyTsvPasteToRows,
  buildRowBatchPatch,
  createDirtyRowsState,
  deleteRow,
  downloadMasterFormExcel,
  editRowCell,
  insertDraftRow,
  reorderRow,
  replaceDirtyRows,
  useDiscardMasterFormDraftMutation,
  usePatchMasterFormRowsMutation,
  usePublishMasterFormDraftMutation,
  validateTableRows,
} from '@/entities/master-form';

import type {
  FormRowsSnapshotResponse,
  MasterFormVersionReadSchema,
} from '@/shared/gatewayClient';
import {
  Alert,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/primitives';

import type { MasterFormDataTabProps } from '../../types';
import {
  bindGridIssues,
  clearEditedIssues,
  clearPastedIssues,
  indexIssues,
  readApiError,
} from '../model/issues';
import { readSchema } from '../model/schema';

import { ExcelImportModal } from './ExcelImportModal';
import { RowErrorFilter, RowsTable } from './RowsTable';

type VersionSelection = MasterFormDataTabProps['selectedVersionNumber'];
type Confirmation =
  | { type: 'switch'; version: VersionSelection }
  | { type: 'refresh' | 'publishEmpty' | 'discardDraft' };

interface DataGridProps {
  snapshot: FormRowsSnapshotResponse;
  draft: MasterFormVersionReadSchema | null;
  onSelectVersionNumber: MasterFormDataTabProps['onSelectVersionNumber'];
  renderSelector: (
    onSelect: MasterFormDataTabProps['onSelectVersionNumber'],
    disabled: boolean
  ) => ReactNode;
  loadLatest: () => Promise<FormRowsSnapshotResponse>;
}

function loadSnapshot(snapshot: FormRowsSnapshotResponse) {
  const dirty = createDirtyRowsState(snapshot.rows, snapshot.version.data_rev);
  return {
    snapshot,
    dirty,
    issues: bindGridIssues(snapshot.issues, dirty.rows),
  };
}

export function DataGrid({
  snapshot,
  draft,
  onSelectVersionNumber,
  renderSelector,
  loadLatest,
}: DataGridProps) {
  const confirmationTitle = useId();
  const [editor, setEditor] = useState(() => loadSnapshot(snapshot));
  const [importing, setImporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictingIds, setConflictingIds] = useState<string[] | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [patchRows, { isLoading: saving }] = usePatchMasterFormRowsMutation();
  const [publishDraft, { isLoading: publishing }] =
    usePublishMasterFormDraftMutation();
  const [discardDraft, { isLoading: discarding }] =
    useDiscardMasterFormDraftMutation();

  const { form, version } = snapshot;
  const { dirty } = editor;
  const migrating = version.status === 'MIGRATING';
  const locked = version.status === 'LOCKED';
  const paused = version.status === 'ACTIVE' && Boolean(draft);
  const editable = !locked && !paused;
  const busy = saving || publishing || discarding || refreshing;
  const newerSnapshot =
    snapshot.version.data_rev > editor.snapshot.version.data_rev ||
    snapshot.version.schema_rev > editor.snapshot.version.schema_rev;
  const schema = useMemo(
    () => readSchema(editor.snapshot.version.schema_snapshot),
    [editor.snapshot.version.schema_snapshot]
  );
  const validation = useMemo(() => {
    const live = schema
      ? validateTableRows(schema, dirty.rows, { applyDefaults: true }).issues
      : [];
    return indexIssues(dirty.rows, editor.issues, live);
  }, [dirty.rows, editor.issues, schema]);
  const tableIssues = useMemo(() => {
    if (!conflictingIds?.length) return validation.byRow;
    const conflicts = new Set(conflictingIds);
    const byRow = new Map(validation.byRow);
    dirty.rows.forEach((row, rowIndex) => {
      if (!conflicts.has(row.row_id)) return;
      byRow.set(row.row_id, [
        ...(byRow.get(row.row_id) ?? []),
        {
          row_id: row.row_id,
          row_index: rowIndex,
          code: 'MASTER_FORM_CONCURRENCY_CONFLICT',
          message: 'Строка была изменена на сервере.',
        },
      ]);
    });
    return byRow;
  }, [conflictingIds, dirty.rows, validation.byRow]);

  const insertValues = useMemo(
    () =>
      Object.fromEntries(
        (schema?.fields ?? [])
          .filter(field => field.has_default)
          .map(field => [field.field_id, field.default_value])
      ),
    [schema]
  );

  useEffect(() => {
    if (
      newerSnapshot &&
      !dirty.hasChanges &&
      !busy &&
      conflictingIds === null
    ) {
      setEditor(loadSnapshot(snapshot));
    }
  }, [busy, conflictingIds, dirty.hasChanges, newerSnapshot, snapshot]);

  const adoptSnapshot = (next: FormRowsSnapshotResponse) => {
    setEditor(loadSnapshot(next));
    setConflictingIds(null);
    setError(null);
  };

  const handleError = (err: unknown, fallback: string) => {
    const parsed = readApiError(err, fallback);
    if (parsed.conflict) {
      setConflictingIds(parsed.conflictingIds);
      return;
    }
    if (parsed.issues.length) {
      setEditor(current => ({
        ...current,
        issues: [
          ...indexIssues(
            current.dirty.rows,
            bindGridIssues(parsed.issues, current.dirty.rows),
            current.issues
          ).byRow.values(),
        ].flat(),
      }));
    }
    setError(parsed.message);
  };

  const save = async () => {
    if (
      !schema ||
      !editable ||
      !dirty.hasChanges ||
      busy ||
      conflictingIds !== null ||
      newerSnapshot
    )
      return;
    setError(null);
    try {
      const result = await patchRows({
        formId: form.id,
        body: {
          ...buildRowBatchPatch(dirty, schema),
          target_version_number: version.version_number,
        },
      }).unwrap();
      adoptSnapshot(result);
    } catch (err) {
      handleError(err, 'Не удалось сохранить изменения строк.');
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      adoptSnapshot(await loadLatest());
    } catch (err) {
      setError(
        readApiError(err, 'Не удалось обновить данные с сервера.').message
      );
    } finally {
      setRefreshing(false);
    }
  };

  const changeVersion = (next: VersionSelection) => {
    const number =
      next === 'migrating'
        ? draft?.version_number
        : (next ?? form.active_version_number);
    if (number === version.version_number) return;
    if (dirty.hasChanges) setConfirmation({ type: 'switch', version: next });
    else onSelectVersionNumber(next);
  };

  const finishDraft = async (
    operation: 'publish' | 'publishEmpty' | 'discardDraft'
  ) => {
    if (!migrating || busy) return;
    setError(null);
    try {
      if (operation === 'discardDraft') {
        await discardDraft(form.id).unwrap();
      } else {
        await publishDraft({
          formId: form.id,
          ...(operation === 'publishEmpty'
            ? { body: { start_empty: true } }
            : {}),
        }).unwrap();
      }
      onSelectVersionNumber(null);
    } catch (err) {
      handleError(err, 'Не удалось завершить миграцию.');
    }
  };

  const exportExcel = async (templateOnly: boolean) => {
    if (exporting || busy) return;
    setExporting(true);
    setError(null);
    try {
      const { blob, fileName } = await downloadMasterFormExcel({
        formId: form.id,
        versionNumber: version.version_number,
        templateOnly,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      setError(readApiError(err, 'Не удалось скачать файл Excel.').message);
    } finally {
      setExporting(false);
    }
  };

  const insert = (index?: number) => {
    setOnlyErrors(false);
    setEditor(current => ({
      ...current,
      dirty: insertDraftRow(current.dirty, index, insertValues),
    }));
  };

  const discardEdits = () => {
    const hadConflict = conflictingIds !== null;
    if (newerSnapshot) adoptSnapshot(snapshot);
    else {
      setEditor(loadSnapshot(editor.snapshot));
      setConflictingIds(null);
      setError(null);
    }
    if (hadConflict) void refresh();
  };

  const confirmations = {
    switch: {
      title: 'Перейти к другой версии?',
      description: 'Несохранённые правки текущей версии будут потеряны.',
      button: 'Перейти',
    },
    refresh: {
      title: 'Обновить данные с сервера?',
      description: 'Несохранённые правки будут заменены данными с сервера.',
      button: 'Обновить данные с сервера',
    },
    publishEmpty: {
      title: `Начать v${version.version_number} с пустой таблицей?`,
      description:
        'Все строки черновика будут удалены. Версия будет опубликована с пустой таблицей.',
      button: 'Опубликовать с пустой таблицей',
    },
    discardDraft: {
      title: 'Отменить черновик?',
      description: 'Черновик миграции и его правки будут удалены.',
      button: 'Отменить черновик',
    },
  };
  const confirm = confirmation && confirmations[confirmation.type];

  const confirmAction = () => {
    setConfirmation(null);
    if (!confirmation) return;
    if (confirmation.type === 'switch')
      onSelectVersionNumber(confirmation.version);
    else if (confirmation.type === 'refresh') void refresh();
    else void finishDraft(confirmation.type);
  };

  const refreshButton = (
    <Button
      variant='outline'
      size='sm'
      disabled={busy}
      onClick={() => {
        if (dirty.hasChanges) setConfirmation({ type: 'refresh' });
        else void refresh();
      }}
    >
      Обновить данные с сервера
    </Button>
  );

  return (
    <>
      {renderSelector(changeVersion, busy)}
      {locked && (
        <Alert>
          Версия v{version.version_number} заблокирована и доступна только для
          просмотра и экспорта. Пайплайны, закреплённые за v
          {version.version_number}, читают эти данные.
        </Alert>
      )}
      {paused && draft && (
        <Alert variant='warning'>
          <Stack gap={1} alignItems='flex-start'>
            <span>
              Редактирование строк активной версии приостановлено, пока открыт
              черновик миграции v{draft.version_number}. Перейдите к черновику,
              чтобы исправить конфликты или отменить его.
            </span>
            <Button
              variant='outline'
              size='sm'
              disabled={busy}
              onClick={() => changeVersion('migrating')}
            >
              Перейти к черновику v{draft.version_number}
            </Button>
          </Stack>
        </Alert>
      )}
      {migrating && (
        <Alert variant='warning'>
          <AlertTitle>Черновик миграции v{version.version_number}</AlertTitle>
          <Stack gap={1}>
            <Typography variant='body2' aria-live='polite'>
              Осталось ошибок валидации: {validation.count}
            </Typography>
            <Stack direction='row' gap={1} flexWrap='wrap'>
              <Button
                size='sm'
                disabled={
                  !schema ||
                  busy ||
                  dirty.hasChanges ||
                  validation.count > 0 ||
                  conflictingIds !== null ||
                  newerSnapshot
                }
                onClick={() => void finishDraft('publish')}
              >
                Опубликовать v{version.version_number}
              </Button>
              <Button
                size='sm'
                variant='outline'
                disabled={busy}
                onClick={() => setConfirmation({ type: 'publishEmpty' })}
              >
                Начать v{version.version_number} с пустой таблицей
              </Button>
              <Button
                size='sm'
                variant='ghost'
                disabled={busy}
                onClick={() => setConfirmation({ type: 'discardDraft' })}
              >
                Отменить черновик
              </Button>
            </Stack>
          </Stack>
        </Alert>
      )}
      {conflictingIds !== null && (
        <Alert variant='warning'>
          <AlertTitle>Конфликт сохранения</AlertTitle>
          <Stack gap={1} alignItems='flex-start'>
            <span>
              Данные на сервере изменились. Ваши правки остались в таблице.
            </span>
            {conflictingIds.length > 0 && (
              <Typography variant='body2' sx={{ overflowWrap: 'anywhere' }}>
                Конфликтующие строки:{' '}
                {conflictingIds
                  .map(id => {
                    const index = dirty.rows.findIndex(
                      row => row.row_id === id
                    );
                    return index === -1 ? id : `№${index + 1} (${id})`;
                  })
                  .join(', ')}
              </Typography>
            )}
            {refreshButton}
          </Stack>
        </Alert>
      )}
      {conflictingIds === null && newerSnapshot && dirty.hasChanges && (
        <Alert variant='warning'>
          <Stack gap={1} alignItems='flex-start'>
            <span>
              На сервере доступна новая версия данных. Обновите таблицу перед
              сохранением.
            </span>
            {refreshButton}
          </Stack>
        </Alert>
      )}
      {error && <Alert variant='destructive'>{error}</Alert>}
      {!schema ? (
        <Alert variant='destructive'>
          Схема содержит поля, которые таблица не поддерживает.
        </Alert>
      ) : (
        <>
          <Stack direction='row' gap={1} flexWrap='wrap' alignItems='center'>
            {editable && (
              <Button
                size='sm'
                variant='outline'
                startIcon={<Plus size={16} />}
                disabled={busy}
                onClick={() => insert()}
              >
                Добавить строку
              </Button>
            )}
            <RowErrorFilter
              count={tableIssues.size}
              enabled={onlyErrors}
              onToggle={() => setOnlyErrors(value => !value)}
            />
            <Stack
              direction='row'
              gap={1}
              flexWrap='wrap'
              sx={{ ml: { sm: 'auto' } }}
            >
              {editable && (
                <Button
                  size='sm'
                  variant='outline'
                  startIcon={<Upload size={16} />}
                  disabled={
                    busy ||
                    dirty.hasChanges ||
                    conflictingIds !== null ||
                    newerSnapshot
                  }
                  onClick={() => setImporting(true)}
                >
                  Импорт .xlsx
                </Button>
              )}
              <Button
                size='sm'
                variant='outline'
                startIcon={<Download size={16} />}
                disabled={exporting || busy}
                onClick={() => void exportExcel(false)}
              >
                Экспорт .xlsx
              </Button>
              <Button
                size='sm'
                variant='outline'
                startIcon={<FileSpreadsheet size={16} />}
                disabled={exporting || busy}
                onClick={() => void exportExcel(true)}
              >
                Шаблон .xlsx
              </Button>
            </Stack>
          </Stack>
          {editable && dirty.rows.length > 0 && (
            <Typography color='text.secondary' variant='caption'>
              Можно вставить диапазон ячеек из Excel через Ctrl+V
            </Typography>
          )}
          <RowsTable
            schema={schema}
            rows={dirty.rows}
            issues={tableIssues}
            onlyErrors={onlyErrors}
            disabled={busy}
            {...(editable
              ? {
                  onEdit: (rowId, fieldId, value) =>
                    setEditor(current => ({
                      ...current,
                      dirty: editRowCell(current.dirty, rowId, fieldId, value),
                      issues: clearEditedIssues(
                        current.issues,
                        schema,
                        rowId,
                        fieldId
                      ),
                    })),
                  actions: {
                    insert,
                    move: (rowId, index) =>
                      setEditor(current => ({
                        ...current,
                        dirty: reorderRow(current.dirty, rowId, index),
                      })),
                    remove: rowId =>
                      setEditor(current => ({
                        ...current,
                        dirty: deleteRow(current.dirty, rowId),
                        issues: current.issues.filter(
                          issue =>
                            issue.row_id !== rowId &&
                            issue.code !== 'DUPLICATE_UNIQUE_KEY'
                        ),
                      })),
                  },
                  onPasteRange: (cells, rowIndex, fieldId) => {
                    setOnlyErrors(false);
                    setEditor(current => {
                      const pasted = applyTsvPasteToRows({
                        cells,
                        fields: schema.fields,
                        rows: current.dirty.rows,
                        startRowIndex: rowIndex,
                        startFieldId: fieldId ?? null,
                      });
                      const rows =
                        pasted.length > current.dirty.rows.length &&
                        Object.keys(insertValues).length > 0
                          ? pasted.map((row, index) =>
                              index < current.dirty.rows.length
                                ? row
                                : {
                                    ...row,
                                    values_by_field_id: {
                                      ...insertValues,
                                      ...row.values_by_field_id,
                                    },
                                  }
                            )
                          : pasted;
                      return {
                        ...current,
                        dirty: replaceDirtyRows(current.dirty, rows),
                        issues: clearPastedIssues(
                          current.issues,
                          schema,
                          current.dirty.rows,
                          rows
                        ),
                      };
                    });
                  },
                }
              : {})}
          />
          {importing && editable && (
            <ExcelImportModal
              formId={form.id}
              versionNumber={version.version_number}
              schema={schema}
              existingRows={editor.dirty.baseRows}
              onClose={() => setImporting(false)}
              onCommitted={result => {
                adoptSnapshot(result);
                setOnlyErrors(false);
                setImporting(false);
              }}
            />
          )}
        </>
      )}
      {dirty.hasChanges && (
        <Stack
          direction='row'
          gap={1}
          justifyContent='flex-end'
          flexWrap='wrap'
        >
          <Button variant='ghost' disabled={busy} onClick={discardEdits}>
            Отменить правки
          </Button>
          <Button
            disabled={
              !editable ||
              busy ||
              conflictingIds !== null ||
              newerSnapshot ||
              (!migrating && validation.count > 0)
            }
            onClick={() => void save()}
          >
            Сохранить изменения ({dirty.dirtyCount})
          </Button>
        </Stack>
      )}
      {confirm && (
        <Dialog
          open
          aria-labelledby={confirmationTitle}
          onClose={() => setConfirmation(null)}
        >
          <DialogHeader>
            <DialogTitle id={confirmationTitle}>{confirm.title}</DialogTitle>
          </DialogHeader>
          <DialogContent>
            <DialogDescription>{confirm.description}</DialogDescription>
          </DialogContent>
          <DialogFooter>
            <Button variant='ghost' onClick={() => setConfirmation(null)}>
              Назад
            </Button>
            <Button variant='destructive' onClick={confirmAction}>
              {confirm.button}
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}
