import type {
  MasterFormRowItem,
  MasterFormSchemaSnapshot,
  RowValidationIssue,
} from '@/entities/master-form';

import { type ApiErrorPayload, isApiError } from '@/shared/lib/errors';

export type IssuesByRow = ReadonlyMap<string, readonly RowValidationIssue[]>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRowIssue(value: unknown): value is RowValidationIssue {
  return (
    isRecord(value) &&
    typeof value['code'] === 'string' &&
    typeof value['message'] === 'string' &&
    typeof value['row_index'] === 'number'
  );
}

export function readApiError(error: unknown, fallback: string) {
  const payload = isApiError(error)
    ? error.payload
    : isRecord(error)
      ? (error as Partial<ApiErrorPayload>)
      : undefined;
  const meta = isRecord(payload?.meta) ? payload.meta : undefined;
  const raw = meta?.['raw'];
  const details = isRecord(raw) ? raw : {};
  const identifiers = [
    payload?.name,
    payload?.code,
    meta?.['name'],
    meta?.['category'],
    details['name'],
    details['code'],
  ];
  const issues = details['issues'];
  const conflictingIds = details['conflicting_row_ids'];
  const message =
    typeof payload?.message === 'string' && payload.message.trim()
      ? payload.message
      : fallback;
  return {
    message,
    conflict:
      identifiers.includes('MASTER_FORM_CONCURRENCY_CONFLICT') ||
      identifiers.includes('MASTER_FORMS_009'),
    issues:
      payload?.status === 422 && Array.isArray(issues)
        ? issues.filter(isRowIssue)
        : [],
    conflictingIds: Array.isArray(conflictingIds)
      ? conflictingIds.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

export function bindGridIssues(
  issues: readonly RowValidationIssue[],
  rows: readonly MasterFormRowItem[]
): RowValidationIssue[] {
  const ids = new Set(rows.map(row => row.row_id));
  return issues.map(issue => ({
    ...issue,
    row_id:
      issue.row_id && ids.has(issue.row_id)
        ? issue.row_id
        : (rows[issue.row_index]?.row_id ?? null),
  }));
}

export function clearEditedIssues(
  issues: readonly RowValidationIssue[],
  schema: MasterFormSchemaSnapshot,
  rowId: string,
  fieldId: string
): RowValidationIssue[] {
  const keyChanged = schema.unique_key_field_ids.includes(fieldId);
  return issues.filter(
    issue =>
      !(keyChanged && issue.code === 'DUPLICATE_UNIQUE_KEY') &&
      !(
        issue.row_id === rowId &&
        (!issue.field_id || issue.field_id === fieldId)
      )
  );
}

export function clearPastedIssues(
  issues: readonly RowValidationIssue[],
  schema: MasterFormSchemaSnapshot,
  before: readonly MasterFormRowItem[],
  after: readonly MasterFormRowItem[]
): RowValidationIssue[] {
  const afterById = new Map(after.map(row => [row.row_id, row]));
  const byId = new Map(before.map(row => [row.row_id, row]));
  const keyChanged =
    after.length !== before.length ||
    before.some(row => {
      const next = afterById.get(row.row_id);
      return (
        next !== row &&
        schema.unique_key_field_ids.some(
          keyId =>
            row.values_by_field_id[keyId] !== next?.values_by_field_id[keyId]
        )
      );
    });
  return issues.filter(issue => {
    if (keyChanged && issue.code === 'DUPLICATE_UNIQUE_KEY') return false;
    const item = issue.row_id ? byId.get(issue.row_id) : undefined;
    if (!item) return true;
    const next = afterById.get(item.row_id);
    if (!next) return false;
    if (item === next) return true;
    if (!issue.field_id) return false;
    return (
      item.values_by_field_id[issue.field_id] ===
      next.values_by_field_id[issue.field_id]
    );
  });
}

export function indexIssues(
  rows: readonly MasterFormRowItem[],
  ...sources: ReadonlyArray<readonly RowValidationIssue[]>
) {
  const byRow = new Map<string, RowValidationIssue[]>();
  if (sources.every(source => !source.length)) return { byRow, count: 0 };
  const ids = new Set(rows.map(row => row.row_id));
  const seen = new Set<string>();
  let count = 0;
  for (const source of sources) {
    for (const issue of source) {
      const key = JSON.stringify([issue.row_id, issue.field_id, issue.code]);
      if (!issue.row_id || !ids.has(issue.row_id) || seen.has(key)) continue;
      seen.add(key);
      const issues = byRow.get(issue.row_id) ?? [];
      issues.push(issue);
      byRow.set(issue.row_id, issues);
      count++;
    }
  }
  return { byRow, count };
}
