import { formatDecimal, parseDecimal } from '../lib/decimal';
import { equalValues } from '../lib/equalValues';

import type {
  MasterFormFieldSpec,
  MasterFormSchemaSnapshot,
  SchemaChangeKind,
} from './types';
import { validateCell } from './validation';

export interface SchemaChangeSummary {
  added: string[];
  removed: string[];
  renamed: Array<{ from: string; to: string }>;
  typeChanged: string[];
  nullabilityChanged: string[];
  reordered: boolean;
  rulesOrDescriptionsChanged: boolean;
}

export function classifySchemaChange(
  oldSchema: MasterFormSchemaSnapshot,
  newSchema: MasterFormSchemaSnapshot
): { kind: SchemaChangeKind; summary: SchemaChangeSummary } {
  const oldFields = indexFields(oldSchema);
  const newFields = indexFields(newSchema);
  const oldSharedIds = [...oldFields.keys()].filter(id => newFields.has(id));
  const newSharedIds = [...newFields.keys()].filter(id => oldFields.has(id));
  const summary: SchemaChangeSummary = {
    added: [...newFields.values()]
      .filter(field => !oldFields.has(field.field_id))
      .map(field => field.name),
    removed: [...oldFields.values()]
      .filter(field => !newFields.has(field.field_id))
      .map(field => field.name),
    renamed: [],
    typeChanged: [],
    nullabilityChanged: [],
    reordered: !equalValues(oldSharedIds, newSharedIds),
    rulesOrDescriptionsChanged: !equalValues(
      [...new Set(oldSchema.unique_key_field_ids)],
      [...new Set(newSchema.unique_key_field_ids)]
    ),
  };

  for (const next of newFields.values()) {
    const previous = oldFields.get(next.field_id);
    if (!previous) continue;

    const previousScale = previous.type_params.scale;
    const nextScale = next.type_params.scale;
    const narrowed =
      previous.kind === 'DECIMAL' &&
      next.kind === 'DECIMAL' &&
      nextScale != null &&
      (previousScale == null || nextScale < previousScale);

    if (previous.name !== next.name) {
      summary.renamed.push({ from: previous.name, to: next.name });
    }
    if (
      previous.kind !== next.kind ||
      narrowed ||
      previous.type_params.time_semantics !== next.type_params.time_semantics
    )
      summary.typeChanged.push(next.name);
    if (previous.nullable !== next.nullable)
      summary.nullabilityChanged.push(next.name);

    const { scale: _previousScale, ...previousRules } = previous.type_params;
    const { scale: _nextScale, ...nextRules } = next.type_params;
    if (
      previous.description !== next.description ||
      previous.has_default !== next.has_default ||
      !equalValues(previous.default_value, next.default_value) ||
      !equalValues(previousRules, nextRules) ||
      (!narrowed && previousScale !== nextScale)
    ) {
      summary.rulesOrDescriptionsChanged = true;
    }
  }

  if (
    summary.added.length ||
    summary.removed.length ||
    summary.renamed.length ||
    summary.typeChanged.length ||
    summary.nullabilityChanged.length
  ) {
    return { kind: 'new_version', summary };
  }
  return {
    kind:
      summary.reordered || summary.rulesOrDescriptionsChanged
        ? 'in_place'
        : 'none',
    summary,
  };
}

function indexFields(
  schema: MasterFormSchemaSnapshot
): Map<string, MasterFormFieldSpec> {
  return new Map(
    schema.fields.map(field => {
      const normalized = normalizeField(field);
      return [normalized.field_id, normalized];
    })
  );
}

function normalizeField(field: MasterFormFieldSpec): MasterFormFieldSpec {
  const typeParams = { ...field.type_params };
  if (field.kind === 'DECIMAL') {
    for (const key of ['min_value', 'max_value'] as const) {
      const bound = parseDecimal(typeParams[key]);
      if (bound) typeParams[key] = formatDecimal(bound);
    }
  }
  if (field.kind === 'CHOICE' && typeParams.options) {
    typeParams.options = typeParams.options.map(option => option.trim());
  }

  const normalized = {
    ...field,
    field_id: field.field_id.trim(),
    name: field.name.trim(),
    description: field.description?.trim() || null,
    type_params: typeParams,
    default_value: null as unknown,
  };
  if (field.has_default) {
    normalized.default_value = validateCell(
      normalized,
      field.default_value ?? null
    ).canonicalValue;
  }
  return normalized;
}
