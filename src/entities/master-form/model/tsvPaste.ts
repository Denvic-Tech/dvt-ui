import { appendDraftRows } from './dirtyRows';
import type { MasterFormFieldSpec, MasterFormRowItem } from './types';

export function parseClipboardTsv(clipboardText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atCellStart = true;
  let rowStart = 0;
  let width = 0;

  for (let index = 0; index < clipboardText.length; index++) {
    const char = clipboardText[index];
    if (quoted) {
      if (char === '"') {
        if (clipboardText[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (atCellStart && char === '"') {
      quoted = true;
      atCellStart = false;
    } else if (char === '\t') {
      row.push(cell);
      cell = '';
      atCellStart = true;
    } else if (char === '\r' || char === '\n') {
      row.push(cell);
      rows.push(row);
      width = Math.max(width, row.length);
      row = [];
      cell = '';
      atCellStart = true;
      if (char === '\r' && clipboardText[index + 1] === '\n') index++;
      rowStart = index + 1;
    } else {
      cell += char;
      atCellStart = false;
    }
  }

  if (rowStart < clipboardText.length) {
    row.push(cell);
    rows.push(row);
    width = Math.max(width, row.length);
  }
  for (const cells of rows) {
    while (cells.length < width) cells.push('');
  }
  return rows;
}

export interface TsvPasteOptions {
  fields: readonly Pick<MasterFormFieldSpec, 'field_id'>[];
  rows: readonly MasterFormRowItem[];
  startRowIndex: number;
  startFieldId?: string | null;
  cells: readonly (readonly string[])[];
}

/** Paste raw text. A starting row at or beyond the end appends to the table. */
export function applyTsvPasteToRows({
  fields,
  rows,
  startRowIndex,
  startFieldId,
  cells,
}: TsvPasteOptions): readonly MasterFormRowItem[] {
  const firstColumn =
    startFieldId == null
      ? 0
      : fields.findIndex(field => field.field_id === startFieldId);
  if (
    firstColumn < 0 ||
    !fields.length ||
    !cells.length ||
    Number.isNaN(startRowIndex)
  ) {
    return rows;
  }

  const firstRow = Math.min(
    Math.max(Math.trunc(startRowIndex), 0),
    rows.length
  );
  const updates = [...rows];
  const drafts: Record<string, unknown>[] = [];
  let changed = false;
  for (const [offset, pastedRow] of cells.entries()) {
    const rowIndex = firstRow + offset;
    const current = rows[rowIndex];
    const width = Math.min(pastedRow.length, fields.length - firstColumn);
    const entries: Array<[string, string]> = [];
    for (let column = 0; column < width; column++) {
      const fieldId = fields[firstColumn + column].field_id;
      const value = pastedRow[column];
      if (!current || current.values_by_field_id[fieldId] !== value)
        entries.push([fieldId, value]);
    }
    if (current) {
      if (!entries.length) continue;
      updates[rowIndex] = {
        ...current,
        values_by_field_id: {
          ...current.values_by_field_id,
          ...Object.fromEntries(entries),
        },
      };
      changed = true;
    } else {
      drafts.push(Object.fromEntries(entries));
    }
  }

  if (drafts.length) return appendDraftRows(updates, drafts);
  return changed ? updates : rows;
}
