import { useEffect, useId, useRef, useState } from 'react';
import { Box } from '@mui/material';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Filter,
  KeyRound,
  Pin,
} from 'lucide-react';
import type { MouseEvent } from 'react';

import type { MasterFormFieldKind } from '@/entities/master-form';

import { Alert, IconButton } from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import {
  type Bounds,
  columnLetter,
  contains,
  fillTarget,
  type SheetCell,
  type SheetProps,
} from '../model/sheet';

import { SheetEditor } from './SheetEditor';
import { SheetMenu } from './SheetMenu';
import { sheetStyles } from './sheetStyles';
import { useSheetActions } from './useSheetActions';
import { HEADER_HEIGHT, ROW_HEIGHT } from './useSheetViewport';

const typeLabels: Record<MasterFormFieldKind, string> = {
  STRING: 'Текст',
  INT: 'Целое число',
  DECIMAL: 'Дробное число',
  BOOLEAN: 'Да / нет',
  CHOICE: 'Выбор из списка',
  DATE: 'Дата',
  DATETIME: 'Дата и время',
};

type Drag =
  | { kind: 'cells' | 'rows' | 'columns'; start: SheetCell }
  | { kind: 'fill'; source: Bounds; target: Bounds | null };

function same(a: SheetCell, b: SheetCell) {
  return a.row === b.row && a.col === b.col;
}

