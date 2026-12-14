import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from '@/shared/ui/primitives';

import type { SheetProps } from '../model/sheet';

import type { useSheetActions } from './useSheetActions';

interface Props {
  sheet: SheetProps;
  actions: ReturnType<typeof useSheetActions>;
  position: { top: number; left: number };
  onClose: () => void;
}

export function SheetMenu({ sheet, actions, position, onClose }: Props) {
  const { area, editable, clipboard, clear, select } = actions;
  const { onInsert, onMove, onDelete, onPin, rows, pinned } = sheet;
  const { top, bottom, left, right } = area;
  const count = bottom - top + 1;
  const stored = Math.max(0, Math.min(rows.length, bottom + 1) - top);
  const insert = (at: number) => {
    const row = Math.min(rows.length, at);
    onInsert?.(row, count);
    select({ row, col: left }, { row: row + count - 1, col: right });
  };
  const move = (to: number) => {
    onMove?.(top, to);
    select({ row: to, col: left }, { row: to, col: right });
  };
  return (
    <DropdownMenu
      open
      anchorReference='anchorPosition'
      anchorPosition={position}
      onClose={onClose}
    >
      <DropdownMenuItem onClick={() => void clipboard('copy')}>
        Копировать <DropdownMenuShortcut>Ctrl+C</DropdownMenuShortcut>
      </DropdownMenuItem>
      {editable && (
        <DropdownMenuItem onClick={() => void clipboard('cut')}>
          Вырезать <DropdownMenuShortcut>Ctrl+X</DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      {editable && (
        <DropdownMenuItem onClick={() => void clipboard('paste')}>
          Вставить <DropdownMenuShortcut>Ctrl+V</DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      {editable && (
        <DropdownMenuItem onClick={clear}>
          Очистить ячейки <DropdownMenuShortcut>Del</DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      {editable && (onInsert || onDelete || onMove) && (
        <DropdownMenuSeparator />
      )}
      {editable && onInsert && (
        <DropdownMenuItem onClick={() => insert(top)}>
          Вставить выше ({count})
        </DropdownMenuItem>
      )}
      {editable && onInsert && (
        <DropdownMenuItem onClick={() => insert(bottom + 1)}>
          Вставить ниже ({count})
        </DropdownMenuItem>
      )}
      {editable && onMove && count === 1 && stored === 1 && (
        <DropdownMenuItem disabled={top === 0} onClick={() => move(top - 1)}>
          Переместить строку вверх
        </DropdownMenuItem>
      )}
      {editable && onMove && count === 1 && stored === 1 && (
        <DropdownMenuItem
          disabled={top === rows.length - 1}
          onClick={() => move(top + 1)}
        >
          Переместить строку вниз
        </DropdownMenuItem>
      )}
      {editable && onDelete && stored > 0 && (
        <DropdownMenuItem
          sx={{ color: 'error.main' }}
          onClick={() => {
            onDelete(top, stored);
            select({ row: top, col: left });
          }}
        >
          Удалить {stored === 1 ? 'строку' : 'строки (' + stored + ')'}
        </DropdownMenuItem>
      )}
      {onPin && <DropdownMenuSeparator />}
      {onPin && (
        <DropdownMenuItem onClick={() => onPin(right + 1)}>
          Закрепить до этого столбца
        </DropdownMenuItem>
      )}
      {onPin && !!pinned && (
        <DropdownMenuItem onClick={() => onPin(0)}>
          Снять закрепление
        </DropdownMenuItem>
      )}
    </DropdownMenu>
  );
}
