import { useEffect, useId, useMemo, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { Download, FileSpreadsheet, Save, Upload } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  buildRowBatchPatch,
  createDirtyRowsState,
  createTableValidator,
  type DirtyRowsState,
  downloadMasterFormExcel,
  privateDraft,
  replaceDirtyRows,
  type RowValidationIssue,
  useDiscardMasterFormDraftMutation,
  usePatchMasterFormRowsMutation,
  usePublishMasterFormDraftMutation,
} from '@/entities/master-form';

import type {
  FormRowsSnapshotResponse,
  MasterFormScratch,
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
  IconButton,
  Tooltip,
} from '@/shared/ui/primitives';

import type { MasterFormDataTabProps } from '../../types';
import {
  bindGridIssues,
  clearPastedIssues,
  indexIssues,
  readApiError,
} from '../model/issues';
import { readSchema } from '../model/schema';

import { ExcelImportModal } from './ExcelImportModal';
import { SheetWorkspace } from './SheetWorkspace';

type VersionSelection = MasterFormDataTabProps['selectedVersionNumber'];
type Confirmation =
  | { type: 'switch'; version: VersionSelection }
  | { type: 'refresh' | 'publishEmpty' | 'discardDraft' };

interface DataGridProps {
  readOnly: boolean;
  showProjects: boolean;
  onDirtyChange: MasterFormDataTabProps['onDirtyChange'];
  snapshot: FormRowsSnapshotResponse;
  draft: MasterFormVersionReadSchema | null;
  onSelectVersionNumber: MasterFormDataTabProps['onSelectVersionNumber'];
  renderSelector: (
    onSelect: MasterFormDataTabProps['onSelectVersionNumber'],
    disabled: boolean
  ) => ReactNode;
  loadLatest: () => Promise<FormRowsSnapshotResponse>;
}

interface EditFrame {
  dirty: DirtyRowsState;
  issues: RowValidationIssue[];
}

function loadSnapshot(snapshot: FormRowsSnapshotResponse) {
  const dirty = createDirtyRowsState(snapshot.rows, snapshot.version.data_rev);
  return {
    snapshot,
    dirty,
    past: [] as EditFrame[],
    future: [] as EditFrame[],
    issues: bindGridIssues(snapshot.issues, dirty.rows),
  };
}

