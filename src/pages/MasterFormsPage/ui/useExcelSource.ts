import { useEffect, useRef, useState } from 'react';

import { readSchemaSnapshot } from '@/widgets/master-forms/fields-tab/model/schema';
import { describeSchemaSaveError } from '@/widgets/master-forms/fields-tab/model/schemaSaveError';

import {
  type MasterFormSchemaSnapshot,
  useInferMasterFormExcelMutation,
} from '@/entities/master-form';

import type { ExcelInferenceResponse } from '@/shared/gatewayClient';
import type { ApiErrorPayload } from '@/shared/lib/errors';

export function creationError(error: unknown, fallback: string, headerRow = 0) {
  const payload = error as ApiErrorPayload | null;
  const raw = payload?.meta?.['raw'] as ApiErrorPayload | undefined;
  const code = raw?.code || payload?.code;
  if (
    code === 'MASTER_FORMS_004' ||
    payload?.name === 'MASTER_FORM_DUPLICATE_NAME'
  )
    return 'Форма с таким названием уже есть. Выберите другое название.';
  if (code === 'MASTER_FORMS_012' || payload?.status === 413)
    return 'Превышен лимит размера файла или количества строк. Уменьшите таблицу и повторите загрузку.';
  const details = describeSchemaSaveError(error, true);
  if ('issues' in details && details.issues.length) {
    return (
      'Проверьте данные Excel и правила полей. ' +
      details.issues
        .map(
          issue =>
            `Строка ${issue.rowNumber + headerRow + 1}${issue.field ? `, поле «${issue.field}»` : ''} — ${issue.message}.`
        )
        .join(' ')
    );
  }
  const message = raw?.message || payload?.message;
  if (message && /[а-яё]/i.test(message)) return message;
  if (code === 'MASTER_FORMS_013' && message) {
    const cell = /cell ([A-Z]+[0-9]+)/i.exec(message)?.[1];
    if (cell && /formula/i.test(message))
      return (
        'В ячейке ' +
        cell +
        ' есть формула. Скопируйте данные в Excel, вставьте их как значения и загрузите файл снова.'
      );
    if (cell)
      return 'Исправьте ошибку в ячейке ' + cell + ' и загрузите файл снова.';
    if (message.includes('header row is empty'))
      return 'Строка заголовков пуста. Выберите строку с названиями столбцов.';
  }
  if (code === 'MASTER_FORMS_013')
    return 'Не удалось прочитать лист Excel. Проверьте формат .xlsx и строку заголовков.';
  if (code === 'MASTER_FORMS_007')
    return 'Проверьте названия полей, типы данных и ограничения.';
  return fallback;
}

export function useExcelSource() {
  const [infer, { isLoading }] = useInferMasterFormExcelMutation();
  const pending = useRef<ReturnType<typeof infer> | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    []
  );
  const [file, setFile] = useState<File | null>(null);
  const [workbook, setWorkbook] = useState<ExcelInferenceResponse | null>(null);
  const [schema, setSchema] = useState<MasterFormSchemaSnapshot | null>(null);
  const [includeRows, setIncludeRows] = useState(true);
  const [sheet, setSheet] = useState('');
  const [header, setHeader] = useState('');
  const [error, setError] = useState('');
  const headerValid =
    header === '' ||
    (/^\d+$/.test(header) && Number(header) >= 1 && Number(header) <= 1048576);
  const ready = !!(
    file &&
    workbook &&
    schema &&
    !error &&
    !isLoading &&
    sheet === workbook.selected_sheet &&
    header === String(workbook.header_row + 1)
  );

  async function load(
    source: File,
    selectedSheet: string,
    selectedHeader: string
  ) {
    setError('');
    pending.current?.abort();
    const request = infer({
      file: source,
      ...(selectedSheet ? { sheet_name: selectedSheet } : {}),
      ...(selectedHeader ? { header_row: Number(selectedHeader) - 1 } : {}),
    });
    pending.current = request;
    try {
      const result = await request.unwrap();
      if (pending.current !== request) return;
      setWorkbook(result);
      setSheet(result.selected_sheet);
      setHeader(String(result.header_row + 1));
      const snapshot = readSchemaSnapshot(result.schema_snapshot);
      setSchema(snapshot);
      if (!snapshot?.fields.length)
        setError(
          'На листе не удалось определить поля. Проверьте строку заголовков.'
        );
    } catch (err) {
      if (pending.current !== request) return;
      setError(
        creationError(
          err,
          'Не удалось прочитать файл Excel. Проверьте файл и повторите загрузку.'
        )
      );
    }
  }

  function chooseFile(source: File) {
    setWorkbook(null);
    setSchema(null);
    setSheet('');
    setHeader('');
    if (!/\.xlsx$/i.test(source.name)) {
      setFile(null);
      setError('Выберите файл Excel с расширением .xlsx.');
      return;
    }
    setFile(source);
    void load(source, '', '');
  }

  return {
    file,
    workbook,
    schema,
    setSchema,
    isLoading,
    ready,
    error,
    chooseFile,
    header,
    setHeader,
    headerValid,
    sheet,
    setSheet,
    includeRows,
    setIncludeRows,
    restore: () => setSchema(readSchemaSnapshot(workbook?.schema_snapshot)),
    refresh: () => file && headerValid && load(file, sheet, header),
  };
}
