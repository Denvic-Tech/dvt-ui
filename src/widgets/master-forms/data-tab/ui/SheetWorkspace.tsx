import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Divider, Stack, Typography } from '@mui/material';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FilterX,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  Redo2,
  Search,
  Sigma,
  Undo2,
  X,
} from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';

import {
  type DirtyRowsState,
  insertDraftRows,
  type MasterFormSchemaSnapshot,
  reorderRow,
  replaceDirtyRows,
} from '@/entities/master-form';

import {
  Button,
  IconButton,
  Input,
  Popover,
  Tooltip,
} from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import type { IssuesByRow } from '../model/issues';
import {
  bounds,
  columnLetter,
  type SheetHandle,
  type SheetSelection,
} from '../model/sheet';
import {
  columnTotals,
  matchingCells,
  projectRows,
  replaceMatches,
  type Sort,
  writeCells,
} from '../model/sheetData';

import { RowErrorFilter, RowsTable } from './RowsTable';

interface Props {
  dirty: DirtyRowsState;
  schema: MasterFormSchemaSnapshot;
  issues: IssuesByRow;
  editable: boolean;
  busy: boolean;
  onChange: (state: DirtyRowsState) => void;
  onEditing: (editing: boolean) => void;
  undo: (() => void) | null;
  redo: (() => void) | null;
  onSave: () => void;
  selector: ReactNode;
  fileActions: ReactNode;
  saveActions: ReactNode;
  alerts: ReactNode;
  status: string;
}

