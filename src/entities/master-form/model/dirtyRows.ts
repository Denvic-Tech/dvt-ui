import { v4 as uuid } from 'uuid';

import { equalValues } from '../lib/equalValues';

import type {
  MasterFormRowItem,
  MasterFormSchemaSnapshot,
  RowBatchPatchPayload,
} from './types';
import { validateCell } from './validation';

const SORT_KEY_STEP = 1024;

export interface DirtyRowsState {
  readonly baseRows: readonly MasterFormRowItem[];
  readonly baseDataRev: number;
  readonly rows: readonly MasterFormRowItem[];
  readonly dirtyCount: number;
  readonly hasChanges: boolean;
}

export function createDirtyRowsState(
  baseRows: readonly MasterFormRowItem[],
  dataRev: number
): DirtyRowsState {
  const rows = [...baseRows].sort(compareRows);
  return {
    baseRows: rows,
    baseDataRev: dataRev,
    rows,
    dirtyCount: 0,
    hasChanges: false,
  };
}

export function editRowCell(
  state: DirtyRowsState,
  rowId: string,
  fieldId: string,
  value: unknown
): DirtyRowsState {
  const index = state.rows.findIndex(row => row.row_id === rowId);
  if (index === -1) return state;
  const row = state.rows[index];
  if (equalValues(readValue(row.values_by_field_id, fieldId), value))
    return state;

  const values = { ...row.values_by_field_id, [fieldId]: value };
  if (value === undefined) delete values[fieldId];
  const rows = [...state.rows];
  rows[index] = { ...row, values_by_field_id: values };
  return replaceDirtyRows(state, rows);
}

/** Inserts before the current row at index, or appends at rows.length. */
export function insertDraftRow(
  state: DirtyRowsState,
  index = state.rows.length,
  values: Record<string, unknown> = {}
): DirtyRowsState {
  const target = clampIndex(index, state.rows.length);
  const rows = [...state.rows];
  placeRow(rows, createDraftRow(values), target);
  return replaceDirtyRows(state, rows);
}

export function deleteRow(
  state: DirtyRowsState,
  rowId: string
): DirtyRowsState {
  const rows = state.rows.filter(row => row.row_id !== rowId);
  if (rows.length === state.rows.length) return state;
  return replaceDirtyRows(state, restoreBasePositions(state.baseRows, rows));
}

/** Moves a row to its destination index in the resulting list. */
export function reorderRow(
  state: DirtyRowsState,
  rowId: string,
  toIndex: number
): DirtyRowsState {
  const fromIndex = state.rows.findIndex(row => row.row_id === rowId);
  const target = clampIndex(toIndex, state.rows.length - 1);
  if (fromIndex === -1 || fromIndex === target) return state;

  const rows = [...state.rows];
  const [row] = rows.splice(fromIndex, 1);
  const original = state.baseRows.find(base => base.row_id === rowId);
  placeRow(rows, row, target, original?.sort_key);
  return replaceDirtyRows(state, restoreBasePositions(state.baseRows, rows));
}

/** Applies a replacement of the editable rows, for example after a TSV paste. */
export function replaceDirtyRows(
  state: DirtyRowsState,
  rows: readonly MasterFormRowItem[]
): DirtyRowsState {
  if (rows === state.rows) return state;

  const remaining = new Map(state.baseRows.map(row => [row.row_id, row]));
  let count = 0;
  for (const row of rows) {
    const base = remaining.get(row.row_id);
    if (
      !base ||
      base.sort_key !== row.sort_key ||
      Object.keys(
        changedValues(base.values_by_field_id, row.values_by_field_id)
      ).length
    ) {
      count++;
    }
    remaining.delete(row.row_id);
  }
  const dirtyCount = count + remaining.size;
  return { ...state, rows, dirtyCount, hasChanges: dirtyCount > 0 };
}

/** Supply the schema to serialize validated cell values, including localized input. */
export function buildRowBatchPatch(
  state: DirtyRowsState,
  schema?: MasterFormSchemaSnapshot
): RowBatchPatchPayload {
  const patch: RowBatchPatchPayload = {
    upserts: [],
    deletes: [],
    reorders: [],
    expected_data_rev: state.baseDataRev,
  };
  const remaining = new Map(state.baseRows.map(row => [row.row_id, row]));
  const fields = new Map(schema?.fields.map(field => [field.field_id, field]));

  for (const row of state.rows) {
    const base = remaining.get(row.row_id);
    remaining.delete(row.row_id);
    const values = base
      ? changedValues(base.values_by_field_id, row.values_by_field_id)
      : row.values_by_field_id;
    const position =
      row.sort_key !== base?.sort_key ? { sort_key: row.sort_key } : {};

    if (!base || Object.keys(values).length) {
      patch.upserts.push({
        ...(base ? { row_id: row.row_id, expected_row_rev: base.row_rev } : {}),
        ...position,
        values_by_field_id: Object.fromEntries(
          Object.entries(values).map(([id, value]) => {
            const field = fields.get(id);
            return [
              id,
              field ? validateCell(field, value).canonicalValue : value,
            ];
          })
        ),
      });
    } else if (position.sort_key !== undefined) {
      patch.reorders.push({
        row_id: row.row_id,
        expected_row_rev: base.row_rev,
        sort_key: position.sort_key,
      });
    }
  }

  for (const row of remaining.values()) {
    patch.deletes.push({ row_id: row.row_id, expected_row_rev: row.row_rev });
  }
  return patch;
}

