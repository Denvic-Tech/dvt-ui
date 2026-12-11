import { useId, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { ArrowDown, ArrowUp, KeyRound, MoreHorizontal } from 'lucide-react';
import type { ClipboardEvent, MouseEvent } from 'react';
import { type TableComponents, TableVirtuoso } from 'react-virtuoso';

import {
  type MasterFormRowItem,
  type MasterFormSchemaSnapshot,
  parseClipboardTsv,
} from '@/entities/master-form';

import {
  Badge,
  Chip,
  DropdownMenu,
  DropdownMenuItem,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
} from '@/shared/ui/primitives';

import { cellText } from '../model/cellText';
import type { IssuesByRow } from '../model/issues';

import { CellEditor } from './CellEditor';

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

type RowActions = {
  insert: (index: number) => void;
  move: (rowId: string, index: number) => void;
  remove: (rowId: string) => void;
};

interface RowsTableProps {
  schema: MasterFormSchemaSnapshot;
  rows: readonly MasterFormRowItem[];
  issues: IssuesByRow;
  onlyErrors: boolean;
  disabled?: boolean;
  actions?: RowActions;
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

export function RowsTable({
  schema,
  rows,
  issues,
  onlyErrors,
  disabled = false,
  actions,
  onEdit,
  onPasteRange,
}: RowsTableProps) {
  const menuId = useId();
  const [menu, setMenu] = useState<{
    anchor: HTMLElement;
    rowId: string;
  } | null>(null);
  const menuRowIndex = menu
    ? rows.findIndex(row => row.row_id === menu.rowId)
    : -1;
  const visibleRows: IndexedRow[] = [];
  rows.forEach((row, index) => {
    if (!onlyErrors || issues.has(row.row_id)) visibleRows.push({ row, index });
  });

  const paste = (event: ClipboardEvent, index: number, fieldId?: string) => {
    if (!onPasteRange || disabled) return;
    const raw = event.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(raw) && (rows.length || !raw)) return;
    event.preventDefault();
    onPasteRange(parseClipboardTsv(raw), index, fieldId);
  };

  const openMenu = (event: MouseEvent<HTMLButtonElement>, rowId: string) =>
    setMenu({ anchor: event.currentTarget, rowId });

  const headers = () => (
    <TableRow hover={false}>
      <TableHead
        component='th'
        scope='col'
        sx={{ width: actions ? 138 : 58, bgcolor: 'background.paper' }}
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
            {actions && (
              <>
                <IconButton
                  size='xs'
                  aria-label={`Переместить строку ${index + 1} вверх`}
                  disabled={disabled || index === 0}
                  onClick={() => actions.move(row.row_id, index - 1)}
                >
                  <ArrowUp size={15} />
                </IconButton>
                <IconButton
                  size='xs'
                  aria-label={`Переместить строку ${index + 1} вниз`}
                  disabled={disabled || index === rows.length - 1}
                  onClick={() => actions.move(row.row_id, index + 1)}
                >
                  <ArrowDown size={15} />
                </IconButton>
                <IconButton
                  size='xs'
                  aria-label={`Действия со строкой ${index + 1}`}
                  aria-haspopup='menu'
                  aria-expanded={menu?.rowId === row.row_id}
                  aria-controls={
                    menu?.rowId === row.row_id ? menuId : undefined
                  }
                  disabled={disabled}
                  onClick={event => openMenu(event, row.row_id)}
                >
                  <MoreHorizontal size={17} />
                </IconButton>
              </>
            )}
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
                <Box>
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
    <>
      <Box
        sx={{
          minWidth: 0,
          '& .MuiTableContainer-root': { overflow: 'visible' },
        }}
      >
        {rows.length > 150 && visibleRows.length > 0 ? (
          <TableVirtuoso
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
                              onPaste: (event: ClipboardEvent) =>
                                paste(event, 0),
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
      {actions && (
        <DropdownMenu
          id={menuId}
          anchorEl={menu?.anchor ?? null}
          open={menuRowIndex !== -1 && !disabled}
          onClose={() => setMenu(null)}
        >
          <DropdownMenuItem
            onClick={() => menuRowIndex !== -1 && actions.insert(menuRowIndex)}
          >
            Вставить выше
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              menuRowIndex !== -1 && actions.insert(menuRowIndex + 1)
            }
          >
            Вставить ниже
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => menu && actions.remove(menu.rowId)}>
            Удалить строку
          </DropdownMenuItem>
        </DropdownMenu>
      )}
    </>
  );
}
