import {
  appendDraftRows,
  compareDecimals,
  type DirtyRowsState,
  type MasterFormFieldSpec,
  type MasterFormRowItem,
  type MasterFormSchemaSnapshot,
  parseDecimal,
  replaceDirtyRows,
  validateCell,
} from '@/entities/master-form';

import { cellText } from './cellText';
import type { IssuesByRow } from './issues';
import type { SheetCell, SheetProps } from './sheet';

type Rows = readonly MasterFormRowItem[];
export type Sort = NonNullable<SheetProps['sort']> | null;
const compare = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })
  .compare;
const numeric = (field: MasterFormFieldSpec) =>
  field.kind === 'INT' || field.kind === 'DECIMAL';

export function projectRows(
  rows: Rows,
  fields: MasterFormFieldSpec[],
  sort: Sort,
  filters: ReadonlyMap<string, string>,
  errors: IssuesByRow | null
) {
  const field = fields.find(f => f.field_id === sort?.fieldId);
  const tests = [...filters].map(
    ([key, text]) => [key, text.toLocaleLowerCase()] as const
  );
  // The projection carries original positions, never sort keys for the persisted dataset.
  if (!errors && !tests.length && !field)
    return { rows, numbers: rows.map((_, i) => i + 1) };
  const indexed = rows.flatMap((row, i) => {
    if (errors && !errors.has(row.row_id)) return [];
    const values = row.values_by_field_id;
    if (
      tests.some(
        ([key, text]) =>
          !cellText(values[key]).toLocaleLowerCase().includes(text)
      )
    )
      return [];
    const value =
      field && validateCell(field, values[field.field_id]).canonicalValue;
    return [
      {
        row,
        number: i + 1,
        value,
        numberValue: field && numeric(field) ? parseDecimal(value) : null,
      },
    ];
  });
  if (field && sort)
    indexed.sort((a, b) => {
      if (a.value == null || b.value == null)
        return Number(a.value == null) - Number(b.value == null);
      const diff =
        a.numberValue && b.numberValue
          ? compareDecimals(a.numberValue, b.numberValue)
          : compare(cellText(a.value), cellText(b.value));
      return sort.direction === 'asc' ? diff : -diff;
    });
  return {
    rows: indexed.map(item => item.row),
    numbers: indexed.map(item => item.number),
  };
}

export function writeCells(
  state: DirtyRowsState,
  schema: MasterFormSchemaSnapshot,
  numbers: readonly number[],
  start: SheetCell,
  cells: unknown[][],
  defaults: Record<string, unknown>
) {
  const rows = [...state.rows];
  const added: Record<string, unknown>[] = [];
  let changed = false;
  cells.forEach((cellsInRow, offset) => {
    const index = numbers[start.row + offset] - 1;
    const original = rows[index];
    const values = { ...(original?.values_by_field_id ?? defaults) };
    let touched = false;
    cellsInRow.forEach((raw, j) => {
      const field = schema.fields[start.col + j];
      if (!field) return;
      const value = raw === '' ? null : raw;
      if (values[field.field_id] === value) return;
      values[field.field_id] = value;
      touched = true;
    });
    if (!original) {
      if (cellsInRow.some(v => v != null && v !== '')) added.push(values);
    } else if (touched) {
      rows[index] = { ...original, values_by_field_id: values };
      changed = true;
    }
  });
  if (!changed && !added.length) return state;
  return replaceDirtyRows(
    state,
    added.length ? appendDraftRows(rows, added) : rows
  );
}

function literalSearch(text: string) {
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
}

export function matchingCells(
  rows: Rows,
  fields: MasterFormFieldSpec[],
  query: string
) {
  const matches: SheetCell[] = [];
  if (!query) return matches;
  const needle = query.toLocaleLowerCase();
  rows.forEach((item, row) =>
    fields.forEach(({ field_id }, col) => {
      if (
        cellText(item.values_by_field_id[field_id])
          .toLocaleLowerCase()
          .includes(needle)
      )
        matches.push({ row, col });
    })
  );
  return matches;
}

export function replaceMatches(
  state: DirtyRowsState,
  fields: MasterFormFieldSpec[],
  numbers: readonly number[],
  matches: SheetCell[],
  query: string,
  replacement: string
) {
  if (!query || !matches.length) return state;
  const rows = [...state.rows];
  const pattern = literalSearch(query);
  for (const { row, col } of matches) {
    const i = numbers[row] - 1;
    const id = fields[col].field_id;
    if (rows[i] === state.rows[i])
      rows[i] = {
        ...rows[i],
        values_by_field_id: { ...rows[i].values_by_field_id },
      };
    const values = rows[i].values_by_field_id;
    values[id] =
      cellText(values[id]).replace(pattern, () => replacement) || null;
  }
  return replaceDirtyRows(state, rows);
}

/** Sum with a shared decimal scale. A summary must not change 0.1 + 0.2 to 0.30000000000000004. */
export function columnTotals(rows: Rows, fields: MasterFormFieldSpec[]) {
  const totals = new Map<string, string>();
  for (const field of fields) {
    const key = field.field_id;
    let count = 0,
      scale = 0,
      sum = 0n;
    for (const row of rows) {
      const value = row.values_by_field_id[key];
      if (value == null || value === '') continue;
      if (numeric(field)) {
        const parts = parseDecimal(value);
        if (!parts || validateCell(field, value).issue) continue;
        const precision = parts.fraction.length;
        if (precision > scale) {
          sum *= 10n ** BigInt(precision - scale);
          scale = precision;
        }
        const amount =
          BigInt(parts.whole + parts.fraction) *
          10n ** BigInt(scale - precision);
        sum += parts.negative ? -amount : amount;
      }
      count++;
    }
    const digits = (sum < 0n ? -sum : sum).toString().padStart(scale + 1, '0');
    const integer = scale ? digits.slice(0, -scale) : digits;
    const result =
      (sum < 0n ? '−' : '') +
      BigInt(integer).toLocaleString('ru-RU') +
      (scale ? ',' + digits.slice(-scale) : '');
    totals.set(
      key,
      numeric(field) ? (count ? 'Σ ' + result : '—') : 'Заполнено · ' + count
    );
  }
  return totals;
}
