interface IssueSample {
  rowNumber: number;
  rowId: string | null;
  field: string | null;
  message: string;
}

export type SchemaSaveError =
  | { message: string }
  | { message: string; issues: IssueSample[] };

const ISSUE_LABELS = new Map([
  ['DUPLICATE_UNIQUE_KEY', 'Значение уникального ключа повторяется'],
  ['TOO_LONG', 'Превышена максимальная длина'],
  ['OUT_OF_RANGE', 'Значение вне допустимого диапазона'],
  ['SCALE_EXCEEDED', 'Слишком много знаков после запятой'],
  ['REQUIRED', 'Поле обязательно для заполнения'],
  ['INVALID_CHOICE', 'Значение отсутствует в списке вариантов'],
  ['INVALID_TYPE', 'Значение не соответствует типу поля'],
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function readIssue(value: unknown): IssueSample[] {
  const issue = asRecord(value);
  const index = issue?.['row_index'];
  const message = issue?.['message'];
  if (!issue || typeof index !== 'number' || typeof message !== 'string') {
    return [];
  }
  const rowId = issue['row_id'];
  const field = issue['field_name'] ?? issue['field_id'];
  const code = issue['code'];
  return [
    {
      rowNumber: index + 1,
      rowId: typeof rowId === 'string' ? rowId : null,
      field: typeof field === 'string' ? field : null,
      message: (typeof code === 'string' && ISSUE_LABELS.get(code)) || message,
    },
  ];
}

export function describeSchemaSaveError(
  error: unknown,
  isInPlace: boolean
): SchemaSaveError {
  const payload = asRecord(error);
  const meta = asRecord(payload?.['meta']);
  const raw = asRecord(meta?.['raw']);
  const identifiers = [
    payload?.['name'],
    payload?.['code'],
    meta?.['category'],
    raw?.['name'],
    raw?.['code'],
  ];

  if (
    isInPlace &&
    payload?.['status'] === 422 &&
    (identifiers.includes('MASTER_FORM_ROW_VALIDATION_FAILED') ||
      identifiers.includes('MASTER_FORMS_008'))
  ) {
    const rawIssues = raw?.['issues'];
    const issues = Array.isArray(rawIssues) ? rawIssues.flatMap(readIssue) : [];
    const rowCount = new Set(
      issues.map(issue => issue.rowId ?? issue.rowNumber)
    ).size;
    return {
      message: rowCount
        ? `Строки с нарушениями новых ограничений — ${rowCount}. Исправьте данные и повторите сохранение.`
        : 'Существующие строки нарушают новые ограничения. Исправьте данные и повторите сохранение.',
      issues: issues.slice(0, 5),
    };
  }

  if (
    identifiers.includes('MASTER_FORM_DUPLICATE_TAG') ||
    identifiers.includes('MASTER_FORMS_006')
  ) {
    return { message: 'Этот тег уже используется в другой версии.' };
  }
  if (
    identifiers.includes('MASTER_FORM_CONCURRENCY_CONFLICT') ||
    identifiers.includes('MASTER_FORMS_009')
  ) {
    return {
      message:
        'Схема изменилась. Загрузите актуальную схему перед сохранением.',
    };
  }

  const message = payload?.['message'];
  return {
    message:
      typeof message === 'string'
        ? message
        : 'Не удалось сохранить схему мастер-формы.',
  };
}
