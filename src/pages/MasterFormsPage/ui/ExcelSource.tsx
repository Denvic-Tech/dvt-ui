import { useId, useRef } from 'react';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import { Box, FormControlLabel, Stack, Typography } from '@mui/material';

import type { MasterFormSchemaSnapshot } from '@/entities/master-form';

import type { ExcelInferenceResponse } from '@/shared/gatewayClient';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  Input,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/primitives';

import type { useExcelSource } from './useExcelSource';

export function ExcelSource({
  source,
  onChoose,
}: {
  source: ReturnType<typeof useExcelSource>;
  onChoose: (file: File) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const sheetId = useId();
  const { file, workbook, isLoading, ready, error } = source;
  return (
    <Stack spacing={1.5}>
      <Stack
        direction='row'
        spacing={1.5}
        alignItems='center'
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault();
          const dropped = event.dataTransfer.files[0];
          if (dropped && !isLoading) onChoose(dropped);
        }}
        sx={{
          p: 1.5,
          border: '1px dashed',
          borderColor: 'divider',
          borderRadius: 1,
        }}
      >
        <input
          hidden
          ref={fileInput}
          type='file'
          accept='.xlsx'
          aria-label='Файл Excel'
          disabled={isLoading}
          onChange={event => {
            const selected = event.target.files?.[0];
            event.target.value = '';
            if (selected) onChoose(selected);
          }}
        />
        <Button
          type='button'
          size='sm'
          variant='outline'
          startIcon={<UploadFileRoundedIcon />}
          disabled={isLoading}
          sx={{ flexShrink: 0 }}
          onClick={() => fileInput.current?.click()}
        >
          {file ? 'Заменить файл' : 'Выбрать файл'}
        </Button>
        <Box sx={{ overflowWrap: 'anywhere' }}>
          <Typography variant='body2'>
            {file?.name ?? 'или перетащите сюда файл .xlsx'}
          </Typography>
          <Typography
            variant='caption'
            color='text.secondary'
            aria-live='polite'
          >
            {isLoading
              ? 'Определяем поля и типы данных…'
              : ready && workbook
                ? `Полей — ${workbook.schema_snapshot.fields.length} · Строк — ${workbook.row_count}`
                : 'Определим заголовки и типы данных автоматически.'}
          </Typography>
        </Box>
      </Stack>
      {file && (workbook || error) && (
        <>
          <Stack direction='row' spacing={1.5} alignItems='flex-end'>
            {workbook ? (
              <Field label={<span id={sheetId}>Лист</span>}>
                <Select
                  labelId={sheetId}
                  value={source.sheet}
                  options={workbook.sheet_names.map(name => ({
                    value: name,
                    label: name,
                  }))}
                  disabled={isLoading}
                  onChange={name => {
                    source.setSheet(name);
                    source.setHeader('');
                  }}
                />
              </Field>
            ) : (
              <Input
                label='Лист'
                placeholder='Автоматически'
                disabled={isLoading}
                value={source.sheet}
                onChange={event => source.setSheet(event.target.value)}
              />
            )}
            <Input
              label='Строка заголовков'
              placeholder='Автоматически'
              type='number'
              inputProps={{ min: 1, max: 1048576 }}
              error={!source.headerValid}
              disabled={isLoading}
              value={source.header}
              onChange={event => source.setHeader(event.target.value)}
            />
            {!ready && (
              <Button
                type='button'
                variant='outline'
                disabled={isLoading || !source.headerValid}
                onClick={source.refresh}
              >
                Обновить
              </Button>
            )}
          </Stack>
          {!source.headerValid && (
            <Alert variant='warning'>
              Укажите номер строки от 1 до 1 048 576.
            </Alert>
          )}
          {ready && workbook && workbook.row_count > 0 && (
            <FormControlLabel
              label='Загрузить данные вместе с полями'
              control={
                <Checkbox
                  checked={source.includeRows}
                  onCheckedChange={source.setIncludeRows}
                />
              }
            />
          )}
        </>
      )}
      {error && <Alert variant='destructive'>{error}</Alert>}
    </Stack>
  );
}

function sampleValue(value: unknown) {
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  return value == null ? '—' : String(value);
}

export function ExcelSample({
  workbook,
  schema,
}: {
  workbook: ExcelInferenceResponse;
  schema: MasterFormSchemaSnapshot;
}) {
  if (!workbook.sample_rows.length) return null;
  return (
    <Stack spacing={1} sx={{ minWidth: 0 }}>
      <Typography variant='body2' color='text.secondary'>
        Пример данных с листа «{workbook.selected_sheet}»
      </Typography>
      <Table aria-label='Пример данных Excel'>
        <TableHeader>
          <TableRow>
            {schema.fields.map(field => (
              <TableHead key={field.field_id} sx={{ whiteSpace: 'nowrap' }}>
                {field.name || '…'}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {workbook.sample_rows.slice(0, 3).map((row, index) => (
            <TableRow key={index}>
              {schema.fields.map(field => {
                const text = sampleValue(row[field.field_id]);
                return (
                  <TableCell
                    key={field.field_id}
                    title={text}
                    sx={{
                      whiteSpace: 'nowrap',
                      maxWidth: 260,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {text}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}