export function appendDraftRows(
  rows: readonly MasterFormRowItem[],
  values: readonly Record<string, unknown>[]
): MasterFormRowItem[] {
  const result = [...rows];
  for (const rowValues of values) {
    placeRow(result, createDraftRow(rowValues), result.length);
  }
  return result;
}

function createDraftRow(values: Record<string, unknown>): MasterFormRowItem {
  return {
    row_id: `draft:${uuid()}`,
    row_rev: 0,
    sort_key: 0,
    values_by_field_id: { ...values },
  };
}

function placeRow(
  rows: MasterFormRowItem[],
  row: MasterFormRowItem,
  index: number,
  preferredKey?: number
): void {
  const before = rows[index - 1]?.sort_key;
  const after = rows[index]?.sort_key;
  const fits = (key: number) =>
    Number.isFinite(key) &&
    (before === undefined || key > before) &&
    (after === undefined || key < after);

  let key: number;
  if (preferredKey !== undefined && fits(preferredKey)) {
    key = preferredKey;
  } else if (after === undefined) {
    key = (before ?? 0) + SORT_KEY_STEP;
  } else if (before === undefined) {
    key = after > 0 ? after / 2 : after - SORT_KEY_STEP;
  } else {
    key = before / 2 + after / 2;
  }

  rows.splice(index, 0, { ...row, sort_key: key });
  if (!fits(key)) {
    for (let position = 0; position < rows.length; position++) {
      const sortKey = (position + 1) * SORT_KEY_STEP;
      const item = rows[position];
      if (item.sort_key !== sortKey)
        rows[position] = { ...item, sort_key: sortKey };
    }
  }
}

function restoreBasePositions(
  baseRows: readonly MasterFormRowItem[],
  rows: readonly MasterFormRowItem[]
): readonly MasterFormRowItem[] {
  const rowIds = new Set(rows.map(row => row.row_id));
  const surviving = baseRows.filter(row => rowIds.has(row.row_id));
  if (
    surviving.length !== rows.length ||
    surviving.some((row, index) => row.row_id !== rows[index].row_id)
  ) {
    return rows;
  }
  return rows.map((row, index) => {
    const key = surviving[index].sort_key;
    return row.sort_key === key ? row : { ...row, sort_key: key };
  });
}

function compareRows(
  left: MasterFormRowItem,
  right: MasterFormRowItem
): number {
  const byKey = left.sort_key - right.sort_key;
  if (byKey || left.row_id === right.row_id) return byKey;
  return left.row_id < right.row_id ? -1 : 1;
}

function clampIndex(index: number, length: number): number {
  return Math.min(Math.max(Math.trunc(index) || 0, 0), length);
}

function readValue(values: Record<string, unknown>, fieldId: string): unknown {
  return Object.prototype.hasOwnProperty.call(values, fieldId)
    ? values[fieldId]
    : undefined;
}

function changedValues(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, unknown> {
  if (before === after) return {};
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed: Array<[string, unknown]> = [];
  for (const field of fields) {
    const value = readValue(after, field);
    if (!equalValues(readValue(before, field), value))
      changed.push([field, value ?? null]);
  }
  return Object.fromEntries(changed);
}

/** Allocate a whole gap once, including for multi-row insertions near the top. */
export function insertDraftRows(
  state: DirtyRowsState,
  index: number,
  count: number,
  values: Record<string, unknown>
): DirtyRowsState {
  if (count <= 0) return state;
  if (count === 1) return insertDraftRow(state, index, values);
  const at = clampIndex(index, state.rows.length);
  const next = state.rows[at]?.sort_key;
  const prev =
    state.rows[at - 1]?.sort_key ?? (next ?? 0) - (count + 1) * SORT_KEY_STEP;
  const step = next === undefined ? SORT_KEY_STEP : (next - prev) / (count + 1);
  const inserted = Array.from({ length: count }, (_, i) => ({
    ...createDraftRow(values),
    sort_key: prev + step * (i + 1),
  }));
  let rows = [...state.rows.slice(0, at), ...inserted, ...state.rows.slice(at)];
  if (
    rows.some(
      (row, i) =>
        !Number.isFinite(row.sort_key) ||
        (i > 0 && row.sort_key <= rows[i - 1].sort_key)
    )
  ) {
    rows = rows.map((row, i) => ({
      ...row,
      sort_key: (i + 1) * SORT_KEY_STEP,
    }));
  }
  return replaceDirtyRows(state, rows);
}
