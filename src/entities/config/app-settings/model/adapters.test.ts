import { describe, expect, it } from 'vitest';

import {
  buildAppSettingsNamespaces,
  buildAppSettingsNamespaceUpdatePayload,
  buildAppSettingsPageUpdatePayload,
  createAppSettingsFormValues,
  validateAppSettingsFormValues,
} from './adapters';
import type { AppSettingsDefinition, AppSettingsRecord } from './types';

const defineSetting = (
  overrides: Partial<AppSettingsDefinition> & Pick<AppSettingsDefinition, 'key'>
): AppSettingsDefinition => {
  const definition: AppSettingsDefinition = {
    key: overrides.key,
    namespace: overrides.namespace ?? 'runtime',
    group: overrides.group ?? null,
    name: overrides.name ?? overrides.key,
    value_type: overrides.value_type ?? { type: 'string' },
    nullable: overrides.nullable ?? true,
    description: overrides.description ?? null,
    secret: overrides.secret ?? false,
    runtime_editable: overrides.runtime_editable ?? true,
    bootstrap: overrides.bootstrap ?? false,
    required: overrides.required ?? false,
    read_env: overrides.read_env ?? false,
    env_var: overrides.env_var ?? null,
    setup_label: overrides.setup_label ?? null,
    setup_type: overrides.setup_type ?? 'text',
    superadmin_only: overrides.superadmin_only ?? false,
  };

  if ('default' in overrides) {
    definition.default = overrides.default;
  }

  if (overrides.ge !== undefined) {
    definition.ge = overrides.ge;
  }

  if (overrides.le !== undefined) {
    definition.le = overrides.le;
  }

  if (overrides.min_length !== undefined) {
    definition.min_length = overrides.min_length;
  }

  if (overrides.max_length !== undefined) {
    definition.max_length = overrides.max_length;
  }

  return definition;
};

// The three MCP settings as the Gateway reports them.
const aiMcpDefinitions = (): AppSettingsDefinition[] => [
  defineSetting({
    key: 'ai_mcp.enabled',
    namespace: 'ai_mcp',
    value_type: { type: 'boolean' },
    nullable: false,
    default: false,
    setup_type: 'boolean',
    superadmin_only: true,
  }),
  defineSetting({
    key: 'ai_mcp.skills_fetch_enabled',
    namespace: 'ai_mcp',
    value_type: { type: 'boolean' },
    nullable: false,
    default: true,
    setup_type: 'boolean',
    superadmin_only: true,
  }),
  defineSetting({
    key: 'ai_mcp.skills_fetch_interval_sec',
    namespace: 'ai_mcp',
    value_type: { type: 'integer' },
    nullable: false,
    default: 43200,
    ge: 3600,
    setup_type: 'number',
    superadmin_only: true,
  }),
];

const runtimeDefinition = (): AppSettingsDefinition =>
  defineSetting({
    key: 'runtime.datetime_precision',
    value_type: { type: 'string', enum: ['Microseconds', 'Seconds'] },
    nullable: false,
    default: 'Microseconds',
  });

