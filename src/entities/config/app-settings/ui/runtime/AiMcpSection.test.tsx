import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { AppSettingsFieldDescriptor } from '../../model/types';

import { AI_MCP_SECTION_TITLE } from './aiMcpFields';
import { AiMcpSection } from './AiMcpSection';

const createField = (
  name: string,
  overrides: Partial<AppSettingsFieldDescriptor> = {}
): AppSettingsFieldDescriptor => ({
  key: `ai_mcp.${name}`,
  namespace: 'ai_mcp',
  relativePath: [name],
  label: name,
  description: null,
  group: null,
  kind: 'boolean',
  valueType: { type: 'boolean' },
  enumOptions: [],
  nullable: false,
  required: false,
  runtimeEditable: true,
  secret: false,
  readEnv: false,
  envVar: null,
  defaultValue: null,
  ge: null,
  le: null,
  minLength: null,
  maxLength: null,
  ...overrides,
});

const enabledField = createField('enabled');
const fetchField = createField('skills_fetch_enabled');
const intervalField = createField('skills_fetch_interval_sec', {
  kind: 'number',
  valueType: { type: 'integer' },
  ge: 3600,
});
const fields = [enabledField, fetchField, intervalField];

const renderSection = (
  props: Partial<ComponentProps<typeof AiMcpSection>> = {}
) =>
  render(
    <AiMcpSection
      fields={fields}
      values={{
        'ai_mcp.enabled': true,
        'ai_mcp.skills_fetch_enabled': true,
        'ai_mcp.skills_fetch_interval_sec': 43200,
      }}
      errors={{}}
      onChange={vi.fn()}
      {...props}
    />
  );

const mcpSwitch = () =>
  screen.getByRole('switch', { name: AI_MCP_SECTION_TITLE });
const fetchSwitch = () =>
  screen.getByRole('switch', { name: 'Загрузка навыков агентов' });
const intervalInput = () =>
  screen.getByRole('spinbutton', { name: 'Интервал проверки навыков' });

describe('AiMcpSection', () => {
  it('shows the stored state and asks to flip it', () => {
    const onChange = vi.fn();
    renderSection({ onChange });

    expect(mcpSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(fetchSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(intervalInput()).toHaveValue(43200);

    fireEvent.click(mcpSwitch());
    expect(onChange).toHaveBeenCalledWith(enabledField, false);

    fireEvent.change(intervalInput(), { target: { value: '7200' } });
    expect(onChange).toHaveBeenCalledWith(intervalField, '7200');
  });

  it('locks the skill settings while MCP is off', () => {
    renderSection({
      values: {
        'ai_mcp.enabled': false,
        'ai_mcp.skills_fetch_enabled': true,
        'ai_mcp.skills_fetch_interval_sec': 43200,
      },
    });

    expect(mcpSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(mcpSwitch()).toBeEnabled();
    expect(fetchSwitch()).toBeDisabled();
    expect(intervalInput()).toBeDisabled();
  });

  it('locks the interval while skill download is off', () => {
    renderSection({
      values: {
        'ai_mcp.enabled': true,
        'ai_mcp.skills_fetch_enabled': false,
        'ai_mcp.skills_fetch_interval_sec': 43200,
      },
    });

    expect(fetchSwitch()).toBeEnabled();
    expect(intervalInput()).toBeDisabled();
  });

  it('marks an interval the form refused', () => {
    renderSection({
      errors: { 'ai_mcp.skills_fetch_interval_sec': 'too small' },
    });

    expect(intervalInput()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Не меньше 3600 секунд.')).toBeInTheDocument();
  });

  it('renders nothing for a Gateway without the MCP switch', () => {
    const { container } = renderSection({ fields: [] });

    expect(container).toBeEmptyDOMElement();
  });
});
