import { describe, expect, it } from 'vitest';

import {
  buildRowBatchPatch,
  createDirtyRowsState,
  deleteRow,
  editRowCell,
  insertDraftRow,
  reorderRow,
  replaceDirtyRows,
} from '../dirtyRows';
import { applyTsvPasteToRows, parseClipboardTsv } from '../tsvPaste';
import type { MasterFormRowItem } from '../types';

function row(
  row_id: string,
  sort_key: number,
  row_rev: number,
  values_by_field_id: Record<string, unknown> = { name: row_id, extra: true }
): MasterFormRowItem {
  return { row_id, row_rev, sort_key, values_by_field_id };
}

const baseRows = [row('x', 1, 10), row('y', 2, 4), row('z', 3, 12)];
const emptyPatch = {
  upserts: [],
  deletes: [],
  reorders: [],
  expected_data_rev: 22,
};

describe('dirty rows', () => {
  it('sorts the snapshot and collapses undone edits and deleted drafts', () => {
    const server = [...baseRows].reverse();
    const base = createDirtyRowsState(server, 22);
    expect(server[0].row_id).toBe('z');
    expect(base.rows).toEqual(baseRows);
    expect(buildRowBatchPatch(base)).toEqual(emptyPatch);

    const edited = editRowCell(base, 'x', 'name', 'edited');
    expect(edited.dirtyCount).toBe(1);
    expect(edited.hasChanges).toBe(true);
    expect(edited.rows[0].values_by_field_id['name']).toBe('edited');
    expect(base.rows[0].values_by_field_id['name']).toBe('x');

    const reverted = editRowCell(edited, 'x', 'name', 'x');
    const inserted = insertDraftRow(reverted, 1);
    const removed = deleteRow(inserted, inserted.rows[1].row_id);

    expect(removed.dirtyCount).toBe(0);
    expect(removed.hasChanges).toBe(false);
    expect(buildRowBatchPatch(removed)).toEqual(emptyPatch);
  });

  it('collapses a structurally equal edit and a reverted edit on a sparse row', () => {
    const base = createDirtyRowsState(
      [row('x', 1, 10, { old: { a: [1], b: 2 } })],
      22
    );
    expect(editRowCell(base, 'x', 'old', { b: 2, a: [1] })).toBe(base);
    const edited = editRowCell(base, 'x', 'new', 'value');
    const reverted = editRowCell(edited, 'x', 'new', undefined);
    expect(reverted.hasChanges).toBe(false);
    expect(buildRowBatchPatch(reverted)).toEqual(emptyPatch);
    expect(
      buildRowBatchPatch(editRowCell(base, 'x', 'old', undefined)).upserts
    ).toEqual([
      { row_id: 'x', expected_row_rev: 10, values_by_field_id: { old: null } },
    ]);
  });

  it('sends only changed cells, draft rows, deletions and moves with optimistic revisions', () => {
    const base = createDirtyRowsState(baseRows, 22);
    const edited = editRowCell(base, 'x', 'name', 'changed');
    const inserted = insertDraftRow(edited, 1, { name: 'inserted' });
    expect(inserted.rows[1].sort_key).toBe(1.5);
    const moved = reorderRow(inserted, 'z', 2);
    expect(moved.rows[2].sort_key).toBe(1.75);
    const removed = deleteRow(moved, 'y');

    expect(removed.dirtyCount).toBe(4);
    expect(buildRowBatchPatch(removed)).toEqual({
      expected_data_rev: 22,
      upserts: [
        {
          row_id: 'x',
          expected_row_rev: 10,
          values_by_field_id: { name: 'changed' },
        },
        { sort_key: 1.5, values_by_field_id: { name: 'inserted' } },
      ],
      deletes: [{ row_id: 'y', expected_row_rev: 4 }],
      reorders: [{ row_id: 'z', expected_row_rev: 12, sort_key: 1.75 }],
    });
  });

  it('counts a row edited and moved once and restores its original position when dragged back', () => {
    const base = createDirtyRowsState(baseRows, 22);
    const edited = editRowCell(base, 'z', 'name', 'changed');
    const moved = reorderRow(edited, 'z', 1);
    expect(moved.dirtyCount).toBe(1);
    expect(buildRowBatchPatch(moved)).toEqual({
      ...emptyPatch,
      upserts: [
        {
          row_id: 'z',
          expected_row_rev: 12,
          sort_key: 1.5,
          values_by_field_id: { name: 'changed' },
        },
      ],
    });
    const restored = reorderRow(moved, 'z', 2);
    expect(buildRowBatchPatch(restored).upserts).toEqual([
      {
        row_id: 'z',
        expected_row_rev: 12,
        values_by_field_id: { name: 'changed' },
      },
    ]);
    expect(reorderRow(restored, 'z', 2)).toBe(restored);
  });

  it('rebalances rows only when a position has no representable sort key and undoes it on draft deletion', () => {
    const base = createDirtyRowsState(
      [row('x', 1, 10), row('y', 1 + Number.EPSILON, 4)],
      22
    );
    const inserted = insertDraftRow(base, 1);
    expect(inserted.rows.map(item => item.sort_key)).toEqual([
      1024, 2048, 3072,
    ]);
    expect(buildRowBatchPatch(inserted).reorders).toEqual([
      { row_id: 'x', expected_row_rev: 10, sort_key: 1024 },
      { row_id: 'y', expected_row_rev: 4, sort_key: 3072 },
    ]);
    expect(
      buildRowBatchPatch(deleteRow(inserted, inserted.rows[1].row_id))
    ).toEqual(emptyPatch);
  });

  it('includes pasted drafts and canonicalizes localized cells when supplied the schema', () => {
    const base = createDirtyRowsState(baseRows, 22);
    const amount = {
      field_id: 'amount',
      name: 'Сумма',
      kind: 'DECIMAL',
      nullable: true,
      has_default: false,
      type_params: { scale: 2 },
    } as const;
    const afterPaste = applyTsvPasteToRows({
      fields: [amount],
      rows: base.rows,
      startRowIndex: 2,
      cells: parseClipboardTsv('1\u00a0234,50\n2,50'),
    });
    const state = replaceDirtyRows(base, afterPaste);
    expect(state.dirtyCount).toBe(2);
    expect(
      buildRowBatchPatch(state, { fields: [amount], unique_key_field_ids: [] })
    ).toEqual({
      ...emptyPatch,
      upserts: [
        {
          row_id: 'z',
          expected_row_rev: 12,
          values_by_field_id: { amount: '1234.50' },
        },
        { sort_key: 1027, values_by_field_id: { amount: '2.50' } },
      ],
    });
  });
});
