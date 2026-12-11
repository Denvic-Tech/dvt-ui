import { describe, expect, it } from 'vitest';

import { applyTsvPasteToRows, parseClipboardTsv } from '../tsvPaste';
import type { MasterFormRowItem } from '../types';

const fields = [{ field_id: 'a' }, { field_id: 'b' }, { field_id: 'c' }];
const rows: MasterFormRowItem[] = [
  {
    row_id: 'x',
    row_rev: 7,
    sort_key: 1024,
    values_by_field_id: { a: 'X', b: 'keep' },
  },
  {
    row_id: 'y',
    row_rev: 3,
    sort_key: 2048,
    values_by_field_id: { a: 'Y', b: 'replace' },
  },
];

describe('parseClipboardTsv', () => {
  it('parses Excel and Google Sheets line endings, quoted tabs, newlines and quotes', () => {
    expect(
      parseClipboardTsv(
        'plain\t"inside\tcell"\r\n"first\r\nsecond"\t"say ""да"""\n'
      )
    ).toEqual([
      ['plain', 'inside\tcell'],
      ['first\r\nsecond', 'say "да"'],
    ]);
  });

  it('keeps blank cells and interior blank rows and fills out a rectangular range', () => {
    expect(parseClipboardTsv('a\t\t\nb\n\nc\td\n')).toEqual([
      ['a', '', ''],
      ['b', '', ''],
      ['', '', ''],
      ['c', 'd', ''],
    ]);
    expect(parseClipboardTsv('a\t\r\n')).toEqual([['a', '']]);
    expect(parseClipboardTsv('a\tb\r')).toEqual([['a', 'b']]);
    expect(parseClipboardTsv('""')).toEqual([['']]);
    expect(parseClipboardTsv('')).toEqual([]);
  });

  it('keeps quotes inside an unquoted text cell', () => {
    expect(parseClipboardTsv('Some "text"\tnext')).toEqual([
      ['Some "text"', 'next'],
    ]);
  });
});

describe('applyTsvPasteToRows', () => {
  it('overlays existing cells, clips excess columns, and appends drafts past the bottom', () => {
    const result = applyTsvPasteToRows({
      fields,
      rows,
      startRowIndex: 1,
      startFieldId: 'b',
      cells: parseClipboardTsv(
        '\tfirst C\tignored\n1,20\tsecond C\n3,40\tthird C\n'
      ),
    });

    expect(result[0]).toBe(rows[0]);
    expect(result[1]).toEqual({
      ...rows[1],
      values_by_field_id: { a: 'Y', b: '', c: 'first C' },
    });
    expect(rows[1].values_by_field_id).toEqual({ a: 'Y', b: 'replace' });
    expect(result.slice(2)).toMatchObject([
      {
        row_rev: 0,
        sort_key: 3072,
        values_by_field_id: { b: '1,20', c: 'second C' },
      },
      {
        row_rev: 0,
        sort_key: 4096,
        values_by_field_id: { b: '3,40', c: 'third C' },
      },
    ]);
    expect(new Set(result.map(row => row.row_id)).size).toBe(4);
  });

  it('appends at the first field when pasting below the table', () => {
    const result = applyTsvPasteToRows({
      fields,
      rows,
      startRowIndex: 4,
      cells: [['append']],
    });
    expect(result).toHaveLength(3);
    expect(result[2].values_by_field_id).toEqual({ a: 'append' });
  });

  it('preserves the rows when the clipboard or target produces no edits', () => {
    expect(
      applyTsvPasteToRows({ fields, rows, startRowIndex: 0, cells: [['X']] })
    ).toBe(rows);
    expect(
      applyTsvPasteToRows({ fields, rows, startRowIndex: 0, cells: [] })
    ).toBe(rows);
    expect(
      applyTsvPasteToRows({
        fields,
        rows,
        startRowIndex: 0,
        startFieldId: 'removed',
        cells: [['X']],
      })
    ).toBe(rows);
  });
});
