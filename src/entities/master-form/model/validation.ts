import { compareDecimals, formatDecimal, parseDecimal } from '../lib/decimal';

import type {
  MasterFormFieldKind,
  MasterFormFieldSpec,
  MasterFormSchemaSnapshot,
  RowValidationIssue,
} from './types';

type CellIssue = Pick<RowValidationIssue, 'code' | 'message'>;
type CellValidationResult = {
  canonicalValue: unknown;
  issue: CellIssue | null;
};

export interface RowValidationInput {
  row_id?: string | null;
  values_by_field_id: Readonly<Record<string, unknown>>;
}

const INVALID_TYPE_MESSAGES: Record<MasterFormFieldKind, string> = {
  STRING: 'Ожидается текст',
  INT: 'Ожидается целое число',
  DECIMAL: 'Ожидается десятичное число',
  BOOLEAN: 'Ожидается логическое значение (да или нет)',
  DATE: 'Ожидается дата в формате ДД.ММ.ГГГГ или ГГГГ-ММ-ДД',
  DATETIME: 'Ожидается дата со временем',
  CHOICE: 'Ожидается значение из списка',
};

const TRUE_VALUES = new Set(['true', '1', 'yes', 'y', 't', 'да', 'истина']);
const FALSE_VALUES = new Set(['false', '0', 'no', 'n', 'f', 'нет', 'ложь']);
const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(?:T00:00:00)?$/;
const ISO_DATETIME =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;
const LOCAL_DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const LOCAL_DATETIME =
  /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;

export function validateCell(
  field: MasterFormFieldSpec,
  rawValue: unknown,
  options?: { applyDefault?: boolean }
): CellValidationResult {
  const fail = (code: string, message: string): CellValidationResult => ({
    canonicalValue: rawValue,
    issue: { code, message },
  });
  const valid = (canonicalValue: unknown): CellValidationResult => ({
    canonicalValue,
    issue: null,
  });
  const invalidType = () =>
    fail('INVALID_TYPE', INVALID_TYPE_MESSAGES[field.kind]);
  const outOfRange = () =>
    fail('OUT_OF_RANGE', 'Значение вне допустимого диапазона');

  let value = normalizeInput(field, rawValue);
  if (value === null && options?.applyDefault && field.has_default) {
    value = normalizeInput(field, field.default_value);
  }
  if (value === null) {
    return field.nullable
      ? valid(null)
      : fail('REQUIRED', 'Поле обязательно для заполнения');
  }

  const { max_length, min_value, max_value, scale } = field.type_params;
  switch (field.kind) {
    case 'STRING': {
      const text = scalarText(value);
      if (text === null) return invalidType();
      if (max_length != null && [...text].length > max_length) {
        return fail('TOO_LONG', `Допустимо не более ${max_length} символов`);
      }
      return valid(text);
    }
    case 'INT': {
      const integer = parseInteger(value);
      if (integer === null) return invalidType();
      const min = parseInteger(min_value);
      const max = parseInteger(max_value);
      if ((min !== null && integer < min) || (max !== null && integer > max)) {
        return outOfRange();
      }
      const number = Number(integer);
      return valid(Number.isSafeInteger(number) ? number : integer.toString());
    }
    case 'DECIMAL': {
      const decimal = parseDecimal(value);
      if (decimal === null) return invalidType();
      if (scale != null && decimal.fraction.length > scale) {
        return fail(
          'SCALE_EXCEEDED',
          `Допустимо не более ${scale} знаков после запятой`
        );
      }
      const min = parseDecimal(min_value);
      const max = parseDecimal(max_value);
      if (
        (min !== null && compareDecimals(decimal, min) < 0) ||
        (max !== null && compareDecimals(decimal, max) > 0)
      ) {
        return outOfRange();
      }
      return valid(formatDecimal(decimal, scale));
    }
    case 'BOOLEAN': {
      if (typeof value === 'boolean') return valid(value);
      if (value === 0 || value === 1) return valid(value === 1);
      if (typeof value === 'string') {
        const token = value.toLowerCase();
        if (TRUE_VALUES.has(token)) return valid(true);
        if (FALSE_VALUES.has(token)) return valid(false);
      }
      return invalidType();
    }
    case 'DATE':
    case 'DATETIME': {
      if (
        field.kind === 'DATETIME' &&
        field.type_params.time_semantics === 'instant_v1'
      ) {
        const instant =
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.0{1,6})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
            value
          )
            ? canonicalizeDate(value, true)
            : null;
        if (!instant)
          return fail(
            'INVALID_INSTANT',
            'Укажите время до секунды с Z или смещением, например 2026-01-05T09:00:00+03:00'
          );
        return valid(instant + 'Z');
      }
      const date = canonicalizeDate(value, field.kind === 'DATETIME');
      return date === null ? invalidType() : valid(date);
    }
    case 'CHOICE': {
      const choice = scalarText(value);
      if (choice !== null && field.type_params.options?.includes(choice)) {
        return valid(choice);
      }
      return fail('INVALID_CHOICE', 'Выберите значение из списка');
    }
  }
}

export function validateTableRows(
  schema: MasterFormSchemaSnapshot,
  rows: readonly RowValidationInput[],
  options?: { applyDefaults?: boolean }
): { canonicalRows: Record<string, unknown>[]; issues: RowValidationIssue[] } {
  return createTableValidator(schema, options)(rows);
}

/** Reuse cell validation for immutable rows between edits. Key collisions and
 * issue positions depend on the current ordering and are always recomputed. */
