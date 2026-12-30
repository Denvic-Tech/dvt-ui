import type {
  DBConnectionCatalogTypeInfo,
  DBConnectionRecord,
  SqlConnectionPrefill,
} from '@/entities/data/db-connection';
import { sqlTypeForDraft } from '@/entities/data/db-connection/model/sqlPrefill';

type Schema = {
  $defs?: Record<string, Schema>;
  $ref?: string;
  properties?: Record<string, Schema>;
  anyOf?: Schema[];
  oneOf?: Schema[];
  writeOnly?: boolean;
  format?: string;
  type?: string;
};

const addressKeys = ['host', 'port', 'database', 'schema'] as const;
type AddressKey = (typeof addressKeys)[number];

// The SQL catalog includes flat schemas and MSSQL variants with local references.
function variants(root: Schema | null) {
  if (!root) return [];
  return (root.anyOf ?? root.oneOf ?? [root]).map(item =>
    item.$ref?.startsWith('#/$defs/')
      ? root.$defs?.[item.$ref.slice('#/$defs/'.length)]
      : item
  );
}

function displayFields(type: DBConnectionCatalogTypeInfo) {
  const sources = variants(type.public_schema);
  const secrets = variants(type.secrets_schema);
  return new Set(
    addressKeys.filter(key => {
      if (secrets.some(s => !s || s.properties?.[key])) return false;
      const fields = sources.flatMap(s => s?.properties?.[key] ?? []);
      return (
        fields.length > 0 &&
        fields.every(
          field =>
            !field.writeOnly &&
            field.format !== 'password' &&
            (field.type === 'string' ||
              (key === 'port' && field.type === 'integer'))
        )
      );
    })
  );
}

const publicField = (
  row: DBConnectionRecord,
  fields: Set<AddressKey> | undefined,
  key: AddressKey
) => {
  if (
    !fields?.has(key) ||
    Object.prototype.hasOwnProperty.call(row.secrets ?? {}, key)
  )
    return '';
  const value = row.properties?.[key];
  if (key === 'port') {
    const port = typeof value === 'string' ? Number(value) : value;
    return typeof port === 'number' &&
      Number.isInteger(port) &&
      port > 0 &&
      port <= 65535
      ? String(port)
      : '';
  }
  // Reject connection strings, user info and driver options.
  return typeof value === 'string' && !/:\/\/|[@;=\r\n]/.test(value)
    ? value.trim()
    : '';
};

// Addresses for editors that compare connections themselves. Never credentials.
export function publicAddresses(
  rows: DBConnectionRecord[],
  types: DBConnectionCatalogTypeInfo[]
) {
  const byType = new Map(
    types.filter(t => t.kind === 'sql').map(t => [t.name, displayFields(t)])
  );
  return rows.map(row => {
    const fields = byType.get(row.type);
    return {
      host: publicField(row, fields, 'host'),
      port: publicField(row, fields, 'port'),
      database: publicField(row, fields, 'database'),
      schema: publicField(row, fields, 'schema'),
    };
  });
}

function compareTarget(
  target: SqlConnectionPrefill | undefined,
  sameType: boolean,
  database: string,
  schema: string
) {
  if (!sameType) return { rank: 0, reason: '' };
  if (!target?.database || !database)
    return { rank: 2, reason: 'Совпадает СУБД' };
  if (target.database !== database) return { rank: 1, reason: 'Другая база' };
  if (target.schema && schema) {
    return target.schema === schema
      ? { rank: 4, reason: 'Совпадают СУБД, база и схема' }
      : { rank: 1, reason: 'Другая схема' };
  }
  return { rank: 3, reason: 'Совпадают СУБД и база' };
}

export function sqlConnectionOptions(
  rows: DBConnectionRecord[],
  types: DBConnectionCatalogTypeInfo[],
  target?: SqlConnectionPrefill
) {
  const expected =
    typeof target?.type === 'string' && target.type.trim()
      ? sqlTypeForDraft(types, target)
      : null;
  const addresses = publicAddresses(rows, types);
  const labels = new Map<string, number>();
  const entries = rows.map((row, index) => {
    const { host, port, database, schema } = addresses[index]!;
    const label = `${row.name} (${row.type})`;
    labels.set(label, (labels.get(label) ?? 0) + 1);
    const address = host && port ? `${host}:${port}` : host;
    const details = [address, database, schema].filter(Boolean).join(' · ');
    return {
      id: row.id,
      label,
      details,
      updated: row.updated_at,
      ...compareTarget(
        target,
        !!expected && row.type === expected.name,
        database,
        schema
      ),
    };
  });

  // Short IDs are needed even when names and every public field coincide.
  const suffixes = new Set<string>();
  const collisions = new Set<string>();
  for (const { id } of entries) {
    const suffix = id.slice(-6);
    if (suffixes.has(suffix)) collisions.add(suffix);
    suffixes.add(suffix);
  }
  for (const item of entries) {
    if (labels.get(item.label) === 1) continue;
    const suffix = item.id.slice(-6);
    item.label += ' · ID ' + (collisions.has(suffix) ? item.id : suffix);
    const date = item.updated && new Date(item.updated);
    if (date && Number.isFinite(date.getTime())) {
      item.details = [
        item.details,
        'Изменено\u00a0' + date.toLocaleDateString('ru-RU'),
      ]
        .filter(Boolean)
        .join(' · ');
    }
  }
  return entries.sort((a, b) => b.rank - a.rank);
}

export type SqlConnectionOption = ReturnType<
  typeof sqlConnectionOptions
>[number];

export function matchSummary(
  options: SqlConnectionOption[],
  canPrefill: boolean
) {
  const best = options[0]?.rank ?? 0;
  if (best < 2)
    return canPrefill
      ? 'Совпадений нет. Можно создать подключение с предзаполнением.'
      : 'Нет подключений с подходящими параметрами.';
  const count = options.filter(item => item.rank === best).length;
  const label =
    best === 4 ? 'СУБД, базе и схеме' : best === 3 ? 'СУБД и базе' : 'СУБД';
  return `Совпадений по ${label} — ${count}`;
}