export function DataGrid({
  snapshot,
  readOnly,
  showProjects,
  onDirtyChange,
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
  const [editing, setEditing] = useState(false);
  const [scratch, setScratch] = useState<MasterFormScratch | null>(null);
  const [savedCopy, setSavedCopy] = useState<DirtyRowsState | null>(null);
  const [scratchBusy, setScratchBusy] = useState(false);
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
  const editable = !locked && !paused && !readOnly;
  const busy = scratchBusy || saving || publishing || discarding || refreshing;
  const newerSnapshot =
    snapshot.version.data_rev > editor.snapshot.version.data_rev ||
    snapshot.version.schema_rev > editor.snapshot.version.schema_rev;
  const schema = useMemo(
    () => readSchema(editor.snapshot.version.schema_snapshot),
    [editor.snapshot.version.schema_snapshot]
  );
  const validate = useMemo(
    () => schema && createTableValidator(schema, { applyDefaults: true }),
    [schema]
  );
  const validation = useMemo(
    () =>
      indexIssues(
        dirty.rows,
        editor.issues,
        validate?.(dirty.rows).issues ?? []
      ),
    [dirty.rows, editor.issues, validate]
  );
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

  useEffect(() => {
    onDirtyChange?.(editing || (dirty.hasChanges && dirty !== savedCopy));
  }, [dirty, editing, onDirtyChange, savedCopy]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  useEffect(() => {
    if (!editable) return;
    const controller = new AbortController();
    void privateDraft
      .get(form.id, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setScratch(data ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Не удалось загрузить личный черновик.');
      });
    return () => controller.abort();
  }, [form.id, editable]);

  const apply = (next: DirtyRowsState) => {
    if (next === dirty || !schema || !editable || busy) return;
    setError(null);
    setEditor(current => ({
      ...current,
      dirty: next,
      issues: current.issues.length
        ? clearPastedIssues(
            current.issues,
            schema,
            current.dirty.rows,
            next.rows
          )
        : [],
      past: [
        ...current.past.slice(-49),
        { dirty: current.dirty, issues: current.issues },
      ],
      future: [],
    }));
  };
  const travel = (back: boolean) => {
    setError(null);
    setEditor(current => {
      const from = back ? 'past' : 'future';
      const to = back ? 'future' : 'past';
      const frame = current[from][current[from].length - 1];
      if (!frame) return current;
      return {
        ...current,
        ...frame,
        [from]: current[from].slice(0, -1),
        [to]: [
          ...current[to],
          { dirty: current.dirty, issues: current.issues },
        ],
      };
    });
  };

  useEffect(() => {
    if (
      newerSnapshot &&
      !editing &&
      !dirty.hasChanges &&
      !busy &&
      conflictingIds === null
    ) {
      setEditor(loadSnapshot(snapshot));
    }
  }, [
    busy,
    conflictingIds,
    dirty.hasChanges,
    editing,
    newerSnapshot,
    snapshot,
  ]);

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

  const sameVersion = scratch?.version_id === version.id;
  const resumable =
    sameVersion &&
    scratch.schema_rev === version.schema_rev &&
    scratch.data_rev === version.data_rev;

  const savePrivate = async () => {
    if (!editable || !dirty.hasChanges || busy) return;
    setScratchBusy(true);
    setError(null);
    try {
      const copy: MasterFormScratch = {
        version_id: version.id,
        version_number: version.version_number,
        data_rev: dirty.baseDataRev,
        schema_rev: editor.snapshot.version.schema_rev,
        rows: dirty.rows.map(
          ({ row_id, row_rev, sort_key, values_by_field_id }) => ({
            row_id,
            row_rev,
            sort_key,
            values_by_field_id: Object.fromEntries(
              Object.entries(values_by_field_id).map(
                ([key, value]) =>
                  [
                    key,
                    typeof value === 'string' ||
                    typeof value === 'number' ||
                    typeof value === 'boolean'
                      ? value
                      : null,
                  ] as const
              )
            ),
          })
        ),
      };
      await privateDraft.save(form.id, copy);
      setScratch(copy);
      setSavedCopy(dirty);
    } catch (err) {
      handleError(err, 'Не удалось сохранить личный черновик.');
    } finally {
      setScratchBusy(false);
    }
  };
  const removePrivate = async () => {
    setScratchBusy(true);
    try {
      await privateDraft.discard(form.id);
      setScratch(null);
      setSavedCopy(null);
    } catch {
      setError('Не удалось удалить личный черновик.');
    } finally {
      setScratchBusy(false);
    }
  };
  const save = async () => {
    if (
      !schema ||
      validation.count > 0 ||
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
      if (sameVersion && savedCopy) await removePrivate();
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
    if (dirty.hasChanges && dirty !== savedCopy)
      setConfirmation({ type: 'switch', version: next });
    else onSelectVersionNumber(next);
  };

  const finishDraft = async (
    operation: 'publish' | 'publishEmpty' | 'discardDraft'
  ) => {
    if (!migrating || !editable || busy) return;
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

  const alerts = (
    <>
      {locked && (
        <Alert>
          Версия v{version.version_number} заблокирована и доступна только для
          просмотра и экспорта.
          {showProjects &&
            ` Пайплайны, закреплённые за v${version.version_number}, читают эти данные.`}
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
                  !editable ||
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
                disabled={busy || !editable}
                onClick={() => setConfirmation({ type: 'publishEmpty' })}
              >
                Начать v{version.version_number} с пустой таблицей
              </Button>
              <Button
                size='sm'
                variant='ghost'
                disabled={busy || !editable}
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
      {editable && scratch && !dirty.hasChanges && (
        <Alert
          variant='warning'
          action={
            <Stack direction='row' gap={1}>
              {resumable && (
                <Button
                  size='xs'
                  disabled={busy}
                  onClick={() => {
                    const restored = replaceDirtyRows(dirty, scratch.rows);
                    apply(restored);
                    setSavedCopy(restored);
                  }}
                >
                  Продолжить
                </Button>
              )}
              <Button
                variant='ghost'
                size='xs'
                disabled={busy}
                onClick={() => void removePrivate()}
              >
                Удалить копию
              </Button>
            </Stack>
          }
        >
          {resumable
            ? showProjects
              ? 'У вас есть личный черновик. Пайплайны его не видят.'
              : 'У вас есть личный черновик.'
            : sameVersion
              ? 'Данные изменились. Автоматическое восстановление черновика недоступно.'
              : 'Личный черновик относится к версии v' +
                scratch.version_number +
                '.'}
        </Alert>
      )}
    </>
  );
  const blocked = busy || conflictingIds !== null || newerSnapshot;
  const status = !editable
    ? 'Только просмотр'
    : editing
      ? 'Ввод значения'
      : savedCopy === dirty
        ? 'Личный черновик сохранён'
        : dirty.hasChanges
          ? 'Изменено строк · ' + dirty.dirtyCount
          : migrating
            ? 'Черновик версии'
            : 'Изменения сохранены';
  return (
    <>
      {!schema ? (
        <>
          {renderSelector(changeVersion, busy)}
          {alerts}
          <Alert variant='destructive'>
            Схема содержит поля, которые таблица не поддерживает.
          </Alert>
        </>
      ) : (
        <SheetWorkspace
          dirty={dirty}
          schema={schema}
          issues={tableIssues}
          editable={editable}
          busy={busy}
          onChange={apply}
          onEditing={setEditing}
          undo={editor.past.length ? () => travel(true) : null}
          redo={editor.future.length ? () => travel(false) : null}
          onSave={() => {
            if (!blocked) void (validation.count ? savePrivate() : save());
          }}
          selector={renderSelector(changeVersion, busy)}
          alerts={alerts}
          status={status}
          fileActions={
            <>
              {editable && (
                <Tooltip title='Импорт .xlsx'>
                  <span>
                    <IconButton
                      aria-label='Импорт .xlsx'
                      disabled={blocked || dirty.hasChanges || editing}
                      onClick={() => setImporting(true)}
                    >
                      <Upload size={16} />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
              <Tooltip title='Экспорт .xlsx'>
                <span>
                  <IconButton
                    aria-label='Экспорт .xlsx'
                    disabled={exporting || busy}
                    onClick={() => void exportExcel(false)}
                  >
                    <Download size={16} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title='Шаблон .xlsx'>
                <span>
                  <IconButton
                    aria-label='Шаблон .xlsx'
                    disabled={exporting || busy}
                    onClick={() => void exportExcel(true)}
                  >
                    <FileSpreadsheet size={16} />
                  </IconButton>
                </span>
              </Tooltip>
            </>
          }
          saveActions={
            editable && (
              <>
                {dirty.hasChanges && (
                  <Button
                    size='sm'
                    variant='ghost'
                    disabled={busy}
                    onClick={discardEdits}
                  >
                    Отменить правки
                  </Button>
                )}
                {validation.count > 0 && dirty.hasChanges && (
                  <Tooltip
                    title={
                      showProjects
                        ? 'Сохранить только для себя. Пайплайны продолжат читать прежние данные.'
                        : 'Сохранить только для себя. Данные мастер-формы не изменятся.'
                    }
                  >
                    <span>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={blocked || savedCopy === dirty}
                        onClick={() => void savePrivate()}
                      >
                        В личный черновик
                      </Button>
                    </span>
                  </Tooltip>
                )}
                <Button
                  size='sm'
                  startIcon={<Save size={15} />}
                  disabled={
                    blocked ||
                    (!dirty.hasChanges && !editing) ||
                    (!editing && validation.count > 0)
                  }
                  onClick={() => void save()}
                  aria-label={
                    dirty.hasChanges
                      ? 'Сохранить изменения (' + dirty.dirtyCount + ')'
                      : 'Сохранить изменения'
                  }
                >
                  Сохранить
                  {dirty.hasChanges ? ' (' + dirty.dirtyCount + ')' : ''}
                </Button>
              </>
            )
          }
        />
      )}
      {importing && editable && schema && (
        <ExcelImportModal
          formId={form.id}
          versionNumber={version.version_number}
          schema={schema}
          existingRows={dirty.baseRows}
          onClose={() => setImporting(false)}
          onCommitted={result => {
            adoptSnapshot(result);
            setImporting(false);
          }}
        />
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