export function createTableValidator(
  schema: MasterFormSchemaSnapshot,
  options?: { applyDefaults?: boolean }
) {
  const keyIds = new Set(schema.unique_key_field_ids);
  const cellOptions = { applyDefault: options?.applyDefaults ?? false };
  const validateRow = (row: RowValidationInput) => {
    const problems: RowValidationIssue[] = [];
    let keyIsValid = true;
    const values = Object.fromEntries(
      schema.fields.map(field => {
        const raw = readCell(row, field.field_id);
        const { canonicalValue, issue } = validateCell(field, raw, cellOptions);
        if (issue) {
          problems.push(makeRowIssue(row, 0, field, issue));
          if (keyIds.has(field.field_id)) keyIsValid = false;
        }
        return [field.field_id, canonicalValue] as const;
      })
    );
    const parts = keyIsValid
      ? schema.unique_key_field_ids.map(fieldId => values[fieldId])
      : [];
    const key = parts.some(part => part != null) ? JSON.stringify(parts) : null;
    return { values, problems, key };
  };
  const cache = new WeakMap<
    RowValidationInput,
    ReturnType<typeof validateRow>
  >();
  return (rows: readonly RowValidationInput[]) => {
    const issues: RowValidationIssue[] = [];
    const firstOccurrences = new Map<string, number>();
    const duplicates = new Set<number>();
    const canonicalRows = rows.map((row, rowIndex) => {
      let result = cache.get(row);
      if (!result) {
        result = validateRow(row);
        cache.set(row, result);
      }
      for (const problem of result.problems)
        issues.push({ ...problem, row_index: rowIndex });
      const { key, values } = result;
      if (key !== null) {
        const firstIndex = firstOccurrences.get(key);
        if (firstIndex === undefined) {
          firstOccurrences.set(key, rowIndex);
        } else {
          duplicates.add(firstIndex);
          duplicates.add(rowIndex);
        }
      }
      return values;
    });
    const firstKeyField = schema.fields.find(
      field => field.field_id === schema.unique_key_field_ids[0]
    );
    if (firstKeyField) {
      for (const index of [...duplicates].sort((left, right) => left - right)) {
        issues.push(
          makeRowIssue(rows[index], index, firstKeyField, {
            code: 'DUPLICATE_UNIQUE_KEY',
            message:
              'Значения уникального ключа повторяются в нескольких строках',
          })
        );
      }
    }
    return { canonicalRows, issues };
  };
}

function normalizeInput(field: MasterFormFieldSpec, value: unknown): unknown {
  if (value == null) return null;
  if (typeof value !== 'string') return value;
  const text = field.kind === 'STRING' ? value : value.trim();
  return text === '' ? null : text;
}

function parseInteger(value: unknown): bigint | null {
  if (
    (typeof value === 'number' && Number.isInteger(value)) ||
    (typeof value === 'string' && /^[+-]?\d+$/.test(value))
  ) {
    return BigInt(value);
  }
  return null;
}

function scalarText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : null;
}

function canonicalizeDate(value: unknown, withTime: boolean): string | null {
  if (value instanceof Date) {
    const year = value.getUTCFullYear();
    if (!(year >= 1 && year <= 9999)) return null;
    const iso = value.toISOString();
    if (withTime) return iso.slice(0, 19);
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : null;
  }
  if (typeof value !== 'string') return null;

  if (!withTime) {
    const iso = ISO_DATE.exec(value);
    const local = LOCAL_DATE.exec(value);
    const date =
      iso?.[1] ?? (local && localDateToIso(local[1], local[2], local[3]));
    return date && isCalendarDate(date) ? date : null;
  }

  const iso = ISO_DATETIME.exec(value);
  const local = LOCAL_DATETIME.exec(value);
  if (iso) return formatDateTime(iso[1], iso[2], iso[3], iso[4], iso[5]);
  if (local) {
    return formatDateTime(
      localDateToIso(local[1], local[2], local[3]),
      local[4],
      local[5],
      local[6]
    );
  }
  return null;
}

function localDateToIso(day: string, month: string, year: string): string {
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function isCalendarDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return (
    !date.startsWith('0000') &&
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().startsWith(date)
  );
}

function formatDateTime(
  date: string,
  hour = '00',
  minute = '00',
  second = '00',
  offset?: string
): string | null {
  if (!isCalendarDate(date) || +hour > 23 || +minute > 59 || +second > 59) {
    return null;
  }

  const time = [hour, minute, second]
    .map(part => part.padStart(2, '0'))
    .join(':');
  const timestamp = `${date}T${time}`;
  if (!offset || offset === 'Z') return timestamp;

  const instant = new Date(`${timestamp}${offset}`);
  const year = instant.getUTCFullYear();
  return year >= 1 && year <= 9999 ? instant.toISOString().slice(0, 19) : null;
}

function readCell(row: RowValidationInput, fieldId: string): unknown {
  const values = row.values_by_field_id;
  return Object.prototype.hasOwnProperty.call(values, fieldId)
    ? values[fieldId]
    : undefined;
}

function makeRowIssue(
  row: RowValidationInput,
  index: number,
  field: MasterFormFieldSpec,
  issue: CellIssue
): RowValidationIssue {
  return {
    row_id: row.row_id ?? null,
    row_index: index,
    field_id: field.field_id,
    field_name: field.name,
    raw_value: readCell(row, field.field_id),
    ...issue,
  };
}
