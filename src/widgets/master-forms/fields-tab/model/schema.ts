import { v4 } from 'uuid';

import {
  type MasterFormFieldKind,
  type MasterFormFieldSpec,
  type MasterFormSchemaSnapshot,
  type SchemaChangeSummary,
  validateCell,
} from '@/entities/master-form';
import {
  compareDecimals,
  formatDecimal,
  parseDecimal,
} from '@/entities/master-form/lib/decimal';

import type { MasterFormSchemaSnapshotSchema } from '@/shared/gatewayClient';

export const FIELD_KIND_LABELS: Record<MasterFormFieldKind, string> = {
  STRING: 'Текст',
  INT: 'Целое число',
  DECIMAL: 'Дробное число',
  BOOLEAN: 'Да / Нет',
  DATE: 'Дата',
  DATETIME: 'Дата и время',
  CHOICE: 'Выбор из списка',
};

export function newField(name = ''): MasterFormFieldSpec {
  return {
    field_id: v4(),
    name,
    kind: 'STRING',
    nullable: true,
    has_default: false,
    type_params: {},
  };
}

export function toSchemaSnapshot(
  schema: MasterFormSchemaSnapshot
): MasterFormSchemaSnapshotSchema {
  return {
    fields: schema.fields.map(field => ({
      ...field,
      type_params: { ...field.type_params },
    })),
    unique_key_field_ids: schema.unique_key_field_ids,
  };
}

export function isFieldKind(kind: string): kind is MasterFormFieldKind {
  return Object.prototype.hasOwnProperty.call(FIELD_KIND_LABELS, kind);
}

export function readSchemaSnapshot(
  snapshot?: MasterFormSchemaSnapshotSchema
): MasterFormSchemaSnapshot | null {
  const fields: MasterFormFieldSpec[] = [];
  for (const field of snapshot?.fields ?? []) {
    const { field_id, kind } = field;
    if (!field_id || !isFieldKind(kind)) return null;

    fields.push({
      field_id,
      name: field.name,
      kind,
      nullable: field.nullable ?? true,
      has_default: field.has_default ?? false,
      default_value: field.default_value ?? null,
      description: field.description ?? null,
      type_params: { ...field.type_params },
    });
  }
  return { fields, unique_key_field_ids: snapshot?.unique_key_field_ids ?? [] };
}

export type FieldErrors = Partial<
  Record<'name' | 'rules' | 'defaultValue', string>
>;

export function prepareSchema(draft: MasterFormSchemaSnapshot): {
  schema: MasterFormSchemaSnapshot;
  errors: Map<string, FieldErrors>;
} {
  const nameCounts = new Map<string, number>();
  const errors = new Map<string, FieldErrors>();

  for (const field of draft.fields) {
    const name = field.name.trim();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  const fields = draft.fields.map(field => {
    const name = field.name.trim();
    const fieldErrors: FieldErrors = {};
    const next = {
      ...field,
      name,
      description: field.description?.trim() || null,
      type_params: { ...field.type_params },
    };

    if (!name) {
      fieldErrors.name = 'Введите название поля';
    } else if ((nameCounts.get(name) ?? 0) > 1) {
      fieldErrors.name = 'Названия полей должны быть уникальными';
    }

    const rulesError = prepareRules(next);
    if (rulesError) fieldErrors.rules = rulesError;

    if (next.has_default) {
      const { canonicalValue, issue } = validateCell(next, next.default_value);
      if (issue) {
        fieldErrors.defaultValue = issue.message;
      } else {
        next.default_value = canonicalValue;
      }
    } else {
      next.default_value = null;
    }

    if (Object.keys(fieldErrors).length)
      errors.set(field.field_id, fieldErrors);
    return next;
  });

  return { schema: { ...draft, fields }, errors };
}

function prepareRules(field: MasterFormFieldSpec): string | null {
  const params = field.type_params;
  switch (field.kind) {
    case 'STRING': {
      const { max_length: length } = params;
      return length != null && (!Number.isSafeInteger(length) || length < 1)
        ? 'Максимальная длина должна быть целым числом от 1'
        : null;
    }
    case 'CHOICE':
      return params.options?.length ? null : 'Добавьте хотя бы один вариант';
    case 'INT': {
      const min = readIntegerBound(params.min_value);
      const max = readIntegerBound(params.max_value);
      if (Number.isNaN(min) || Number.isNaN(max)) {
        return 'Укажите целые границы в диапазоне безопасных целых чисел';
      }
      if (min != null) params.min_value = min;
      if (max != null) params.max_value = max;

      return min != null && max != null && min > max
        ? 'Минимум должен быть меньше или равен максимуму'
        : null;
    }
    case 'DECIMAL': {
      const { scale, min_value: minValue, max_value: maxValue } = params;
      if (
        scale != null &&
        (!Number.isInteger(scale) || scale < 0 || scale > 18)
      ) {
        return 'Укажите целое число знаков после запятой от 0 до 18';
      }
      const min = parseDecimal(minValue);
      const max = parseDecimal(maxValue);
      if ((minValue != null && !min) || (maxValue != null && !max)) {
        return 'Укажите числовые границы';
      }
      if (min) params.min_value = formatDecimal(min);
      if (max) params.max_value = formatDecimal(max);

      return min && max && compareDecimals(min, max) > 0
        ? 'Минимум должен быть меньше или равен максимуму'
        : null;
    }
    default:
      return null;
  }
}

function readIntegerBound(value: string | number | null | undefined) {
  if (value == null) return null;
  const text = String(value).trim();
  const parsed = Number(text);
  return /^[+-]?\d+$/.test(text) && Number.isSafeInteger(parsed) ? parsed : NaN;
}

export function schemaChangeDescriptions(summary: SchemaChangeSummary) {
  return [
    summary.added.length > 0 &&
      `Добавлены поля «${summary.added.map(name => name || '…').join('», «')}»`,
    summary.removed.length > 0 &&
      `Удалены поля «${summary.removed.join('», «')}»`,
    summary.renamed.length > 0 &&
      `Переименованы поля «${summary.renamed.map(({ from, to }) => `${from} → ${to || '…'}`).join('», «')}»`,
    summary.typeChanged.length > 0 &&
      `Изменён тип полей «${summary.typeChanged.join('», «')}»`,
    summary.nullabilityChanged.length > 0 &&
      `Изменена обязательность полей «${summary.nullabilityChanged.join('», «')}»`,
    summary.reordered && 'Изменён порядок полей',
    summary.rulesOrDescriptionsChanged &&
      'Обновлены правила заполнения, ключ или описания',
  ].filter((item): item is string => typeof item === 'string');
}
