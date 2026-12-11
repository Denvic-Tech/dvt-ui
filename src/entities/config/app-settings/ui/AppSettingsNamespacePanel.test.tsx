import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { AppSettingsDefinition } from '../model/types';

import { AI_MCP_SECTION_TITLE } from './runtime/aiMcpFields';
import { AppSettingsNamespacePanel } from './AppSettingsNamespacePanel';

const defineSetting = (
  overrides: Partial<AppSettingsDefinition> &
    Pick<AppSettingsDefinition, 'key' | 'namespace' | 'value_type'>
): AppSettingsDefinition => ({
  group: null,
  name: overrides.key,
  nullable: false,
  description: null,
  secret: false,
  runtime_editable: true,
  bootstrap: false,
  required: false,
  read_env: false,
  env_var: null,
  setup_label: null,
  setup_type: 'text',
  superadmin_only: false,
  ...overrides,
});

// Runtime and MCP settings as the Gateway reports them.
const definitions: AppSettingsDefinition[] = [
  defineSetting({
    key: 'runtime.datetime_precision',
    namespace: 'runtime',
    value_type: {
      type: 'string',
      enum: ['Nanoseconds', 'Microseconds', 'Seconds'],
    },
    default: 'Microseconds',
  }),
  defineSetting({
    key: 'ai_mcp.enabled',
    namespace: 'ai_mcp',
    value_type: { type: 'boolean' },
    default: false,
    setup_type: 'boolean',
    superadmin_only: true,
  }),
  defineSetting({
    key: 'ai_mcp.skills_fetch_enabled',
    namespace: 'ai_mcp',
    value_type: { type: 'boolean' },
    default: true,
    setup_type: 'boolean',
    superadmin_only: true,
  }),
  defineSetting({
    key: 'ai_mcp.skills_fetch_interval_sec',
    namespace: 'ai_mcp',
    value_type: { type: 'integer' },
    default: 43200,
    ge: 3600,
    setup_type: 'number',
    superadmin_only: true,
  }),
];

const settings = {
  runtime: { datetime_precision: 'Microseconds' },
  ai_mcp: {
    enabled: false,
    skills_fetch_enabled: true,
    skills_fetch_interval_sec: 43200,
  },
};

const saveSettings = vi.fn(() => Promise.resolve(settings));

vi.mock('../model/hooks/useAppSettings', () => ({
  useAppSettings: () => ({
    settings,
    definitions,
    status: 'succeeded',
    definitionsStatus: 'succeeded',
    error: null,
    definitionsError: null,
    upsertStatus: 'idle',
    upsertError: null,
    loadAll: vi.fn(),
    saveSettings,
  }),
}));

vi.mock('@/app/notifications', () => ({
  useAlert: () => ({ showAlert: vi.fn() }),
}));

describe('AppSettingsNamespacePanel', () => {
  it('saves the MCP switch from the runtime page together with it', async () => {
    render(<AppSettingsNamespacePanel namespaceId='runtime' />);

    const mcpSwitch = screen.getByRole('switch', {
      name: AI_MCP_SECTION_TITLE,
    });
    const save = screen.getByRole('button', { name: 'Сохранить' });

    expect(mcpSwitch).toHaveAttribute('aria-checked', 'false');
    expect(save).toBeDisabled();

    fireEvent.click(mcpSwitch);

    expect(mcpSwitch).toHaveAttribute('aria-checked', 'true');
    expect(save).toBeEnabled();

    fireEvent.click(save);

    await waitFor(() =>
      expect(saveSettings).toHaveBeenCalledWith({
        namespace: 'runtime',
        values: {
          runtime: { datetime_precision: 'Microseconds' },
          ai_mcp: {
            enabled: true,
            skills_fetch_enabled: true,
            skills_fetch_interval_sec: 43200,
          },
        },
      })
    );
  });

  it('has no page of its own for the MCP settings', () => {
    render(<AppSettingsNamespacePanel namespaceId='ai_mcp' />);

    expect(screen.getByText('Настройки не найдены')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
