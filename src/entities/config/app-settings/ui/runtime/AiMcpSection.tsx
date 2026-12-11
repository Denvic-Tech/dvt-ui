import type {
  AppSettingsFieldDescriptor,
  AppSettingsFormValues,
} from '../../model/types';
import { SettingsInput, SettingsInputBox } from '../settings-form/styles';

import { AI_MCP_SECTION_TITLE, findAiMcpSetting } from './aiMcpFields';
import {
  RuntimeRadioName,
  RuntimeSectionDescription,
  RuntimeSectionTitle,
  RuntimeSubSettingControl,
  RuntimeSubSettings,
  RuntimeSwitch,
  RuntimeSwitchRow,
  RuntimeSwitchText,
  RuntimeThresholdHint,
  RuntimeThresholdInputBoxSx,
  RuntimeThresholdRow,
  RuntimeThresholdUnit,
} from './styles';

const COPY = {
  description:
    'AI-агенты работают с проектами и данными через MCP-токены. ' +
    'Пока сервер выключен, агенты не могут подключиться, а токены нельзя выпустить.',
  skillsFetch: 'Загрузка навыков агентов',
  skillsFetchDescription:
    'Автоматически загружать обновления навыков. ' +
    'Работает, если в системе задан адрес загрузки.',
  skillsFetchInterval: 'Интервал проверки навыков',
};

type AiMcpSectionProps = {
  fields: AppSettingsFieldDescriptor[];
  values: AppSettingsFormValues;
  errors: Partial<Record<string, string>>;
  onChange: (
    field: AppSettingsFieldDescriptor,
    value: AppSettingsFormValues[string]
  ) => void;
};

// The MCP switch and, under it, the settings that only matter while it is on.
export const AiMcpSection = ({
  fields,
  values,
  errors,
  onChange,
}: AiMcpSectionProps) => {
  const enabledField = findAiMcpSetting(fields, 'enabled');

  if (!enabledField) {
    return null;
  }

  const fetchField = findAiMcpSetting(fields, 'skills_fetch_enabled');
  const intervalField = findAiMcpSetting(fields, 'skills_fetch_interval_sec');
  const enabled = values[enabledField.key] === true;
  const fetchEnabled = fetchField ? values[fetchField.key] === true : true;
  const intervalValue = intervalField ? values[intervalField.key] : '';
  const intervalError = intervalField
    ? Boolean(errors[intervalField.key])
    : false;
  const intervalDisabled =
    !enabled || !fetchEnabled || !intervalField?.runtimeEditable;

  return (
    <section aria-label={AI_MCP_SECTION_TITLE}>
      <RuntimeSwitchRow>
        <RuntimeSwitchText>
          <RuntimeSectionTitle>{AI_MCP_SECTION_TITLE}</RuntimeSectionTitle>
          <RuntimeSectionDescription>
            {COPY.description}
          </RuntimeSectionDescription>
        </RuntimeSwitchText>
        <RuntimeSwitch
          type='button'
          role='switch'
          checked={enabled}
          aria-checked={enabled}
          aria-label={AI_MCP_SECTION_TITLE}
          disabled={!enabledField.runtimeEditable}
          onClick={() => onChange(enabledField, !enabled)}
        />
      </RuntimeSwitchRow>

      {fetchField || intervalField ? (
        <RuntimeSubSettings>
          {fetchField ? (
            <RuntimeSwitchRow>
              <RuntimeSwitchText>
                <RuntimeRadioName>{COPY.skillsFetch}</RuntimeRadioName>
                <RuntimeSectionDescription>
                  {COPY.skillsFetchDescription}
                </RuntimeSectionDescription>
              </RuntimeSwitchText>
              <RuntimeSwitch
                type='button'
                role='switch'
                checked={fetchEnabled}
                aria-checked={fetchEnabled}
                aria-label={COPY.skillsFetch}
                disabled={!enabled || !fetchField.runtimeEditable}
                onClick={() => onChange(fetchField, !fetchEnabled)}
              />
            </RuntimeSwitchRow>
          ) : null}

          {intervalField ? (
            <div>
              <RuntimeRadioName>{COPY.skillsFetchInterval}</RuntimeRadioName>
              <RuntimeSubSettingControl>
                <RuntimeThresholdRow>
                  <SettingsInputBox
                    error={intervalError}
                    disabled={intervalDisabled}
                    sx={RuntimeThresholdInputBoxSx}
                  >
                    <SettingsInput
                      type='number'
                      inputMode='numeric'
                      aria-label={COPY.skillsFetchInterval}
                      aria-invalid={intervalError}
                      value={
                        typeof intervalValue === 'number' ||
                        typeof intervalValue === 'string'
                          ? intervalValue
                          : ''
                      }
                      disabled={intervalDisabled}
                      onChange={event =>
                        onChange(intervalField, event.target.value)
                      }
                    />
                    <RuntimeThresholdUnit>сек</RuntimeThresholdUnit>
                  </SettingsInputBox>
                </RuntimeThresholdRow>
                {/* The minimum is checked by the form, which marks this hint. */}
                {intervalField.ge != null ? (
                  <RuntimeThresholdHint error={intervalError}>
                    {`Не меньше ${intervalField.ge} секунд.`}
                  </RuntimeThresholdHint>
                ) : null}
              </RuntimeSubSettingControl>
            </div>
          ) : null}
        </RuntimeSubSettings>
      ) : null}
    </section>
  );
};
