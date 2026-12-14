import { useEffect, useRef } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { KeyRound } from 'lucide-react';
import type { ClipboardEvent } from 'react';
import {
  type TableComponents,
  TableVirtuoso,
  type TableVirtuosoHandle,
} from 'react-virtuoso';

import {
  type MasterFormRowItem,
  parseClipboardTsv,
} from '@/entities/master-form';

import {
  Badge,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
} from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import type { SheetProps } from '../model/sheet';

import { CellEditor } from './CellEditor';
import { SheetGrid } from './SheetGrid';

export type { SheetCell, SheetHandle, SheetSelection } from '../model/sheet';

interface IndexedRow {
  row: MasterFormRowItem;
  index: number;
}

const virtualComponents: TableComponents<IndexedRow> = {
  Table: ({ children, style }) => (
    <Table
      {...(style ? { style } : {})}
      sx={{
        borderCollapse: 'separate',
        tableLayout: 'fixed',
        '& tbody tr:hover': { bgcolor: 'action.hover' },
      }}
    >
      {children}
    </Table>
  ),
};

const issueStyle = {
  bgcolor: (theme: Theme) => alpha(theme.palette.error.main, 0.08),
};

interface RowsTableProps extends SheetProps {
  onlyErrors?: boolean;
  jumpTo?: { rowId: string; fieldId: string | null } | null;
  onEdit?: (rowId: string, fieldId: string, value: unknown) => void;
  onPasteRange?: (
    cells: string[][],
    rowIndex: number,
    fieldId?: string
  ) => void;
}

export function RowErrorFilter({
  count,
  enabled,
  onToggle,
}: {
  count: number;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Chip
      aria-pressed={enabled}
      variant={enabled ? 'destructive' : 'outline'}
      onClick={onToggle}
    >
      Только строки с ошибками ({count})
    </Chip>
  );
}

export function RowsTable(props: RowsTableProps) {
  return props.sheetRef || props.onWrite || props.selection || props.totals ? (
    <SheetGrid {...props} />
  ) : (
    <PreviewTable {...props} />
  );
}

