import type { Ref } from 'react';

import {
  type MasterFormRowItem,
  type MasterFormSchemaSnapshot,
  parseClipboardTsv,
} from '@/entities/master-form';

import { cellText } from './cellText';
import type { IssuesByRow } from './issues';

/** Both coordinates use the current visible order. */
export interface SheetCell {
  row: number;
  col: number;
}

export interface SheetSelection {
  anchor: SheetCell;
  focus: SheetCell;
}

export interface SheetHandle {
  select: (cell: SheetCell, end?: SheetCell) => void;
  focus: () => void;
  clear: () => void;
  commit: () => boolean;
}

export interface SheetProps {
  schema: MasterFormSchemaSnapshot;
  rows: readonly MasterFormRowItem[];
  issues: IssuesByRow;
  disabled?: boolean;
  sheetRef?: Ref<SheetHandle>;
  selection?: SheetSelection;
  rowNumbers?: readonly number[];
  /** Includes filtered-out rows so the blank tail starts after the source data. */
  sourceRowCount?: number;
  totals?: ReadonlyMap<string, string>;
  onSelection?: (selection: SheetSelection) => void;
  onEditing?: (active: boolean) => void;
  onWrite?: (start: SheetCell, cells: unknown[][]) => void;
  onInsert?: (row: number, count: number) => void;
  onDelete?: (row: number, count: number) => void;
  onMove?: (from: number, to: number) => void;
  onColumnMenu?: (fieldId: string, anchor: HTMLElement) => void;
  sort?: { fieldId: string; direction: 'asc' | 'desc' } | null;
  filtered?: ReadonlySet<string>;
  pinned?: number;
  onPin?: (count: number) => void;
}

export function bounds({ anchor, focus }: SheetSelection) {
  return {
    top: Math.min(anchor.row, focus.row),
    left: Math.min(anchor.col, focus.col),
    bottom: Math.max(anchor.row, focus.row),
    right: Math.max(anchor.col, focus.col),
  };
}

export type Bounds = ReturnType<typeof bounds>;

export function contains(area: Bounds, { row, col }: SheetCell) {
  return (
    row >= area.top &&
    row <= area.bottom &&
    col >= area.left &&
    col <= area.right
  );
}

export function clamp(value: number, last: number) {
  return Math.max(0, Math.min(value, last));
}

export function matrix(
  area: Bounds,
  read: (row: number, col: number) => unknown
) {
  return Array.from({ length: area.bottom - area.top + 1 }, (_, i) =>
    Array.from({ length: area.right - area.left + 1 }, (_, j) =>
      read(area.top + i, area.left + j)
    )
  );
}

export function toTsv(cells: unknown[][]) {
  return cells
    .map(row =>
      row
        .map(value => {
          const text = cellText(value);
          if (!text && row.length === 1) return '""';
          return /["\t\r\n]/.test(text)
            ? '"' + text.replace(/"/g, '""') + '"'
            : text;
        })
        .join('\t')
    )
    .join('\r\n');
}

/** Repeat an Excel range only when it tiles the selected area exactly. */
export function pasteCells(raw: string, area: Bounds, columns: number) {
  const cells = parseClipboardTsv(raw);
  if (!cells.length || area.left >= columns) return [];
  const height = area.bottom - area.top + 1;
  const width = area.right - area.left + 1;
  if (
    (height > cells.length || width > cells[0].length) &&
    height % cells.length === 0 &&
    width % cells[0].length === 0
  ) {
    return matrix(
      area,
      (i, j) =>
        cells[(i - area.top) % cells.length][(j - area.left) % cells[0].length]
    );
  }
  return cells.map(row => row.slice(0, columns - area.left));
}

/** A fill extends the source along one axis, keeping original cells untouched. */
export function fillTarget(area: Bounds, point: SheetCell): Bounds | null {
  if (contains(area, point)) return null;
  const vertical = Math.max(area.top - point.row, point.row - area.bottom);
  const horizontal = Math.max(area.left - point.col, point.col - area.right);
  if (vertical >= horizontal) {
    return point.row < area.top
      ? { ...area, top: point.row, bottom: area.top - 1 }
      : { ...area, top: area.bottom + 1, bottom: point.row };
  }
  return point.col < area.left
    ? { ...area, left: point.col, right: area.left - 1 }
    : { ...area, left: area.right + 1, right: point.col };
}

export function fillCells(
  source: Bounds,
  target: Bounds,
  read: (row: number, col: number) => unknown
) {
  const wrap = (value: number, first: number, last: number) => {
    const size = last - first + 1;
    return first + ((((value - first) % size) + size) % size);
  };
  return matrix(
    target,
    (row, col) =>
      read(
        wrap(row, source.top, source.bottom),
        wrap(col, source.left, source.right)
      ) ?? null
  );
}

export function columnLetter(index: number): string {
  const end = String.fromCharCode(65 + (index % 26));
  return index < 26 ? end : columnLetter(Math.floor(index / 26) - 1) + end;
}
