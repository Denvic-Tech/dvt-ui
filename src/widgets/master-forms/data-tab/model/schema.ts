import type {
  MasterFormFieldTypeParams,
  MasterFormSchemaSnapshot,
} from '@/entities/master-form';

import type { MasterFormSchemaSnapshotSchema } from '@/shared/gatewayClient';

export function readSchema(
  snapshot: MasterFormSchemaSnapshotSchema
): MasterFormSchemaSnapshot | null {
  const fields: MasterFormSchemaSnapshot['fields'] = [];
  for (const field of snapshot.fields) {
    const { field_id, kind, type_params } = field;
    if (!field_id || kind === 'FORM_REF' || kind === 'COMPUTED') return null;
    fields.push({
      ...field,
      field_id,
      kind,
      nullable: field.nullable ?? true,
      has_default: field.has_default ?? false,
      type_params: (type_params ?? {}) as MasterFormFieldTypeParams,
    });
  }
  return { fields, unique_key_field_ids: snapshot.unique_key_field_ids ?? [] };
}