function PreviewTable({
  schema,
  rows,
  issues,
  onlyErrors,
  jumpTo,
  disabled = false,
  onEdit,
  onPasteRange,
}: RowsTableProps) {
  const virtuoso = useRef<TableVirtuosoHandle>(null);
  const lastFocused = useRef<typeof jumpTo>(null);
  const visibleRows: IndexedRow[] = [];
  rows.forEach((row, index) => {
    if (!onlyErrors || issues.has(row.row_id)) visibleRows.push({ row, index });
  });

  const targetIndex = jumpTo
    ? visibleRows.findIndex(item => item.row.row_id === jumpTo.rowId)
    : -1;
  useEffect(() => {
    if (jumpTo && targetIndex >= 0 && lastFocused.current !== jumpTo)
      virtuoso.current?.scrollToIndex({ index: targetIndex, align: 'center' });
  }, [jumpTo, targetIndex]);
  const focusCell = (element: HTMLDivElement | null) => {
    if (!element || !jumpTo || lastFocused.current === jumpTo) return;
    const input = element.querySelector<HTMLElement>(
      '[role="combobox"], input'
    );
    if (!input) return;
    lastFocused.current = jumpTo;
    input.focus({ preventScroll: true });
    input.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  };

  const paste = (event: ClipboardEvent, index: number, fieldId?: string) => {
    if (!onPasteRange || disabled) return;
    const raw = event.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(raw) && (rows.length || !raw)) return;
    event.preventDefault();
    onPasteRange(parseClipboardTsv(raw), index, fieldId);
  };

  const headers = () => (
    <TableRow hover={false}>
      <TableHead
        component='th'
        scope='col'
        sx={{ width: 58, bgcolor: 'background.paper' }}
      >
        #
      </TableHead>
      {schema.fields.map(field => {
        const isKey = schema.unique_key_field_ids.includes(field.field_id);
        return (
          <TableHead
            key={field.field_id}
            component='th'
            scope='col'
            sx={{ minWidth: 168, width: 168, bgcolor: 'background.paper' }}
          >
            <Stack direction='row' gap={0.75} alignItems='center'>
              <Tooltip title={field.description ?? ''} describeChild>
                <Typography
                  component='span'
                  variant='body2'
                  color='text.primary'
                >
                  {field.name}
                </Typography>
              </Tooltip>
              {!field.nullable && (
                <Typography
                  component='span'
                  color='error.main'
                  aria-label='Обязательное поле'
                >
                  *
                </Typography>
              )}
              {isKey && (
                <Tooltip title='Уникальный ключ'>
                  <Box component='span' sx={{ display: 'inline-flex' }}>
                    <KeyRound aria-label='Уникальный ключ' size={13} />
                  </Box>
                </Tooltip>
              )}
              <Badge>{field.kind}</Badge>
            </Stack>
          </TableHead>
        );
      })}
    </TableRow>
  );

  const rowCells = ({ row, index }: IndexedRow) => {
    const rowIssues = issues.get(row.row_id) ?? [];
    const rowMessage = rowIssues
      .filter(issue => !issue.field_id)
      .map(issue => issue.message)
      .join('\n');
    return (
      <>
        <TableCell sx={{ px: 1, ...(rowMessage ? issueStyle : {}) }}>
          <Stack direction='row' gap={0.25} alignItems='center'>
            <Tooltip title={rowMessage} describeChild>
              <Typography
                component='span'
                variant='caption'
                color={rowMessage ? 'error.main' : 'text.secondary'}
                sx={{ minWidth: 26 }}
              >
                {index + 1}
              </Typography>
            </Tooltip>
          </Stack>
        </TableCell>
        {schema.fields.map(field => {
          const message = rowIssues
            .filter(issue => issue.field_id === field.field_id)
            .map(issue => issue.message)
            .join('\n');
          const value = Object.prototype.hasOwnProperty.call(
            row.values_by_field_id,
            field.field_id
          )
            ? row.values_by_field_id[field.field_id]
            : undefined;
          return (
            <TableCell
              key={field.field_id}
              sx={{ px: 0.75, py: 0.5, ...(message ? issueStyle : {}) }}
              onPaste={event => paste(event, index, field.field_id)}
            >
              <Tooltip title={message} describeChild>
                <Box
                  ref={
                    jumpTo &&
                    row.row_id === jumpTo.rowId &&
                    field.field_id ===
                      (jumpTo.fieldId ?? schema.fields[0]?.field_id)
                      ? focusCell
                      : null
                  }
                >
                  {onEdit ? (
                    <CellEditor
                      disabled={disabled}
                      field={field}
                      invalid={Boolean(message)}
                      label={`${field.name}, строка ${index + 1}`}
                      value={value}
                      onChange={next =>
                        onEdit(row.row_id, field.field_id, next)
                      }
                    />
                  ) : (
                    <Typography
                      variant='body2'
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      {cellText(value) || '—'}
                    </Typography>
                  )}
                </Box>
              </Tooltip>
            </TableCell>
          );
        })}
      </>
    );
  };

  return (
    <Box
      sx={{
        minWidth: 0,
        '& .MuiTableContainer-root': { overflow: 'visible' },
      }}
    >
      {rows.length > 150 && visibleRows.length > 0 ? (
        <TableVirtuoso
          ref={virtuoso}
          data={visibleRows}
          components={virtualComponents}
          computeItemKey={(_index, { row }) => row.row_id}
          fixedHeaderContent={headers}
          itemContent={(_index, item) => rowCells(item)}
          style={{ height: 'min(52vh, 600px)' }}
        />
      ) : (
        <Box sx={{ maxHeight: 'min(52vh, 600px)', overflow: 'auto' }}>
          <Table stickyHeader>
            <TableHeader>{headers()}</TableHeader>
            <TableBody>
              {visibleRows.map(item => (
                <TableRow key={item.row.row_id}>{rowCells(item)}</TableRow>
              ))}
              {visibleRows.length === 0 && (
                <TableRow hover={false}>
                  <TableCell colSpan={schema.fields.length + 1}>
                    <Box
                      {...(!rows.length && onPasteRange && !disabled
                        ? {
                            tabIndex: 0,
                            onPaste: (event: ClipboardEvent) => paste(event, 0),
                          }
                        : {})}
                      sx={{ py: 2, textAlign: 'center' }}
                    >
                      <Typography variant='body2' color='text.secondary'>
                        {onlyErrors && rows.length
                          ? 'Нет строк с ошибками'
                          : 'Нет строк'}
                      </Typography>
                      {!rows.length && onPasteRange && !disabled && (
                        <Typography variant='caption' color='text.secondary'>
                          Можно вставить диапазон ячеек из Excel через Ctrl+V
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
      )}
    </Box>
  );
}
