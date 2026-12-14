import {
  type ExcelImportMode,
  type MasterFormRowItem,
  type MasterFormSchemaSnapshot,
  type RowValidationIssue,
  validateCell,
} from '@/entities/master-form';

import type { ExcelPreviewResponse } from '@/shared/gatewayClient';

export function stageExcelRows(preview: ExcelPreviewResponse): {
  rows: MasterFormRowItem[];
  issues: RowValidationIssue[];
} {
  const ids = preview.rows.map(row => `excel:${row.row_index}`);
  const stagedByIndex = new Map(
    preview.rows.map((row, index) => [row.row_index, index])
  );
  const issues = preview.issues.flatMap(issue => {
    const index = stagedByIndex.get(issue.row_index);
    if (
      index === undefined ||
      (issue.row_id && issue.row_id !== preview.rows[index].matched_row_id)
    )
      return [];

    return [{ ...issue, row_id: ids[index] }];
  });
  const rawFieldsByRow = new Map<string, Set<string>>();
  for (const issue of issues) {
    if (!issue.field_id) continue;
    const fields = rawFieldsByRow.get(issue.row_id) ?? new Set<string>();
    fields.add(issue.field_id);
    rawFieldsByRow.set(issue.row_id, fields);
  }
  const rows: MasterFormRowItem[] = preview.rows.map((row, index) => {
    const raw = row.raw_values_by_field_id;
    const canonical = row.canonical_values_by_field_id;
    const rawFields = rawFieldsByRow.get(ids[index]);
    const fieldIds = new Set([...Object.keys(canonical), ...Object.keys(raw)]);
    return {
      row_id: ids[index],
      row_rev: 0,
      sort_key: index,
      values_by_field_id: Object.fromEntries(
        [...fieldIds].map(id => [
          id,
          rawFields?.has(id)
            ? raw[id]
            : Object.prototype.hasOwnProperty.call(canonical, id)
              ? canonical[id]
              : raw[id],
        ])
      ),
    };
  });
  return { rows, issues };
}

// As in the import plan, ambiguous and entirely empty keys do not match.
export function excelMatchCount(
  schema: MasterFormSchemaSnapshot,
  canonicalRows: readonly Record<string, unknown>[],
  existingRows: readonly MasterFormRowItem[]
) {
  const keyFields = schema.unique_key_field_ids.map(id =>
    schema.fields.find(field => field.field_id === id)
  );
  const key = (values: Record<string, unknown>, canonical: boolean) => {
    const parts: unknown[] = [];
    for (const field of keyFields) {
      if (!field) return null;
      if (canonical) {
        parts.push(values[field.field_id]);
      } else {
        const result = validateCell(field, values[field.field_id], {
          applyDefault: true,
        });
        if (result.issue) return null;
        parts.push(result.canonicalValue);
      }
    }
    return parts.some(value => value != null) ? JSON.stringify(parts) : null;
  };
  const counts = new Map<string, number>();
  for (const row of existingRows) {
    const value = key(row.values_by_field_id, false);
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const matched = new Set(canonicalRows.map(values => key(values, true)));
  let count = 0;
  for (const value of matched) {
    if (value !== null && counts.get(value) === 1) count++;
  }
  return count;
}

// Commit validates retained rows followed by staged rows. Upsert first
// validates the staged rows alone, then removes matched rows from the prefix.
export function bindCommitIssues(
  issues: readonly RowValidationIssue[],
  mode: ExcelImportMode,
  schema: MasterFormSchemaSnapshot,
  rows: readonly MasterFormRowItem[],
  canonicalRows: readonly Record<string, unknown>[],
  existingRows: readonly MasterFormRowItem[]
) {
  let offset = mode === 'append' ? existingRows.length : 0;
  if (
    mode === 'upsert_by_key' &&
    issues.some(issue => issue.row_id || issue.row_index >= rows.length)
  ) {
    offset =
      existingRows.length -
      excelMatchCount(schema, canonicalRows, existingRows);
  }

  return issues.flatMap(issue => {
    const row =
      rows[issue.row_index - offset] ??
      (!issue.row_id && issue.row_index < offset
        ? rows[issue.row_index]
        : undefined);
    return row ? [{ ...issue, row_id: row.row_id }] : [];
  });
}
