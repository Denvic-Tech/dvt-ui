import { useState } from 'react';

import { type MasterFormFieldSpec, validateCell } from '@/entities/master-form';

import { DropdownMenu, DropdownMenuItem, Input } from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import type { SheetCell } from '../model/sheet';

const steps: Record<string, SheetCell> = {
  ArrowLeft: { row: 0, col: -1 },
  ArrowRight: { row: 0, col: 1 },
  ArrowUp: { row: -1, col: 0 },
  ArrowDown: { row: 1, col: 0 },
};

export interface EditSession {
  cell: SheetCell;
  value: unknown;
  anchor: HTMLElement;
  typed: boolean;
  dirty: boolean;
}

interface Props {
  session: EditSession;
  field: MasterFormFieldSpec;
  label: string;
  onCommit: (step?: SheetCell) => void;
  onCancel: () => void;
}

export function SheetEditor({
  session,
  field,
  label,
  onCommit,
  onCancel,
}: Props) {
  const [value, setValue] = useState(session.value);
  const { issue, canonicalValue } = validateCell(field, value, {
    applyDefault: true,
  });
  const update = (next: unknown) => {
    session.value = next;
    session.dirty = true;
    setValue(next);
  };
  if (!session.typed && (field.kind === 'CHOICE' || field.kind === 'BOOLEAN')) {
    const options =
      field.kind === 'BOOLEAN'
        ? [true, false]
        : (field.type_params.options ?? []);
    return (
      <DropdownMenu
        open
        anchorEl={session.anchor}
        onClose={onCancel}
        disableRestoreFocus
        MenuListProps={{ 'aria-label': label }}
        PaperProps={{ sx: { maxHeight: 300 } }}
      >
        {[...(field.nullable ? [null] : []), ...options].map(option => (
          <DropdownMenuItem
            key={String(option) + typeof option}
            selected={option === canonicalValue}
            onClick={() => {
              update(option);
              onCommit();
            }}
          >
            {option === null ? 'Пусто' : cellText(option)}
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    );
  }
  const date =
    !field.type_params.time_semantics &&
    !session.typed &&
    (!issue || !cellText(value)) &&
    (field.kind === 'DATE' || field.kind === 'DATETIME');
  return (
    <div
      data-editor
      onMouseDown={event => event.stopPropagation()}
      onDoubleClick={event => event.stopPropagation()}
      onContextMenu={event => event.stopPropagation()}
    >
      <Input
        autoFocus
        type={
          date ? (field.kind === 'DATE' ? 'date' : 'datetime-local') : 'text'
        }
        error={!!issue}
        value={cellText(date && !session.dirty ? canonicalValue : value)}
        inputProps={{
          'aria-label': label,
          'aria-invalid': !!issue,
          ...(field.type_params.time_semantics
            ? { placeholder: '2026-01-05T06:00:00Z' }
            : {}),
          title: issue?.message ?? '',
          inputMode:
            field.kind === 'INT'
              ? 'numeric'
              : field.kind === 'DECIMAL'
                ? 'decimal'
                : 'text',
          ...(date ? { step: 1 } : {}),
        }}
        onFocus={event => {
          if (!date && event.target instanceof HTMLInputElement) {
            const end = event.target.value.length;
            event.target.setSelectionRange(end, end);
          }
        }}
        onChange={event => update(event.target.value)}
        onBlur={() => onCommit()}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          } else if (session.typed && !event.shiftKey && steps[event.key]) {
            event.preventDefault();
            event.stopPropagation();
            onCommit(steps[event.key]);
          } else if (event.key === 'Tab' || event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            const step = event.shiftKey ? -1 : 1;
            onCommit(
              event.key === 'Tab'
                ? { row: 0, col: step }
                : { row: step, col: 0 }
            );
          }
        }}
      />
    </div>
  );
}