export function SheetGrid(props: SheetProps) {
  const {
    schema: { fields, unique_key_field_ids },
    rows,
    issues,
    disabled,
    sort,
    filtered,
    onColumnMenu,
    rowNumbers,
    sourceRowCount = rows.length,
    totals,
  } = props;
  const id = useId();
  const actions = useSheetActions(props);
  const {
    viewport,
    read,
    active,
    anchor,
    area,
    select,
    selectRow,
    selectColumn,
    selectAll,
    editable,
    edit,
    editing,
    finish,
    rowCount,
    onClipboard,
  } = actions;
  const { visibleColumns, rowIndices, total, spareColumns, spareCount } =
    viewport;
  const spareCells = spareColumns.map(col => (
    <div
      key={col}
      role='gridcell'
      aria-colindex={col + 2}
      aria-disabled='true'
    />
  ));
  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null);
  const [preview, setPreview] = useState<Bounds | null>(null);
  const drag = useRef<Drag | null>(null);
  const release = useRef<() => void>(() => {});
  release.current = () => {
    const state = drag.current;
    drag.current = null;
    if (state?.kind === 'fill') {
      if (state.target) actions.fill(state.target, state.source);
      setPreview(null);
    }
  };
  useEffect(() => {
    const end = () => release.current();
    const cancel = () => {
      drag.current = null;
      setPreview(null);
    };
    window.addEventListener('mouseup', end);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('mouseup', end);
      window.removeEventListener('blur', cancel);
    };
  }, []);

  const startDrag = (
    event: MouseEvent,
    point: SheetCell,
    kind: 'cells' | 'rows' | 'columns'
  ) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    const start = event.shiftKey ? anchor : point;
    drag.current = { kind, start };
    if (kind === 'rows') selectRow(point.row, event.shiftKey);
    if (kind === 'columns') selectColumn(point.col, event.shiftKey);
    if (kind === 'cells') select(start, point, false);
  };
  const enter = (point: SheetCell) => {
    const state = drag.current;
    if (!state) return;
    switch (state.kind) {
      case 'cells':
        select(state.start, point);
        break;
      case 'rows':
        selectRow(point.row, true);
        break;
      case 'columns':
        selectColumn(point.col, true);
        break;
      case 'fill':
        state.target = fillTarget(state.source, point);
        setPreview(state.target);
        viewport.reveal(point);
        break;
    }
  };
  const openMenu = (event: MouseEvent, point: SheetCell, rowHeader = false) => {
    if (disabled) return;
    event.preventDefault();
    if (
      rowHeader &&
      (point.row < area.top ||
        point.row > area.bottom ||
        area.left !== 0 ||
        area.right !== fields.length - 1)
    )
      selectRow(point.row);
    else if (!contains(area, point)) select(point);
    else viewport.ref.current?.focus({ preventScroll: true });
    setMenu({ left: event.clientX, top: event.clientY });
  };
  const cellId = ({ row, col }: SheetCell) => id + '-' + row + '-' + col;
  const lastPinned = visibleColumns.filter(column => column.sticky).length - 1;
  const hasRange = area.bottom !== area.top || area.left !== area.right;
  const noData = !fields.length || !rowCount;
  return (
    <>
      {actions.message && (
        <Alert variant='warning' onClose={() => actions.setMessage('')}>
          {actions.message}
        </Alert>
      )}
      <Box
        role='grid'
        aria-label='Данные мастер-формы'
        aria-multiselectable
        aria-readonly={!editable}
        aria-rowcount={rowCount + 1 + (totals ? 1 : 0)}
        aria-colcount={fields.length + spareCount + 1}
        aria-activedescendant={noData ? undefined : cellId(active)}
        ref={viewport.ref}
        tabIndex={0}
        sx={sheetStyles}
        onScroll={actions.onScroll}
        onPaste={onClipboard}
        onCopy={onClipboard}
        onCut={onClipboard}
        onKeyDown={actions.onKeyDown}
      >
        <div
          style={{
            width: total,
            minWidth: '100%',
            display: 'flex',
            flexDirection: 'column',
            minHeight: '100%',
            height:
              rowCount * ROW_HEIGHT + HEADER_HEIGHT + viewport.footerHeight,
            position: 'relative',
          }}
        >
          <div
            role='row'
            data-header
            aria-rowindex={1}
            style={{ width: total }}
          >
            <div
              role='columnheader'
              data-corner
              aria-label='Выделить всё'
              onMouseDown={event => {
                event.preventDefault();
                selectAll();
              }}
            >
              №
            </div>
            {visibleColumns.map(({ field, col, width, style, sticky }) => {
              const { name, field_id: fieldId, kind } = field;
              const direction =
                sort?.fieldId === fieldId ? sort.direction : null;
              const isFiltered = filtered?.has(fieldId);
              const unique = unique_key_field_ids.includes(fieldId);
              const hint = [
                name,
                field.type_params.time_semantics
                  ? 'Точный момент · UTC (Z или смещение ±ЧЧ:ММ)'
                  : typeLabels[kind],
                field.description,
                !field.nullable ? 'Обязательное поле' : '',
                unique ? 'Уникальный ключ' : '',
              ]
                .filter(Boolean)
                .join('\n');
              const Icon =
                direction === 'asc'
                  ? ArrowUp
                  : direction === 'desc'
                    ? ArrowDown
                    : isFiltered
                      ? Filter
                      : ChevronDown;
              const point = { row: 0, col };
              return (
                <div
                  key={fieldId}
                  role='columnheader'
                  style={style}
                  aria-label={name}
                  aria-colindex={col + 2}
                  aria-sort={
                    direction === 'asc'
                      ? 'ascending'
                      : direction === 'desc'
                        ? 'descending'
                        : undefined
                  }
                  data-highlight={
                    (col >= area.left && col <= area.right) || undefined
                  }
                  data-frozen={col === lastPinned || undefined}
                  title={hint}
                  onMouseDown={event => startDrag(event, point, 'columns')}
                  onMouseEnter={() => enter(point)}
                  onContextMenu={event => {
                    event.preventDefault();
                    if (onColumnMenu)
                      onColumnMenu(fieldId, event.currentTarget);
                    else openMenu(event, point);
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div data-letter>{columnLetter(col)}</div>
                    <div data-name>
                      <span data-truncate>{name}</span>
                      {!field.nullable && (
                        <Box
                          component='span'
                          color='error.main'
                          aria-label='Обязательное поле'
                        >
                          *
                        </Box>
                      )}
                      {unique && (
                        <KeyRound size={12} aria-label='Уникальный ключ' />
                      )}
                      {sticky && <Pin size={12} aria-label='Закреплено' />}
                    </div>
                  </div>
                  {onColumnMenu && (
                    <IconButton
                      size='xs'
                      tabIndex={-1}
                      aria-label={'Меню столбца ' + name}
                      aria-haspopup='menu'
                      disabled={disabled ?? false}
                      color={direction || isFiltered ? 'primary' : 'inherit'}
                      onMouseDown={event => event.stopPropagation()}
                      onClick={event =>
                        onColumnMenu(fieldId, event.currentTarget)
                      }
                    >
                      <Icon size={14} />
                    </IconButton>
                  )}
                  <span
                    data-resize
                    role='separator'
                    aria-orientation='vertical'
                    aria-label={'Ширина столбца ' + name}
                    onMouseDown={event => {
                      event.stopPropagation();
                      event.preventDefault();
                      viewport.resizeColumn(fieldId, width, event.clientX);
                    }}
                  />
                </div>
              );
            })}
            {spareColumns.map(col => (
              <div
                key={col}
                role='columnheader'
                aria-colindex={col + 2}
                aria-disabled='true'
                title='Добавить столбец можно на вкладке «Поля»'
              >
                <span data-letter>{columnLetter(col)}</span>
              </div>
            ))}
          </div>
          {noData && (
            <Box sx={{ p: 2, color: 'text.secondary' }}>
              {!fields.length ? 'Нет видимых столбцов' : 'Нет строк'}
            </Box>
          )}
          {!noData &&
            rowIndices.map(row => {
              const item = rows[row];
              const number =
                rowNumbers?.[row] ??
                (row < rows.length
                  ? row + 1
                  : sourceRowCount + row - rows.length + 1);
              const errors = item ? issues.get(item.row_id) : undefined;
              const rowError = errors
                ?.filter(error => !error.field_id)
                .map(error => error.message)
                .join('\n');
              const rowStart = { row, col: 0 };
              return (
                <div
                  role='row'
                  key={row}
                  aria-rowindex={row + 2}
                  style={{
                    top: HEADER_HEIGHT + row * ROW_HEIGHT,
                    width: total,
                  }}
                >
                  <div
                    role='rowheader'
                    title={rowError || 'Выделить строку ' + number}
                    aria-invalid={!!errors?.length}
                    data-highlight={
                      (row >= area.top && row <= area.bottom) || undefined
                    }
                    onMouseDown={event => startDrag(event, rowStart, 'rows')}
                    onMouseEnter={() => enter(rowStart)}
                    onContextMenu={event => openMenu(event, rowStart, true)}
                  >
                    {number}
                  </div>
                  {visibleColumns.map(({ field, col, style }) => {
                    const point = { row, col };
                    const selected = contains(area, point);
                    const current = same(active, point);
                    const session =
                      editing && same(editing.cell, point) ? editing : null;
                    const label = field.name + ', строка ' + number;
                    const value = cellText(read(row, col));
                    const message = errors
                      ?.filter(error => error.field_id === field.field_id)
                      .map(error => error.message)
                      .join('\n');
                    const numeric =
                      field.kind === 'DECIMAL' || field.kind === 'INT';
                    const choice =
                      field.kind === 'BOOLEAN' || field.kind === 'CHOICE';
                    const edges =
                      selected && hasRange
                        ? [
                            row === area.top && 'inset 0 1px var(--selection)',
                            row === area.bottom &&
                              'inset 0 -1px var(--selection)',
                            col === area.left && 'inset 1px 0 var(--selection)',
                            col === area.right &&
                              'inset -1px 0 var(--selection)',
                          ]
                            .filter(Boolean)
                            .join(',')
                        : undefined;
                    return (
                      <div
                        key={field.field_id}
                        role='gridcell'
                        id={cellId(point)}
                        aria-label={label}
                        aria-colindex={col + 2}
                        aria-selected={selected}
                        aria-invalid={!!message}
                        aria-description={message || value || undefined}
                        title={message || value || undefined}
                        data-active={current || undefined}
                        data-frozen={col === lastPinned || undefined}
                        data-fill={
                          (preview && contains(preview, point)) || undefined
                        }
                        style={{
                          ...style,
                          boxShadow: edges,
                          justifyContent: numeric
                            ? 'flex-end'
                            : choice
                              ? 'space-between'
                              : 'flex-start',
                        }}
                        onMouseDown={event => startDrag(event, point, 'cells')}
                        onMouseEnter={() => enter(point)}
                        onDoubleClick={event =>
                          edit(point, event.currentTarget)
                        }
                        onContextMenu={event => openMenu(event, point)}
                      >
                        <span data-truncate>{value}</span>
                        {choice && editable && !session && (
                          <ChevronDown
                            size={13}
                            aria-label={'Выбрать значение, ' + label}
                            style={{ cursor: 'pointer', flexShrink: 0 }}
                            onClick={event => {
                              if (event.currentTarget.parentElement)
                                edit(point, event.currentTarget.parentElement);
                            }}
                          />
                        )}
                        {session && (
                          <SheetEditor
                            field={field}
                            label={label}
                            session={session}
                            onCommit={step => finish(true, step)}
                            onCancel={() => finish(false)}
                          />
                        )}
                        {editable &&
                          !editing &&
                          row === area.bottom &&
                          col === area.right && (
                            <span
                              data-handle
                              aria-label='Заполнить диапазон'
                              title='Потяните, чтобы заполнить диапазон'
                              onMouseDown={event => {
                                event.preventDefault();
                                event.stopPropagation();
                                drag.current = {
                                  kind: 'fill',
                                  source: area,
                                  target: null,
                                };
                              }}
                            />
                          )}
                      </div>
                    );
                  })}
                  {spareCells}
                </div>
              );
            })}
          {totals && (
            <div
              role='row'
              data-footer
              aria-rowindex={rowCount + 2}
              style={{ width: total }}
            >
              <div role='rowheader'>Итог</div>
              {visibleColumns.map(({ field, col, style }) => {
                const value = totals.get(field.field_id);
                return (
                  <div
                    key={field.field_id}
                    role='gridcell'
                    aria-readonly
                    aria-colindex={col + 2}
                    data-frozen={col === lastPinned || undefined}
                    style={style}
                    title={value}
                  >
                    <span data-truncate>{value}</span>
                  </div>
                );
              })}
              {spareCells}
            </div>
          )}
        </div>
      </Box>
      {menu && (
        <SheetMenu
          position={menu}
          onClose={() => setMenu(null)}
          sheet={props}
          actions={actions}
        />
      )}
    </>
  );
}
