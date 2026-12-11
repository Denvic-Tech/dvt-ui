import { AI_MCP_NAMESPACE } from '../../model/adapters';
import type { AppSettingsFieldDescriptor } from '../../model/types';

export const AI_MCP_SECTION_TITLE = 'MCP-сервер для AI-агентов';

export const isAiMcpField = (field: AppSettingsFieldDescriptor): boolean =>
  field.namespace === AI_MCP_NAMESPACE;

// A definition's key comes with or without its namespace; the path does not.
export const findAiMcpSetting = (
  fields: AppSettingsFieldDescriptor[],
  name: string
) =>
  fields.find(
    field => isAiMcpField(field) && field.relativePath.join('.') === name
  );

export const hasAiMcpSection = (fields: AppSettingsFieldDescriptor[]) =>
  Boolean(findAiMcpSetting(fields, 'enabled'));