describe('app-settings adapters', () => {
  it('keeps MCP and runtime separate', () => {
    const namespaces = buildAppSettingsNamespaces([
      runtimeDefinition(),
      ...aiMcpDefinitions(),
    ]);

    expect(namespaces.map(namespace => namespace.id)).toEqual([
      'runtime',
      'ai_mcp',
    ]);
    expect(
      namespaces
        .flatMap(n => n.groups)
        .flatMap(group => group.fields.map(field => field.key))
    ).toEqual([
      'runtime.datetime_precision',
      'ai_mcp.enabled',
      'ai_mcp.skills_fetch_enabled',
      'ai_mcp.skills_fetch_interval_sec',
    ]);
  });

  it('keeps the MCP settings reachable when there is no runtime page', () => {
    const namespaces = buildAppSettingsNamespaces(aiMcpDefinitions());

    expect(namespaces.map(namespace => namespace.id)).toEqual(['ai_mcp']);
  });

  it('supports fields from different namespaces in the same group', () => {
    const fields = buildAppSettingsNamespaces([
      runtimeDefinition(),
      ...aiMcpDefinitions(),
    ])
      .flatMap(n => n.groups)
      .flatMap(group => group.fields);
    const values = {
      ...createAppSettingsFormValues({
        fields,
        settings: {
          runtime: { datetime_precision: 'Seconds' },
          ai_mcp: {
            enabled: false,
            skills_fetch_enabled: true,
            skills_fetch_interval_sec: 43200,
          },
        } as AppSettingsRecord,
      }),
      'ai_mcp.enabled': true,
      // A number field holds what the user typed.
      'ai_mcp.skills_fetch_interval_sec': '7200',
    };

    expect(validateAppSettingsFormValues({ values, fields })).toEqual({});
    expect(buildAppSettingsPageUpdatePayload({ values, fields })).toEqual({
      runtime: { datetime_precision: 'Seconds' },
      ai_mcp: {
        enabled: true,
        skills_fetch_enabled: true,
        skills_fetch_interval_sec: 7200,
      },
    });
  });

  it('refuses a skill check interval below the minimum', () => {
    const fields =
      buildAppSettingsNamespaces(aiMcpDefinitions())[0].groups[0].fields;

    expect(
      Object.keys(
        validateAppSettingsFormValues({
          values: { 'ai_mcp.skills_fetch_interval_sec': '600' },
          fields,
        })
      )
    ).toEqual(['ai_mcp.skills_fetch_interval_sec']);
  });

  it('groups definitions by namespace and group in definition order', () => {
    const namespaces = buildAppSettingsNamespaces([
      defineSetting({
        key: 'dcc.url',
        namespace: 'dcc',
        group: 'Connection',
      }),
      defineSetting({
        key: 'license.key',
        namespace: 'license',
      }),
      defineSetting({
        key: 'dcc.username',
        namespace: 'dcc',
        group: 'Credentials',
      }),
    ]);

    expect(namespaces.map(namespace => namespace.id)).toEqual([
      'dcc',
      'license',
    ]);
    expect(namespaces[0].groups.map(group => group.label)).toEqual([
      'Connection',
      'Credentials',
    ]);
  });

  it('creates form values from nested settings and definition defaults', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'dcc.url',
        namespace: 'dcc',
      }),
      defineSetting({
        key: 'dcc.enabled',
        namespace: 'dcc',
        value_type: { type: 'boolean' },
        default: true,
      }),
    ])[0].groups[0].fields;

    const values = createAppSettingsFormValues({
      fields,
      settings: {
        dcc: {
          url: 'http://localhost',
        },
      } as AppSettingsRecord,
    });

    expect(values).toEqual({
      'dcc.url': 'http://localhost',
      'dcc.enabled': true,
    });
  });

  it('builds nested namespace payload and skips read-only fields', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'dcc.url',
        namespace: 'dcc',
      }),
      defineSetting({
        key: 'dcc.password',
        namespace: 'dcc',
        secret: true,
      }),
      defineSetting({
        key: 'dcc.env_only',
        namespace: 'dcc',
        runtime_editable: false,
      }),
    ])[0].groups[0].fields;

    const payload = buildAppSettingsNamespaceUpdatePayload({
      namespace: 'dcc',
      fields,
      values: {
        'dcc.url': 'http://dcc',
        'dcc.password': 'secret',
        'dcc.env_only': 'ignored',
      },
    });

    expect(payload).toEqual({
      dcc: {
        url: 'http://dcc',
        password: 'secret',
      },
    });
  });

  it('validates numeric constraints', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'runtime.timeout',
        namespace: 'runtime',
        value_type: { type: 'integer' },
        ge: 1,
        le: 10,
      }),
    ])[0].groups[0].fields;

    expect(
      validateAppSettingsFormValues({
        fields,
        values: {
          'runtime.timeout': '11',
        },
      })
    ).toEqual({
      'runtime.timeout': 'runtime.timeout должно быть не больше 10.',
    });
  });

  it('serializes OOM Guard as runtime.oom_guard', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'runtime.oom_guard',
        namespace: 'runtime',
        value_type: { type: 'object' },
      }),
    ])[0].groups[0].fields;

    const payload = buildAppSettingsNamespaceUpdatePayload({
      namespace: 'runtime',
      fields,
      values: {
        'runtime.oom_guard': {
          mode: 'WORKER_THRESHOLD',
          host_threshold_percent: '',
          worker_threshold_type: 'PERCENT',
          worker_threshold_percent: '75',
          worker_threshold_mb: '',
        },
      },
    });

    expect(payload).toEqual({
      runtime: {
        oom_guard: {
          mode: 'WORKER_THRESHOLD',
          worker_threshold_type: 'PERCENT',
          worker_threshold_percent: 75,
        },
      },
    });
  });

  it('creates select fields from enum schemas and serializes raw option values', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'runtime.datetime_precision',
        namespace: 'runtime',
        value_type: {
          enum: ['Nanoseconds', 'Microseconds', 'Seconds'],
          title: 'DateTimePrecision',
          type: 'string',
        },
      }),
    ])[0].groups[0].fields;

    expect(fields[0].kind).toBe('select');
    expect(fields[0].enumOptions.map(option => option.label)).toEqual([
      'Nanoseconds',
      'Microseconds',
      'Seconds',
    ]);

    const values = createAppSettingsFormValues({
      fields,
      settings: {
        runtime: {
          datetime_precision: 'Microseconds',
        },
      } as AppSettingsRecord,
    });

    const payload = buildAppSettingsNamespaceUpdatePayload({
      namespace: 'runtime',
      fields,
      values,
    });

    expect(payload).toEqual({
      runtime: {
        datetime_precision: 'Microseconds',
      },
    });
  });

  it('creates select fields from literal union schemas', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'runtime.mode',
        namespace: 'runtime',
        value_type: {
          anyOf: [
            { const: 'dev', type: 'string' },
            { const: 'prod', type: 'string' },
            { type: 'null' },
          ],
        },
      }),
    ])[0].groups[0].fields;

    expect(fields[0].kind).toBe('select');
    expect(fields[0].enumOptions.map(option => option.rawValue)).toEqual([
      'dev',
      'prod',
    ]);
  });

  it('falls back to json for unions without finite options', () => {
    const fields = buildAppSettingsNamespaces([
      defineSetting({
        key: 'runtime.scalar_override',
        namespace: 'runtime',
        value_type: {
          anyOf: [{ type: 'string' }, { type: 'integer' }],
        },
      }),
    ])[0].groups[0].fields;

    expect(fields[0].kind).toBe('json');

    const payload = buildAppSettingsNamespaceUpdatePayload({
      namespace: 'runtime',
      fields,
      values: {
        'runtime.scalar_override': '1',
      },
    });

    expect(payload).toEqual({
      runtime: {
        scalar_override: 1,
      },
    });
  });
});
