import { useLayoutEffect, useRef, useState } from 'react';

import type { MasterFormFieldSpec } from '@/entities/master-form';

import { clamp, type SheetCell } from '../model/sheet';

export const ROW_HEIGHT = 30;
export const HEADER_HEIGHT = 46;
export const GUTTER = 58;
const MIN_WIDTH = 96;
const DEFAULT_WIDTH = 148;
const MAX_WIDTH = 720;
const BUFFER = 5;

function defaultWidth(field: MasterFormFieldSpec) {
  const kind = field.kind;
  const width = kind === 'STRING' || kind === 'DATETIME' ? 192 : DEFAULT_WIDTH;
  return Math.max(width, Math.min(300, field.name.length * 8 + 76));
}

export function useSheetViewport(
  fields: MasterFormFieldSpec[],
  rowCount: number,
  pinned: number,
  active: SheetCell,
  hasTotals: boolean
) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 980, height: 420 });
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const [widths, setWidths] = useState(new Map<string, number>());
  const resize = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth && element.clientHeight) {
        setSize({ width: element.clientWidth, height: element.clientHeight });
      }
    };
    measure();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      resize.current?.();
    };
  }, []);

  const resizeColumn = (
    fieldId: string,
    startWidth: number,
    startX: number
  ) => {
    const move = (event: MouseEvent) => {
      const width = Math.max(
        MIN_WIDTH,
        Math.min(MAX_WIDTH, startWidth + event.clientX - startX)
      );
      setWidths(current => new Map(current).set(fieldId, width));
    };
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      window.removeEventListener('blur', stop);
      resize.current = null;
    };
    resize.current?.();
    resize.current = stop;
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    window.addEventListener('blur', stop);
  };

  const footerHeight = hasTotals ? ROW_HEIGHT : 0;
  const bodyHeight = size.height - HEADER_HEIGHT - footerHeight;
  const page = Math.max(1, Math.ceil(bodyHeight / ROW_HEIGHT));
  const first = clamp(Math.floor(scroll.top / ROW_HEIGHT), rowCount - page);
  const rowIndices: number[] = [];
  for (
    let i = Math.max(0, first - BUFFER);
    i < Math.min(rowCount, first + page + BUFFER);
    i++
  )
    rowIndices.push(i);
  // Keep aria-activedescendant and the live editor mounted during scrolling.
  if (active.row < rowCount && !rowIndices.includes(active.row))
    rowIndices.push(active.row);

  let total = GUTTER;
  let frozen = GUTTER;
  const columns = fields.map((field, col) => {
    const width = widths.get(field.field_id) ?? defaultWidth(field);
    const left = total;
    total += width;
    // Always leave room to scroll to an unpinned column on narrow screens.
    const sticky = col < pinned && total <= size.width - MIN_WIDTH;
    if (sticky) frozen = total;
    return { field, col, width, left, sticky };
  });

  let end = GUTTER;
  const visibleColumns = columns.flatMap(column => {
    const { left, width, sticky, col } = column;
    if (
      !sticky &&
      col !== active.col &&
      (left + width < scroll.left - 200 ||
        left > scroll.left + size.width + 200)
    )
      return [];
    const style = {
      width,
      marginLeft: left - end,
      ...(sticky ? { position: 'sticky' as const, left, zIndex: 2 } : {}),
    };
    end = left + width;
    return [{ ...column, style }];
  });

  // Keep spare cells out of the editable column model. Fill the remainder
  // exactly on narrow schemas, and leave a short tail after wide schemas.
  const remainder = size.width - total;
  const spareWidth = remainder >= MIN_WIDTH ? remainder : 2 * DEFAULT_WIDTH;
  const spareCount = Math.max(1, Math.round(spareWidth / DEFAULT_WIDTH));
  const spareColumns =
    end === total
      ? Array.from({ length: spareCount }, (_, index) => fields.length + index)
      : [];

  const update = () => {
    const element = ref.current;
    if (!element) return;
    const top = Math.floor(element.scrollTop / ROW_HEIGHT) * ROW_HEIGHT;
    const left = Math.floor(element.scrollLeft / 100) * 100;
    setScroll(current =>
      current.top === top && current.left === left ? current : { top, left }
    );
  };

  const reveal = ({ row, col }: SheetCell) => {
    const element = ref.current;
    const column = columns[col];
    if (!element || !column) return;
    // A search bar can resize the viewport before ResizeObserver has fired.
    const height = element.clientHeight
      ? element.clientHeight - HEADER_HEIGHT - footerHeight
      : bodyHeight;
    const y = row * ROW_HEIGHT;
    if (y < element.scrollTop) element.scrollTop = y;
    else if (y + ROW_HEIGHT > element.scrollTop + height)
      element.scrollTop = y + ROW_HEIGHT - height;
    if (!column.sticky) {
      const { left, width } = column;
      if (left < element.scrollLeft + frozen || width > size.width - frozen)
        element.scrollLeft = left - frozen;
      else if (left + width > element.scrollLeft + size.width)
        element.scrollLeft = left + width - size.width;
    }
    update();
  };

  return {
    ref,
    page,
    rowIndices,
    visibleColumns,
    footerHeight,
    total: total + spareWidth,
    spareColumns,
    spareCount,
    update,
    reveal,
    resizeColumn,
  };
}
