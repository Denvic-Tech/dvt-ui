import type {
  DBConnectionCatalogTypeInfo,
  DBConnectionDraft,
  SqlConnectionPrefill,
} from './types';

const canonicalType = (type: string) => {
  const name = type.trim().toLowerCase().replace(/\s+/g, '');
  if (name === 'postgresql') return 'postgres';
  if (name === 'sqlserver' || name === 'microsoftsqlserver') return 'mssql';
  return name;
};

export const sqlTypeForDraft = (
  types: DBConnectionCatalogTypeInfo[],
  prefill: SqlConnectionPrefill
) => {
  const type = typeof prefill.type === 'string' && canonicalType(prefill.type);
  return types.find(
    item => item.kind === 'sql' && (!type || canonicalType(item.name) === type)
  );
};

// A caller can supply a plain JS object at runtime. Only copy known public
// fields that exist in the chosen driver's form, never arbitrary properties.
export const applySqlPrefill = (
  draft: DBConnectionDraft,
  prefill: SqlConnectionPrefill
) => {
  if (draft.kind !== 'sql') return;
  if (typeof prefill.name === 'string') draft.name = prefill.name;
  for (const key of ['database', 'schema', 'host', 'port'] as const) {
    if (
      !Object.prototype.hasOwnProperty.call(draft.properties, key) ||
      Object.prototype.hasOwnProperty.call(draft.secrets, key)
    ) {
      continue;
    }
    const value = prefill[key];
    if (key === 'port') {
      const port = typeof value === 'string' ? Number(value) : value;
      if (
        typeof port === 'number' &&
        Number.isInteger(port) &&
        port > 0 &&
        port <= 65535
      ) {
        draft.properties[key] = port;
      }
    } else if (typeof value === 'string' && value.trim()) {
      draft.properties[key] = value;
    }
  }
};
