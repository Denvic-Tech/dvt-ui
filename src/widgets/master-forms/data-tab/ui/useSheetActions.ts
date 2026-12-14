import { useImperativeHandle, useRef, useState } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';

import { validateCell } from '@/entities/master-form';

import {
  type Bounds,
  bounds,
  clamp,
  fillCells,
  matrix,
  pasteCells,
  type SheetCell,
  type SheetProps,
  type SheetSelection,
  toTsv,
} from '../model/sheet';

import type { EditSession } from './SheetEditor';
import { useSheetViewport } from './useSheetViewport';

const first = { row: 0, col: 0 };

export function useSheetActions(props: SheetProps) {
  const {
    schema: { fields },
    rows,
    onWrite,
    disabled,
    onSelection,
    onEditing,
    sheetRef,
  } = props;
  const editable = Boolean(onWrite && !disabled);
  const [local, setLocal] = useState<SheetSelection>({
    anchor: first,
    focus: first,
  });
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<EditSession | null>(null);
  const sessionRef = useRef<EditSession | null>(null);
  const [extra, setExtra] = useState(50);
  const rowCount = rows.length + (onWrite ? extra : 0);
  const limit = ({ row, col }: SheetCell) => ({
    row: clamp(row, rowCount - 1),
    col: clamp(col, fields.length - 1),
  });
  const selection = props.selection ?? local;
  const anchor = limit(selection.anchor);
  const active = limit(selection.focus);
  const viewport = useSheetViewport(
    fields,
    rowCount,
    props.pinned ?? 0,
    editing?.cell ?? active,
    !!props.totals
  );
  const area = bounds({ anchor, focus: active });
  const read = (row: number, col: number) => {
    const values = rows[row]?.values_by_field_id;
    const id = fields[col]?.field_id;
    return values && Object.prototype.hasOwnProperty.call(values, id)
      ? values[id]
      : undefined;
  };
  const focus = () => viewport.ref.current?.focus({ preventScroll: true });
  const select = (start: SheetCell, end = start, reveal = true) => {
    const range = { anchor: limit(start), focus: limit(end) };
    if (!props.selection) setLocal(range);
    onSelection?.(range);
    if (reveal) viewport.reveal(range.focus);
    focus();
  };
  const selectRow = (row: number, extend = false) =>
    select(
      { row: extend ? anchor.row : row, col: 0 },
      { row, col: fields.length - 1 },
      false
    );
  const selectColumn = (col: number, extend = false) =>
    select(
      { row: 0, col: extend ? anchor.col : col },
      { row: Math.max(0, rows.length - 1), col },
      false
    );
  const selectAll = () =>
    select(
      first,
      { row: Math.max(0, rows.length - 1), col: fields.length - 1 },
      false
    );
  const move = (step: SheetCell, from = active) => {
    let row = from.row + step.row;
    let col = from.col + step.col;
    if (col >= fields.length) {
      col = 0;
      row++;
    } else if (col < 0) {
      col = fields.length - 1;
      row--;
    }
    if (row >= 0 && row < rowCount) select({ row, col });
    else select(from);
  };

  const write = (point: SheetCell, cells: unknown[][]) => {
    if (!editable || !cells.length || !fields.length) return;
    if (
      point.row >= rows.length &&
      !cells.some(row => row.some(value => value != null && value !== ''))
    )
      return;
    const start = { ...point, row: Math.min(point.row, rows.length) };
    onWrite?.(start, cells);
    return start;
  };
  const clear = () => {
    if (!editable || area.top >= rows.length) return;
    write(
      { row: area.top, col: area.left },
      matrix(
        { ...area, bottom: Math.min(rows.length - 1, area.bottom) },
        () => null
      )
    );
  };
  const finish = (save = true, step?: SheetCell) => {
    const session = sessionRef.current;
    if (!session) return false;
    sessionRef.current = null;
    setEditing(null);
    onEditing?.(false);
    const written =
      save && session.dirty
        ? write(session.cell, [[session.value]])
        : undefined;
    if (step) move(step, written ?? session.cell);
    else if (
      !save ||
      (!session.typed &&
        ['BOOLEAN', 'CHOICE'].includes(fields[session.cell.col]?.kind))
    )
      focus();
    return Boolean(written);
  };

  const edit = (cell: SheetCell, element: HTMLElement, typed?: string) => {
    if (!editable || !fields[cell.col]) return;
    select(cell);
    const session = {
      cell,
      anchor: element,
      value: typed ?? read(cell.row, cell.col),
      typed: typed !== undefined,
      dirty: typed !== undefined,
    };
    sessionRef.current = session;
    setEditing(session);
    onEditing?.(true);
  };
  useImperativeHandle(sheetRef, () => ({
    select,
    focus,
    clear,
    commit: () => finish(),
  }));

  const fill = (target: Bounds, source = area) => {
    const written = write(
      { row: target.top, col: target.left },
      fillCells(source, target, read)
    );
    if (!written) return;
    select(
      {
        row: Math.min(source.top, written.row),
        col: Math.min(source.left, target.left),
      },
      {
        row: Math.max(source.bottom, written.row + target.bottom - target.top),
        col: Math.max(source.right, target.right),
      },
      false
    );
  };
  const paste = (raw: string) => {
    const cells = pasteCells(raw, area, fields.length);
    const start = write({ row: area.top, col: area.left }, cells);
    if (!start) return;
    const end = {
      row: start.row + cells.length - 1,
      col: start.col + cells[0].length - 1,
    };
    // Do not clamp against the pre-paste row count for a large append.
    const range = { anchor: start, focus: end };
    if (!props.selection) setLocal(range);
    onSelection?.(range);
    focus();
  };
  const copy = () => toTsv(matrix(area, read));
  const onClipboard = (event: ClipboardEvent) => {
    if (disabled) return;
    if (event.type === 'paste') {
      if (!editable) return;
      const raw = event.clipboardData.getData('text/plain');
      if (editing) {
        if (!/[\t\r\n]/.test(raw)) return;
        finish(false);
      }
      if (raw) paste(raw);
    } else {
      if (editing) return;
      event.clipboardData.setData('text/plain', copy());
      if (event.type === 'cut') clear();
    }
    event.preventDefault();
    setMessage('');
  };
  const clipboard = async (action: 'copy' | 'cut' | 'paste') => {
    try {
      if (action === 'paste') paste(await navigator.clipboard.readText());
      else {
        await navigator.clipboard.writeText(copy());
        if (action === 'cut') clear();
      }
      setMessage('');
    } catch {
      const key = action === 'paste' ? 'V' : action === 'cut' ? 'X' : 'C';
      setMessage(
        'Браузер ограничил доступ к буферу обмена. Используйте Ctrl+' +
          key +
          '.'
      );
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      disabled ||
      editing ||
      event.target !== event.currentTarget ||
      event.nativeEvent.isComposing ||
      !fields.length ||
      !rowCount
    )
      return;
    const { key, shiftKey: extend, code } = event;
    const command = event.ctrlKey || event.metaKey;
    const { row, col } = active;
    const element =
      viewport.ref.current?.querySelector<HTMLElement>('[data-active]');
    if (event.altKey && key === 'ArrowDown' && element && props.onColumnMenu) {
      props.onColumnMenu(fields[col].field_id, element);
    } else if (command && (code === 'KeyA' || key.toLowerCase() === 'a'))
      selectAll();
    else if (command && key === ' ') selectColumn(col);
    else if (extend && key === ' ') selectRow(row);
    else if (command && (code === 'KeyD' || code === 'KeyR')) {
      if (code === 'KeyD' && area.bottom > area.top)
        fill({ ...area, top: area.top + 1 }, { ...area, bottom: area.top });
      if (code === 'KeyR' && area.right > area.left)
        fill({ ...area, left: area.left + 1 }, { ...area, right: area.left });
    } else if (key === 'Delete' || key === 'Backspace') clear();
    else if (key === 'Escape') select(active);
    else if (key === 'Tab' || key === 'Enter') {
      const step = extend ? -1 : 1;
      move(key === 'Tab' ? { row: 0, col: step } : { row: step, col: 0 });
    } else if (key === ' ' && fields[col].kind === 'BOOLEAN' && editable) {
      write(active, [
        [validateCell(fields[col], read(row, col)).canonicalValue !== true],
      ]);
    } else if (
      key === 'F2' ||
      (key.length === 1 && !command && !event.altKey)
    ) {
      if (!editable) return;
      if (element) edit(active, element, key === 'F2' ? undefined : key);
    } else {
      const last = Math.max(0, rows.length - 1);
      let point: SheetCell;
      switch (key) {
        case 'ArrowUp':
          point = { row: command ? 0 : row - 1, col };
          break;
        case 'ArrowDown':
          point = { row: command ? last : row + 1, col };
          break;
        case 'ArrowLeft':
          point = { row, col: command ? 0 : col - 1 };
          break;
        case 'ArrowRight':
          point = { row, col: command ? fields.length - 1 : col + 1 };
          break;
        case 'Home':
          point = { row: command ? 0 : row, col: 0 };
          break;
        case 'End':
          point = { row: command ? last : row, col: fields.length - 1 };
          break;
        case 'PageUp':
          point = { row: row - viewport.page, col };
          break;
        case 'PageDown':
          point = { row: row + viewport.page, col };
          break;
        default:
          return;
      }
      select(extend ? anchor : point, point);
    }
    event.preventDefault();
  };
  const onScroll = () => {
    viewport.update();
    const grid = viewport.ref.current;
    if (
      onWrite &&
      grid &&
      grid.scrollTop + grid.clientHeight > grid.scrollHeight - 150
    )
      setExtra(n => n + 50);
  };
  return {
    viewport,
    active,
    anchor,
    area,
    rowCount,
    editable,
    editing,
    read,
    select,
    selectRow,
    selectColumn,
    selectAll,
    edit,
    finish,
    fill,
    clear,
    onKeyDown,
    onClipboard,
    onScroll,
    clipboard,
    message,
    setMessage,
  };
}
