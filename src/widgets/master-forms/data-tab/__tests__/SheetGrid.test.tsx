import { createRef } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  type MasterFormSchemaSnapshot,
  parseClipboardTsv,
  validateTableRows,
} from '@/entities/master-form';

import {
  columnLetter,
  fillCells,
  fillTarget,
  pasteCells,
  type SheetHandle,
  type SheetProps,
  toTsv,
} from '../model/sheet';
import { RowsTable } from '../ui/RowsTable';
import { HEADER_HEIGHT, ROW_HEIGHT } from '../ui/useSheetViewport';

const defaults = { nullable: false, has_default: false, type_params: {} };
const schema: MasterFormSchemaSnapshot = {
  fields: [
    { ...defaults, field_id: 'name', name: 'Товар', kind: 'STRING' },
    { ...defaults, field_id: 'price', name: 'Цена', kind: 'DECIMAL' },
    {
      ...defaults,
      field_id: 'type',
      name: 'Тип',
      kind: 'CHOICE',
      type_params: { options: ['Напитки', 'Еда'] },
    },
    { ...defaults, field_id: 'available', name: 'На складе', kind: 'BOOLEAN' },
    { ...defaults, field_id: 'date', name: 'Дата', kind: 'DATE' },
  ],
  unique_key_field_ids: ['name'],
};
const rows = ['Чай', 'Кофе', 'Молоко'].map((name, i) => ({
  row_id: 'id' + i,
  sort_key: i,
  row_rev: 1,
  values_by_field_id: {
    name,
    price: i + 1,
    type: 'Напитки',
    available: true,
    date: '2026-12-14',
  },
}));
function mount(options: Partial<SheetProps> = {}, readOnly = false) {
  const sheetRef = createRef<SheetHandle>();
  const onWrite = vi.fn();
  const onSelection = vi.fn();
  render(
    <RowsTable
      schema={schema}
      rows={rows}
      issues={new Map()}
      sheetRef={sheetRef}
      onSelection={onSelection}
      {...(!readOnly ? { onWrite } : {})}
      {...options}
    />
  );
  return { grid: screen.getByRole('grid'), sheetRef, onWrite, onSelection };
}
function cell(name: string, number = 1) {
  return screen.getByRole('gridcell', { name: name + ', строка ' + number });
}

