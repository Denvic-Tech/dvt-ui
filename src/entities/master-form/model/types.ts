export type MasterFormFieldKind =
  | 'STRING'
  | 'INT'
  | 'DECIMAL'
  | 'BOOLEAN'
  | 'DATE'
  | 'DATETIME'
  | 'CHOICE';

export type ReservedMasterFormFieldKind = 'FORM_REF' | 'COMPUTED';
export type MasterFormVersionStatus = 'ACTIVE' | 'MIGRATING' | 'LOCKED';
export type ExcelImportMode = 'replace' | 'append' | 'upsert_by_key';
export type VersionRestoreMode = 'keep_current_rows' | 'restore_version_rows';
export type SchemaChangeKind = 'none' | 'in_place' | 'new_version';

export interface MasterFormFieldTypeParams {
  time_semantics?: 'instant_v1';
  max_length?: number | null;
  min_value?: number | string | null;
  max_value?: number | string | null;
  scale?: number | null;
  options?: string[];
}

export interface MasterFormFieldSpec {
  field_id: string;
  name: string;
  kind: MasterFormFieldKind;
  nullable: boolean;
  has_default: boolean;
  default_value?: unknown;
  description?: string | null;
  type_params: MasterFormFieldTypeParams;
}

export interface MasterFormSchemaSnapshot {
  fields: MasterFormFieldSpec[];
  unique_key_field_ids: string[];
}

export interface MasterFormRowItem {
  row_id: string;
  sort_key: number;
  row_rev: number;
  values_by_field_id: Record<string, unknown>;
  updated_by_user_id?: string | null;
  updated_at?: string | null;
}

export interface RowValidationIssue {
  row_id?: string | null;
  row_index: number;
  field_id?: string | null;
  field_name?: string | null;
  raw_value?: unknown;
  code: string;
  message: string;
}

export interface RowBatchPatchPayload {
  upserts: Array<{
    row_id?: string | null;
    expected_row_rev?: number | null;
    values_by_field_id: Record<string, unknown>;
    sort_key?: number | null;
    after_row_id?: string | null;
    before_row_id?: string | null;
  }>;
  deletes: Array<{ row_id: string; expected_row_rev?: number | null }>;
  reorders: Array<{
    row_id: string;
    expected_row_rev?: number | null;
    after_row_id?: string | null;
    before_row_id?: string | null;
    sort_key?: number | null;
  }>;
  expected_data_rev?: number | null;
}