const origin = { row: 0, col: 0 };
const first = { anchor: origin, focus: origin };
const toolbar = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 0.5,
  px: 1,
  py: 0.6,
};
function Tool({
  title,
  action,
  children,
  pressed,
}: {
  title: string;
  action: (() => void) | null;
  children: NonNullable<ReactNode>;
  pressed?: boolean;
}) {
  return (
    <Tooltip title={title}>
      <span>
        <IconButton
          aria-label={title}
          aria-pressed={pressed}
          variant={pressed ? 'secondary' : 'ghost'}
          disabled={!action}
          onClick={() => action?.()}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

export function SheetWorkspace({
  dirty,
  schema,
  issues,
  editable,
  busy,
  onChange,
  onEditing,
  undo,
  redo,
  onSave,
  selector,
  fileActions,
  saveActions,
  alerts,
  status,
}: Props) {
  const sheet = useRef<SheetHandle>(null);
  const [saveAfterEdit, setSaveAfterEdit] = useState(false);
  useEffect(() => {
    if (saveAfterEdit) {
      setSaveAfterEdit(false);
      onSave();
    }
  }, [saveAfterEdit, onSave]);
  const [selection, setSelection] = useState<SheetSelection>(first);
  const [filters, setFilters] = useState(new Map<string, string>());
  const [sort, setSort] = useState<Sort>(null);
  const [menu, setMenu] = useState<{
    id: string;
    anchor: HTMLElement;
    text: string;
  } | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [pinned, setPinned] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [summary, setSummary] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const fields = schema.fields;
  const defaults = useMemo(
    () =>
      Object.fromEntries(
        fields
          .filter(f => f.has_default)
          .map(f => [f.field_id, f.default_value])
      ),
    [fields]
  );
  const view = useMemo(
    () =>
      projectRows(
        dirty.rows,
        fields,
        sort,
        filters,
        onlyErrors ? issues : null
      ),
    [dirty.rows, fields, sort, filters, onlyErrors, issues]
  );
  const filtered = useMemo(() => new Set(filters.keys()), [filters]);
  const totals = useMemo(
    () => (summary ? columnTotals(view.rows, fields) : null),
    [summary, view.rows, fields]
  );
  const matches = useMemo(
    () => matchingCells(view.rows, fields, searching ? query : ''),
    [view.rows, fields, query, searching]
  );
  const active = selection.focus;
  const selected = view.rows[active.row];
  const activeField = fields[active.col];
  const current = matches.findIndex(
    m => m.row === active.row && m.col === active.col
  );
  const matchIndex = current < 0 ? 0 : current;
  const viewChanged = Boolean(sort || filters.size || onlyErrors);
  const resetView = () => {
    setFilters(new Map());
    setOnlyErrors(false);
    setSort(null);
    setSelection(first);
  };
  const jump = (row: number, col = 0) => sheet.current?.select({ row, col });
  const nextMatch = (direction: number) => {
    const match =
      matches[
        (current < 0
          ? direction > 0
            ? 0
            : matches.length - 1
          : current + direction + matches.length) % matches.length
      ];
    if (match) sheet.current?.select(match);
  };
  const replace = (all: boolean) => {
    if (!editable || busy || !matches.length) return;
    const match = matches[matchIndex];
    onChange(
      replaceMatches(
        dirty,
        fields,
        view.numbers,
        all ? matches : [match],
        query,
        replacement
      )
    );
    sheet.current?.select(match);
  };
  const insert = (at: number, count: number) => {
    const index =
      at < view.rows.length ? view.numbers[at] - 1 : dirty.rows.length;
    if (viewChanged) resetView();
    onChange(insertDraftRows(dirty, index, count, defaults));
    window.requestAnimationFrame(() => jump(index));
  };
  const remove = (at: number, count: number) => {
    const deleted = new Set(view.rows.slice(at, at + count).map(r => r.row_id));
    onChange(
      replaceDirtyRows(
        dirty,
        dirty.rows.filter(r => !deleted.has(r.row_id))
      )
    );
  };
  const openSearch = () => {
    setSearching(true);
    search.current?.select();
  };
  const keyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      if (searching) {
        setSearching(false);
        sheet.current?.focus();
      } else setExpanded(false);
      return;
    }
    if (!event.ctrlKey && !event.metaKey) return;
    if (key === 'f' || event.code === 'KeyF') {
      event.preventDefault();
      openSearch();
      return;
    }
    if (key === 's' || event.code === 'KeyS') {
      event.preventDefault();
      if (editable && !busy) {
        if (sheet.current?.commit()) setSaveAfterEdit(true);
        else onSave();
      }
      return;
    }
    if (event.target instanceof HTMLInputElement || !editable || busy) return;
    if (['y', 'z'].includes(key) || ['KeyY', 'KeyZ'].includes(event.code)) {
      event.preventDefault();
      if (key === 'y' || event.code === 'KeyY' || event.shiftKey) redo?.();
      else undo?.();
    }
  };
  useEffect(() => {
    if (!issues.size) setOnlyErrors(false);
  }, [issues]);
  const errorRows = useMemo(
    () =>
      issues.size
        ? view.rows.flatMap((row, i) => (issues.has(row.row_id) ? [i] : []))
        : [],
    [issues, view.rows]
  );
  const nextError = () => {
    if (!errorRows.length) {
      resetView();
      setOnlyErrors(true);
      window.requestAnimationFrame(() => jump(0));
      return;
    }
    const row = errorRows.find(index => index > active.row) ?? errorRows[0];
    const id = issues.get(view.rows[row].row_id)?.[0]?.field_id;
    jump(
      row,
      Math.max(
        0,
        fields.findIndex(f => f.field_id === id)
      )
    );
  };
  const area = bounds(selection);
  const address = (row: number, col: number) =>
    columnLetter(col) +
    (view.numbers[row] ?? dirty.rows.length + row - view.rows.length + 1);
  const info =
    selected &&
    issues
      .get(selected.row_id)
      ?.find(i => !i.field_id || i.field_id === activeField?.field_id);
  const activeMenuIndex = fields.findIndex(f => f.field_id === menu?.id);
  return (
    <Stack
      sx={{
        minHeight: 320,
        minWidth: 0,
        flex: 1,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: '12px',
        overflow: 'hidden',
        ...(expanded
          ? { position: 'fixed', inset: 0, zIndex: 1250, borderRadius: 0 }
          : {}),
      }}
      onKeyDown={keyDown}
    >
      <Box sx={toolbar}>
        <Box sx={{ width: 215, maxWidth: '24vw' }}>{selector}</Box>
        <Divider orientation='vertical' flexItem sx={{ mx: 0.5 }} />
        {editable && (
          <>
            <Tool title='Отменить (Ctrl+Z)' action={busy ? null : undo}>
              <Undo2 size={16} />
            </Tool>
            <Tool title='Повторить (Ctrl+Y)' action={busy ? null : redo}>
              <Redo2 size={16} />
            </Tool>
            <Tool
              title='Добавить строку'
              action={busy ? null : () => insert(view.rows.length, 1)}
            >
              <Plus size={17} />
            </Tool>
          </>
        )}
        <Tool
          title='Найти и заменить (Ctrl+F)'
          action={() => {
            if (searching) setSearching(false);
            else openSearch();
          }}
          pressed={searching}
        >
          <Search size={16} />
        </Tool>
        <Tool
          title='Итоги по видимым строкам'
          action={() => setSummary(!summary)}
          pressed={summary}
        >
          <Sigma size={17} />
        </Tool>
        {viewChanged && (
          <Tool title='Сбросить сортировку и фильтры' action={resetView}>
            <FilterX size={16} />
          </Tool>
        )}
        {fileActions}
        <Tool
          title={expanded ? 'Выйти из полноэкранного режима' : 'На весь экран'}
          action={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </Tool>
        <Box
          sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 0.75 }}
        >
          {saveActions}
        </Box>
      </Box>
      {alerts}
      {searching && (
        <Box sx={{ ...toolbar, borderTop: 1, borderColor: 'divider' }}>
          <Box sx={{ width: 195 }}>
            <Input
              ref={search}
              autoFocus
              placeholder='Найти'
              inputProps={{ 'aria-label': 'Найти' }}
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  nextMatch(e.shiftKey ? -1 : 1);
                  search.current?.focus();
                }
              }}
            />
          </Box>
          <Typography
            variant='caption'
            aria-live='polite'
            color='text.secondary'
          >
            {query
              ? matches.length
                ? `${current + 1} из ${matches.length}`
                : 'Нет совпадений'
              : 'По видимым строкам'}
          </Typography>
          <Tool
            title='Предыдущее совпадение'
            action={matches.length ? () => nextMatch(-1) : null}
          >
            <ChevronUp size={15} />
          </Tool>
          <Tool
            title='Следующее совпадение'
            action={matches.length ? () => nextMatch(1) : null}
          >
            <ChevronDown size={15} />
          </Tool>
          {editable && (
            <>
              <Box sx={{ width: 195 }}>
                <Input
                  placeholder='Заменить на'
                  inputProps={{ 'aria-label': 'Заменить на' }}
                  value={replacement}
                  onChange={e => setReplacement(e.target.value)}
                />
              </Box>
              <Button
                variant='outline'
                size='sm'
                disabled={busy || !matches.length}
                onClick={() => replace(false)}
              >
                Заменить
              </Button>
              <Button
                variant='ghost'
                size='sm'
                disabled={busy || !matches.length}
                onClick={() => replace(true)}
              >
                Заменить все
              </Button>
            </>
          )}
          <Tool
            title='Закрыть поиск'
            action={() => {
              setSearching(false);
              sheet.current?.focus();
            }}
          >
            <X size={15} />
          </Tool>
        </Box>
      )}
      <Box
        sx={{
          ...toolbar,
          borderTop: 1,
          borderColor: 'divider',
          fontSize: 12,
          flexWrap: 'nowrap',
          minHeight: 32,
        }}
      >
        <Typography
          component='span'
          variant='caption'
          sx={{ minWidth: 58, textAlign: 'center', fontWeight: 600 }}
        >
          {address(area.top, area.left)}
          {(area.top !== area.bottom || area.left !== area.right) &&
            '–' + address(area.bottom, area.right)}
        </Typography>
        <Divider orientation='vertical' flexItem sx={{ mx: 1 }} />
        <Typography
          variant='caption'
          noWrap
          color={info ? 'error.main' : 'text.secondary'}
          sx={{ flex: 1 }}
          title={info?.message}
        >
          {info?.message ??
            (activeField && selected
              ? cellText(selected.values_by_field_id[activeField.field_id])
              : editable
                ? 'Введите значение или вставьте ячейки из Excel'
                : '')}
        </Typography>
        {!!issues.size && (
          <>
            <RowErrorFilter
              count={issues.size}
              enabled={onlyErrors}
              onToggle={() => {
                setOnlyErrors(!onlyErrors);
                setSelection(first);
              }}
            />
            <Button size='xs' variant='ghost' onClick={nextError}>
              К ошибке
            </Button>
          </>
        )}
      </Box>
      <RowsTable
        schema={schema}
        rows={view.rows}
        rowNumbers={view.numbers}
        sourceRowCount={dirty.rows.length}
        issues={issues}
        disabled={busy}
        sheetRef={sheet}
        selection={selection}
        onSelection={setSelection}
        onEditing={onEditing}
        sort={sort}
        filtered={filtered}
        pinned={pinned}
        onPin={setPinned}
        {...(totals ? { totals } : {})}
        onColumnMenu={(id, anchor) =>
          setMenu({ id, anchor, text: filters.get(id) ?? '' })
        }
        {...(editable
          ? {
              onWrite: (point, cells) => {
                const next = writeCells(
                  dirty,
                  schema,
                  view.numbers,
                  point,
                  cells,
                  defaults
                );
                if (next.rows.length > dirty.rows.length && viewChanged)
                  resetView();
                onChange(next);
              },
              onInsert: insert,
              onDelete: remove,
              ...(!viewChanged
                ? {
                    onMove: (from: number, to: number) =>
                      onChange(reorderRow(dirty, dirty.rows[from].row_id, to)),
                  }
                : {}),
            }
          : {})}
      />
      <Box
        sx={{
          ...toolbar,
          borderTop: 1,
          borderColor: 'divider',
          justifyContent: 'space-between',
        }}
      >
        <Typography variant='caption' color='text.secondary'>
          Строки · {view.rows.length}
          {view.rows.length !== dirty.rows.length && ' из ' + dirty.rows.length}
          {'  ·  '}Столбцы · {fields.length}
        </Typography>
        <Typography variant='caption' color='text.secondary'>
          {sort || filters.size
            ? 'Сортировка и фильтры видны только вам'
            : summary
              ? 'Сумма чисел и количество заполненных ячеек'
              : 'Двойной щелчок или F2 для ввода'}
        </Typography>
        <Typography
          variant='caption'
          role='status'
          color={dirty.hasChanges ? 'primary.main' : 'text.secondary'}
        >
          {status}
        </Typography>
      </Box>
      {menu && (
        <Popover
          open
          anchorEl={menu.anchor}
          onClose={() => setMenu(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          contentSx={{ width: 265, p: 1 }}
        >
          <Stack gap={0.5}>
            <Typography
              variant='subtitle2'
              sx={{ px: 1, py: 0.5, overflowWrap: 'anywhere' }}
            >
              {fields[activeMenuIndex]?.name}
            </Typography>
            {(['asc', 'desc'] as const).map(direction => (
              <Button
                key={direction}
                variant='ghost'
                size='sm'
                sx={{ justifyContent: 'flex-start' }}
                startIcon={
                  direction === 'asc' ? (
                    <ArrowUp size={16} />
                  ) : (
                    <ArrowDown size={16} />
                  )
                }
                onClick={() => {
                  setSort({ fieldId: menu.id, direction });
                  setMenu(null);
                  setSelection(first);
                }}
              >
                {direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
              </Button>
            ))}
            {sort && (
              <Button
                variant='ghost'
                size='sm'
                onClick={() => {
                  setSort(null);
                  setMenu(null);
                }}
              >
                Исходный порядок
              </Button>
            )}
            <Button
              variant='ghost'
              size='sm'
              sx={{ justifyContent: 'flex-start' }}
              startIcon={<Pin size={15} />}
              onClick={() => {
                setPinned(
                  pinned === activeMenuIndex + 1 ? 0 : activeMenuIndex + 1
                );
                setMenu(null);
              }}
            >
              {pinned === activeMenuIndex + 1
                ? 'Снять закрепление'
                : 'Закрепить до этого столбца'}
            </Button>
            <Divider sx={{ my: 0.5 }} />
            <Stack
              component='form'
              gap={1}
              onSubmit={e => {
                e.preventDefault();
                const next = new Map(filters);
                if (menu.text) next.set(menu.id, menu.text);
                else next.delete(menu.id);
                setFilters(next);
                setMenu(null);
                setSelection(first);
              }}
            >
              <Input
                placeholder='Содержит…'
                inputProps={{ 'aria-label': 'Фильтр столбца' }}
                value={menu.text}
                onChange={e => setMenu({ ...menu, text: e.target.value })}
              />
              <Stack direction='row' justifyContent='flex-end' gap={1}>
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => {
                    const next = new Map(filters);
                    next.delete(menu.id);
                    setFilters(next);
                    setMenu(null);
                  }}
                >
                  Сбросить
                </Button>
                <Button size='sm' type='submit'>
                  Применить
                </Button>
              </Stack>
            </Stack>
          </Stack>
        </Popover>
      )}
    </Stack>
  );
}
