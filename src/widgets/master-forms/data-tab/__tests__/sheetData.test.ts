import { describe, expect, it } from 'vitest';

import {
  buildRowBatchPatch,
  createDirtyRowsState,
  createTableValidator,
  insertDraftRows,
  type MasterFormSchemaSnapshot,
} from '@/entities/master-form';

import {
  columnTotals,
  matchingCells,
  projectRows,
  replaceMatches,
  writeCells,
} from '../model/sheetData';

const schema: MasterFormSchemaSnapshot = {
  fields: [
    {
      field_id: 'code',
      name: 'Код',
      kind: 'STRING',
      type_params: {},
      nullable: false,
      has_default: false,
    },
    {
      field_id: 'price',
      name: 'Цена',
      kind: 'DECIMAL',
      type_params: {},
      nullable: true,
      has_default: false,
    },
  ],
  unique_key_field_ids: ['code'],
};
const rows = ['0.1', '25', '0.2'].map((price, i) => ({
  row_id: 'r' + i,
  sort_key: i + 1,
  row_rev: 3,
  values_by_field_id: { price, code: ['A.1', 'B.1', 'A.2'][i] },
}));
const base = createDirtyRowsState(rows, 4);
describe('Master Form sheet projection', () => {
  it('updates only the original visible rows after sorting and filtering, preserving persisted order', () => {
    const { numbers, rows: visible } = projectRows(
      rows,
      schema.fields,
      { fieldId: 'price', direction: 'desc' },
      new Map([['code', 'a']]),
      null
    );
    expect(numbers).toEqual([3, 1]);
    expect(columnTotals(visible, schema.fields).get('price')).toBe('Σ 0,3');
    const next = writeCells(
      base,
      schema,
      numbers,
      { row: 0, col: 1 },
      [['15'], ['16']],
      {}
    );
    expect(buildRowBatchPatch(next, schema)).toMatchObject({
      expected_data_rev: 4,
      reorders: [],
      deletes: [],
      upserts: [
        { row_id: 'r0', values_by_field_id: { price: '16' } },
        { row_id: 'r2', values_by_field_id: { price: '15' } },
      ],
    });
    expect(base.rows[0].values_by_field_id['price']).toBe('0.1');
  });
  it('matches and replaces literal text in the filtered view, allowing dollars and wildcards', () => {
    const view = projectRows(
      rows,
      schema.fields,
      null,
      new Map([['code', 'A']]),
      null
    );
    const matches = matchingCells(view.rows, schema.fields, '.1');
    const result = replaceMatches(
      base,
      schema.fields,
      view.numbers,
      matches,
      '.1',
      '$&*'
    );
    expect(result.rows[0].values_by_field_id['code']).toBe('A$&*');
    expect(result.rows[1]).toBe(base.rows[1]);
  });
  it('applies defaults only when materializing a blank tail and bulk-inserts into one gap', () => {
    const inserted = insertDraftRows(base, 1, 100, { price: '5' });
    expect(inserted.rows).toHaveLength(103);
    expect(
      inserted.rows.every(
        (row, i) => i === 0 || inserted.rows[i - 1].sort_key < row.sort_key
      )
    ).toBe(true);
    expect(buildRowBatchPatch(inserted).reorders).toEqual([]);
    const next = writeCells(
      base,
      schema,
      [1, 2, 3],
      { row: 3, col: 0 },
      [['D'], ['']],
      { price: '1' }
    );
    expect(next.rows).toHaveLength(4);
    expect(next.rows[3].values_by_field_id).toEqual({ code: 'D', price: '1' });
  });
  it('reuses validation while recalculating issue positions and key collisions', () => {
    const check = createTableValidator(schema);
    const invalid = {
      ...rows[0],
      values_by_field_id: { price: 'oops', code: 'A.2' },
    };
    expect(check([invalid, rows[2]]).issues.map(i => i.code)).toEqual([
      'INVALID_TYPE',
      'DUPLICATE_UNIQUE_KEY',
      'DUPLICATE_UNIQUE_KEY',
    ]);
    expect(check([rows[1], invalid]).issues).toMatchObject([
      { row_index: 1, code: 'INVALID_TYPE' },
    ]);
    expect(check(rows).issues).toEqual([]);
  });
  it('handles 50,000 rows without editing hidden or unrelated records', () => {
    const many = Array.from({ length: 50000 }, (_, i) => ({
      ...rows[0],
      row_id: 'r' + i,
      sort_key: i,
      values_by_field_id: { code: 'SKU' + i, price: i },
    }));
    const check = createTableValidator(schema);
    expect(check(many).issues).toEqual([]);
    const state = createDirtyRowsState(many, 12);
    const next = writeCells(
      state,
      schema,
      [50000],
      { row: 0, col: 1 },
      [['abc']],
      {}
    );
    expect(next.dirtyCount).toBe(1);
    expect(check(next.rows).issues).toMatchObject([
      { row_index: 49999, code: 'INVALID_TYPE' },
    ]);
    expect(buildRowBatchPatch(next).upserts).toHaveLength(1);
  });
});