describe('Master form sheet', () => {
  it('keeps the pasted day and detects duplicate offset keys across midnight', () => {
    const dates: MasterFormSchemaSnapshot = {
      fields: [
        { ...defaults, field_id: 'day', name: 'Дата', kind: 'DATE' },
        {
          ...defaults,
          field_id: 'ts',
          name: 'Момент',
          kind: 'DATETIME',
          type_params: { time_semantics: 'instant_v1' },
        },
      ],
      unique_key_field_ids: ['ts'],
    };
    const { grid, onWrite } = mount({ schema: dates, rows: [] });
    fireEvent.mouseDown(cell('Дата'));
    fireEvent.mouseUp(window);
    fireEvent.paste(grid, {
      clipboardData: {
        getData: () =>
          '2026-01-05\t2026-01-05T00:30:00+03:00\r\n2026-01-04\t2026-01-04T21:30:00Z',
      },
    });
    const pasted: string[][] = onWrite.mock.calls[0][1];
    const { canonicalRows, issues } = validateTableRows(
      dates,
      pasted.map(([day, ts]) => ({ values_by_field_id: { day, ts } }))
    );
    expect(canonicalRows).toEqual([
      { day: '2026-01-05', ts: '2026-01-04T21:30:00Z' },
      { day: '2026-01-04', ts: '2026-01-04T21:30:00Z' },
    ]);
    expect(issues.map(issue => issue.code)).toEqual([
      'DUPLICATE_UNIQUE_KEY',
      'DUPLICATE_UNIQUE_KEY',
    ]);
  });

  it('selects without opening an input, edits on F2, preserves invalid text, and cancels typing', () => {
    const { grid, onWrite } = mount();
    fireEvent.mouseDown(cell('Цена'));
    fireEvent.mouseUp(window);
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.keyDown(grid, { key: 'F2' });
    const editor = screen.getByRole('textbox');
    expect(editor).toHaveValue('1');
    fireEvent.change(editor, { target: { value: '12abc' } });
    expect(editor).toHaveAttribute('aria-invalid', 'true');
    expect(onWrite).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 0, col: 1 }, [
      ['12abc'],
    ]);
    expect(cell('Цена', 2)).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(grid, { key: '2' });
    expect(screen.getByRole('textbox')).toHaveValue('2');
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onWrite).toHaveBeenCalledOnce();
    expect(grid).toHaveFocus();
  });

  it('only appends explicitly edited data, even when starting several blank rows down', () => {
    const { grid, onWrite } = mount({ rows: [] });
    fireEvent.doubleClick(cell('Товар', 8));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' });
    fireEvent.keyDown(grid, { key: 'Delete' });
    expect(onWrite).not.toHaveBeenCalled();
    fireEvent.doubleClick(cell('Товар', 8));
    const editor = screen.getByRole('textbox');
    fireEvent.change(editor, { target: { value: 'Мята' } });
    fireEvent.keyDown(editor, { key: 'Tab' });
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 0, col: 0 }, [
      ['Мята'],
    ]);
    expect(cell('Цена')).toHaveAttribute('aria-selected', 'true');
  });

  it('fills unused space with disabled cells outside the selectable schema', () => {
    const { grid, onWrite, onSelection } = mount({
      schema: { fields: schema.fields.slice(0, 1), unique_key_field_ids: [] },
      totals: new Map([['name', '3']]),
    });
    const heading = screen.getByRole('columnheader', { name: 'B' });
    expect(heading).toHaveAttribute('aria-disabled', 'true');
    const first = cell('Товар');
    const spare = first.nextElementSibling!;
    expect(spare).toHaveAttribute('aria-disabled', 'true');
    expect(spare).toHaveAttribute('aria-colindex', '3');
    expect(spare).toBeEmptyDOMElement();
    expect(
      screen.getByRole('rowheader', { name: 'Итог' }).parentElement!
        .childElementCount
    ).toBe(first.parentElement!.childElementCount);
    fireEvent.mouseDown(heading);
    fireEvent.mouseDown(spare);
    fireEvent.doubleClick(spare);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(onSelection).not.toHaveBeenCalled();
    expect(onWrite).not.toHaveBeenCalled();
    fireEvent.keyDown(grid, { key: 'End' });
    expect(first).toHaveAttribute('data-active');
    fireEvent.paste(grid, {
      clipboardData: { getData: () => 'Чай\tКофе' },
    });
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 0, col: 0 }, [
      ['Чай'],
    ]);
  });

  it('numbers blank rows after the original data when filtering the sheet', () => {
    mount({ rows: [rows[1]], rowNumbers: [2], sourceRowCount: rows.length });
    expect(cell('Товар', 2)).toHaveTextContent('Кофе');
    expect(cell('Товар', 4)).toHaveTextContent(/^$/);
  });

  it('uses a single matrix per mouse selection, clipboard operation and keyboard extension', () => {
    const { grid, onWrite } = mount();
    fireEvent.mouseDown(cell('Цена', 2));
    fireEvent.mouseEnter(cell('Товар'));
    fireEvent.mouseUp(window);
    const setData = vi.fn();
    fireEvent.copy(grid, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith('text/plain', 'Чай\t1\r\nКофе\t2');
    fireEvent.paste(grid, {
      clipboardData: { getData: () => 'Лимон\t3\r\nСок\t4\r\n' },
    });
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 0, col: 0 }, [
      ['Лимон', '3'],
      ['Сок', '4'],
    ]);
    fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true });
    fireEvent.cut(grid, { clipboardData: { setData } });
    expect(onWrite).toHaveBeenLastCalledWith({ row: 0, col: 0 }, [
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it('fills a range with a drag and changes selected rows using the context menu', () => {
    const onInsert = vi.fn();
    const onDelete = vi.fn();
    const { onWrite } = mount({ onInsert, onDelete });
    fireEvent.mouseDown(screen.getByLabelText('Заполнить диапазон'));
    fireEvent.mouseEnter(cell('Товар', 3));
    fireEvent.mouseUp(window);
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 1, col: 0 }, [
      ['Чай'],
      ['Чай'],
    ]);
    fireEvent.contextMenu(cell('Товар', 2));
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Удалить строки (3)' })
    );
    expect(onDelete).toHaveBeenCalledWith(0, 3);
    const head = screen.getAllByRole('rowheader');
    fireEvent.mouseDown(head[1]);
    fireEvent.mouseEnter(head[2]);
    fireEvent.mouseUp(window);
    fireEvent.contextMenu(head[2]);
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Вставить ниже (2)' })
    );
    expect(onInsert).toHaveBeenCalledWith(3, 2);
  });

  it('allows choosing values, toggling booleans, and editing a date', () => {
    const { grid, onWrite } = mount();
    fireEvent.doubleClick(cell('Тип'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Еда' }));
    expect(onWrite).toHaveBeenCalledExactlyOnceWith({ row: 0, col: 2 }, [
      ['Еда'],
    ]);
    fireEvent.mouseDown(cell('На складе'));
    fireEvent.mouseUp(window);
    fireEvent.keyDown(grid, { key: ' ' });
    expect(onWrite).toHaveBeenLastCalledWith({ row: 0, col: 3 }, [[false]]);
    fireEvent.doubleClick(cell('Дата'));
    const input = screen.getByLabelText('Дата, строка 1', {
      selector: 'input',
    });
    expect(input).toHaveAttribute('type', 'date');
    fireEvent.change(input, { target: { value: '2026-12-15' } });
    fireEvent.blur(input);
    expect(onWrite).toHaveBeenLastCalledWith({ row: 0, col: 4 }, [
      ['2026-12-15'],
    ]);
  });

  it('renders a bounded window of 50k rows, reveals errors, and resizes pinned columns', () => {
    const large = Array.from({ length: 50000 }, (_, i) => ({
      ...rows[0],
      row_id: 'r' + i,
    }));
    const issues = new Map([
      [
        'r49999',
        [
          {
            row_index: 49999,
            field_id: 'price',
            code: 'INVALID_TYPE',
            message: 'Ошибка числа',
          },
        ],
      ],
    ]);
    const { sheetRef, grid } = mount({ rows: large, issues, pinned: 1 });
    expect(grid.querySelectorAll('[role=row]').length).toBeLessThan(40);
    act(() => sheetRef.current?.select({ row: 49999, col: 1 }));
    expect(cell('Цена', 50000)).toHaveAttribute('aria-invalid', 'true');
    expect(cell('Цена', 50000)).toHaveAttribute('data-active');
    expect(grid.scrollTop).toBeGreaterThan(1000000);
    const header = screen.getByRole('columnheader', { name: 'Товар' });
    expect(header.style.position).toBe('sticky');
    const previous = parseInt(header.style.width);
    fireEvent.mouseDown(
      screen.getByRole('separator', { name: 'Ширина столбца Товар' }),
      { clientX: 100 }
    );
    fireEvent.mouseMove(window, { clientX: 140 });
    fireEvent.mouseUp(window);
    expect(parseInt(header.style.width)).toBe(previous + 40);
  });

  it('keeps read-only totals aligned with resized and virtualized columns, clear of the active cell', () => {
    const fields = Array.from({ length: 30 }, (_, i) => ({
      ...schema.fields[1],
      field_id: 'price' + i,
      name: 'Цена ' + i,
    }));
    const totals = new Map([
      ['price0', '42'],
      ['price29', '58'],
    ]);
    const { grid, onWrite, onSelection, sheetRef } = mount({
      schema: { fields, unique_key_field_ids: [] },
      totals,
      pinned: 1,
    });
    const footer = screen.getByRole('rowheader', {
      name: 'Итог',
    }).parentElement!;
    expect(footer).toHaveStyle({ position: 'sticky', bottom: '0px' });
    expect(footer.getAttribute('aria-rowindex')).toBe(
      grid.getAttribute('aria-rowcount')
    );
    const pinned = within(footer).getByText('42').parentElement!;
    expect(pinned).toHaveAttribute('aria-readonly', 'true');
    expect(pinned.style.position).toBe('sticky');
    expect(within(footer).queryByText('58')).toBeNull();
    fireEvent.mouseDown(pinned);
    fireEvent.mouseUp(window);
    fireEvent.doubleClick(pinned);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(onSelection).not.toHaveBeenCalled();
    expect(onWrite).not.toHaveBeenCalled();

    const width = parseInt(pinned.style.width);
    fireEvent.mouseDown(
      screen.getByRole('separator', { name: 'Ширина столбца Цена 0' }),
      { clientX: 100 }
    );
    fireEvent.mouseMove(window, { clientX: 150 });
    fireEvent.mouseUp(window);
    expect(parseInt(pinned.style.width)).toBe(width + 50);
    act(() => sheetRef.current?.select({ row: 25, col: 29 }));
    expect(grid.scrollTop).toBe(
      HEADER_HEIGHT + 26 * ROW_HEIGHT + ROW_HEIGHT - 420
    );
    expect(grid.scrollLeft).toBeGreaterThan(0);
    const last = within(footer).getByText('58').parentElement!;
    const active = cell('Цена 29', 26);
    expect(last.style.marginLeft).toBe(active.style.marginLeft);
    expect(last.style.width).toBe(active.style.width);
    expect(pinned.style.left).toBe(cell('Цена 0', 26).style.left);
    expect(footer.querySelector('[aria-selected]')).toBeNull();
  });

  it('permits copying in read-only snapshots without edit controls', () => {
    const { grid } = mount({}, true);
    fireEvent.doubleClick(cell('Товар'));
    fireEvent.keyDown(grid, { key: 'F2' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText('Заполнить диапазон')).toBeNull();
    const setData = vi.fn();
    fireEvent.copy(grid, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith('text/plain', 'Чай');
  });
});

describe('Sheet ranges', () => {
  it('quotes spreadsheet text and tiles a paste without crossing the schema boundary', () => {
    const source = [
      ['Печенье\tБулка', 'Мёд "липа"'],
      ['Чай\nКофе', '4'],
    ];
    expect(parseClipboardTsv(toTsv(source))).toEqual(source);
    const area = { left: 1, right: 2, top: 10, bottom: 11 };
    expect(pasteCells('2', area, 3)).toEqual([
      ['2', '2'],
      ['2', '2'],
    ]);
    expect(pasteCells('1\t2\t3', area, 3)).toEqual([['1', '2']]);
    expect(columnLetter(26)).toBe('AA');
  });
  it('repeats the nearest edge of a pattern when dragging left or up', () => {
    const area = { left: 3, right: 4, top: 3, bottom: 4 };
    const read = (row: number, col: number) => 10 * row + col;
    expect(
      fillCells(area, fillTarget(area, { row: 0, col: 4 })!, read)
    ).toEqual([
      [43, 44],
      [33, 34],
      [43, 44],
    ]);
    expect(
      fillCells(area, fillTarget(area, { row: 3, col: 0 })!, read)
    ).toEqual([
      [34, 33, 34],
      [44, 43, 44],
    ]);
  });
});
